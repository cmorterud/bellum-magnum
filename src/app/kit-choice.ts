// Kit, difficulty and battlefield as picked on the briefing or in the pause menu.
import { saveKeys, saveStore } from "../save-store";
import { type Loadout, equipLoadout, loadoutIds, factionFor, factions, kitFor } from "../loadouts";
import { type PlayerPick, masteryOffered } from "../class-mastery";
import { allPicks } from "../fitting-record";
import { LoadoutPicker } from "../loadout-picker";
import { type Difficulty, difficulties, type Soldier } from "../sim-types";
import { askForGuns } from "../render/held-models";
import { tankStorageKey } from "../tank-hud";
import { rainStorageKey } from "../weather";
import { basicComputer } from "../basic-computer";
import { slowProcessor } from "../slow-build";
import { everyField } from "../battlefields";
import { hordeListed } from "../horde/offered";
import { mapTraits } from "../map-traits";
import { mapCard } from "../maps/cards";
import { battlefieldCard } from "../battlefield-info";
import { weaponPicture } from "../kit-render";
import { classCounts } from "../missions/brief";
import { buttons } from "./buttons";
import { coopState } from "./coop-state";
import { idle } from "../command";
import { el } from "./page-shell";
import { params, coopMode, coopRoom } from "./params";
import { map, coopMapFor } from "./page-map";
import { preferredFirstPerson, started, game, simWorker, paused, yaw, pitch } from "./battle-state";
import { playerSide } from "./soldier";

// The last kit picked comes back on the next briefing: picking a map reloads the page.
export const loadoutStorageKey = saveKeys.loadout;
const storedLoadout = saveStore.get(loadoutStorageKey);
export let chosenLoadout: Loadout = (loadoutIds as string[]).includes(storedLoadout ?? "") ? (storedLoadout as Loadout) : "rifleman";
export const setChosenLoadout = (value: typeof chosenLoadout) => (chosenLoadout = value);
/** What he has picked for each class and type of gun (src/class-mastery.ts, src/gun-fittings.ts). */
export let chosenMasteries: PlayerPick[] = allPicks();
export let loadoutPicker: LoadoutPicker | undefined;
export const setLoadoutPicker = (value: typeof loadoutPicker) => (loadoutPicker = value);
const storedDifficulty = saveStore.get(saveKeys.difficulty);
export let difficulty: Difficulty = (difficulties as string[]).includes(new URLSearchParams(location.search).get("difficulty") ?? "")
  ? (new URLSearchParams(location.search).get("difficulty") as Difficulty)
  : (difficulties as string[]).includes(storedDifficulty ?? "")
    ? (storedDifficulty as Difficulty)
    : "regular";
export const setDifficulty = (value: typeof difficulty) => (difficulty = value);
// Tanks on the maps that have them: ?tanks=1 or 0 wins, then the briefing's last choice.
export let tanksOn = params.has("tanks")
  ? params.get("tanks") !== "0"
  : params.get("tank") === "1"
    ? true
    : saveStore.flag(tankStorageKey, true);
