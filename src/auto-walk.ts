// "Auto move" on a phone (src/phone/touch-play.ts): the soldier goes by himself
// to where his side needs him, and the player only looks, aims and shoots.
// Off until he switches it on, and the screen says so while it is on (Cody, 2026-12-30).
// It fills in the walking of the player's own command and nothing else: where
// he looks and when he fires stay his. The bots' brain is not asked, for it
// stops, hides and hunts by what a bot sees, and a player could not tell why.
// The rules here are few enough to feel: run for the flag, walk with an enemy in view,
// stand still while aiming.
import { angleDelta } from "./awareness";
import { evadeArtillery } from "./artillery";
import { exposedAimHeight, rifleHeight } from "./combat-rules";
import type { Command } from "./command";
import { carriedFlag, flagPosition } from "./ctf";
import { targetable } from "./downed";
import type { Vec } from "./engine/vec";
import { dist, mantleLanding, walkSegment } from "./map";
import { pathfind } from "./navigation";
import { objectiveOpen } from "./objective-open";
import { mindTheWagons } from "./rolling-stock";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { smokeBlocks } from "./smoke";
import { wayTo } from "./stairways";

export const autoWalkRules = {
  /** Ticks between looks round for a new goal, or a new way to the same one. */
  thinkTicks: 15,
  replanTicks: 60,
  /** Another flag must be this much nearer before he turns to it (metres). */
  switchMetres: 12,
  /** A flag both sides stand on counts as this much nearer. */
  contested: 15,
  /** This near the middle of a flag he stands (metres). */
  arrive: 1.8,
  /** Beside a comrade carrying the flag home. */
  escort: 4,
  /** An enemy he can see within this, and this far to either side of where he looks, makes him walk. */
  sight: 45,
  viewHalfAngle: 0.9,
  lookTicks: 6,
  /** He walks on for this long after the enemy is out of sight, or after a shot of his own. */
  calmTicks: 36,
  /** Moved less than `metres` in `ticks`, he swings aside for `asideTicks`. */
  stuck: { ticks: 20, metres: 0.3, asideTicks: 18, turn: 1.2 },
} as const;

interface Walk {
  goal?: Vec & { y?: number };
  /** What the goal is, so that he keeps to it. */
  key: string;
  arrive: number;
  path: Vec[];
  thought: number;
  planned: number;
  looked: number;
  warned: number;
  mark: { x: number; z: number; tick: number };
  asideUntil: number;
  side: 1 | -1;
  last: number;
}
const walks = new WeakMap<Soldier, Walk>();
const begin = (tick: number): Walk => ({
  key: "",
  arrive: 0,
  path: [],
  thought: -Infinity,
  planned: -Infinity,
  looked: -Infinity,
  warned: -Infinity,
  mark: { x: NaN, z: NaN, tick },
  asideUntil: -Infinity,
  side: 1,
  last: tick,
});

type Goal = { at: Vec & { y?: number }; key: string; arrive: number };

/** Where he is wanted: the flag he carries home or goes to fetch, or the nearest flag to take, or to hold. */
export function autoGoal(g: Game, p: Soldier, now = ""): Goal | undefined {
  const r = autoWalkRules;
  if (g.ctf) {
    if (carriedFlag(g, p)) return { at: g.ctf.drops[p.team], key: "home", arrive: 0.5 };
    const near = g.ctf.flags
      .map((f) => ({ f, at: flagPosition(g, f) }))
      // His own side's flag is only worth going for once it has left its stand.
      .filter((o): o is typeof o & { at: NonNullable<typeof o.at> } => !!o.at && (o.f.team !== p.team || o.f.state !== "home"))
      .map((o) => ({ ...o, away: dist(p, o.at) - (now === `flag${o.f.id}` ? r.switchMetres : 0) }))
      .sort((a, b) => a.away - b.away)[0];
    if (!near) return;
    const friend = near.f.state === "carried" && near.f.team !== p.team;
    return { at: near.at, key: `flag${near.f.id}`, arrive: friend ? r.escort : 0.5 };
  }
  const flags = g.sectors
    .filter((s) => objectiveOpen(g, s))
    .map((s) => ({
      s,
      wanted: s.owner !== p.team || s.contested,
      away: wayTo(g.map, p, s).metres - (s.contested ? r.contested : 0) - (now === `flag${s.id}` ? r.switchMetres : 0),
    }))
    .sort((a, b) => Number(b.wanted) - Number(a.wanted) || a.away - b.away);
  return flags[0] && { at: flags[0].s, key: `flag${flags[0].s.id}`, arrive: r.arrive };
}

/** An enemy the player could see himself, in front of him. */
function enemyInView(g: Game, p: Soldier) {
  const r = autoWalkRules,
    from = { x: p.x, y: p.y + rifleHeight(g.map, p), z: p.z };
  return g.players.some((q) => {
    if (q.team === p.team || !targetable(g, q) || dist(p, q) > r.sight) return false;
    if (Math.abs(angleDelta(p.yaw, Math.atan2(q.x - p.x, p.z - q.z))) > r.viewHalfAngle) return false;
    const to = { x: q.x, y: q.y + exposedAimHeight(g.map, q), z: q.z };
    return !smokeBlocks(g, from, to) && g.collision.ray(from, to) > 0.99;
  });
}

