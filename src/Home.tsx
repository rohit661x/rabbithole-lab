// The homepage: one descent from a question at the surface to an entry in the record.
// Each section lives in src/home/ and owns its own styles. Words are in src/home/copy.ts.
import type { ReactNode } from "react";
import type { Node } from "./data";
import { Access } from "./home/Access";
import { Agents } from "./home/Agents";
import type { Typed } from "./home/Ask";
import { Closing, Footer } from "./home/Closing";
import { COPY } from "./home/copy";
import { Descent } from "./home/Descent";
import { Bar, Hero } from "./home/Hero";
import { Launch } from "./home/Launch";
import { DepthGauge } from "./home/motion/DepthGauge";
import { Notebook } from "./home/Notebook";
import { Proof } from "./home/Proof";
import { Replay } from "./home/Replay";
import { Specimens } from "./home/Wall";
import { Why } from "./home/Why";

export function Home({ seen, finished, here, typed, labs, onStart, onDirect, onExplore }: { seen: Node[]; finished: boolean; here: number; typed: Typed; labs: ReactNode; onStart: (topic: string) => void; onDirect: (question: string) => void; onExplore: () => void }) {
  return (
    <div className="cross">
      <main>
      <Bar here={here} />
      <DepthGauge />
      <Hero typed={typed} onStart={onStart} onDirect={onDirect} />
      <section className="stage" aria-label="Replay of a real lab run">
        <div className="in">
          <Replay seen={seen} finished={finished} title={COPY.replay.titlePrefix} states={COPY.replay.states} />
          <p className="stage-caption">{COPY.replay.caption} <button type="button" className="more" onClick={onExplore}>Open this lab<i aria-hidden="true">›</i></button></p>
        </div>
        <Proof />
      </section>
      <Why onDirect={onDirect} />
      <Descent />
      <Notebook />
      <Launch />
      <Agents />
      <Specimens onDirect={onDirect} />
      <Access />
      <Closing labs={labs} onStart={onStart} onDirect={onDirect} />
      </main>
      <Footer />
    </div>
  );
}
