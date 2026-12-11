// Placeholder for the "notebook" section. Its engineer replaces this file.
import { COPY } from "./copy";
import { Head, Section } from "./primitives";

export function Notebook() {
  const C = COPY.notebook;
  return (
    <Section id="notebook" depth={3} label={C.label}>
      <Head title={C.h2} lede={C.sub} id="get-title" align="left" />
    </Section>
  );
}
