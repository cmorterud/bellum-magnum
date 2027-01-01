// The battle's settings on the phone's first page: folded into one line that
// says how the battle is set, and opened by a tap. They are the website's own
// choices (src/site/choices.ts), kept where a computer keeps them.
import type { difficultyNames } from "../coop/squads";
import type { lightMachineGuns } from "../loadouts";
import type { mapTraits } from "../map-traits";
import type { ChoiceStore, Choices } from "../site/choices";
import type { armyName, armyOf, onlySide, roleOf } from "../site/catalogue";
import type { byClass, classOfLoadout, classRules } from "../soldier-classes";
import type { phoneSizes } from "../phone-visit";

/** Handed over by the website's code, as the rest of this page's tools are (src/phone/start.ts). */
export interface SettingTools {
  difficultyNames: typeof difficultyNames;
  mapTraits: typeof mapTraits;
  armyName: typeof armyName;
  armyOf: typeof armyOf;
  lightMachineGuns: typeof lightMachineGuns;
  onlySide: typeof onlySide;
  roleOf: typeof roleOf;
  byClass: typeof byClass;
  classOfLoadout: typeof classOfLoadout;
  classRules: typeof classRules;
  phoneSizes: typeof phoneSizes;
}
type Option = { value: string; name: string; about?: string; on: boolean; pick: Parameters<ChoiceStore["set"]>[0] };
export interface Setting {
  id: "mode" | "side" | "class" | "bots" | "size";
  name: string;
  options: Option[];
}

/** The first gun of each class; the pause page has the others. A scoped rifle that lies on the field isn't issued there (src/issued-kits.ts). */
const firstKits = ["rifleman", "assault", "marksman", "support", "medic", "sapper", "spy"] as const;

/** What can be chosen for the battle as it is set now. A choice of one is no choice, and isn't listed. */
export function settingsFor(now: Choices, tools: SettingTools): Setting[] {
  const { field, mode, side } = now,
    mission = field.modes.find((m) => m.id === mode)?.mission,
    { byClass, classOfLoadout, classRules, difficultyNames } = tools,
    lightGuns = tools.lightMachineGuns(field as { era?: 1914 }, tools.armyOf(field, side)),
    // An army without a light machine gun gives its gunners the heavy one (Gallipoli).
    kits = firstKits
      .filter((kit) => kit !== "marksman" || !tools.mapTraits(field).scopedPerches)
      .map((kit) => (kit === "support" && !lightGuns ? "emplacement" : kit)),
    classes = byClass(kits),
    // With a gun this army hasn't got he goes in as a rifleman, so that is what is lit.
    mine =
      classes.some((c) => c.id === classOfLoadout[now.kit]) && (now.kit !== "support" || lightGuns) ? classOfLoadout[now.kit] : "rifleman";
  const all: Setting[] = [
    {
      id: "mode",
      name: "Game mode",
      // A mission has a card of its own.
      options: (mission ? [] : field.modes)
        .filter((m) => !m.mission)
        .map((m) => ({ value: m.id, name: m.name, about: m.brief, on: m.id === mode, pick: { mode: m.id } })),
    },
    {
      id: "side",
      name: "Your side",
      options: tools.onlySide(field, mode)
        ? []
        : (["blue", "red"] as const).map((s) => ({
            value: s,
            name: tools.armyName(field, s),
            about: tools.roleOf(field, mode, s),
            on: s === side,
            pick: { side: s },
          })),
    },
    {
      id: "class",
      name: "Your class",
      options: (mission ? [] : classes).map((c) => ({
        value: c.id,
        name: classRules[c.id].name,
        about: classRules[c.id].role,
        on: c.id === mine,
        // Tapping the class he has keeps the gun he picked for it.
        pick: c.id === mine ? {} : { kit: c.kits[0] },
      })),
    },
    {
      id: "bots",
      name: mission ? "How hard" : "Bots",
      options: (["recruit", "regular", "veteran"] as const).map((d) => ({
        value: d,
        name: difficultyNames[d],
        on: d === now.difficulty,
        pick: { difficulty: d },
      })),
    },
    {
      id: "size",
      name: "Size",
      options: mission
        ? []
        : tools.phoneSizes(field).map((n) => ({ value: String(n), name: `${n} v ${n}`, on: n === now.size, pick: { size: n } })),
    },
  ];
  return all.filter((s) => s.options.length > 1);
}

/** How the battle is set, in one line. */
export const inShort = (settings: readonly Setting[]) =>
  settings.flatMap((s) => s.options.filter((o) => o.on).map((o) => (s.name === "Bots" ? `${o.name} bots` : o.name))).join(" · ");

/** The line and what it opens. */
export function settingsBox(choices: ChoiceStore, tools: SettingTools) {
  const box = document.createElement("details");
  box.className = "phone-settings";
  box.innerHTML = `<summary><b></b><span></span></summary><div></div>`;
  const title = box.querySelector("b")!,
    line = box.querySelector("span")!,
    body = box.querySelector("div")!;
  const paint = () => {
    const settings = settingsFor(choices.now, tools),
      held = (document.activeElement as HTMLElement | null)?.dataset,
      at = held?.set && `[data-set="${held.set}"][data-value="${held.value}"]`;
    title.textContent = settings.some((s) => s.id === "class") ? "Change the battle" : "Change how hard it is";
    // A line may break between two settings, not inside one.
    line.innerHTML = inShort(settings)
      .split(" · ")
      .map((part) => `<i>${part}</i>`)
      .join(" · ");
    body.innerHTML = settings
      .map(
        (s) =>
          `<div class="phone-setting" role="group" aria-label="${s.name}"><b>${s.name}</b><div>${s.options
            .map(
              (o) =>
                `<button type="button" data-set="${s.id}" data-value="${o.value}" aria-pressed="${o.on}">${o.name}${o.about ? `<small>${o.about}</small>` : ""}</button>`,
            )
            .join("")}</div></div>`,
      )
      .join("");
    if (at) body.querySelector<HTMLElement>(at)?.focus({ preventScroll: true });
  };
  body.onclick = (e) => {
    const { set, value } = (e.target as Element).closest<HTMLElement>("[data-set]")?.dataset ?? {};
    const picked = settingsFor(choices.now, tools)
      .find((s) => s.id === set)
      ?.options.find((o) => o.value === value);
    if (picked) choices.set(picked.pick);
  };
  choices.listen(paint);
  paint();
  return box;
}
