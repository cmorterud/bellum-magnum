// Entry point. Checks for a keyboard-and-mouse device before loading the game:
// phones get the briefing with a notice, and no battle is built behind it.
import "./style.css";
// The landing hero's look, so the first screen is drawn before the game's code loads.
import "./briefing.css";
import "@fontsource/cinzel/latin-400.css";
import "@fontsource/cinzel/latin-700.css";
import { heroPictureLoaded, paintLandingShell } from "./landing-shell";
import { countVisit } from "./analytics";
import { showBuildVersion } from "./build-version";
import { needsDesktopNotice, readInputSupport, touchVisit } from "./device-gate";
import { watchMapBuilds } from "./lazy-map";
import { migrateSave } from "./save-store";

// Before anything reads the browser's storage: bring older entries up to date.
migrateSave();
showBuildVersion();
countVisit();

const params = new URLSearchParams(location.search);
touchVisit.notice = needsDesktopNotice(readInputSupport(), params);
// ?loadTrace names each battlefield as it is laid out, and who asked for it.
if (params.has("loadTrace")) watchMapBuilds((id, ms) => console.info(`Battlefield built: ${id} ${ms.toFixed(0)} ms`, new Error().stack));
// The game's code is large and takes a moment to download and start. A visit
// that opens on the landing page sees the landing hero at once
// (src/landing-shell.ts), and main swaps the live briefing in over it. Other
// visits (co-op lobbies, scripted runs) keep index.html's loading card, which
// only shows if the wait passes half a second. The hero's picture is fetched
// before the game's code, so it is never stuck behind it on a slow connection.
const shellMap = paintLandingShell(document.querySelector<HTMLElement>("#ui")!, params);
void (shellMap ? heroPictureLoaded(shellMap) : Promise.resolve()).then(() => import("./main"));
