"""Record the predictive-maintenance platform's data, models and API traffic for the portfolio demo.

Needs a freshly seeded stack (`make train`, `make seed`, the API on the given URL with
RATE_LIMIT_PER_MINUTE raised), with no simulator, drift monitor or retraining worker running, so the
recording is repeatable. Run from the platform checkout:

    uv run --frozen python ../portfolio-site/demos/mlops/record.py http://localhost:8105

Writes, next to this file:
* ``fixtures/data/snapshot.json.gz``: every table as the seed left it;
* ``fixtures/data/models.json.gz``: the registry snapshot, and the champion's and challenger's bundles
  (the LightGBM model text, the CNN's weights read out of its ONNX file, and their meta.json);
* ``fixtures/data/stream.json.gz``: what the telemetry simulator streams: the rest of each in-service
  engine's recorded test history with its failure cycle, and the FD002 engines of the new-conditions
  scenario;
* ``fixtures/data/static.json``: the committed evaluation and benchmark reports;
* ``fixtures/parity.json.gz``: requests and responses. Reads and refusals on the seeded data, then people's
  actions, then the project's own simulator (``app.simulator.simulate``) streaming each scenario through
  the API with drift checks in between. ``parity.mjs`` replays them through the port.

The run changes the data: reset the database and seed again to get the seeded state back.
"""

from __future__ import annotations

import asyncio
import gzip
import json
import sys
from pathlib import Path
from typing import Any

import asyncpg
import httpx
import numpy as np
import onnx
from onnx import numpy_helper

from app.ml.data import SENSORS, SETTINGS, load
from app.simulator import new_engines, simulate

API = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8105"
OWNER = "postgresql://pdm_owner:pdm_owner@localhost:5405/pdm"
TELEMETRY = "dev-telemetry-token-change-me-0123"
HERE = Path(__file__).resolve().parent
FIXTURES = HERE / "fixtures"
REPO = Path.cwd()
MODELS = REPO / "models/turbofan-rul-fd001"
TABLES = {
    "engines": "id",
    "cycles": "engine_id, cycle",
    "predictions": "id",
    "drift_reports": "id",
    "alerts": "id",
    "retrain_requests": "id",
    "maintenance_actions": "id",
    "audit_log": "id",
}
SEQUENCES = [f"{t}_id_seq" for t in TABLES if t not in ("engines", "cycles")]

cases: list[dict[str, Any]] = []
tokens: dict[str, str] = {}


# --- snapshot -------------------------------------------------------------------------------------------
async def snapshot() -> dict[str, Any]:
    db = await asyncpg.connect(OWNER)
    out: dict[str, Any] = {}
    try:
        for table, order in TABLES.items():
            cols = await db.fetch(
                "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = $1 "
                "ORDER BY ordinal_position",
                table,
            )
            select = []
            for c in cols:
                name, kind = c["column_name"], c["data_type"]
                if kind.startswith("timestamp"):
                    select.append(f"to_char({name} AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US') AS {name}")
                elif kind == "jsonb":
                    select.append(f"{name}::text AS {name}")
                else:
                    select.append(name)
            rows = await db.fetch(f"SELECT {', '.join(select)} FROM {table} ORDER BY {order}")  # noqa: S608
            out[table] = [dict(r) for r in rows]
        out["sequences"] = {}
        for s in SEQUENCES:
            r = await db.fetchrow(f"SELECT last_value, is_called FROM {s}")  # noqa: S608
            out["sequences"][s.removesuffix("_id_seq")] = r["last_value"] if r["is_called"] else r["last_value"] - 1
    finally:
        await db.close()
    return out


