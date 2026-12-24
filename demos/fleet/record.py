"""Record a running Fleet Readiness stack into fixtures for the portfolio's click-through demo.

The demo runs the platform's Ontology emulator in the browser (demos/fleet/overlay/lib/emulator),
so this script saves what that port starts from and what it is checked against:

  * fixtures/data/: the ontology spec, every object, and responses that don't depend on the
    objects (personas, ontology metadata, pipeline reports, copilot suggestions), plus the
    transfer plans for the planner's horizons, used until the visitor changes something;
  * fixtures/parity.json.gz: real requests and responses: reads on the seeded data, then a
    scripted run of every Action (refusals included) with reads in between. demos/fleet/parity.mjs
    replays them through the port and fails on any difference; scripts/fleet.mjs runs it first.

Start the stack with RATE_LIMIT_PER_MINUTE=1000000, then from the platform's checkout:

    uv run --frozen python /path/to/portfolio-site/demos/fleet/record.py http://localhost:8101

The script reseeds the database (`fleet-seed --reset`) before recording.
"""

from __future__ import annotations

import gzip
import json
import subprocess
import sys
from pathlib import Path

import httpx
import yaml

API = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8101"
OUT = Path(__file__).resolve().parent / "fixtures"
HORIZONS = [24, 48, 72, 120]  # the planner's buttons
ASSET_TYPES = ["RW-60", "MTV-5T", "LTV-4", "GEN-60K", "MHE-10K"]

client = httpx.Client(base_url=API, timeout=60)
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


def get(path: str, persona: str = "planner") -> object:
    return call(persona, "GET", path)[1]


def search(t: str, persona: str = "planner", **opts: object) -> dict:
    return call(persona, "POST", f"/api/v2/ontology/objects/{t}/search", {"pageSize": 100, **opts})[1]  # type: ignore[return-value]


def aggregate(t: str, persona: str = "planner", **opts: object) -> dict:
    return call(persona, "POST", f"/api/v2/ontology/objects/{t}/aggregate", opts)[1]  # type: ignore[return-value]


def fn(name: str, persona: str = "planner", **params: object) -> tuple[int, object]:
    return call(persona, "POST", f"/api/v2/ontology/functions/{name}/execute", {"parameters": params})


def act(name: str, persona: str = "planner", mode: str = "VALIDATE_AND_EXECUTE", **params: object) -> tuple[int, dict]:
    body = {"parameters": params, "options": {"mode": mode, "returnEdits": "ALL"}, "origin": "ui"}
    return call(persona, "POST", f"/api/v2/ontology/actions/{name}/apply", body)  # type: ignore[return-value]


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


