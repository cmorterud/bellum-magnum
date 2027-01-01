// Imported before all that listens for the page's size (src/main.ts).
import { keepViewUnderBar } from "./held-view";

keepViewUnderBar();
// The test that measures what it saves.
if (new URLSearchParams(location.search).has("pausetest")) void import("./pause-test").then((test) => test.beginPauseTest());
