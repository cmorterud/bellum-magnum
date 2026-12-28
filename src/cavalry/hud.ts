// What a rider sees over the view: how his horse is, the pace, how far the
// trench still is, and one line on what to do next. Strings only.
import type { Event, Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { chargeSetting, horseInReach } from "../missions/charge";
import { players } from "../missions/crew";
import { behindHim, fallenInReach, pillionRules, seatInReach } from "../missions/pillion";
import { jumpAhead, paceNames, paces } from "./horse";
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
/** Seconds before a trench or a wall that the player is told to get ready, and to jump. */
const jumpCall = { ready: 2.6, now: 0.7 };
const warn = (text: string) => `<small class="charge-prompt">${text}</small>`;

/** The one thing he should know or do now. */
export function ridePrompt(g: Game, p: Soldier, k: RideKeys): string {
  const m = g.mission!,
    r = m.ride!,
    h = p.horse,
    s = chargeSetting(g.map);
  if (p.hp <= 0) return "";
  if (p.behind !== undefined) return `<small>YOU CAN SHOOT FROM HERE　 ${k.interact} · GET OFF</small>`;
  if (p.thrown !== undefined) return warn("YOUR HORSE IS DOWN");
  if (!h) {
    const near = horseInReach(r, p);
    if (near) return `<small><b>${k.interact} · GET ON THE HORSE</b></small>`;
    if (!p.downed && seatInReach(g, p)) return `<small><b>${k.interact} · GET UP BEHIND YOUR FRIEND</b></small>`;
    return r.loose.some((q) => q.mate === p.id) && m.stage !== "wells" ? "<small>ANOTHER HORSE IS COMING TO YOU</small>" : "";
  }
  if (h.tied) return "<small>WAIT FOR THE WHISTLE</small>";
  // A friend on the ground comes before everything: slow enough, and by him, one key does it.
  const down =
    h.rail || behindHim(g, p)
      ? undefined
      : players(g).find((q) => q !== p && q.downed && q.hp > 0 && Math.hypot(q.x - p.x, q.z - p.z) < 16);
  if (down)
    return `<small><b>${fallenInReach(g, p) ? `${k.interact} · PULL YOUR FRIEND UP` : h.speed > pillionRules.speed ? `${k.backward} · SLOW DOWN` : "RIDE CLOSE TO YOUR FRIEND"}</b></small>`;
  // Coming in to a fuse he is told to get off, not to jump the well.
  const well = m.stage !== "ride" && m.goals.find((q) => q.open && !q.done && q.reach > 0 && Math.hypot(q.x - p.x, q.z - p.z) < 14);
  if (well)
    return `<small><b>${h.speed > 4.5 ? `${k.backward} · SLOW DOWN` : `${k.interact} · GET OFF`}</b> · ${well.label.toUpperCase()}</small>`;
  // In good time for whatever lies across his way, and then the moment to go.
  const far = jumpAhead(g.map, p, h, jumpCall.ready);
  if (far !== undefined) {
    const now = far <= h.speed * jumpCall.now;
    return `<div class="jump-call${now ? " now" : ""}"><kbd>${k.jump}</kbd><strong>${now ? "JUMP!" : "GET READY TO JUMP"}</strong></div>`;
  }
  if (m.stage === "ride") return "";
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
      guns: { text: "OUR GUNS ARE FIRING", good: true },
      over: { text: "YOU ARE THROUGH · TAKE THE MACHINE GUNS", good: true },
    };
    return lines[e.news];
  }
  if (e.phase === "stand")
    return {
      hold: { text: "THEY ARE COMING BACK · HOLD THE WELLS", good: false },
      wave: { text: "MORE OF THEM FROM THE TOWN", good: false },
      lit: { text: `FUSE BURNING · ${e.label?.toUpperCase()}`, good: false },
      broke: { text: "THE COLUMN IS HERE · THEY ARE RUNNING", good: true },
    }[e.news];
  if (e.phase === "horse" && e.news === "up" && (e.mate === g.localPlayerId || e.actor === g.localPlayerId))
    return { text: e.mate === g.localPlayerId ? "UP BEHIND YOUR FRIEND" : "YOUR FRIEND IS UP BEHIND YOU", good: true };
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
