// Placeholder for the "agents" section. Its engineer replaces this file. The working connect flow stays inside it.
import { Connect } from "../Connect";
import { COPY } from "./copy";
import { Head, Section } from "./primitives";
import "./agents.css";

export function Agents() {
  const C = COPY.agents;
  return (
    <Section id="agents" depth={5} label={C.label}>
      <Head title={C.h2} lede={C.sub} align="left" />
      <Connect />
    </Section>
  );
}
