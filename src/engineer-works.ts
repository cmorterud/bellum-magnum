// What an engineer puts up in an ordinary battle (the sapper class,
// src/soldier-classes.ts): sandbags to fire over and wire to close a gap, out
// of a small supply each life that a gunner's ammunition box tops up. He has to
// stand still while he works. His side has only so many of each: past that
// its oldest comes down as the new one goes up. Hold the Line has its own
// stores and more to spend them on (src/hold-works.ts).
//
// Wire also cuts whoever pushes through the enemy's: enough to look for a way
// round, never enough to kill. A length cut by hand is a gap the whole side
// sees on its map and its bots make for (src/wire-cost.ts), and pays the man
// who cut it as others use it.
import { masteryOffered, suppliesCarried } from "./class-mastery";
import type { Command } from "./command";
import { crushWire, setCoverDamage } from "./destruction";
import { coverTrouble, facesZ, outOfReach, putCover, putWire, sandbagWall, siteRules, type Site, wiredAlready } from "./field-works";
import { build as buildHold, type WorkKind, type WorkOrder } from "./hold-works";
import { bodyBlocked, dist, enemyWire, groundHeight, type MapDefinition, supportHeight } from "./map";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { swimming } from "./swimming";
import { earnValour } from "./valour";

export const engineerKinds = ["sandbags", "wire"] as const satisfies readonly WorkKind[];
export type EngineerKind = (typeof engineerKinds)[number];
export const isEngineerKind = (kind: WorkKind): kind is EngineerKind => (engineerKinds as readonly WorkKind[]).includes(kind);

export const engineerRules = {
  cost: { sandbags: 1, wire: 2 } satisfies Record<EngineerKind, number>,
  // How long each takes, standing still.
  ticks: { sandbags: 2 * 30, wire: 3 * 30 } satisfies Record<EngineerKind, number>,
  // How many of each a side has standing.
  most: { sandbags: 10, wire: 8 } satisfies Record<EngineerKind, number>,
  // Clear of where either side comes back, and of the flag itself.
  spawnClear: 22,
  flagClear: 4,
  // Room for a man to walk past at one end of a wall at least.
  past: 0.7,
};
export const wireCutRules = {
  // Every fifth of a second he moves in it. Three metres at 1.8 m/s take a quarter of his health.
  everyTicks: 6,
  damage: 3,
  // It never takes him below this.
  floor: 25,
  // How many friends going through a gap pay the man who cut it.
  paid: 5,
};

/** Whether engineers build on this map at all: missions and training hand out their own work, and an airship has no ground. */
export const worksOffered = (map: MapDefinition) => masteryOffered(map) && !map.sky;
export const buildsHere = (g: Pick<Game, "map" | "hold">, p: Soldier) =>
  !g.hold && (suppliesCarried(p) > 0 || !!g.map.horde) && worksOffered(g.map);
export const suppliesOf = (p: Pick<Soldier, "supplies">) => p.supplies ?? 0;

interface Standing {
  id: string;
  kind: EngineerKind;
  team: "blue" | "red";
  bot: boolean;
}
// Kept beside the battle: only the side that runs it needs to know whose is whose.
const battles = new WeakMap<
  Game,
  { made: number; mended: Set<string>; standing: Standing[]; used: Map<string, Set<number>>; cutBy: Map<string, number> }
>();
function battleOf(g: Game) {
  let b = battles.get(g);
  if (!b) battles.set(g, (b = { made: 0, mended: new Set(), standing: [], used: new Map(), cutBy: new Map() }));
  return b;
}

