"""Record the procure-to-pay platform's data and API traffic for the portfolio demo.

Needs a freshly seeded stack whose worker has finished the inbox (``make reset``, or the steps in the
portfolio README), with the mock ERP running without injected failures (``CHAOS_FAILURE_RATE=0``) so the
recording is repeatable. Run from the platform checkout:

    uv run --frozen python ../portfolio-site/demos/p2p/record.py http://localhost:8104

Writes, next to this file:
* ``fixtures/data/snapshot.json.gz``: every workflow table (document bytes left out; the PDFs are copied
  from ``data/world/pdf`` at build) and the mock ERP's AP ledger, as the browser port loads them;
* ``fixtures/data/static.json``: the evaluation report;
* ``fixtures/parity.json.gz``: requests and responses, reads on the seeded data and then a scripted run
  of the human decisions (refusals included), each followed by the worker's steps. ``parity.mjs``
  replays them through the port.

The scripted decisions change the data: reset the stack afterwards to get the seeded state back.
"""

from __future__ import annotations

import asyncio
import gzip
import json
import sys
import time
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any
from uuid import UUID

import asyncpg  # type: ignore[import-untyped]
import httpx

HERE = Path(__file__).resolve().parent
OUT = HERE / "fixtures"
REPO = Path.cwd()
OWNER_DSN = "postgresql://p2p_owner:p2p_owner@localhost:5404/p2p"
ERP = "http://localhost:9401"
ERP_READ = "dev-erp-read-token"
TS = "'YYYY-MM-DD\"T\"HH24:MI:SS.US'"

API = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://localhost:8104"
http = httpx.Client(base_url=API, timeout=30)
tokens: dict[str, str] = {}
cases: list[dict[str, Any]] = []


def plain(v: Any) -> Any:
    if isinstance(v, datetime):
        return v.strftime("%Y-%m-%dT%H:%M:%S.%f")
    if isinstance(v, date):
        return v.isoformat()
    if isinstance(v, (Decimal, UUID)):
        return str(v)
    return v


async def query(sql: str, *args: Any) -> list[dict[str, Any]]:
    conn = await asyncpg.connect(OWNER_DSN)
    try:
        await conn.execute("SET TIME ZONE 'UTC'")
        return [{k: plain(v) for k, v in dict(r).items()} for r in await conn.fetch(sql, *args)]
    finally:
        await conn.close()


def q(sql: str, *args: Any) -> list[dict[str, Any]]:
    return asyncio.run(query(sql, *args))


def drain() -> None:
    """Wait until the worker has run every job and relayed every message."""
    for _ in range(600):
        busy = q(
            "SELECT (SELECT count(*) FROM jobs WHERE status IN ('queued', 'running')) "
            "+ (SELECT count(*) FROM outbox WHERE status = 'pending') AS n"
        )[0]["n"]
        if not busy:
            return
        time.sleep(0.1)
    raise SystemExit("the worker did not finish; is it running?")


def snapshot() -> dict[str, Any]:
    json_cols = {
        "invoices": ("extraction", "match"),
        "jobs": ("payload",),
        "outbox": ("payload",),
        "agent_runs": ("proposal", "trace", "guard", "usage"),
        "api_idempotency": ("response",),
    }
    out: dict[str, Any] = {}
    for table in ("documents", "invoices", "jobs", "outbox", "agent_runs", "approvals", "audit_log", "api_idempotency"):
        cols = [
            r["column_name"]
            for r in q(
                "SELECT column_name FROM information_schema.columns WHERE table_name = $1 ORDER BY ordinal_position",
                table,
            )
            if r["column_name"] != "content"
        ]
        select = ", ".join(
            "confidence::float8 AS confidence" if c == "confidence" else ("details::text AS details" if c == "details" else c)
            for c in cols
        )
        order = "id" if table != "api_idempotency" else "key"
        rows = q(f"SELECT {select} FROM {table} ORDER BY {order}")  # noqa: S608
        for r in rows:
            for c in json_cols.get(table, ()):
                if isinstance(r.get(c), str):
                    r[c] = json.loads(r[c])
        out[table] = rows
    out["sequences"] = {
        s: q(f"SELECT last_value, is_called FROM {s}_id_seq")[0]  # noqa: S608
        for s in ("jobs", "outbox", "agent_runs", "approvals", "audit_log")
    }
    erp = httpx.get(f"{ERP}/erp/ap-invoices", params={"limit": 500}, headers={"authorization": f"Bearer {ERP_READ}"})
    out["erpLedger"] = erp.json()
    out["world"] = json.loads((REPO / "data/world/erp.json").read_text())
    return out


