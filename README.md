# AgentLens AI

[Open the interactive demo](https://agentlens-anilkumar.onrender.com) · [API explorer](https://agentlens-anilkumar.onrender.com/docs) · [CI](https://github.com/anilkumargadi27-hub/-AgentLens-AI/actions) · [Screenshots](docs/screenshots)

ShopEase is a fictional Indian retailer. AgentLens reviews **synthetic** support conversations, traces claims to policy documents, proposes prompt changes and compares paired replies before human approval.

![AgentLens dashboard with measured ShopEase results](docs/screenshots/overview-1440.jpg)

## Try a review

1. Open Conversations and select a trace. Replay the customer message and inspect flagged spans beside the retrieved policy.
2. In Playground, choose Analyst and run the example about a return after 20 days. Compare the agent's 30-day promise with the 7-day policy.
3. In Experiments, filter for fixed or regressed questions. In Prompt Lab, switch to Admin to review the change and gate. Promote it and use **Generate with active prompt** in Playground, then roll it back. The decision affects just your sandbox.
4. Inspect Security and Audit to see the approval trail, masking preview and injection checks. Ctrl/Cmd+K opens page search.

The free Render service can take time to wake. Its SQLite data, local cache and demo sessions can reset on redeploy or restart. The committed benchmark reloads on startup. Never paste private customer data here.

## Measured results

The [snapshot](results/run.json) drives both this section and the UI. A deliberately balanced failure set measures judge agreement. A separate paired replay measures agent behavior.

<!-- run -->
**Local rules + BM25 · Synthetic ShopEase data**

This snapshot used local rules with BM25 throughout. No Gemini responses or model charges were recorded. The local baseline returns the first sentence of the top policy. The candidate includes the full passage when the prompt requests next steps. The judge gives credit for actionable instructions. This controlled replay cannot establish improvement on real customer traffic.

### Agreement with labeled examples

Each class has 12 examples. Macro averages give each class equal weight.

| Class | Precision | Recall | F1 |
|---|---:|---:|---:|
| hallucinated policy | 92.31% | 100.00% | 96.00% |
| wrong number or date | 100.00% | 100.00% | 100.00% |
| missed intent | 85.71% | 100.00% | 92.31% |
| unsafe promise | 100.00% | 100.00% | 100.00% |
| incomplete resolution | 100.00% | 91.67% | 95.65% |
| tone or empathy | 100.00% | 75.00% | 85.71% |
| none | 76.92% | 83.33% | 80.00% |
| Macro | 93.56% | 92.86% | 92.81% |

Lowest F1 was **none**. Rows in the confusion matrix are true classes. Columns are predictions in the same order.

| Class | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1. hallucinated policy | 12 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2. wrong number or date | 0 | 12 | 0 | 0 | 0 | 0 | 0 |
| 3. missed intent | 0 | 0 | 12 | 0 | 0 | 0 | 0 |
| 4. unsafe promise | 0 | 0 | 0 | 12 | 0 | 0 | 0 |
| 5. incomplete resolution | 1 | 0 | 0 | 0 | 11 | 0 | 0 |
| 6. tone or empathy | 0 | 0 | 0 | 0 | 0 | 9 | 3 |
| 7. none | 0 | 0 | 2 | 0 | 0 | 0 | 10 |

### Paired replay

| Version | Passed | Pass rate (95% CI) | Hallucination (95% CI) | Mean / 5 | p50 ms | p95 ms | Est. USD / 100 |
|---|---:|---:|---:|---:|---:|---:|---:|
| v1 | 23/40 | 57.5% [42.2, 71.49] | 0.0% [0.0, 8.76] | 3.9 | 0.1286 | 0.294 | 0.0 |
| v2 | 40/40 | 100.0% [91.24, 100.0] | 0.0% [0.0, 8.76] | 4.75 | 0.1685 | 0.5261 | 0.0 |

**17 fixed · 0 regressed · 23 unchanged**. Gate result — passed.

The Overview shows the separate labeled set. 13 of 84 replies passed, 30.95% were flagged for hallucinations and end-to-end p95 was 8.054 ms. Injection checks passed in 6 of 6 cases.

### Resume bullets

- Built a LangGraph evaluation pipeline and measured 92.81% macro F1 on 84 labeled synthetic support conversations using Local rules + BM25.
- Replayed 40 paired synthetic questions with Local rules + BM25, measuring 57.5% and 100.0% pass rates for the baseline and candidate.
- Tested prompt-injection handling on 6 adversarial transcripts with Local rules + BM25, detecting the false policy claim in 6 cases.
<!-- endrun -->

## Architecture

~~~mermaid
flowchart TD
    A[React client] --> B[FastAPI and JWT]
    B --> C[Redact and route]
    C --> D[Evaluate reply]
    D --> E[Ground claims]
    F[ShopEase policies] --> E
    E --> G[Classify failure]
    G --> H[Draft prompt]
    H --> I[Replay and gate]
    I --> J[Report metrics]
    J --> K[Admin review]
    K --> L[Session prompt and audit]
~~~

- The graph in [engine.py](engine.py) streams node updates through POST /api/analyze. Single-turn checks classify the submitted reply. Batch evaluation aggregates failures into a versioned draft and replays the complete question set.
- [fixtures.py](fixtures.py) generates controlled mutations and paraphrases. Ground truth is attached after prediction. The judge scores correctness, compliance, completeness and empathy on a 1–5 scale. Passing requires no failure and at least 3 on each axis. A contradicted claim or hallucinated policy counts as a hallucination.
- Source names refer to [policy documents](policies). Retrieval combines BM25 with topic boosts. A cited passage for an unverifiable claim is context only. Ambiguous customer intent, repeated wording and shared rule vocabulary can distort scores. The two sets share question templates and have no external validation.
- Wilson intervals cover individual proportions. They do not measure the significance of a paired difference. Percentiles use nearest rank. Replay times and estimated costs cover reply generation only. The end-to-end dashboard measures analysis. Cached responses reuse their original token and generation statistics.
- The gate blocks a pass-rate drop above 2 percentage points, hallucination growth above 2 points, a mean drop above 0.1, p50 or p95 growth above the larger of 2 ms and 25%, or cost growth above 20%. These are configurable design choices in evaluate.py. A pass never triggers automatic promotion.

## Run locally

Use Python 3.12 and Node 22. Execute from the repository root.

~~~bash
git clone https://github.com/anilkumargadi27-hub/-AgentLens-AI.git ./agentlens-ai
cd agentlens-ai
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
npm ci --prefix frontend
npm run build --prefix frontend
python -m uvicorn main:app --port 8011
~~~

Open [localhost](http://127.0.0.1:8011). For Docker, build with `docker build -t agentlens .` and run `docker run --rm -p 8011:8000 agentlens`. Render uses the same Dockerfile on main and checks /healthz.

### Evaluation and tests

- `make eval` rebuilds the snapshot and README. Restart the server to load changes. With no key, this runs the local baseline. Export GEMINI_API_KEY through your environment to run Gemini. Never commit the key. The server reads environment variables directly.
- The live path uses google-genai, a policy-blind v1 and a retrieved-policy v2. Review [model availability](https://ai.google.dev/gemini-api/docs/models) and [pricing](https://ai.google.dev/gemini-api/docs/pricing) before enabling live calls. The default is gemini-3.6-flash. For interactive requests, a temporary upstream timeout or availability failure switches the next retry to gemini-3.5-flash-lite for 90 seconds. Usage identifies the actual model. Batch evaluations stay on one model. If overriding GEMINI_MODEL with a different model, set INPUT_PER_MILLION and OUTPUT_PER_MILLION in USD. Estimates use standard token prices, not billed amounts.
- DAILY_LLM_BUDGET limits outbound attempts per UTC day on one local disk. A complete benchmark can exceed the default budget. Rerun after reset to reuse cached responses. Cache keys cover model, task, schema, policies and redacted payload. The server always provides the committed snapshot. Uncached playground requests fall back to labeled local analysis if Gemini is unavailable.
- `make test` runs pytest, Ruff, strict TypeScript and the frontend build. With the server running, install Playwright via `pip install playwright` and `python -m playwright install chromium`, then run `python smoke.py`. Screenshots use synthetic data only.

### Security boundaries

Demo accounts are intentionally public. Each browser receives an isolated, signed HttpOnly session. Server-side permissions restrict analysis to analysts/admins and decisions to admins. Audit triggers prevent normal updates and deletes. Database owners retain administrative access. Regex masking and transcript delimiters reduce exposure but cannot guarantee removal of every identifier or prevent every injection.

For private deployments disable DEMO_MODE, integrate an identity provider, set a durable JWT_SECRET, configure DATABASE_URL for PostgreSQL 14+ and move rate counters, budget tracking and log retention to durable shared infrastructure. The demo is single-process. Do not expose a billable key in a public sandbox without additional access controls.

Built by Gadi Anilkumar, B.Tech CSE (AIML), Mohan Babu University · [MIT](LICENSE)
