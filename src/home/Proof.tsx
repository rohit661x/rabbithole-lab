// Placeholder for the proof strip under the replay. Its engineer replaces this file.
import { TOOLS } from "../tools";
import { COPY } from "./copy";

export function Proof() {
  return <div className="in"><p className="mono-label" style={{ padding: "26px 0" }}>{COPY.proof.indexes} {TOOLS.map((t) => t.name).join(" · ")}</p></div>;
}
