import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Connect } from "./Connect";
import { checkName, countPapers, featured, type Node } from "./data";
import { Rabbit } from "./Hole";
import { learned } from "./learned";
import { REPLAY_SECONDS, useFeaturedReplay, type Playback } from "./replay";
import { ABILITIES, TOOLS } from "./tools";
import "./home.css";

const FIELDS = ["Biology", "Astronomy", "Number Theory", "Cryptography", "Neuroscience", "Computer Science"];
const EXAMPLES = ["Find a new planet", "Find the math behind encryption"];

// One true story, read straight from the saved run.
const { run, nodes } = featured;
const finding = run.finding!, lab = run.lab!;
const of = (role: Node["role"], round: number, from = nodes) => from.filter((n) => n.role === role && n.round === round);
const toolsOf = (id: string, from = nodes) => from.filter((n) => n.role === "tool" && n.parent_id === id);
const last = Math.max(...nodes.map((n) => n.round));
const losers = of("skeptic", 1);
const teacher = of("learner", 1)[0];
const lesson = learned(nodes);
// Editorial glosses belong to these exact recorded rules. Other rules keep their original wording.
const ruleSummaries = new Map([
  ["Use time-stamped start and stop logs, and validate how often they miss short episodes before estimating onset rates.",
    "Log when each tune starts and stops. Check how many short loops the log misses."],
  ["Set a gap rule for distinguishing restarts from continuous loops, and treat episodes still running at observation end as right-censored.",
    "Decide how long a pause counts as a restart. If a tune is still looping when tracking ends, its end time is unknown."],
]);
const before = of("explorer", 1).map((n) => n.title), after = of("explorer", last).map((n) => n.title);
const left = before.filter((t) => !after.includes(t)), joined = after.filter((t) => !before.includes(t));
const can = (id: string) => ABILITIES.find((a) => a.id === id);
const it = (id: string) => `It ${can(id)?.does.replace(/^./, (c) => c.toLowerCase())}`;
const failing = (n: Node) => n.output?.checks?.find((c) => !c.pass);
const sharedFail = new Set(losers.map((n) => failing(n)?.name)).size === 1 ? failing(losers[0])?.name : undefined;
const sentences = (s: string) => s.match(/[^.!?]+[.!?]+/g)?.map((x) => x.trim()) ?? [s];
const list = (xs: string[]) => xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
const words = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];
const count = (n: number) => words[n] ?? String(n);

// Each paper source is a different digging instrument.
const DRAWN: Record<string, ReactNode> = {
  openalex: <><path d="M24 7v5M17 12h14l3 6H14zM16 18v17h16V18M13 35h22v5H13z" /><path className="glow" d="M24 22c5 5 3 10 0 10s-5-5 0-10z" /></>,
  arxiv: <><path d="M24 14 24 42M8 19C15 8 33 8 40 19 32 14 16 14 8 19z" /><path className="glow" d="M21 11h6v7h-6z" /></>,
  crossref: <><circle cx="20" cy="19" r="12" /><path d="m29 28 12 13" /><path className="glow" d="M14 16h12M14 22h8" /></>,
  pubmed: <><path d="M18 8l8-3 6 16-8 3zM27 23l2 5M13 41h24M31 14c9 5 8 20-3 27" /><path className="glow" d="M16 31h15" /></>,
  datacite: <><path d="M7 16h34l-5 13H12zM16 16l3 13M24 16v13M32 16l-3 13" /><path className="glow" d="M17 35v1M24 37v1M31 35v1M21 42v1M28 42v1" /></>,
};
const Instrument = ({ id }: { id?: string }) => <svg viewBox="0 0 48 48" className="instrument" aria-hidden="true">{(id && DRAWN[id]) || <><path d="M24 5v22M18 5h12" /><path className="glow" d="M15 27h18v7c0 6-9 10-9 10s-9-4-9-10z" /></>}</svg>;
const toolId = (name?: string) => TOOLS.find((t) => t.name === name)?.id;