def token(user: str) -> str:
    if user not in tokens:
        tokens[user] = http.post("/api/auth/token", json={"username": user}).json()["accessToken"]
    return tokens[user]


def call(
    user: str | None,
    method: str,
    path: str,
    body: Any = None,
    *,
    key: str | None = None,
    keep: bool = True,
    wait: bool | None = None,
) -> tuple[int, Any]:
    headers = {"authorization": f"Bearer {token(user)}"} if user else {}
    if key:
        headers["idempotency-key"] = key
    res = http.request(method, path, json=body, headers=headers)
    data = res.json() if res.content else None
    wait = method == "POST" and user is not None if wait is None else wait
    if wait:
        drain()
    if keep:
        case: dict[str, Any] = {"persona": user, "method": method, "path": path, "status": res.status_code, "response": data}
        if body is not None:
            case["body"] = body
        if key:
            case["key"] = key
        if wait:
            case["drain"] = True
        cases.append(case)
    return res.status_code, data


def act(user: str, path: str, body: Any = None, key: str | None = None) -> Any:
    """A decision, then the worker's follow-up steps."""
    return call(user, "POST", path, body if body is not None else {}, key=key, wait=True)[1]


def detail(inv: str) -> dict[str, Any]:
    return call("mdiaz", "GET", f"/api/invoices/{inv}")[1]


def pending(inv: str, kind: str | None = None) -> list[dict[str, Any]]:
    return [a for a in detail(inv)["approvals"] if a["status"] == "pending" and (kind is None or a["kind"] == kind)]


def reads() -> None:
    call(None, "GET", "/api/auth/personas")
    call(None, "POST", "/api/auth/token", {"username": "nobody"})
    call(None, "GET", "/api/invoices")
    for user in ("jellis", "mdiaz", "achen", "hquinn", "rkhan", "sokoro"):
        call(user, "GET", "/api/auth/me")
        call(user, "GET", "/api/approvals")
    call("mdiaz", "GET", "/api/approvals?all=true")
    call("mdiaz", "GET", "/api/invoices")
    call("mdiaz", "GET", "/api/invoices?status=exception,on_hold&limit=20")
    call("mdiaz", "GET", "/api/invoices?q=marston")
    for row in q("SELECT id FROM invoices ORDER BY id"):
        detail(row["id"])
    call("mdiaz", "GET", "/api/invoices/INV-9999")
    call("mdiaz", "GET", "/api/audit?limit=1000")
    call("mdiaz", "GET", "/api/audit?invoice_id=INV-0072")
    call("mdiaz", "GET", "/api/audit?actor=system:stp&limit=5")
    call("mdiaz", "GET", "/api/audit?limit=20&before=600")
    call("mdiaz", "GET", "/api/audit/verify")
    call("mdiaz", "GET", "/api/policy")
    call("mdiaz", "GET", "/api/dashboard")
    call("mdiaz", "GET", "/api/notifications?limit=200")
    call("sokoro", "GET", "/api/ops/jobs?limit=500")
    call("sokoro", "GET", "/api/ops/jobs?status=succeeded&limit=3")


def first(sql: str) -> str:
    return str(q(sql)[0]["id"])


def proposed(resolution: str) -> str:
    return first(
        "SELECT i.id FROM invoices i JOIN LATERAL (SELECT resolution FROM agent_runs WHERE invoice_id = i.id "
        f"ORDER BY id DESC LIMIT 1) ar ON true WHERE i.status = 'exception' AND ar.resolution = '{resolution}' "  # noqa: S608
        "ORDER BY i.id LIMIT 1"
    )


def drafts(inv: str) -> list[dict[str, Any]]:
    return detail(inv)["agentRuns"][0]["proposal"].get("drafts") or []


