// What a player is told of the battlefield's great moment (src/moments.ts): the
// line on the screen, the prompt at the charge, and the mark over it.
import type { V3 } from "./engine/vec";
import type { MomentEvent, MomentPlan } from "./moment-plan";
import { chargeFor, fromDanger, momentAtHand, momentLands, momentRules, momentSeconds, momentWork } from "./moments";
import { dist, type MapDefinition } from "./map";
import { flagStatus } from "./offensive";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";

type Scene = Pick<Game, "map" | "moment" | "offensive" | "orders" | "sectors" | "tick" | "phase" | "localPlayer">;
export const momentViewRules = {
  // News stays up for this long; then the last seconds are counted.
  news: 5 * 30,
  count: 5,
  // His own side's charge is marked for a man this near while nobody has lit it.
  near: 45,
};

/** The line on the screen now, if any. */
export function momentLine(g: Scene): string | undefined {
  const m = g.moment,
    plan = g.map.moment,
    p = g.localPlayer;
  if (!m || !plan || !p || p.hp <= 0 || g.phase !== "playing") return;
  const { name, under, done, light } = plan.words;
  if (m.stage === "ready") {
    const since = g.tick - m.opens;
    return since >= 0 && since < momentViewRules.news && momentWork(g, p.team) === "light" && !m.strain
      ? `YOU CAN ${light} · FIND THE CHARGE`
      : undefined;
  }
  // The mine has its own news and count (src/mine-view.ts).
  if (plan.fall.kind === "mine" && !m.sure && g.tick - (m.at - plan.fuse * 30) >= momentViewRules.news) return;
  if (m.stage === "down" || (m.stage === "falling" && plan.danger.when === "bang"))
    return g.tick < momentLands(plan, m) + 90 ? done : undefined;
  const goes = plan.danger.when === "bang" ? m.at : momentLands(plan, m),
    seconds = Math.max(1, Math.ceil((goes - g.tick) / 30));
  if (fromDanger(plan, p) < plan.danger.r + 1.5) return `YOU ARE ${under} · GET CLEAR · ${seconds}`;
  if (m.sure || m.stage === "falling") return `${name} IS COMING DOWN`;
  const lit = m.at - plan.fuse * 30;
  if (g.tick - lit < momentViewRules.news)
    return m.team === p.team ? `FUSE LIT · ${name} · ${seconds} SECONDS` : `THE ENEMY HAS LIT A FUSE · ${name} · PUT IT OUT`;
  return seconds <= momentViewRules.count ? `${name} · ${seconds}` : undefined;
}

/** The prompt of a man at the charge, and how far he is with it. */
export function momentPrompt(g: Game, p: Soldier, use: string): { text: string; done?: number } | undefined {
  const work = momentAtHand(g, p);
  if (!work) return;
  const plan = g.map.moment!;
  if (!p.bagging) return { text: `HOLD ${use} · ${work === "light" ? plan.words.light : "PUT OUT THE FUSE"}` };
  return {
    text: `${work === "light" ? "LIGHTING THE FUSE" : "PUTTING OUT THE FUSE"} · KEEP HOLDING ${use}`,
    done: p.bagging / (momentSeconds(plan, work) * 30),
  };
}

/** Under a flag his side has taken for good: fired now, it would only kill his own men, so nothing sends him to it. */
const spent = (g: Omit<Scene, "localPlayer">, team: Soldier["team"]) =>
  g.map.moment!.fall.kind === "mine" &&
  g.offensive?.attacker === team &&
  g.sectors.some((s) => flagStatus(g, s) === "taken" && fromDanger(g.map.moment!, s) < g.map.moment!.danger.r);

/** What the mark over the charge says to this player, if it shows. */
export function momentMark(g: Scene): string | undefined {
  const p = g.localPlayer,
    plan = g.map.moment;
  if (!g.moment || !plan || !p || p.hp <= 0) return;
  const work = momentWork(g, p.team),
    away = dist(p, chargeFor(g, p.team));
  if (!work || away < momentRules.reach || (work === "light" && (away > momentViewRules.near || spent(g, p.team)))) return;
  return `${work === "light" ? plan.words.light : "PUT OUT THE FUSE"} · ${Math.round(away)} m`;
}
/** Where the maps mark it: the charge while it can be worked, the ground to be off while it burns. */
export function momentOnMap(g: Omit<Scene, "localPlayer">, team: Soldier["team"]): { x: number; z: number; r?: number } | undefined {
  const plan = g.map.moment,
    m = g.moment;
  if (!m || !plan) return;
  if (m.stage === "lit" || (m.stage === "falling" && plan.danger.when === "landing")) return dangerCircle(plan);
  const work = momentWork(g, team);
  return work === "cut" || (work === "light" && !spent(g, team)) ? chargeFor(g, team) : undefined;
}
function dangerCircle({ danger: { a, b, r } }: MomentPlan) {
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, r: dist(a, b) / 2 + r };
}

type MomentCue = [kind: "artillery" | "debris" | "churchBell", at: V3, volume: number, variation: number];
/** What a man hears of it, from no further off than he would hear a shell plainly, and how hard it shakes him. */
export function momentHeard(map: MapDefinition, e: MomentEvent & { id: number }, ear: V3): { cues: MomentCue[]; strength: number } {
  if (e.phase === "lit" || e.phase === "cut") return { cues: [], strength: 0 };
  const away = Math.max(1, dist(ear, e.at)),
    k = Math.min(1, 45 / away),
    near = { x: ear.x + (e.at.x - ear.x) * k, y: ear.y + (e.at.y - ear.y) * k + 4, z: ear.z + (e.at.z - ear.z) * k };
  const cues: MomentCue[] = [e.phase === "bang" ? ["artillery", near, 0.8, e.id] : ["debris", near, 0.7, e.id]];
  // Its bell goes down with a church tower.
  if (e.phase === "landed" && map.moment?.fall.kind === "topple") cues.push(["churchBell", near, 0.8, 5]);
  return { cues, strength: e.phase === "groan" ? 0 : Math.max(0, 1 - away / 60) };
}
