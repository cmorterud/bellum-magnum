// The iron trooper: a man in steel plate with a machine gun at his hip
// (src/iron-rules.ts has what the plate stops). Where players
// are all on one side, the other side sends one of its own at them now and
// then, and he comes straight on. Beating him earns valour (src/valour.ts).
// (Players could buy the plate themselves until 2026-12-29.)
//
// He is slow, loud and seen by both sides wherever he is. A side has one out
// at a time, on every battlefield whatever the year.
import { crossOpenGround } from "./assault";
import { carriedFlag } from "./ctf";
import { ironRules, armoured } from "./iron-rules";
import { dist } from "./map";
import { mapTraits } from "./map-traits";
import { routesJoin } from "./navigation";
import { objectiveOpen } from "./offensive";
import { crossingTo } from "./over-the-top";
import { sectionOf } from "./section-roster";
import { armWith } from "./weapon-drops";
import { weaponProfile } from "./weapons";
import type { Command } from "./command";
import type { V3, Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";

export const ironTrooperRules = {
  // Drums to spare.
  reserve: 300,
  // The enemy's first comes this long into a battle, and the next this long after the last fell.
  first: 150 * 30,
  again: 200 * 30,
  // Never put on within this of a player. He is a man just come up, or if none has in this long, any man.
  clear: 16,
  wait: 15 * 30,
  // He stops this near the man he is after and stands there firing.
  stand: 9,
  // A player this near is worth leaving the flags for.
  hunt: 45,
};
export type IronEvent = {
  type: "iron";
  // Put on; struck and held; shot away; killed in it.
  phase: "up" | "hit" | "broken" | "down";
  actor: number;
  team: Team;
  source?: number;
  at: V3;
};

export const ironOut = (g: Pick<Game, "players">, team: Team) => g.players.find((p) => p.team === team && armoured(p));
const gunOf = (faction: Soldier["faction"]) => (faction === "german" || faction === "ottoman" ? "MG 08/15" : "Lewis Mk I");

export function putOnPlate(g: Game, p: Soldier) {
  const id = gunOf(p.faction);
  armWith(g, p, {
    kind: "machineGun",
    id,
    ammo: weaponProfile({ weapon: "machineGun", weaponId: id }).magazine,
    reserve: ironTrooperRules.reserve,
    nextShot: 0,
    lastShotAt: -1000,
  });
  p.plate = ironRules.plate;
  p.hp = 100;
  p.crouched = p.prone = false;
  p.combatReaction = p.combatCover = null;
  p.path = [];
  p.nextThink = 0;
  g.emit({ type: "iron", phase: "up", actor: p.id, team: p.team, at: { x: p.x, y: p.y, z: p.z } });
}

const nextFor = new WeakMap<Game, number>();
/** The side with no player on it, when every player is on the other. */
function facing(g: Game): Team | undefined {
  const traits = mapTraits(g.map);
  if (!g.bots || g.map.mission || traits.practice || traits.testRange) return undefined;
  const sides = new Set(g.humanPlayerIds.map((id) => g.players[id]?.team).filter(Boolean));
  return sides.size === 1 ? (sides.has("blue") ? "red" : "blue") : undefined;
}

export function advanceIron(g: Game) {
  let out = false;
  const enemy = facing(g);
  for (const p of g.players) {
    if (!armoured(p)) continue;
    if (p.team === enemy) out = true;
    p.suppression = 0;
    if (g.tick % 30 === p.id % 30) p.marked = { tick: g.tick, team: p.team === "blue" ? "red" : "blue" };
  }
  // Hold the Line has its own time for them (src/hold-waves.ts).
  if (!enemy || g.phase !== "playing" || g.hold) return;
  if (out) nextFor.set(g, g.tick + ironTrooperRules.again);
  const due = nextFor.get(g) ?? ironTrooperRules.first;
  if (out || g.tick % 30 || g.tick < due) return;
  const players = g.humanPlayerIds.map((id) => g.players[id]).filter((p) => p && p.hp > 0);
  if (!players.length) return;
  const near = (q: Soldier) => Math.min(...players.map((p) => dist(p, q)));
  const man = g.players
    .filter(
      (q) =>
        q.team === enemy &&
        q.hp > 0 &&
        (g.tick < q.protectedUntil || g.tick > due + ironTrooperRules.wait) &&
        able(g, q) &&
        near(q) > ironTrooperRules.clear,
    )
    .sort((a, b) => near(a) - near(b))[0];
  if (man) putOnPlate(g, man);
}
const able = (g: Game, q: Soldier) =>
  !g.humanPlayerIds.includes(q.id) &&
  !q.downed &&
  q.assaultId === null &&
  q.tank === undefined &&
  q.sidecar === undefined &&
  q.mountedGun === undefined &&
  q.weapon !== "flamethrower" &&
  !sectionOf(g, q.id) &&
  !carriedFlag(g, q);

/** Where a bot in plate is going: for a player close by, else the nearest flag his side wants. */
export function ironPart(g: Game, p: Soldier): { goal: Vec; press: true; over: boolean } | undefined {
  if (!armoured(p)) return undefined;
  const nearest = <T extends Vec>(of: T[]) => of.sort((a, b) => dist(a, p) - dist(b, p))[0] as T | undefined;
  const man = nearest(
    g.humanPlayerIds.map((id) => g.players[id]).filter((q) => q && q.team !== p.team && q.hp > 0 && !q.downed && !q.aloft && !q.coat),
  );
  const flag =
    g.scoring === "eliminations" || g.scoring === "ctf"
      ? undefined
      : nearest(g.sectors.filter((s) => s.owner !== p.team && objectiveOpen(g, s)));
  const after = man && (!flag || dist(man, p) < ironTrooperRules.hunt) ? man : undefined;
  const goal = after ?? flag;
  if (!goal || (after && p.target >= 0 && dist(after, p) < ironTrooperRules.stand))
    return { goal: { x: p.x, y: p.y, z: p.z }, press: true, over: false };
  const to = { x: goal.x, y: goal.y, z: goal.z };
  if (routesJoin(p, [to], g.map) !== false) return { goal: to, press: true, over: false };
  return { ...crossingTo(g.map, p, to), press: true };
}

export function ironBotCommand(g: Game, p: Soldier, decide: () => Command): Command {
  const c = decide(),
    part = ironPart(g, p);
  if (part?.over && p.target < 0) {
    crossOpenGround(g, p, c, part.goal);
    p.mode = "Coming on in plate";
  }
  return c;
}
