// The battlefield and mode this page plays, laid out before anything reads it.
import { basicComputer } from "../basic-computer";
import { fieldById, lightSize } from "../site/catalogue";
import { factions, factionFor } from "../loadouts";
import { isCoopMap, type CoopMode, coopMapRevision, coopTeamSize } from "../coop/protocol";
import { everyField } from "../battlefields";
import { fortVauxMap } from "../fort-vaux-map";
import { springOffensiveMap } from "../spring-offensive-map";
import { coverProgress } from "../loading-cover";
import { prepareMap } from "../lazy-map";
import { ctfOnly, supportsCtf, ctfMap } from "../ctf";
import { supportsHold, holdMap } from "../hold-line";
import { mapTraits } from "../map-traits";
import { supportsMission, loadMission, missionOf, missionMap } from "../missions/scripts";
import { withLayoutPatch } from "../map-layout-patch";
import { ordersMap, supportsOrders } from "../orders";
import { dominationMap } from "../offensive";
import { withTrials } from "../battle-trials";
import { flagJobsOffered, takesFlagJobs } from "../flag-jobs";
import { gunCarsOffered, takesGunCars } from "../gun-cars";
import { wideFlagsOffered, wideFlagsOf } from "../wide-flags";
import { editorDraft } from "../map-editor-model";
import { saveStore } from "../save-store";
import type { TrialKey } from "../trial-keys";
import { publicAsset } from "../public-assets";
import { phoneVisit } from "../phone-visit";
import type { GameMode } from "../ctf-hud";
import { resolveTeamSize } from "../combat-rules";
import { coopMode, requestedMap, params, battleMode } from "./params";

export const teamName = (team: "blue" | "red") => factions[factionFor(map, team)].name;
// Co-op plays on every map; the room's first player picks it.
export const coopMapFor = (id: unknown) => (isCoopMap(id) ? everyField.find((battlefield) => battlefield.id === id) : undefined);
const defaultCoopMap = fortVauxMap;
// A first visit lands on the Spring Offensive (Cody, 2026-12-07): the biggest
// battle, with the zero hour barrage and the match intro over it.
const usualMap = coopMode
  ? (coopMapFor(requestedMap) ?? defaultCoopMap)
  : (everyField.find((battlefield) => battlefield.id === requestedMap) ?? springOffensiveMap);
// Flags farther apart, on trial: ?wideflags=1 in a solo battle (src/wide-flags.ts).
const wideField =
  !coopMode && !params.has("draft") && (wideFlagsOffered || params.get("wideflags") === "1") ? wideFlagsOf(usualMap) : undefined;
export const chosenMap = wideField ?? usualMap;
// Lay the battlefield out in short slices before anything reads it, so the
// loading cover boot.ts or the website raised stays live meanwhile.
coverProgress(0.12, "Reading the map");
await prepareMap(
  chosenMap,
  params.has("loadTrace") ? { onSlowStep: (stage, ms) => console.info(`Slow map step: ${chosenMap.id} ${stage} ${ms.toFixed(0)} ms`) } : {},
);
// ?mode=ctf plays capture the flag on a map that lays it out, and
// ?mode=domination plain domination on a map that plans an attack
// (src/offensive.ts). Otherwise the map's own mode: attack and defend where it
// plans one, else domination.
export const ctfMode = ctfOnly(chosenMap) || (params.get("mode") === "ctf" && supportsCtf(chosenMap));
// Hold the Line is out of players' reach for now (src/hold-offered.ts); a review page still plays it.
const holdMode =
  params.get("mode") === "hold" && (supportsHold(chosenMap) || (!coopMode && params.has("renderReview") && !!chosenMap.offensive));
