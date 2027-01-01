// What a page sends home: play counts, the War Office tally and field reports.
import { ahead } from "../ahead";
import { TallyClient, reportingAllowed, boardAllowed, type TallyReporter, type TallyCounts } from "../war-tally";
import { OpenPages } from "../open-pages";
import { FieldReporter, fieldReportsAllowed, beaconSender, platformOf } from "../field-reports";
import { buildVersionLabel } from "../build-version";
import { isTestBuild } from "../test-run";
import { countEvent, eventName } from "../analytics";
import { pads } from "../pads";
import { saveKeys, saveStore } from "../save-store";
import { PlayingBeacon, playingPath } from "../playing-now";
import { PageTasks } from "../page-tasks";
import { freezeText, VisitMinutes } from "../visit-minutes";
import { BattleNotebook } from "../battle-notes";
import { thisVisit } from "../this-visit";
import { battleMode, coopEndpoint, coopMode } from "./params";
import { drill, training, editorPatches, map, gameMode, teamSize } from "./page-map";
import { activeQuality } from "./graphics-choice";
import { game, paused, renderer, simWorker, started } from "./battle-state";
import { coopState } from "./coop-state";
import { frameCost } from "../engine/render/frame-cost";
import { machineSays, machineText } from "../visit-machine";

// The War Office tally of the whole war (src/war-tally.ts) lives on the co-op Worker.
export const warOffice = new TallyClient(coopEndpoint);
// Battles that add to the War Office tally; co-op rooms report from the Worker.
export const tallyReports =
  !training &&
  !coopMode &&
  !editorPatches &&
  !isTestBuild(buildVersionLabel()) &&
  reportingAllowed({
    endpoint: coopEndpoint,
    hostname: location.hostname,
    pathname: location.pathname,
    search: location.search,
    webdriver: navigator.webdriver === true,
  });
// The briefing's War Office board; never in automated or review browsers.
export const warOfficeBoard = boardAllowed({ endpoint: coopEndpoint, search: location.search, webdriver: navigator.webdriver === true });
export let tallyReporter: TallyReporter | undefined;
export const setTallyReporter = (value: typeof tallyReporter) => (tallyReporter = value);
export let tallyAdded: TallyCounts | undefined;
export const setTallyAdded = (value: typeof tallyAdded) => (tallyAdded = value);
if (tallyReports)
  addEventListener("pagehide", () => {
    try {
      tallyReporter?.flush(performance.now());
    } catch {
      /* best effort */
    }
  });
