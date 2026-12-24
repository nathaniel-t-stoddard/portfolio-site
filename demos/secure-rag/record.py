"""Record a running Secure RAG API into static fixtures for the portfolio's click-through demo.

Start the platform (see its README) with RATE_LIMIT_PER_MINUTE=100000 and
CHAT_RATE_LIMIT_PER_MINUTE=100000 (a recording makes thousands of requests), then, from the platform's checkout:

    uv run --frozen python /path/to/portfolio-site/demos/secure-rag/record.py http://localhost:8103

Every response the web app needs is saved per persona, with its HTTP status, under
demos/secure-rag/fixtures/. Refusals are recorded too: a document a persona can't see is a
404 in the demo exactly as it is from the real API, because that is what row-level security
returned. Chat answers are saved as the server-sent events the API streamed.
"""

from __future__ import annotations

import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

import httpx

API = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8103"
OUT = Path(__file__).resolve().parent / "fixtures"
FRONTEND = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("frontend")


def key(path: str) -> str:
    """File name for a GET path: readable, and unique."""
    slug = re.sub(r"[^a-zA-Z0-9]+", "_", path.removeprefix("/api/v1/")).strip("_")
    return slug if len(slug) < 80 else slug[:60] + "_" + hashlib.sha1(path.encode()).hexdigest()[:10]


def qkey(question: str) -> str:
    return hashlib.sha1(question.strip().lower().encode()).hexdigest()[:16]


# persona -> {fixture key: [status, blob]}. Most bodies are identical for every persona allowed
# to see them (a passage, a document), so each distinct body is stored once, by content hash.
INDEX: dict[str, dict[str, list]] = {}


def save(persona: str, name: str, status: int, body: object) -> None:
    if status == 429:
        raise SystemExit("Rate limited: start the API with RATE_LIMIT_PER_MINUTE and CHAT_RATE_LIMIT_PER_MINUTE raised")
    text = json.dumps(body, separators=(",", ":"), sort_keys=True)
    blob = hashlib.sha1(text.encode()).hexdigest()[:16]
    p = OUT / "blobs" / f"{blob}.json"
    if not p.exists():
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)
    INDEX.setdefault(persona, {})[name] = [status, blob]


def questions() -> list[str]:
    """The suggested questions and compare presets, read from the web app's own source."""
    src = (FRONTEND / "lib/suggestions.ts").read_text()
    found = re.findall(r'"([^"]+\?)"', src)
    return list(dict.fromkeys(found))


def sse(text: str) -> list[dict]:
    events = []
    for block in text.split("\n\n"):
        name, data = "message", []
        for line in block.split("\n"):
            if line.startswith("event:"):
                name = line[6:].strip()
            elif line.startswith("data:"):
                data.append(line[5:].removeprefix(" "))
        if data:
            events.append({"event": name, "data": json.loads("\n".join(data))})
    return events


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    c = httpx.Client(base_url=API, timeout=60)
    personas = c.get("/api/v1/auth/personas").json()
    save("_", "auth_personas", 200, personas)
    asked = questions()
    index: dict[str, dict[str, str]] = {}

    for p in personas:
        name = p["username"]
        login = c.post("/api/v1/auth/demo-login", json={"username": name}).json()
        h = {"Authorization": f"Bearer {login['token']}"}
        save(name, "auth_demo_login", 200, {"token": f"demo:{name}", "user": login["user"]})

        def get(path: str) -> object:
            r = c.get(path, headers=h)
            body = r.json() if r.content else None
            save(name, key(path), r.status_code, body)  # noqa: B023 - used inside the loop only
            return body if r.is_success else None

        chunk_ids: set[int] = set()
        for q in asked:
            r = c.post("/api/v1/chat", json={"question": q, "mode": "hybrid_rerank"}, headers=h)
            events = sse(r.text) if r.is_success else [{"event": "error", "data": {"message": r.text}}]
            for e in events:
                if e["event"] == "retrieval":
                    chunk_ids.update(s["chunkId"] for s in e["data"]["sources"])
            save(name, f"chat_{qkey(q)}", 200, events)
            index.setdefault(name, {})[qkey(q)] = q

        for path in ("/api/v1/auth/me", "/api/v1/ingest/jobs?limit=20", "/api/v1/evals/latest",
                     "/api/v1/admin/summary"):
            get(path)
        docs = get("/api/v1/documents") or []
        visible = {d["documentId"] for d in docs}
        all_ids = visible | {d["documentId"] for d in (c.get("/api/v1/documents", headers={
            "Authorization": "Bearer " + c.post("/api/v1/auth/demo-login",
                                                json={"username": "admin"}).json()["token"]}).json())}
        for doc_id in sorted(all_ids):
            detail = get(f"/api/v1/documents/{doc_id}")
            if isinstance(detail, dict):
                chunk_ids.update(ch["chunkId"] for ch in detail.get("chunks", []) if "chunkId" in ch)
        traces = get("/api/v1/traces?limit=100") or []
        for t in traces:
            detail = get(f"/api/v1/traces/{t['traceId']}")
            if isinstance(detail, dict):
                chunk_ids.update(detail.get("chunkIds", []))
                chunk_ids.update(c["chunkId"] for c in detail.get("payload", {}).get("candidates", []))
        for cid in sorted(chunk_ids):
            get(f"/api/v1/chunks/{cid}")
        print(f"{name}: {len(asked)} questions, {len(visible)} documents visible, "
              f"{len(traces)} traces, {len(chunk_ids)} passages")

    for persona, entries in INDEX.items():
        (OUT / f"{persona}.json").write_text(json.dumps(entries, separators=(",", ":"), sort_keys=True))
    (OUT / "questions.json").write_text(json.dumps(index, indent=1, sort_keys=True))


if __name__ == "__main__":
    main()