export type EngineerSite = Site & { kind: WorkKind; yaw: number; reason?: string };
/** Where he would put it, square to the map, and why he can't. */
export function engineerSite(g: Game, p: Soldier, order: WorkOrder): EngineerSite {
  const { kind, x, z, yaw } = order,
    { wall, wire } = siteRules,
    along = facesZ(yaw),
    [through, across] = kind === "wire" ? [wire.w, wire.d] : [wall.thickness, wall.length];
  const site: EngineerSite = {
    kind,
    yaw,
    x,
    z,
    y: supportHeight(x, z, g.map, p.y + 1.2),
    w: along ? across : through,
    d: along ? through : across,
  };
  const no = (reason: string): EngineerSite => ({ ...site, reason });
  if (!buildsHere(g, p) || !isEngineerKind(kind)) return no("Not here");
  if (p.hp <= 0 || p.downed || p.tank !== undefined || p.mountedGun !== undefined || p.sidecar !== undefined || p.carrying)
    return no("Not now");
  if (suppliesOf(p) < engineerRules.cost[kind]) return no("Not enough supplies");
  const far = outOfReach(g, p, site);
  if (far) return no(far);
  if (!g.map.horde && (["blue", "red"] as const).some((team) => dist(g.map.spawn[team], site) < engineerRules.spawnClear))
    return no("Too close to a spawn");
  if (g.sectors.some((s) => dist(s, site) < engineerRules.flagClear)) return no("Too close to the flag");
  if (swimming(g.map, { ...p, x, z, y: groundHeight(x, z, g.map) })) return no("Not in the water");
  const trouble = kind === "wire" ? wireTrouble(g, site) : (coverTrouble(g, site) ?? wallTrouble(g, site));
  return trouble ? no(trouble) : site;
}
function wireTrouble(g: Game, site: Site): string | undefined {
  const { x, z, w, d } = site;
  if (wiredAlready(g, site)) return "Wired already";
  // On the ground, not a floor over it, and not through a wall.
  if (Math.abs(groundHeight(x, z, g.map) - site.y) > 0.3) return "Find open ground";
  for (const a of [-1, 0, 1])
    for (const b of [-1, 0, 1]) {
      const at = { x: x + a * (w / 2 - 0.4), z: z + b * (d / 2 - 0.4) },
        y = groundHeight(at.x, at.z, g.map);
      if (Math.abs(y - site.y) > siteRules.slope) return "Find level ground";
      if (bodyBlocked(at.x, at.z, y, 0.2, g.map, 0.8)) return "Something is in the way";
    }
}
/** A wall that would leave no way past at either end shuts the way for good: bots don't climb it. */
function wallTrouble(g: Game, { x, y, z, w, d }: Site): string | undefined {
  const open = [-1, 1].some((end) => {
    const at = w > d ? { x: x + end * (w / 2 + engineerRules.past), z } : { x, z: z + end * (d / 2 + engineerRules.past) },
      ground = groundHeight(at.x, at.z, g.map);
    return Math.abs(ground - y) < 0.6 && !bodyBlocked(at.x, at.z, ground, 0.5, g.map);
  });
  return open ? undefined : "Leave a way past";
}

/** Begins it, if it can stand there. */
function begin(g: Game, p: Soldier, order: WorkOrder) {
  if (p.working || p.mantle || p.hop || p.fall || p.melee || engineerSite(g, p, order).reason) return;
  const { kind, x, z, yaw } = order;
  p.working = { kind: kind as EngineerKind, x, z, yaw, ticks: 0 };
}
/** A step, a shot or anything else his hands are wanted for breaks it off. */
function carryOn(g: Game, p: Soldier, c: Command) {
  const work = p.working!;
  if (Math.hypot(c.x, c.z) > 0.1 || c.fire || c.grenade || c.smoke || c.interact || c.reload || p.melee || p.hop || p.fall || p.mantle) {
    p.working = undefined;
    return;
  }
  if (++work.ticks < engineerRules.ticks[work.kind]) return;
  p.working = undefined;
  const site = engineerSite(g, p, work);
  if (site.reason) return;
  const b = battleOf(g),
    { kind } = work,
    id = `engineer-${b.made++}`;
  p.supplies = suppliesOf(p) - engineerRules.cost[kind];
  makeRoom(g, p, kind);
  b.standing.push({ id, kind, team: p.team, bot: !g.humanPlayerIds.includes(p.id) });
  if (kind === "wire") putWire(g, p.id, site, { id, team: p.team, x: site.x, z: site.z, w: site.w, d: site.d });
  else putCover(g, p.id, site, sandbagWall(id, site), siteRules.wall.hp);
  g.emit({ type: "work", actor: p.id, kind, at: { x: site.x, y: site.y, z: site.z } });
}
/** The name of the wall that takes a broken one's place (src/repair.ts). One an engineer built still counts for his side. */
export function moveIn(g: Game, p: Soldier, was: string): string {
  const b = battleOf(g),
    id = `mended-${b.made++}`,
    built = was.startsWith("engineer-") || b.mended.has(was);
  if (built) {
    b.standing = b.standing.filter((w) => w.id !== was);
    makeRoom(g, p, "sandbags");
    b.standing.push({ id, kind: "sandbags", team: p.team, bot: !g.humanPlayerIds.includes(p.id) });
    b.mended.add(id);
  }
  return id;
}
const stands = (g: Game, w: Standing) =>
  w.kind === "wire" ? !g.map.destruction!.wire?.[w.id] : (g.map.destruction!.objects[w.id]?.stage ?? 2) < 2;
