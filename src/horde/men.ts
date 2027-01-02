// What the friends do in Last Trench. Against men a bot weighs cover, flanks
// and orders (src/bot-brain.ts); against the dead there is only one thing to
// do: stand on the line, shoot the nearest, and run when it is lost. The hive
// says who stands where (src/ai/line.ts), and that no five shoot at the same one.
import { manLine } from "../ai/line";
import { botAimOffset } from "../bot-aim";
import { unstick } from "../bot-unstick";
import { grenadeGravity, grenadeSpeed, minThrowSpeed, rifleHeight } from "../combat-rules";
import { type Command, idle } from "../command";
import { dressBotCommand, rescueBotCommand, standing } from "../downed";
import type { Vec } from "../engine/vec";
import { dist, navigationStep } from "../map";
import { pathfind } from "../navigation";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { weaponProfile } from "../weapons";
import { dead } from "./crowd";
import { hordeLine } from "./mode";

export const friendRules = {
  // How far they shoot, and how far in the dark with no flare up.
  reach: 105,
  // How long one takes to lay on another of them.
  lay: [7, 20],
  // One who is this near is met with the bayonet.
  blade: 2.1,
  // A frag where so many stand within its reach, this far off, and this long between two of the line's.
  crowd: 7,
  frag: [13, 27],
  fragGap: 75,
  // How often the line is looked over and men are moved along it.
  manned: 45,
  // Within this of his post he stands.
  there: 0.9,
};

interface Man {
  post: Vec;
  line: number;
  row: number;
  who: number;
  ready: number;
  route: Vec[];
  routeAt: number;
  held: number;
}
const men = new WeakMap<Soldier, Man>();
const lastFrag = new WeakMap<Game, number>();

/** What the side knows together: who mans which post, and how many shoot at each of the dead. */
interface Hive {
  line: number;
  at: number;
  posts: Map<number, number>;
  claimed: Uint8Array;
}
const hives = new WeakMap<Game, Hive>();
function hiveOf(g: Game): Hive {
  const { line } = g.horde!;
  let h = hives.get(g);
  if (!h) hives.set(g, (h = { line, at: -999, posts: new Map(), claimed: new Uint8Array(g.crowd!.most) }));
  if (h.line !== line) Object.assign(h, { line, at: -999, posts: new Map() });
  if (g.tick < h.at + friendRules.manned) return h;
  h.at = g.tick;
  const c = g.crowd!,
    able = g.players.filter((p) => standing(p) && !g.humanPlayerIds.includes(p.id)),
    { x, posts } = hordeLine(g);
  // The near ones count for most, and each for the stretch before him.
  manLine(
    able,
    posts,
    (z) => {
      let n = 0;
      for (let i = 0; i < c.top; i++) if (c.state[i]) n += Math.exp(-(((c.z[i] - z) / 9) ** 2)) / (8 + Math.max(0, c.x[i] - x));
      return n;
    },
    h.posts,
    g.players.filter((p) => standing(p) && g.humanPlayerIds.includes(p.id) && Math.hypot(p.vx, p.vz) < 1),
  );
  h.claimed.fill(0);
  for (const p of able) {
    const row = men.get(p)?.row ?? -1;
    if (row >= 0) h.claimed[row]++;
  }
  return h;
}

/** His place on the line: each has his own while there are enough. */
function manOf(g: Game, p: Soldier): Man {
  const line = g.horde!.line,
    { posts } = hordeLine(g),
    post = posts[hiveOf(g).posts.get(p.id) ?? p.id % posts.length];
  let m = men.get(p);
  if (m?.line === line) {
    if (m.post !== post) Object.assign(m, { post, routeAt: -1 });
    return m;
  }
  m = { post, line, row: -1, who: 0, ready: 0, route: [], routeAt: -1, held: 0 };
  men.set(p, m);
  return m;
}

// The nearest he can hit, with one in reach of his mates before one far off.
function choose(g: Game, p: Soldier, m: Man) {
  const c = g.crowd!,
    { claimed } = hiveOf(g),
    near: { i: number; d: number }[] = [];
  for (let i = 0; i < c.top; i++) {
    if (!c.state[i]) continue;
    const d = Math.hypot(c.x[i] - p.x, c.z[i] - p.z);
    if (d > friendRules.reach) continue;
    // They spread their fire a little.
    const worth = d * (1 + (((i * 7 + p.id * 13) % 10) / 10) * (d > 9 ? 0.4 : 0.1)) + (m.row === i ? -3 : claimed[i] * (d > 9 ? 9 : 1.5));
    if (near.length === 3 && worth >= near[2].d) continue;
    near.push({ i, d: worth });
    near.sort((a, b) => a.d - b.d);
    near.length = Math.min(3, near.length);
  }
  const from = { x: p.x, y: p.y + rifleHeight(g.map, p), z: p.z };
  for (const { i } of near)
    if (g.collision.ray(from, { x: c.x[i], y: c.y[i] + (c.state[i] === dead.crawl ? 0.35 : 1.25), z: c.z[i] }) > 0.97) {
      if (m.row !== i || m.who !== c.who[i]) {
        const [quick, slow] = friendRules.lay;
        m.ready = g.tick + quick + Math.floor(g.random() * (slow - quick));
      }
      m.row = i;
      m.who = c.who[i];
      return;
    }
  m.row = near.length ? -2 : -1;
}