/** His hands or his seat are busy: the player's own command stands. */
const busy = (p: Soldier, c: Command) =>
  p.hp <= 0 ||
  !!p.downed ||
  !!c.interact ||
  !!c.prone ||
  !!p.dressing ||
  !!p.tending ||
  !!p.mantle ||
  !!p.aloft ||
  p.mountedGun !== undefined ||
  p.tank !== undefined ||
  p.sidecar !== undefined;

/** Battles whose walking failed: for the rest of them the player walks himself. */
const failed = new WeakSet<Game>();
/** The player's command with the walking filled in. Asked at every step while his thumb is off the stick. An error in here never costs him the battle. */
export function autoWalk(g: Game, p: Soldier, own: Command, walk = walkOn): Command {
  if (failed.has(g)) return own;
  try {
    return walk(g, p, own);
  } catch (error) {
    failed.add(g);
    console.error("Auto move gave out; the player walks himself", error);
    return own;
  }
}
function walkOn(g: Game, p: Soldier, own: Command): Command {
  if (g.phase !== "playing" || g.mission || busy(p, own)) return own;
  const r = autoWalkRules;
  let w = walks.get(p);
  // Put down elsewhere by a new life, or walked by hand meanwhile: he begins again.
  if (!w || g.tick - w.last > 10) walks.set(p, (w = begin(g.tick)));
  w.last = g.tick;
  const c: Command = { ...own, x: 0, z: 0, sprint: false };

  const danger = evadeArtillery(g, p);
  if (danger) {
    Object.assign(c, { x: danger.x, z: danger.z, sprint: danger.sprint });
    w.planned = -Infinity;
    return c;
  }
  if (own.fire) w.warned = g.tick;
  if (g.tick - w.looked >= r.lookTicks) {
    w.looked = g.tick;
    if (enemyInView(g, p)) w.warned = g.tick;
  }
  if (own.aim) {
    w.mark = { x: p.x, z: p.z, tick: g.tick };
    mindTheWagons(g, p, c);
    return c;
  }
  if (g.tick - w.thought >= r.thinkTicks) {
    w.thought = g.tick;
    const to = autoGoal(g, p, w.key);
    if (to?.key !== w.key) w.planned = -Infinity;
    w.goal = to?.at;
    w.key = to?.key ?? "";
    w.arrive = to?.arrive ?? 0;
    if (w.goal && dist(p, w.goal) > w.arrive && g.tick - w.planned >= (w.path.length ? r.replanTicks : r.thinkTicks)) {
      w.planned = g.tick;
      w.path = pathfind(p, w.goal, g.map, true);
    }
  }
  if (!w.goal) return c;
  const level = w.goal.y === undefined || Math.abs(w.goal.y - p.y) < 1.5;
  if (dist(p, w.goal) <= w.arrive && level) {
    w.mark = { x: p.x, z: p.z, tick: g.tick };
    mindTheWagons(g, p, c);
    return c;
  }
  while (
    w.path.length > 1 &&
    (!g.map.buildings || w.path[0].y === undefined || Math.abs(p.y - w.path[0].y) < 0.3) &&
    dist(p, w.path[0]) < 0.8 &&
    walkSegment(p, w.path[1], g.map)
  )
    w.path.shift();
  const next = w.path[0] ?? w.goal,
    d = Math.max(0.1, dist(p, next));
  c.x = (next.x - p.x) / d;
  c.z = (next.z - p.z) / d;
  c.sprint = !p.crouched && !own.crouch && g.tick - w.warned > r.calmTicks;

  // Getting nowhere: over it if the far side is nearer, else round it.
  if (Math.hypot(p.x - w.mark.x, p.z - w.mark.z) > r.stuck.metres || Number.isNaN(w.mark.x)) w.mark = { x: p.x, z: p.z, tick: g.tick };
  else if (g.tick - w.mark.tick >= r.stuck.ticks) {
    w.mark.tick = g.tick;
    const over = !p.hop && !p.fall && g.tick >= p.nextMantle && mantleLanding(p, c, g.map);
    if (over && dist(over, w.goal) + 0.3 < dist(p, w.goal)) c.mantle = true;
    else {
      w.asideUntil = g.tick + r.stuck.asideTicks;
      w.side = w.side === 1 ? -1 : 1;
      w.planned = -Infinity;
    }
  }
  if (g.tick < w.asideUntil) {
    const { x, z } = c,
      a = r.stuck.turn * w.side;
    c.x = x * Math.cos(a) - z * Math.sin(a);
    c.z = x * Math.sin(a) + z * Math.cos(a);
  }
  mindTheWagons(g, p, c);
  return c;
}
