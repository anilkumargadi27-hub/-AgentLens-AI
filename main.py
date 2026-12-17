import json
import os
import secrets
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

import jwt
import sqlalchemy as sa
import structlog
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

import run_once
from engine import mask, names, pipeline

app = FastAPI(title="AgentLens AI")
run_once.install(app)
log = structlog.get_logger()
key = os.getenv("JWT_SECRET") or secrets.token_hex(40)
lim = Limiter(key_func=get_remote_address)
app.state.limiter = lim
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
db = sa.create_engine(
    os.getenv("DATABASE_URL", "sqlite:///agentlens.db").replace(
        "postgresql://", "postgresql+psycopg://"
    )
)
md = sa.MetaData()
events = sa.Table(
    "audit",
    md,
    sa.Column("id", sa.Integer, primary_key=True),
    sa.Column("workspace", sa.String),
    sa.Column("role", sa.String),
    sa.Column("event", sa.String),
    sa.Column("at", sa.String),
)
runs = sa.Table(
    "runs", md, sa.Column("id", sa.String, primary_key=True), sa.Column("data", sa.JSON)
)
md.create_all(db)


def record(c, user, event):
    c.execute(
        events.insert().values(
            workspace=user["sub"],
            role=user["role"],
            event=event,
            at=datetime.now(timezone.utc).isoformat(),
        )
    )
    log.info("audit", role=user["role"], action=event)


with db.begin() as c:
    if db.dialect.name == "sqlite":
        for verb in ["UPDATE", "DELETE"]:
            c.exec_driver_sql(
                f"CREATE TRIGGER IF NOT EXISTS deny_{verb} BEFORE {verb} ON audit BEGIN SELECT RAISE(ABORT,'append only'); END"
            )
    elif db.dialect.name == "postgresql":
        c.exec_driver_sql("""CREATE OR REPLACE FUNCTION protect_agentlens_audit() RETURNS TRIGGER AS $$
        BEGIN RAISE EXCEPTION 'audit is append only'; END; $$ LANGUAGE plpgsql""")
        c.exec_driver_sql(
            "CREATE OR REPLACE TRIGGER deny_audit_changes BEFORE UPDATE OR DELETE ON audit FOR EACH ROW EXECUTE FUNCTION protect_agentlens_audit()"
        )
    data = json.loads(Path("results/run.json").read_text())
    c.execute(runs.delete().where(runs.c.id == "baseline"))
    c.execute(runs.insert().values(id="baseline", data=data))
    data = c.execute(sa.select(runs.c.data).where(runs.c.id == "baseline")).scalar_one()


class Login(BaseModel):
    role: Literal["viewer", "analyst", "admin"]


def user(request: Request):
    try:
        return jwt.decode(request.cookies.get("session", ""), key, algorithms=["HS256"])
    except jwt.PyJWTError:
        return {"role": "viewer", "sub": "anonymous"}


@app.post("/api/auth/demo-login")
@lim.limit("25/minute")
def login(request: Request, response: Response, body: Login, u=Depends(user)):
    if os.getenv("DEMO_MODE", "true").lower() != "true":
        raise HTTPException(403)
    fresh = u["sub"] == "anonymous"
    u = dict(
        sub=secrets.token_hex(16) if fresh else u["sub"],
        role=body.role,
        exp=int(time.time()) + 7200,
    )
    response.set_cookie(
        "session",
        jwt.encode(u, key, algorithm="HS256"),
        httponly=True,
        secure=request.url.scheme == "https" or bool(os.getenv("RENDER")),
        samesite="strict",
        max_age=7200,
    )
    with db.begin() as c:
        record(c, u, "Signed in")
        if fresh:
            record(c, dict(u, role="system"), "Drafted v2")
    return {"role": u["role"]}


@app.get("/healthz")
def health():
    return {"ok": True, "commit": os.getenv("RENDER_GIT_COMMIT")}


def benchmark_info(snapshot):
    if "benchmark" not in snapshot:
        return None
    run = snapshot["benchmark"]
    calls = run["calls"]
    return {
        "completed": run["completed"],
        "requests": len(calls),
        "cache_hits": sum(c["cached"] for c in calls),
        "tokens": sum(c["input_tokens"] + c["output_tokens"] for c in calls),
        "cost": round(sum(c["cost"] for c in calls), 7),
        "macro_f1": round(
            sum(r[2] for r in snapshot["meta"]["scores"])
            / len(snapshot["meta"]["scores"]),
            2,
        ),
    }


@app.get("/api/benchmark")
def download():
    return FileResponse(
        "results/run.json",
        media_type="application/json",
        filename="agentlens-benchmark.json",
    )


