// The question box. The same component opens and closes the page.
import { useRef, useState } from "react";
import { Rabbit } from "../Rabbit";
import { COPY } from "./copy";

const C = COPY.hero.ask;
export type Typed = { text: string; note: string };

export function Ask({ typed, onStart, onDirect, big, label }: { typed: Typed; onStart: (topic: string) => void; onDirect: (question: string) => void; big?: boolean; label?: string }) {
  const [text, setText] = useState(typed.text), [note, setNote] = useState(typed.note);
  const input = useRef<HTMLInputElement>(null);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (t.length < 3) { setNote(C.tooShort); input.current?.focus(); return; }
    onStart(t);
  };
  return (
    <div className={big ? "asker big" : "asker"}>
      {big && <label className="topic-label" htmlFor="topic">{C.label}</label>}
      <form className="ask-card" onSubmit={submit}>
        <div className="ask-in">
          <Rabbit />
          <input
            ref={input} id={big ? "topic" : undefined} name="topic" autoComplete="off" maxLength={120}
            aria-label={big ? undefined : label} placeholder={C.placeholder}
            value={text} onChange={(e) => { setText(e.target.value); setNote(""); }}
          />
        </div>
        <div className="ask-row">
          <div className="modes" role="group" aria-label="How to start">
            <span aria-current="true">{C.modes.guided}</span>
            <button type="button" onClick={() => onDirect(text.trim())}>{C.modes.direct}</button>
          </div>
          <button type="submit" className="go-dig">{C.submit}<i aria-hidden="true">→</i></button>
        </div>
      </form>
      <p className="note" role="status">{note}</p>
      <div className="tries" role="group" aria-label="Editable example prompts"><span>{C.tryLabel}</span>{C.examples.map((x) => <button key={x} type="button" onClick={() => { setText(x); setNote(""); input.current?.focus(); }}>{x}</button>)}</div>
      {big && <div className="fields" role="group" aria-label="Pick a starting point"><span>{C.fieldsLabel}</span>{C.fields.map((f) => <button key={f} type="button" onClick={() => onStart(f)}>{f}</button>)}</div>}
    </div>
  );
}

/** Scrolls to the first question box and puts the cursor in it. */
export function focusAsk() {
  const el = document.getElementById("topic");
  el?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  el?.focus({ preventScroll: true });
}