export const setTanksOn = (value: typeof tanksOn) => (tanksOn = value);
// Rain on the maps that have weather: ?rain=1 or 0 wins, then the briefing's
// last choice; it rains by default.
export let rainOn = params.has("rain") ? params.get("rain") !== "0" : saveStore.flag(rainStorageKey, true);
export const setRainOn = (value: typeof rainOn) => (rainOn = value);
export function battlefieldChoices() {
  const choices = everyField.map((battlefield) => {
    if (battlefield.id === map.id) return battlefieldCard(battlefield);
    if (mapCard(battlefield.id)?.phone || (mapTraits(battlefield).horde && !hordeListed(location.search))) return "";
    const query = new URLSearchParams({ map: battlefield.id, view: preferredFirstPerson ? "first" : "third" });
    if (params.has("horde")) query.set("horde", "");
    if (params.has("style")) query.set("style", params.get("style")!);
    // A co-op room's briefing offers every battlefield co-op plays, in the same room.
    if (coopMode) {
      if (!coopMapFor(battlefield.id)) return "";
      query.delete("view");
      query.set("coop", coopRoom!);
      for (const key of ["coopReview", "quality"]) if (params.has(key)) query.set(key, params.get(key)!);
    }
    return battlefieldCard(battlefield, `?${query}`, (basicComputer.on || slowProcessor()) && mapCard(battlefield.id)?.weight === "heavy");
  });
  return `<nav class="map-choice" aria-label="Battlefield">${choices.join("")}</nav>`;
}
/** Whether his class changes anything here (src/missions/brief.ts). */
export const classPicked = () => classCounts(map.mission?.id, !coopMode);
export function addLoadoutChoice(chosen: Loadout, caption: string) {
  // The loadout screen (src/loadout-picker.ts); a kit this army doesn't issue falls back to the rifle.
  const picker = (loadoutPicker = new LoadoutPicker({
    map,
    chosen,
    caption,
    tanksOn,
    faction: factionFor(map, started && game ? game.localPlayer.team : playerSide()),
  }));
  const slot = document.getElementById("kit-slot");
  // Where a mission hands out its own guns there is no class to pick, and the screen stays off the page.
  if (!classPicked()) slot?.replaceChildren();
  else if (slot) slot.replaceChildren(picker.element);
  else el("controls-settings").before(picker.element);
  picker.element.addEventListener("kitchange", updateDeploySummary);
  picker.element.addEventListener("masterychange", () => {
    chosenMasteries = allPicks();
    sendMasteries();
  });
  updateDeploySummary();
  return picker;
}
// The deploy bar names the battlefield and kit beside the Begin button.
export function updateDeploySummary() {
  const summary = document.getElementById("deploy-summary");
  if (!summary) return;
  const kit = loadoutPicker?.element.isConnected ? loadoutPicker.selected : undefined;
  if (!kit) {
    summary.innerHTML = `<b>${map.name}</b>`;
    return;
  }
  // A spy has only his pistol until he takes a rifle.
  const gun = (kit.id === "spy" && kit.sidearm) || kit.primary;
  const picture = kit.carried ? undefined : weaponPicture(gun.kind, gun.id, 150, 44, 1.95);
  summary.innerHTML = `${picture ? `<img src="${picture}" alt="">` : ""}<span><small>${map.name.toUpperCase()} · ${factions[factionFor(map, started && game ? game.localPlayer.team : playerSide())].name.toUpperCase()}</small><b>${kit.name} · ${kit.carried?.name ?? gun.id}</b></span>`;
}
/** Fetches the guns his next life brings (src/render/held-models.ts), so that they are here before he is. */
export function fetchKitGuns() {
  const soldier = {
    faction: factionFor(map, started && game ? game.localPlayer.team : playerSide()),
    masteries: chosenMasteries,
  } as Soldier;
  equipLoadout(soldier, chosenLoadout, kitFor(map), !masteryOffered(map));
  void askForGuns(soldier);
}
// A class choice picked on the briefing or mid-match comes with the next life too. Online his inputs
// carry it until the room has it (src/app/input.ts); a paused page sends one at once.
function sendMasteries() {
  fetchKitGuns();
  if (!game) return;
  if (!coopMode) {
    game.selectMasteries(game.localPlayer, chosenMasteries);
    simWorker?.send({ type: "loadout", kit: game.localPlayer.pendingLoadout ?? chosenLoadout, masteries: chosenMasteries });
  } else if (started && paused && game.phase === "playing") coopState.client?.input({ ...standing(), masteries: chosenMasteries });
}
/** What a paused page sends: he stays as he is. */
const standing = () => ({
  ...idle(),
  yaw,
  pitch,
  crouch: game.localPlayer.crouched,
  prone: game.localPlayer.prone,
  firstPerson: preferredFirstPerson,
});
// A kit picked on the briefing or mid-match: it comes with the next life. In
// co-op the room decides (it refuses a kit the army doesn't issue there), so
// the next few inputs carry the choice; a paused page sends one at once.
export function chooseKit(kit: Loadout) {
  chosenLoadout = kit;
  fetchKitGuns();
  try {
    saveStore.setItem(loadoutStorageKey, kit);
  } catch {
    /* per-viewer convenience only */
  }
  if (!game) return;
  if (!coopMode) {
    game.selectLoadout(game.localPlayer, kit);
    simWorker?.send({ type: "loadout", kit, masteries: chosenMasteries });
    return;
  }
  if (!started || game.phase !== "playing") return;
  buttons.coopKitSends = 15;
  if (paused) coopState.client?.input({ ...standing(), loadout: kit });
}