type Spot = { n: Node; x: number; y: number };
type Way = { id: string; d: string; kind: string };
const bend = (a: { x: number; y: number }, b: { x: number; y: number }) => { const m = (a.y + b.y) / 2; return `M${a.x},${a.y}C${a.x},${m} ${b.x},${m} ${b.x},${b.y}`; };
const across = (a: { x: number; y: number }, b: { x: number; y: number }) => { const m = (a.x + b.x) / 2; return `M${a.x},${a.y}C${m},${a.y + 34} ${m},${b.y + 34} ${b.x},${b.y}`; };

// The run as a U: down to failure, a lesson at the bottom, then back up and out of the ground.
function plan(w: number) {
  const at = (x: number, y: number) => ({ x: x * w, y });
  const rows = { e1: [.055, .36, 62], k1: at(.2075, 206), s1: [.085, .33, 320], l: at(.5, 320), e2: [.66, .93, 320], k2: at(.795, 206), s2: [.66, .93, 66] };
  const lay = (ns: Node[], [a, b, y]: number[]) => ns.map((n, i) => ({ n, x: (a + (b - a) * (ns.length > 1 ? i / (ns.length - 1) : .5)) * w, y }));
  const s = of("skeptic", last), win = s.find((n) => n.status === "done"), rest = s.filter((n) => n !== win);
  const spots: Spot[] = [...lay(of("explorer", 1), rows.e1), ...lay(losers, rows.s1), { n: teacher, ...rows.l }, ...lay(of("explorer", last), rows.e2), ...lay(win ? [...rest, win] : s, rows.s2)];
  const pick = (r: string, k: number) => spots.filter((p) => p.n.role === r && p.n.round === k);
  const ways: Way[] = [];
  const add = (id: string, d: string, kind = "") => ways.push({ id, d, kind });
  pick("explorer", 1).forEach((p) => { add(p.n.id, bend({ x: p.x, y: 8 }, p)); add(`${of("synthesizer", 1)[0].id}`, bend(p, rows.k1)); });
  pick("skeptic", 1).forEach((p) => { add(p.n.id, bend(rows.k1, p), "fail"); add(teacher.id, across(p, rows.l), "learn"); });
  pick("explorer", last).forEach((p) => { add(p.n.id, across(rows.l, p), "learn"); add(`${of("synthesizer", last)[0].id}`, bend(p, rows.k2)); });
  pick("skeptic", last).forEach((p) => add(p.n.id, bend(rows.k2, p), p.n === win ? "win" : "fail"));
  return { spots, ways, knots: [{ ...rows.k1, n: of("synthesizer", 1)[0] }, { ...rows.k2, n: of("synthesizer", last)[0] }], win: spots.find((p) => p.n === win) };
}

function Den({ tool }: { tool?: Node }) {
  return <span className="den"><Rabbit />{tool && <i className="held"><Instrument id={toolId(tool.title)} /></i>}</span>;
}

