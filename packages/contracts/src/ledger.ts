/** GET /v1/runs/{run_id}/ledger. One row per attempted research job, including retries. */
export interface RunLedger {
  run_id: string;
  steps: LedgerStep[];
}

export interface LedgerCharge {
  kind: "model" | "search";
  label: string | null;
  model: string | null;
  attempt: number | null;
  state: "reserved" | "pending" | "settled" | "released";
  /** The amount originally reserved. Only reserved and pending entries are still outstanding. */
  reserved_micros: number;
  /** Estimated USD in millionths of a dollar. Released reservations cost zero. Outstanding amounts are null. */
  actual_micros: number | null;
  input_tokens: number;
  output_tokens: number;
}

export interface LedgerStep {
  key: string;
  kind: "plan" | "explore" | "synthesize" | "review" | "decide" | "adapt" | "assemble";
  cycle: number;
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  attempts: number;
  charges: LedgerCharge[];
  searches: { provider: string; query: string; ok: boolean; count: number }[];
  sources_added: string[];
  /** IDs recorded by the synthesis or review job. A search alone does not establish influence. */
  candidate_ids: string[];
  changes: {
    criteria_fixed?: number;
    review_status?: string;
    checks?: { criterion_id: string; result: string }[];
    strategy_version?: number;
    strategy_reason?: string;
    decision?: string;
    published_revision?: number;
    skipped?: string;
  };
}
