// Bots standing still keep an arm's length and more between them. Men who
// had taken a trench flag, were sheltering in it or listening there stood
// where they had stopped, three in four of them shoulder to shoulder at Ypres
// (playtest, 2026-12-25): it looks wrong, and one bomb fells the lot. A man
// standing with a comrade against him steps aside, along the trench rather
// than out of it, and stays on the flag he is holding.
import { dueOn } from "./ai/scheduler";
import { firingPosition } from "./combat-rules";
import type { Command } from "./command";
import { dominationRules } from "./domination";
import type { Vec } from "./engine/vec";
import { dist, groundHeight, inWire, walkSegment } from "./map";
import { mapTraits } from "./map-traits";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";

export const elbowRules = {
  // A comrade this close is too close. He looks for room this far off, nearest
  // first, and is content with `clear` metres of it.
  close: 1.7,
  steps: [1.8, 2.6, 4.2, 6],
  clear: 2.4,
  // The new place must be at least this much clearer than the old.
  gain: 0.5,
  // It is on the same level: nobody climbs out of cover to make room.
  level: 0.45,
  // Looked for this often, and given up after this long.
  every: 15,
  walk: 90,
  crawl: 180,
  pace: 0.7,
};

const going = new WeakMap<Soldier, { to: Vec; until: number }>();

/** Clear of the nearest standing comrade on his level, up to `most` metres. */
function room(g: Game, p: Soldier, at: Vec, most: number) {
  let least = most;
  for (const q of g.players) {
    if (q === p || q.team !== p.team || q.hp <= 0 || q.tank !== undefined) continue;
    // A man on his way to a place has it already.
    const on = going.get(q)?.to ?? q,
      dx = Math.abs(on.x - at.x),
      dz = Math.abs(on.z - at.z);
    if (dx >= least || dz >= least || Math.abs(q.y - p.y) > 1) continue;
    least = Math.min(least, Math.hypot(dx, dz));
  }
  return least;
}

/** A comrade against him who has the better claim to the ground: the one lower in the roster. */
const pressed = (g: Game, p: Soldier) =>
  g.players.some(
    (q) =>
      q.id < p.id &&
      q.team === p.team &&
      q.hp > 0 &&
      q.tank === undefined &&
      Math.abs(q.y - p.y) < 1 &&
      Math.hypot(q.vx, q.vz) < 0.5 &&
      dist(q, p) < elbowRules.close,
  );

/** On the firing step that is his: each man has one of his own, so he stays and others make the room. */
function atPost(g: Game, p: Soldier) {
  const post = p.forwardPost ? undefined : firingPosition(g, p);
  return !!post && dist(p, post) < 1.6;
}

function place(g: Game, p: Soldier): Vec | undefined {
  const flag = g.sectors.find((s) => dist(s, p) < dominationRules.radius),
    ground = groundHeight(p.x, p.z, g.map),
    far = elbowRules.clear;
  let best: Vec | undefined,
    most = room(g, p, p, far) + elbowRules.gain;
  for (const step of elbowRules.steps) {
    // Clear enough already: no need to go farther.
    if (most >= far) break;
    for (let i = 0; i < 8; i++) {
      const a = ((i + (p.id % 2) / 2) * Math.PI) / 4,
        at = { x: p.x + Math.sin(a) * step, z: p.z + Math.cos(a) * step };
      if (flag && dist(flag, at) > dominationRules.radius - 0.5) continue;
      const clear = room(g, p, at, far);
      if (clear < most || Math.abs(groundHeight(at.x, at.z, g.map) - ground) > elbowRules.level) continue;
      if (inWire(at.x, at.z, g.map) || !walkSegment(p, at, g.map)) continue;
      most = clear + 0.01;
      best = at;
    }
  }
  return best;
}

/** His order as it stands, or a step aside if it leaves him standing against a comrade. */
export function elbowRoom(g: Game, p: Soldier, c: Command): Command {
  const free =
    Math.hypot(c.x, c.z) < 0.1 &&
    !c.fire &&
    !c.interact &&
    !c.mantle &&
    !c.deployGun &&
    !c.grenade &&
    !c.smoke &&
    !p.dressing &&
    !p.tending &&
    !p.mantle &&
    !p.hop &&
    !p.fall &&
    !p.melee &&
    p.mountedGun === undefined &&
    p.tank === undefined &&
    p.sidecar === undefined;
  let step = going.get(p);
  if (step && (g.tick >= step.until || dist(step.to, p) < 0.3)) {
    // The trench he won is held from where he stands now.
    if (free && p.forwardPost) p.forwardPost = { x: p.x, z: p.z };
    going.delete(p);
    return c;
  }
  if (!free) return c;
  if (!step) {
    if (!dueOn(g.tick, p.id, elbowRules.every) || !mapTraits(g.map).front || !pressed(g, p) || atPost(g, p)) return c;
    const to = place(g, p);
    if (!to) return c;
    going.set(p, (step = { to, until: g.tick + (p.prone ? elbowRules.crawl : elbowRules.walk) }));
  }
  const d = Math.max(0.1, dist(step.to, p));
  c.x = ((step.to.x - p.x) / d) * elbowRules.pace;
  c.z = ((step.to.z - p.z) / d) * elbowRules.pace;
  c.sprint = false;
  return c;
}