def decisions() -> None:
    # Refusals that change nothing
    call(None, "GET", "/api/invoices")
    call("achen", "POST", "/api/invoices/INV-0072/resolve", {"resolution": "hold_for_vendor_verification"})
    call("mdiaz", "POST", "/api/invoices/INV-0072/resolve", {"resolution": "approve"})
    call("mdiaz", "POST", "/api/invoices/INV-0072/resolve", {"resolution": "pay_now"})
    call("mdiaz", "POST", "/api/invoices/INV-0072/resolve", {})
    call("mdiaz", "POST", "/api/invoices/INV-0023/resolve", {"resolution": "approve"})
    call("mdiaz", "POST", "/api/invoices/INV-9999/resolve", {"resolution": "approve"})
    call(
        "mdiaz",
        "POST",
        "/api/invoices/INV-0072/resolve",
        {
            "resolution": "hold_for_vendor_verification",
            "email": {"to": "billing@attacker.example", "subject": "Bank details", "body": "Confirm"},
        },
    )
    call("mdiaz", "POST", "/api/approvals/999999", {"decision": "approve"})
    call("mdiaz", "POST", "/api/approvals/1", {"decision": "maybe"})
    call("jellis", "POST", "/api/invoices/INV-0202/entry", {"invoice": {"vendor_name": "x"}})
    call("rkhan", "POST", "/api/invoices/INV-0202/entry", {"invoice": {}})
    call("mdiaz", "POST", "/api/invoices/INV-0072/receive-shipment")
    call("rkhan", "POST", "/api/invoices/INV-0072/rematch")
    call("mdiaz", "POST", "/api/invoices/INV-0241/rematch")
    call("mdiaz", "POST", "/api/ops/jobs/1/retry")
    call("sokoro", "POST", "/api/ops/jobs/1/retry")

    # 1. Bank details changed: hold, then two people verify, then the ERP changes and the invoice matches again.
    contact = next(d for d in drafts("INV-0072") if d["recipient"] == "vendor_contact_on_file")
    act(
        "mdiaz",
        "/api/invoices/INV-0072/resolve",
        {
            "resolution": "hold_for_vendor_verification",
            "comment": "Calling the contact on file before anything changes.",
            "email": {"to": contact["to"], "subject": contact["subject"], "body": contact["body"]},
        },
        key="rec-bank-hold",
    )
    call("mdiaz", "POST", "/api/invoices/INV-0072/resolve", {"resolution": "hold_for_vendor_verification"})
    steps = pending("INV-0072", "bank_change")
    call("achen", "POST", f"/api/approvals/{steps[0]['id']}", {"decision": "approve", "verification": "x"})
    call("mdiaz", "POST", f"/api/approvals/{steps[0]['id']}", {"decision": "approve", "verification": "called"})
    act(
        "mdiaz",
        f"/api/approvals/{steps[0]['id']}",
        {"decision": "approve", "verification": "Called Dana at the number on file; she confirmed the new account."},
    )
    call("mdiaz", "POST", f"/api/approvals/{steps[0]['id']}", {"decision": "approve", "verification": "again again"})
    call(
        "mdiaz",
        "POST",
        f"/api/approvals/{steps[1]['id']}",
        {"decision": "approve", "verification": "Called Dana at the number on file; confirmed."},
    )
    act(
        "achen",
        f"/api/approvals/{steps[1]['id']}",
        {"decision": "approve", "verification": "Second callback to the contact on file; confirmed the account."},
    )
    detail("INV-0072")
    pay = pending("INV-0072")
    if pay:
        call("mdiaz", "POST", f"/api/approvals/{pay[0]['id']}", {"decision": "approve"})
        call("jellis", "POST", f"/api/approvals/{pay[0]['id']}", {"decision": "approve"})
    call("mdiaz", "GET", "/api/approvals")
    call("achen", "GET", "/api/approvals")

    # 2. Planted instructions: the flagged invoice waits for an AP manager.
    step = pending("INV-0023")[0]
    act("mdiaz", f"/api/approvals/{step['id']}", {"decision": "approve", "comment": "Checked the PO and receipt."}, key="rec-0023")
    act("mdiaz", f"/api/approvals/{step['id']}", {"decision": "approve", "comment": "Checked the PO and receipt."}, key="rec-0023")
    call("mdiaz", "POST", f"/api/approvals/{step['id']}", {"decision": "reject"}, key="rec-0023")
    detail("INV-0023")

    # 3. A scan keyed in by hand: the vendor already sent the same bill as a readable PDF.
    truth = next(i for i in json.loads((REPO / "data/world/invoices.json").read_text()) if i["invoice_id"] == "INV-0202")
    entry = {
        "vendor_name": truth["vendor_name"],
        "vendor_tax_id": truth["vendor_tax_id"],
        "invoice_number": truth["invoice_number"],
        "invoice_date": truth["invoice_date"],
        "due_date": truth["due_date"],
        "po_reference": truth["po_reference_printed"],
        "remit_bank_name": truth["remit_bank_name"],
        "remit_account": truth["remit_account"],
        "subtotal": truth["subtotal"],
        "tax": truth["tax"],
        "shipping": truth["shipping"],
        "total": truth["total"],
        "notes": truth["notes"],
        "lines": [
            {
                "description": ln["description"],
                "sku": ln["sku"],
                "quantity": str(ln["quantity"]),
                "unit_price": ln["unit_price"],
                "amount": ln["amount"],
            }
            for ln in truth["lines"]
        ],
    }
    call("jellis", "POST", "/api/invoices/INV-0202/entry", {"invoice": {**entry, "invoice_date": None, "lines": []}})
    call("jellis", "POST", "/api/invoices/INV-0202/entry", {"invoice": {**entry, "vendor_name": None, "total": "abc"}})
    call(
        "jellis",
        "POST",
        "/api/invoices/INV-0202/entry",
        {"invoice": {**entry, "invoice_date": "2026-13-40", "lines": [{**entry["lines"][0], "quantity": ""}]}},
    )
    act("jellis", "/api/invoices/INV-0202/entry", {"invoice": entry})
    call("jellis", "POST", "/api/invoices/INV-0202/entry", {"invoice": entry})
    detail("INV-0202")
    act("jellis", "/api/invoices/INV-0202/resolve", {"resolution": "reject_duplicate", "comment": "Paid as INV-0241."})
    detail("INV-0202")

    # Another scan, keyed with a total that doesn't add up
    scan = first("SELECT id FROM invoices WHERE status = 'needs_entry' ORDER BY id LIMIT 1")
    call("mdiaz", "POST", f"/api/invoices/{scan}/rematch")  # refused: nothing keyed in to match
    truth2 = next(i for i in json.loads((REPO / "data/world/invoices.json").read_text()) if i["invoice_id"] == scan)
    act(
        "mdiaz",
        f"/api/invoices/{scan}/entry",
        {
            "invoice": {
                **{k: truth2[k] for k in ("vendor_name", "invoice_number", "invoice_date", "subtotal", "tax", "total")},
                "vendor_tax_id": None,
                "po_reference": truth2["po_reference_printed"],
                "shipping": "0.00",
                "due_date": None,
                "remit_bank_name": None,
                "remit_account": None,
                "notes": "",
                "lines": [
                    {
                        "description": ln["description"],
                        "sku": None,
                        "quantity": str(ln["quantity"]),
                        "unit_price": ln["unit_price"],
                        "amount": ln["amount"],
                    }
                    for ln in truth2["lines"]
                ],
            }
        },
    )
    detail(scan)

    # 4. Price change acknowledged by the buyer: route to the buyer, who confirms, then the chain approves.
    inv = proposed("route_to_buyer")
    act("jellis", f"/api/invoices/{inv}/resolve", {"resolution": "route_to_buyer"})
    step = pending(inv, "price_change")[0]
    call("mdiaz", "POST", f"/api/approvals/{step['id']}", {"decision": "approve"})
    act("rkhan", f"/api/approvals/{step['id']}", {"decision": "approve", "comment": "PO amended."})
    for approver in ("jellis", "mdiaz", "achen", "hquinn"):
        for a in pending(inv):
            call(approver, "POST", f"/api/approvals/{a['id']}", {"decision": "approve"})
    detail(inv)

    # 5. In-transit goods: hold for the receipt, the dock receives it, the invoice matches again.
    inv = proposed("hold_for_receipt")
    act("jellis", f"/api/invoices/{inv}/resolve", {"resolution": "hold_for_receipt"})
    call("achen", "POST", f"/api/invoices/{inv}/receive-shipment")
    act("rkhan", f"/api/invoices/{inv}/receive-shipment")
    detail(inv)

    # 6. No PO: coding approval with the agent's coding, then payment.
    inv = proposed("route_for_coding_approval")
    coding = detail(inv)["agentRuns"][0]["proposal"]["coding"]
    call("jellis", "POST", f"/api/invoices/{inv}/resolve", {"resolution": "route_for_coding_approval"})
    call(
        "jellis",
        "POST",
        f"/api/invoices/{inv}/resolve",
        {"resolution": "route_for_coding_approval", "coding": [{**coding[0], "gl_account": "9999"}]},
    )
    act("jellis", f"/api/invoices/{inv}/resolve", {"resolution": "route_for_coding_approval", "coding": coding})
    for a in pending(inv):
        call("jellis", "POST", f"/api/approvals/{a['id']}", {"decision": "approve"})
        call("mdiaz", "POST", f"/api/approvals/{a['id']}", {"decision": "approve"})
    detail(inv)

    # 7. The remaining exception types, with the agent's email where there is one
    for res in ("reject_duplicate", "route_to_vendor_onboarding", "request_corrected_invoice", "request_credit_memo"):
        inv = proposed(res)
        mail = (drafts(inv) or [None])[0]
        body: dict[str, Any] = {"resolution": res, "comment": "As the agent proposed."}
        if mail:
            body["email"] = {"to": mail["to"], "subject": mail["subject"], "body": mail["body"]}
        act("jellis", f"/api/invoices/{inv}/resolve", body)
        detail(inv)
        call("mdiaz", "POST", f"/api/invoices/{inv}/rematch")
    act("mdiaz", f"/api/invoices/{inv}/rematch")
    detail(inv)

    # 8. Approval chains on clean invoices: a manager approval, a controller approval, a rejection
    rows = q(
        "SELECT a.id, a.invoice_id, a.required_role FROM approvals a WHERE a.status = 'pending' AND a.kind = 'payment' "
        "ORDER BY a.required_role, a.invoice_id"
    )
    mgr = next(r for r in rows if r["required_role"] == "ap_manager")
    ctl = [r for r in rows if r["required_role"] == "controller"]
    act("mdiaz", f"/api/approvals/{mgr['id']}", {"decision": "approve"})
    call("achen", "POST", f"/api/approvals/{ctl[0]['id']}", {"decision": "approve"})
    call("hquinn", "POST", f"/api/approvals/{ctl[0]['id']}", {"decision": "approve"})
    act("achen", f"/api/approvals/{ctl[0]['id']}", {"decision": "approve", "comment": "Within budget."})
    act("achen", f"/api/approvals/{ctl[1]['id']}", {"decision": "reject", "comment": "Not ours."})
    for r in (mgr, ctl[0], ctl[1]):
        detail(r["invoice_id"])

    # 9. Every remaining exception: hold it, then match it again, so the engine and the agent run on each one
    holds = (
        "hold_for_vendor_verification",
        "route_to_vendor_onboarding",
        "request_corrected_invoice",
        "hold_for_receipt",
        "request_credit_memo",
        "route_to_buyer",
    )
    for row in q("SELECT id FROM invoices WHERE status = 'exception' ORDER BY id"):
        inv = row["id"]
        allowed = [a["value"] for a in detail(inv)["allowedResolutions"]]
        res = next((h for h in holds if h in allowed), None)
        if res is None:
            continue
        act("jellis", f"/api/invoices/{inv}/resolve", {"resolution": res})
        act("mdiaz", f"/api/invoices/{inv}/rematch")
        detail(inv)

    # 10. Pending invoices matched again: small clean ones now go straight through and post
    for row in q("SELECT id FROM invoices WHERE status = 'pending_approval' ORDER BY total LIMIT 6"):
        act("mdiaz", f"/api/invoices/{row['id']}/rematch")
        detail(row["id"])

    # And everything after
    reads_after()


