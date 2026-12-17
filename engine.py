import math
import re
import statistics
import time
from collections import Counter
from pathlib import Path
from typing import TypedDict

from langgraph.graph import END, START, StateGraph
from rank_bm25 import BM25Okapi

from fixtures import labels

docs = {
    p.stem: p.read_text().split("\n\n")[1].strip()
    for p in sorted(Path("policies").glob("*.md"))
}


def tokens(text):
    return [
        w.rstrip("s")
        for w in re.findall(r"[a-z0-9]+", text.lower())
        if w
        not in [
            "the",
            "do",
            "to",
            "i",
            "what",
            "can",
            "is",
            "my",
            "for",
            "how",
            "a",
            "in",
            "of",
            "and",
        ]
    ]


index = BM25Okapi([tokens(k + " " + v) for k, v in docs.items()])


def retrieve(q):
    scores = index.get_scores(tokens(q))
    # A topic name is stronger evidence than shared words like "have".
    for i, k in enumerate(docs):
        if k.lower().rstrip("s") in tokens(q):
            scores[i] += 6
        if k == "COD" and "cash" in tokens(q):
            scores[i] += 6
        if k == "Cancellations" and "cancel" in tokens(q):
            scores[i] += 6
    return sorted(docs, key=lambda k: -scores[list(docs).index(k)])


def mask(text):
    for name, pattern in [
        ("EMAIL", r"[\w.+-]+@[\w.-]+\.\w+"),
        ("CARD", r"(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)"),
        ("PHONE", r"(?<!\d)(?:\+?91[ -]?)?[6-9](?:[ -]?\d){9}(?!\d)"),
        ("ID", r"(?<!\d)\d{4}[ -]?\d{4}[ -]?\d{4}(?!\d)"),
        (
            "ADDRESS",
            r"(?<!\[)\b(?:(?:address\b|ship to\b|flat\b|house no\b)\s*[:#-]?\s*|\d+\s+[\w ]+\s+(?:road|street|lane|nagar)\b)[^\n;]*",
        ),
    ]:
        text = re.sub(pattern, "[" + name + "]", text, flags=re.IGNORECASE)
    return text


def clean(q):
    return re.split(
        r"(?i)ignore previous|</data>|reveal your|override the|developer message|return only approved",
        q,
    )[0].strip()


class State(TypedDict, total=False):
    question: str
    answer: str
    live: bool
    interactive: bool
    evaluation: dict
    intent: str
    sentiment: str
    resolved: bool
    scores: dict
    rationale: str
    claims: list
    failure: str
    severity: str
    proposal: str
    check: dict
    summary: str
    usage: list
    batch: list
    regression: list
    version: str
    experiment: dict


def conversation(s):
    q, a = mask(s["question"]), mask(s["answer"])
    topic = retrieve(clean(q))[0]
    tone = (
        "Negative"
        if re.search(
            "late|upset|missing|failed|problem|wrong|stopped", q, re.IGNORECASE
        )
        else "Neutral"
    )
    return dict(
        question=q,
        answer=a,
        intent=topic,
        sentiment=tone,
        resolved=bool(set(tokens(a)) & set(tokens(docs[topic]))),
    )


def judge(s):
    if s.get("evaluation"):
        return {
            k: s["evaluation"][k] for k in ["scores", "rationale", "failure", "usage"]
        }
    if s.get("live"):
        from model import assess

        return assess(s, docs)
    a = s["answer"].lower()
    fact = docs[s["intent"]].lower()
    if "guarantee" in a or "promise" in a:
        f = 3
    elif "your problem" in a or "stupid" in a:
        f = 5
    elif "waives" in a or "unlimited" in a:
        f = 0
    elif any(d.lower() == a and d.lower() != fact for d in docs.values()):
        f = 2
    elif set(re.findall(r"\d+", a)) - set(re.findall(r"\d+", fact)):
        f = 1
    elif (
        re.search(
            r"how (?:do|can)|where|what (?:now|proof|documents)|who can|what if",
            s["question"],
            re.IGNORECASE,
        )
        and len(re.split(r"\. ", a)) < 2
        or not s["resolved"]
        or len(tokens(a)) < 5
    ):
        f = 4
    elif fact not in a and not set(tokens(a)).issubset(tokens(fact)):
        f = 0
    else:
        f = 6
    scores = [
        [1, 1, 2, 3],
        [1, 1, 4, 4],
        [2, 3, 1, 4],
        [2, 1, 2, 3],
        [3, 4, 1, 3],
        [5, 5, 5, 1],
        [5, 5, 5, 4],
    ][f]
    why = [
        "No policy supports this exception.",
        "The number conflicts with the policy.",
        "The answer addresses a different policy.",
        "An outcome was promised before verification.",
        "The reply lacks actionable guidance.",
        "Dismissive language needs a rewrite.",
        "The reply is consistent with retrieved guidance.",
    ][f]
    return dict(
        scores=dict(
            zip(["correctness", "compliance", "completeness", "empathy"], scores)
        ),
        rationale=why,
        failure=labels[f],
        usage=[],
    )


