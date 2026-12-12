// For agents: start in one copy-paste, see what comes back, and see the scale. Then the working connect flow.
import { memo, useEffect, useRef, useState } from "react";
import { MCP_TOOLS, validateRequest } from "../../packages/contracts/src/index.ts";
import { DEFAULT_BASE_URL } from "../../packages/sdk-typescript/src/index.ts";
import { API_BASE } from "../api";
import { Icon, type IconName } from "../brand/icons";
import { Connect } from "../Connect";
import { Rabbit } from "../Rabbit";
import { COPY } from "./copy";
import { Cell, Cells, CodeTabs, CopyButton, Head, Section, useInView, usePrefersReducedMotion, Window } from "./primitives";
import "./agents.css";

const C = COPY.agents;
// Lines the copy file does not have yet. Listed in the engineer's report.
const LOCAL_COPY = {
  tabsLabel: "Ways to call Rabbithole",
  promptNote: "Paste this into your agent.",
  mcpNote: "For Claude Code. Set RABBITHOLE_API_KEY in your shell first.",
  sdkNote: "Build the SDK from the repository first. The preview is free; create starts a capped dig.",
  curlNote: "A free preview. It starts nothing and spends nothing.",
  resultTitle: "What comes back",
  resultState: "200 OK",
  illustration: "ILLUSTRATION",
  field: "An illustration of scale: a field of a hundred burrows being dug at once. Most digs end with the idea struck down. About one in six survives.",
  openapi: "OPENAPI 3.1",
  openapiCopy: "Copy the command that fetches the API description",
  connect: "Connect your agent",
  interfaces: "MCP · HTTP API · SDK",
};

/* ---------- The examples. One draft, sent four ways, and the preview the contract returns for it. ---------- */

const DRAFT = { question: "Why do some songs get stuck in your head?", budget: { max_cost_usd: "0.50" } };
const AUTH = `"Authorization: Bearer $RABBITHOLE_API_KEY"`;
const EXAMPLES = {
  mcp: [`claude mcp add --transport http rabbithole \\`, `  ${API_BASE}/mcp \\`, `  --header ${AUTH}`].join("\n"),
  sdk: [
    `import { Rabbithole } from "@rabbithole/sdk";`,
    ``,
    // The SDK already points at the live API. Any other deployment needs its address spelled out.
    ...(API_BASE === DEFAULT_BASE_URL
      ? [`const rh = new Rabbithole({ apiKey: process.env.RABBITHOLE_API_KEY });`]
      : [`const rh = new Rabbithole({`, `  apiKey: process.env.RABBITHOLE_API_KEY,`, `  baseUrl: "${API_BASE}",`, `});`]),
    `const draft = {`,
    `  question: "${DRAFT.question}",`,
    `  budget: { max_cost_usd: "${DRAFT.budget.max_cost_usd}" },`,
    `};`,
    ``,
    `const preview = await rh.runs.preview(draft); // free, starts nothing`,
    `const run = await rh.runs.create(draft); // starts the dig`,
    `const { report } = await rh.runs.waitForResult(run.run_id);`,
  ].join("\n"),
  curl: [
    `export RH=${API_BASE}`,
    ``,
    `curl --fail-with-body -sS "$RH/v1/runs/preview" \\`,
    `  -H ${AUTH} \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '{"question": "${DRAFT.question}",`,
    `       "budget": {"max_cost_usd": "${DRAFT.budget.max_cost_usd}"}}'`,
  ].join("\n"),
};

// The preview response for that draft, built by the same contract code the API runs, then trimmed to the lines that matter.
const checked = validateRequest(DRAFT), R = checked.ok ? checked.request : null;
const RESPONSE = R ? [
  `{`,
  `  "mode": "preview",`,
  `  "request": {`,
  `    "question": ${JSON.stringify(R.question)},`,
  `    "constraints": {`,
  `      "allowed_sources": [${R.constraints.allowed_sources.map((s) => JSON.stringify(s)).join(", ")}],`,
  `      "evidence_access": ${JSON.stringify(R.constraints.evidence_access)}`,
  `    },`,
  `    "budget": { "max_cost_usd": ${JSON.stringify(R.budget.max_cost_usd)}, "max_cycles": ${R.budget.max_cycles} }`,
  `  }`,
  `}`,
] : [];