// On a narrow screen, keep the currently working team together in one view.
function CompactDig({ seen, status }: { seen: Node[]; status: Playback }) {
  const ready = status === "ready";
  const round = Math.max(1, ...seen.map((n) => n.round));
  const current = seen.filter((n) => n.round === round && n.role !== "tool");
  const role = current.at(-1)?.role ?? "director";
  const crew = ready ? losers : current.filter((n) => n.role === role);
  const titles = { director: "Designing the lab", explorer: "Searching for evidence", synthesizer: "Putting ideas together", skeptic: "Reviewing the ideas", learner: "Learning from the first round", tool: "Searching" };
  const title = ready ? "Meet the rival ideas" : status === "finished" ? "The final review" : titles[role];
  return (
    <div className="compact-stage">
      <div className="stage-title"><h3>{title}</h3><span>Round {round}</span></div>
      <div className={`compact-crew ${crew.length > 3 ? "many" : ""}`}>
        {crew.map((n) => {
          const used = !ready && n.role === "explorer" ? toolsOf(n.id, seen)[0] : undefined;
          const checks = !ready && n.output?.checks;
          const rule = !ready && n.output?.lessons?.[0];
          return <div key={n.id} className={`compact-agent ${n.role} ${ready ? "preview" : n.status}`}>
            <Den tool={used} />
            <div><b>{n.role === "learner" ? "The learner" : n.title}</b>
              {used && <small>{n.status === "done" ? `${countPapers(toolsOf(n.id, seen))} papers` : used.title}</small>}
              {checks && <small>{checks.filter((c) => c.pass).length}/{checks.length} checks passed</small>}
              {rule && <p className="compact-rule">{ruleSummaries.get(rule) ?? rule}</p>}
            </div>
          </div>;
        })}
      </div>
    </div>
  );
}

function Dig({ seen, status }: { seen: Node[]; status: Playback }) {
  const finished = status === "finished";
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(() => Math.min(innerWidth, 1400));
  useLayoutEffect(() => { const ro = new ResizeObserver(([entry]) => setW(entry.contentRect.width)); ro.observe(box.current!); return () => ro.disconnect(); }, []);
  const layout = useMemo(() => w >= 1100 ? plan(w) : null, [w]);
  if (!layout) return <div className="dig compact" ref={box}><CompactDig seen={seen} status={status} /></div>;
  const { spots, ways, knots, win } = layout;
  const live = new Map(seen.map((n) => [n.id, n]));
  return (
    <div className="dig" ref={box} role="img" aria-label={`Replay of a real lab run. ${losers.length} ideas failed review, the lab revised its research strategy, then one idea passed every check.`}>
      <svg className="ways" aria-hidden="true">
        {win && finished && <path className="way out" pathLength={1} d={`M${win.x},${win.y}V8`} />}
        {ways.filter((l) => live.has(l.id)).map((l, i) => <path key={l.id + i} className={`way ${l.kind} ${live.get(l.id)!.status}`} pathLength={1} d={l.d} />)}
      </svg>
      {[1, last].map((v) => seen.some((n) => n.round === v && n.role === "explorer") && <p key={v} className={`mark v${v === 1 ? 1 : 2}`}><b>Version {v}</b></p>)}
      {knots.filter((k) => live.get(k.n.id)).map((k) => { const n = live.get(k.n.id)!; return <span key={k.n.id} className={`knot ${n.status}`} style={{ left: k.x, top: k.y }}>{n.output?.candidates ? `${n.output.candidates.length} rival ideas` : "Connecting clues"}</span>; })}
      {spots.filter((p) => !live.has(p.n.id)).map((p) => <i key={p.n.id} className="undug" style={{ left: p.x, top: p.y }} />)}
      {spots.filter((p) => live.has(p.n.id)).map((p) => {
        const n = live.get(p.n.id)!, used = toolsOf(n.id, seen)[0], won = n.role === "skeptic" && n.status === "done", checks = n.output?.checks;
        return (
          <div key={n.id} className={`digger ${n.role} ${n.status} ${won ? "gone" : ""}`} style={{ left: p.x, top: p.y }}>
            <Den tool={n.role === "explorer" ? used : undefined} />
            <b>{n.role === "learner" ? "The learner" : n.title}</b>
            {n.role === "explorer" && used && <small>{n.status === "done" ? `${countPapers(toolsOf(n.id, seen))} papers, ${used.title}` : `Searching ${used.title}`}</small>}
            {n.role === "skeptic" && (checks ? <span className="ticks">{checks.map((c) => <i key={c.name} className={c.pass ? "yes" : "no"}>{c.pass ? "✓" : "✕"}</i>)}</span> : <small>Under review</small>)}
            {n.role === "learner" && n.output?.lessons && <span className="slip"><strong>New rule</strong>{ruleSummaries.get(n.output.lessons[0]) ?? n.output.lessons[0]}</span>}
          </div>
        );
      })}
      {win && finished && <span className="leaper" style={{ left: win.x }}><Rabbit /></span>}
    </div>
  );
}