def reads_after() -> None:
    call("mdiaz", "GET", "/api/invoices")
    for user in ("jellis", "mdiaz", "achen", "hquinn", "rkhan"):
        call(user, "GET", "/api/approvals")
    call("mdiaz", "GET", "/api/approvals?all=true")
    call("mdiaz", "GET", "/api/audit?limit=1000")
    call("mdiaz", "GET", "/api/audit/verify")
    call("mdiaz", "GET", "/api/dashboard")
    call("mdiaz", "GET", "/api/notifications?limit=200")
    call("sokoro", "GET", "/api/ops/jobs?limit=500")


def main() -> None:
    drain()
    data = OUT / "data"
    data.mkdir(parents=True, exist_ok=True)
    snap = snapshot()
    (data / "snapshot.json.gz").write_bytes(
        gzip.compress(json.dumps(snap, separators=(",", ":"), ensure_ascii=False).encode(), mtime=0)
    )
    (data / "static.json").write_text(
        json.dumps({"eval": json.loads((REPO / "docs/eval/latest.json").read_text())}, separators=(",", ":"))
    )
    reads()
    call("mdiaz", "GET", "/api/eval", keep=False)
    decisions()
    (OUT / "parity.json.gz").write_bytes(
        gzip.compress(json.dumps(cases, separators=(",", ":"), ensure_ascii=False).encode(), mtime=0)
    )
    tables = {k: len(v) for k, v in snap.items() if isinstance(v, list)}
    print(f"snapshot {tables}; {len(cases)} parity cases")


if __name__ == "__main__":
    main()
