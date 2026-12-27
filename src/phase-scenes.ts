// The scenes between phases of an attack (OffensivePlan.scenes): when a line
// falls, a few seconds show the men who took it, by name, and the attack rolls
// on. One of them can bring a landmark down: on the Spring Offensive the
// church tower and its leaning Virgin come down into the square as the village
// falls (Cody, 2026-12-25).
//
// While one plays nobody can be hurt and every man stands where he is, players
// and bots alike, and the attack's clocks wait, so it costs neither side
// anything. Everything a page needs to show it is in the scene itself and the
// tick: the cameras are src/phase-scene-shots.ts.
import { idle, type Command } from "./command";
import { scriptedHp } from "./destruction";
import type { V3 } from "./engine/vec";
import { layPieces } from "./lay-pieces";
import { holdLull } from "./lull";
import { bodyBlocked, dist, groundHeight, supportHeight, type Box, type MapDefinition } from "./map";
import { laneTaken } from "./offensive-lanes";
import type { OffensiveState } from "./offensive";
import type { Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";

export const sceneRules = {
  // Between the flag falling and the cut: its news is read, and every page hears of the scene in time.
  lead: 15,
  // The men who took it, then the ground they go on to.
  men: 66,
  onward: 54,
  // The landmark's shell strikes this long into its shot; its pieces land, and the dust hangs.
  strike: 16,
  drop: 58,
  settle: 46,
  // A scene this soon after the last is passed over.
  apart: 45 * 30,
  // Bots take this long to find their feet, so a player has his own eyes back first.
  botsWait: 12,
  // Men named, and how far from the flag they may stand.
  cast: 3,
  reach: 12,
};

export interface FallPlan {
  /** What comes down: every piece whose name starts with this. Nothing else brings it down first. */
  pieces: string;
  /** The piece that comes away first, on its own. */
  figure: string;
  /** The foot it topples about, and the way it falls. */
  foot: { x: number; z: number };
  toward: { x: number; z: number };
  /** Where the camera stands (y over the ground) and looks. */
  camera: V3;
  look: V3;
  /** What it leaves on the ground, and which of that is the figure. */
  leaves: Box[];
  lies: string;
}
export interface ScenePlan {
  /** It plays once all of these have fallen. */
  flags: string[];
  /** What has fallen, in a few words. */
  title: string;
  fall?: FallPlan;
}
export interface PhaseScene {
  /** Which of the plan's scenes. */
  plan: number;
  /** The flag it is shown at, by index, and the side that took it. */
  flag: number;
  team: Team;
  at: number;
  until: number;
  /** The men shown, by id: the first is in the middle of the picture. */
  cast: number[];
  /** The flag the attack goes on to. */
  next?: number;
  /** When the landmark's pieces land. */
  lands?: number;
}

type Staged = Pick<Game, "offensive" | "tick" | "phase">;
/** The scene on the screen at this tick, if any. */
export function sceneNow(g: Staged, tick = g.tick): PhaseScene | undefined {
  const s = g.offensive?.scene;
  return s && g.phase === "playing" && tick >= s.at && tick < s.until ? s : undefined;
}
/** Whether every man is held, and safe, this tick. */
export const sceneHolds = (g: Staged) => !!sceneNow(g);

export const scenePlan = (map: Pick<MapDefinition, "offensive">, s: Pick<PhaseScene, "plan">) => map.offensive!.scenes![s.plan];

const pieces = (map: MapDefinition, fall: FallPlan) =>
  Object.values(map.destruction!.objects).filter((o) => o.id.startsWith(fall.pieces) && o.stage < 2);

/** A landmark that has a scene of its own stands until then, whatever hits it. */
export function readyScenes(g: Game, wanted: boolean) {
  if (!g.offensive) return;
  // Hold the Line fights over the same ground without them.
  if (!wanted || g.map.hold) g.offensive.scenesDue = -1;
  else
    for (const plan of g.map.offensive?.scenes ?? []) if (plan.fall) for (const o of pieces(g.map, plan.fall)) o.hp = o.maxHp = scriptedHp;
}

/** Whether a man is to stand still, and what he does meanwhile. */
export function sceneCommand(g: Game, p: Soldier, input: Command | undefined): Command | undefined {
  const s = g.offensive?.scene;
  if (!s || g.tick < s.at) return undefined;
  const bot = !g.humanPlayerIds.includes(p.id);
  if (g.tick >= s.until + (bot ? sceneRules.botsWait : 0)) return undefined;
  // The men in the picture get to their feet.
  const shown = s.cast.includes(p.id) && g.tick < s.until;
  return {
    ...idle(),
    yaw: input?.yaw ?? p.yaw,
    pitch: shown ? 0 : (input?.pitch ?? p.pitch),
    crouch: p.crouched && !shown,
    prone: p.prone && !shown,
    firstPerson: input?.firstPerson ?? p.command.firstPerson,
  };
}

const onFoot = (p: Soldier) => p.hp > 0 && !p.downed && p.tank === undefined && p.sidecar === undefined && p.mountedGun === undefined;

/** The men of a side nearest a flag: a player first, then the best shot, and those beside him. */
export function sceneCast(g: Pick<Game, "players" | "humanPlayerIds" | "sectors">, flag: number, team: Team): number[] {
  const at = g.sectors[flag],
    near = g.players.filter((p) => p.team === team && onFoot(p) && dist(p, at) <= sceneRules.reach);
  const worth = (p: Soldier) => (g.humanPlayerIds.includes(p.id) ? 1000 : 0) + p.kills - dist(p, at) * 0.1;
  const lead = near.sort((a, b) => worth(b) - worth(a) || a.id - b.id)[0];
  if (!lead) return [];
  const beside = near.filter((p) => p !== lead).sort((a, b) => dist(a, lead) - dist(b, lead) || a.id - b.id);
  return [lead, ...beside.slice(0, sceneRules.cast - 1)].map((p) => p.id);
}

/** Sets a scene to play in a moment. */
export function callScene(g: Game, o: OffensiveState, plan: number, flag: number, next?: number) {
  const fall = g.map.offensive!.scenes![plan].fall,
    falls = !!fall && pieces(g.map, fall).some((o) => o.id === fall.figure),
    at = g.tick + sceneRules.lead,
    lands = at + sceneRules.men + sceneRules.strike + sceneRules.drop;
  o.scene = {
    plan,
    flag,
    team: o.attacker,
    at,
    until: falls ? lands + sceneRules.settle : at + sceneRules.men + sceneRules.onward,
    cast: sceneCast(g, flag, o.attacker),
    ...(next === undefined ? {} : { next }),
    ...(falls ? { lands } : {}),
  };
}

// The clocks of the attack wait while a scene plays.
function holdClocks(g: Game, o: OffensiveState, ticks: number) {
  o.deadline += ticks;
  g.duration += ticks;
  holdLull(g, ticks);
  for (const lane of o.lanes ?? []) if (lane.openUntil !== undefined) lane.openUntil += ticks;
  for (const p of g.players) {
    if (p.downed) p.downed.bleedUntil += ticks;
    // Nor do the fallen come back while the living stand still: that filled up the defence for nothing.
    if (p.hp <= 0) p.respawnAt += ticks;
  }
}

/** Runs once a tick, after the attack's flags are settled. */
export function advanceScenes(g: Game) {
  const o = g.offensive,
    plans = g.map.offensive?.scenes;
  if (!o || !plans || g.phase !== "playing") return;
  const s = o.scene;
  if (s && g.tick < s.until) {
    if (g.tick === s.at) {
      // Whoever was hit in the last half second is out of the picture.
      s.cast = sceneCast(g, s.flag, s.team);
      // Nobody left to show, and nothing to see.
      if (!s.cast.length && s.lands === undefined) s.until = s.at;
      holdClocks(g, o, s.until - s.at);
    }
    if (g.tick === s.lands) bringDown(g, plans[s.plan].fall!);
    return;
  }
  if (!o.lanes) return;
  for (const e of g.events) {
    if (e.type !== "offensive" || e.phase !== "taken" || e.next === null) continue;
    const taken = (id: string) =>
      laneTaken(
        o.lanes!,
        g.sectors.findIndex((q) => q.id === id),
      );
    const due = plans.flatMap((p, i) => ((o.scenesDue ?? 0) & (1 << i) || !p.flags.every(taken) ? [] : [i]));
    if (!due.length) continue;
    for (const i of due) o.scenesDue = (o.scenesDue ?? 0) | (1 << i);
    const best = due.find((i) => plans[i].fall) ?? due[0];
    // The great ones play whenever they come.
    if (!plans[best].fall && s && g.tick - s.until < sceneRules.apart) continue;
    const opens = e.lane?.opens;
    callScene(
      g,
      o,
      best,
      g.sectors.findIndex((q) => q.id === e.flags[0]),
      opens ? g.sectors.findIndex((q) => q.id === opens) : undefined,
    );
    return;
  }
}

/** Ends the scene now (a solo player's skip), whatever it was to bring down brought down. */
export function skipScene(g: Game) {
  const o = g.offensive,
    s = sceneNow(g);
  if (!o || !s) return;
  const tick = Math.ceil(g.tick),
    until = tick + 2;
  if (until >= s.until) return;
  if (s.lands !== undefined && s.lands > tick) s.lands = tick + 1;
  holdClocks(g, o, until - s.until);
  s.until = until;
}

function bringDown(g: Game, fall: FallPlan) {
  const ids = pieces(g.map, fall).map((o) => o.id),
    // Not on top of a tank.
    leaves = fall.leaves.filter((b) => !g.tanks.list.some((t) => dist(t, b) < 4.5 + Math.max(b.w, b.d) / 2)),
    at = { ...fall.foot, y: groundHeight(fall.foot.x, fall.foot.z, g.map) };
  const change = layPieces(g.map, ids, at, leaves);
  g.applyDestruction(-1, change);
  // Men it came down among are found standing beside it.
  const fresh = change.objects.filter((c) => c.stage === 0).map((c) => g.map.destruction!.objects[c.id].original);
  const under = (p: { x: number; z: number }) =>
    fresh.some((b) => Math.abs(p.x - b.x) < b.w / 2 + 0.45 && Math.abs(p.z - b.z) < b.d / 2 + 0.45);
  for (const p of g.players) {
    if (p.tank !== undefined || !under(p)) continue;
    const spot = clearSpot(g.map, p, under);
    if (!spot) continue;
    Object.assign(p, spot);
    p.mantle = p.hop = p.fall = null;
    p.path = [];
  }
}
function clearSpot(map: MapDefinition, p: V3, under: (at: { x: number; z: number }) => boolean): V3 | undefined {
  for (let r = 0.5; r <= 8; r += 0.5)
    for (let k = 0; k < 16; k++) {
      const x = p.x + Math.cos((k * Math.PI) / 8) * r,
        z = p.z + Math.sin((k * Math.PI) / 8) * r;
      if (under({ x, z })) continue;
      const y = supportHeight(x, z, map, groundHeight(x, z, map) + 0.05, 0.45);
      if (Math.abs(y - p.y) < 1.2 && !bodyBlocked(x, z, y, 0.45, map)) return { x, y, z };
    }
  return undefined;
}
