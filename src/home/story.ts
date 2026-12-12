// The featured run, read straight from the saved data, and the pieces the homepage tells its story with.
import { countPapers, featured, type Node } from "../data";
import { learned } from "../learned";
import { ABILITIES } from "../tools";

// One true story, read straight from the saved run.
export const { run, nodes } = featured;
export const finding = run.finding!, lab = run.lab!;
export const of = (role: Node["role"], round: number, from = nodes) => from.filter((n) => n.role === role && n.round === round);
export const toolsOf = (id: string, from = nodes) => from.filter((n) => n.role === "tool" && n.parent_id === id);
export const last = Math.max(...nodes.map((n) => n.round));
export const losers = of("skeptic", 1);
export const teacher = of("learner", 1)[0];
export const lesson = learned(nodes);
export const before = of("explorer", 1).map((n) => n.title), after = of("explorer", last).map((n) => n.title);
export const left = before.filter((t) => !after.includes(t)), joined = after.filter((t) => !before.includes(t));
export const can = (id: string) => ABILITIES.find((a) => a.id === id);
export const it = (id: string) => `It ${can(id)?.does.replace(/^./, (c) => c.toLowerCase())}`;
export const failing = (n: Node) => n.output?.checks?.find((c) => !c.pass);
export const sharedFail = new Set(losers.map((n) => failing(n)?.name)).size === 1 ? failing(losers[0])?.name : undefined;
export const sentences = (s: string) => s.match(/[^.!?]+[.!?]+/g)?.map((x) => x.trim()) ?? [s];
export const list = (xs: string[]) => xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
export const words = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];
export const count = (n: number) => words[n] ?? String(n);
export const searches = nodes.filter((n) => n.role === "tool");
export const papers = countPapers(nodes);
