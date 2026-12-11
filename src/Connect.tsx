import { useEffect, useRef, useState } from "react";
import { MCP_TOOLS } from "../packages/contracts/src/index.ts";
import { AGENT_ACCESS, api, API_BASE, type ApiKey, ApiFailure, type NewApiKey } from "./api";
import { supabase } from "./data";
import { ALPHA_LIMITS, snippets } from "./runlogic";
import { checkAgentConnection, type ConnectionResult } from "./agentConnection";

const TOOL_SAYS: Record<string, string> = {
  rabbithole_start_research: "Start a bounded investigation",
  rabbithole_get_run: "Check progress, limits and spend",
  rabbithole_get_result: "Get the report and its sources",
  rabbithole_cancel_run: "Stop a run",
};

function Copy({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); } catch { setDone(false); } };
  return <button type="button" className="copy" onClick={copy} aria-label={label}>{done ? "Copied" : "Copy"}</button>;
}

const TABS = [["claude", "Claude Code"], ["json", "MCP config"], ["curl", "HTTP API"], ["sdk", "TypeScript SDK"]] as const;
const TAB_NOTE: Record<(typeof TABS)[number][0], string> = {
  claude: "Set RABBITHOLE_API_KEY in your shell, then run this command. In Claude Code, open /mcp to check the connection.",
  json: "For remote HTTP MCP clients. Replace YOUR_API_KEY in your private client configuration.",
  curl: "Set RABBITHOLE_API_KEY in your shell. This read-only request lists one run from your workspace. An empty list is a successful response.",
  sdk: "Build the SDK from the repository and set RABBITHOLE_API_KEY. This example previews your question and spending cap for free.",
};

const RESULT_MESSAGE: Record<Exclude<ConnectionResult, "denied">, string> = {
  verified: `Key accepted. The hosted MCP server returned all ${MCP_TOOLS.length} research tools. Finish setup in your client below.`,
  unreachable: "Could not reach the hosted MCP server. Check your connection and try again.",
  unexpected: "The server returned an unexpected tool list. Try again before configuring your client.",
};

function ConnectionCheck({ apiKey, onDenied }: { apiKey: string; onDenied: () => void }) {
  const [message, setMessage] = useState("List the hosted MCP tools with this key. Checking is free.");
  const [checking, setChecking] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => { pending.current?.abort(); pending.current = null; }, []);
  async function check() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setChecking(true);
    setMessage("Checking the hosted MCP server…");
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    try {
      const result = await checkAgentConnection(API_BASE, apiKey, controller.signal);
      if (pending.current !== controller) return;
      if (result === "denied") onDenied();
      else setMessage(RESULT_MESSAGE[result]);
    } finally {
      window.clearTimeout(timeout);
      if (pending.current === controller) { pending.current = null; setChecking(false); }
    }
  }
  return <div className="connection-check">
    <button type="button" className="copy" onClick={check} disabled={checking}>Test connection</button>
    <p className="fine" role="status">{message}</p>
  </div>;
}

type KeySetup = { fresh: NewApiKey | null; recovery: string };

function Keys() {
  const [{ fresh, recovery }, setSetup] = useState<KeySetup>({ fresh: null, recovery: "" });
  const nameInput = useRef<HTMLInputElement>(null);
  const replacementButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Removing the tested or revoked key can leave keyboard focus on the document.
    if (recovery && document.activeElement === document.body) replacementButton.current?.focus();
  }, [recovery]);
  const retireDisplayedKey = (id: string, reason: string) => {
    setSetup((shown) => shown.fresh?.id === id ? { fresh: null, recovery: reason } : shown);
  };
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [name, setName] = useState("My agent");
  const [busy, setBusy] = useState(false), [note, setNote] = useState("");
  const [revoking, setRevoking] = useState<string | null>(null);
  const revoked = useRef(new Set<string>());
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data } = await supabase.auth.getSession();
        if (!data.session || !active) return;
        const rows = await api.listKeys();
        if (active) setKeys((current) => [...current, ...rows.filter((row) => !revoked.current.has(row.id) && !current.some((key) => key.id === row.id))]);
      } catch { /* The key form can still be used when the list is unavailable. */ }
    }
    void load();
    return () => { active = false; };
  }, []);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setNote("");
    try {
      const k = await api.createKey(name.trim() || "My agent");
      setSetup({ fresh: k, recovery: "" });
      setKeys((ks) => [{ id: k.id, prefix: k.prefix, name: k.name, created_at: k.created_at, last_used_at: null, revoked_at: null }, ...ks.filter((x) => x.id !== k.id)]);
    }
    catch (err) { setNote(err instanceof ApiFailure ? err.message : "Could not create a key. Try again."); }
    finally { setBusy(false); }
  };
  const revoke = async (id: string) => {
    setNote("");
    try {
      await api.revokeKey(id);
      revoked.current.add(id);
      retireDisplayedKey(id, "This key was revoked.");
      setKeys((ks) => ks.filter((k) => k.id !== id));
      setRevoking(null);
      setNote("Key revoked. Agents using it lose access now.");
    }
    catch (err) { setNote(err instanceof ApiFailure ? err.message : "Could not revoke the key. Try again."); }
  };
  return (
    <div className="keys">
      <h3>1. Create an API key</h3>
      <form className="key-form" onSubmit={create}>
        <label htmlFor="key-name">Key name</label>
        <input ref={nameInput} id="key-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <button disabled={busy}>{busy ? "Creating" : "Create key"}</button>
      </form>
      {recovery && <div className="connection-check">
        <p className="fine" role="status">{recovery} Create a key and update the credential in your agent.</p>
        <button type="button" ref={replacementButton} className="copy" onClick={() => { nameInput.current?.focus(); nameInput.current?.select(); }}>Set up a replacement</button>
      </div>}
      {fresh && (
        <div className="fresh" key={fresh.id}>
          <p className="warn"><b>Copy this key now.</b> It is shown once. After you leave this page only its prefix is visible, and nobody can recover it.</p>
          <div className="secret"><code>{fresh.key}</code><Copy text={fresh.key} label="Copy the API key" /></div>
          <ConnectionCheck apiKey={fresh.key} onDenied={() => retireDisplayedKey(fresh.id, "The server rejected this key.")} />
        </div>
      )}
      {keys.length > 0 && (
        <ul className="key-list" aria-label="Your API keys">
          {keys.map((k) => (
            <li key={k.id}>
              <div><b>{k.name}</b><code>{k.prefix}…</code><span>Created {new Date(k.created_at).toLocaleDateString()}{k.last_used_at ? `, last used ${new Date(k.last_used_at).toLocaleDateString()}` : ""}</span></div>
              {revoking === k.id
                ? <span className="confirm-inline"><span>Revoke it? Agents using it stop working.</span><button type="button" className="danger-solid" onClick={() => revoke(k.id)}>Revoke</button><button type="button" className="ghost" onClick={() => setRevoking(null)}>Keep</button></span>
                : <button type="button" className="ghost" onClick={() => setRevoking(k.id)}>Revoke</button>}
            </li>
          ))}
        </ul>
      )}
      <p className="note" role="status">{note}</p>
      <p className="fine">Keys belong to this browser's guest account. If you clear this site's data you lose the account, so revoke keys you no longer use.</p>
    </div>
  );
}

