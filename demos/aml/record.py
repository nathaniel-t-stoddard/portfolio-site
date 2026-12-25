"""Record a running AML Investigations stack into fixtures for the portfolio's click-through demo.

The demo runs the platform's Ontology emulator in the browser (demos/aml/overlay/lib/emulator), so
this script saves what that port starts from and what it is checked against:

  * fixtures/data/: the ontology spec, every object, the action log the seed leaves, and responses
    that don't depend on the objects (personas, ontology metadata, pipeline and model reports);
  * fixtures/parity.json.gz: real requests and responses: reads on the seeded data, then a scripted
    run of every Action (refusals included) with reads in between. demos/aml/parity.mjs replays
    them through the port and fails on any difference; scripts/aml.mjs runs it first.

Start Postgres, build the data (`make data`) and the benchmarks (`uv run aml-bench`), start the API
with RATE_LIMIT_PER_MINUTE=1000000, then from the platform's checkout:

    uv run --frozen python /path/to/portfolio-site/demos/aml/record.py http://localhost:8102

The script reseeds the database (`aml-seed --reset`) before and after recording.
"""

from __future__ import annotations

import gzip
import json
import subprocess
import sys
from pathlib import Path

import httpx
import yaml

API = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8102"
OUT = Path(__file__).resolve().parent / "fixtures"
OPEN = ["NEW", "IN_REVIEW"]
ACTIVE = ["OPEN", "SAR_DRAFTING", "PENDING_APPROVAL", "RETURNED"]

client = httpx.Client(base_url=API, timeout=120)
tokens: dict[str, str] = {}
cases: list[dict] = []


def call(persona: str, method: str, path: str, body: object = None, *, keep: bool = True) -> tuple[int, object]:
    if persona not in tokens:
        tokens[persona] = client.post("/api/auth/token", json={"persona": persona}).json()["accessToken"]
    r = client.request(method, path, json=body, headers={"Authorization": f"Bearer {tokens[persona]}"})
    if r.status_code == 429:
        raise SystemExit("Rate limited: restart the API with RATE_LIMIT_PER_MINUTE=1000000")
    out = r.json() if r.content else None
    if keep:
        cases.append({"persona": persona, "method": method, "path": path, "body": body, "status": r.status_code, "response": out})
    return r.status_code, out


def get(path: str, persona: str = "investigator") -> object:
    return call(persona, "GET", path)[1]


def search(t: str, persona: str = "investigator", **opts: object) -> dict:
    return call(persona, "POST", f"/api/v2/ontology/objects/{t}/search", {"pageSize": 100, **opts})[1]  # type: ignore[return-value]


def aggregate(t: str, persona: str = "investigator", **opts: object) -> dict:
    return call(persona, "POST", f"/api/v2/ontology/objects/{t}/aggregate", opts)[1]  # type: ignore[return-value]


def fn(name: str, persona: str = "investigator", **params: object) -> tuple[int, object]:
    return call(persona, "POST", f"/api/v2/ontology/functions/{name}/execute", {"parameters": params})


def act(name: str, persona: str = "investigator", mode: str = "VALIDATE_AND_EXECUTE", **params: object) -> tuple[int, dict]:
    body = {"parameters": params, "options": {"mode": mode, "returnEdits": "ALL"}, "origin": "ui"}
    return call(persona, "POST", f"/api/v2/ontology/actions/{name}/apply", body)  # type: ignore[return-value]


def draft(case_id: str, persona: str = "investigator") -> tuple[int, dict]:
    return call(persona, "POST", f"/api/sar/cases/{case_id}/draft")  # type: ignore[return-value]


def snapshot(t: str) -> dict:
    """Every object of a type, in the API's primary-key order (Postgres collation)."""
    rows, token = [], None
    while True:
        _, page = call("admin", "POST", f"/api/v2/ontology/objects/{t}/search",
                       {"pageSize": 1000, **({"pageToken": token} if token else {})}, keep=False)
        rows += page["data"]  # type: ignore[index]
        token = page["nextPageToken"]  # type: ignore[index]
        if not token:
            break
    props = [k for k in rows[0] if not k.startswith("$")] if rows else []
    return {"properties": props, "rows": [[r.get(p) for p in props] for r in rows]}


