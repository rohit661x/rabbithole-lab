// The faint backdrop behind a section heading: soil specks in loose clusters, falling a row at a time like dust settling.
// Also home to the small tools every ambient layer shares: when to run, how often, noise, and a sheet of characters.
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import "./motion.css";

/** The soil ramp, light to heavy. The same characters as `Strata` in primitives. */
export const SPECKS = " .·.:·°:;o+*x%#";
/** One character cell in CSS pixels: Geist Mono 11px on a 13px line. */
export const CW = 9, CH = 13;

export type Box = { x: number; y: number; w: number; h: number };

/** True while the element is on screen, the tab is visible and the visitor has not asked for less motion. */
export function useLive<T extends Element>(ref: RefObject<T | null>, margin = "0px") {
  const [seen, setSeen] = useState(false);
  const [awake, setAwake] = useState(() => typeof document === "undefined" || !document.hidden);
  const [reduced, setReduced] = useState(() => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const el = ref.current, calm = matchMedia("(prefers-reduced-motion: reduce)");
    const onWake = () => setAwake(!document.hidden), onCalm = () => setReduced(calm.matches);
    document.addEventListener("visibilitychange", onWake);
    calm.addEventListener("change", onCalm);
    const io = el && typeof IntersectionObserver === "function" ? new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { rootMargin: margin }) : null;
    if (io && el) io.observe(el); else setSeen(true);
    return () => { document.removeEventListener("visibilitychange", onWake); calm.removeEventListener("change", onCalm); io?.disconnect(); };
  }, [ref, margin]);
  return { live: seen && awake && !reduced, reduced };
}

/** Calls `frame(ms since the last call)` at most `fps` times a second. Returns the function that stops it. */
export function every(fps: number, frame: (dt: number) => void) {
  const gap = 1000 / fps - 3; // a little slack, so a 60 Hz screen lands on a steady every-nth frame
  let id = 0, last = 0;
  const tick = (now: number) => {
    id = requestAnimationFrame(tick);
    if (now - last < gap) return;
    const dt = last ? Math.min(now - last, 250) : 1000 / fps;
    last = now;
    frame(dt);
  };
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}

/** Repeatable noise in 0..1: `hash` is white, `noise` is smooth. */
export function hash(x: number, y: number) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
/** 0 below `a`, 1 above `b`, a soft step between. */
export const ease = (a: number, b: number, n: number) => { const t = clamp01((n - a) / (b - a)); return t * t * (3 - 2 * t); };

/** A colour token as "r,g,b", ready for rgba(). */
export function rgb(el: Element, token: string) {
  const n = parseInt(getComputedStyle(el).getPropertyValue(token).trim().slice(1, 7), 16) || 0;
  return `${n >> 16},${(n >> 8) & 255},${n & 255}`;
}
export const monoFont = (el: Element) => `400 11px ${getComputedStyle(el).getPropertyValue("--mono") || "monospace"}`;

/** Where the words and controls inside `host` sit, relative to `self`: one box per line of text, link, button and field. */
export function wordBoxes(host: Element, self: Element): Box[] {
  const o = self.getBoundingClientRect(), out: Box[] = [], range = document.createRange();
  const add = (r: DOMRect) => { if (r.width > 2 && r.height > 2) out.push({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }); };
  const walk = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.nodeValue?.trim() || self.contains(n)) continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) add(r);
  }
  for (const el of host.querySelectorAll("a,button,input,textarea,form,img")) if (!self.contains(el)) add(el.getBoundingClientRect());
  return out;
}
/** Distance from a point to a box, 0 inside it. */
export const gapTo = (b: Box, x: number, y: number) => Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h));
export const nearest = (boxes: Box[], x: number, y: number) => { let d = Infinity; for (const b of boxes) d = Math.min(d, gapTo(b, x, y)); return d; };