function Caption({ seen, status, reduced, onToggle, onExplore }: {
  seen: Node[]; status: Playback; reduced: boolean; onToggle: () => void; onExplore: () => void;
}) {
  const round = Math.max(1, ...seen.map((n) => n.round));
  const adapting = of("learner", 1, seen)[0];
  const reviewers = of("skeptic", round, seen);
  const completed = status === "finished";
  const passed = of("skeptic", last).filter((n) => n.status === "done").length;
  const controls = { ready: `Watch the ${REPLAY_SECONDS}-second dig`, playing: "Pause", paused: "Resume", finished: "Watch again" };
  let line = "Specialists search paper abstracts for clues.";
  if (status === "ready") line = `${count(losers.length)} ideas failed the first review. See what the lab changed.`;
  else if (completed) line = finding.claim;
  else if (round === 1 && adapting) line = "The lab revises its rules and picks a new team.";
  else if (reviewers.length) line = `Reviewers are checking the ideas from round ${round}.`;
  else if (of("synthesizer", round, seen).length) line = "The team turns the evidence into rival ideas.";
  else if (!of("explorer", round, seen).length) line = "The lab is choosing its specialists.";
  return (
    <section className="caption" aria-labelledby="replay-question">
      <p className="real">Replay a public lab</p>
      <h2 className="asked" id="replay-question">{run.question}</h2>
      <p className="now">{completed && <strong>Hypothesis </strong>}{line}</p>
      <div className="replay-actions">
        {!reduced && <button className="replay-toggle" aria-controls="featured-dig" onClick={onToggle}>
          <span className={status === "playing" ? "pause-icon" : "play-icon"} aria-hidden="true" />{controls[status]}
        </button>}
        <button className="explore" onClick={onExplore}>Explore this lab</button>
        {completed && <a href="#lab-finding">See the evidence</a>}
      </div>
      <ol className="cycle" aria-label="Replay stages">
        <li className={round === 1 && !adapting ? "on" : "past"}><b>Round 1</b><span>{adapting || round > 1 ? `${losers.length} ideas failed` : "First ideas"}</span></li>
        <li className={`turn ${adapting && round === 1 ? "on" : round > 1 ? "past" : ""}`}><b>Revise</b><span>{round > 1 ? `${teacher.output!.lessons!.length} new rules` : "Rules and team"}</span></li>
        <li className={completed ? "on good" : round > 1 ? "on" : ""}><b>Round {last}</b><span>{completed ? `${passed} passed` : "Revised ideas"}</span></li>
      </ol>
    </section>
  );
}

function Ask({ typed, onStart, onDirect, big }: { typed: { text: string; note: string }; onStart: (topic: string) => void; onDirect: (question: string) => void; big?: boolean }) {
  const [text, setText] = useState(typed.text), [note, setNote] = useState(typed.note);
  const input = useRef<HTMLInputElement>(null);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (t.length < 3) { setNote("Enter at least three characters to start."); input.current?.focus(); return; }
    onStart(t);
  };
  return (
    <div className="asker">
      <form onSubmit={submit}><input ref={input} id={big ? "topic" : undefined} value={text} onChange={(e) => { setText(e.target.value); setNote(""); }} maxLength={120} aria-label="Research topic or goal" placeholder="Enter a topic or goal" /><button>Dig in</button></form>
      <p className="note" role="status">{note}</p>
      <div className="tries" role="group" aria-label="Editable example prompts"><span>Try</span>{EXAMPLES.map((x) => <button key={x} onClick={() => { setText(x); setNote(""); input.current?.focus(); }}>{x}</button>)}</div>
      {big && <div className="fields" role="group" aria-label="Pick a starting point"><span>Or pick a starting point</span>{FIELDS.map((f) => <button key={f} onClick={() => onStart(f)}>{f}</button>)}</div>}
      <p className="direct"><button onClick={() => onDirect(text.trim())}>I already have a precise question</button></p>
    </div>
  );
}