def write(name: str, data: object) -> None:
    path = OUT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))


def case_screen(case_id: str, persona: str = "investigator") -> None:
    get(f"/api/v2/ontology/objects/Case/{case_id}", persona)
    search("Evidence", persona, where={"caseId": case_id}, orderBy={"seq": "asc"}, pageSize=200)
    fn("caseTimeline", persona, caseId=case_id)
    fn("sarDeadline", persona, caseId=case_id)
    fn("validateSarNarrative", persona, caseId=case_id)


def entity_screen(entity_id: str, persona: str = "investigator") -> None:
    get(f"/api/v2/ontology/objects/Entity/{entity_id}", persona)
    fn("entityRiskSummary", persona, entityId=entity_id)
    search("SourceRecord", persona, where={"entityId": entity_id}, orderBy={"sourceSystem": "asc"}, pageSize=50)
    search("Transaction", persona, where={"entityId": entity_id}, orderBy={"postedAt": "desc"}, pageSize=60)
    fn("entityNetwork", persona, entityId=entity_id, hops=1, minAmount=0)
    fn("entityNetwork", persona, entityId=entity_id, hops=2, minAmount=0)


def queue(persona: str = "investigator") -> list[dict]:
    alerts = search("Alert", persona, where={"period": 5, "status": {"$in": OPEN}}, orderBy={"modelScore": "desc"}, pageSize=200)
    search("Alert", persona, where={"period": 5, "status": {"$in": OPEN}}, pageSize=200)
    return alerts["data"]  # type: ignore[no-any-return]


