// The page ?phone=1 opens: what this is, the map and its settings, and one button. Every load of a
// phone's battle comes through here, a reload by the browser included, so a
// phone that ran out of memory is told so instead of trying again for ever.
import type { launch } from "../site/launch";
import type { coverCard } from "../site/card";
import type { fieldById, fieldPreview, lightSize, modeOf } from "../site/catalogue";
import type { lightBattle } from "../light-battle";
import type { ChoiceStore } from "../site/choices";
import { type SettingTools, settingsBox } from "./settings";
import { takeWholeScreen } from "./whole-screen";
import "./start.css";

/** What the website's own code lends this page. Handed over, not imported: shared, it would leave the website in smaller, worse packed files. */
export interface PhoneTools {
  launch: typeof launch;
  coverCard: typeof coverCard;
  fieldById: typeof fieldById;
  fieldPreview: typeof fieldPreview;
  lightSize: typeof lightSize;
  modeOf: typeof modeOf;
  lightBattle: typeof lightBattle;
  phoneMaps: readonly string[];
  straightOn: string;
  /** The notes of pages the browser closed (src/open-pages.ts crashedPages). */
  openPages: unknown;
  ChoiceStore: typeof ChoiceStore;
  /** Somebody has picked how good the bots are, here or on the website. */
  levelPicked: boolean;
  settings: SettingTools;
}

/** What the address asks for beside goes through to the battle: another map, a switch for a test. */
export const phoneQuery = (params: URLSearchParams, light: typeof lightBattle) => {
  const query = new URLSearchParams({ ...light });
  for (const [key, value] of params) query.set(key, value);
  query.set("phone", "1");
  query.set("play", "1");
  return query;
};

const thumbs = [
  ["Left thumb", "Walk. Push further to run"],
  ["Right thumb", "Look around"],
  ["Fire, Aim", "Buttons on the right"],
  ["Auto move", "Tap it and he walks to the flags himself"],
] as const;

type Lost = { stage?: string; seconds?: number };
/** The last battle here that the browser closed without a word (src/open-pages.ts keeps the note). */
export function lostBattle(notes: unknown): string {
  const lost = notes && typeof notes === "object" ? (Object.values(notes as Record<string, Lost | null>).at(-1) ?? undefined) : undefined;
  if (!lost) return "";
  const when =
    lost.stage === "battle" ? `${Math.round(Number(lost.seconds) || 0)} seconds into the battle` : "while the battle was loading";
  return `Last time your phone closed the game ${when}. That usually means it ran out of memory. Close your other tabs and try again.`;
}

/** Things iPhones lack that the game asks for without looking. */
function fillGaps() {
  const doc = document as { exitPointerLock?: () => void };
  doc.exitPointerLock ??= () => {};
}

export function openPhone(params: URLSearchParams, tools: PhoneTools) {
  const { launch, coverCard, fieldById, fieldPreview, lightSize, modeOf, lightBattle, phoneMaps, straightOn, openPages } = tools;
  fillGaps();
  document
    .querySelector('meta[name="viewport"]')
    ?.setAttribute("content", "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover");
  document.documentElement.classList.add("phone-play");
  // Two fingers on the battle are two thumbs, never a zoom.
  for (const type of ["gesturestart", "dblclick"]) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  document.querySelector(".static-article")?.remove();
  const query = phoneQuery(params, lightBattle),
    lightest = fieldById(lightBattle.map)!,
    lost = lostBattle(openPages),
    fields = phoneMaps.map((id) => fieldById(id)!);
  const asked = new URLSearchParams(query);
  if (!fieldById(asked.get("map"))) asked.set("map", lightest.id);
  if (tools.levelPicked && !params.has("difficulty")) asked.delete("difficulty");
  const choices = new tools.ChoiceStore(asked);
  /** The size in the address holds until the map or the size is changed here: a test may ask for one the page doesn't offer. */
  let addressSize = Number(params.get("teamSize")) || 0;
  choices.set({ light: true });
  if (addressSize) choices.set({ size: addressSize });
  choices.listen((changed) => {
    if (changed.has("field") || changed.has("size")) addressSize = 0;
  });
  query.delete(straightOn);
  const play = (putAway: () => void) => {
    const { field, difficulty, size } = choices.now,
      mode = modeOf(field, choices.now.mode);
    query.set("map", field.id);
    query.set("teamSize", String(addressSize || size));
    query.set("difficulty", difficulty);
    if (mode.id === "default") query.delete("mode");
    else query.set("mode", mode.id);
    const goal = mode.mission || mode.name === "Capture the flag" ? mode.brief : "Stand by a flag to take it.";
    launch(query, { ...coverCard("Now loading", field), first: { goal, keys: thumbs } }, putAway);
  };
  // Picked on the results of the last battle. A battle the browser closed stops here instead.
  if (params.has(straightOn) && !lost) {
    params.delete(straightOn);
    history.replaceState(history.state, "", `?${params}`);
    return play(() => {});
  }
  // A battle that was too much for this phone gives way to the lightest, unless it needs no more than that itself.
  const last = choices.now.field;
  let lighter = "";
  if (lost && !phoneMaps.slice(0, 2).includes(last.id)) {
    lighter = ` ${lightest.name} needs less, so it is picked below.`;
    choices.set({ field: lightest.id, mode: "default" });
  } else if (lost && (addressSize || choices.now.size) > lightSize(last)) {
    lighter = " A smaller battle needs less, so it is picked below.";
    choices.set({ size: lightSize(last) });
    addressSize = 0;
  }
  const page = document.createElement("main");
  page.className = "phone-start";
  page.innerHTML = `<div class="phone-start-body"><div>
      <p class="phone-eyebrow">Phone version · early test</p>
      <h1>Bellum Magnum</h1>
      <div class="phone-computer" role="note">
        <strong>Play this on a desktop or laptop</strong>
        <p>The game is made for a mouse and keyboard. Touch controls are clumsy, and this is only a small taste of it. For the real thing, open bellummagnum.com on a computer.</p>
      </div>
      </div><div>
      ${lost ? `<p class="phone-lost" role="status">${lost}${lighter}</p>` : ""}
      <div class="phone-maps" role="group" aria-label="Map">${fields
        .map(
          (f) =>
            `<button type="button" data-map="${f.id}" aria-pressed="${f === choices.now.field}"><img src="${fieldPreview(f)}" alt="" width="320" height="180"><strong>${f.name}</strong><small>${f.modes[0].name}</small></button>`,
        )
        .join("")}</div>
      <button type="button" class="phone-go">Try it here</button>
      <p class="phone-turn">Turn your phone sideways to see more.</p>
    </div></div>`;
  document.body.append(page);
  page.querySelector<HTMLButtonElement>(".phone-go")!.onclick = () => {
    takeWholeScreen();
    play(() => page.remove());
  };
  page.querySelector(".phone-go")!.before(settingsBox(choices, tools.settings));
  const cards = Array.from(page.querySelectorAll<HTMLButtonElement>("[data-map]"));
  for (const card of cards) card.onclick = () => choices.set({ field: card.dataset.map });
  choices.listen(() => {
    for (const card of cards) card.setAttribute("aria-pressed", String(card.dataset.map === choices.now.field.id));
  });
}
