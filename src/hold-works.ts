// What players build in Hold the Line (src/hold-line.ts) between waves: wire,
// sandbags, a machine gun, a mortar and an aid post, paid for out of each
// player's own stores.
//
// Each is a thing the game already has. Sandbags and the aid post are cover
// laid down mid-battle, as a sniper's plate is (src/loophole-plate.ts); wire
// is a length of belt (MapDefinition.wireBelts); the guns are emplacements
// (src/emplacements.ts) belonging to no soldier, which anyone on the side may
// man and a bot does when nobody else will (src/hold-men.ts). Shells and
// grenades break them all as they break anything else.
import { addDestructible, layWire, type CoverShape, type DestructionChange } from "./destruction";
import { siteTrouble, supply, emplacementRules, type Emplacement, type EmplacementPose } from "./emplacements";
import { ammoBoxRules, topUp } from "./ammo-box";
import { emplacedGunName, factionFor } from "./loadouts";
import { bodyBlocked, dist, groundHeight, supportHeight, type Box } from "./map";
import { mortarMap } from "./mortar";
import { mortarFor, mortarRules } from "./mortar-stats";
import { soldierHealth } from "./weapon-stats";
import type { V3 } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

export const workKinds = ["sandbags", "wire", "machineGun", "mortar", "aidPost"] as const;
export type WorkKind = (typeof workKinds)[number];
export type WorkOrder = { kind: WorkKind; x: number; z: number; yaw: number };
export interface Work extends V3 {
  id: number;
  kind: WorkKind;
  yaw: number;
  by: number;
  // Which line it was built on (OffensiveState.phase).
  line: number;
}

export const workRules = {
  cost: { sandbags: 10, wire: 15, machineGun: 45, mortar: 55, aidPost: 40 } satisfies Record<WorkKind, number>,
  // Stores to start with, and brought up after each wave. More players share
  // more between them, but each has less than one alone.
  start: 90,
  perWave: 60,
  // How much more there is in all for each player after the first.
  perPlayer: 0.4,
  // How far off a player can build, and how near his own feet.
  reach: 7,
  near: 1.6,
  // A wall of sandbags: along it, through it, and low enough to fire over
  // crouched. It takes about four rifle grenades or one shell.
  wall: { length: 3, thickness: 0.6, height: 0.95, hp: 260 },
  // A length of wire, across the attack.
  wire: { w: 3, d: 4 },
  // The aid post's crates, how far it reaches, and what it gives.
  aid: { w: 1.1, d: 1.1, h: 0.8, hp: 140, reach: 6, healTicks: 6, quietTicks: 3 * 30 },
  // Dead defenders come back this much sooner while the line has one standing.
  aidRespawn: 0.55,
  // Ammunition belts beside a built machine gun, over what a gunner carries;
  // everything is filled again after each wave.
  belts: 2,
  mortarBombs: 14,
  // The ground under it may rise or fall this much; bags are packed up to level.
  slope: 0.9,
  most: 60,
};
export type WorkEvent = { type: "work"; actor: number; kind: WorkKind; at: V3 };

// Emplacements.get keys of built guns: clear of every soldier's id, the
// field guns' (-1, -2...) and the maps' nests' (-100 and below).
export const workOwner = (index: number) => -20 - index;
export const isWorkGun = (gun: Pick<Emplacement, "owner">) => gun.owner <= -20 && gun.owner > -100;
export const isAidPost = (b: Pick<Box, "id">) => !!b.id?.startsWith("aid-post-");
const boxId = (w: Pick<Work, "id" | "kind">) => `${w.kind === "aidPost" ? "aid-post" : "work"}-${w.id}`;

export const canBuild = (g: Game, kind: WorkKind) => kind !== "mortar" || mortarMap(g.map);

/** Stores a player has at the start, or is brought after a wave. */
export const storesShare = (total: number, players: number) =>
  Math.round((total * (1 + workRules.perPlayer * (Math.max(1, players) - 1))) / Math.max(1, players) / 5) * 5;
export const storesOf = (g: Game, id: number) => g.hold?.stores[id] ?? 0;
/** Everybody's share, once a wave is beaten; a newcomer gets his as he joins. */
export function bringStores(g: Game, total: number) {
  const h = g.hold!;
  for (const id of g.humanPlayerIds) h.stores[id] = (h.stores[id] ?? 0) + storesShare(total, g.humanPlayerIds.length);
}