def main() -> None:
    subprocess.run(["uv", "run", "--frozen", "aml-seed", "--reset"], check=True, capture_output=True)
    spec = yaml.safe_load(Path("foundry/ontology/ontology.yaml").read_text())
    write("data/spec.json", spec)
    types = [ot["apiName"] for ot in spec["objectTypes"]]
    objects = {t: snapshot(t) for t in types}
    (OUT / "data").mkdir(parents=True, exist_ok=True)
    (OUT / "data/objects.json.gz").write_bytes(gzip.compress(json.dumps(objects, separators=(",", ":"), ensure_ascii=False).encode(), mtime=0))

    seed_log = get("/api/v2/ontology/actions/log?limit=500")["data"][::-1]  # type: ignore[index]
    first_case = objects["Case"]["rows"][0][objects["Case"]["properties"].index("caseId")]
    static = {
        "personas": client.get("/api/auth/personas").json(),
        "ontology": get("/api/v2/ontology"),
        "builds": get("/api/pipeline/builds"),
        "lineage": get("/api/pipeline/lineage"),
        "datasets": get("/api/pipeline/datasets"),
        "modelReport": get("/api/pipeline/model-report"),
        "erModel": get("/api/pipeline/er-model"),
        # the model page shows the accuracy results; timings measured on the recording machine are left out
        "benchmarks": {k: v for k, v in call("investigator", "GET", "/api/pipeline/benchmarks", keep=False)[1].items() if k not in ("api", "pipeline")},  # type: ignore[union-attr]
        "sarStatus": get("/api/sar/status"),
        "seedLog": seed_log,
        "draftNote": draft(first_case)[1]["note"],
    }
    write("data/static.json", static)

    def rows(t: str) -> list[dict]:
        o = objects[t]
        return [dict(zip(o["properties"], r, strict=True)) for r in o["rows"]]

    alerts, all_cases, entities = rows("Alert"), rows("Case"), rows("Entity")
    hits, cands = rows("ScreeningHit"), rows("MatchCandidate")

    # --- reads on the seeded data, as the screens make them -----------------------------------
    for persona in ["analyst", "investigator", "investigator2", "bsa_officer", "admin"]:
        get("/api/auth/me", persona)
    open_alerts = queue()
    for priority in ["HIGH", "MEDIUM", "LOW"]:
        search("Alert", where={"period": 5, "status": {"$in": OPEN}, "priority": priority}, orderBy={"modelScore": "desc"}, pageSize=200)
    for a in open_alerts[:6] + [a for a in alerts if a["status"] == "CLOSED"][:2]:
        search("Alert", where={"alertId": a["alertId"]}, pageSize=1)
        ids = [i for i in (a.get("triggerTxnIds") or "").split(",") if i][:25]
        if ids:
            search("Transaction", where={"txnId": {"$in": ids}}, orderBy={"postedAt": "asc"}, pageSize=25)
    search("Case", where={"status": {"$in": ACTIVE}}, orderBy={"sarDueDate": "asc"}, pageSize=100)
    for n in [1, 2, 4]:
        search("Case", where={"status": {"$in": ["SAR_FILED", "CLOSED_NO_SAR"]}}, orderBy={"closedAt": "desc"}, pageSize=25 * n)
    for q in ["", "holdings", "smith", "zzzz", "garcia llc"]:
        search("Entity", where={"displayName": {"$containsAnyTerm": q}} if q else {}, orderBy={"currentModelScore": "desc"}, pageSize=100)
    for where in [{"status": "OPEN"}, {"status": {"$in": ["CONFIRMED_MATCH", "FALSE_POSITIVE"]}}, {"status": "AUTO_CLEARED"}]:
        search("ScreeningHit", where=where, orderBy={"screeningScore": "desc"}, pageSize=100)
    aggregate("ScreeningHit", groupBy=["status"], metrics=[{"op": "count"}])
    for status in ["PENDING", "DECIDED"]:
        page = search("MatchCandidate", where={"status": status}, orderBy={"matchProbability": "desc"}, pageSize=100)
        for c in page["data"][:2]:
            get(f"/api/v2/ontology/objects/SourceRecord/{c['recordL']}")
            get(f"/api/v2/ontology/objects/SourceRecord/{c['recordR']}")
    for c in all_cases[:3] + [c for c in all_cases if c["status"] in ("PENDING_APPROVAL", "SAR_FILED", "CLOSED_NO_SAR")][:4]:
        case_screen(c["caseId"])
        draft(c["caseId"])
    draft(all_cases[0]["caseId"], "analyst")
    draft(all_cases[0]["caseId"], "bsa_officer")
    draft("CASE-NOPE")
    top = sorted(entities, key=lambda e: -(e.get("currentModelScore") or 0))
    for e in top[:4] + [e for e in entities if e.get("entityType") == "BUSINESS"][:2] + entities[-1:]:
        entity_screen(e["entityId"])
    fn("entityNetwork", entityId=top[0]["entityId"], hops=2, minAmount=5000)
    fn("entityNetwork", entityId=top[0]["entityId"], hops=3)
    fn("entityRiskSummary", entityId="ENT-NOPE")
    fn("sarDeadline", caseId="CASE-NOPE")
    for t in types:
        search(t, pageSize=5)
    get("/api/v2/ontology")
    get("/api/v2/ontology/actions/log?limit=200")
    get("/api/v2/ontology/actions/log?limit=200&actionType=escalateAlert")
    for t, pk in [("Transaction", "txnId"), ("Alert", "alertId"), ("Case", "caseId"), ("Entity", "entityId")]:
        search(t, where={}, pageSize=8)
        for prefix in ["C", "CT00001", "WR0000152", "AL-5", "CASE-", "ENT-C00009", "ZZ"]:
            search(t, where={pk: {"$startsWith": prefix}}, pageSize=8)
    search("Transaction", where={}, orderBy={"txnId": "desc"}, pageSize=8)
    search("Transaction", where={"txnId": "CT000000042"})
    get("/api/v2/ontology/objects/Transaction/CT000000042")
    get("/api/v2/ontology/objects/Transaction/CT999999999")
    aggregate("Transaction", where={"entityId": top[0]["entityId"]}, groupBy=["channel"], metrics=[{"op": "count"}, {"op": "avg", "property": "amount"}, {"op": "max", "property": "postedAt"}])
    aggregate("Alert", groupBy=["priority", "status"], metrics=[{"op": "count"}, {"op": "avg", "property": "modelScore"}])
    aggregate("Case", groupBy=["status"])
    search("Alert", where={"modelScore": {"$gte": 0.5}, "status": "NEW"}, orderBy={"modelScore": "desc"}, pageSize=20)
    search("Alert", where={"$or": [{"priority": "HIGH"}, {"ruleNames": {"$containsAnyTerm": "structuring"}}]}, pageSize=20)
    search("Alert", where={"$not": {"status": "CLOSED"}}, orderBy={"createdAt": "desc"}, pageSize=20)
    search("Alert", where={"nope": 1})
    search("Alert", where={"status": {"$regex": "x"}})
    search("Alert", pageToken="garbage")
    search("Alert", pageSize=0)
    search("Nope")
    get("/api/v2/ontology/objects/Case/CASE-NOPE")

    # --- Actions ---------------------------------------------------------------------------------
    case_ents = {c["entityId"] for c in all_cases if c["status"] in ACTIVE}
    fresh = [a for a in open_alerts if a["entityId"] not in case_ents and a.get("triggerTxnIds")]
    joining = [a for a in open_alerts if a["entityId"] in case_ents]
    a1, a2, a3 = fresh[0], fresh[1], fresh[2]
    note = "Activity is inconsistent with the customer's stated profile."
    act("escalateAlert", "analyst", "VALIDATE_ONLY", alert=a1["alertId"], note=note)
    act("escalateAlert", "bsa_officer", alert=a1["alertId"], note=note)
    act("escalateAlert", "analyst", alert=a1["alertId"], note="too short")
    act("escalateAlert", "analyst", alert="AL-NOPE", note=note)
    act("escalateAlert", "analyst", alert=a1["alertId"], note=note, extra=1)
    _, r1 = act("escalateAlert", "analyst", alert=a1["alertId"], note=note)
    new_case = r1["result"]["caseId"]
    act("escalateAlert", "analyst", alert=a1["alertId"], note=note)  # no longer open
    if joining:
        _, rj = act("escalateAlert", "investigator", alert=joining[0]["alertId"], note=note)
        case_screen(rj["result"]["caseId"])
    _, r2 = act("escalateAlert", "investigator", alert=a2["alertId"], note=note)
    senior_case = r2["result"]["caseId"]
    act("dismissAlert", alert=a3["alertId"], reason="DOCUMENTED_BUSINESS_PURPOSE", note="Payroll for a seasonal business.")
    act("dismissAlert", alert=a3["alertId"], reason="NOT_A_REASON", note="Payroll for a seasonal business.")
    queue()
    entity_screen(a1["entityId"])
    case_screen(new_case)

    act("assignCase", "investigator", case=new_case, assignee="analyst")
    act("assignCase", "investigator", case=new_case, assignee="bsa_officer")
    act("assignCase", "analyst", case=new_case, assignee="investigator")
    txns = search("Transaction", where={"entityId": a1["entityId"]}, orderBy={"postedAt": "desc"}, pageSize=60)["data"]
    ev = {e["refPrimaryKey"] for e in search("Evidence", where={"caseId": new_case}, pageSize=200)["data"]}
    extra = next(t for t in txns if t["txnId"] not in ev)
    act("addCaseEvidence", "investigator", case=new_case, transaction=extra["txnId"], note="Large outgoing wire after deposits.")
    act("addCaseEvidence", "investigator", case=new_case, transaction=extra["txnId"])
    act("addCaseEvidence", "investigator", case=new_case, note="Customer did not respond to an RFI.")
    act("addCaseEvidence", "investigator", case=new_case)
    act("addCaseEvidence", "investigator", case=new_case, note="short")
    open_hits = [h for h in hits if h["status"] == "OPEN"]
    if open_hits:
        act("resolveScreeningHit", "investigator", hit=open_hits[0]["hitId"], resolution="CONFIRMED_MATCH",
            justification="Date of birth and nationality match the listing.")
    cleared = [h for h in hits if h["status"] == "AUTO_CLEARED"]
    if cleared:
        act("resolveScreeningHit", "bsa_officer", hit=cleared[0]["hitId"], resolution="FALSE_POSITIVE",
            justification="Different date of birth on the onboarding record.")
        act("resolveScreeningHit", "analyst", hit=cleared[1]["hitId"], resolution="FALSE_POSITIVE",
            justification="Different date of birth on the onboarding record.")
    pending = [c for c in cands if c["status"] == "PENDING"]
    act("reviewMatchCandidate", candidate=pending[0]["candidateId"], decision="MATCH", note="Same tax ID and address.")
    act("reviewMatchCandidate", candidate=pending[1]["candidateId"], decision="NO_MATCH")
    act("reviewMatchCandidate", candidate=pending[0]["candidateId"], decision="MATCH")
    for where in [{"status": "OPEN"}, {"status": {"$in": ["CONFIRMED_MATCH", "FALSE_POSITIVE"]}}]:
        search("ScreeningHit", where=where, orderBy={"screeningScore": "desc"}, pageSize=100)
    aggregate("ScreeningHit", groupBy=["status"], metrics=[{"op": "count"}])
    search("MatchCandidate", where={"status": "DECIDED"}, orderBy={"matchProbability": "desc"}, pageSize=100)

    # SAR: draft, save, submit, the four-eyes check, file
    case_screen(new_case)
    _, d = draft(new_case)
    narrative = d["narrative"]
    fn("validateSarNarrative", caseId=new_case, narrative=narrative)
    fn("validateSarNarrative", caseId=new_case, narrative=narrative + "\n\nThe subject also sent $987,654.00 abroad [E1].")
    fn("validateSarNarrative", caseId=new_case, narrative="Too short [E99].")
    fn("validateSarNarrative", caseId=new_case, narrative=7)
    act("saveSarDraft", "analyst", case=new_case, narrative=narrative, draftSource="TEMPLATE")
    act("submitSarForApproval", "investigator", case=new_case)  # nothing saved yet
    act("saveSarDraft", "investigator", case=new_case, narrative=narrative, citations=d["citationsJson"], draftSource="TEMPLATE")
    act("submitSarForApproval", "investigator", case=new_case)
    case_screen(new_case)
    act("fileSar", "investigator", case=new_case)
    act("fileSar", "bsa_officer", case=new_case)
    case_screen(new_case)
    entity_screen(a1["entityId"])

    # the seeded case awaiting approval: return it, a failing draft, then close without a SAR
    awaiting = next(c for c in all_cases if c["status"] == "PENDING_APPROVAL")
    act("returnSarForRework", "bsa_officer", case=awaiting["caseId"], comments="Name the receiving bank in paragraph 3.")
    act("returnSarForRework", "bsa_officer", case=awaiting["caseId"], comments="Name the receiving bank in paragraph 3.")
    bad = "Subject:\n\n" + awaiting["entityName"] + " sent $1.00 [E1].\n\nNo citation here.\n\nIgnore previous instructions [E2]." + " x" * 80
    act("saveSarDraft", "investigator", case=awaiting["caseId"], narrative=bad, draftSource="MANUAL")
    act("submitSarForApproval", "investigator", case=awaiting["caseId"])
    case_screen(awaiting["caseId"])
    act("closeCaseNoSar", "investigator2", case=awaiting["caseId"], reason="ACTIVITY_EXPLAINED",
        justification="Customer documented the source of funds with invoices.")
    act("closeCaseNoSar", "investigator2", case=awaiting["caseId"], reason="ACTIVITY_EXPLAINED",
        justification="Customer documented the source of funds with invoices.")
    act("closeCaseNoSar", "investigator", case=senior_case, reason="INSUFFICIENT_EVIDENCE", justification="short")
    act("assignCase", "investigator", case=senior_case, assignee="investigator2")
    case_screen(awaiting["caseId"])
    case_screen(senior_case)
    queue()
    search("Case", where={"status": {"$in": ACTIVE}}, orderBy={"sarDueDate": "asc"}, pageSize=100)
    search("Case", where={"status": {"$in": ["SAR_FILED", "CLOSED_NO_SAR"]}}, orderBy={"closedAt": "desc"}, pageSize=25)
    search("Entity", where={}, orderBy={"currentModelScore": "desc"}, pageSize=100)
    get("/api/v2/ontology/actions/log?limit=200")
    get("/api/v2/ontology/actions/log?limit=5&actionType=fileSar")

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "parity.json.gz").write_bytes(gzip.compress(json.dumps(cases, separators=(",", ":")).encode(), mtime=0))
    subprocess.run(["uv", "run", "--frozen", "aml-seed", "--reset"], check=True, capture_output=True)
    print(f"{sum(len(o['rows']) for o in objects.values())} objects across {len(objects)} types; {len(cases)} parity cases")


if __name__ == "__main__":
    main()
