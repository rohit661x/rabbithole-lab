// Launch: after an idea survives, Rabbithole runs its test on its own compute. The console is a time-lapse
// illustration: the ideas, fields, tests and stop rules are real survivors, the queue and the days are simulated.
import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "../brand/icons";
import { Rabbit } from "../Rabbit";
import { COPY } from "./copy";
import { Cell, Cells, Chip, Head, Section, Strata, useInView, usePrefersReducedMotion, Window } from "./primitives";
import { SPECIMENS } from "./specimens";
import "./launch.css";

const C = COPY.launch;
// Lines the copy file does not have yet. Listed in the engineer's report.
const LOCAL_COPY = {
  windowTitle: "Launch console",
  compute: "Compute",
  nodesBusy: "{n} of {m} nodes busy",
  stopRuleMet: "Stop rule met",
  reportReady: "Report ready",
  rows: "Experiments. Pick one to read its stop rule.",
  about: "Launch console: tests for surviving ideas, queued and running on Rabbithole's compute, shown as a time-lapse.",
};

const DAY_MS = 4700, TICK = .1, LINGER = 1.6, WAIT = .5, NODES = 8;
const SCATTER = [0, 3, 5, 1, 6, 2, 7, 4]; // the order nodes are handed out in, so busy ones do not sit in one block
const CELL_ICONS: IconName[] = ["compute", "clock", "shield"];

const sentences = (s: string) => s.split(/(?<=[.!?])\s+/);
// A test often opens by noting that no paper reports it. The row has one line, so it starts at the first step.
const firstStep = (test: string) => { const [head, ...rest] = sentences(test); return rest.length && /supplied|no match/i.test(head) ? rest.join(" ") : test; };

type Exp = { name: string; field: string; test: string; rule: string; days: number; nodes: number };
const EXPS: Exp[] = SPECIMENS.filter((s) => s.survivor.test && s.survivor.proveWrong).map((s, i) => ({
  name: s.survivor.name, field: s.field, test: firstStep(s.survivor.test!), rule: sentences(s.survivor.proveWrong!)[0],
  days: [5, 4, 6, 3, 4, 5][i % 6], nodes: [2, 3, 3, 2, 2, 3][i % 6],
}));

type Slot = { exp: number; phase: "queued" | "running" | "done"; at: number; nodes: number[] };
type Board = { t: number; next: number; hours: number; slots: Slot[] };

// The still the console opens on, and stays on under reduced motion: one of each state, mid-run.
const OPENING: Omit<Slot, "exp">[] = [
  { phase: "running", at: -1.35, nodes: [0, 3] },
  { phase: "done", at: -.5, nodes: [] },
  { phase: "running", at: .7, nodes: [5, 1, 6] }, // counted back from its last day below
  { phase: "queued", at: -.15, nodes: [] },
];
const START: Board = (() => {
  const slots = EXPS.slice(0, OPENING.length).map((e, i): Slot => ({ exp: i, ...OPENING[i], at: i === 2 ? OPENING[i].at - e.days : OPENING[i].at }));
  const hours = slots.reduce((sum, s) => sum + (s.phase === "running" ? -s.at : s.phase === "done" ? EXPS[s.exp].days : 0) * 24 * EXPS[s.exp].nodes, 0);
  return { t: 0, next: slots.length % Math.max(1, EXPS.length), hours, slots };
})();

// One step of simulated time. A finished test frees its nodes, lingers, then gives its slot to the next survivor,
// which waits for free nodes. The slot the visitor picked is never swapped out from under them.
function step(b: Board, dt: number, pinned: number | null): Board {
  const t = b.t + dt;
  let { next } = b;
  const busy = b.slots.reduce((n, s) => n + s.nodes.length, 0);
  const slots = b.slots.map((s, i): Slot => {
    if (s.phase === "running" && t - s.at >= EXPS[s.exp].days) return { ...s, phase: "done", at: t, nodes: [] };
    if (s.phase === "done" && t - s.at >= LINGER && i !== pinned) {
      const onBoard = new Set(b.slots.map((x) => x.exp));
      for (let k = 0; k < EXPS.length && onBoard.has(next); k++) next = (next + 1) % EXPS.length;
      if (onBoard.has(next)) return s;
      const exp = next;
      next = (next + 1) % EXPS.length;
      return { exp, phase: "queued", at: t, nodes: [] };
    }
    return s;
  });
  const taken = new Set(slots.flatMap((s) => s.nodes));
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i], free = SCATTER.filter((n) => !taken.has(n));
    if (s.phase !== "queued" || t - s.at < WAIT || free.length < EXPS[s.exp].nodes) continue;
    const nodes = free.slice(0, EXPS[s.exp].nodes);
    nodes.forEach((n) => taken.add(n));
    slots[i] = { ...s, phase: "running", at: t, nodes };
  }
  return { t, next, hours: b.hours + busy * 24 * dt, slots };
}