def models() -> dict[str, Any]:
    def meta(alias: str) -> dict[str, Any]:
        return json.loads((MODELS / alias / "meta.json").read_text())

    graph = onnx.load(str(MODELS / "challenger/model.onnx")).graph
    weights = {i.name: numpy_helper.to_array(i) for i in graph.initializer}
    return {
        "registry": json.loads((MODELS / "registry.json").read_text()),
        "champion": {"meta": meta("champion"), "model": (MODELS / "champion/model.txt").read_text()},
        "challenger": {
            "meta": meta("challenger"),
            "ops": [n.op_type for n in graph.node],
            # float32 values written as the shortest decimal that reads back to the same float32
            "weights": {k: {"shape": list(v.shape), "values": [float(np.float32(x)) for x in v.ravel()]}
                        for k, v in weights.items()},
        },
    }


def stream(snap: dict[str, Any]) -> dict[str, Any]:
    split = load("FD001")
    last = {e["id"]: e["last_cycle"] for e in snap["engines"] if e["status"] in ("in_service", "maintenance_scheduled")}
    engines = []
    for u, g in split.test.groupby("unit"):
        eid = f"ESN-1{int(u):04d}"
        if eid not in last:
            continue
        rest = g[g["cycle"] > last[eid]].sort_values("cycle")
        engines.append(
            {
                "engine_id": eid,
                "source": "FD001",
                "unit": int(u),
                "failure": int(g["cycle"].max()) + int(split.test_rul[u]),
                "rows": rest[["cycle", *SETTINGS, *SENSORS]].to_numpy().tolist(),
            }
        )
    source, df = new_engines("FD001", 20)
    fresh = []
    for u, g in df.groupby("unit"):
        g = g.sort_values("cycle")
        fresh.append(
            {
                "engine_id": f"ESN-2{int(u):04d}",
                "source": source,
                "unit": int(u),
                "failure": int(g["cycle"].max()),
                "rows": g[["cycle", *SETTINGS, *SENSORS]].to_numpy().tolist(),
            }
        )
    # the sensor-fault scenario's engines: simulate() draws them with default_rng(seed 5) from the sorted streams
    bias = {str(n): np.random.default_rng(5).choice(n, size=max(1, round(0.3 * n)), replace=False).tolist()
            for n in range(1, 151)}
    return {"columns": ["cycle", *SETTINGS, *SENSORS], "fleet": engines, "new_conditions": fresh, "bias_choice": bias}


# --- traffic --------------------------------------------------------------------------------------------
def call(client: httpx.Client, persona: str | None, method: str, path: str, body: Any = None) -> Any:
    headers = {}
    if persona == "telemetry":
        headers["x-telemetry-token"] = TELEMETRY
    elif persona:
        headers["authorization"] = f"Bearer {tokens[persona]}"
    res = client.request(method, path, json=body, headers=headers)
    response = res.json()
    if isinstance(response, dict) and "access_token" in response:
        tokens[response["user"]["username"]] = response["access_token"]
        response = {**response, "access_token": "<token>"}  # the replay compares tokens by shape
    case: dict[str, Any] = {"persona": persona, "method": method, "path": path, "status": res.status_code,
                            "response": response}
    if body is not None:
        case["body"] = body
    cases.append(case)
    return case["response"]


class Recording(httpx.AsyncBaseTransport):
    """The simulator's HTTP transport, recording each exchange as a parity case."""

    def __init__(self) -> None:
        self.inner = httpx.AsyncHTTPTransport()

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        res = await self.inner.handle_async_request(request)
        content = await res.aread()
        body = json.loads(request.content) if request.content else None
        case: dict[str, Any] = {"persona": "telemetry", "method": request.method, "path": request.url.raw_path.decode(),
                                "status": res.status_code, "response": json.loads(content)}
        if body is not None:
            case["body"] = body
        cases.append(case)
        return httpx.Response(res.status_code, headers=res.headers, content=content)


def reads(client: httpx.Client, persona: str, engines: list[str]) -> None:
    call(client, persona, "GET", "/api/me")
    call(client, persona, "GET", "/api/fleet")
    call(client, persona, "GET", "/api/alerts")
    call(client, persona, "GET", "/api/alerts?open_only=false&limit=200")
    call(client, persona, "GET", "/api/registry")
    call(client, persona, "GET", "/api/shadow")
    call(client, persona, "GET", "/api/drift")
    call(client, persona, "GET", "/api/retrain")
    call(client, persona, "GET", "/api/audit?limit=500")
    for e in engines:
        call(client, persona, "GET", f"/api/engines/{e}")


