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
