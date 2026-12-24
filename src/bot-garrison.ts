// Who holds the machine guns behind embrasures (MapNest.garrison, src/pillbox.ts):
// while the flag beside such a gun is still its side's, the nearest rifleman of
// that side goes to it and stays at it. Once the flag has gone he comes out and
// fights with the rest, and whoever takes the pillbox may turn to the gun himself.
import { nestOwner } from "./map-armoury";
import { dist } from "./map";
import { objectiveOpen } from "./offensive";
import type { MapNest } from "./map-armoury";
import type { Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

export const garrisonRules = {
  // A gun guards the nearest flag, if that is within this.
  flag: 32,
  // Men this near the gun may be called to it, and one further off than `release` is let go.
  callUp: 45,
  release: 70,
  rosterTicks: 30,
};

const rosters = new WeakMap<Game, { tick: number; byGun: Map<number, number> }>();

// Whether the gun's own flag still stands and is being fought for.
function guarding(g: Game, nest: MapNest) {
  let flag: Game["sectors"][number] | undefined,
    best = garrisonRules.flag;
  for (const s of g.sectors) {
    const d = dist(s, nest);
    if (d < best) {
      best = d;
      flag = s;
    }
  }
  return !!flag && flag.owner !== null && flag.owner === nest.garrison && objectiveOpen(g, flag);
}
const fit = (g: Game, q: Soldier, team: Soldier["team"]) =>
  q.hp > 0 && !q.downed && q.team === team && q.loadout === "rifleman" && q.tank === undefined && !g.humanPlayerIds.includes(q.id);

function roster(g: Game) {
  let state = rosters.get(g);
  if (!state) rosters.set(g, (state = { tick: -Infinity, byGun: new Map() }));
  if (g.tick - state.tick < garrisonRules.rosterTicks) return state.byGun;
  state.tick = g.tick;
  const taken = new Set<number>();
  const posts = (g.map.nests ?? []).flatMap((nest, i) => {
    const gun = nest.garrison && g.emplacements.get(nestOwner(i));
    return gun ? [{ nest, gun, team: nest.garrison! }] : [];
  });
  for (const { nest, gun, team } of posts) {
    const id = state.byGun.get(gun.owner),
      q = id === undefined ? undefined : g.players[id];
    const held = gun.operator !== undefined && gun.operator !== id;
    if (held || !q || !fit(g, q, team) || dist(q, gun.seat) > garrisonRules.release || !guarding(g, nest)) state.byGun.delete(gun.owner);
    else taken.add(q.id);
  }
  for (const { nest, gun, team } of posts) {
    if (state.byGun.has(gun.owner) || gun.operator !== undefined || !guarding(g, nest)) continue;
    let best: Soldier | undefined,
      reach = garrisonRules.callUp;
    for (const q of g.players) {
      if (taken.has(q.id) || q.mountedGun !== undefined || !fit(g, q, team)) continue;
      const d = dist(q, gun.seat);
      if (d < reach) {
        best = q;
        reach = d;
      }
    }
    if (!best) continue;
    state.byGun.set(gun.owner, best.id);
    taken.add(best.id);
  }
  return state.byGun;
}

/** The embrasure gun this bot has been told off to, by its owner key. */
export function garrisonNest(g: Game, p: Soldier): number | undefined {
  if (!g.map.nests?.length || g.ctf) return undefined;
  for (const [owner, id] of roster(g)) if (id === p.id) return owner;
  return undefined;
}
/** Where he goes to man it. */
export function garrisonPost(g: Game, p: Soldier): Vec | undefined {
  const owner = garrisonNest(g, p),
    gun = owner === undefined ? undefined : g.emplacements.get(owner);
  return gun && gun.operator === undefined ? { x: gun.seat.x, z: gun.seat.z } : undefined;
}
