// Placeholder for the "launch" section. Its engineer replaces this file.
import { COPY } from "./copy";
import { Head, Section } from "./primitives";

export function Launch() {
  const C = COPY.launch;
  return (
    <Section id="launch" depth={4} label={C.label} tag={C.tag}>
      <Head title={C.h2} lede={C.sub} align="left" />
    </Section>
  );
}
