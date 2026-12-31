// A bot runs from a grenade that lands beside him.
//
// Nothing told them to, and nine in ten of the men with a live one at their
// feet stayed where they were until it burst (bot battles on seven maps,
// 2026-12-31). A man who sees or hears it land takes a moment, then runs for
// the best place near him that a straight walk leads to: behind something
// that stops the blast, or else far from it. With no time to get anywhere he
// throws himself flat. Now and then a man never notices, more often on Easy,
// so a well thrown grenade still tells.
import { awarenessSample } from "./awareness";
import { grenadeBlastRadius } from "./combat-rules";
import { type Command, idle } from "./command";
import { canLieDown, eyeHeightOf } from "./crouch";
import type { Vec } from "./engine/vec";
import { dist, groundHeight, inWire, walkSegment } from "./map";
import type { Difficulty, Grenade, Soldier } from "./sim-types";
import type { Game } from "./simulation";

export const bombRules = {
  // One this near him is his to run from; he runs until he is `clear` of it.
  near: grenadeBlastRadius - 0.5,
  clear: grenadeBlastRadius + 1,
  // Up or down a floor it is somebody else's.
  level: 2.2,
  // Heard landing within this, whichever way he faces.
  heard: 5,
  // Ticks to take it in, and how many more it may take him.
  notice: { recruit: 20, regular: 12, veteran: 8 } satisfies Record<Difficulty, number>,
  slower: 16,
  // The share of men who never notice.
  misses: { recruit: 0.4, regular: 0.25, veteran: 0.12 } satisfies Record<Difficulty, number>,
  // Places looked at: this many ways round him, at these distances.
  ways: 12,
  reach: [2.5, 4.5, 7],
  // What a place out of the blast's sight is worth, in metres farther away.
  shelter: 6,
  // Metres a tick at a run.
  pace: 5.2 / 30,
};

interface Running {
  bomb: number;
  // When he starts, and where to; nowhere to run is to lie flat.
  from: number;
  to: Vec | null | undefined;
}
const running = new WeakMap<Soldier, Running>();

/** The nearest live grenade that would hurt him where he stands. */
function bombBeside(g: Game, p: Soldier, within: number): Grenade | undefined {
  let nearest: Grenade | undefined,
    gap = within;
  for (const b of g.grenades) {
    // Smoke and a raider's tin do no harm, a rifle grenade bursts as it lands, and a spy's bomb is hidden.
    if (b.kind === "smoke" || b.kind === "tin" || b.kind === "rifle" || b.gun !== undefined) continue;
    // His own side's don't hurt him, his own does.
    if (b.team === p.team && b.actor !== p.id) continue;
    const d = dist(b, p);
    if (d >= gap || Math.abs(b.y - p.y) > bombRules.level) continue;
    // Still on its way over: nobody knows yet where it will lie.
    if (b.y - groundHeight(b.x, b.z, g.map) > 1.2 && Math.hypot(b.vx, b.vz) > 4) continue;
    nearest = b;
    gap = d;
  }
  return nearest;
}

/** Where he can get to before it bursts, if anywhere is better than here. */
function wayClear(g: Game, p: Soldier, b: Grenade, ticks: number): Vec | null {
  const shielded = (at: Vec) =>
    g.collision.ray({ x: b.x, y: b.y + 0.1, z: b.z }, { x: at.x, y: groundHeight(at.x, at.z, g.map) + 0.9, z: at.z }) < 0.98;
  const worth = (at: Vec) => Math.min(bombRules.clear, dist(at, b)) + (shielded(at) ? bombRules.shelter : 0);
  const away = Math.atan2(p.x - b.x, p.z - b.z);
  let best: Vec | null = null,
    most = worth(p) + 1.5;
  // Indoors and on a deck, where the ground isn't what he stands on, places are looked for on his own level.
  const upstairs = p.y - groundHeight(p.x, p.z, g.map) > 0.5 ? { y: p.y } : {};
  for (const reach of bombRules.reach) {
    // A couple of steps are always worth trying.
    if (reach > Math.max(bombRules.reach[0], ticks * bombRules.pace)) break;
    for (let i = 0; i < bombRules.ways; i++) {
      const turn = away + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * ((Math.PI * 2) / bombRules.ways);
      const at = { x: p.x + Math.sin(turn) * reach, z: p.z + Math.cos(turn) * reach, ...upstairs };
      const value = worth(at) - i * 0.05;
      if (value <= most || inWire(at.x, at.z, g.map) || !walkSegment(p, at, g.map)) continue;
      most = value;
      best = at;
    }
  }
  return best;
}

/** What he does about a live grenade beside him; null when there is none, or he hasn't seen it. */
export function evadeGrenade(g: Game, p: Soldier): Command | null {
  if (!g.grenades.length) return null;
  const known = running.get(p);
  const b = bombBeside(g, p, known ? bombRules.clear : bombRules.near);
  if (!b) {
    if (known) {
      running.delete(p);
      if (known.to !== undefined) p.nextThink = g.tick;
    }
    return null;
  }
  if (p.mantle || p.hop || p.fall || p.melee || p.carrying || p.dash) return null;
  if (p.mountedGun !== undefined || p.sidecar !== undefined || p.tank !== undefined) return null;
  let run = known?.bomb === b.id ? known : undefined;
  if (!run) {
    const level = g.settingsOf(p.team).difficulty,
      eye = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z };
    const knows = dist(b, p) < bombRules.heard || g.collision.ray(eye, { x: b.x, y: b.y + 0.15, z: b.z }) > 0.97;
    if (!knows) return null;
    const missed = awarenessSample(p, b.id, 811) < bombRules.misses[level];
    const wait = bombRules.notice[level] + Math.floor(awarenessSample(p, b.id, 821) * bombRules.slower);
    running.set(p, (run = { bomb: b.id, from: missed ? Infinity : g.tick + wait, to: undefined }));
  }
  if (g.tick < run.from) return null;
  const left = b.explodeAt - g.tick;
  if (run.to === undefined) {
    run.to = wayClear(g, p, b, left);
    p.path = [];
  }
  const c = { ...idle(), yaw: p.yaw, pitch: 0 };
  p.mode = "Clear of a grenade";
  const to = run.to,
    d = to ? dist(p, to) : 0;
  if (to && d > 0.4 && (left > 8 || p.prone)) {
    c.x = (to.x - p.x) / d;
    c.z = (to.z - p.z) / d;
    c.yaw = Math.atan2(c.x, -c.z);
    c.sprint = true;
  } else {
    c.crouch = true;
    c.prone = canLieDown(p) && !g.map.sky;
  }
  return c;
}