/** A sheet of monospace characters that repaints only the cells that change. */
export class Sheet {
  cols = 0; rows = 0;
  private cells = new Uint16Array(0); // level and alpha packed, so one compare catches either change
  private ctx: CanvasRenderingContext2D;
  constructor(readonly canvas: HTMLCanvasElement, private ink: string, private font: string) { this.ctx = canvas.getContext("2d")!; }
  fit(w: number, h: number, dpr: number) {
    this.cols = Math.ceil(w / CW); this.rows = Math.ceil(h / CH);
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr); // also clears it
    this.cells = new Uint16Array(this.cols * this.rows);
    const c = this.ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.font = this.font; c.textAlign = "center"; c.fillStyle = `rgb(${this.ink})`;
  }
  /** Sets one cell to a character of the ramp (0 is empty) at an alpha of 0..1. */
  put(col: number, row: number, level: number, alpha: number) {
    const i = row * this.cols + col, a = level ? Math.max(1, Math.round(alpha * 63)) : 0, next = level * 64 + a;
    if (this.cells[i] === next) return;
    this.cells[i] = next;
    const c = this.ctx, x = col * CW, y = row * CH;
    c.clearRect(x, y, CW, CH);
    if (level) { c.globalAlpha = a / 63; c.fillText(SPECKS[level], x + CW / 2, y + 10); }
  }
}

export const pixelRatio = () => Math.min(typeof devicePixelRatio === "number" ? devicePixelRatio : 1, 2);

/** Sparse soil specks drifting behind a heading. Fills its parent, which must be positioned and must isolate
 *  (`.head` gets both from motion.css). Words in the parent are kept clear. Leave `tone` out and it reads the ground
 *  from the nearest `.soil` section. */
export function Drift({ tone }: { tone?: "paper" | "soil" }) {
  const ref = useRef<HTMLCanvasElement>(null), step = useRef<() => void>(() => {});
  const { live } = useLive(ref, "40px");
  useLayoutEffect(() => {
    const canvas = ref.current!, host = canvas.parentElement!;
    const soil = tone ? tone === "soil" : Boolean(canvas.closest(".soil"));
    const sheet = new Sheet(canvas, rgb(canvas, soil ? "--cream" : "--ink"), monoFont(canvas));
    const seed = Math.round(hash(host.textContent?.length ?? 0, 3) * 900); // each heading gets its own sky, the same on every visit
    let veil = new Float32Array(0), t = 0, lean = 0; // lean: with little open room, the clusters spread to fill what there is
    const paint = () => {
      const { cols, rows } = sheet;
      for (let c = 0; c < cols; c++) {
        // Each column falls a whole row at a time, at its own pace, so a speck can be followed down.
        const fallen = Math.floor(t * (.4 + .5 * hash(c, seed)) + hash(c, seed + 1) * 64);
        for (let r = 0; r < rows; r++) {
          const v = veil[r * cols + c];
          if (v < .04) continue;
          const cloud = ease(.4 - lean, .8 - lean, noise(c * CW / 170 + seed, (r * CH - t * 5) / 140)); // loose clusters, sinking slowly
          const grain = hash(c + seed, r - fallen), kind = hash(c - seed, r - fallen);
          sheet.put(c, r, grain < cloud * .62 ? 1 + Math.floor(kind * (2.5 + cloud * 8.5)) : 0, (.1 + .06 * kind) * v);
        }
      }
    };
    const fit = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      sheet.fit(w, h, ratio = pixelRatio());
      const words = wordBoxes(host, canvas);
      veil = new Float32Array(sheet.cols * sheet.rows);
      for (let r = 0; r < sheet.rows; r++) for (let c = 0; c < sheet.cols; c++) {
        const x = c * CW + CW / 2, y = r * CH + CH / 2;
        // Clear around the words (or the centre, when there are none) and fade out at the edges.
        // Words want more air above and below than beside them, so a pixel of height counts for less than half.
        const open = words.length ? ease(20, 130, Math.min(...words.map((b) => Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), .45 * Math.max(b.y - y, 0, y - b.y - b.h))))) : ease(.45, 1, Math.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2)));
        veil[r * sheet.cols + c] = open * ease(0, 30, Math.min(x, w - x)) * ease(0, 40, Math.min(y, h - y));
      }
      lean = Math.max(0, Math.min(.3, (.3 - veil.reduce((sum, v) => sum + v, 0) / veil.length) * 1.4));
      paint();
    };
    let ratio = 0;
    step.current = () => { t += 1 / 12; if (pixelRatio() !== ratio) fit(); else paint(); }; // a zoom changes the pixel ratio without resizing the box
    const sizes = new ResizeObserver(fit); // also runs once now, before the first paint
    sizes.observe(canvas);
    document.fonts?.addEventListener?.("loadingdone", fit); // the words move when the fonts arrive
    return () => { sizes.disconnect(); document.fonts?.removeEventListener?.("loadingdone", fit); };
  }, [tone]);
  useEffect(() => (live ? every(12, () => step.current()) : undefined), [live]);
  return <canvas ref={ref} className="mo-drift" aria-hidden="true" />;
}
