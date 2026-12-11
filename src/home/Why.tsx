// Placeholder for the "why" section. Its engineer replaces this file.
import { COPY } from "./copy";
import { Head, Section } from "./primitives";

export function Why(_: { onDirect: (question: string) => void }) {
  const C = COPY.why;
  return (
    <Section id="why" depth={1} label={C.label}>
      <Head title={C.h2} lede={C.sub} align="left" />
    </Section>
  );
}
