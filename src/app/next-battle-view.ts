// What to fight next, on the results of a battle played alone: four pictured
// battles (src/next-battle.ts) and the modes of the one picked. The main
// button on the bar below starts the pick.
import "../next-battle.css";
import { countEvent, eventName } from "../analytics";
import { basicComputer } from "../basic-computer";
import { type NextBattle, nextBattles, nextDifficulty } from "../next-battle";
import { autoMoveKey, phoneMapsFor, onIPhone, phoneMissions, phoneVisit, straightOn } from "../phone-visit";
import { saveKeys, saveStore } from "../save-store";
import { type FieldMode, fieldById, fieldPreview, fields, phoneFields, missionPicture, modeOf } from "../site/catalogue";
import { slowProcessor } from "../slow-build";
import { trialKeys } from "../trial-keys";
import { startAgain } from "./battle-again";
import { padPlay } from "./controls";
import { difficulty } from "./kit-choice";
import { page } from "./page";
import { map, pageCoopMode, training } from "./page-map";
import { params } from "./params";
import { career } from "./soldier";

const picture = ({ field, mode }: NextBattle) => (mode.mission ? missionPicture(mode.mission.id) : fieldPreview(field));

/** The offer for the battle just fought; nothing in training. A phone is offered its own few battlefields. */
export function offerNext(won: boolean, result: string, again = "Play again") {
  const here = fieldById(map.id);
  if (training || !here) return { html: "", label: again, go: startAgain, bind() {} };
  const phoneMaps = phoneMapsFor(basicComputer.weakPhone),
    fought = modeOf(here, pageCoopMode),
    offers = nextBattles({
      fields: phoneVisit.on ? [...fields, ...phoneFields].filter((f) => phoneMaps.includes(f.id) || phoneMissions.includes(f.id)) : fields,
      field: here,
      mode: fought,
      won,
      log: career.log,
      basic: basicComputer.on || slowProcessor(),
      tooMuch: phoneVisit.on && (basicComputer.weakPhone || onIPhone()) && !phoneMaps.includes(here.id) && !phoneMissions.includes(here.id),
    });
  let pick = offers[0];
  /** How good the bots are in the battle picked; a phone's stay easy. */
  const level = () => (phoneVisit.on ? difficulty : nextDifficulty(difficulty, won, pick.field === here));

  const label = () =>
    pick.field !== here
      ? `Next: ${(pick.mode.mission ? pick.mode : pick.field).name}`
      : pick.mode === fought
        ? again
        : `Play ${pick.mode.name}`;
  const modesHTML = () =>
    pick.field.modes.length < 2
      ? ""
      : `<b>Mode</b>${pick.field.modes
          .map((m) => `<button type="button" data-mode="${m.id}" aria-pressed="${m === pick.mode}">${m.name}</button>`)
          .join("")}`;
  const about = () => pick.mode.brief + (level() !== difficulty ? " You beat the easy bots, so this one is on Normal." : "");
  const card = (o: NextBattle) =>
    `<button type="button" class="next-card" data-field="${o.field.id}" aria-pressed="${o === pick}">` +
    `<img src="${picture(o)}" alt="" width="320" height="180">` +
    `<strong>${o.field.name}</strong><small>${o.mode.name}</small>${o.field === here ? "<em>Play again</em>" : ""}</button>`;

  const go = () => {
    const kind = pick.field !== here ? "map" : pick.mode !== fought ? "mode" : "again";
    countEvent(eventName("next", result, kind));
    if (kind === "again") return startAgain();
    if (level() !== difficulty) saveStore.set(saveKeys.difficulty, level());
    const query = new URLSearchParams({ map: pick.field.id, play: "1" });
    if (pick.mode.id !== "default") query.set("mode", pick.mode.id);
    // The size he picked for this battlefield, and the look and trials the address asked for, stay.
    if (kind === "mode" && !pick.mode.mission && params.has("teamSize")) query.set("teamSize", params.get("teamSize")!);
    for (const key of ["style", ...trialKeys]) if (params.has(key)) query.set(key, params.get(key)!);
    // The way in is through the phone's own page (src/phone/start.ts), which gives it the rest.
    if (phoneVisit.on) for (const key of ["phone", straightOn]) query.set(key, "1");
    if (padPlay?.autoMove) query.set(autoMoveKey, "1");
    page.leaveFor(query, "Now loading");
  };

  /** Once the page is up: a card picks the battlefield, a mode its mode. */
  const bind = () => {
    const box = document.getElementById("next-battle")!,
      modes = box.querySelector<HTMLElement>(".next-modes")!,
      cards = [...box.querySelectorAll<HTMLButtonElement>(".next-card")];
    const tell = () => {
      box.querySelector(".next-about")!.textContent = about();
      document.getElementById("primary")!.firstChild!.textContent = `${label()} `;
    };
    const bindModes = () => {
      const buttons = [...modes.querySelectorAll("button")];
      for (const button of buttons)
        button.onclick = () => {
          pick.mode = pick.field.modes.find((m: FieldMode) => m.id === button.dataset.mode)!;
          for (const b of buttons) b.setAttribute("aria-pressed", String(b === button));
          const shown = cards[offers.indexOf(pick)];
          shown.querySelector("small")!.textContent = pick.mode.name;
          shown.querySelector("img")!.src = picture(pick);
          tell();
        };
    };
    cards.forEach((button, i) => {
      button.onclick = () => {
        pick = offers[i];
        for (const b of cards) b.setAttribute("aria-pressed", String(b === button));
        modes.innerHTML = modesHTML();
        bindModes();
        tell();
      };
    });
    bindModes();
  };

  const html =
    `<section class="next-battle" id="next-battle" aria-labelledby="next-battle-title"><h2 id="next-battle-title">Your next battle</h2>` +
    `<div class="next-cards" role="group" aria-label="Map">${offers.map(card).join("")}</div>` +
    `<div class="next-modes" role="group" aria-label="Mode">${modesHTML()}</div><p class="next-about" role="status">${about()}</p></section>`;
  return { html, label: label(), go, bind };
}
