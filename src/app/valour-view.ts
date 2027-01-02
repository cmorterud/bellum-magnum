// Valour on the page (src/valour.ts), where it is called REWARD: the points as
// they are earned, the meter, the prompt to go up to the aeroplane's gun, and
// the clock while he is there.
import type { ArtilleryBanner } from "../artillery-prompt";
import { artilleryPromptRules } from "../artillery-prompt";
import { gunnerOffered, gunnerRules, secondsLeft, turnOf } from "../gunner-turn";
import type { HudColumns } from "../hud-layout";
import { dist } from "../map";
import type { Event, Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { valourOf, valourReady, valourReason, valourRules, type ValourDeed } from "../valour";

const deeds: Record<ValourDeed, string> = {
  kill: "ENEMY DOWN",
  defence: "FLAG DEFENDED",
  assist: "ASSIST",
  capture: "FLAG TAKEN",
  rescue: "FRIEND SAVED",
  iron: "ARMOURED SOLDIER BEATEN",
  job: "SQUAD JOB DONE",
  gap: "FRIEND USED YOUR GAP",
  spy: "SPY'S WORK DONE",
  horde: "",
};
export const valourViewRules = {
  popMs: 1800,
  // The prompt, and how long after it went down it comes back once if he has not used it: as the guns' own does.
  bannerMs: artilleryPromptRules.readyMs,
  remindMs: artilleryPromptRules.remindMs,
  // From here the clock hurries.
  lastSeconds: 5,
  // An enemy's plane going up this near is worth taking cover for.
  near: 90,
};

export function valourMeter(g: Game, p: Soldier, key: string) {
  if (!gunnerOffered(g.map) || p.aloft) return "";
  const { cost } = valourRules,
    ready = valourReady(p),
    line = ready ? `${key} · PLANE'S GUN READY` : `REWARD ${valourOf(p)} / ${cost} · PLANE'S GUN`;
  return `<small class="valour-line${ready ? " ready" : ""}">${line}</small><div class="bar valour-bar"><i style="width:${(valourOf(p) / cost) * 100}%"></i></div>`;
}

/** What those on the ground, and the man at the gun, are told of it. */
export function gunnerNotice(g: Pick<Game, "gunners">, e: Event, p: Soldier): string | undefined {
  if (e.type !== "gunner") return;
  if (e.phase === "order")
    return e.actor === p.id ? { circle: "CIRCLING THERE", pass: "GOING IN LOW", high: "CLIMBING" }[e.order] : undefined;
  if (e.phase === "down" || p.hp <= 0 || e.actor === p.id) return;
  if (e.team === p.team) return "A TEAMMATE HAS THE PLANE'S GUN";
  const turn = turnOf(g, e.actor);
  return turn && dist(turn.course.at, p) < valourViewRules.near ? "ENEMY PLANE · TAKE COVER" : undefined;
}

export class ValourView {
  private readonly pop = document.createElement("div");
  private readonly clock = document.createElement("div");
  private readonly tally = new Map<ValourDeed, number>();
  private popUntil = 0;
  private wasReady = false;
  private bannerUntil = 0;
  private remindAt = Infinity;
  constructor(columns: Pick<HudColumns, "feedback" | "news">) {
    this.pop.className = "valour-pop";
    this.clock.className = "gunner-clock";
    this.pop.hidden = this.clock.hidden = true;
    columns.feedback.append(this.pop);
    columns.news.prepend(this.clock);
  }
  reset() {
    this.tally.clear();
    this.popUntil = this.bannerUntil = 0;
    this.remindAt = Infinity;
    this.wasReady = false;
    this.pop.hidden = this.clock.hidden = true;
  }
  /** Points came in just now, so what they add up to is news. */
  earning(now: number) {
    return now < this.popUntil;
  }
  /** True when this deed brought the plane's gun within reach. */
  event(g: Game, e: Event, now: number): boolean {
    if (e.type !== "valour" || e.actor !== g.localPlayerId || e.phase === "spend" || !gunnerOffered(g.map)) return false;
    if (now >= this.popUntil) this.tally.clear();
    this.tally.set(e.deed, (this.tally.get(e.deed) ?? 0) + e.points);
    this.popUntil = now + valourViewRules.popMs;
    const points = [...this.tally.values()].reduce((a, b) => a + b, 0);
    this.pop.textContent = `+${points} · ${[...this.tally.keys()].map((d) => deeds[d]).join(" · ")}`;
    return e.total >= valourRules.cost && e.total - e.points < valourRules.cost;
  }
  /** The prompt, once each time it is his to use, and on coming back with it unspent. */
  banner(g: Game, p: Soldier, key: string, now: number): ArtilleryBanner | null {
    const ready = p.hp > 0 && !p.downed && !p.aloft && valourReady(p) && gunnerOffered(g.map);
    if (ready && !this.wasReady) {
      this.bannerUntil = now + valourViewRules.bannerMs;
      this.remindAt = this.bannerUntil + valourViewRules.remindMs;
    } else if (now >= this.remindAt) {
      this.bannerUntil = now + valourViewRules.bannerMs;
      this.remindAt = Infinity;
    }
    this.wasReady = ready;
    if (!ready) this.remindAt = Infinity;
    // In a car, or with the flag in his hands, it would ask for what he can't do.
    if (!ready || now >= this.bannerUntil || valourReason(g, p)) return null;
    return {
      tone: "ready",
      title: "TAKE THE PLANE'S GUN",
      detail: `SHOOT FROM ABOVE FOR ${gunnerRules.seconds} SECONDS`,
      key,
      first: true,
    };
  }
  draw(g: Game, now: number) {
    this.pop.hidden = now >= this.popUntil;
    const turn = turnOf(g, g.localPlayerId);
    this.clock.hidden = !turn;
    if (!turn) return;
    const left = secondsLeft(turn, g.tick),
      text = `${left}|${turn.bombs}`;
    if (this.clock.dataset.said === text) return;
    this.clock.dataset.said = text;
    this.clock.classList.toggle("last", left <= valourViewRules.lastSeconds);
    this.clock.innerHTML = `<strong>${left}</strong><small>SECONDS AT THE GUN · ${turn.bombs || "NO"} ${turn.bombs === 1 ? "BOMB" : "BOMBS"}</small>`;
  }
}
