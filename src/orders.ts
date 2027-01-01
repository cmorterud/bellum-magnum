// Changing Orders: one match whose objective changes as it goes, the way
// Killzone 2's Warzone did (Cody, 2026-12-25). The battlefield lays out a list
// of orders (MapDefinition.ordersLayout) in three kinds: hold a flag longer
// than the enemy, raid his gun and blow it up, or defend a position until the
// clock runs down. The two sides fight them one after another on the same
// field, with a short pause between them to run to the next place, and the
// first side to win most of them wins the match.
//
// Each order is fought at one flag. Every flag system (rings, labels, squads,
// the commander) asks objectiveOpen() in src/offensive.ts which flags are in
// play, and that asks this. A gun can't be captured: a man lays a charge at it
// and the other side has until the fuse burns down to pull it out.
import type { Command } from "./command";
import type { ExplosionProfile } from "./destruction";
import { flagOccupant } from "./domination";
import { groundHeight, type MapDefinition, type PhaseSpawn } from "./map";
import { type SiegeGun, siegeGunBoxes } from "./siege-guns";
import type { Sector, Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";

export type OrderKind = "hold" | "raid" | "defend";
/** Where an order is fought, and where each side comes back while it is. */
export interface OrderSite {
  flag: string;
  spawn: Record<Team, PhaseSpawn>;
}
export type OrderPlan =
  | { kind: "hold"; site: OrderSite }
  // Each side's gun: whoever raids goes for the other's.
  | { kind: "raid"; sites: Record<Team, OrderSite> }
  // Fought by the gun raided just before, so nobody has the whole field to
  // cross: by whose gun, then who defends.
  | { kind: "defend"; sites: Record<Team, Record<Team, OrderSite>> };
export interface OrdersLayout {
  // Soldiers a side: everyone is after the same flag at once.
  teamSize: number;
  sectors: MapDefinition["sectors"];
  orders: OrderPlan[];
  // How long one man needs to take a flag here, when not as long as in other modes.
  captureTicks?: number;
  // Great guns set up for this mode besides the battlefield's own, and which
  // of them all (its own first) each raid's flag stands beside.
  siegeGuns: SiegeGun[];
  guns: Record<string, number>;
}

export const ordersRules = {
  // Between one order and the next: time to read it and run there.
  pauseTicks: 15 * 30,
  // How long each kind lasts at most.
  seconds: { hold: 160, raid: 130, defend: 110 },
  // A flag held this long in all wins a "hold".
  holdTicks: 65 * 30,
  // Level when the time is up, the next to pull ahead wins; this long at most.
  overtimeTicks: 60 * 30,
  // One man at the gun: to lay the charge, and to pull it out again.
  layTicks: 4 * 30,
  pullTicks: 4 * 30,
  fuseTicks: 20 * 30,
  // He may let go this long without starting again.
  graceTicks: 12,
};
// The charge under a gun: it kills round the gun and leaves the ground alone,
// as the wreck still stands on it.
export const gunChargeProfile: ExplosionProfile = {
  kind: "grenade",
  label: "Gun blown up",
  radius: 9,
  damage: 220,
  partialCover: true,
  structuralRadius: 0,
  structuralDamage: 0,
  craterRadius: 0,
  craterDepth: 0,
  terrainReach: 0,
};

export interface OrdersState {
  // The order being fought, or run to, from 0.
  index: number;
  kind: OrderKind;
  // Its flag, by index.
  flag: number;
  // Who attacks; nobody in particular in a "hold".
  attacker: Team | null;
  // Nothing can be won before the first tick; the second ends it.
  opensAt: number;
  deadline: number;
  // Ticks each side has held the flag.
  held: Record<Team, number>;
  // A man laying the charge or pulling it out: who, how far he is, and when he last worked.
  work?: { by: number; ticks: number; at: number };
  // The charge laid: by whom, and when it goes up.
  charge?: { by: number; at: number };
  // The side that raided the first gun: the other one raids the second.
  raider?: Team;
  // Who won each order so far.
  won: Team[];
  // Guns blown up, as MapDefinition.siegeGuns counts them, and when.
  blown: { gun: number; at: number }[];
}
export type OrdersEvent =
  | { type: "orders"; phase: "next"; index: number; kind: OrderKind; flag: string; attacker: Team | null }
  | { type: "orders"; phase: "open"; index: number }
  | { type: "orders"; phase: "won"; index: number; kind: OrderKind; flag: string; team: Team }
  | { type: "orders"; phase: "laid" | "pulled"; actor: number; team: Team; flag: string }
  | { type: "orders"; phase: "blown"; actor: number; team: Team; flag: string; at: { x: number; y: number; z: number } };

const other = (t: Team): Team => (t === "blue" ? "red" : "blue");
export const supportsOrders = (map: Pick<MapDefinition, "ordersLayout">) => !!map.ordersLayout;

/** The battlefield laid out for Changing Orders. `even` is its ground without the attack (dominationMap). */
export function ordersMap(even: MapDefinition): MapDefinition {
  const layout = even.ordersLayout;
  if (!layout) return even;
  return {
    ...even,
    scoring: "domination",
    sectors: layout.sectors,
    orders: layout,
    defaultTeamSize: layout.teamSize,
    homesHeld: true,
    captureTicks: layout.captureTicks ?? even.captureTicks,
    siegeGuns: [...(even.siegeGuns ?? []), ...layout.siegeGuns],
    boxes: [...even.boxes, ...siegeGunBoxes(layout.siegeGuns, even, even.siegeGuns?.length ?? 0)],
  };
}

/** Orders a side must win for the match. */
export const ordersToWin = (map: Pick<MapDefinition, "orders">) => Math.floor((map.orders?.orders.length ?? 0) / 2) + 1;
/** The longest a match can take: every order to its last second. */
export const ordersDuration = (map: Pick<MapDefinition, "orders">) =>
  map.orders!.orders.reduce(
    (sum, o) =>
      sum + ordersRules.pauseTicks + ordersRules.seconds[o.kind] * 30 + Math.max(ordersRules.overtimeTicks, ordersRules.fuseTicks),
    0,
  );

export const orderSite = (map: Pick<MapDefinition, "orders">, o: Pick<OrdersState, "index" | "attacker" | "raider">): OrderSite => {
  const plan = map.orders!.orders[o.index];
  if (plan.kind === "hold") return plan.site;
  const defender = other(o.attacker!);
  return plan.kind === "raid" ? plan.sites[defender] : plan.sites[other(o.raider!)][defender];
};
/** Where a side comes back while this order stands. */
export const orderSpawn = (g: Pick<Game, "map"> & { orders?: OrdersState }, team: Team) => orderSite(g.map, g.orders!).spawn[team];

// Who attacks: in the first raid whoever won the order before it, so a win is
// pressed home; then the side that lost it, while the winner keeps the ground;
// and in the second raid the side that has not raided yet.
function attackerOf(plan: OrderPlan, won: Team[], raider: Team | undefined): Team | null {
  if (plan.kind === "hold") return null;
  const last = won.at(-1) ?? "red";
  if (plan.kind === "defend") return other(last);
  return raider ? other(raider) : last;
}

const settle = (s: Sector, owner: Team | null) => {
  s.owner = owner;
  s.control = owner === "blue" ? 1 : owner === "red" ? -1 : 0;
  s.contested = false;
  s.capturers = 0;
};

type Field = Pick<Game, "map" | "sectors">;
/** The state an order opens in, after those `before` it. */
export function openOrder(g: Field, index: number, opensAt: number, before?: OrdersState): OrdersState {
  const plan = g.map.orders!.orders[index],
    won = before?.won ?? [],
    attacker = attackerOf(plan, won, before?.raider),
    first = before?.raider ?? (plan.kind === "raid" ? attacker! : undefined);
  const flag = g.sectors.findIndex((s) => s.id === orderSite(g.map, { index, attacker, raider: first }).flag);
  settle(g.sectors[flag], attacker && other(attacker));
  return {
    index,
    kind: plan.kind,
    flag,
    attacker,
    opensAt,
    deadline: opensAt + ordersRules.seconds[plan.kind] * 30,
    held: { blue: 0, red: 0 },
    ...(first ? { raider: first } : {}),
    won,
    blown: before?.blown ?? [],
  };
}

export function createOrders(g: Field): OrdersState | undefined {
  return g.map.orders && openOrder(g, 0, 1);
}
export function shiftOrders(o: OrdersState, ticks: number) {
  o.opensAt += ticks;
  o.deadline += ticks;
}

type Ordered = Pick<Game, "tick"> & { orders?: OrdersState };
/** Whether the order can be fought now, rather than run to. */
export const orderOn = (g: Ordered) => !!g.orders && g.tick >= g.orders.opensAt;
/** Whether men standing in the flag's ring take it: never a gun, and not before the order is on. */
export const orderCaptures = (g: Ordered) => orderOn(g) && g.orders!.kind !== "raid";

/** What a man could do to the gun where he stands: lay the charge, or pull it. */
export function gunWork(g: Game, p: Soldier): "lay" | "pull" | undefined {
  const o = g.orders;
  if (!o || o.kind !== "raid" || !orderOn(g) || !flagOccupant(g, p, g.sectors[o.flag]) || p.melee || p.mountedGun !== undefined)
    return undefined;
  if (p.team === o.attacker) return o.charge ? undefined : "lay";
  return o.charge ? "pull" : undefined;
}
/** A man holding Interact at the gun lays the charge or pulls it. Whether that is what he is busy with. */
export function workGun(g: Game, p: Soldier, c: Command): boolean {
  const o = g.orders,
    job = o && c.interact ? gunWork(g, p) : undefined;
  if (!o || !job) return false;
  const mine = o.work?.by === p.id && g.tick - o.work.at <= ordersRules.graceTicks;
  // One man at a time.
  if (!mine && o.work && g.tick - o.work.at <= ordersRules.graceTicks && g.players[o.work.by].hp > 0) return false;
  if (!mine) o.work = { by: p.id, ticks: 0, at: g.tick };
  o.work!.ticks++;
  o.work!.at = g.tick;
  c.x = c.z = 0;
  c.fire = c.aim = c.sprint = c.grenade = false;
  p.protectedUntil = 0;
  const flag = g.sectors[o.flag].id;
  if (o.work!.ticks < (job === "lay" ? ordersRules.layTicks : ordersRules.pullTicks)) return true;
  o.work = undefined;
  if (job === "lay") o.charge = { by: p.id, at: g.tick + ordersRules.fuseTicks };
  else {
    o.charge = undefined;
    p.captures++;
  }
  g.emit({ type: "orders", phase: job === "lay" ? "laid" : "pulled", actor: p.id, team: p.team, flag });
  return true;
}

function blowGun(g: Game, o: OrdersState) {
  const flag = g.sectors[o.flag],
    n = g.map.orders!.guns[flag.id],
    gun = g.map.siegeGuns![n],
    by = g.players[o.charge!.by];
  const at = { x: gun.x, y: groundHeight(gun.x, gun.z, g.map) + 1.6, z: gun.z };
  o.blown.push({ gun: n, at: g.tick });
  o.charge = undefined;
  by.captures++;
  // From over the gun: its own bulk must not shield the men round it.
  g.explode({ ...at, y: at.y + 3 }, by.id, o.attacker, gunChargeProfile);
  g.emit({ type: "orders", phase: "blown", actor: by.id, team: o.attacker!, flag: flag.id, at });
}

/** Men of each side near the flag, the last word on an order nobody could win. */
function nearer(g: Game, o: OrdersState): Team {
  const s = g.sectors[o.flag];
  const near = (team: Team) =>
    g.players.reduce((n, p) => n + (p.team === team && p.hp > 0 ? 1 / (10 + Math.hypot(p.x - s.x, p.z - s.z)) : 0), 0);
  return near("blue") >= near("red") ? "blue" : "red";
}

// Who has just won the order, if anyone.
function decide(g: Game, o: OrdersState): Team | undefined {
  const s = g.sectors[o.flag],
    late = g.tick >= o.deadline;
  if (o.kind === "hold") {
    if (s.owner && !s.contested) o.held[s.owner]++;
    if (s.owner && o.held[s.owner] >= ordersRules.holdTicks) return s.owner;
    if (!late) return undefined;
    if (o.held.blue !== o.held.red) return o.held.blue > o.held.red ? "blue" : "red";
    return g.tick >= o.deadline + ordersRules.overtimeTicks ? nearer(g, o) : undefined;
  }
  if (o.kind === "defend") return s.owner === o.attacker ? o.attacker! : late ? other(o.attacker!) : undefined;
  if (o.charge) {
    if (g.tick < o.charge.at) return undefined;
    blowGun(g, o);
    return o.attacker!;
  }
  // A charge laid in the last seconds still burns down.
  return late ? other(o.attacker!) : undefined;
}

/** Runs once a tick after flag capture; returns the winner once one side has won enough orders. */
export function advanceOrders(g: Game): Team | undefined {
  const o = g.orders;
  if (!o || g.phase !== "playing") return undefined;
  if (g.tick === o.opensAt) g.emit({ type: "orders", phase: "open", index: o.index });
  if (!orderOn(g)) return undefined;
  const team = decide(g, o);
  if (!team) return undefined;
  const flag = g.sectors[o.flag];
  settle(flag, team);
  o.won.push(team);
  g.scores[team]++;
  g.emit({ type: "orders", phase: "won", index: o.index, kind: o.kind, flag: flag.id, team });
  if (g.scores[team] >= ordersToWin(g.map)) return team;
  const next = (g.orders = openOrder(g, o.index + 1, g.tick + ordersRules.pauseTicks, o));
  g.emit({ type: "orders", phase: "next", index: next.index, kind: next.kind, flag: g.sectors[next.flag].id, attacker: next.attacker });
  return undefined;
}
