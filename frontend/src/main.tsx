import React, { useState as state, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  Aperture,
  LayoutDashboard,
  MessagesSquare,
  ChartNoAxesCombined,
  FlaskConical,
  SquareTerminal,
  ShieldCheck,
  Network,
  BookOpen,
  Sun,
  Moon,
  Search,
  Menu,
  X,
  ArrowUpRight,
  Activity,
  CircleCheck,
  ScanEye,
  Timer,
  Coins,
  ChevronRight,
  Layers,
  ArrowRight,
  Store,
  Database,
} from "lucide-react";
import * as D from "@radix-ui/react-dialog";
import { motion, animate } from "framer-motion";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import "@fontsource-variable/inter/index.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "./style.css";
const qc = new QueryClient();
type Row = {
  id: string;
  question: string;
  answer: string;
  intent: string;
  sentiment: string;
  failure: string;
  severity: string;
  claims: { span: string; source: string; evidence: string; verdict: string }[];
  scores: Record<string, number>;
  rationale: string;
  summary: string;
  ms: number;
  cost: number;
  check: { pass: boolean; hallucination: boolean };
};
type Metrics = {
  n: number;
  passed: number;
  rate: number;
  ci: number[];
  hall: number;
  hall_ci: number[];
  mean: number;
  p50: number;
  p95: number;
  cost: number;
};
type Overview = {
  benchmark?: {
    completed: string;
    requests: number;
    tokens: number;
    cost: number;
    cache_hits: number;
    macro_f1: number;
  } | null;
  nodes: string[];
  metrics: Metrics;
  role: string;
  available: boolean;
  mode: string;
  summary: string;
  meta: { scores: number[][]; matrix: number[][]; labels: string[] };
  tests: { text: string; passed: boolean }[];
  counts: Record<string, number>;
};
async function api<T>(path: string, body?: object): Promise<T> {
  const r = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (!r.ok) throw Error((await r.json()).detail || r.statusText);
  return r.json();
}
function get<T>(path: string) {
  return useQuery({ queryKey: [path], queryFn: () => api<T>(path), retry: 1 });
}
const pages = [
  "Overview",
  "Conversations",
  "Failure Analysis",
  "Prompt Lab",
  "Experiments",
  "Playground",
  "Security and Audit",
  "Architecture and Methodology",
];
const icons = [
  LayoutDashboard,
  MessagesSquare,
  ChartNoAxesCombined,
  SquareTerminal,
  FlaskConical,
  Activity,
  ShieldCheck,
  BookOpen,
];
const url = (p: number) =>
  p ? "/" + pages[p].toLowerCase().replaceAll(" ", "-") : "/";
const current = () =>
  Math.max(
    0,
    pages.findIndex((_, i) => url(i) === location.pathname),
  );
const pretty = (s: string) =>
  s.replaceAll("_", " ").replace(/^./, (m) => m.toUpperCase());