export function Connect() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("claude");
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const s = snippets(API_BASE);
  const tools = <ul className="tools-planned" aria-label={AGENT_ACCESS === "alpha" ? "MCP tools" : "Planned MCP tools"}>{MCP_TOOLS.map((t) => <li key={t.name}><code>{t.name}</code><span>{TOOL_SAYS[t.name] ?? t.title}</span></li>)}</ul>;

  if (AGENT_ACCESS !== "alpha") return (
    <div className="agents">
      <div>
        <p className="soon">Coming soon</p>
        <h2>Connect your agent</h2>
        <p>Your agent sends a question, its scope and a budget. Rabbithole runs the whole investigation and returns one structured report: the competing hypotheses, what passed review and what failed, the papers behind each judgement, what is still uncertain, and what to test next.</p>
        <p className="fine">An HTTP API, a TypeScript SDK and an MCP server are in development. Every run will be private to your account, capped by your budget and cancellable. Today you can try the same research process on this page.</p>
      </div>
      {tools}
    </div>
  );

  const keyNav = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    const j = (i + d + TABS.length) % TABS.length;
    setTab(TABS[j][0]); tabs.current[j]?.focus();
  };
  return (
    <div className="agents live">
      <div className="agents-intro">
        <p className="soon alpha">Alpha</p>
        <h2>Connect your agent</h2>
        <p>Give your agent research tools over MCP, or call the same lab over HTTP. Both return a private report with the ideas, papers and proposed test.</p>
        <a className="connector-reference" href={`${API_BASE}/openapi.json`} target="_blank" rel="noreferrer">OpenAPI reference</a>
        {tools}
        <ul className="alpha-limits" aria-label="Alpha limits">{ALPHA_LIMITS.map((l) => <li key={l}>{l}</li>)}</ul>
      </div>
      <div className="agents-setup">
        <Keys />
        <div className="snips">
          <h3>2. Add Rabbithole to your agent</h3>
          <div className="snip-tabs" role="tablist" aria-label="Setup instructions">
            {TABS.map(([k, label], i) => <button key={k} ref={(el) => { tabs.current[i] = el; }} role="tab" id={`tab-${k}`} aria-controls="snip-panel" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} onClick={() => setTab(k)} onKeyDown={(e) => keyNav(e, i)}>{label}</button>)}
          </div>
          <div className="snip" role="tabpanel" id="snip-panel" aria-labelledby={`tab-${tab}`}>
            <p className="fine">{TAB_NOTE[tab]}</p>
            <div className="code"><pre tabIndex={0}><code>{s[tab]}</code></pre><Copy text={s[tab]} label={`Copy the ${TABS.find((t) => t[0] === tab)![1]} snippet`} /></div>
            {(tab === "claude" || tab === "json") && <p className="fine">Once connected, try asking your agent: “Use Rabbithole to preview a question about finding new planets. Show me the scope and spending cap. Stop before launch.”</p>}
            {tab === "curl" && <details className="api-start">
              <summary>Start a research run</summary>
              <p className="fine">This request starts a run with a spending cap. Keep the same idempotency key if you retry.</p>
              <div className="code"><pre tabIndex={0}><code>{s.startRun}</code></pre><Copy text={s.startRun} label="Copy the start request" /></div>
            </details>}
          </div>
        </div>
      </div>
    </div>
  );
}