function Console() {
  const box = useRef<HTMLDivElement>(null), seen = useInView(box), reduced = usePrefersReducedMotion();
  const [board, setBoard] = useState(START);
  const [sel, setSel] = useState(0), [touched, setTouched] = useState(false);
  const pinned = useRef<number | null>(null);
  useEffect(() => {
    if (!seen || reduced) return;
    const timer = setInterval(() => { if (!document.hidden) setBoard((b) => step(b, TICK, pinned.current)); }, TICK * DAY_MS);
    return () => clearInterval(timer);
  }, [seen, reduced]);

  const owner = Array.from({ length: NODES }, (_, n) => board.slots.findIndex((s) => s.nodes.includes(n)));
  const busy = owner.filter((o) => o >= 0).length, running = board.slots.filter((s) => s.phase === "running").length;
  const shown = EXPS[board.slots[sel].exp];
  const pick = (i: number) => { setSel(i); setTouched(true); pinned.current = i; };

  return (
    <Window className="launch-console" title={LOCAL_COPY.windowTitle} state={`${running} ${C.console.running}`}>
      <div ref={box} className="launch-body" data-live={seen && !reduced} role="group" aria-label={LOCAL_COPY.about}>
        <Strata rows={36} from={.3} to={.75} />
        <div className="launch-strip">
          <span className="launch-compute">
            <span>{LOCAL_COPY.compute}</span>
            <span className="launch-nodes" aria-hidden="true">{owner.map((o, n) => <i key={n} data-busy={o >= 0} data-own={o === sel} />)}</span>
            <span className="launch-busy">{LOCAL_COPY.nodesBusy.replace("{n}", String(busy)).replace("{m}", String(NODES))}</span>
          </span>
          <span className="launch-hours"><span>{C.console.computeHours}</span><b>{Math.round(board.hours).toLocaleString("en-US")}</b></span>
        </div>
        <ul className="launch-rows" aria-label={LOCAL_COPY.rows} style={{ ["--sel" as string]: sel }}>
          {board.slots.map((s, i) => {
            const e = EXPS[s.exp], gone = board.t - s.at;
            const day = Math.min(e.days, Math.floor(gone) + 1), done = s.phase === "done";
            return (
              <li key={i}>
                <button type="button" className="launch-row" data-phase={s.phase} aria-pressed={sel === i} onClick={() => pick(i)}>
                  <span className="launch-burrow" aria-hidden="true">{s.phase === "running" ? <Rabbit pose="digging" /> : done ? <Icon name="check" /> : null}</span>
                  <span key={s.exp} className="launch-what"><b>{e.name}</b><span>{e.field}</span></span>
                  <span key={`t${s.exp}`} className="launch-test">{e.test}</span>
                  <span className="launch-state">
                    <span className="launch-phase">{C.console[s.phase === "done" ? "result" : s.phase]}</span>
                    {done
                      ? <span className="launch-result"><Chip kind="plain">{LOCAL_COPY.stopRuleMet}</Chip><span>{LOCAL_COPY.reportReady}</span></span>
                      : <><span className="launch-bar"><i style={{ width: s.phase === "running" ? `${Math.min(100, (gone / e.days) * 100).toFixed(1)}%` : 0 }} /></span>
                        <span className="launch-day">{s.phase === "running" ? C.console.day.replace("{n}", String(day)).replace("{m}", String(e.days)) : ""}</span></>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="launch-rule" aria-live={touched ? "polite" : "off"}>
          <span className="launch-rule-label">{C.console.stopRule}<b>{shown.name}</b></span>
          <span key={shown.name} className="launch-rule-text">{shown.rule}</span>
        </p>
      </div>
    </Window>
  );
}

export function Launch() {
  return (
    <Section id="launch" depth={4} label={C.label} tag={C.tag}>
      <Head title={C.h2} lede={C.sub} align="left" />
      {EXPS.length > 0 && <Console />}
      <Cells className="launch-cells">
        {C.cells.map((c, i) => <Cell key={c.title}><Icon name={CELL_ICONS[i]} /><h3>{c.title}</h3><p>{c.body}</p></Cell>)}
      </Cells>
      <p className="launch-closing">{C.closing}</p>
    </Section>
  );
}
