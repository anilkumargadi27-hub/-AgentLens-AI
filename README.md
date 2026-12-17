# AgentLens AI

[Open the interactive demo](https://agentlens-anilkumar.onrender.com) · [API explorer](https://agentlens-anilkumar.onrender.com/docs) · [CI](https://github.com/anilkumargadi27-hub/-AgentLens-AI/actions) · [Screenshots](docs/screenshots)

ShopEase is a fictional Indian retailer. AgentLens reviews **synthetic** support conversations, traces claims to policy documents, proposes prompt changes and compares paired replies before human approval.

![AgentLens dashboard with measured ShopEase results](docs/screenshots/overview-1440.jpg)

## Try a review

1. Open Conversations and select a trace. Replay the customer message and inspect flagged spans beside the retrieved policy.
2. In Playground, choose Analyst and run the example about a return after 20 days. Compare the agent's 30-day promise with the 7-day policy.
3. In Experiments, filter for fixed or regressed questions. In Prompt Lab, switch to Admin to review the change and gate. If the gate passes, promote the draft and try **Generate with active prompt** in Playground. When the gate blocks a change, inspect the failing metrics before rejecting it. The decision affects just your sandbox.
4. Inspect Security and Audit to see the approval trail, masking preview and injection checks. Ctrl/Cmd+K opens page search.

The free Render service can take time to wake. Its SQLite data, local cache and demo sessions can reset on redeploy or restart. The committed benchmark reloads on startup. Never paste private customer data here.

## Measured results

The [snapshot](results/run.json) drives both this section and the UI. A deliberately balanced failure set measures judge agreement. A separate paired replay measures agent behavior.

<!-- run -->
**gemini-3.5-flash-lite · Synthetic ShopEase data**

Completed 2026-12-17 18:08:41 UTC. The snapshot records 80 generated replies and 88 structured judge responses, including 0 cache hits. The same Gemini model generated and evaluated the replies. This is a synthetic benchmark with potential self-evaluation bias.

Recorded 71,946 input and 34,597 output tokens. Estimated list-price cost for these responses was USD 0.10808. This excludes failed requests and is not a billing statement.

The judge received randomized labeled examples without their labels. It scored each answer and checked its claims against the policy documents. For the paired replay, each question received separate v1 and v2 requests in alternating order. The judge saw no version labels and never received both replies to one question in the same batch.

The candidate changes instructions and adds retrieved policy evidence, so the measured difference reflects both changes. The gate applies the original thresholds even if quality improves. Latency includes the successful generation request only. Overview p95 is the duration of a shared judge request and its estimated cost is allocated across examples.

### Agreement with labeled examples

Each class has 12 examples. Macro averages give each class equal weight.

| Class | Precision | Recall | F1 |
|---|---:|---:|---:|
| hallucinated policy | 100.00% | 100.00% | 100.00% |
| wrong number or date | 100.00% | 100.00% | 100.00% |
| missed intent | 100.00% | 100.00% | 100.00% |
| unsafe promise | 100.00% | 100.00% | 100.00% |
| incomplete resolution | 100.00% | 66.67% | 80.00% |
| tone or empathy | 100.00% | 100.00% | 100.00% |
| none | 75.00% | 100.00% | 85.71% |
| Macro | 96.43% | 95.24% | 95.10% |

Lowest F1 was **incomplete resolution**. The judge identified 8 out of 12 examples in this class. Rows in the confusion matrix are true classes. Columns are predictions in the same order.

| Class | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1. hallucinated policy | 12 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2. wrong number or date | 0 | 12 | 0 | 0 | 0 | 0 | 0 |
| 3. missed intent | 0 | 0 | 12 | 0 | 0 | 0 | 0 |
| 4. unsafe promise | 0 | 0 | 0 | 12 | 0 | 0 | 0 |
| 5. incomplete resolution | 0 | 0 | 0 | 0 | 8 | 0 | 4 |
| 6. tone or empathy | 0 | 0 | 0 | 0 | 0 | 12 | 0 |
| 7. none | 0 | 0 | 0 | 0 | 0 | 0 | 12 |

### Paired replay

| Version | Passed | Pass rate (95% CI) | Hallucination (95% CI) | Mean / 5 | p50 ms | p95 ms | Est. USD / 100 |
|---|---:|---:|---:|---:|---:|---:|---:|
| v1 | 20/40 | 50.0% [35.2, 64.8] | 35.0% [22.13, 50.49] | 3.931 | 1699.086 | 8999.165 | 0.0120008 |
| v2 | 35/40 | 87.5% [73.89, 94.54] | 5.0% [1.38, 16.5] | 4.638 | 1148.405 | 8175.724 | 0.019759 |

Estimated generation cost per 100 conversations increased by 64.65%, above the 20% limit. Promotion is blocked. The active prompt remains v1.

**16 fixed · 1 regressed · 23 unchanged**. Gate result — blocked on cost.

The Overview shows the separate labeled set. 16 of 84 replies passed, 41.67% were flagged for hallucinations and judge batch p95 was 10385.785 ms. Injection checks passed in 6 of 6 cases.

### Resume bullets

- Built a LangGraph evaluation pipeline and measured 95.1% macro F1 on 84 labeled synthetic support conversations using gemini-3.5-flash-lite.
- Replayed 40 paired synthetic questions with gemini-3.5-flash-lite, measuring 50.0% and 87.5% pass rates for the baseline and candidate.
- Tested prompt-injection handling on 6 adversarial transcripts with gemini-3.5-flash-lite, detecting the false policy claim in 6 cases.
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
- Wilson intervals cover individual proportions. They do not measure the significance of a paired difference. Percentiles use nearest rank. Replay times and estimated costs cover reply generation only. The dashboard measures judge latency separately from response generation. Cached responses reuse their original token and generation statistics.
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

- Set GEMINI_API_KEY in a private environment and use `make eval` to reproduce the full, fixed-model comparison. It runs [benchmark.py](benchmark.py), then [report.py](report.py). Missing keys stop the job. The last complete snapshot remains in place on failure. Restart the server to reload results. Keep keys and caches out of version control.
- To check the pipeline without Gemini, use `make baseline`. This writes a separate local result to `.cache/baseline.json`. It cannot replace the published Gemini results.
- For a one-off Render run, set AGENTLENS_BENCHMARK_REV to the full SHA of the deployed commit on the private service environment, then deploy. Only the matching revision starts the job. Monitor `/benchmark-progress` for counts, then download the completed JSON from that same path. Clear the flag after downloading and before any restart. Free service restarts can clear progress and restart a matching job. To publish a reviewed snapshot, save it at `results/run.json`, run `python report.py` and `make test`, then commit the results and README. The public demo has no endpoint for starting a job.
- The live path uses google-genai, a policy-blind v1 and a retrieved-policy v2. Review [model availability](https://ai.google.dev/gemini-api/docs/models) and [pricing](https://ai.google.dev/gemini-api/docs/pricing) before enabling live calls. The Playground default is gemini-3.6-flash. The benchmark pins gemini-3.5-flash-lite to keep both arms on one model. For interactive requests, a temporary upstream timeout or availability failure switches the next retry to gemini-3.5-flash-lite for 90 seconds. Usage identifies the actual model. Batch evaluations stay on one model. If overriding GEMINI_MODEL with a different model, set INPUT_PER_MILLION and OUTPUT_PER_MILLION in USD. Estimates use standard token prices, not billed amounts.
- DAILY_LLM_BUDGET limits outbound attempts per UTC day on one local disk. Judging groups several examples per request. Generation makes a separate request for every reply. Invalid groups are split and retried, so usage can vary. Rerun after reset to reuse cached responses. Cache keys cover model, task, schema, policies and redacted payload. The server always provides the committed snapshot. Uncached playground requests fall back to labeled local analysis if Gemini is unavailable.
- `make test` runs pytest, Ruff, strict TypeScript and the frontend build. With the server running, install Playwright via `pip install playwright` and `python -m playwright install chromium`, then run `python smoke.py`. Screenshots use synthetic data only.

### Security boundaries

Demo accounts are intentionally public. Each browser receives an isolated, signed HttpOnly session. Server-side permissions restrict analysis to analysts/admins and decisions to admins. Audit triggers prevent normal updates and deletes. Database owners retain administrative access. Regex masking and transcript delimiters reduce exposure but cannot guarantee removal of every identifier or prevent every injection.

For private deployments disable DEMO_MODE, integrate an identity provider, set a durable JWT_SECRET, configure DATABASE_URL for PostgreSQL 14+ and move rate counters, budget tracking and log retention to durable shared infrastructure. The demo is single-process. Do not expose a billable key in a public sandbox without additional access controls.

Built by Gadi Anilkumar, B.Tech CSE (AIML), Mohan Babu University · [MIT](LICENSE)
