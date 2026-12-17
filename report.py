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
        f"Lowest F1 was **{meta['labels'][weak].replace('_', ' ')}**. Rows in the confusion matrix are true classes. Columns are predictions in the same order.",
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
    m = data["metrics"]
    results += [
        "",
        f"**{counts['fixed']} fixed · {counts['regressed']} regressed · {counts['unchanged']} unchanged**. Gate result — "
        + ("blocked on " + ", ".join(exp["blocked"]) if exp["blocked"] else "passed")
        + ".",
        "",
        f"The Overview shows the separate labeled set. {m['passed']} of {n} replies passed, {m['hall']}% were flagged for hallucinations and end-to-end p95 was {m['p95']} ms. Injection checks passed in {checks} of {total} cases.",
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
