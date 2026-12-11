// Placeholder for the "specimens" section. Its engineer replaces this file.
import { COPY } from "./copy";
import { Head, Section } from "./primitives";

export function Specimens(_: { onDirect: (question: string) => void }) {
  const C = COPY.specimens;
  return (
    <Section id="specimens" depth={6} label={C.label}>
      <Head title={C.h2} lede={C.sub} />
    </Section>
  );
}