def main() -> None:
    subprocess.run(["uv", "run", "--frozen", "fleet-seed", "--reset"], check=True, capture_output=True)
    spec = yaml.safe_load(Path("foundry/ontology/ontology.yaml").read_text())
    write("data/spec.json", spec)
    types = [ot["apiName"] for ot in spec["objectTypes"]]
    objects = {t: snapshot(t) for t in types}
    write("data/objects.json", objects)

    static = {
        "personas": client.get("/api/auth/personas").json(),
        "ontology": get("/api/v2/ontology"),
        "builds": get("/api/pipeline/builds"),
        "lineage": get("/api/pipeline/lineage"),
        "datasets": get("/api/pipeline/datasets"),
        "suggestions": get("/api/copilot/suggestions"),
        "chatMiss": call("planner", "POST", "/api/copilot/chat",
                         {"messages": [{"role": "user", "content": "How many assets are not mission capable right now?"}]})[1],
    }
    write("data/static.json", static)
    write("data/plans.json", {str(h): fn("recommendPartTransfers", horizonHours=h)[1]["value"] for h in HORIZONS})  # type: ignore[index]

    def rows(t: str) -> list[dict]:
        o = objects[t]
        return [dict(zip(o["properties"], r, strict=True)) for r in o["rows"]]

    assets, wos, techs = rows("Asset"), rows("WorkOrder"), rows("Technician")

    # --- reads on the seeded data, as the screens make them -----------------------------------
    for persona in ["analyst", "planner", "commander", "admin"]:
        get("/api/auth/me", persona)
    for at in ["", *ASSET_TYPES]:
        fn("fleetReadinessByDepot", **({"assetType": at} if at else {}))
        for depot in [None, "FAY", "KIL"]:
            dw = {"depotId": depot} if depot else {}
            tw = {"assetType": at} if at else {}
            search("Asset", where={"readinessStatus": "NMCS", **dw, **tw}, orderBy={"missionPriorityWeight": "desc"},
                   pageSize=8, select=["assetId", "assetType", "depotId", "readinessStatus", "missionPriorityWeight",
                                       "daysDown", "awaitingPartsQty"])
            search("Mission", where={"shortfall": {"$gt": 0}, **dw, **({"assetTypeRequired": at} if at else {})},
                   orderBy={"priority": "asc"}, pageSize=8)
            search("Asset", where={"statusMismatch": True, **dw}, pageSize=1, select=["assetId"])
    sorts = [{"readinessScore": "asc"}, {"missionPriorityWeight": "desc"}, {"daysDown": "desc"}, {"assetId": "asc"}]
    filters = [{}, {"readinessStatus": "NMCS"}, {"readinessStatus": "FMC", "depotId": "TAC"}, {"assetType": "RW-60"},
               {"statusMismatch": True}, {"assetId": {"$startsWith": "MTV"}}, {"assetId": {"$startsWith": "ZZZ"}}]
    for order in sorts:
        for where in filters:
            page = search("Asset", where=where, orderBy=order, pageSize=50)
            if page.get("nextPageToken"):
                page2 = search("Asset", where=where, orderBy=order, pageSize=50, pageToken=page["nextPageToken"])
                if page2.get("nextPageToken"):
                    search("Asset", where=where, orderBy=order, pageSize=50, pageToken=page2["nextPageToken"])
    for depot in ["", "FAY", "CBG"]:
        dw = {"depotId": depot} if depot else {}
        aggregate("WorkOrder", groupBy=["status"], metrics=[{"op": "count"}], where={"isOpen": True, **dw})
        for queue in ["open", "in_work", "awaiting_parts", "parts_in_transit"]:
            search("WorkOrder", where={"status": queue, **dw}, orderBy={"priority": "asc", "openedAt": "asc"})
    search("PartTransfer", where={"status": "in_transit"}, orderBy={"eta": "asc"})
    sample = assets[::16] + [a for a in assets if a["readinessStatus"] == "NMCS"][:6]
    for a in sample:
        aid = a["assetId"]
        get(f"/api/v2/ontology/objects/Asset/{aid}")
        fn("readinessScore", assetId=aid)
        get(f"/api/v2/ontology/objects/Asset/{aid}/links/workOrders?pageSize=300")
    for a in assets:  # the score function on every asset: cheap, and it pins the rounding
        fn("readinessScore", assetId=a["assetId"])
    for overrides in [{"status": "FMC"}, {"mtbfRatio": 0.4, "pmOverdueDays": 45}, {"faultTrendRatio": 2.5},
                      {"status": "NMCS", "mtbfRatio": 1.2, "faultTrendRatio": 0.5, "pmOverdueDays": 0}]:
        fn("readinessScore", assetId=sample[1]["assetId"], overrides=overrides)
    fn("readinessScore", assetId=sample[1]["assetId"], overrides={"speed": 3})
    fn("readinessScore", assetId="NOPE-0000")
    get("/api/v2/ontology/objects/Asset/NOPE-0000")
    get("/api/v2/ontology/objects/WorkOrder/WO-0000001/links/asset")
    get(f"/api/v2/ontology/objects/Depot/FAY/links/assets?pageSize=20&orderBy=readinessScore:desc")
    for link in ["workOrders", "inventoryPositions", "technicians", "missions", "nope"]:
        get(f"/api/v2/ontology/objects/Depot/KIL/links/{link}?pageSize=5")
    part = next(w["awaitingPartNumber"] for w in wos if w["awaitingPartNumber"])
    search("InventoryPosition", where={"partNumber": part, "qtyAvailable": {"$gt": 0}},
           orderBy={"qtyAvailable": "desc"}, pageSize=20)
    for t, pk, prefix in [("Asset", "assetId", "RW"), ("WorkOrder", "workOrderId", "WO-00001"), ("Part", "partNumber", "1"),
                          ("Technician", "technicianId", "T00"), ("Depot", "depotId", ""), ("PartTransfer", "transferId", "PT")]:
        search(t, where={pk: {"$startsWith": prefix}} if prefix else {}, pageSize=8)
    # operators and errors the UI doesn't send but the copilot's tools can
    search("WorkOrder", where={"$or": [{"priority": 1}, {"faultCode": {"$startsWith": "ENG"}}], "isOpen": True}, pageSize=20)
    search("WorkOrder", where={"$not": {"status": "closed"}, "notes": {"$isNull": False}}, pageSize=20)
    search("WorkOrder", where={"technicianId": {"$ne": "T0058"}, "laborHours": {"$gte": 30, "$lt": 31}}, pageSize=20)
    search("WorkOrder", where={"openedAt": {"$gte": "2026-11-01T00:00:00", "$lt": "2026-11-15"}}, orderBy={"openedAt": "desc"}, pageSize=20)
    search("Part", where={"nomenclature": {"$containsAnyTerm": "PUMP relay"}}, pageSize=50)
    search("Part", where={"nomenclature": {"$contains": "ASSEMBLY"}}, pageSize=50)
    search("Asset", where={"depotId": {"$in": ["FAY", "TAC"]}, "daysDown": {"$isNull": True}}, pageSize=5)
    search("Asset", where={"depotId": {"$in": []}}, pageSize=5)
    search("Asset", where={"bogus": 1})
    search("Asset", where={"readinessScore": "high"})
    search("Asset", pageToken="not-a-token")
    search("Asset", pageSize=0)
    search("Asset", select=["assetId", "bogus"])
    search("Nope")
    aggregate("Asset", groupBy=["depotId", "readinessStatus"],
              metrics=[{"op": "count"}, {"op": "avg", "property": "readinessScore"}])
    aggregate("Asset", groupBy=["assetType"], metrics=[{"op": "count"}, {"op": "min", "property": "readinessScore"},
                                                       {"op": "max", "property": "daysDown"}, {"op": "sum", "property": "awaitingPartsQty"}])
    aggregate("Asset", where={"readinessStatus": {"$in": ["NMCM", "NMCS"]}})
    aggregate("InventoryPosition", groupBy=["depotId"], metrics=[{"op": "sum", "property": "qtyAvailable"}])
    aggregate("Asset", metrics=[{"op": "avg", "property": "assetType"}])
    get("/api/v2/ontology/actions/log?limit=200")

    # --- every Action, as the planner and the forms submit them --------------------------------
    plan = fn("recommendPartTransfers", horizonHours=48)[1]["value"]["recommended"]["transfers"]  # type: ignore[index]

    def transfer_params(t: dict) -> dict:
        return {"part": t["partNumber"], "fromDepot": t["originDepotId"], "toDepot": t["destinationDepotId"],
                "quantity": t["quantity"], **({"workOrder": t["workOrderId"]} if t.get("workOrderId") else {})}

    act("transferPart", mode="VALIDATE_ONLY", **transfer_params(plan[0]))
    act("transferPart", "analyst", **transfer_params(plan[0]))
    act("transferPart", **{**transfer_params(plan[0]), "toDepot": plan[0]["originDepotId"]})
    act("transferPart", **{**transfer_params(plan[0]), "quantity": 9999})
    act("transferPart", **{**transfer_params(plan[0]), "quantity": 1.5, "colour": "red"})
    applied = [act("transferPart", **transfer_params(t))[1] for t in plan]
    act("transferPart", **transfer_params(plan[0]))  # the work order is no longer awaiting the part
    for h in HORIZONS:
        fn("recommendPartTransfers", horizonHours=h)
    fn("recommendPartTransfers", horizonHours=0.5)
    fn("fleetReadinessByDepot")
    aggregate("WorkOrder", groupBy=["status"], metrics=[{"op": "count"}], where={"isOpen": True})
    search("WorkOrder", where={"status": "parts_in_transit"}, orderBy={"priority": "asc", "openedAt": "asc"})
    search("PartTransfer", where={"status": "in_transit"}, orderBy={"eta": "asc"})
    first = applied[0]["result"]["transferId"]
    act("receivePartTransfer", transfer=first)
    act("receivePartTransfer", transfer=first)  # already received
    get(f"/api/v2/ontology/objects/PartTransfer/{first}")

    skill = {"RW-60": "rotary", "MTV-5T": "ground", "LTV-4": "ground", "GEN-60K": "power", "MHE-10K": "ground"}
    by_id = {a["assetId"]: a for a in assets}
    open_wos = [w for w in wos if w["status"] == "open"]
    target = open_wos[0]
    qualified = next(t for t in techs if t["depotId"] == target["depotId"]
                     and t["skill"] == skill[by_id[target["assetId"]]["assetType"]])
    other = next(t for t in techs if t["depotId"] != target["depotId"])
    act("assignTechnician", workOrder=target["workOrderId"], technician=other["technicianId"])
    act("assignTechnician", workOrder=target["workOrderId"], technician=qualified["technicianId"])
    in_work = next(w for w in wos if w["status"] == "in_work")
    act("completeWorkOrder", workOrder=in_work["workOrderId"], laborHours=4.5, notes="Replaced and tested.")
    act("completeWorkOrder", workOrder=target["workOrderId"], laborHours=0)
    act("completeWorkOrder", workOrder=target["workOrderId"], laborHours=2, notes="Done")
    awaiting = next(w for w in wos if w["status"] == "awaiting_parts" and w["workOrderId"] not in
                    {t.get("workOrderId") for t in plan})
    act("completeWorkOrder", workOrder=awaiting["workOrderId"], laborHours=2)
    fmc = next(a for a in assets if a["readinessStatus"] == "FMC" and a["assetType"] == "RW-60")
    rw_part = next(p for p in rows("Part") if p["compatibleAssetType"] == "RW-60")
    other_part = next(p for p in rows("Part") if p["compatibleAssetType"] != "RW-60")
    act("createWorkOrder", asset=fmc["assetId"], workOrderType="corrective", faultCode="HYD-LEAK", priority=2,
        notes="Seep at the tail rotor servo.")
    act("createWorkOrder", asset=fmc["assetId"], workOrderType="corrective", faultCode="HYD-LEAK", priority=1,
        awaitingPartNumber=rw_part["partNumber"], awaitingQty=2)
    act("createWorkOrder", asset=fmc["assetId"], workOrderType="corrective", faultCode="X", priority=1,
        awaitingPartNumber=other_part["partNumber"])
    act("createWorkOrder", asset="NOPE-0000", workOrderType="sideways", faultCode="", priority=7)
    get(f"/api/v2/ontology/objects/Asset/{fmc['assetId']}")
    get(f"/api/v2/ontology/objects/Asset/{fmc['assetId']}/links/workOrders?pageSize=300")
    fn("readinessScore", assetId=fmc["assetId"])
    act("updateAssetStatus", asset=sample[2]["assetId"], reportedStatus="NMCM", justification="Grounded pending inspection.")
    act("updateAssetStatus", "commander", asset=sample[2]["assetId"], reportedStatus="NMCM",
        justification="Grounded pending inspection.")
    act("updateAssetStatus", "commander", asset=sample[2]["assetId"], reportedStatus="NMCM", justification="no")
    # a stock move with no work order, then its receipt into the destination's inventory
    drawn = {(t["originDepotId"], t["partNumber"]) for t in plan}
    pos = next(p for p in rows("InventoryPosition")
               if (p["qtyAvailable"] or 0) >= 2 and (p["depotId"], p["partNumber"]) not in drawn)
    lanes = rows("TransferLane")
    lane = next(ln for ln in lanes if ln["originDepotId"] == pos["depotId"])
    _, moved = act("transferPart", part=pos["partNumber"], fromDepot=pos["depotId"], toDepot=lane["destinationDepotId"], quantity=2)
    act("receivePartTransfer", transfer=moved["result"]["transferId"])
    act("transferPart", part=pos["partNumber"], fromDepot=pos["depotId"], toDepot=pos["depotId"], quantity=1)
    search("InventoryPosition", where={"partNumber": pos["partNumber"]}, orderBy={"qtyAvailable": "desc"})
    search("PartTransfer", orderBy={"requestedAt": "desc"})
    get("/api/v2/ontology/actions/log?limit=200")
    get("/api/v2/ontology/actions/log?limit=200&actionType=transferPart")
    fn("fleetReadinessByDepot")
    for at in ASSET_TYPES:
        fn("fleetReadinessByDepot", assetType=at)
    search("Asset", where={}, orderBy={"readinessScore": "asc"}, pageSize=50)
    fn("nope")

    with gzip.open(OUT / "parity.json.gz", "wt", encoding="utf-8") as f:  # a few MB as plain JSON
        json.dump(cases, f, separators=(",", ":"), ensure_ascii=False)
    subprocess.run(["uv", "run", "--frozen", "fleet-seed", "--reset"], check=True, capture_output=True)
    n = sum(len(o["rows"]) for o in objects.values())
    print(f"{n} objects across {len(types)} types; {len(cases)} parity cases")


if __name__ == "__main__":
    main()
