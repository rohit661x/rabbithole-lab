// Placeholder for the "how" section. Its engineer replaces this file.
import { COPY } from "./copy";
import { Head, Section } from "./primitives";

export function Descent() {
  const C = COPY.how;
  return (
    <Section id="how" depth={2} label={C.label} soil>
      <Head title={C.h2} align="left" />
    </Section>
  );
}
