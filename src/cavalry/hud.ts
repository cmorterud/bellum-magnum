// What a rider sees over the view: how his horse is, the pace, how far the
// trench still is, and one line on what to do next. Strings only.
import type { Event, Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { chargeSetting, horseInReach, rideSeconds } from "../missions/charge";
import { gunTimes, lineAt } from "./course";
import { paceNames, paces } from "./horse";
import { trenchAt } from "./setting";

const bar = (share: number, kind = "") =>
  `<div class="bar${kind}"><i style="width:${Math.round(Math.max(0, Math.min(1, share)) * 100)}%"></i></div>`;

/** His horse's health, under his own. */
export const horseHealth = (p: Soldier) =>
  p.horse ? `<small>HORSE</small><strong>${Math.max(0, Math.ceil(p.horse.hp))}</strong>${bar(p.horse.hp / 100)}` : "";
/** In place of the rifle's rounds: the pace he goes at, and what the horse has left for a sprint. */
export function ridePanel(p: Soldier, spur: string) {
  const h = p.horse!;
  return `<small>SABRE</small><strong>${paceNames[h.ask]}</strong>${h.ask === paces.length - 1 ? `<small>${spur} · ${h.wind > 0.05 ? "SPRINT" : "HE NEEDS A REST"}</small>${bar(h.wind)}` : ""}`;
}
/** Metres from him to the first trench, while it is still ahead. */
export function toTrench(g: Game, p: Soldier) {
  const s = chargeSetting(g.map),
    x = trenchAt(s.trenches[0], Math.max(-s.half + 1, Math.min(s.half - 1, p.z)));
  return x === undefined ? 0 : Math.max(0, Math.round(p.x - x));
}
export interface RideKeys {
  forward: string;
  backward: string;
  interact: string;
  jump: string;
}
const warn = (text: string) => `<small class="charge-prompt">${text}</small>`;

/** The one thing he should know or do now. */
export function ridePrompt(g: Game, p: Soldier, k: RideKeys): string {
  const m = g.mission!,
    r = m.ride!,
    h = p.horse,
    s = chargeSetting(g.map);
  if (p.hp <= 0) return "";
  if (p.thrown !== undefined) return warn("YOUR HORSE IS DOWN");
  if (!h) {
    const near = horseInReach(r, p);
    if (near) return `<small><b>${k.interact} · GET ON THE HORSE</b></small>`;
    return r.loose.some((q) => q.mate === p.id) && m.stage !== "wells" ? "<small>ANOTHER HORSE IS COMING TO YOU</small>" : "";
  }
  if (h.tied) return "<small>WAIT FOR THE WHISTLE</small>";
  const far = toTrench(g, p);
  if (m.stage === "ride") {
    const seconds = rideSeconds(r, g.tick),
      ahead = lineAt(s, seconds) - p.x;
    if (far > 0 && far < Math.max(9, h.speed * 1.5) && h.air === undefined) return warn(`${k.jump} · JUMP`);
    if (ahead > s.lines.ahead + 9 && seconds < gunTimes(s).lifts) return warn("TOO FAR AHEAD · OUR OWN SHELLS LAND HERE");
    if (ahead < -14) return `<small><b>${k.forward} · FASTER</b> · YOU ARE BEHIND THE LINE</small>`;
    return "";
  }
  const well = m.goals.find((q) => q.open && !q.done && q.reach > 0 && Math.hypot(q.x - p.x, q.z - p.z) < 14);
  if (well)
    return `<small><b>${h.speed > 4.5 ? `${k.backward} · SLOW DOWN` : `${k.interact} · GET OFF`}</b> · ${well.label.toUpperCase()}</small>`;
  return h.speed < 3 ? `<small>${k.interact} · GET OFF　 ${k.forward} · RIDE ON</small>` : "";
}

/** A line across the screen when something changes on the ride, and whether it is good news. */
export function rideNotice(g: Game, e: Extract<Event, { type: "mission" }>): { text: string; good: boolean } | undefined {
  if (e.phase === "ride") {
    const lines: Partial<Record<typeof e.news, { text: string; good: boolean }>> = {
      whistle: { text: "WALK, MARCH!", good: true },
      trot: { text: "TROT!", good: true },
      canter: { text: "CANTER!", good: true },
      gallop: { text: "GALLOP! CHARGE!", good: true },
      guns: { text: "OUR GUNS ARE FIRING · STAY WITH THE LINE", good: true },
      over: { text: "YOU ARE THROUGH · TAKE THE MACHINE GUNS", good: true },
    };
    return lines[e.news];
  }
  if (e.phase === "horse" && e.news === "thrown" && e.actor === g.localPlayerId) return { text: "YOUR HORSE IS HIT", good: false };
  return undefined;
}
/** What the ride comes to, for the page at the end. */
export function rideNumbers(g: Game) {
  const r = g.mission!.ride!,
    all = r.fell.length;
  return [
    ["Riders over the trench", `${r.over} of ${all}`],
    ["Sabre hits", `${r.cut}`],
    ["Longest jump", r.leap ? `${r.leap.toFixed(1)} m` : "None"],
    ["Wells saved", `${r.safe.length} of ${chargeSetting(g.map).wells.length}`],
  ] as const;
}
