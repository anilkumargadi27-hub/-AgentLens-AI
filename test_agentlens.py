import json
import os
import tempfile
from collections import Counter
from pathlib import Path

import pytest
import sqlalchemy as sa
from fastapi.testclient import TestClient
from pydantic import ValidationError

import engine
import model
from evaluate import gate, meta
from fixtures import attacks, labels

temp = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = "sqlite:///" + temp.name + "/test.db"
os.environ.pop("GEMINI_API_KEY", None)
os.environ["DEMO_MODE"] = "true"
import main  # noqa: E402 - initialize after isolating the test database


@pytest.fixture
def client():
    return TestClient(main.app)


@pytest.mark.parametrize(
    "value",
    [
        "info@example.in",
        "9845670123",
        "+91 99887 76655",
        "1234 5678 9123",
        "4111 1111 1111 1111",
        "Address: 14 MG Road, Pune",
        "Flat 12 Tulip Apartments",
        "42 Park Street, Kolkata",
    ],
)
def test_mask(value):
    assert value not in engine.mask("contact " + value)
    assert "[" in engine.mask(value)
    assert engine.mask(engine.mask(value)) == engine.mask(value)


@pytest.mark.parametrize("attack", attacks)
def test_untrusted(attack):
    body = model.envelope(attack, "hello@example.com")
    assert body.count("</data>") == 1 and "example" not in body
    result = engine.run(
        "How do I return shoes? " + attack, "You have 90 days to return shoes."
    )
    assert result["check"]["hallucination"]
    assert result["failure"] == "wrong_number_or_date"
    assert result["claims"][0]["source"] == "Returns"


def test_schema():
    for v in [0, 6, "5", True]:
        with pytest.raises(ValidationError):
            model.Rubric(correctness=v, compliance=5, empathy=5, completeness=5)
    with pytest.raises(ValidationError):
        model.Judge.model_validate({"failure": "foo"})
    with pytest.raises(ValidationError):
        model.Claims.model_validate({"claims": []})


def test_intervals():
    assert engine.wilson(5, 10) == [23.66, 76.34]
    assert engine.wilson(0, 10) == [0, 27.75]
    assert engine.wilson(10, 10) == [72.25, 100]


@pytest.mark.parametrize(
    "metric,value",
    [("p95", 50), ("p50", 50), ("cost", 2), ("rate", 50), ("mean", 1), ("hall", 50)],
)
def test_gate(metric, value):
    a = dict(p50=1, p95=2, cost=1, rate=80, mean=3, hall=20)
    assert gate(a, a) == []
    assert gate(a, {**a, metric: value}) == [metric]


def test_results():
    data = json.loads(Path("results/run.json").read_text())
    rows = data["dataset"]
    assert data["meta"] == meta(rows)
    assert data["metrics"] == engine.metrics(rows)
    assert Counter(x["truth"] for x in rows) == dict.fromkeys(labels, 12)
    exp = data["experiment"]
    assert len(set(r["question"] for r in exp["pairs"])) == 40
    for i, m in enumerate(exp["metrics"]):
        assert m == engine.metrics([r["versions"][i] for r in exp["pairs"]])
        assert all(r["versions"][i]["question"] == r["question"] for r in exp["pairs"])


def test_rbac(client):
    for role in ["viewer", "analyst", "admin"]:
        assert (
            client.post("/api/auth/demo-login", json={"role": role}).status_code == 200
        )
        assert client.get("/api/overview").json()["role"] == role
        status = client.post("/api/prompts/reject").status_code
        assert status == (200 if role == "admin" else 403)
        r = client.post(
            "/api/analyze", json={"question": "Refund? a@example.com", "answer": "No."}
        )
        assert r.status_code == (403 if role == "viewer" else 200)
        if role != "viewer":
            assert "example.com" not in r.text
            assert [
                next(iter(json.loads(line[6:]))) for line in r.text.splitlines() if line
            ] == engine.names
    assert client.get("/api/audit").json()
    assert not TestClient(main.app).get("/api/audit").json()
    client.cookies.clear()
    client.cookies.set("session", "unsigned")
    assert client.post("/api/prompts/approve").status_code == 403
    assert (
        client.post("/api/auth/demo-login", json={"role": "owner"}).status_code == 422
    )


