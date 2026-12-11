import { useEffect, useState } from "react";
import type { LedgerStep, RunLedger } from "../packages/contracts/src/index.ts";
import { api } from "./api";
import "./step-ledger.css";

const stages: Record<LedgerStep["kind"], string> = {
  plan: "Plan the investigation", explore: "Search the literature", synthesize: "Propose ideas",
  review: "Review an idea", decide: "Choose the next step", adapt: "Revise the strategy", assemble: "Publish the report",
};
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 6 });
const usd = (micros: number) => dollars.format(micros / 1_000_000);

function Step({ step }: { step: LedgerStep }) {
  const cost = { settled: 0, reserved: 0, pending: 0, input: 0, output: 0 };
  for (const charge of step.charges) {
    if (charge.state === "settled") {
      cost.settled += charge.actual_micros ?? 0;
      cost.input += charge.input_tokens;
      cost.output += charge.output_tokens;
    } else if (charge.state === "reserved" || charge.state === "pending") {
      cost[charge.state] += charge.reserved_micros;
    }
  }
  const c = step.changes;
  return <li className="ledger-step">
    <div><strong>{stages[step.kind]}</strong> <span>{step.cycle > 0 && `Round ${step.cycle} · `}{step.status}{step.attempts > 1 && ` · ${step.attempts} attempts`}</span></div>
    <div className="ledger-cost">{usd(cost.settled)} settled
      {cost.reserved > 0 && ` · ${usd(cost.reserved)} reserved`}{cost.pending > 0 && ` · ${usd(cost.pending)} pending`}
      {` · ${cost.input.toLocaleString()} tokens in / ${cost.output.toLocaleString()} out`}
    </div>
    {c.criteria_fixed !== undefined && <div>{c.criteria_fixed} review checks fixed.</div>}
    {step.sources_added.length > 0 && <div>{step.sources_added.length} new source records.</div>}
    {step.candidate_ids.length > 0 && <div>{step.kind === "synthesize" ? "Proposed" : "Reviewed"} {step.candidate_ids.join(", ")}{c.review_status && ` · ${c.review_status.replaceAll("_", " ")}`}</div>}
    {c.checks?.length ? <div>{c.checks.map((v) => `${v.criterion_id} ${v.result}`).join(" · ")}</div> : null}
    {c.strategy_version !== undefined && <div>Strategy version {c.strategy_version}. {c.strategy_reason}</div>}
    {c.decision && <div>Decision · {c.decision.replaceAll("_", " ")}</div>}
    {c.published_revision !== undefined && <div>Report revision {c.published_revision} published.</div>}
    {c.skipped && <div>Skipped · {c.skipped.replaceAll("_", " ")}</div>}
    {step.searches.length > 0 && <details><summary>{step.searches.length} recorded {step.searches.length === 1 ? "search" : "searches"}</summary>
      <ul>{step.searches.map((s, i) => <li key={i}>{s.provider} · {s.query} · {s.ok ? `${s.count} results` : "search failed"}</li>)}</ul>
    </details>}
  </li>;
}

export function StepLedger({ runId }: { runId: string }) {
  const [open, setOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [ledger, setLedger] = useState<RunLedger | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLedger(null);
    setFailed(false);
    api.getRunLedger(runId, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setLedger(result); },
      () => { if (!controller.signal.aborted) setFailed(true); },
    );
    return () => controller.abort();
  }, [runId, open, revision]);
  return <details className="step-ledger" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Step costs and changes</summary>
    {open && <>
      {failed ? <p role="status">Step records couldn’t be loaded.</p> : !ledger ? <p role="status">Loading step records…</p> :
        ledger.steps.length ? <ol>{ledger.steps.map((step) => <Step key={step.key} step={step} />)}</ol> : <p>No research step has started yet.</p>}
      {(failed || ledger) && <button type="button" className="ledger-refresh" onClick={() => setRevision((n) => n + 1)}>{failed ? "Try again" : "Refresh step records"}</button>}
    </>}
  </details>;
}