// A stretch of the one tunnel. Each layer picks it up where the last one left it.
const Tunnel = ({ from, to }: { from: number; to: number }) => <svg className="tunnel" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{["wall", "air"].map((c) => <path key={c} className={c} d={`M${from},-1C${from},${from === 50 ? 30 : 52} ${to},${from === 50 ? 22 : 48} ${to},101`} />)}</svg>;

export function Home({ here, typed, labs, onStart, onDirect, onExplore }: {
  here: number; typed: { text: string; note: string }; labs: ReactNode; onStart: (topic: string) => void; onDirect: (question: string) => void; onExplore: () => void;
}) {
  const replay = useFeaturedReplay(nodes);
  const searches = nodes.filter((n) => n.role === "tool");
  const test = sentences(finding.test);
  return (
    <main className="cross">
      <section className="sky">
        <header><span className="brand"><Rabbit />Rabbithole</span><nav>{here > 1 && <span className="here">{here} people here now</span>}<a href="#labs">Browse labs</a><a href="#agents">Connect your agent</a></nav></header>
        <div className="pitch">
          <div>
            <h1>What are you curious about?</h1>
            <p className="lead">Start with a topic. We’ll help you find a question worth digging into.</p>
            <Ask typed={typed} onStart={onStart} onDirect={onDirect} big />
          </div>
          <Caption seen={replay.seen} status={replay.status} reduced={replay.reduced} onToggle={replay.toggle} onExplore={onExplore} />
        </div>
      </section>
      <section className="turf" id="featured-dig" ref={replay.stage} aria-label="Replay of a real lab run">
        <svg className="grass" viewBox="0 0 1440 34" preserveAspectRatio="none" aria-hidden="true"><path d="M0 10C120 2 200 16 340 10S560 3 700 9S900 16 1040 10S1280 3 1440 9V34H0z" /></svg>
        <Dig seen={replay.seen} status={replay.status} />
      </section>

      <section className="layer l1">
        <Tunnel from={50} to={94} />
        <div className="in">
          <h2>First, it builds a lab around your question</h2>
          <blockquote>{run.question}</blockquote>
          <p className="say">{it("team")}. For this run it set {lab.checks.length} checks that every idea must pass. It can change its rules and its team, but never these.</p>
          <ol className="stakes">{lab.checks.map((c) => <li key={c.name}><b>{checkName(c.name)}</b>{c.question}</li>)}</ol>
        </div>
      </section>

      <section className="layer l2">
        <Tunnel from={94} to={94} />
        <div className="in">
          <h2>Version 1 runs on real papers</h2>
          <p className="say">It sent in {count(before.length).toLowerCase()} specialists: {list(before)}. Across both versions, the agents ran {searches.length} searches and found {countPapers(nodes)} papers.</p>
          <ul className="rack">{[...TOOLS].map((t) => ({ t, uses: searches.filter((s) => s.title === t.name) })).sort((a, b) => b.uses.length - a.uses.length).map(({ t, uses }, i) => (
            <li key={t.id} className={uses.length ? "used" : ""} style={{ ["--drop" as string]: `${[46, 22, 64, 30, 52][i % 5]}px` }}>
              <span className="hook"><Instrument id={t.id} /></span>
              <h3>{t.name}</h3><p>{t.does}.</p>
              {uses.length ? <p className="use"><b>Used {uses.length} {uses.length === 1 ? "time" : "times"} here</b>“{uses[0].brief}”</p> : <p className="use">Available, but not used in this run.</p>}
            </li>))}</ul>
        </div>
      </section>

      <div className="crossing c3"><Tunnel from={94} to={5} /></div>
      <section className="layer l3">
        <Tunnel from={5} to={5} />
        <div className="in">
          <h2>All {count(losers.length).toLowerCase()} of its ideas fail</h2>
          <p className="say">{it("review")}.{sharedFail && <> All of these fell at the same check, <b>{checkName(sharedFail)}</b>.</>}</p>
          <ul className="fallen">{losers.map((n) => <li key={n.id}><span className="grave"><Rabbit asleep /></span><div><h3>{n.title}</h3><p>{n.brief}</p></div><p className="why"><b>Why it failed</b>{failing(n)?.note}</p></li>)}</ul>
        </div>
      </section>

      <div className="crossing c4"><Tunnel from={5} to={94} /></div>
      <section className="layer l4">
        <Tunnel from={94} to={94} />
        <div className="in">
          <h2>What the lab changed</h2>
          <p className="say">{can("learn")?.does}.</p>
          <ol className="slab">{teacher.output!.lessons!.map((rule, i) => (
            <li key={rule}><span>New rule {i + 1}</span><div>{ruleSummaries.get(rule) ?? rule}
              {ruleSummaries.has(rule) && <details><summary>Original lab wording</summary><p>{rule}</p></details>}
            </div></li>
          ))}</ol>
          <div className="versions">
            <div><h3>Version 1</h3><ul>{before.map((t) => <li key={t} className={left.includes(t) ? "cut" : ""}>{t}{left.includes(t) && <em>removed</em>}</li>)}</ul><p>No rules of its own</p><p>{lab.checks.length} checks</p>{lesson && <p className="score"><b>{lesson.before.pass} of {lesson.before.of}</b>ideas passed {checkName(lesson.name)}</p>}</div>
            <div className="next"><h3>Version {last}</h3><ul>{after.map((t) => <li key={t} className={joined.includes(t) ? "new-one" : ""}>{t}{joined.includes(t) && <em>added</em>}</li>)}</ul><p>{count(teacher.output!.lessons!.length)} rules it wrote itself</p><p>The same {lab.checks.length} checks</p>{lesson && <p className="score"><b>{lesson.after.pass} of {lesson.after.of}</b>ideas passed {checkName(lesson.name)}</p>}</div>
          </div>
        </div>
      </section>

      <section className="layer l5">
        <Tunnel from={94} to={94} />
        <div className="in">
          <h2 className="lone">What came out of the lab?</h2>
          <article className="nugget" id="lab-finding">
            <p className="passed">Hypothesis passed all {finding.checks!.length} AI review checks</p>
            <h3 className="claim">{finding.claim}</h3>
            <p className="review-evidence">The reviewer compared this idea with {finding.checked} paper abstracts.
              {finding.closest && <> Closest paper: <a href={finding.closest.url} target="_blank" rel="noreferrer">{finding.closest.title}{finding.closest.year && ` (${finding.closest.year})`}</a>.</>}
            </p>
            <p>{finding.why}</p>
            <div className="wrong"><h3>How to prove it wrong</h3><p>{test.at(-1)}</p><details><summary>Read the full test</summary><p>{finding.test}</p></details></div>
            <div className="foot"><button className="dig-in" onClick={onExplore}>Explore this lab</button></div>
          </article>
        </div>
      </section>

      <section className="layer" id="agents">
        <Tunnel from={94} to={94} />
        <div className="in">
          <Connect />
        </div>
      </section>

      <div className="crossing c6"><Tunnel from={94} to={26} /></div>
      <section className="layer l6" id="labs">
        <Tunnel from={26} to={26} />
        <div className="in">
          <div className="again"><h2>Start your own lab</h2><p className="say">Review your question, sources and budget before launching a private run.</p><Ask typed={{ text: "", note: "" }} onStart={onStart} onDirect={onDirect} /></div>
          <div className="labs">{labs}</div>
        </div>
      </section>
    </main>
  );
}
