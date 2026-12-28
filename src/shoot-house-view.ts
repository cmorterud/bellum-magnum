// The shoot house on the page: the clock, the position he is in, how many
// figures are down and what the sergeant shouts. src/shoot-house.ts decides
// everything; this only draws it.
import "./shoot-house.css";
import { formatDelta, formatTrialTime, nextMedal, trialMedals } from "./training-trial";
import { houseRules, type ShootHouse } from "./shoot-house";
import { houseEnemies, housePositions } from "./shoot-house-map";
import type { Game } from "./simulation";
import { inputNames, nextName, pauseName } from "./input-names";

/** What the HUD needs of the best run to beat, if there is one. */
export interface BestRun {
  ticks: number;
  splits?: number[];
}
const seconds = (ticks: number) => ticks / 30;
const again = () => (inputNames.pad ? nextName() : "Enter");

/** The orders on the tower, before he takes the rope. */
export function houseBrief(best?: BestRun) {
  return `<h2>The shoot house</h2>
    <p>Down the rope, through seven positions, ring the bell. Drop every grey figure and spare the stretcher bearers.</p>
    <ul><li><b>+${seconds(houseRules.missed)} s</b> each figure left standing</li><li><b>+${seconds(houseRules.friend)} s</b> each stretcher bearer hit</li></ul>
    <ol>${trialMedals.map((m) => `<li class="${m.id}"><b>${m.label}</b> ${formatTrialTime(m.ticks)}</li>`).join("")}${best ? `<li class="best"><b>Your best</b> ${formatTrialTime(best.ticks)}</li>` : ""}</ol>
    <strong>Walk off the edge to take the rope. The clock starts then.</strong>`;
}
/** The clock and what stands under it. */
export function houseClock(house: ShootHouse, g: Game, best?: BestRun) {
  const ticks = house.time(g),
    medal = nextMedal(ticks),
    passed = house.position - 1,
    before = best?.splits?.[passed - 1],
    split = house.splitAt(passed);
  const delta =
    before !== undefined && split !== undefined
      ? `<em class="${split <= before ? "ahead" : "behind"}">${formatDelta(split - before)}</em>`
      : "";
  return `<b class="house-time ${medal?.id ?? "none"}">${formatTrialTime(ticks)}</b>${delta}
    <span class="house-at">${house.position ? `${house.position}. ${housePositions[house.position - 1].name}` : ""}</span>
    <span class="house-hits">${house.hits} of ${houseEnemies} down</span>`;
}

export class ShootHouseView {
  private root = document.createElement("aside");
  private clock = document.createElement("div");
  private pips = document.createElement("div");
  private brief = document.createElement("section");
  private coach = document.createElement("p");
  private keys = document.createElement("small");
  private drawn = new Map<HTMLElement, string>();

  constructor(private ui: HTMLElement) {
    this.root.id = "shoot-house";
    this.root.hidden = true;
    this.clock.className = "house-clock";
    this.pips.className = "house-pips";
    this.brief.className = "house-brief";
    this.coach.className = "house-coach";
    this.coach.setAttribute("role", "status");
    this.keys.className = "house-keys";
    const top = document.createElement("div");
    top.className = "house-top";
    top.append(this.clock, this.pips, this.keys);
    this.root.append(top, this.coach, this.brief);
    ui.append(this.root);
  }
  private set(part: HTMLElement, html: string) {
    if (this.drawn.get(part) === html) return;
    part.innerHTML = html;
    this.drawn.set(part, html);
  }
  update(house: ShootHouse | undefined, g: Game, showing: boolean, best?: BestRun) {
    this.ui.classList.toggle("in-shoot-house", !!house);
    this.root.hidden = !house || !showing;
    if (!house || !showing) return;
    const ready = house.state === "ready";
    this.brief.hidden = !ready;
    this.root.classList.toggle("ready", ready);
    if (ready) this.set(this.brief, houseBrief(best));
    this.set(this.clock, houseClock(house, g, best));
    this.set(
      this.pips,
      housePositions
        .map((_, i) => {
          const n = i + 1,
            state = n > house.position ? "" : n === house.position ? "now" : house.left(n) ? "missed" : "clear";
          return `<i class="${state}"></i>`;
        })
        .join(""),
    );
    this.set(this.keys, ready ? `${pauseName()} · PAUSE` : `${again()} · START AGAIN`);
    const line = house.line(g);
    this.set(this.coach, line?.text ?? "");
    this.coach.classList.toggle("bad", !!line?.bad);
  }
}
