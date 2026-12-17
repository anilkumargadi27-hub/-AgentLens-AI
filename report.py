"""Generate the benchmark section directly from the same snapshot used by FastAPI."""

import json
from collections import Counter
from pathlib import Path
from statistics import mean


def write():
    data = json.loads(Path("results/run.json").read_text())
    path = Path("README.md")
    start, end = "<!-- run -->", "<!-- endrun -->"
    text = path.read_text()
    exp = data["experiment"]
    a, b = exp["metrics"]
    n = len(data["dataset"])
    meta = data["meta"]
    macro = [round(mean(x), 2) for x in zip(*meta["scores"])]
    counts = Counter(p["status"] for p in exp["pairs"])
    weak = min(range(len(meta["scores"])), key=lambda i: meta["scores"][i][2])
    mode = data["mode"]
    results = [f"**{mode} · Synthetic ShopEase data**", ""]
    if not data["live"]:
        results += [
            "This snapshot used local rules with BM25 throughout. No Gemini responses or model charges were recorded. The local baseline returns the first sentence of the top policy. The candidate includes the full passage when the prompt requests next steps. The judge gives credit for actionable instructions. This controlled replay cannot establish improvement on real customer traffic.",
            "",
        ]
    latency_label = "end-to-end"
    if data.get("benchmark"):
        run = data["benchmark"]
        calls = run["calls"]
        cached = sum(c["cached"] for c in calls)
        generated = sum(c["task"] == "Reply" for c in calls)
        inputs = sum(c["input_tokens"] for c in calls)
        outputs = sum(c["output_tokens"] for c in calls)
        estimate = sum(c["cost"] for c in calls)
        latency_label = "judge batch"
        results += [
            f"Completed {run['completed'][:19].replace('T', ' ')} UTC. The snapshot records {generated} generated replies and {len(calls) - generated} structured judge responses, including {cached} cache hits. The same Gemini model generated and evaluated the replies. This is a synthetic benchmark with potential self-evaluation bias.",
            "",
            f"Recorded {inputs:,} input and {outputs:,} output tokens. Estimated list-price cost for these responses was USD {estimate:.5f}. This excludes failed requests and is not a billing statement.",
            "",
            "The judge received randomized labeled examples without their labels. It scored each answer and checked its claims against the policy documents. For the paired replay, each question received separate v1 and v2 requests in alternating order. The judge saw no version labels and never received both replies to one question in the same batch.",
            "",
            "The candidate changes instructions and adds retrieved policy evidence, so the measured difference reflects both changes. The gate applies the original thresholds even if quality improves. Latency includes the successful generation request only. Overview p95 is the duration of a shared judge request and its estimated cost is allocated across examples.",
            "",
        ]
    results += [
        "### Agreement with labeled examples",
        "",
        f"Each class has {sum(meta['matrix'][0])} examples. Macro averages give each class equal weight.",
        "",
        "| Class | Precision | Recall | F1 |",
        "|---|---:|---:|---:|",
    ]
    for k, row in list(zip(meta["labels"], meta["scores"])) + [("Macro", macro)]:
        results.append(
            "| "
            + k.replace("_", " ")
            + " | "
            + " | ".join(f"{v:.2f}%" for v in row)
            + " |"
        )
    results += [
        "",
        f"Lowest F1 was **{meta['labels'][weak].replace('_', ' ')}**. The judge identified {meta['matrix'][weak][weak]} out of {sum(meta['matrix'][weak])} examples in this class. Rows in the confusion matrix are true classes. Columns are predictions in the same order.",
        "",
        "| Class | "
        + " | ".join(str(i + 1) for i in range(len(meta["labels"])))
        + " |",
        "|---|" + "---:|" * len(meta["labels"]),
    ]
    for i, (name, row) in enumerate(zip(meta["labels"], meta["matrix"])):
        results.append(
            f"| {i + 1}. "
            + name.replace("_", " ")
            + " | "
            + " | ".join(map(str, row))
            + " |"
        )
    results += [
        "",
        "### Paired replay",
        "",
        "| Version | Passed | Pass rate (95% CI) | Hallucination (95% CI) | Mean / 5 | p50 ms | p95 ms | Est. USD / 100 |",
        "|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for version, m in zip(["v1", "v2"], [a, b]):
        results.append(
            f"| {version} | {m['passed']}/{m['n']} | {m['rate']}% [{m['ci'][0]}, {m['ci'][1]}] | {m['hall']}% [{m['hall_ci'][0]}, {m['hall_ci'][1]}] | {m['mean']} | {m['p50']} | {m['p95']} | {m['cost']} |"
        )
    checks = sum(x["passed"] for x in data["tests"])
    total = len(data["tests"])
    if "cost" in exp["blocked"] and a["cost"] > 0:
        results += [
            "",
            f"Estimated generation cost per 100 conversations increased by {100 * (b['cost'] / a['cost'] - 1):.2f}%, above the 20% limit. Promotion is blocked. The active prompt remains v1.",
        ]
    m = data["metrics"]
    results += [
        "",
        f"**{counts['fixed']} fixed · {counts['regressed']} regressed · {counts['unchanged']} unchanged**. Gate result — "
        + ("blocked on " + ", ".join(exp["blocked"]) if exp["blocked"] else "passed")
        + ".",
        "",
        f"The Overview shows the separate labeled set. {m['passed']} of {n} replies passed, {m['hall']}% were flagged for hallucinations and {latency_label} p95 was {m['p95']} ms. Injection checks passed in {checks} of {total} cases.",
        "",
        "### Resume bullets",
        "",
        f"- Built a LangGraph evaluation pipeline and measured {macro[2]}% macro F1 on {n} labeled synthetic support conversations using {mode}.",
        f"- Replayed {a['n']} paired synthetic questions with {mode}, measuring {a['rate']}% and {b['rate']}% pass rates for the baseline and candidate.",
        f"- Tested prompt-injection handling on {total} adversarial transcripts with {mode}, detecting the false policy claim in {checks} cases.",
    ]
    path.write_text(
        text.split(start)[0]
        + start
        + "\n"
        + "\n".join(results)
        + "\n"
        + end
        + text.split(end)[1]
    )


if __name__ == "__main__":
    write()
