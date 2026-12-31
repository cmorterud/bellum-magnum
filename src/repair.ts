// An engineer puts a broken sandbag wall back where it stood: beside it he
// holds Interact and stands still, for one of his supplies. The wall is a new
// one in the old one's place, settled on the ground as the shells have left it,
// so it goes to every page as anything built does (src/field-works.ts). Where
// the ground has gone from under it there is nothing to put it back on.
import type { Command } from "./command";
import { destructiblesNear, setCoverDamage, type Destructible } from "./destruction";
import { buildsHere, moveIn, suppliesOf } from "./engineer-works";
import { coverTrouble, putCover, type Site } from "./field-works";
import { groundHeight } from "./map";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";

export const repairRules = {
  cost: 1,
  ticks: 3 * 30,
  /** How near its foot he must stand (metres). */
  reach: 1.6,
  /** Walls longer or higher than this are works no one man puts back. */
  longest: 8,
  highest: 1.6,
  /** How far the ground may have sunk or risen under it. */
  sunk: 1,
};

const gapTo = (p: { x: number; z: number }, { original: b }: Destructible) =>
  Math.hypot(Math.max(0, Math.abs(p.x - b.x) - b.w / 2), Math.max(0, Math.abs(p.z - b.z) - b.d / 2));

/** Where a broken wall would stand again, or undefined where it can't. */
export function mendSite(g: Pick<Game, "map" | "players">, { id, original: b, stage }: Destructible): Site | undefined {
  const ground = groundHeight(b.x, b.z, g.map);
  if (Math.abs(ground - (b.baseY ?? 0)) > repairRules.sunk) return undefined;
  const site: Site = { x: b.x, y: ground, z: b.z, w: b.w, d: b.d };
  // What is left of a wall half down is not in its own way, nor are the walls it ran on into at its ends.
  const rest = stage === 1 ? g.map.boxes.find((q) => q.id === id) : undefined;
  return coverTrouble(g, site, 0.3, new Set([rest])) ? undefined : site;
}

/** The broken sandbag walls within `reach` of an engineer that can stand again once nobody stands in their place, nearest first. */
export function brokenWalls(g: Pick<Game, "map" | "hold">, p: Soldier, reach: number): { wall: Destructible; site: Site }[] {
  const state = g.map.destruction;
  if (!state || !buildsHere(g, p)) return [];
  const empty = { map: g.map, players: [] };
  return destructiblesNear(state, p, reach + repairRules.longest / 2)
    .filter(
      ({ original: b, lining, stage }) =>
        stage > 0 &&
        b.kind === "sandbag" &&
        !lining &&
        !b.architecture &&
        Math.max(b.w, b.d) <= repairRules.longest &&
        b.h <= repairRules.highest &&
        Math.abs(b.x - p.x) < reach + b.w &&
        Math.abs(b.z - p.z) < reach + b.d &&
        Math.abs((b.baseY ?? 0) - p.y) < 2,
    )
    .map((wall) => ({ wall, far: gapTo(p, wall) }))
    .filter(({ far }) => far <= reach)
    .sort((a, b) => a.far - b.far)
    .flatMap(({ wall }) => {
      const site = mendSite(empty, wall);
      return site ? [{ wall, site }] : [];
    });
}

/** An engineer holding Interact beside a broken wall puts it back. True while he does. */
export function updateRepair(g: Game, p: Soldier, c: Command): boolean {
  const free =
    c.interact && p.hp > 0 && !p.downed && p.tank === undefined && p.mountedGun === undefined && !p.mantle && !p.melee && !p.working;
  // Asked of the walls again only as he starts and as he finishes.
  const fresh = free && suppliesOf(p) >= repairRules.cost && !p.mending ? brokenWalls(g, p, repairRules.reach)[0] : undefined;
  // He or somebody else stands where it goes.
  if (fresh && !mendSite(g, fresh.wall)) return false;
  if (fresh) p.mending = { id: fresh.wall.id, ticks: 0 };
  const wall = p.mending && g.map.destruction?.objects[p.mending.id];
  if (!free || !wall || gapTo(p, wall) > repairRules.reach + 0.4) {
    p.mending = undefined;
    return false;
  }
  c.x = c.z = 0;
  c.fire = c.aim = c.sprint = c.grenade = c.smoke = false;
  if (++p.mending!.ticks < repairRules.ticks) return true;
  p.mending = undefined;
  const site = mendSite(g, wall);
  if (!site) return true;
  p.supplies = suppliesOf(p) - repairRules.cost;
  const id = moveIn(g, p, wall.id),
    { original } = wall;
  if (wall.stage < 2) {
    const state = g.map.destruction!,
      gone = { id: wall.id, hp: 0, stage: 2 };
    setCoverDamage(g.map, wall, gone);
    g.applyDestruction(p.id, {
      revision: ++state.revision,
      kind: "work",
      at: { x: site.x, y: site.y, z: site.z },
      crater: null,
      terrain: [],
      objects: [gone],
      patches: [],
    });
  }
  putCover(g, p.id, site, { ...original, id, baseY: site.y, h: original.h + (site.packed ?? 0) }, wall.maxHp);
  g.emit({ type: "work", actor: p.id, kind: "sandbags", at: { x: site.x, y: site.y, z: site.z } });
  return true;
}
