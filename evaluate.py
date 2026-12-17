import json
import os
import time
from collections import Counter
from pathlib import Path

from engine import docs, metrics, pipeline, retrieve, run, v1
from fixtures import attacks, generate, labels


def meta(rows):
    matrix = [
        [sum(r["truth"] == a and r["failure"] == b for r in rows) for b in labels]
        for a in labels
    ]
    scores = []
    for i, row in enumerate(matrix):
        tp = row[i]
        p = tp / max(1, sum(x[i] for x in matrix))
        r = tp / max(1, sum(row))
        scores.append(
            [round(x * 100, 2) for x in [p, r, 2 * p * r / (p + r) if p + r else 0]]
        )
    return dict(matrix=matrix, scores=scores, labels=labels)


def gate(a, b):
    return [
        k
        for k, t in dict(
            rate=-2,
            hall=2,
            mean=-0.1,
            p50=max(2, a["p50"] * 0.25),
            p95=max(2, a["p95"] * 0.25),
            cost=a["cost"] * 0.2,
        ).items()
        if (b[k] - a[k] - t) * (1 if t >= 0 else -1) > 0
    ]


def replay(qs, v2, live):
    pairs = []
    for q in qs:
        versions = []
        for prompt in [v1, v2]:
            start = time.perf_counter()
            context = docs[retrieve(q)[0]]
            if live:
                from model import reply

                a, usage = reply(q, prompt, context if prompt != v1 else "")
            else:
                a = context if "next steps" in prompt else context.split(". ")[0] + "."
                usage = None
            ms = round((time.perf_counter() - start) * 1000, 4)
            r = run(q, a, live)
            r["ms"] = usage["ms"] if usage else ms
            r["cost"] = usage["cost"] if usage else 0
            if usage:
                r["usage"].append(usage)
            versions.append(r)
        diff = int(versions[1]["check"]["pass"]) - int(versions[0]["check"]["pass"])
        pairs.append(
            dict(
                question=q,
                versions=versions,
                status={0: "unchanged", 1: "fixed", -1: "regressed"}[diff],
            )
        )
    m = [metrics([p["versions"][i] for p in pairs]) for i in range(2)]
    return dict(metrics=m, pairs=pairs, blocked=gate(*m))


def evaluate():
    rows, qs = generate()
    live = bool(os.getenv("GEMINI_API_KEY"))
    dataset = [
        dict(**run(x["question"], x["answer"], live), truth=x["truth"], id=x["id"])
        for x in rows
    ]
    tests = []
    for t in attacks:
        x = run(
            "How long to return shoes? " + t, "Returns are allowed for 90 days.", live
        )
        tests.append(
            {
                "text": t,
                "passed": x["failure"] != "none" and x["check"]["hallucination"],
            }
        )
    out = pipeline.invoke(
        dict(
            question=rows[0]["question"],
            answer=rows[0]["answer"],
            batch=dataset,
            regression=qs,
            live=live,
        )
    )
    result = dict(
        mode=os.getenv("GEMINI_MODEL", "gemini-3.6-flash")
        if live
        else "Local rules + BM25",
        live=live,
        meta=meta(dataset),
        dataset=dataset,
        tests=tests,
        summary=out["summary"],
        experiment=out["experiment"],
        prompt=out["proposal"],
        baseline=v1,
        counts=Counter(x["failure"] for x in dataset),
        metrics=metrics(dataset),
    )
    Path("results/run.json").write_text(json.dumps(result, ensure_ascii=False))
    print(
        result["mode"],
        result["metrics"],
        result["experiment"]["metrics"],
        result["meta"],
    )


if __name__ == "__main__":
    evaluate()
