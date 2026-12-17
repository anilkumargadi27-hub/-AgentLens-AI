"""Network-free contract tests. Never write mock results into the application."""

import json

import pytest

import benchmark as b


def test_requires_key(monkeypatch, tmp_path):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    with pytest.raises(RuntimeError):
        b.benchmark(tmp_path / "out.json")
    assert not (tmp_path / "out.json").exists()


def test_blinded_payload():
    payload = b.safe_payload(
        [
            dict(
                question="Ask a@example.org",
                answer="Reply.",
                truth="none",
                version="v1",
            )
        ]
    )
    assert set(payload[0]) == {"item", "agent", "customer", "hints"}
    assert "example" not in payload[0]["customer"]


def test_full_run_contract(monkeypatch, tmp_path):
    def fake(task, ref, body, schema, fixed_model):
        assert fixed_model == b.LITE
        u = dict(
            model=fixed_model,
            ms=1,
            cost=0.001,
            input_tokens=1,
            output_tokens=1,
            cached=False,
        )
        if schema is b.Reply:
            return schema(answer="Review your return."), u
        items = json.loads(body[6:-7])
        assert all("truth" not in x for x in items)
        return b.Review(
            items=[
                dict(
                    item=x["item"],
                    scores=dict(correctness=1, empathy=2, compliance=3, completeness=2),
                    rationale="Test only.",
                    failure="wrong_number_or_date",
                    evidence=[
                        dict(source="Returns", verdict="contradicted")
                        for span in x["agent"]
                    ],
                )
                for x in reversed(items)
            ]
        ), u

    monkeypatch.setenv("GEMINI_API_KEY", "test")
    monkeypatch.setattr(b, "invoke", fake)
    d = b.benchmark(tmp_path / "test.json")
    assert len(d["dataset"]) == 84
    assert len(d["tests"]) == 6
    assert len(d["experiment"]["pairs"]) == 40
    assert sum(x["task"] == "Reply" for x in d["benchmark"]["calls"]) == 80


def test_publication_integrity():
    """Every published score must trace back to a response in this run."""
    from collections import Counter
    from pathlib import Path

    data = json.loads(Path("results/run.json").read_text())
    if not data.get("benchmark"):
        assert not data["live"]
        return
    assert data["live"] and data["mode"] == b.LITE
    events = data["benchmark"]["calls"]
    assert len(events) == len({x["call"] for x in events})
    assert [x["call"] for x in events] == list(range(len(events)))
    assert all(
        x["input_tokens"] > 0
        and x["output_tokens"] > 0
        and x["ms"] > 0
        and x["model"] == b.LITE
        for x in events
    )
    rows, questions = b.generate()
    assert len(data["tests"]) == len(b.attacks)
    assert [
        (x["id"], x["truth"], x["question"], x["answer"]) for x in data["dataset"]
    ] == [(x["id"], x["truth"], x["question"], x["answer"]) for x in rows]
    exp = data["experiment"]
    assert [p["question"] for p in exp["pairs"]] == questions
    assert b.gate(*exp["metrics"]) == exp["blocked"]
    assert data["prompt"] == b.optimize({"batch": data["dataset"]})["proposal"]
    assert Counter(x["failure"] for x in data["dataset"]) == data["counts"]
    for pair in exp["pairs"]:
        a, z = pair["versions"]
        expected = int(z["check"]["pass"]) - int(a["check"]["pass"])
        assert pair["status"] == {-1: "regressed", 0: "unchanged", 1: "fixed"}[expected]
    generated = [v for p in exp["pairs"] for v in p["versions"]]
    ids = set()
    for r in generated:
        item = r["usage"][-1]
        assert (
            item["task"] == "Reply"
            and item["ms"] == r["ms"]
            and item["cost"] == r["cost"]
        )
        ids.add(item["call"])
    assert len(ids) == 2 * len(questions)
    for row in data["dataset"] + data["tests"] + generated:
        assert row["live"] and row["usage"][0]["task"] == "Review"
        for record in row["usage"]:
            assert events[record["call"]] == {
                k: v for k, v in record.items() if k != "shared_by"
            }
        for claim in row["claims"]:
            assert claim["span"] in row["answer"]
            assert b.docs[claim["source"]] == claim["evidence"]


def test_fallback_does_not_replace_snapshot(monkeypatch, tmp_path):
    out = tmp_path / "run.json"
    out.write_text("existing result")
    monkeypatch.setenv("GEMINI_API_KEY", "test")

    def unavailable(*args, **kwargs):
        raise RuntimeError("Daily budget reached")

    monkeypatch.setattr(b, "invoke", unavailable)
    with pytest.raises(RuntimeError, match="Daily budget reached"):
        b.benchmark(out)
    assert out.read_text() == "existing result"
