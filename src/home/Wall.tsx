// The specimen wall: six real surviving ideas, each with the rivals that fell, its closest earlier work and a way to prove it wrong.
import { useEffect, useRef, useState } from "react";
import { Icon } from "../brand/icons";
import { Rabbit } from "../Rabbit";
import { COPY } from "./copy";
import { Head, More, Section, useInView, usePrefersReducedMotion } from "./primitives";
import { SPECIMENS, type Specimen } from "./specimens";
import "./wall.css";

const C = COPY.specimens;
// Lines this section needs that copy.ts does not hold yet.
const LOCAL_COPY = { dig: "Dig this question yourself", showAll: "Show all six" };
const FIRST = 3; // cards a phone shows before "Show all six"

function Card({ s, hop, landing, onDirect }: { s: Specimen; hop: boolean; landing: boolean; onDirect: (question: string) => void }) {
  const v = s.survivor, struck = s.ideas.filter((i) => i.status === "struck").length;
  const cut = v.closest ? v.closest.title.lastIndexOf(" ") + 1 : 0;
  return (
    <li className="wall-card" data-hop={hop || undefined} tabIndex={landing ? -1 : undefined}>
      <Icon name="arrow" flat className="wall-arrow" />
      <p className="wall-top">
        <span className="mono-label">{s.field}</span>
        <span className="wall-cost"><span className="sr">{C.card.cost} </span>${s.costUsd}<i aria-hidden="true"> · </i><span className="sr">, {C.card.time} </span>{s.seconds} s</span>
      </p>
      <h3 className="wall-claim">{v.claim}</h3>
      <p className="wall-fate">
        <span className="wall-rabbits" aria-hidden="true">{Array.from({ length: struck }, (_, i) => <Rabbit key={i} pose="asleep" />)}<Rabbit pose="leaping" /></span>
        <span>{struck ? C.died.replace("{n}", String(struck)) : C.diedNone}</span>
      </p>
      {v.closest && (
        <div className="wall-prior">
          <h4 className="mono-label">{C.card.closest}</h4>
          <p title={v.closest.title}>
            {v.closest.url
              ? <a href={v.closest.url} target="_blank" rel="noreferrer">{v.closest.title.slice(0, cut)}<span className="wall-tail">{v.closest.title.slice(cut)}<Icon name="external" /></span></a>
              : v.closest.title}
            {v.closest.year && <>{"⁠"}<span className="wall-year">{v.closest.year}</span></>}
          </p>
        </div>
      )}
      {v.proveWrong && (
        <details className="wall-wrong">
          <summary><Icon name="plus" />{C.card.falsify}</summary>
          <p>{v.proveWrong}</p>
        </details>
      )}
      <More onClick={() => onDirect(s.question)}>{LOCAL_COPY.dig}</More>
    </li>
  );
}

export function Specimens({ onDirect }: { onDirect: (question: string) => void }) {
  const grid = useRef<HTMLUListElement>(null), live = useInView(grid), reduced = usePrefersReducedMotion();
  const [all, setAll] = useState(false), [hop, setHop] = useState(-1), [met, setMet] = useState(false);

  // Now and then one survivor leaps, a card at a time. It stops for good once the visitor reaches for the wall.
  useEffect(() => {
    if (!live || reduced || met) return;
    const cards = grid.current?.children;
    const t = setInterval(() => {
      if (document.hidden || !cards) return;
      setHop((i) => { for (let k = 1; k <= cards.length; k++) { const n = (i + k) % cards.length; if ((cards[n] as HTMLElement).offsetParent) return n; } return i; });
    }, 4800);
    return () => clearInterval(t);
  }, [live, reduced, met]);

  // On a phone the rest arrive in place, and the keyboard lands on the first new card.
  const showAll = () => { setAll(true); requestAnimationFrame(() => (grid.current?.children[FIRST] as HTMLElement | undefined)?.focus()); };

  return (
    <Section id="specimens" depth={6} label={C.label}>
      <Head title={C.h2} lede={C.sub} />
      <ul ref={grid} className="wall-grid" data-all={all} onPointerEnter={() => setMet(true)} onFocus={() => setMet(true)}>
        {SPECIMENS.map((s, i) => <Card key={s.slug} s={s} hop={i === hop && !met} landing={i === FIRST} onDirect={onDirect} />)}
      </ul>
      {!all && SPECIMENS.length > FIRST && <p className="wall-more"><button type="button" className="btn quiet" onClick={showAll}>{LOCAL_COPY.showAll}<Icon name="plus" flat /></button></p>}
    </Section>
  );
}
