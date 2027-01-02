// The page ?phone=1 opens: what this is, the map and its settings, and one button. Every load of a
// phone's battle comes through here, a reload by the browser included, so a
// phone that ran out of memory is told so instead of trying again for ever.
import type { launch } from "../site/launch";
import type { coverCard } from "../site/card";
import type { fieldById, fieldPreview, lightSize, missionPicture, modeOf } from "../site/catalogue";
import type { lightBattle } from "../light-battle";
import type { ChoiceStore } from "../site/choices";
import { type SettingTools, settingsBox } from "./settings";
import { flashWarningHTML } from "../flash-warning";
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
  missionPicture: typeof missionPicture;
  /** The battles this phone is offered, the lightest first. */
  phoneMaps: readonly string[];
  /** It is offered only the lighter ones, and told so. */
  weakPhone: boolean;
  phoneMissions: readonly string[];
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

const aboard = thumbs.slice(0, 3);
const inThePlane = [
  ["Right thumb", "Look where you want to fly"],
  ["Left thumb", "Up is faster, down is slower"],
  ["Fire, Bomb", "Buttons on the right"],
  ["Swap", "Fly, or use the rear gun"],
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

/** The page never scrolls. Safari has moved it all the same, and then the picture and what a thumb touches lie beside the buttons drawn. */
function stayPut() {
  const back = () => {
    if (scrollX || scrollY) scrollTo(0, 0);
  };
  back();
  for (const type of ["resize", "scroll", "pageshow", "pointerup"]) addEventListener(type, back, { passive: true });
}

export function openPhone(params: URLSearchParams, tools: PhoneTools) {
  const { launch, coverCard, fieldById, fieldPreview, lightSize, modeOf, lightBattle, phoneMaps, straightOn, openPages } = tools,
    { phoneMissions, missionPicture } = tools;
  fillGaps();
  stayPut();
  document.documentElement.classList.add("phone-play");
  // Two fingers on the battle are two thumbs, never a zoom.
  for (const type of ["gesturestart", "dblclick"]) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  document.querySelector(".static-article")?.remove();
  const query = phoneQuery(params, lightBattle),
    lightest = fieldById(lightBattle.map)!,
    lost = lostBattle(openPages),
    /** A battle only the address asks for, not offered to everybody: it stands with the others for whoever has the link. */
    byLink = params.get("map") ?? "",
    linked = byLink && fieldById(byLink) && ![...phoneMaps, ...phoneMissions].includes(byLink) ? [byLink] : [],
    /** What there is to play: the battles, then the missions. */
    offers = [
      ...[...linked, ...phoneMaps].map((id) => ({ field: fieldById(id)!, mission: undefined })),
      ...phoneMissions.map((id) => ({ field: fieldById(id)!, mission: fieldById(id)!.modes.find((m) => m.mission)! })),
    ];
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
    if (mode.mission) query.delete("teamSize");
    else query.set("teamSize", String(addressSize || size));
    query.set("difficulty", difficulty);
    if (mode.id === "default") query.delete("mode");
    else query.set("mode", mode.id);
    const goal = mode.mission || mode.name === "Capture the flag" ? mode.brief : "Stand by a flag to take it.";
    const keys = !mode.mission ? thumbs : mode.mission.id === "dawn-patrol" ? inThePlane : aboard;
    // He reads this while it loads, and has his hands free to turn it.
    const turn = innerWidth < innerHeight ? [["Turn your phone", "Sideways you see much more"] as const] : [];
    launch(query, { ...coverCard("Now loading", field, mode.mission && mode.id), first: { goal, keys: [...turn, ...keys] } }, putAway);
  };
  // Picked on the results of the last battle. A battle the browser closed stops here instead.
  if (params.has(straightOn) && !lost) {
    params.delete(straightOn);
    history.replaceState(history.state, "", `?${params}`);
    return play(() => {});
  }
  // A battle that was too much for this phone gives way to the lightest, unless it needs no more than that itself.
  const last = choices.now.field,
    mission = () => modeOf(choices.now.field, choices.now.mode).mission;
  let lighter = "";
  if (lost && (mission() || !phoneMaps.slice(0, 2).includes(last.id))) {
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
      ${flashWarningHTML}
      <div class="phone-computer" role="note">
        <strong>Play this on a desktop or laptop</strong>
        <p>The game is made for a mouse and keyboard. Touch controls are clumsy, and this is only a small taste of it. For the real thing, open bellummagnum.com on a computer.</p>
      </div>
      </div><div>
      ${lost ? `<p class="phone-lost" role="status">${lost}${lighter}</p>` : ""}
      <div class="phone-maps" role="group" aria-label="Battle or mission">${offers
        .map(({ field: f, mission: m }, i) => {
          const [picture, name, kind] = m ? [missionPicture(m.mission!.id), m.name, "Mission"] : [fieldPreview(f), f.name, f.modes[0].name];
          return `<button type="button" data-offer="${i}" data-map="${f.id}${m ? "-mission" : ""}"><img src="${picture}" alt="" width="320" height="180"><strong>${name}</strong><small>${kind}</small></button>`;
        })
        .join("")}</div>
      ${tools.weakPhone && !linked.length ? `<p class="phone-lighter">These are the lighter battles, which run better on this phone.</p>` : ""}
      <button type="button" class="phone-go">Try it here</button>
      <p class="phone-turn">Turn your phone sideways to see more.</p>
    </div></div>`;
  document.body.append(page);
  page.querySelector<HTMLButtonElement>(".phone-go")!.onclick = () => {
    takeWholeScreen();
    play(() => page.remove());
  };
  page.querySelector(".phone-go")!.before(settingsBox(choices, tools.settings));
  const cards = Array.from(page.querySelectorAll<HTMLButtonElement>("[data-offer]"));
  const paint = () =>
    cards.forEach((card, i) => {
      const { field, mission: m } = offers[i];
      card.setAttribute("aria-pressed", String(field === choices.now.field && !!m === !!mission()));
    });
  cards.forEach((card, i) => {
    const { field, mission: m } = offers[i];
    card.onclick = () => {
      // Back on a battle's card, the mode he picked for it stays.
      if (m || field !== choices.now.field || mission()) choices.set({ field: field.id, mode: m?.id ?? field.modes[0].id });
    };
  });
  choices.listen(paint);
  paint();
}
