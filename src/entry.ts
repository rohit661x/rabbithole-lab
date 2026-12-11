import { exampleRoute, fixturesEnabled } from "./example-route";

// The public report has no guest session, private run list or realtime subscriptions.
const example = exampleRoute(location.search, fixturesEnabled);
if (example) {
  void import("./PublicExample").then(({ renderExample }) => renderExample(example));
} else {
  void import("./main");
}
