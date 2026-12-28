// Basic training on the page: the sergeant's line, the keys that do what he
// asks, a word about the last mistake, and the battle HUD handed over a piece
// at a time. src/basic-training.ts decides everything; this only draws it.
import "./basic-training.css";
import { basicActs, sergeantName } from "./basic-rules";
import type { BasicKey } from "./basic-beat";
import type { BasicView } from "./basic-training";
import type { ShownCourse } from "./coop/drill-view";
import { type ControlAction, type ControlSettings, keyLabel } from "./controls";
import type { Game } from "./simulation";
import { aimName, fireName, inputNames, lookName, nextName, pauseName } from "./input-names";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const mouseNames = { look: "Move the mouse", aim: "Right mouse button", fire: "Left mouse button" } as const;
const isMouse = (key: BasicKey["key"]): key is keyof typeof mouseNames => key in mouseNames;
/** Ticks an act's title stands across the screen as it opens. */
const titleTicks = 80;

const mouse = (key: keyof typeof mouseNames) =>
  `<svg viewBox="0 0 34 46" aria-hidden="true"><path class="half${key === "fire" ? " lit" : ""}" d="M16 3v16H4v-5C4 8 9 3 16 3Z"/><path class="half${key === "aim" ? " lit" : ""}" d="M18 3v16h12v-5C30 8 25 3 18 3Z"/><path class="half" d="M4 21h26v10a13 13 0 0 1-26 0Z"/></svg>`;

/** One keycap: the bound key's own label, or a mouse with the button to press. */
export function keycap(k: BasicKey, settings: Pick<ControlSettings, "bindings" | "toggleAim">): string {
  const held = k.hold && !(k.key === "aim" && settings.toggleAim) ? `<small>HOLD</small>` : "";
  if (isMouse(k.key) && inputNames.pad) {
    const button = k.key === "look" ? lookName() : k.key === "aim" ? aimName() : fireName();
    return `<span class="keycap wide" data-key="${k.key}"><kbd>${escape(button)}</kbd>${held}</span>`;
  }
  if (isMouse(k.key))
    return `<span class="keycap mouse ${k.key}" data-key="${k.key}" role="img" aria-label="${mouseNames[k.key]}">${mouse(k.key)}${held}</span>`;
  const label = keyLabel(settings.bindings[k.key]);
  return `<span class="keycap${label.length > 2 ? " wide" : ""}" data-key="${k.key}"><kbd>${escape(label)}</kbd>${held}</span>`;
}
// "left-click" and "right-click" in the sergeant's hints are the triggers on a controller.
const padWords = (text: string) =>
  inputNames.pad ? text.replace(/left-click/g, "press {fire}").replace(/right-click/g, "press {aim}") : text;
/** Text with {action} written as the key bound to it. */
export function withKeys(text: string, settings: Pick<ControlSettings, "bindings">) {
  return escape(text).replace(
    /\{(\w+)\}/g,
    (_, name: string) =>
      `<b>${name === "aim" ? (inputNames.pad?.aim ?? "right mouse") : name === "fire" ? (inputNames.pad?.fire ?? "left mouse") : escape(keyLabel(settings.bindings[name as ControlAction]))}</b>`,
  );
}

export function basicCard(v: BasicView, settings: ControlSettings, nameOf: (id: number) => string = () => ""): string {
  const keys = v.passed
    ? '<span class="keycap done" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m4 13 5 5L20 6"/></svg></span>'
    : v.keys.map((k) => keycap(k, settings)).join("");
  return `<p class="basic-line"><b>${sergeantName}</b>${escape(v.line)}</p>
    <div class="basic-do">${keys ? `<span class="basic-keys">${keys}</span>` : ""}<strong>${escape(v.waitingFor?.length ? `Wait for ${v.waitingFor.map(nameOf).join(" and ")}` : v.label)}</strong><em aria-hidden="true"></em></div>
    ${v.hint ? `<p class="basic-hint">${withKeys(padWords(v.hint), settings)}${v.skippable ? ` <span>Or press <b>${inputNames.pad ? nextName() : "Enter"}</b> to move on.</span>` : ""}</p>` : ""}`;
}
export function basicSteps(v: BasicView): string {
  return `<b>${escape(basicActs[v.act])}</b><span class="basic-pips" role="img" aria-label="Part ${v.act + 1} of ${basicActs.length}">${basicActs
    .map(
      (_, i) =>
        `<i class="${i < v.act ? "past" : i === v.act ? "now" : ""}"><u style="width:${i < v.act ? 100 : i > v.act ? 0 : Math.round(((v.step + (v.passed ? 1 : 0)) / v.steps) * 100)}%"></u></i>`,
    )
    .join("")}</span><small>${pauseName()} · PAUSE</small>`;
}