/** The works of a side that stand now. */
export function worksStanding(g: Game, team: "blue" | "red", kind: EngineerKind) {
  const b = battleOf(g);
  b.standing = b.standing.filter((w) => stands(g, w));
  return b.standing.filter((w) => w.team === team && w.kind === kind);
}
// The oldest makes room: a bot's before a player's.
function makeRoom(g: Game, p: Soldier, kind: EngineerKind) {
  const ours = worksStanding(g, p.team, kind);
  if (ours.length < engineerRules.most[kind]) return;
  const old = ours.find((w) => w.bot) ?? ours[0],
    state = g.map.destruction!;
  if (kind === "wire") {
    const at = g.map.wireBelts!.find((b) => b.id === old.id)!,
      change = crushWire(g.map, [old.id], { x: at.x, y: groundHeight(at.x, at.z, g.map), z: at.z });
    if (change) g.applyDestruction(p.id, change);
    return;
  }
  const object = state.objects[old.id],
    gone = { id: old.id, hp: 0, stage: 2 },
    { x, z, baseY = 0 } = object.original;
  setCoverDamage(g.map, object, gone);
  g.applyDestruction(p.id, {
    revision: ++state.revision,
    kind: "work",
    at: { x, y: baseY, z },
    crater: null,
    terrain: [],
    objects: [gone],
    patches: [],
  });
}

/** Remembers who cut a length by hand, for the friends who will use it. */
export const gapCut = (g: Game, p: Soldier, id: string) => void battleOf(g).cutBy.set(id, p.id);

/** Whether wire cuts here: not where there are no wounds, nor in a mission, which has its own dangers. */
export const wireHurts = (g: Pick<Game, "map" | "wounds">) => g.wounds && masteryOffered(g.map);

function crossWire(g: Game, p: Soldier) {
  if (g.tick % wireCutRules.everyTicks !== p.id % wireCutRules.everyTicks || !g.map.wireBelts || !wireHurts(g)) return;
  if (Math.hypot(p.vx, p.vz) < 0.3 || p.hop || p.mantle) return;
  if (p.hp > wireCutRules.floor && g.tick >= p.protectedUntil && !p.coat && enemyWire(p.x, p.z, g.map, p.team))
    p.hp = Math.max(wireCutRules.floor, p.hp - wireCutRules.damage);
  const gaps = g.map.destruction?.gaps;
  if (!gaps) return;
  for (const b of g.map.wireBelts) {
    if (gaps[b.id] !== p.team || Math.abs(p.x - b.x) > b.w / 2 || Math.abs(p.z - b.z) > b.d / 2) continue;
    const { cutBy, used } = battleOf(g),
      cutter = cutBy.get(b.id);
    if (cutter === undefined || cutter === p.id) return;
    let through = used.get(b.id);
    if (!through) used.set(b.id, (through = new Set()));
    if (through.size >= wireCutRules.paid || through.has(p.id)) return;
    through.add(p.id);
    if (g.players[cutter]?.team === p.team) earnValour(g, cutter, "gap");
    return;
  }
}

/** One soldier's tick at his works, and in anybody's wire. */
export function fieldWork(g: Game, p: Soldier, c: Command, player: boolean) {
  if (c.build && g.hold) {
    if (player) buildHold(g, p, c.build);
  } else if (c.build) begin(g, p, c.build);
  if (p.working && !c.build) carryOn(g, p, c);
  crossWire(g, p);
}
