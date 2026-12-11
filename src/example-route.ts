export const EARWORM_EXAMPLE_URL = "/?example=earworms";
// Private QA builds can explicitly enable the development fixtures.
export const fixturesEnabled = Boolean(import.meta.env?.DEV || import.meta.env?.VITE_RH_FIXTURES === "1");
export type ExampleRoute = "earworms" | "unavailable";

/** A sample is a named document. No query value is used to select a fixture or private run. */
export function exampleRoute(search: string, allowFixtures: boolean): ExampleRoute | null {
  const params = new URLSearchParams(search);
  if (params.has("example")) {
    const names = params.getAll("example");
    return names.length === 1 && names[0] === "earworms" && !params.has("run") && !params.has("dig")
      ? "earworms" : "unavailable";
  }
  if (!allowFixtures && params.get("run")?.startsWith("fixture")) return "unavailable";
  return null;
}
