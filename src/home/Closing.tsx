// Placeholder for the closing section and the footer. Its engineer replaces this file.
import type { ReactNode } from "react";
import { Ask } from "./Ask";
import { COPY } from "./copy";
import { Head, Section } from "./primitives";

export function Closing({ labs, onStart, onDirect }: { labs: ReactNode; onStart: (topic: string) => void; onDirect: (question: string) => void }) {
  const C = COPY.closing;
  return (
    <Section id="labs" depth={8} label={C.label}>
      <Head title={C.h2} />
      <Ask typed={{ text: "", note: "" }} onStart={onStart} onDirect={onDirect} label={C.askLabel} />
      <div>{labs}</div>
    </Section>
  );
}

export function Footer() {
  return <footer className="sec soil"><div className="in"><p style={{ padding: "26px 0" }}>{COPY.footer.tagline}</p></div></footer>;
}
