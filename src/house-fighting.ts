import { bodyBlocked, dist, type MapDefinition } from "./map";
import type { Vec, V3 } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import { mapTraits } from "./map-traits";
import { withWire } from "./wire-cost";
import { dangerCost, squadContact, squadOf } from "./squads";

// How bots fight through a town (maps with the `houseToHouse` trait). Streets
// are where men are shot, so most of them walk a longer way through the houses
// and the yards; and when a squad finds an enemy in a house, a pair goes in
// after him room by room, behind the grenade the squad already throws
// (src/squads.ts stackAtDoor and grenadeCommand).

export const houseRules = {
  // One man in this many keeps to the street, to cover the rest.
  streetMan: 4,
  // Each metre of street costs him this much more than a metre indoors, and a yard this much.
  street: 1.6,
  yard: 0.35,
  // How hard a goal draws the search for a way to it (wayPull).
  pull: 2.5,
  // The alleys and back doors round a yard count with it, this much wider and deeper.
  round: { w: 10, d: 18 },
  // A pair clears a house; no more go in at once.
  clearing: 2,
  // How far from the house they may start.
  reach: 22,
  // A sighting older than this (ticks) sends nobody in.
  fresh: 210,
  // He asks again no sooner than this (ticks): a room may have no way in.
  ask: 75,
};

export const houseToHouse = (map: { id: string }) => !!mapTraits(map).houseToHouse;

// How open each metre of the town is: 0 under a roof, `yard` in a yard or an
// alley beside one, 1 in the street. Baked once a map.
const grids = new WeakMap<object, { columns: number; rows: number; open: Float32Array }>();
function openness(map: MapDefinition) {
  let grid = grids.get(map.terrain!);
  if (grid) return grid;
  const columns = map.width,
    rows = map.depth,
    open = new Float32Array(columns * rows).fill(1);
  const fill = (b: { x: number; z: number; w: number; d: number }, value: number) => {
    const x0 = Math.max(0, Math.ceil(b.x - b.w / 2 + columns / 2 - 0.5)),
      x1 = Math.min(columns, Math.ceil(b.x + b.w / 2 + columns / 2 - 0.5)),
      z0 = Math.max(0, Math.ceil(b.z - b.d / 2 + rows / 2 - 0.5)),
      z1 = Math.min(rows, Math.ceil(b.z + b.d / 2 + rows / 2 - 0.5));
    for (let z = z0; z < z1; z++) open.fill(value, z * columns + x0, z * columns + Math.max(x0, x1));
  };
  for (const y of map.yards ?? [])
    if (y.surface !== "paving") fill({ x: y.x, z: y.z, w: y.w + houseRules.round.w, d: y.d + houseRules.round.d }, houseRules.yard);
  for (const b of map.buildings ?? []) if (b.kit) fill(b, 0);
  grids.set(map.terrain!, (grid = { columns, rows, open }));
  return grid;
}
export function streetOpenness(map: MapDefinition, x: number, z: number) {
  const grid = openness(map),
    c = Math.max(0, Math.min(grid.columns - 1, Math.floor(x + grid.columns / 2))),
    r = Math.max(0, Math.min(grid.rows - 1, Math.floor(z + grid.rows / 2)));
  return grid.open[r * grid.columns + c];
}

/** What a soldier's way costs him beyond its length: danger, and in a town the open street. */
export const wayCost = (g: Game, p: Soldier) => withWire(g.map, p.team, openCost(g, p));
function openCost(g: Game, p: Soldier) {
  const danger = dangerCost(g, p.team);
  if (!houseToHouse(g.map) || p.teamIndex % houseRules.streetMan === 0) return danger;
  const street = (a: Vec, b: Vec) => dist(a, b) * houseRules.street * streetOpenness(g.map, (a.x + b.x) / 2, (a.z + b.z) / 2);
  return danger ? (a: Vec, b: Vec) => street(a, b) + danger(a, b) : street;
}

/**
 * How hard his goal draws a soldier's search for a way through a town
 * (searchGraph). Nearly every metre there costs him more than its length, so a
 * search for the very cheapest way opened four times the nodes it does on open
 * ground: a fifth of an online battle's work at Mons. This opens half as many, for
 * ways that cost him 1% more (1,400 ways out of two battles, 2026-12-29).
 */
export const wayPull = (map: { id: string }) => (houseToHouse(map) ? houseRules.pull : 1);

const asked = new WeakMap<Soldier, number>();
/** The house a soldier should clear now: where his squad last saw an enemy, if two men are not at it already. */
export function houseToClear(g: Game, p: Soldier): { building: string; at: V3 } | undefined {
  if (!houseToHouse(g.map) || p.weapon === "machineGun" || p.reloadAt) return;
  const contact = squadContact(g, p);
  if (!contact?.building || g.tick - contact.tick > houseRules.fresh || dist(p, contact) > houseRules.reach) return;
  const squad = squadOf(g, p),
    clearing = g.players.filter(
      (q) => q !== p && q.hp > 0 && q.team === p.team && q.villagePlan?.clears === contact.building && squadOf(g, q) === squad,
    );
  if (clearing.length >= houseRules.clearing || g.tick - (asked.get(p) ?? -Infinity) < houseRules.ask) return;
  asked.set(p, g.tick);
  return { building: contact.building, at: contact };
}

// The clear floor of each house: its own navigation points, wide enough to stand at.
const floors = new WeakMap<object, Map<string, Vec[]>>();
/** Where in the house to go: the clear floor nearest the enemy, on his storey. */
export function roomPost(g: Game, building: string, at: V3): Vec | undefined {
  const b = g.map.buildings?.find((b) => b.id === building);
  if (!b?.kit) return;
  let known = floors.get(g.map.buildings!);
  if (!known) floors.set(g.map.buildings!, (known = new Map()));
  let floor = known.get(building);
  if (!floor)
    known.set(
      building,
      (floor = (g.map.navigationPoints ?? []).filter(
        (p) =>
          Math.abs(p.x - b.x) < b.w / 2 - 0.8 && Math.abs(p.z - b.z) < b.d / 2 - 0.8 && !bodyBlocked(p.x, p.z, p.y ?? b.baseY, 0.66, g.map),
      )),
    );
  const upstairs = at.y > b.baseY + 4;
  let best: Vec | undefined,
    near = Infinity;
  for (const p of floor) {
    if ((p.y ?? b.baseY) > b.baseY + 2 !== upstairs) continue;
    const d = dist(p, at);
    if (d < near) {
      near = d;
      best = p;
    }
  }
  return best;
}