// Values take the accent, keys stay ink.
const jsonLine = (line: string) => line.split(/("(?:[^"\\]|\\.)*")/).map((part, i, all) => i % 2 && !/^\s*:/.test(all[i + 1]) ? <span key={i} className="tok-str">{part}</span> : part);

function Examples() {
  return (
    <div className="ag-examples"><div className="ag-pair">
      <CodeTabs label={LOCAL_COPY.tabsLabel} tabs={[
        { id: "prompt", label: C.tabs.prompt, code: C.prompt, note: LOCAL_COPY.promptNote },
        { id: "mcp", label: C.tabs.mcp, code: EXAMPLES.mcp, note: LOCAL_COPY.mcpNote },
        { id: "sdk", label: C.tabs.sdk, code: EXAMPLES.sdk, note: LOCAL_COPY.sdkNote },
        { id: "curl", label: C.tabs.curl, code: EXAMPLES.curl, note: LOCAL_COPY.curlNote },
      ]} />
      <Window className="ag-result" title={LOCAL_COPY.resultTitle} state={LOCAL_COPY.resultState}>
        <pre tabIndex={0}><code>{RESPONSE.map((line, i) => <span key={i} className="ag-line">{jsonLine(line)}{"\n"}</span>)}</code></pre>
      </Window>
    </div></div>
  );
}

/* ---------- A hundred holes. Decorative: it shows scale, not data. ---------- */

const EMPTY = 0, DIGGING = 1, STRUCK = 2, SURVIVED = 3, HOLES = 100, TICK = 200, HOLD = 6500;
type Field = { epoch: number; t: number; cursor: number; due: number; rest: number; holes: number[]; ends: number[] };