def main() -> None:
    FIXTURES.joinpath("data").mkdir(parents=True, exist_ok=True)
    snap = asyncio.run(snapshot())
    with gzip.open(FIXTURES / "data/snapshot.json.gz", "wt") as f:
        json.dump(snap, f, separators=(",", ":"))
    with gzip.open(FIXTURES / "data/models.json.gz", "wt") as f:
        json.dump(models(), f, separators=(",", ":"))
    with gzip.open(FIXTURES / "data/stream.json.gz", "wt") as f:
        json.dump(stream(snap), f, separators=(",", ":"))
    statics = {n: json.loads((REPO / f"docs/eval/{n}.json").read_text()) for n in ("latest", "bench")}
    (FIXTURES / "data/static.json").write_text(json.dumps(statics, separators=(",", ":")))

    engines = sorted(e["id"] for e in snap["engines"])
    active = [e["id"] for e in snap["engines"] if e["status"] == "in_service"]
    retired = [e["id"] for e in snap["engines"] if e["status"] != "in_service"]
    with httpx.Client(base_url=API, timeout=120) as client:
        # Sign-in and refusals
        call(client, None, "GET", "/api/auth/personas")
        for p in ("dwhitfield", "praman", "tortega", "kmorgan"):
            call(client, None, "POST", "/api/auth/token", {"username": p})
        call(client, None, "POST", "/api/auth/token", {"username": "nobody"})
        call(client, None, "POST", "/api/auth/token", {})
        call(client, None, "GET", "/api/fleet")
        call(client, None, "GET", "/api/telemetry/engines")
        call(client, "telemetry", "GET", "/api/telemetry/engines")
        call(client, "dwhitfield", "GET", "/api/engines/ESN-99999")
        call(client, "dwhitfield", "GET", "/api/audit")
        call(client, "dwhitfield", "GET", "/api/evaluation")

        # Reads on the seeded data, a sample of engines from each band
        reads(client, "kmorgan", engines[:6] + retired[:3])
        for p in ("dwhitfield", "praman", "tortega"):
            call(client, p, "GET", "/api/fleet")
            call(client, p, "GET", "/api/registry")

        # Stateless scoring
        hist = snap["cycles"]
        def readings(eid: str, n: int | None = None) -> list[dict[str, Any]]:
            rows = [c for c in hist if c["engine_id"] == eid]
            rows = rows if n is None else rows[:n]
            return [{"cycle": r["cycle"], **{s: r[s] for s in SETTINGS}, "sensors": [r[s] for s in SENSORS]} for r in rows]
        call(client, "tortega", "POST", "/api/predict",
             {"engines": [{"engine_id": "a", "readings": readings(active[0])},
                          {"engine_id": "b", "readings": readings(active[1], 12)}]})
        call(client, "dwhitfield", "POST", "/api/predict", {"engines": [{"engine_id": "x", "readings": readings(active[2])}]})
        call(client, "dwhitfield", "POST", "/api/predict", {"engines": []})
        call(client, "dwhitfield", "POST", "/api/predict",
             {"engines": [{"engine_id": "x", "readings": [{"cycle": 1, "setting1": 0, "setting2": 0, "setting3": 100,
                                                           "sensors": [1.0] * 20}]}]})

        # Maintenance, alerts, promotion, retraining, drift
        fleet = call(client, "dwhitfield", "GET", "/api/fleet")
        crit = sorted((e for e in fleet["engines"] if e["status"] == "in_service" and e["rul"] is not None),
                      key=lambda e: e["rul"])
        a, b = crit[0], crit[1]
        call(client, "praman", "POST", f"/api/engines/{a['id']}/maintenance", {"action": "schedule"})
        call(client, "dwhitfield", "POST", f"/api/engines/{a['id']}/maintenance",
             {"action": "schedule", "planned_cycle": a["last_cycle"]})
        call(client, "dwhitfield", "POST", f"/api/engines/{a['id']}/maintenance", {"action": "cancel"})
        call(client, "dwhitfield", "POST", f"/api/engines/{a['id']}/maintenance", {"action": "fix"})
        call(client, "dwhitfield", "POST", f"/api/engines/{a['id']}/maintenance",
             {"action": "schedule", "planned_cycle": a["last_cycle"] + 5, "note": "Shop slot at the next base visit"})
        call(client, "dwhitfield", "POST", f"/api/engines/{a['id']}/maintenance", {"action": "schedule"})
        call(client, "dwhitfield", "POST", f"/api/engines/{retired[0]}/maintenance", {"action": "schedule"})
        call(client, "dwhitfield", "POST", "/api/engines/ESN-99999/maintenance", {"action": "schedule"})
        call(client, "dwhitfield", "POST", f"/api/engines/{b['id']}/maintenance", {"action": "schedule"})
        call(client, "dwhitfield", "POST", f"/api/engines/{b['id']}/maintenance", {"action": "cancel", "note": "Slot moved"})
        call(client, "dwhitfield", "GET", f"/api/engines/{a['id']}")
        call(client, "dwhitfield", "GET", f"/api/engines/{b['id']}")
        open_alerts = call(client, "dwhitfield", "GET", "/api/alerts")
        if open_alerts:
            call(client, "praman", "POST", f"/api/alerts/{open_alerts[0]['id']}/ack")
            call(client, "dwhitfield", "POST", f"/api/alerts/{open_alerts[0]['id']}/ack")
            call(client, "dwhitfield", "POST", f"/api/alerts/{open_alerts[0]['id']}/ack")
        call(client, "dwhitfield", "POST", "/api/alerts/99999/ack")
        call(client, "dwhitfield", "POST", "/api/registry/promote", {"version": "3"})
        call(client, "tortega", "POST", "/api/registry/promote", {"version": "3"})
        call(client, "tortega", "POST", "/api/registry/promote", {"version": "2"})
        call(client, "tortega", "POST", "/api/registry/promote", {"version": "42"})
        call(client, "tortega", "POST", "/api/registry/promote", {"version": "v3"})
        call(client, "dwhitfield", "POST", "/api/drift/run")
        call(client, "praman", "POST", "/api/drift/run")
        call(client, "dwhitfield", "POST", "/api/retrain", {"reason": "more data"})
        call(client, "tortega", "POST", "/api/retrain", {"reason": "no"})
        reads(client, "tortega", [a["id"], b["id"]])

        # The simulator, through the API: a sensor fault, then the fleet as recorded, then new conditions
        call(client, "tortega", "POST", "/api/retrain", {"reason": "Fold in the engines that failed in service"})
        call(client, "tortega", "POST", "/api/retrain", {"reason": "Again"})
        call(client, "tortega", "GET", "/api/retrain")
        for scenario, ticks in (("sensor_bias", 45), ("none", 20), ("new_conditions", 45)):
            result = asyncio.run(simulate(API, TELEMETRY, scenario, 0.0, ticks, 20, 5, transport=Recording()))
            print(scenario, result, flush=True)
            call(client, "praman", "POST", "/api/drift/run")
            reads(client, "kmorgan", [e for e in engines[:3]] + ["ESN-20001"] * (scenario == "new_conditions"))
        call(client, "tortega", "POST", "/api/retrain", {"reason": "Retrain on the new FD002 routes"})
        call(client, "tortega", "GET", "/api/retrain")
        call(client, "telemetry", "GET", "/api/telemetry/engines")

    with gzip.open(FIXTURES / "parity.json.gz", "wt") as f:
        json.dump(cases, f, separators=(",", ":"))
    print(f"snapshot { {k: len(v) for k, v in snap.items()} }; {len(cases)} parity cases")


if __name__ == "__main__":
    main()
