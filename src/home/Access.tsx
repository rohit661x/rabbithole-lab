// Placeholder for the "access" section. Its engineer replaces this file.
import { COPY } from "./copy";
import { Head, Section } from "./primitives";

export function Access() {
  const C = COPY.access;
  return (
    <Section id="access" depth={7} label={C.label}>
      <Head title={C.h2} lede={C.sub} />
    </Section>
  );
}
