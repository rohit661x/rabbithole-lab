export const EARWORM_EXAMPLE_URL = "/?example=earworms";
export type ExampleRoute = "earworms" | "unavailable";

/** A sample is a named document. No query value is used to select a fixture or private run. */
export function exampleRoute(search: string, development: boolean): ExampleRoute | null {
  const params = new URLSearchParams(search);
  if (params.has("example")) {
    const names = params.getAll("example");
    return names.length === 1 && names[0] === "earworms" && !params.has("run") && !params.has("dig")
      ? "earworms" : "unavailable";
  }
  if (!development && params.get("run")?.startsWith("fixture")) return "unavailable";
  return null;
}
