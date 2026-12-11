import { useEffect, useMemo, useRef, useState } from "react";
import type { Node } from "./data";

export const REPLAY_SECONDS = 9;
const duration = REPLAY_SECONDS * 1000;
export type Playback = "ready" | "playing" | "paused" | "finished";

// Reveal a recorded result only when its timestamp has been reached.
export function replayFrame(nodes: Node[], timestamp: number): Node[] {
  const visible = nodes.filter((node) => Date.parse(node.created_at) <= timestamp);
  const parents = new Set(visible.filter((node) => node.role !== "tool").map((node) => node.parent_id));
  return visible.map((node) => {
    if (node.finished_at && Date.parse(node.finished_at) <= timestamp) return node;
    return { ...node, output: null, finished_at: null, status: parents.has(node.id) ? "waiting" : "running" };
  });
}

export function useFeaturedReplay(nodes: Node[]) {
  const stage = useRef<HTMLElement>(null);
  const [elapsed, setElapsed] = useState(0);
  const [intent, setIntent] = useState<"auto" | "play" | "pause">("auto");
  const [inView, setInView] = useState(false);
  const [desktop, setDesktop] = useState(false);
  const [reduced, setReduced] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const wide = matchMedia("(min-width: 1100px)");
    let onScreen = false;
    const sync = () => {
      setInView(onScreen && !document.hidden);
      setDesktop(wide.matches);
      setReduced(motion.matches);
      if (motion.matches) setElapsed(duration);
    };
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting && entry.intersectionRatio >= 0.25;
      sync();
    }, { threshold: [0, 0.25] });
    observer.observe(stage.current!);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    wide.addEventListener("change", sync);
    sync();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
      wide.removeEventListener("change", sync);
    };
  }, []);

  const finished = reduced || elapsed >= duration;
  const playing = !finished && inView && (intent === "play" || (intent === "auto" && desktop));
  const status: Playback = finished ? "finished" : playing ? "playing"
    : intent === "auto" && elapsed === 0 ? "ready" : "paused";

  useEffect(() => {
    if (!playing) return;
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const delta = now - previous;
      previous = now;
      setElapsed((value) => Math.min(duration, value + delta));
    }, 100);
    return () => window.clearInterval(timer);
  }, [playing]);

  const timestamps = useMemo(() => {
    const times = nodes.flatMap((node) => node.finished_at
      ? [Date.parse(node.created_at), Date.parse(node.finished_at)] : [Date.parse(node.created_at)]);
    return [...new Set(times)].sort((a, b) => a - b);
  }, [nodes]);
  const index = Math.min(timestamps.length - 1, Math.floor(elapsed / duration * timestamps.length));
  const timestamp = timestamps[index] ?? 0;
  const seen = useMemo(() => finished ? nodes : replayFrame(nodes, timestamp), [nodes, timestamp, finished]);

  function toggle() {
    if (playing) { setIntent("pause"); return; }
    if (finished) setElapsed(0);
    setIntent("play");
    stage.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
  return { stage, seen, status, reduced, toggle };
}