const missionMode = (params.get("mode") === "mission" || !!mapTraits(chosenMap).missionOnly) && supportsMission(chosenMap);
if (missionMode) await loadMission(missionOf(chosenMap)!);
// One match whose objective changes as it goes (src/orders.ts).
const ordersMode = params.get("mode") === "orders" && supportsOrders(chosenMap);
const laidOut = ctfMode
  ? ctfMap(chosenMap)
  : missionMode
    ? missionMap(chosenMap)
    : holdMode
      ? holdMap(withLayoutPatch(chosenMap))
      : ordersMode
        ? ordersMap(dominationMap(chosenMap))
        : params.get("mode") === "domination"
          ? dominationMap(chosenMap)
          : chosenMap;
export const pageCoopMode: CoopMode = ctfMode
  ? "ctf"
  : holdMode
    ? "hold"
    : missionMode
      ? "mission"
      : ordersMode
        ? "orders"
        : laidOut !== chosenMap
          ? "domination"
          : "map";
// With the battlefield's committed layout patch on top (src/map-layout-patch.ts),
// or with ?draft the map editor's draft kept in this browser (its Playtest):
// never in co-op, and never on the record.
export const editorPatches = !coopMode && params.has("draft") ? editorDraft(chosenMap.id, saveStore) : undefined;
// On trial in a solo battle: ?guncars=1 has a machine-gun car a side (src/gun-cars.ts), ?flagjobs=1 a job at
// each flag of a lane (src/flag-jobs.ts).
const tries = (name: TrialKey, offered: boolean) => !coopMode && !editorPatches && (offered || params.get(name) === "1");
export const trials = {
  gunCars: tries("guncars", gunCarsOffered) && takesGunCars(laidOut),
  wideFlags: !!wideField,
  flagJobs: tries("flagjobs", flagJobsOffered) && takesFlagJobs(laidOut),
};
export const map = (() => {
  if (!editorPatches) return withTrials(withLayoutPatch(laidOut), trials);
  try {
    return withLayoutPatch(laidOut, editorPatches);
  } catch (e) {
    console.warn("The editor draft doesn't fit this map; playing the game's layout", e);
    return withLayoutPatch(laidOut);
  }
})();
// A playtest says so, with the way back to the editor (the draft stays in this browser).
if (editorPatches) {
  const bar = document.createElement("div");
  bar.className = "editor-playtest-bar";
  bar.style.cssText =
    "position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:10000;padding:6px 14px;border-radius:6px;background:#152424e6;border:1px solid #efd07b;color:#edf0e7;font:600 13px Inter,Arial,sans-serif";
  bar.innerHTML = `Playtesting your editor draft · <a style="color:#efd07b" href="${publicAsset("map-editor/")}#${chosenMap.id}">Back to the editor</a>`;
  document.body.append(bar);
}
// The handshake's map revision, taken before the briefing's game touches the map.
if (coopMode) coopMapRevision(map);
export const gameMode: GameMode = ctfMode
  ? "ctf"
  : holdMode
    ? "hold"
    : missionMode
      ? "mission"
      : ordersMode
        ? "orders"
        : map.offensive
          ? "offensive"
          : "domination";
export const trainingPack = mapTraits(map).practice ? await import("../training-pack") : undefined;
/** A squad at the camp: its room runs Basic training (src/coop/drill.ts), and this page shows it. */
export const drill = coopMode && !!trainingPack;
export const training = drill ? undefined : trainingPack && new trainingPack.TrainingSession();
training?.startBasic();
const requestedTeamSize = !coopMode && params.has("teamSize") ? Number(params.get("teamSize")) : undefined;
// An address that names no size (a shared link, the next battle) is a small battle on a basic computer.
await basicComputer.known;
const field = fieldById(chosenMap.id),
  usualTeamSize = basicComputer.on && field ? lightSize(field) : undefined;
export const teamSize = coopMode ? coopTeamSize(map) : resolveTeamSize(map, requestedTeamSize ?? usualTeamSize);
const asked = params.get("style");
const lookAsked = asked === "comic" || asked === "poster" ? `?style=${asked}` : "";
// Off to the website: its home, or the page of what was being played.
export const headquarters = () =>
  import.meta.env.BASE_URL + (phoneVisit.on ? "?phone=1" : (battleMode ? "pvp/" : coopMode ? "co-op/" : "") + lookAsked);