@app.get("/api/overview")
def overview(u=Depends(user)):
    return {
        **{
            k: v
            for k, v in data.items()
            if k not in ("dataset", "experiment", "benchmark", "tests")
        },
        "tests": [{"text": t["text"], "passed": t["passed"]} for t in data["tests"]],
        "benchmark": benchmark_info(data),
        "role": u["role"],
        "nodes": names,
        "available": bool(os.getenv("GEMINI_API_KEY")),
    }


@app.get("/api/conversations")
def conversations():
    return data["dataset"]


@app.get("/api/conversations/{id}")
def conversation(id: str):
    for r in conversations():
        if r["id"] == id:
            return r
    raise HTTPException(404)


@app.get("/api/failures")
def failures():
    return {"counts": data["counts"], "meta": data["meta"]}


@app.get("/api/experiments")
def experiments():
    return data["experiment"]


@app.get("/api/audit")
def audit(u=Depends(user)):
    with db.connect() as c:
        return [
            dict(r)
            for r in c.execute(
                sa.select(events.c.id, events.c.at, events.c.role, events.c.event)
                .where(events.c.workspace == u["sub"])
                .order_by(events.c.id.desc())
            ).mappings()
        ]


@app.get("/api/prompts")
def prompts(u=Depends(user)):
    return dict(
        status=next(
            (
                e["event"]
                for e in audit(u)
                if e["event"] in ["Promoted v2", "Rejected v2"]
            ),
            "Draft v2",
        ),
        v1=data["baseline"],
        v2=data["prompt"],
        blocked=experiments()["blocked"],
    )


@app.post("/api/prompts/{action}")
def decide(action: Literal["approve", "reject"], u=Depends(user)):
    if u["role"] != "admin":
        raise HTTPException(403)
    if action == "approve" and experiments()["blocked"]:
        raise HTTPException(409, "Regression gate failed")
    with db.begin() as c:
        if action == "approve":
            record(c, u, "Approved v2")
        record(c, u, "Promoted v2" if action == "approve" else "Rejected v2")
    return prompts(u)


class Input(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    answer: str = Field(min_length=1, max_length=4000)


@app.post("/api/security/pii-preview")
@lim.limit("40/minute")
def preview(request: Request, body: Input):
    return {k: mask(v) for k, v in body.model_dump().items()}


@app.post("/api/analyze")
@lim.limit("10/minute")
def analyze(request: Request, body: Input, u=Depends(user)):
    if u["role"] not in ("admin", "analyst"):
        raise HTTPException(403)
    with db.begin() as c:
        record(c, u, "Analysis started")

    def stream():
        live = bool(os.getenv("GEMINI_API_KEY"))
        for mode in [True, False] if live else [False]:
            try:
                for event in pipeline.stream(
                    dict(
                        question=mask(body.question),
                        answer=mask(body.answer),
                        live=mode,
                        interactive=True,
                    ),
                    stream_mode="updates",
                ):
                    yield "data: " + json.dumps(event) + "\n\n"
                with db.begin() as c:
                    record(c, u, "Analysis completed")
                return
            except Exception:
                log.warning("analysis_unavailable", live=mode)
                yield (
                    "data: "
                    + json.dumps(
                        {
                            "error": "Retrying locally"
                            if mode
                            else "Analysis unavailable"
                        }
                    )
                    + "\n\n"
                )

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )


@app.middleware("http")
async def headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Frame-Options"] = "DENY"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "private, no-store"
    return response


app.mount("/assets", StaticFiles(directory="frontend/dist/assets", check_dir=False))


@app.get("/{path:path}", include_in_schema=False)
def spa(path: str):
    if path.startswith("api/"):
        raise HTTPException(404)
    return FileResponse("frontend/dist/index.html")


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=4000)


@app.post("/api/reply")
@lim.limit("8/minute")
def active_reply(request: Request, body: Question, u=Depends(user)):
    """Exercise the approved prompt in this browser's sandbox."""
    if u["role"] not in ("admin", "analyst"):
        raise HTTPException(403)
    from engine import clean, docs, retrieve

    versions = prompts(u)
    version = "v2" if versions["status"] == "Promoted v2" else "v1"
    q = mask(body.question)
    context = docs[retrieve(clean(q))[0]]
    used = None
    answer = context if version == "v2" else context.split(". ")[0] + "."
    if os.getenv("GEMINI_API_KEY"):
        from model import reply

        try:
            answer, used = reply(
                q,
                versions[version],
                context if version == "v2" else "",
                interactive=True,
            )
        except Exception:
            log.warning("using_local_reply")
    with db.begin() as c:
        record(c, u, "Generated reply with " + version)
    return dict(answer=answer, version=version, usage=used)
