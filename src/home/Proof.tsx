// The proof strip under the replay. We have no customer logos and invent none: it shows what the lab digs through
// and the apps it works in. Two hairline rows that share one set of columns.
import claudeIcon from "../assets/clients/claude-color.svg";
import cursorIcon from "../assets/clients/cursor.svg";
import mcpIcon from "../assets/clients/mcp.svg";
import chatgptIcon from "../assets/clients/openai.svg";
import { TOOLS } from "../tools";
import { COPY } from "./copy";
import { Instrument } from "./Instrument";
import "./proof.css";

// Lines the shared copy file does not have yet.
const LOCAL_COPY = {
  indexesLabel: "Paper indexes the lab searches",
  appsLabel: "Apps Rabbithole works in",
  appLink: "Use Rabbithole in {app}", // never "Connect your agent": the page allows one link with that name
  go: "Set up",
};

const APPS = [
  { name: "Claude", inLabel: "Claude", icon: claudeIcon },
  { name: "Cursor", inLabel: "Cursor", icon: cursorIcon },
  { name: "ChatGPT", inLabel: "ChatGPT", icon: chatgptIcon },
  { name: "Any MCP client", inLabel: "any MCP client", icon: mcpIcon },
];

// The first figure in a lead sentence ("250M+") is set in the accent ink. With no figure the sentence is left alone.
function Lead({ text }: { text: string }) {
  const m = /\d[\d.,]*[A-Za-z]?\+?/.exec(text);
  return <p className="proof-lead"><span>{m ? <>{text.slice(0, m.index)}<b>{m[0]}</b>{text.slice(m.index + m[0].length)}</> : text}</span></p>;
}

export function Proof() {
  const C = COPY.proof;
  return (
    <div className="in proof">
      <div className="proof-row">
        <Lead text={C.indexes} />
        <ul className="proof-tiles" aria-label={LOCAL_COPY.indexesLabel}>
          {TOOLS.map((t) => (
            // Focusable so the line that appears on hover can also be reached from the keyboard.
            <li key={t.id} className="proof-tile" tabIndex={0}>
              <span className="proof-name"><Instrument id={t.id} /><b>{t.name}</b></span>
              <small className="proof-does">{t.does}</small>
            </li>
          ))}
        </ul>
      </div>
      <div className="proof-row apps">
        <Lead text={C.apps} />
        <ul className="proof-tiles" aria-label={LOCAL_COPY.appsLabel}>
          {APPS.map((a) => (
            <li key={a.name}>
              <a className="proof-tile proof-app" href="#agents" aria-label={LOCAL_COPY.appLink.replace("{app}", a.inLabel)}>
                <span className="proof-name"><img src={a.icon} alt="" width="22" height="22" /><b>{a.name}</b></span>
                <span className="proof-go" aria-hidden="true">{LOCAL_COPY.go}<svg viewBox="0 0 10 10"><path d="M2 2l6 6M8 3v5H3" /></svg></span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