const pace = (p: Soldier) => Math.hypot(p.vx, p.vz);
function walk(g: Game, p: Soldier, m: Man, c: Command) {
  if (g.tick >= m.routeAt) {
    m.route = navigationStep(p, m.post, g.map) ? [m.post] : pathfind(p, m.post, g.map, true);
    // No route found: straight at it, climbing what he meets (src/bot-unstick.ts).
    if (!m.route.length) m.route = [m.post];
    m.routeAt = g.tick + 45 + (p.id % 15);
  }
  while (m.route.length > 1 && dist(p, m.route[0]) < 0.8) m.route.shift();
  p.path = m.route.slice(0, 1);
  const step = m.route[0];
  if (!step) return;
  const d = Math.max(0.1, dist(p, step));
  c.x = (step.x - p.x) / d;
  c.z = (step.z - p.z) / d;
  // Against a wall or a bank: over it.
  if (pace(p) < 0.4) m.held++;
  else m.held = 0;
  if (m.held > 12) {
    c.mantle = true;
    m.held = 0;
  }
}

/** Where a throw of his comes down on this spot: the speed for a fixed upward angle. */
function throwAt(far: number) {
  const up = 0.65;
  return Math.sqrt((far * grenadeGravity) / Math.sin(2 * up));
}

function fight(g: Game, p: Soldier): Command {
  const c = { ...idle(), yaw: p.yaw, pitch: 0 },
    m = manOf(g, p),
    crowd = g.crowd!,
    h = g.horde!,
    away = dist(p, m.post);
  if ((g.tick + p.id) % 6 === 0 || (m.row >= 0 && crowd.who[m.row] !== m.who) || (m.row >= 0 && !crowd.state[m.row])) choose(g, p, m);
  const i = m.row,
    seen = i >= 0 && crowd.state[i] > 0,
    gap = seen ? Math.hypot(crowd.x[i] - p.x, crowd.z[i] - p.z) : Infinity,
    running = away > 9;
  if (away > friendRules.there) {
    walk(g, p, m, c);
    c.sprint = running && gap > 2.5;
    p.mode = running ? "Falling back" : "Taking his post";
    if (c.x || c.z) c.yaw = Math.atan2(c.x, -c.z);
  } else p.mode = seen ? "Holding the line" : "Scanning";
  if (!seen && away <= friendRules.there) c.yaw = Math.PI / 2 + Math.sin(g.tick / 60 + p.id) * 0.5;
  if (seen && (!running || gap < 7)) {
    const up = crowd.state[i] === dead.crawl ? 0.35 : gap < 14 && p.id % 3 === 0 ? 1.58 : 1.2,
      off = botAimOffset(p, g.tick, g.settingsOf(p.team).aimError * (gap < 10 ? 0.6 : 1));
    c.yaw = Math.atan2(crowd.x[i] - p.x, -(crowd.z[i] - p.z)) + off.yaw;
    c.pitch = Math.atan2(crowd.y[i] + up - p.y - rifleHeight(g.map, p), gap) + off.pitch;
    c.sprint = false;
    c.aim = gap > 5 && !p.reloadAt;
    if (gap < friendRules.blade && Math.abs(crowd.y[i] - p.y) < 1.5) c.melee = !p.meleeHeld;
    else if (g.tick >= m.ready && p.ammo > 0 && !p.reloadAt) c.fire = !p.triggerHeld || p.weapon === "machineGun";
    // A bomb where they are thick.
    const [near, far] = friendRules.frag;
    if (
      gap > near &&
      gap < far &&
      p.grenades > 0 &&
      !p.throwAction &&
      (g.tick + p.id) % 20 === 0 &&
      g.tick > (lastFrag.get(g) ?? -999) + friendRules.fragGap &&
      crowd.near(crowd.x[i], crowd.z[i], 3.5) >= friendRules.crowd &&
      !g.players.some((q) => standing(q) && Math.hypot(q.x - crowd.x[i], q.z - crowd.z[i]) < 8)
    ) {
      lastFrag.set(g, g.tick);
      c.grenade = true;
      c.fire = false;
      // They run on while it flies.
      c.throwSpeed = Math.max(minThrowSpeed, Math.min(grenadeSpeed, throwAt(gap - 3)));
      c.pitch = 0;
      p.pitch = 0;
    }
  }
  const full = weaponProfile(p).magazine;
  if (p.ammo === 0 || (p.ammo < full * 0.6 && gap > 30 && !running)) c.reload = true;
  // Theirs never run dry: only a player has to count his rounds.
  if (p.reserve < full) p.reserve = full * 2;
  if (h.phase === "quiet" && !seen && away <= friendRules.there) c.crouch = false;
  return c;
}

export function friendCommand(g: Game, p: Soldier): Command {
  if (p.downed) return { ...idle(), yaw: p.yaw, pitch: p.pitch };
  const near = g.crowd!.near(p.x, p.z, 7),
    player = p.rescueOf !== undefined && g.humanPlayerIds.includes(p.rescueOf),
    help = near < (player ? 9 : 3) ? rescueBotCommand(g, p, () => fight(g, p)) : null;
  if (help) return help;
  if (!near) {
    const dress = dressBotCommand(g, p);
    if (dress && g.horde!.phase === "quiet") return dress;
  }
  return unstick(g, p, fight(g, p));
}
