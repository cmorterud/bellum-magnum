// The website's pickers. Each is built once, follows the choices
// (src/site/choices.ts) and changes in place: a click repaints a few tiles in
// the same frame and does nothing else.
import type { LoadoutPicker as Picker } from "../loadout-picker";
import type { Loadout } from "../loadouts";
import { byClass, classOfLoadout, classRules } from "../soldier-classes";
import { difficultyHints, difficultyNames } from "../coop/squads";
import { holdBest } from "../hold-best";
import type { Difficulty } from "../sim-types";
import { savedPicks, type Changed, type ChoiceStore } from "./choices";
import {
  armyCloth,
  armyName,
  classMatters,
  armyOf,
  asKitMap,
  fieldInfo,
  fieldPreview,
  fields,
  hasRain,
  hasTanks,
  roleOf,
  modeOf,
  sideIn,
  sizeName,
  type Side,
} from "./catalogue";
import { escapeHTML, html, type Stops, whenIdle } from "./dom";

const any = (changed: ReadonlySet<Changed>, ...keys: Changed[]) => keys.some((key) => changed.has(key));

/** One choice among a few, as a row of tiles: a radio group, so the keyboard works it as one. */
export function tiles<T extends string>(o: {
  name: string;
  label: string;
  className?: string;
  options: () => { value: T; markup: string }[];
  chosen: () => T;
  pick: (value: T) => void;
}) {
  const group = html(`<div class="tiles ${o.className ?? ""}" role="radiogroup" aria-label="${escapeHTML(o.label)}"></div>`);
  let shown = "";
  const paint = () => {
    const options = o.options(),
      chosen = o.chosen();
    const markup = options
      .map(
        ({ value, markup: inside }) =>
          `<label class="tile" data-value="${escapeHTML(value)}"><input type="radio" name="${o.name}" value="${escapeHTML(value)}"><span class="tile-body">${inside}</span></label>`,
      )
      .join("");
    // Rebuilt only when the options themselves differ, so a click never loses focus.
    if (markup !== shown) group.innerHTML = shown = markup;
    for (const input of Array.from(group.querySelectorAll("input"))) {
      input.checked = input.value === chosen;
      input.parentElement!.classList.toggle("selected", input.checked);
    }
  };
  group.addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    if (input.checked) o.pick(input.value as T);
  });
  paint();
  return { element: group, paint };
}

/** Every battlefield as a small picture. */
export function fieldRail(choices: ChoiceStore, stops: Stops, name = "field") {
  const rail = tiles({
    name,
    label: "Map",
    className: "field-rail",
    options: () =>
      fields.map((f) => ({
        value: f.id as string,
        markup: `<img src="${fieldPreview(f)}" alt="" width="320" height="180" loading="lazy" decoding="async">${hasTanks(f) ? `<i class="rail-tanks">Tanks</i>` : ""}<b>${escapeHTML(f.name)}</b><small>${escapeHTML(fieldInfo(f).setting)}</small>`,
      })),
    chosen: () => choices.now.field.id as string,
    pick: (field) => choices.set({ field }),
  });
  rail.element.classList.add("map-choice-site");
  stops.add(choices.listen((changed) => any(changed, "field") && rail.paint()));
  return rail.element;
}

export function modeTiles(choices: ChoiceStore, stops: Stops, name = "mode") {
  const t = tiles({
    name,
    label: "Game mode",
    className: "mode-tiles",
    options: () => choices.now.field.modes.map((m) => ({ value: m.id, markup: `<b>${m.name}</b><small>${m.brief}</small>` })),
    chosen: () => choices.now.mode,
    pick: (mode) => choices.set({ mode }),
  });
  stops.add(choices.listen((changed) => any(changed, "field", "mode") && t.paint()));
  return t.element;
}

