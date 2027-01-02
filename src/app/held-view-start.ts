// Imported before all that listens for the page's size (src/main.ts).
import { keepViewUnderBar } from "./held-view";
import { quietHidden, rememberSize } from "./quiet-page";

quietHidden();
rememberSize();
keepViewUnderBar();
// The test that measures what it saves.
if (new URLSearchParams(location.search).has("pausetest")) void import("./pause-test").then((test) => test.beginPauseTest());