// Field reports (src/field-reports.ts): real players' script errors and how
// smoothly each battle ran, so hitches on machines we never see still reach us.
let gpuName: string | undefined;
function deviceGpu(): string {
  if (gpuName !== undefined || !renderer) return gpuName ?? "";
  try {
    const gl = (renderer.app.graphicsDevice as unknown as { gl?: WebGL2RenderingContext }).gl;
    const debug = gl?.getExtension("WEBGL_debug_renderer_info");
    gpuName = String((debug ? gl!.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER)) ?? "").slice(0, 160);
  } catch {
    gpuName = "";
  }
  return gpuName;
}
const reporting = fieldReportsAllowed({
  endpoint: coopEndpoint,
  hostname: location.hostname,
  pathname: location.pathname,
  search: location.search,
  webdriver: navigator.webdriver === true,
  build: buildVersionLabel(),
});
export const fieldReports = new FieldReporter(reporting ? beaconSender(coopEndpoint!) : undefined, () => ({
  build: (buildVersionLabel() || "dev").slice(0, 64),
  platform: platformOf(location.hostname, document.referrer),
  map: map.id.slice(0, 64),
  mode: (drill ? "training-squad" : training ? `training-${training.id}` : gameMode).slice(0, 64),
  quality: String(activeQuality()).slice(0, 64),
  gpu: deviceGpu(),
  coop: coopMode,
  teamSize,
  dpr: Math.min(16, window.devicePixelRatio || 1),
  cores: Math.min(1024, navigator.hardwareConcurrency || 0),
  memory: Math.min(1024, (navigator as { deviceMemory?: number }).deviceMemory || 0),
}));
fieldReports.install(window);
/** Where the question after a battle (src/survey.ts) is answered; nowhere in reviews and previews. */
export const surveyEndpoint = reporting && !editorPatches ? coopEndpoint : undefined;
addEventListener("pagehide", () => fieldReports.endBattle());
if (reporting) {
  const pages = new OpenPages(
    (lost) => fieldReports.lost(lost),
    () => fieldReports.doing(),
    saveStore,
  );
  // Behind the website, a battle nobody has opened yet is no page on screen.
  if (ahead.waiting) void ahead.played.then(() => pages.install());
  else pages.install();
}
// Who is playing now (src/playing-now.ts), for the owner's private page.
export const playingBeacon = new PlayingBeacon(
  reporting && !editorPatches && !saveStore.flag(saveKeys.uncounted, false) ? beaconSender(coopEndpoint!, playingPath) : undefined,
  () => ({
    kind: battleMode ? "public" : coopMode ? "coop" : training ? "practice" : "alone",
    map: map.id,
    mode: gameMode,
  }),
);
addEventListener("pagehide", () => playingBeacon.leave());
// The visit's events (src/visits.ts), which the page began before the game's code was here.
thisVisit.place = () => ({
  kind: battleMode ? "public" : coopMode ? "coop" : training ? "practice" : "alone",
  map: map.id,
  mode: drill ? "training-squad" : training ? `training-${training.id}` : gameMode,
  gpu: deviceGpu(),
  quality: String(activeQuality()).slice(0, 32),
  server: coopState.client?.server,
});
thisVisit.clicks.place = () => (started && !paused && game.phase !== "ended" ? "battle" : "menu");
thisVisit.gameReports = fieldReports.enabled;
fieldReports.heard = (message) => thisVisit.step("error", message);
/** What he does in each battle; training's exercises are not one. */
export const battleNotes = thisVisit.enabled && !training ? new BattleNotebook((text, n) => thisVisit.step("notes", text, n)) : undefined;
let battleSpent = { by: simWorker, ms: 0, at: 0 };
/** What the last minute asked of this machine (src/visit-machine.ts). */
function machineMinute(workMs: number, drawMs?: number) {
  const device = renderer?.app.graphicsDevice,
    now = performance.now(),
    ms = simWorker?.spentMs ?? 0,
    before = battleSpent;
  battleSpent = { by: simWorker, ms, at: now };
  return machineText({
    workMs,
    drawMs,
    picture: device?.maxPixelRatio ?? 1,
    chipMs: renderer && frameCost(renderer.app).glance(),
    battle: simWorker && before.by === simWorker && before.at ? (ms - before.ms) / (now - before.at) : undefined,
    graphics: device ? Object.values(device._vram).reduce((sum, bytes) => sum + bytes, 0) : 0,
    ...machineSays(),
  });
}
export const visitMinutes = new VisitMinutes(
  (n, workMs, seconds, freeze, drawMs) => {
    // The freeze first: a text too long for its room loses its end.
    thisVisit.step("minute", [freeze && freezeText(freeze), machineMinute(workMs, drawMs)].filter(Boolean).join(", "), n, seconds);
    battleNotes?.tell();
  },
  (at) => {
    if (pads.active) thisVisit.touch();
    return thisVisit.touchedSince(at);
  },
  thisVisit.enabled ? new PageTasks() : undefined,
);
/** A battle starts: so does its first minute. */
export function beginMinutes(now: number) {
  // What came before was the loading.
  machineMinute(0);
  visitMinutes.begin(now);
}
thisVisit.lastWord = () => {
  // The goodbye first: the last minute tells the notes too.
  battleNotes?.tell(false, "closed");
  visitMinutes.end(performance.now());
};
thisVisit.outOfSight = (hidden) => battleNotes?.tell(false, hidden ? "away" : "open");
/** The battle is over: how it went, for his visit. */
export function visitBattleEnds(result: "won" | "lost" | "draw", { kills, deaths }: { kills: number; deaths: number }) {
  visitMinutes.end(performance.now());
  thisVisit.step("end", result, [kills, deaths]);
}
// Play counts (src/analytics.ts): each deployed battle, and each training
// lesson once per visit, since lessons restart on every retry.
const countedLessons = new Set<string>();
export function countStart() {
  if (training) {
    const lesson = training.basic ? "basic" : training.id;
    if (!countedLessons.has(lesson)) countEvent(eventName("training", lesson));
    countedLessons.add(lesson);
  } else if (drill) countEvent(eventName("training", "basic-squad"));
  else countEvent(eventName("match", map.id, gameMode));
}