export function sideTiles(choices: ChoiceStore, stops: Stops, name = "side") {
  const t = tiles<Side>({
    name,
    label: "Side",
    className: "side-tiles",
    options: () =>
      (["blue", "red"] as const)
        .filter((side) => side === sideIn(choices.now.field, choices.now.mode, side))
        .map((side) => {
          const { field, mode } = choices.now;
          const role = roleOf(field, mode, side);
          return {
            value: side,
            markup: `<i class="cloth" style="background:${armyCloth(field, side)}"></i><b>${escapeHTML(armyName(field, side))}</b>${role ? `<small>${role}</small>` : ""}`,
          };
        }),
    chosen: () => sideIn(choices.now.field, choices.now.mode, choices.now.side),
    pick: (side) => choices.set({ side }),
  });
  stops.add(choices.listen((changed) => any(changed, "field", "mode", "side") && t.paint()));
  return t.element;
}

export function sizeTiles(choices: ChoiceStore, stops: Stops) {
  const t = tiles({
    name: "size",
    label: "Battle size",
    className: "size-tiles",
    options: () => {
      const { field, mode, size: own } = choices.now,
        { mission } = modeOf(field, mode);
      if (mission) return [{ value: "mission", markup: `<b>Alone</b><small>or with friends: ${mission.players}</small>` }];
      // Hold the Line sets its own.
      if (mode === "hold") {
        const best = holdBest(field.id);
        return [
          {
            value: String(own),
            markup: `<b>10 <em>v</em> ten waves</b><small>${best ? `Your best here: ${best} beaten` : "From 9 men to 50"}</small>`,
          },
        ];
      }
      return field.sizes.map((size) => ({
        value: String(size),
        markup: `<b>${size} <em>v</em> ${size}</b><small>${sizeName(field, size, mode)}</small>`,
      }));
    },
    chosen: () => (modeOf(choices.now.field, choices.now.mode).mission ? "mission" : String(choices.now.size)),
    pick: (size) => size !== "mission" && choices.set({ size: Number(size) }),
  });
  stops.add(choices.listen((changed) => any(changed, "field", "mode", "size") && t.paint()));
  return t.element;
}

const levels: readonly Difficulty[] = ["recruit", "regular", "veteran"];
export function difficultyTiles(choices: ChoiceStore, stops: Stops, name = "difficulty") {
  const t = tiles<Difficulty>({
    name,
    label: "Bot difficulty",
    className: "difficulty-tiles",
    options: () =>
      levels.map((d) => ({ value: d, markup: `<b>${difficultyNames[d]}</b><small>${difficultyHints[d] || "a fair fight"}</small>` })),
    chosen: () => choices.now.difficulty,
    pick: (difficulty) => choices.set({ difficulty }),
  });
  stops.add(choices.listen((changed) => any(changed, "difficulty") && t.paint()));
  return t.element;
}

/** Tanks and rain, where the battlefield has them. */
export function conditionSwitches(choices: ChoiceStore, stops: Stops) {
  const box = html(`<div class="switches">
    <label class="switch" data-switch="tanks"><input type="checkbox"><span class="switch-track" aria-hidden="true"></span><span><b>Tanks</b><small>One per side. Climb in to drive</small></span></label>
    <label class="switch" data-switch="rain"><input type="checkbox"><span class="switch-track" aria-hidden="true"></span><span><b>Rain</b><small>Trenches flood and mud slows you</small></span></label>
  </div>`);
  const paint = () => {
    const { field, mode, tanks, rain } = choices.now,
      // Hold the Line brings its own tank, for one wave.
      armoured = hasTanks(field) && mode !== "hold";
    for (const [key, has, on] of [
      ["tanks", armoured, tanks],
      ["rain", hasRain(field), rain],
    ] as const) {
      const row = box.querySelector<HTMLElement>(`[data-switch="${key}"]`)!;
      row.hidden = !has;
      row.querySelector("input")!.checked = on;
    }
    box.hidden = !armoured && !hasRain(field);
  };
  box.addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    choices.set({ [input.closest<HTMLElement>("[data-switch]")!.dataset.switch as "tanks" | "rain"]: input.checked });
  });
  paint();
  stops.add(choices.listen((changed) => any(changed, "field", "mode", "tanks", "rain") && paint()));
  return box;
}

/** A labelled part of a form. */
export function step(label: string, ...content: HTMLElement[]) {
  const box = html(`<section class="step-box"><h3 class="step-label">${escapeHTML(label)}</h3></section>`);
  box.append(...content);
  return box;
}