export class BasicTrainingView {
  private root = document.createElement("aside");
  private card = document.createElement("div");
  private bar = document.createElement("i");
  private coach = document.createElement("p");
  private steps = document.createElement("div");
  private title = document.createElement("div");
  private drawn = "";
  private drawnSteps = "";
  private drawnTitle = "";
  private drawnCoach = "";

  constructor(private ui: HTMLElement) {
    this.root.id = "basic-training";
    this.root.hidden = true;
    this.card.className = "basic-card";
    // The sergeant's words are read out as they change; the counting parts are not.
    this.card.setAttribute("aria-live", "polite");
    this.coach.className = "basic-coach";
    this.coach.setAttribute("role", "status");
    this.steps.className = "basic-steps";
    this.title.className = "basic-title";
    this.title.setAttribute("aria-hidden", "true");
    const track = document.createElement("div");
    track.className = "basic-bar";
    track.append(this.bar);
    const prompt = document.createElement("div");
    prompt.className = "basic-prompt";
    prompt.append(this.coach, this.card, track);
    this.root.append(this.steps, this.title, prompt);
    ui.append(this.root);
  }

  /** Draws the step as it stands; `down` says whether a key on the card is held now. */
  update(
    basic: ShownCourse | undefined,
    g: Game,
    settings: ControlSettings,
    showing: boolean,
    glasses: boolean,
    down: (key: BasicKey["key"]) => boolean,
    nameOf: (id: number) => string = () => "",
  ) {
    const on = !!basic && !basic.done;
    this.ui.classList.toggle("basic-training", on);
    for (const part of ["ammo", "health", "map", "flags"] as const) this.ui.classList.toggle(`basic-${part}`, on && basic.hud.has(part));
    this.root.hidden = !on || !showing;
    if (!on) this.ui.classList.remove("basic-early");
    if (!on || !showing) return;
    const v = basic.view(g);
    this.root.classList.toggle("through-glasses", glasses);
    // The battle's own prompts would talk over the first lessons.
    this.ui.classList.toggle("basic-early", v.act < 3);
    this.root.classList.toggle("passed", v.passed);
    const card = basicCard(v, settings, nameOf);
    if (card !== this.drawn) this.card.innerHTML = this.drawn = card;
    const count = this.card.querySelector("em")!;
    if (count.textContent !== (v.count ?? "")) count.textContent = v.count ?? "";
    const steps = basicSteps(v);
    if (steps !== this.drawnSteps) this.steps.innerHTML = this.drawnSteps = steps;
    const title = v.actAge < titleTicks ? `<small>Part ${v.act + 1}</small>${escape(basicActs[v.act])}` : "";
    if (title !== this.drawnTitle) this.title.innerHTML = this.drawnTitle = title;
    const coach = v.coach ? withKeys(v.coach.text, settings) : "";
    if (coach !== this.drawnCoach) this.coach.innerHTML = this.drawnCoach = coach;
    this.coach.classList.toggle("good", !!v.coach?.good);
    this.bar.parentElement!.classList.toggle("idle", v.progress === undefined);
    this.bar.style.transform = `scaleX(${(v.progress ?? 0).toFixed(3)})`;
    for (const cap of Array.from(this.card.querySelectorAll<HTMLElement>(".keycap[data-key]")))
      cap.classList.toggle("down", down(cap.dataset.key as BasicKey["key"]));
  }
}