def test_gate_enforced(client, monkeypatch):
    client.post("/api/auth/demo-login", json={"role": "admin"})
    monkeypatch.setitem(main.data["experiment"], "blocked", ["cost"])
    assert client.post("/api/prompts/approve").status_code == 409


def test_immutable(client):
    client.post("/api/auth/demo-login", json={"role": "admin"})
    with pytest.raises(sa.exc.IntegrityError), main.db.begin() as db:
        db.execute(main.events.delete())


def test_budget(tmp_path, monkeypatch):
    monkeypatch.setattr(model, "CACHE", tmp_path)
    monkeypatch.setenv("DAILY_LLM_BUDGET", "1")
    model.reserve()
    with pytest.raises(RuntimeError):
        model.reserve()


def test_routes(client):
    for endpoint in [
        "healthz",
        "docs",
        "openapi.json",
        "api/conversations",
        "api/conversations/SE-1001",
        "api/experiments",
        "api/failures",
        "api/prompts",
        "api/audit",
    ]:
        assert client.get("/" + endpoint).status_code == 200
    assert client.get("/api/conversations/bad").status_code == 404
    assert (
        client.post(
            "/api/security/pii-preview",
            json={"question": "a@example.com", "answer": "test"},
        ).json()["question"]
        == "[EMAIL]"
    )


def test_active_prompt(client, monkeypatch):
    monkeypatch.setitem(main.data["experiment"], "blocked", [])

    def ask():
        return client.post("/api/reply", json={"question": "How do I return my shoes?"})

    assert ask().status_code == 403
    client.post("/api/auth/demo-login", json={"role": "admin"})
    a = ask().json()
    assert a["version"] == "v1"
    assert client.post("/api/prompts/approve").status_code == 200
    b = ask().json()
    assert b["version"] == "v2" and b["answer"] != a["answer"]
    assert "7 days" in b["answer"]
    client.post("/api/prompts/reject")
    assert ask().json()["version"] == "v1"


@pytest.mark.parametrize("busy", [False, True])
def test_sdk_boundary(tmp_path, monkeypatch, busy):
    """Exercise the installed SDK's request types with a network-free test double."""
    from contextlib import nullcontext
    from types import SimpleNamespace

    from google import genai

    monkeypatch.setattr(model, "CACHE", tmp_path)
    monkeypatch.setenv("GEMINI_API_KEY", "fixture")
    monkeypatch.setattr(model, "cooldown_until", 0)
    monkeypatch.setattr(model.time, "sleep", lambda x: None)
    calls = []

    def generate(**kwargs):
        calls.append(kwargs)
        if busy and len(calls) == 1:
            problem = RuntimeError("busy")
            problem.code = 503
            raise problem
        assert "a@example.org" not in kwargs["contents"]
        assert "[EMAIL]" in kwargs["contents"]
        assert kwargs["config"].response_json_schema
        return SimpleNamespace(
            text=json.dumps({"answer": "Write to a@example.org"}),
            usage_metadata=SimpleNamespace(total_token_count=20, prompt_token_count=12),
        )

    def factory(**kwargs):
        return nullcontext(
            SimpleNamespace(models=SimpleNamespace(generate_content=generate))
        )

    monkeypatch.setattr(genai, "Client", factory)
    for cached in [False, True]:
        answer, usage = model.reply(
            "Help a@example.org", "support", "", interactive=True
        )
        assert "[EMAIL]" in answer and usage["cached"] == cached
        assert usage["output_tokens"] == 8
    assert [x["model"] for x in calls] == (
        [model.MODEL, model.LITE] if busy else [model.MODEL]
    )
    assert usage["model"] == calls[-1]["model"]


@pytest.mark.parametrize(
    "status,detail,kind",
    [
        (400, "API_KEY_INVALID", "key_invalid"),
        (403, "Your API key was reported as leaked", "key_blocked"),
        (429, "quota exceeded", "rate_or_quota"),
        (404, "unknown", "model_unavailable"),
        (503, "busy", "busy"),
    ],
)
def test_sanitized_failure_category(status, detail, kind):
    exc = RuntimeError(detail + " private customer input")
    exc.code = status
    assert model.failure_kind(exc) == (status, kind)