let kitCode: Promise<typeof import("../loadout-picker")> | undefined;
/** The kit screen's code: it draws every weapon from its game model, so it comes after the page. */
export const loadKitScreen = () =>
  (kitCode ??= import("../loadout-picker").catch((error) => ((kitCode = undefined), Promise.reject(error))));

/**
 * The kit screen for the army picked. Another battlefield or side re-issues
 * the kits in a quiet moment, so the click itself paints first. It is away
 * while the class changes nothing, as in a mission flown from end to end.
 */
export function kitScreen(choices: ChoiceStore, stops: Stops, alone: boolean) {
  const slot = html(`<div class="kit-slot" id="kit-slot"><p class="kit-wait">Loading your class…</p></div>`);
  let picker: Picker | undefined,
    issued = "",
    waiting: (() => void) | undefined,
    gone = false;
  const issue = async () => {
    waiting = undefined;
    const { LoadoutPicker } = await loadKitScreen();
    if (gone) return;
    const { field, side, kit, tanks } = choices.now,
      key = `${field.id}/${armyOf(field, side)}`;
    if (key === issued && picker) return;
    issued = key;
    picker = new LoadoutPicker({
      map: asKitMap(field),
      chosen: kit,
      caption: "You can change it any time you die",
      tanksOn: tanks,
      faction: armyOf(field, side),
      heading: "Your class",
    });
    const mine = picker;
    picker.onchange = () => mine === picker && choices.set({ kit: mine.value });
    picker.element.addEventListener("masterychange", () => choices.set({ masteries: savedPicks() }));
    slot.replaceChildren(picker.element);
  };
  const soon = () => {
    waiting?.();
    waiting = undefined;
    slot.hidden = !classMatters(choices.now.field, choices.now.mode, alone);
    if (slot.hidden) return;
    waiting = whenIdle(
      () =>
        void issue().catch(() => (slot.innerHTML = `<p class="kit-wait">This didn't load. You can still play with your last class.</p>`)),
      300,
    );
  };
  stops.add(
    choices.listen((changed) => {
      if (any(changed, "field", "side", "mode")) soon();
      if (any(changed, "tanks")) picker?.setTanks(choices.now.tanks);
      if (any(changed, "kit") && picker && picker.value !== choices.now.kit) picker.value = choices.now.kit;
    }),
  );
  stops.add(() => {
    gone = true;
    waiting?.();
  });
  soon();
  return slot;
}

/** The classes as plain chips, and the guns of the one picked, for a page that doesn't know the army yet. */
export function kitChips(choices: ChoiceStore, stops: Stops, kits: readonly { id: Loadout; name: string; tagline: string }[]) {
  const box = html(`<div class="class-chips"></div>`),
    offered = byClass(kits.map((k) => k.id));
  const kitNow = () => (kits.some((k) => k.id === choices.now.kit) ? choices.now.kit : "rifleman");
  const gunsNow = () => offered.find((c) => c.kits.includes(kitNow()))!.kits;
  const classes = tiles({
    name: "class-chip",
    label: "Class",
    className: "kit-chips",
    options: () =>
      offered.map((c) => ({
        value: c.id,
        markup: `<b>${escapeHTML(classRules[c.id].name)}</b><small>${escapeHTML(classRules[c.id].role)}</small>`,
      })),
    chosen: () => classOfLoadout[kitNow()],
    pick: (id) => choices.set({ kit: offered.find((c) => c.id === id)!.kits[0] }),
  });
  const guns = tiles({
    name: "kit-chip",
    label: "Gun",
    className: "kit-chips",
    options: () =>
      kits
        .filter((k) => gunsNow().includes(k.id))
        .map((k) => ({ value: k.id, markup: `<b>${escapeHTML(k.name)}</b><small>${escapeHTML(k.tagline)}</small>` })),
    chosen: kitNow,
    pick: (kit) => choices.set({ kit }),
  });
  const paint = () => {
    classes.paint();
    guns.paint();
    guns.element.hidden = gunsNow().length < 2;
  };
  paint();
  box.append(classes.element, guns.element);
  stops.add(choices.listen((changed) => any(changed, "kit") && paint()));
  return box;
}