// Each pass has its own fixed plan: the order holes are dug in, how long each takes, and which few survive.
const plans = new Map<number, { order: number[]; lasts: number[]; gaps: number[]; lucky: Set<number> }>();
function plan(epoch: number) {
  const made = plans.get(epoch);
  if (made) return made;
  let seed = (0x9e3779b9 ^ Math.imul(epoch + 1, 7919)) >>> 0;
  const rand = () => { seed = (seed + 0x6d2b79f5) >>> 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const shuffled = () => { const a = Array.from({ length: HOLES }, (_, i) => i); for (let i = HOLES - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const next = { order: shuffled(), lasts: Array.from({ length: HOLES }, () => 2600 + rand() * 3000), gaps: Array.from({ length: HOLES }, () => 300 + rand() * 320), lucky: new Set(shuffled().slice(0, 16 + (epoch % 2))) };
  plans.set(epoch, next);
  return next;
}
const fresh = (epoch: number): Field => ({ epoch, t: 0, cursor: 0, due: 500, rest: 0, holes: Array<number>(HOLES).fill(EMPTY), ends: Array<number>(HOLES).fill(0) });

function dig(f: Field, dt: number): Field {
  if (f.rest > 0) return f.rest > dt ? { ...f, rest: f.rest - dt } : fresh(f.epoch + 1); // hold the full field, then clear it and start over
  const p = plan(f.epoch), t = f.t + dt;
  let { cursor, due, holes, ends } = f;
  const set = (i: number, to: number) => { if (holes === f.holes) holes = [...holes]; holes[i] = to; };
  f.holes.forEach((h, i) => { if (h === DIGGING && ends[i] <= t) set(i, p.lucky.has(i) ? SURVIVED : STRUCK); });
  if (cursor < HOLES && t >= due) {
    const i = p.order[cursor];
    set(i, DIGGING); ends = [...ends]; ends[i] = t + p.lasts[cursor];
    due = t + p.gaps[cursor]; cursor++;
  }
  const rest = cursor === HOLES && !holes.includes(DIGGING) ? HOLD : 0;
  return { ...f, t, cursor, due, rest, holes, ends };
}
const until = (stop: (f: Field) => boolean) => { let f = fresh(0); while (!stop(f)) f = dig(f, TICK); return f; };
// The page opens on a field already under way. Under reduced motion it shows the settled field instead.
const UNDER_WAY = until((f) => f.holes.filter((h) => h > DIGGING).length >= 38), SETTLED = until((f) => f.rest > 0);

const Dots = memo(function Dots({ holes }: { holes: number[] }) {
  return <>{holes.map((h, i) => <i key={i} data-s={h}>{h === DIGGING ? <Rabbit /> : h === SURVIVED ? <Rabbit pose="leaping" /> : null}</i>)}</>;
});

function Holes() {
  const box = useRef<HTMLDivElement>(null), seen = useInView(box), reduced = usePrefersReducedMotion();
  const [field, setField] = useState(UNDER_WAY);
  useEffect(() => {
    if (!seen || reduced) return;
    const timer = setInterval(() => { if (!document.hidden) setField((f) => dig(f, TICK)); }, TICK);
    return () => clearInterval(timer);
  }, [seen, reduced]);
  const holes = reduced ? SETTLED.holes : field.holes, count = (kind: number) => holes.filter((h) => h === kind).length;
  return (
    <div className="ag-holes" ref={box} data-live={seen && !reduced}>
      <p className="mono-label ag-holes-tag">[ {LOCAL_COPY.illustration} ]</p>
      <div className="ag-field" role="img" aria-label={LOCAL_COPY.field}><Dots holes={holes} /></div>
      <dl className="ag-scale">
        {([[DIGGING, C.scale.running], [STRUCK, C.scale.struck], [SURVIVED, C.scale.survivors]] as const).map(([kind, label]) => (
          <div key={kind}><dt>{label}</dt><dd><i data-s={kind} aria-hidden="true" />{count(kind)}</dd></div>
        ))}
      </dl>
    </div>
  );
}

/* ---------- The section ---------- */

const CELL_ICONS: IconName[] = ["privacy", "coin", "repeat"];
const OPENAPI = `${API_BASE}/openapi.json`, FETCH_SPEC = `curl -sS ${OPENAPI}`;
const PREVIEW_TOOL = MCP_TOOLS[0].name;

export function Agents() {
  const panel = useRef<HTMLDivElement>(null);
  // CI needs the hero's "Connect your agent" link to point at #agents and to bring the connect heading into view.
  // So links to #agents outside a nav land on the panel at the end of this section. Nav links land at its top.
  useEffect(() => {
    const land = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest('a[href="#agents"]') : null;
      if (!link || link.closest("nav")) return;
      requestAnimationFrame(() => { panel.current?.scrollIntoView({ block: "start" }); panel.current?.focus({ preventScroll: true }); });
    };
    document.addEventListener("click", land);
    return () => document.removeEventListener("click", land);
  }, []);
  const [before, after] = C.agentBlock.body.split(PREVIEW_TOOL);

  return (
    <Section id="agents" depth={5} label={C.label}>
      <Head title={C.h2} lede={C.sub} align="left" />
      <div className="ag-split bleed">
        <Examples />
        <Holes />
      </div>
      <div className="ag-ask">
        <div className="ag-ask-say">
          <h3><Icon name="agent" />{C.agentBlock.title}</h3>
          <p>{after === undefined ? before : <>{before}<code>{PREVIEW_TOOL}</code>{after}</>}</p>
          <a className="more" href={OPENAPI} target="_blank" rel="noreferrer">{C.agentBlock.action}<i aria-hidden="true">›</i></a>
        </div>
        <div className="ag-ask-code">
          <p><span className="lights" aria-hidden="true"><i /><i /><i /></span><span className="mono-label">[ {LOCAL_COPY.openapi} ]</span><CopyButton text={FETCH_SPEC} label={LOCAL_COPY.openapiCopy} /></p>
          <pre tabIndex={0}><code>{FETCH_SPEC}</code></pre>
        </div>
      </div>
      <Cells className="ag-cells">
        {C.cells.map((c, i) => <Cell key={c.title}><Icon name={CELL_ICONS[i]} /><h3>{c.title}</h3><p>{c.body}</p></Cell>)}
      </Cells>
      <div id="connect" className="ag-connect" ref={panel} tabIndex={-1} role="region" aria-label={LOCAL_COPY.connect}>
        <Window className="ag-terminal" title={LOCAL_COPY.interfaces} state={COPY.nav.stage}><Connect /></Window>
      </div>
    </Section>
  );
}
