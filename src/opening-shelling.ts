// The opening shelling: while the match intro plays (src/match-intro.ts),
// the guns of both sides work over each other's lines, so the flight passes
// over a battlefield already under fire. A backdrop, not a weapon: every shell
// falls well clear of every soldier and tank, and of both spawn lines.
//
// Where the match stands to (src/stand-to.ts) both lines are shelled turn
// about until shortly before the count. Where zero hour holds the start
// (src/zero-hour.ts) the attacker's bombardment already falls on the
// defender's line, so only the defender's guns answer, on the attacker's line
// in front of the jump-off trench, and they fall silent before the whistle.
//
// Only where the map's stray shells fall (the ambient artillery): not on the
// Training Grounds, and not on the maps without artillery (Fort Vaux, where
// the shelling is heard as thumps on the roof, src/fort-siege.ts, and the
// Zeppelin raid, where the guns below fire up at the airships, src/flak.ts).
//
// Like zero hour, every shell is a pure function of the plan and its index
// (and where the soldiers stand), so presentation can read the next shells
// before they launch and the batteries fire in time (src/artillery-battery.ts).
import { beyondPlayArea, playArea } from "./map";
import type { Vec } from "./engine/vec";
import { launchShell } from "./artillery";
import { teamSpawn } from "./offensive";
import { spawnLineDistance } from "./spawn-front";
import { deadGround } from "./naval-gunfire";
import type { Game } from "./simulation";
import type { Team } from "./sim-types";

export const openingRules = {
  // The first launch, and how long before the stand to ends (or the whistle
  // blows) the guns fall silent: the last shells land before the count.
  start: 24,
  stopBefore: 75,
  // A shell this often, turn about between the lines; slower where only the
  // defender answers a zero hour bombardment.
  interval: 14,
  replyInterval: 22,
  // The band shelled: this far from a side's spawn line towards the enemy,
  // and this deep, never past the middle less `middle`.
  near: 30,
  depth: 22,
  middle: 8,
  // No shell falls this close to a soldier or a tank.
  clearance: 28,
};

export interface OpeningShelling {
  // The fire mission id each side's guns use.
  mission: Record<Team, number>;
  // The lines shelled, taken in turn by shell index.
  lines: Team[];
  interval: number;
  seed: number;
  // Shells handed to the simulation so far: the index of the next.
  fired: number;
  // The first shell's tick, when later than openingRules.start
  // (MapDefinition.offensive.zeroHour.quietSeconds).
  start?: number;
}

const other = (t: Team): Team => (t === "blue" ? "red" : "blue");

function unit(seed: number, k: number, salt: number) {
  let h = (seed ^ Math.imul(k + 1, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

type OpeningGame = Pick<Game, "map" | "offensive" | "artillery" | "seed" | "standTo" | "players" | "tanks" | "tick" | "phase">;

/** Set up with the match, once the stand to (or zero hour) is known. */
export function createOpeningShelling(g: Pick<Game, "map" | "offensive" | "artillery" | "seed" | "standTo">): OpeningShelling | undefined {
  if (!g.artillery.enabled || !g.artillery.ambient.enabled) return undefined;
  const zero = g.offensive?.zeroHour;
  if (!zero && g.standTo <= 0) return undefined;
  const lines: Team[] = zero ? [g.offensive!.attacker] : ["blue", "red"];
  return {
    mission: { blue: ++g.artillery.missionSequence, red: ++g.artillery.missionSequence },
    lines,
    interval: zero ? openingRules.replyInterval : openingRules.interval,
    seed: (g.seed ^ 0x0be41) >>> 0,
    fired: 0,
    ...(zero && g.map.offensive?.zeroHour?.quietSeconds
      ? { start: Math.max(openingRules.start, Math.round(g.map.offensive.zeroHour.quietSeconds * 30)) }
      : {}),
  };
}

/** The tick after which no more opening shells launch. */
export function openingEnd(g: Pick<Game, "offensive" | "standTo">) {
  const zero = g.offensive?.zeroHour;
  return (zero ? zero.at : g.standTo) - openingRules.stopBefore;
}

export const openingLaunchTick = (s: OpeningShelling, k: number) => (s.start ?? openingRules.start) + k * s.interval;

/**
 * Where opening shell k falls and whose guns fire it, or null where it would
 * fall near a soldier, a tank or a spawn line, outside the play area, in
 * ground the guns can't reach, or where the lines are too close to shell.
 */
export function openingTarget(g: OpeningGame, s: OpeningShelling, k: number): { target: Vec; team: Team } | null {
  const line = s.lines[k % s.lines.length],
    guns = other(line);
  const own = teamSpawn(g, line),
    enemy = teamSpawn(g, guns);
  const ax = enemy.x - own.x,
    az = enemy.z - own.z,
    apart = Math.hypot(ax, az);
  if (apart < 1) return null;
  const dx = ax / apart,
    dz = az / apart;
  // From the side's front: its spawn, or the man standing furthest forward
  // of it where a side spreads along its trench.
  const front = g.players.reduce((m, p) => (p.hp > 0 && p.team === line ? Math.max(m, (p.x - own.x) * dx + (p.z - own.z) * dz) : m), 0);
  const start = Math.max(openingRules.near, front + openingRules.clearance + 2);
  const far = Math.min(start + openingRules.depth, apart / 2 - openingRules.middle);
  if (far < start + 4) return null;
  const u = start + unit(s.seed, k, 1) * (far - start);
  const area = playArea(g.map),
    span = Math.abs(dz) * area.width + Math.abs(dx) * area.depth;
  const across = (unit(s.seed, k, 2) - 0.5) * Math.max(0, span - 16);
  const target = { x: own.x + dx * u - dz * across, z: own.z + dz * u + dx * across };
  if (beyondPlayArea(target.x, target.z, g.map) > -4) return null;
  for (const team of ["blue", "red"] as const)
    if (spawnLineDistance(g.map, team, target, teamSpawn(g, team)) < openingRules.near - 4) return null;
  const near = (p: { x: number; z: number }) => Math.hypot(p.x - target.x, p.z - target.z) < openingRules.clearance;
  if (g.players.some((p) => p.hp > 0 && near(p))) return null;
  if (g.tanks?.list.some((t) => t.state !== "wreck" && near(t))) return null;
  if (deadGround(g.map, guns, target)) return null;
  return { target, team: guns };
}

/** Shells due to launch within `ahead` ticks, for the batteries to fire. */
export function upcomingOpeningShells(g: OpeningGame, ahead: number) {
  const out: { key: string; team: Team; target: Vec; launch: number; index: number }[] = [];
  const s = g.artillery.opening;
  if (!s || g.phase !== "playing") return out;
  const end = openingEnd(g);
  for (let k = s.fired; openingLaunchTick(s, k) <= Math.min(end, g.tick + ahead); k++) {
    const shot = openingTarget(g, s, k);
    if (shot) out.push({ key: `o${s.mission.blue}.${k}`, ...shot, launch: openingLaunchTick(s, k), index: k });
  }
  return out;
}

/** Runs once a tick, standing to or not, before the artillery. */
export function advanceOpeningShelling(g: Game) {
  const s = g.artillery.opening;
  if (!s || g.phase !== "playing") return;
  const end = openingEnd(g);
  while (openingLaunchTick(s, s.fired) <= Math.min(end, g.tick)) {
    const shot = openingTarget(g, s, s.fired++);
    // Strays: their own heavy burst, and they hurt whoever is under them.
    if (shot) launchShell(g, shot.target, s.mission[shot.team], -1, shot.team, true);
  }
  if (g.tick > end) delete g.artillery.opening;
}