export type WorkSite = V3 & { kind: WorkKind; yaw: number; pose?: EmplacementPose; w: number; d: number; packed?: number; reason?: string };
/** Where a work would stand, square to the map where it is cover, and why it can't. */
export function workSite(g: Game, p: Soldier, order: WorkOrder): WorkSite {
  const { kind } = order;
  const quarter = Math.round(order.yaw / (Math.PI / 2)),
    acrossX = quarter % 2 === 0;
  const { wall, aid, wire } = workRules;
  const [w, d] =
    kind === "wire"
      ? [wire.w, wire.d]
      : kind === "sandbags"
        ? acrossX
          ? [wall.length, wall.thickness]
          : [wall.thickness, wall.length]
        : kind === "aidPost"
          ? [aid.w, aid.d]
          : [1, 1];
  const x = order.x,
    z = order.z,
    y = supportHeight(x, z, g.map, p.y + 1.2);
  const site: WorkSite = { kind, x, y, z, w, d, yaw: order.yaw };
  const h = g.hold,
    no = (reason: string): WorkSite => ({ ...site, reason });
  if (kind === "machineGun" || kind === "mortar") {
    const at = { x, y, z },
      back = kind === "mortar" ? mortarRules.operatorOffset : emplacementRules.operatorOffset,
      seat = { x: x - Math.sin(order.yaw) * back, y, z: z + Math.cos(order.yaw) * back };
    seat.y = supportHeight(seat.x, seat.z, g.map, y + 0.18);
    site.pose = { at, seat, baseYaw: order.yaw };
  }
  if (!h || h.phase !== "build") return no("Build between waves");
  if (p.hp <= 0 || p.downed || p.tank !== undefined || p.mountedGun !== undefined) return no("Not now");
  if (!canBuild(g, kind)) return no("None to be had here");
  if (storesOf(g, p.id) < workRules.cost[kind]) return no("Not enough stores");
  if (h.works.length >= workRules.most) return no("The line is full");
  const away = dist(p, site);
  if (away > workRules.reach + 0.5) return no("Too far off");
  if (Math.abs(y - p.y) > 2.2) return no("Out of reach");
  if (Math.abs(x) > g.map.width / 2 - 6 || Math.abs(z) > g.map.depth / 2 - 6) return no("Outside the lines");
  if (site.pose) {
    const reason = siteTrouble(g, site.pose, kind === "mortar");
    return reason ? no(reason) : site;
  }
  // Nobody is walled in: clear of every man.
  if (
    kind !== "wire" &&
    g.players.some((q) => q.hp > 0 && Math.abs(q.x - x) < w / 2 + 0.45 && Math.abs(q.z - z) < d / 2 + 0.45 && Math.abs(q.y - y) < 1.5)
  )
    return no("A man is in the way");
  if (kind === "wire") {
    if (
      g.map.wireBelts?.some(
        (b) => !g.map.destruction?.wire?.[b.id] && Math.abs(b.x - x) < (b.w + w) / 2 - 0.4 && Math.abs(b.z - z) < (b.d + d) / 2 - 0.4,
      )
    )
      return no("Wired already");
    return site;
  }
  const spots = [-1, 0, 1].flatMap((a) =>
    [-1, 1].map((b) => ({ x: x + (w > d ? a : b) * (w / 2 - 0.1), z: z + (w > d ? b : a) * (d / 2 - 0.1) })),
  );
  const heights = spots.map((q) => groundHeight(q.x, q.z, g.map));
  if (Math.max(...heights) - Math.min(...heights) > workRules.slope || Math.abs(heights[0] - y) > 0.9) return no("Find level ground");
  site.y = Math.min(...heights) - 0.02;
  site.packed = (Math.max(...heights) - Math.min(...heights)) * 0.7;
  if (spots.some((q) => bodyBlocked(q.x, q.z, y, 0.12, g.map, 0.8))) return no("Something is in the way");
  return site;
}

function layCover(g: Game, w: Work, box: Box, maxHp: number): DestructionChange {
  const state = g.map.destruction!;
  addDestructible(state, { id: box.id!, original: { ...box }, hp: maxHp, maxHp, stage: 0, lining: false });
  g.map.boxes.push({ ...box });
  const shape: CoverShape = { id: box.id!, kind: box.kind, x: box.x, z: box.z, w: box.w, d: box.d, h: box.h, baseY: box.baseY, maxHp };
  state.revision++;
  return {
    revision: state.revision,
    kind: "work",
    at: { x: w.x, y: w.y, z: w.z },
    crater: null,
    terrain: [],
    objects: [{ id: box.id!, hp: maxHp, stage: 0 }],
    patches: [],
    shapes: [shape],
  };
}

