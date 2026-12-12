// The question box. The same component opens and closes the page.
import { useEffect, useRef, useState } from "react";
import { Rabbit } from "../Rabbit";
import { COPY } from "./copy";

const C = COPY.hero.ask;
export type Typed = { text: string; note: string };

// The placeholder types an example, holds, deletes and moves to the next. It stops for good once the visitor
// focuses the field, and never starts under reduced motion.
function useTypedPlaceholder(examples: readonly string[], rest: string, on: boolean) {
  const [shown, setShown] = useState(rest);
  useEffect(() => {
    if (!on || matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(rest); return; }
    let i = 0, n = 0, deleting = false, timer = 0;
    const step = () => {
      const word = examples[i % examples.length];
      if (!deleting && n < word.length) { n++; timer = window.setTimeout(step, 57); }
      else if (!deleting) { deleting = true; timer = window.setTimeout(step, 1400); }
      else if (n > 0) { n--; timer = window.setTimeout(step, 30); }
      else { deleting = false; i++; timer = window.setTimeout(step, 240); }
      setShown(word.slice(0, n) || "\u200b");
    };
    timer = window.setTimeout(step, 1600);
    return () => clearTimeout(timer);
  }, [examples, rest, on]);
  return shown;
}

export function Ask({ typed, onStart, onDirect, big, label }: { typed: Typed; onStart: (topic: string) => void; onDirect: (question: string) => void; big?: boolean; label?: string }) {
  const [text, setText] = useState(typed.text), [note, setNote] = useState(typed.note);
  const input = useRef<HTMLInputElement>(null);
  const [touched, setTouched] = useState(false);
  const placeholder = useTypedPlaceholder(C.examples, C.placeholder, Boolean(big) && !touched && !text);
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
            aria-label={big ? undefined : label} placeholder={touched ? C.placeholder : placeholder} onFocus={() => setTouched(true)}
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