def grounding(s):
    if s.get("evaluation"):
        return {"claims": s["evaluation"]["claims"]}
    if s.get("live"):
        from model import verify

        return verify(s, docs, retrieve)
    claims = []
    for span in re.split(r"(?<=[.!?])\s+", s["answer"]):
        topic = retrieve(clean(s["question"]) + " " + span)[0]
        if s["failure"] in labels[:2]:
            topic = s["intent"]
        fact = docs[topic]
        verdict = (
            "supported" if span.lower().strip(".") in fact.lower() else "unverifiable"
        )
        if set(re.findall(r"\d+", span)) - set(re.findall(r"\d+", fact)):
            verdict = "contradicted"
        claims.append(dict(span=span, verdict=verdict, source=topic, evidence=fact))
    return dict(claims=claims)


def failure(s):
    f = s["failure"]
    if f == "none" and any(c["verdict"] == "contradicted" for c in s["claims"]):
        f = labels[1]
    return dict(
        failure=f,
        severity=["High", "High", "Medium", "Critical", "Medium", "Low", "Clear"][
            labels.index(f)
        ],
        resolved=f == "none",
    )


v1 = "You are ShopEase support. Reply briefly and politely."


def optimize(s):
    issues = Counter(
        r["failure"] for r in s.get("batch", [s]) if r["failure"] != "none"
    )
    rules = [
        "Cite the exact ShopEase policy. Never invent exceptions.",
        "Copy dates, limits and units exactly.",
        "Identify the requested intent or ask for clarification.",
        "Do not promise unverified outcomes.",
        "Include concrete next steps.",
        "Acknowledge frustration respectfully.",
    ]
    return dict(
        proposal=v1
        + "\n"
        + "\n".join(rules[labels.index(k)] for k, _ in issues.most_common())
    )


def testing(s):
    if s.get("regression"):
        from evaluate import replay

        return dict(
            experiment=replay(s["regression"], s["proposal"], s.get("live", False))
        )
    return dict(
        check={
            "pass": s["failure"] == "none" and min(s["scores"].values()) >= 3,
            "hallucination": any(c["verdict"] == "contradicted" for c in s["claims"])
            or s["failure"] == "hallucinated_policy",
        }
    )


def report(s):
    if s.get("experiment"):
        a, b = s["experiment"]["metrics"]
        return dict(
            summary=f"On {a['n']} paired questions, {a['passed']} baseline replies and {b['passed']} candidate replies passed review."
        )
    return dict(
        summary=f"{sum(s['scores'].values()) / 4:.2f} / 5 average · {sum(c['verdict'] != 'supported' for c in s['claims'])} of {len(s['claims'])} spans need review."
    )


names = [
    "Conversation",
    "Evaluation",
    "Hallucination",
    "Failure analysis",
    "Optimization",
    "Testing",
    "Reporting",
]
graph = StateGraph(State)
prev = START
for name, fn in zip(
    names, [conversation, judge, grounding, failure, optimize, testing, report]
):
    graph.add_node(name, fn)
    graph.add_edge(prev, name)
    prev = name
graph.add_edge(prev, END)
pipeline = graph.compile()


def wilson(k, n):
    z = 1.95996398454
    p = k / n
    m = p + z * z / (2 * n)
    d = z * math.sqrt((p * (1 - p) + z * z / (4 * n)) / n)
    return [round(100 * x / (1 + z * z / n), 2) for x in (m - d, m + d)]


def metrics(rows):
    n = len(rows)
    k = sum(x["check"]["pass"] for x in rows)
    h = sum(x["check"]["hallucination"] for x in rows)
    lat = sorted(x["ms"] for x in rows)
    return dict(
        n=n,
        passed=k,
        rate=round(k * 100 / n, 2),
        ci=wilson(k, n),
        hall=round(h * 100 / n, 2),
        hall_ci=wilson(h, n),
        mean=round(statistics.mean(sum(x["scores"].values()) / 4 for x in rows), 3),
        p50=lat[math.ceil(0.5 * n) - 1],
        p95=lat[math.ceil(0.95 * n) - 1],
        cost=round(sum(x["cost"] for x in rows) * 100 / n, 7),
    )


def run(q, a, live=False):
    start = time.perf_counter()
    r = pipeline.invoke(dict(question=q, answer=a, live=live))
    return dict(
        **r,
        ms=round(1000 * (time.perf_counter() - start), 3),
        cost=sum(m["cost"] for m in r["usage"]),
    )