/** A player builds something. Whether he did. */
export function build(g: Game, p: Soldier, order: WorkOrder): boolean {
  const h = g.hold;
  if (!h) return false;
  const site = workSite(g, p, order);
  if (site.reason) return false;
  const { kind, x, y, z, w, d } = site;
  h.stores[p.id] -= workRules.cost[kind];
  const work: Work = { id: h.built++, kind, x, y, z, yaw: order.yaw, by: p.id, line: g.offensive!.phase };
  h.works.push(work);
  if (site.pose) {
    const mortar = kind === "mortar",
      faction = factionFor(g.map, p.team);
    const weaponId = mortar ? mortarFor(faction).name : emplacedGunName(faction, g.map.era);
    g.emplacements.set(workOwner(work.id), {
      ...site.pose,
      owner: workOwner(work.id),
      team: p.team,
      weaponId,
      hp: emplacementRules.durability * 1.6,
      readyAt: g.tick + emplacementRules.setupTicks,
      yaw: site.pose.baseYaw,
      pitch: 0,
      ...stock(weaponId, mortar),
      reloadAt: 0,
      nextShot: g.tick,
      lastShotAt: -1000,
      barrel: { heat: 0, overheated: false },
      ...(mortar ? { mortar: { range: mortarRules.startRange, bloom: mortarRules.bloomMax } } : {}),
    });
  } else if (kind === "wire") {
    const laid = [{ id: boxId(work), team: p.team, x, z, w, d }],
      state = g.map.destruction!;
    layWire(g.map, laid);
    state.revision++;
    g.applyDestruction(p.id, {
      revision: state.revision,
      kind: "work",
      geometry: false,
      at: { x, y, z },
      crater: null,
      terrain: [],
      objects: [],
      patches: [],
      laid,
    });
  } else {
    const { wall, aid } = workRules;
    const box: Box = {
      id: boxId(work),
      kind: kind === "aidPost" ? "wood" : "sandbag",
      x,
      z,
      w,
      d,
      h: (kind === "aidPost" ? aid.h : wall.height) + (site.packed ?? 0),
      baseY: y,
    };
    g.applyDestruction(p.id, layCover(g, work, box, kind === "aidPost" ? aid.hp : wall.hp));
  }
  g.emit({ type: "work", actor: p.id, kind, at: { x, y, z } });
  return true;
}
function stock(weaponId: string, mortar: boolean) {
  const s = supply(weaponId, mortar);
  return mortar ? { ammo: workRules.mortarBombs, reserve: 0 } : { ...s, reserve: s.reserve * workRules.belts };
}

/** Whether a work still stands. */
export function workStands(g: Game, w: Work) {
  if (w.kind === "wire") return !g.map.destruction?.wire?.[boxId(w)];
  if (w.kind === "machineGun" || w.kind === "mortar") return g.emplacements.has(workOwner(w.id));
  return (g.map.destruction?.objects[boxId(w)]?.stage ?? 2) < 2;
}
/** After a wave: what is gone is struck off, and the guns left are filled. */
export function refitWorks(g: Game) {
  const h = g.hold!;
  h.works = h.works.filter((w) => workStands(g, w));
  for (const gun of g.emplacements.values())
    if (isWorkGun(gun)) Object.assign(gun, stock(gun.weaponId, !!gun.mortar), { hp: emplacementRules.durability * 1.6 });
}
/** The line is lost: its guns are left where they stand, spiked. */
export function abandonGuns(g: Game, line: number) {
  for (const w of g.hold!.works) {
    const gun = w.line <= line ? g.emplacements.get(workOwner(w.id)) : undefined;
    if (!gun || gun.operator !== undefined) continue;
    g.emplacements.delete(gun.owner);
    g.emit({ type: "emplacement", actor: gun.owner, phase: "destroy", owner: gun.owner });
  }
}

const posts = (g: Game) => (g.hold?.works ?? []).filter((w) => w.kind === "aidPost" && w.line === g.offensive!.phase && workStands(g, w));
export const aidPostStands = (g: Game) => posts(g).length > 0;
/** The aid post near him that is looking after him now. */
export function aidPostNear(g: Game, p: Soldier): Work | undefined {
  return posts(g).find((w) => dist(w, p) < workRules.aid.reach && Math.abs(w.y - p.y) < 2);
}
/** Runs once a tick: aid posts dress wounds and hand out rounds. */
export function advanceWorks(g: Game) {
  const h = g.hold;
  if (!h?.works.length || g.tick % workRules.aid.healTicks) return;
  if (!aidPostStands(g)) return;
  for (const p of g.players) {
    if (p.team !== g.offensive!.defender || p.hp <= 0 || p.downed) continue;
    const post = aidPostNear(g, p);
    if (!post) continue;
    if (p.hp < soldierHealth && (!p.lastHit || g.tick - p.lastHit.tick > workRules.aid.quietTicks))
      p.hp = Math.min(soldierHealth, p.hp + 1);
    if (g.tick % ammoBoxRules.everyTicks || p.weapon === "flamethrower") continue;
    const { rounds, grenade } = topUp(g, p);
    if (rounds || grenade) g.emit({ type: "resupplied", actor: p.id, by: post.by, rounds, grenade });
  }
}