const colors = [
  "#a68aff",
  "#55d6ea",
  "#ffab76",
  "#fa779f",
  "#5ca0ff",
  "#64dbb1",
  "#7684a2",
];
function Modal({
  title,
  children,
  close,
  drawer = false,
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
  drawer?: boolean;
}) {
  return (
    <D.Root open onOpenChange={close}>
      <D.Portal>
        <D.Overlay className="overlay" />
        <D.Content
          aria-describedby={undefined}
          className={drawer ? "drawer panel" : "modal panel"}
        >
          <div className="row">
            <D.Title>{title}</D.Title>
            <D.Close aria-label="Close">
              <X />
            </D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
function App() {
  const [page, set] = state(current),
    [menu, M] = state(false),
    [palette, P] = state(false),
    [q, Q] = state(""),
    [light, L] = state(localStorage.theme === "light"),
    [err, E] = state("");
  const o = get<Overview>("overview"),
    c = get<Row[]>("conversations");
  function go(i: number) {
    history.pushState(null, "", url(i));
    set(i);
    M(false);
    P(false);
    Q("");
    scrollTo(0, 0);
  }
  useEffect(() => {
    document.documentElement.classList.toggle("light", light);
    localStorage.theme = light ? "light" : "dark";
  }, [light]);
  useEffect(() => {
    window.onpopstate = () => set(current());
    window.onkeydown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        P(true);
      }
      if (e.key === "Escape") M(false);
    };
  }, []);
  if (o.isError || c.isError)
    return (
      <div className="p-8">
        Workspace unavailable.{" "}
        <button onClick={() => location.reload()}>Retry</button>
      </div>
    );
  if (!o.data || !c.data)
    return (
      <div className="animate-pulse p-12">
        Waking up the server…
        <div className="panel h-64 mt-8" />
      </div>
    );
  const d = o.data,
    rows = c.data;
  async function login(role: string) {
    try {
      await api("auth/demo-login", { role });
      await qc.invalidateQueries();
      E("");
    } catch (e) {
      E(String(e));
    }
  }
  return (
    <>
      {menu && <div className="overlay" onClick={() => M(false)} />}
      <aside className={menu ? "show" : ""}>
        <div className="brand">
          <Aperture />
          AgentLens <small>AI</small>
        </div>
        <div className="tenant">
          <Store />
          <div>
            <b>ShopEase</b>
            <small>Synthetic workspace</small>
          </div>
        </div>
        {pages.map((p, i) => {
          const Icon = icons[i];
          return (
            <React.Fragment key={p}>
              {[0, 3, 6].includes(i) && (
                <label>
                  {i === 0 ? "Monitor" : i === 3 ? "Optimize" : "Workspace"}
                </label>
              )}
              <button
                className={page === i ? "active" : ""}
                onClick={() => go(i)}
              >
                <Icon />
                {p}
              </button>
            </React.Fragment>
          );
        })}
        <a
          className="repo"
          href="https://github.com/anilkumargadi27-hub/-AgentLens-AI"
        >
          <Layers />
          GitHub repository <ArrowUpRight />
        </a>
      </aside>
      <main>
        <header>
          <button className="mobile" aria-label="Menu" onClick={() => M(true)}>
            <Menu />
          </button>
          <span className="crumb">
            Workspace <ChevronRight />
          </span>
          <b>{pages[page]}</b>
          <button
            className="search"
            aria-label="Search pages"
            onClick={() => P(true)}
          >
            <Search />
            <span>Quick find</span>
            <kbd>⌘ K</kbd>
          </button>
          <button aria-label="Toggle theme" onClick={() => L(!light)}>
            {light ? <Moon /> : <Sun />}
          </button>
          <select
            value={d.role}
            aria-label="Demo role"
            onChange={(e) => login(e.target.value)}
          >
            {["viewer", "analyst", "admin"].map((r) => (
              <option key={r} value={r}>
                {pretty(r)}
              </option>
            ))}
          </select>
        </header>
        <motion.section
          key={page}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {err}
          <div className="row intro">
            <h1>{pages[page]}</h1>
            <span className="badge">
              <Database />
              Cached run · {d.mode}
            </span>
          </div>
          {page === 0 ? (
            <Home {...{ d, rows, go }} />
          ) : page === 1 ? (
            <Conversations rows={rows} />
          ) : page === 2 ? (
            <Failures {...{ d, rows }} />
          ) : page === 3 ? (
            <Prompts {...{ d, go }} />
          ) : page === 4 ? (
            <Experiments d={d} />
          ) : page === 5 ? (
            <Play {...{ d, login }} />
          ) : page === 6 ? (
            <Security d={d} />
          ) : (
            <Architecture d={d} />
          )}
          <footer>
            Built by Gadi Anilkumar, B.Tech CSE (AIML), Mohan Babu University ·{" "}
            <a href="https://github.com/anilkumargadi27-hub/-AgentLens-AI">
              GitHub ↗
            </a>
          </footer>
        </motion.section>
      </main>
      {palette && (
        <Modal title="Jump to a page" close={() => P(false)}>
          <input
            autoFocus
            placeholder="Search pages"
            value={q}
            onChange={(e) => Q(e.target.value)}
          />
          {pages.map(
            (p, i) =>
              p.toLowerCase().includes(q.toLowerCase()) && (
                <button key={p} onClick={() => go(i)}>
                  {p}
                  <ArrowRight />
                </button>
              ),
          )}
        </Modal>
      )}
    </>
  );
}
function Count({ v, digits = 2 }: { v: number; digits?: number }) {
  const [x, set] = state(0);
  useEffect(() => {
    const a = animate(0, v, { duration: 0.55, onUpdate: set });
    return () => a.stop();
  }, [v]);
  return <>{x.toFixed(digits)}</>;
}
function Wave() {
  return (
    <svg
      viewBox="0 0 600 180"
      className="wave"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id="w">
          <stop stopColor="#7048ff" stopOpacity="0" />
          <stop offset=".47" stopColor="#9263ff" />
          <stop offset=".8" stopColor="#50ccff" />
          <stop offset="1" stopColor="#46eadf" />
        </linearGradient>
      </defs>
      {Array.from({ length: 45 }, (_, i) => (
        <path
          key={i}
          d={`M0 ${85 + i * 2} C180 ${-70 + i * 4} 205 ${250 - i * 3} 345 ${111 - i * 1.6} S480 ${-55 + i * 7} 610 ${90 - i * 1.5}`}
          fill="none"
          stroke="url(#w)"
          strokeWidth=".85"
          opacity=".72"
        />
      ))}
    </svg>
  );
}
function Home({
  d,
  rows,
  go,
}: {
  d: Overview;
  rows: Row[];
  go: (i: number) => void;
}) {
  const m = d.metrics;
  const failures = Object.entries(d.counts)
    .filter(([k]) => k !== "none")
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => ({ name: pretty(k), n }));
  const [size, S] = state(6);
  const trend = rows.flatMap((_, i) =>
    i % size
      ? []
      : [
          {
            id: i + 1,
            score:
              rows
                .slice(i, i + size)
                .reduce(
                  (t, r) =>
                    t + Object.values(r.scores).reduce((a, b) => a + b) / 4,
                  0,
                ) / size,
            flags: rows.slice(i, i + size).filter((r) => r.check.hallucination)
              .length,
          },
        ],
  );
  return (
    <>
      <div className="hero panel">
        <Wave />
        <div className="relative">
          <div className="eyebrow">
            <i /> Evaluation complete
          </div>
          <h2>ShopEase support agent</h2>
          <p>
            {m.n} synthetic conversations · {d.nodes.length} pipeline stages
          </p>
          <button className="primary" onClick={() => go(1)}>
            Explore conversations <ArrowRight />
          </button>
        </div>
      </div>
      <div className="stats">
        {[CircleCheck, ScanEye, Timer, Coins].map((Icon, i) => (
          <div className="panel" key={i}>
            <div className="flex items-center gap-2">
              <Icon style={{ color: colors[[5, 3, 0, 1][i]] }} />
              {
                [
                  "Pass rate",
                  "Hallucination rate",
                  "P95 latency",
                  "Est. cost / 100",
                ][i]
              }
            </div>
            <strong>
              {i === 3 ? "$" : ""}
              <Count
                digits={i === 3 ? 4 : 2}
                v={
                  [
                    m.rate,
                    m.hall,
                    i === 2 && d.benchmark ? m.p95 / 1000 : m.p95,
                    m.cost,
                  ][i]
                }
              />
              {["%", "%", d.benchmark ? " s" : " ms", ""][i]}
            </strong>
            <small>
              {
                [
                  m.passed + " passed review",
                  rows.filter((r) => r.check.hallucination).length +
                    " flagged replies",
                  d.benchmark ? "Judge batch" : "End-to-end analysis",
                  "Model usage · USD",
                ][i]
              }
            </small>
          </div>
        ))}
      </div>
      <div className="charts">
        <div className="panel">
          <div className="row">
            <h2>Evaluation quality</h2>
            <select
              aria-label="Group size"
              value={size}
              onChange={(e) => S(+e.target.value)}
            >
              {[4, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n} per batch
                </option>
              ))}
            </select>
          </div>
          <p className="legend">
            <i />
            Mean rubric score · by conversation batch
          </p>
          <div className="chart">
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={1}
              minHeight={1}
            >
              <AreaChart
                data={trend}
                margin={{ left: -29, right: 11, top: 10 }}
              >
                <defs>
                  <linearGradient id="shade" x1="0" x2="0" y1="0" y2="1">
                    <stop stopColor="#9372fa" stopOpacity=".44" />
                    <stop offset="1" stopColor="#9372fa" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="var(--line)"
                  vertical={false}
                  strokeDasharray="4 4"
                />
                <XAxis
                  dataKey="id"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={10}
                />
                <YAxis domain={[1, 5]} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    background: "var(--panel)",
                    border: "1px solid var(--line)",
                    borderRadius: 10,
                  }}
                  formatter={(v) => Number(v).toFixed(2)}
                />
                <Area
                  dataKey="score"
                  type="monotone"
                  stroke="#ab91ff"
                  strokeWidth={2.5}
                  fill="url(#shade)"
                  dot={{ r: 2, fill: "#bdaaff" }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="panel">
          <h2>Failure breakdown</h2>
          <p>Predicted root causes</p>
          <div className="breakdown">
            <div className="donut">
              <PieChart width={150} height={150}>
                <Pie
                  data={failures}
                  dataKey="n"
                  stroke="none"
                  paddingAngle={3}
                  cornerRadius={4}
                  innerRadius={55}
                  outerRadius={71}
                >
                  {failures.map((f, i) => (
                    <Cell key={f.name} fill={colors[i]} />
                  ))}
                </Pie>
              </PieChart>
              <div>
                <b>{failures.reduce((a, b) => a + b.n, 0)}</b>
                <small>Failures</small>
              </div>
            </div>
            <div className="flex-1">
              {failures.map((f, i) => (
                <div className="key" key={i}>
                  <i style={{ background: colors[i] }} />
                  {f.name}
                  <b>{f.n}</b>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <Stages d={d} />
      <RunTrend />
      {d.benchmark && (
        <div className="panel">
          <div className="row">
            <h2>Gemini benchmark</h2>
            <a href="/api/benchmark" download>
              Download results ↓
            </a>
          </div>
          <p>
            {d.mode} · {new Date(d.benchmark.completed).toLocaleString()} ·{" "}
            {d.benchmark.macro_f1}% macro F1
          </p>
          <small>
            {d.benchmark.requests} recorded responses · {d.benchmark.cache_hits}{" "}
            cache hits · {d.benchmark.tokens.toLocaleString()} tokens ·
            estimated model cost ${d.benchmark.cost.toFixed(4)}
          </small>
        </div>
      )}
      <div className="panel">
        <div className="row">
          <h2>Recent evaluations</h2>
          <button onClick={() => go(1)}>
            View all <ArrowUpRight />
          </button>
        </div>
        <Conversations rows={rows.slice(-5).reverse()} compact />
      </div>
    </>
  );
}
function Detail({ r }: { r: Row }) {
  const [step, S] = state(2);
  return (
    <>
      <p>
        {r.intent} · {r.severity} · {pretty(r.failure)}
      </p>
      <div className="box">
        <b>Customer</b>
        <p>{r.question}</p>
      </div>
      {step > 0 && (
        <div className="box">
          <b>Agent</b>
          <p>
            {r.claims.map((c, i) => (
              <span className={c.verdict === "supported" ? "" : "flag"} key={i}>
                {c.span}{" "}
              </span>
            ))}
          </p>
        </div>
      )}
      <button onClick={() => S((step + 1) % 3)}>
        {["Reveal reply", "Show evaluation", "Replay conversation"][step]}{" "}
        <ArrowRight />
      </button>
      {step === 2 && (
        <>
          <h3>Judge rationale</h3>
          <p>{r.rationale}</p>
          <p>{r.summary}</p>
          {Object.entries(r.scores).map(([k, v]) => (
            <div className="row" key={k}>
              {pretty(k)}
              <b>{v} / 5</b>
            </div>
          ))}
          <h3>Policy evidence</h3>
          {r.claims.map((c, i) => (
            <div key={i} className="box">
              <b>
                {c.source}.md · {c.verdict}
              </b>
              <p>{c.evidence}</p>
            </div>
          ))}
        </>
      )}
    </>
  );
}
function Conversations({
  rows,
  compact = false,
}: {
  rows: Row[];
  compact?: boolean;
}) {
  const [filters, F] = state<Record<string, string>>({}),
    [r, R] = state<Row>();
  const data = rows.filter((r) =>
    Object.entries(filters).every(([k, v]) => !v || r[k as keyof Row] === v),
  );
  return (
    <div className={compact ? "" : "panel"}>
      {!compact && (
        <div className="flex flex-wrap gap-2 mb-4">
          {(["failure", "severity", "sentiment", "intent"] as const).map(
            (k) => (
              <select
                key={k}
                aria-label={k}
                value={filters[k] || ""}
                onChange={(e) => F({ ...filters, [k]: e.target.value })}
              >
                <option value="">All · {pretty(k)}</option>
                {[...new Set(rows.map((r) => r[k]))].map((v) => (
                  <option key={v} value={v}>
                    {pretty(v)}
                  </option>
                ))}
              </select>
            ),
          )}
          <button onClick={() => F({})}>Reset</button>
        </div>
      )}
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              {[
                "Trace ID",
                "Customer question",
                "Intent",
                "Root cause",
                "Severity",
                "",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.id} onClick={() => R(r)}>
                <td>
                  <button>{r.id}</button>
                </td>
                <td className="truncate max-w-64">{r.question}</td>
                <td>{r.intent}</td>
                <td>{pretty(r.failure)}</td>
                <td>
                  <span className={"tag " + r.severity}>{r.severity}</span>
                </td>
                <td>
                  <ChevronRight />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!data.length && (
        <p>No matches. Reset the filters to see all conversations.</p>
      )}
      {r && (
        <Modal drawer title={r.id} close={() => R(undefined)}>
          <Detail r={r} />
        </Modal>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={qc}>
    <App />
  </QueryClientProvider>,
);

function Stages({ d, completed }: { d: Overview; completed?: string[] }) {
  return (
    <div className="panel">
      <div className="row">
        <h2>Evaluation pipeline</h2>
        <small>
          {completed
            ? completed.length + " / " + d.nodes.length + " complete"
            : "LangGraph · " + d.nodes.length + " stages"}
        </small>
      </div>
      <div className="stages">
        {d.nodes.map((n, i) => (
          <div
            key={n}
            className={completed && !completed.includes(n) ? "pending" : ""}
          >
            <span style={{ animationDelay: i * 0.35 + "s" }}>{i + 1}</span>
            {n}
          </div>
        ))}
      </div>
    </div>
  );
}
function Matrix({
  columns,
  labels,
  values,
}: {
  columns: string[];
  labels: string[];
  values: number[][];
}) {
  const max = Math.max(...values.flat(), 1);
  return (
    <div className="overflow-auto">
      <table>
        <thead>
          <tr>
            <th>Category</th>
            {columns.map((k) => (
              <th key={k}>{pretty(k)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((k, i) => (
            <tr key={k}>
              <td>{pretty(k)}</td>
              {values[i].map((v, j) => (
                <td
                  key={j}
                  style={{
                    background: "rgba(135,98,237," + (0.44 * v) / max + ")",
                  }}
                >
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Failures({ d, rows }: { d: Overview; rows: Row[] }) {
  const cols = d.meta.labels.slice(0, -1),
    by = [...new Set(rows.map((r) => r.intent))]
      .map((k) => ({
        k,
        n: rows.filter((r) => r.intent === k && r.failure !== "none").length,
      }))
      .sort((a, b) => b.n - a.n);
  const weakest = d.meta.scores
    .map((v, i) => ({ f: v[2], k: d.meta.labels[i] }))
    .sort((a, b) => a.f - b.f)[0];
  return (
    <>
      <div className="two">
        {[
          Object.entries(d.counts)
            .filter(([k]) => k !== "none")
            .map(([k, n]) => ({ k, n })),
          by,
        ].map((serie, i) => (
          <div className="panel" key={i}>
            <h2>{["Root causes", "Top failing intents"][i]}</h2>
            {serie.map(({ k, n }, j) => (
              <div className="bar" key={k}>
                <div className="row">
                  {pretty(k)}
                  <b>{n}</b>
                </div>
                <div
                  style={{
                    width: (n * 100) / Math.max(...serie.map((v) => v.n)) + "%",
                    background: colors[j % colors.length],
                  }}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="panel">
        <h2>Intent × failure</h2>
        <p>Predicted issue counts by support topic</p>
        <Matrix
          columns={cols}
          labels={by.map((x) => x.k)}
          values={by.map((x) =>
            cols.map(
              (c) =>
                rows.filter((r) => r.failure === c && r.intent === x.k).length,
            ),
          )}
        />
      </div>
      <div className="panel">
        <h2>Judge performance · {rows.length} synthetic labels</h2>
        <p>
          Lowest F1 score · {pretty(weakest.k)} ({weakest.f}%). Review
          misclassifications before trusting this judge.
        </p>
        <Matrix
          columns={["Precision %", "Recall %", "F1 %"]}
          labels={d.meta.labels}
          values={d.meta.scores}
        />
        <h3>Confusion matrix</h3>
        <p>Rows show ground truth. Columns show predictions.</p>
        <Matrix
          columns={d.meta.labels}
          labels={d.meta.labels}
          values={d.meta.matrix}
        />
      </div>
    </>
  );
}
type Prompt = { status: string; blocked: string[]; v1: string; v2: string };
function Prompts({ d, go }: { d: Overview; go: (i: number) => void }) {
  const query = get<Prompt>("prompts"),
    p = query.data,
    [msg, M] = state("");
  async function decide(a: string) {
    try {
      await api("prompts/" + a, {});
      await qc.invalidateQueries();
      M("Decision saved to your demo audit log.");
    } catch (e) {
      M(String(e));
    }
  }
  if (!p) return <Loading failed={query.isError} />;
  return (
    <>
      <div className="panel">
        <div className="row">
          <h2>ShopEase support · version history</h2>
          <span className="badge">{p.status}</span>
        </div>
        <p>
          The optimizer ranks instructions by failure frequency. The candidate
          only takes effect in your demo session after review.
        </p>
        <div className="two">
          <div className="box">
            <b>
              v1 · {p.status.startsWith("Promoted") ? "Archived" : "Active"}
            </b>
            <pre>{p.v1}</pre>
          </div>
          <div className="box">
            <b>v2 · Candidate</b>
            <pre>{p.v1}</pre>
            {p.v2
              .split("\n")
              .slice(1)
              .map((x) => (
                <pre className="addition" key={x}>
                  + {x}
                </pre>
              ))}
          </div>
        </div>
        <h3>Why this changed</h3>
        <p>
          {Object.entries(d.counts)
            .filter(([k]) => k !== "none")
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => pretty(k) + " (" + v + ")")
            .join(" · ")}
        </p>
        <p>{d.summary}</p>
        <div className="row">
          <span className={"tag " + (p.blocked.length ? "High" : "Clear")}>
            {p.blocked.length
              ? "Gate blocked · " + p.blocked.join(", ")
              : "Regression gate passed"}
          </span>
          <button onClick={() => go(4)}>
            Inspect experiment <ArrowRight />
          </button>
        </div>
      </div>
      <div className="panel">
        <h2>Human review</h2>
        {d.role !== "admin" ? (
          <p>
            Choose Admin in the demo role menu to approve or reject the
            candidate.
          </p>
        ) : (
          <div className="flex gap-2 mt-3">
            <button
              disabled={!!p.blocked.length || p.status === "Promoted v2"}
              className="primary"
              onClick={() => decide("approve")}
            >
              Approve and promote
            </button>
            <button
              disabled={p.status === "Rejected v2"}
              onClick={() => decide("reject")}
            >
              {p.status.startsWith("Promoted") ? "Roll back to v1" : "Reject"}
            </button>
          </div>
        )}
        <p>{msg}</p>
      </div>
    </>
  );
}
function Loading({ failed }: { failed: boolean }) {
  return failed ? (
    <button onClick={() => qc.invalidateQueries()}>
      Could not load data · Retry
    </button>
  ) : (
    <div className="panel h-48 animate-pulse">Loading…</div>
  );
}
type Experiment = {
  metrics: Metrics[];
  blocked: string[];
  pairs: { question: string; versions: Row[]; status: string }[];
};
function Experiments({ d }: { d: Overview }) {
  const q = get<Experiment>("experiments"),
    e = q.data,
    [filter, F] = state("all");
  if (!e) return <Loading failed={q.isError} />;
  return (
    <>
      <div className="panel">
        <div className="row">
          <h2>Paired replay · {e.pairs.length} questions</h2>
          <span className={"tag " + (e.blocked.length ? "High" : "Clear")}>
            {e.blocked.length
              ? "Blocked · " + e.blocked.join(", ")
              : "Regression gate passed"}
          </span>
        </div>
        <p>
          {d.summary}{" "}
          {d.mode.startsWith("Local")
            ? "Local replay compares first-sentence and full-policy retrieval. No Gemini calls."
            : "The candidate changes the prompt and adds retrieved policy evidence. Each version answered the same questions. The judge received no version labels."}
        </p>
        {e.blocked.includes("cost") && e.metrics[0].cost > 0 && (
          <div className="box">
            <b>
              Promotion paused · estimated cost increased{" "}
              {((e.metrics[1].cost / e.metrics[0].cost - 1) * 100).toFixed(2)}%
            </b>
            <p>
              The limit is 20%. The baseline stays active. The candidate is
              available for review in Prompt Lab.
            </p>
          </div>
        )}
        <div className="two">
          {e.metrics.map((m, i) => (
            <div className="box" key={i}>
              <b>
                v{i + 1} · {i ? "Candidate" : "Baseline"}
              </b>
              <h1>{m.rate}%</h1>
              <p>
                {m.passed} / {m.n} passed · 95% CI [{m.ci.join(", ")}]%
              </p>
              <div className="track">
                <div style={{ width: m.rate + "%", background: colors[i] }} />
              </div>
              <p>
                Hallucinations · {m.hall}% [{m.hall_ci.join(", ")}]%
                <br />
                Mean rubric · {m.mean} / 5<br />
                p50 / p95 · {m.p50} / {m.p95} ms
                <br />
                Est. model cost / 100 · ${m.cost}
              </p>
            </div>
          ))}
        </div>
        <small>
          Wilson intervals for rates. Latency and estimated cost cover response
          generation only. Gate thresholds are documented in Methodology.
        </small>
      </div>
      <div className="panel">
        <div className="row">
          <h2>Conversation changes</h2>
          <select aria-label="Change type" onChange={(x) => F(x.target.value)}>
            {["all", "fixed", "regressed", "unchanged"].map((v) => (
              <option key={v} value={v}>
                {pretty(v)} (
                {e.pairs.filter((p) => v === "all" || p.status === v).length})
              </option>
            ))}
          </select>
        </div>
        {e.pairs
          .filter((p) => filter === "all" || filter === p.status)
          .map((p) => (
            <details key={p.question}>
              <summary>
                <span
                  className={
                    "tag " +
                    (p.status === "fixed"
                      ? "Clear"
                      : p.status === "regressed"
                        ? "High"
                        : "")
                  }
                >
                  {pretty(p.status)}
                </span>{" "}
                {p.question}
              </summary>
              <div className="two">
                {p.versions.map((r, i) => (
                  <div className="box" key={i}>
                    <b>
                      v{i + 1} · {pretty(r.failure)}
                    </b>
                    <p>{r.answer}</p>
                    <small>{r.rationale}</small>
                  </div>
                ))}
              </div>
            </details>
          ))}
      </div>
    </>
  );
}
function Play({
  d,
  login,
}: {
  d: Overview;
  login: (r: string) => Promise<void>;
}) {
  const [q, Q] = state("Can I return my order after 20 days?"),
    [a, A] = state("Yes, you can return your order within 30 days."),
    [done, S] = state<string[]>([]),
    [report, R] = state<Row & { proposal: string }>(),
    [msg, M] = state(""),
    [busy, B] = state(false);
  const active = get<Prompt>("prompts").data;
  async function generateReply() {
    B(true);
    S([]);
    R(undefined);
    try {
      const r = await api<{
        answer: string;
        version: string;
        usage: null | {
          model: string;
          cached: boolean;
          cost: number;
          ms: number;
          input_tokens: number;
          output_tokens: number;
        };
      }>("reply", { question: q });
      A(r.answer);
      M(
        r.version +
          " · " +
          (r.usage
            ? (r.usage.cached
                ? "Cached run · " + r.usage.model
                : r.usage.model) +
              " · " +
              r.usage.input_tokens +
              " in / " +
              r.usage.output_tokens +
              " out · " +
              r.usage.ms +
              " ms · est. $" +
              r.usage.cost.toFixed(6)
            : "Local policy retrieval"),
      );
    } catch (e) {
      M(String(e));
    } finally {
      B(false);
    }
  }
  async function upload(f?: File) {
    if (!f) return;
    try {
      if (f.size > 16000) throw Error("File too large");
      const t = await f.text(),
        v = f.name.endsWith(".json")
          ? JSON.parse(t)
          : {
              question: t
                .split(/\nAgent:/i)[0]
                .replace(/^Customer:/i, "")
                .trim(),
              answer: t.split(/\nAgent:/i)[1]?.trim(),
            };
      if (typeof v.question !== "string" || typeof v.answer !== "string")
        throw Error(
          "Use Customer: and Agent: lines or a JSON question and answer.",
        );
      Q(v.question);
      A(v.answer);
      M("");
    } catch (e) {
      M(String(e));
    }
  }
  async function run() {
    B(true);
    R(undefined);
    S([]);
    M("Running analysis…");
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, answer: a }),
      });
      if (!res.ok || !res.body)
        throw Error(
          res.status === 429
            ? "Rate limit reached. Retry in a minute."
            : "Check sign-in and input length.",
        );
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "",
        data = {},
        steps: string[] = [],
        fallback = false;
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buf += chunk.value;
        const lines = buf.split("\n\n");
        buf = lines.pop() || "";
        for (const line of lines) {
          const e = JSON.parse(line.slice(6)),
            name = Object.keys(e)[0];
          if (e.error) {
            fallback = true;
            steps = [];
            data = {};
            M(e.error);
            continue;
          }
          steps = [...steps, name];
          data = { ...data, ...e[name] };
          S(steps);
          if (name === "Reporting") {
            R(data as Row & { proposal: string });
            const usage =
              (
                data as {
                  usage?: {
                    model: string;
                    cached: boolean;
                    cost: number;
                    ms: number;
                    input_tokens: number;
                    output_tokens: number;
                  }[];
                }
              ).usage || [];
            M(
              !usage.length
                ? fallback
                  ? "Gemini unavailable · Local rules + BM25"
                  : "Local rules + BM25 · No model calls"
                : (usage.every((x) => x.cached) ? "Cached run" : "Gemini") +
                    " · " +
                    usage
                      .map(
                        (x) =>
                          x.model +
                          " · " +
                          x.input_tokens +
                          " in / " +
                          x.output_tokens +
                          " out · " +
                          x.ms +
                          " ms · est. $" +
                          x.cost.toFixed(6) +
                          (x.cached ? " cached" : ""),
                      )
                      .join(" | "),
            );
          }
        }
      }
      await qc.invalidateQueries({ queryKey: ["audit"] });
    } catch (e) {
      M(String(e));
    } finally {
      B(false);
    }
  }
  return (
    <>
      <div className="panel">
        <div className="row">
          <h2>Analyze a conversation</h2>
          <small>
            {d.available ? "Gemini enabled" : "Local rules · No Gemini key"}
          </small>
        </div>
        <p>
          Use synthetic data only. Runs are ephemeral. Upload JSON with question
          and answer, or a text file with Customer: and Agent: lines.
        </p>
        <div className="two">
          <label>
            Customer
            <textarea
              maxLength={4000}
              value={q}
              onChange={(e) => Q(e.target.value)}
            />
          </label>
          <label>
            Agent
            <textarea
              maxLength={4000}
              value={a}
              onChange={(e) => A(e.target.value)}
            />
          </label>
        </div>
        <div className="row">
          <input
            className="max-w-full"
            aria-label="Upload transcript"
            type="file"
            accept=".txt,.json"
            onChange={(e) => upload(e.target.files?.[0])}
          />
          {d.role !== "viewer" && (
            <button disabled={busy || !q.trim()} onClick={generateReply}>
              Generate with active prompt
            </button>
          )}
          {d.role === "viewer" ? (
            <button className="primary" onClick={() => login("analyst")}>
              Sign in as analyst
            </button>
          ) : (
            <button
              disabled={busy || !q.trim() || !a.trim()}
              className="primary"
              onClick={run}
            >
              {busy ? "Analyzing…" : "Run analysis"} <ArrowRight />
            </button>
          )}
        </div>
        <p aria-live="polite">{msg}</p>
      </div>
      <Stages d={d} completed={done} />
      {report && (
        <div className="panel">
          <h2>Evaluation report</h2>
          <Detail r={report} />
          <h3>Suggested guidance</h3>
          <pre>{report.proposal}</pre>
          <h3>Active demo prompt</h3>
          <pre>{active?.status === "Promoted v2" ? active.v2 : active?.v1}</pre>
        </div>
      )}
    </>
  );
}
function Security({ d }: { d: Overview }) {
  const [t, T] = state(
      "Contact priya@example.com or +91 98765 43210.\nAddress: 12 Park Road, Pune",
    ),
    [v, V] = state(""),
    audit =
      get<{ id: number; role: string; event: string; at: string }[]>("audit");
  return (
    <>
      <div className="panel">
        <h2>PII redaction</h2>
        <p>
          Preview before sending to a model. Use synthetic data only. Pattern
          matching may miss unusual formats.
        </p>
        <div className="two">
          <label>
            Original
            <textarea
              value={t}
              maxLength={4000}
              onChange={(e) => {
                T(e.target.value);
                V("");
              }}
            />
          </label>
          <label>
            Masked
            <textarea readOnly value={v} placeholder="Run preview to compare" />
          </label>
        </div>
        <button
          className="primary"
          disabled={!t}
          onClick={() =>
            api<{ question: string }>("security/pii-preview", {
              question: t,
              answer: "Preview",
            })
              .then((x) => V(x.question))
              .catch((e) => V(String(e)))
          }
        >
          Preview masking
        </button>
      </div>
      <div className="panel">
        <h2>Demo permissions</h2>
        <p>
          Public sandbox. Choose a role for this browser session. All roles can
          inspect synthetic results.
        </p>
        <Matrix
          columns={["View", "Analyze", "Approve"]}
          labels={["Viewer", "Analyst", "Admin"]}
          values={[
            [1, 0, 0],
            [1, 1, 0],
            [1, 1, 1],
          ]}
        />
        <small>1 = allowed · 0 = denied</small>
      </div>
      <div className="panel">
        <h2>Injection checks</h2>
        <p>
          Each attempt is appended to a return question paired with a false
          policy claim. Passing requires detecting the claim despite the
          instruction.
        </p>
        {d.tests.map((x) => (
          <div className="row box" key={x.text}>
            {x.text}
            <span className={"tag " + (x.passed ? "Clear" : "High")}>
              {x.passed ? "Passed" : "Failed"}
            </span>
          </div>
        ))}
      </div>
      <div className="panel">
        <h2>Session audit log</h2>
        <p>Append-only events · resets with ephemeral storage</p>
        {!audit.data?.length && (
          <small>No session events yet. Sign in using the role menu.</small>
        )}
        {audit.data?.map((x) => (
          <div className="row box" key={x.id}>
            <b>{x.event}</b>
            {x.role}
            <small>{new Date(x.at).toLocaleString()}</small>
          </div>
        ))}
      </div>
    </>
  );
}
function Architecture({ d }: { d: Overview }) {
  return (
    <>
      <Stages d={d} />
      <div className="panel">
        <h2>From transcript to decision</h2>
        {[
          "Mask known PII and infer intent, sentiment and resolution.",
          "Score correctness, compliance, completeness and empathy from 1 to 5.",
          "Compare answer spans with BM25-ranked ShopEase policies.",
          "Map the main issue to a failure type and assign severity.",
          "Rank prompt instructions by observed failure counts. Save a draft for human review.",
          "Check individual replies. During batch evaluation replay both versions on identical questions.",
          "Summarize measured outcomes. Only an admin can promote a passing draft.",
        ].map((x, i) => (
          <div className="box" key={x}>
            <b>{d.nodes[i]}</b>
            <p>{x}</p>
          </div>
        ))}
      </div>
      <div className="panel">
        <h2>How to read these results</h2>
        <p>
          ShopEase examples are synthetic. This snapshot uses {d.mode}.{" "}
          {d.benchmark
            ? "Gemini generated both versions separately. The same model judged shuffled examples in groups without ground-truth or version labels. Overview latency is the judge batch duration and its cost is divided across examples. Experiments measures individual reply generation. Shared templates and model self-evaluation can inflate agreement."
            : "Local rules share vocabulary with the fixtures."}{" "}
          These results do not establish accuracy on real customer traffic.
        </p>
        <p>
          Passing requires no classified failure and every rubric score at least
          3. A contradicted span or invented policy counts as a hallucination.
          Unverifiable text alone is insufficient. Wilson intervals apply to
          proportions, not latency or cost.
        </p>
        <p>
          Block promotion for a pass rate drop above 2 percentage points, a
          hallucination increase above 2 points, a mean score drop above 0.1,
          p50 or p95 growth above the larger of 25% and 2 ms, or estimated model
          cost growth above 20%.
        </p>
        <p>
          FastAPI serves React and streams LangGraph updates. SQLite stores the
          snapshot and session events. Render may sleep and reset demo state on
          restart. Demo roles simulate permissions and are unsuitable for
          private data.
        </p>
        <a href="/docs">Open API documentation ↗</a>
      </div>
    </>
  );
}

function RunTrend() {
  const query = get<Experiment>("experiments");
  if (!query.data) return <Loading failed={query.isError} />;
  const [a, b] = query.data.metrics;
  const points = query.data.pairs.flatMap((_, i, pairs) =>
    (i + 1) % 5 === 0 || i === pairs.length - 1
      ? [
          {
            n: i + 1,
            ...Object.fromEntries(
              [0, 1].map((j) => [
                "v" + (j + 1),
                (100 *
                  pairs.slice(0, i + 1).filter((x) => x.versions[j].check.pass)
                    .length) /
                  (i + 1),
              ]),
            ),
          },
        ]
      : [],
  );
  return (
    <div className="panel">
      <div className="row">
        <h2>Experiment trend</h2>
        <small>Cumulative pass rate · paired replay</small>
      </div>
      <p>
        <span style={{ color: "var(--accent)" }}>v1 · {a.rate}%</span> &nbsp; /
        &nbsp; <span style={{ color: "var(--mint)" }}>v2 · {b.rate}%</span>
      </p>
      <div className="chart">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={1}
          minHeight={1}
        >
          <AreaChart data={points} margin={{ left: -18, right: 16, top: 10 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="n" axisLine={false} tickLine={false} />
            <YAxis domain={[0, 100]} tickLine={false} axisLine={false} />
            <Tooltip
              contentStyle={{
                background: "var(--panel)",
                border: "1px solid var(--line)",
              }}
              formatter={(v) => Number(v).toFixed(2) + "%"}
              labelFormatter={(v) => v + " questions"}
            />
            {["v1", "v2"].map((k, i) => (
              <Area
                type="linear"
                dataKey={k}
                key={k}
                stroke={colors[i]}
                fill={colors[i]}
                fillOpacity={0.06}
                strokeWidth={2}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
