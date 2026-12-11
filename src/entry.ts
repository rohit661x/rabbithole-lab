import { exampleRoute } from "./example-route";

// The public report has no guest session, private run list or realtime subscriptions.
const example = exampleRoute(location.search, import.meta.env.DEV);
if (example) {
  void import("./PublicExample").then(({ renderExample }) => renderExample(example));
} else {
  void import("./main");
}
