import type { Game } from "./simulation";
import { pathfind, routesJoin } from "./navigation";
import type { Soldier, Team } from "./sim-types";
import type { Command } from "./command";
import { clamp, type V3, type Vec } from "./engine/vec";
import { dist, playArea, supportHeight } from "./map";
import { teamSpawn } from "./offensive";
import { standing } from "./downed";

// Stretcher bearers. A casualty no single comrade can reach in time is
// fetched by two bots with a stretcher: they walk out, lift the casualty and
// carry them back toward their own spawn line. Carried, the bleeding stops;
// brought in, the soldier is back in the fight from the aid post at once,
// without a death or a reinforcement spent. A bearer who falls drops the
// stretcher and the casualty bleeds again.
export const stretcherRules = {
  // Stretcher parties a side may have out at once, per soldier.
  perSoldier: 1 / 12,
  // How far bearers come for a casualty.
  range: 70,
  // Poles between the bearers' hands.
  length: 2.1,
  carrySpeed: 2.2,
  // Lifting the casualty on, after both bearers reach them.
  liftTicks: 45,
  // Within this of the aid post, the casualty is brought in.
  arrive: 4,
  // How far behind the spawn line the aid post may sit, at most.
  maxCarry: 90,
  // A casualty no route reaches is not sent for again for this long.
  unreachableTicks: 600,
};

export interface Stretcher {
  id: number;
  team: Team;
  casualty: number;
  front: number;
  back: number;
  // Tick the casualty was lifted on, or undefined while the bearers walk out.
  liftedAt?: number;
  aidPost: Vec;
  route: Vec[];
  routeAt: number;
  // Set by a bearer who finds no route to the casualty: the party stands down.
  unreachable?: boolean;
}
export interface StretcherState {
  parties: Stretcher[];
  sequence: number;
  // Casualty id -> tick until which no party is sent (no route reached them).
  unreachable?: Record<number, number>;
}
export type StretcherEvent =
  | { type: "stretcher"; phase: "sent" | "lifted" | "dropped"; party: number; casualty: number; bearers: [number, number] }
  | { type: "stretcher"; phase: "evacuated"; party: number; casualty: number; bearers: [number, number]; at: Vec };

export const createStretchers = (): StretcherState => ({ parties: [], sequence: 0 });

export const partyOf = (g: Pick<Game, "stretchers">, p: Soldier) =>
  g.stretchers.parties.find((s) => s.front === p.id || s.back === p.id || s.casualty === p.id);
export const carried = (g: Pick<Game, "stretchers">, p: Soldier) =>
  g.stretchers.parties.some((s) => s.casualty === p.id && s.liftedAt !== undefined);

// Straight back from the casualty to the team's own spawn line.
export function aidPost(g: Game, team: Team, from: Vec): Vec {
  const s = teamSpawn(g, team),
    area = playArea(g.map);
  const alongX = Math.abs(s.x) >= Math.abs(s.z);
  const post = alongX ? { x: s.x, z: from.z } : { x: from.x, z: s.z };
  post.x = clamp(post.x, -area.width / 2 + 3, area.width / 2 - 3);
  post.z = clamp(post.z, -area.depth / 2 + 3, area.depth / 2 - 3);
  return dist(post, from) > stretcherRules.maxCarry ? s : post;
}

const busy = (g: Game, p: Soldier) =>
  !standing(p) ||
  g.humanPlayerIds.includes(p.id) ||
  p.rescueOf !== undefined ||
  !!p.tending ||
  p.tank !== undefined ||
  p.mountedGun !== undefined ||
  !!p.charge ||
  !!p.unarmed ||
  p.assaultId !== null ||
  !!partyOf(g, p) ||
  (!!g.ctf?.roles[p.id] && g.ctf.roles[p.id].kind !== "guard");

// Casualties nobody is coming for get a stretcher party, if the side has
// one to spare: the two nearest free bots out of the fight.
export function sendStretchers(g: Game) {
  const s = g.stretchers;
  for (const team of ["blue", "red"] as const) {
    const size = g.players.filter((p) => p.team === team).length;
    const cap = Math.max(1, Math.floor(size * stretcherRules.perSoldier));
    for (const q of g.players) {
      if (s.parties.filter((x) => x.team === team).length >= cap) break;
      if (q.team !== team || !q.downed || q.hp <= 0 || partyOf(g, q)) continue;
      if ((s.unreachable?.[q.id] ?? -Infinity) > g.tick) continue;
      const helper = q.downed.rescuer !== undefined ? g.players[q.downed.rescuer] : undefined;
      if (helper && standing(helper)) continue;
      const free = g.players
        .filter((p) => p.team === team && !busy(g, p) && p.target < 0 && dist(p, q) < stretcherRules.range && Math.abs(p.y - q.y) < 4)
        .sort((a, b) => dist(a, q) - dist(b, q));
      if (free.length < 2) continue;
      const [front, back] = free;
      const party: Stretcher = {
        id: ++s.sequence,
        team,
        casualty: q.id,
        front: front.id,
        back: back.id,
        aidPost: aidPost(g, team, q),
        route: [],
        routeAt: -Infinity,
      };
      s.parties.push(party);
      q.downed.rescuer = front.id;
      for (const p of [front, back]) {
        p.path = [];
        p.mode = "Stretcher";
      }
      g.emit({ type: "stretcher", phase: "sent", party: party.id, casualty: q.id, bearers: [front.id, back.id] });
    }
  }
}

function release(g: Game, party: Stretcher, phase: "dropped" | null) {
  const s = g.stretchers;
  s.parties = s.parties.filter((x) => x !== party);
  const q = g.players[party.casualty];
  if (q?.downed?.rescuer === party.front) q.downed.rescuer = undefined;
  for (const id of [party.front, party.back]) {
    const p = g.players[id];
    if (p) {
      p.nextThink = 0;
      p.path = [];
      p.carrying = false;
    }
  }
  if (phase) g.emit({ type: "stretcher", phase, party: party.id, casualty: party.casualty, bearers: [party.front, party.back] });
}

// Each tick, after everyone has moved: a carried casualty rides between the
// bearers, the back bearer keeps the poles' length behind the front, the
// bleeding stays stopped, and a party that reaches the aid post brings the
// casualty in. A fallen bearer or a dead casualty ends the trip.
export function advanceStretchers(g: Game, evacuate: (p: Soldier) => void) {
  for (const party of [...g.stretchers.parties]) {
    const q = g.players[party.casualty],
      front = g.players[party.front],
      back = g.players[party.back];
    const lifted = party.liftedAt !== undefined;
    if (!q?.downed || q.hp <= 0) {
      release(g, party, null);
      continue;
    }
    if (!front || !back || !standing(front) || !standing(back)) {
      release(g, party, lifted ? "dropped" : null);
      continue;
    }
    if (party.unreachable && !lifted) {
      (g.stretchers.unreachable ??= {})[q.id] = g.tick + stretcherRules.unreachableTicks;
      release(g, party, null);
      continue;
    }
    q.downed.rescuer = front.id;
    if (!lifted) {
      if (dist(front, q) < 1.9 && dist(back, q) < 1.9) {
        party.liftedAt ??= g.tick;
      }
      continue;
    }
    front.carrying = back.carrying = true;
    // The back bearer trails the front by the poles' length.
    const dx = front.x - back.x,
      dz = front.z - back.z,
      d = Math.hypot(dx, dz);
    if (d > stretcherRules.length + 0.05) {
      const pull = (d - stretcherRules.length) / d;
      const at = g.collision.move(back, { x: dx * pull, z: dz * pull });
      back.x = at.x;
      back.z = at.z;
      back.y = supportHeight(back.x, back.z, g.map, back.y + 0.4, 0.3);
    }
    if (d > 0.05) back.yaw = Math.atan2(dx, -dz);
    // The casualty lies on the canvas between them, feet first.
    q.x = (front.x + back.x) / 2;
    q.z = (front.z + back.z) / 2;
    q.y = Math.min(front.y, back.y);
    q.vx = q.vz = 0;
    if (d > 0.05) q.yaw = Math.atan2(dx, -dz);
    q.downed.bleedUntil++;
    if (g.tick - party.liftedAt! < stretcherRules.liftTicks) continue;
    if (dist(q, party.aidPost) < stretcherRules.arrive) {
      release(g, party, null);
      g.emit({
        type: "stretcher",
        phase: "evacuated",
        party: party.id,
        casualty: q.id,
        bearers: [party.front, party.back],
        at: { x: q.x, z: q.z },
      });
      evacuate(q);
    }
  }
}

const walkOut = new WeakMap<Soldier, { path: Vec[]; until: number }>();
// A bearer's command: walk out to the casualty, take up the poles, then the
// front bearer leads back along a route to the aid post and the back bearer
// follows. Neither shoots while carrying.
export function stretcherBotCommand(g: Game, p: Soldier, base: () => Command): Command | null {
  const party = g.stretchers.parties.find((s) => s.front === p.id || s.back === p.id);
  if (!party) return null;
  const q = g.players[party.casualty];
  if (!q) return null;
  const front = party.front === p.id;
  if (party.liftedAt === undefined) {
    // Walk out: the front bearer to the casualty's head, the back to the
    // feet. The usual command still aims; the route is the party's own.
    const c = base();
    p.mode = "Stretcher";
    const side = ((front ? 1 : -1) * stretcherRules.length) / 2;
    const goal = { x: q.x + Math.sin(q.yaw) * -side, z: q.z - Math.cos(q.yaw) * -side };
    const d = dist(p, goal);
    let route = walkOut.get(p);
    if (!route || g.tick >= route.until) {
      walkOut.set(p, (route = { path: pathfind(p, goal, g.map, true), until: g.tick + 20 }));
      // No route at all (cut off by wire or shell holes, not just a graph
      // still being rebuilt): stand the party down instead of walking into
      // the nearest wall for the rest of the round.
      // Asked at the casualty's own height: on a map of several floors
      // (Fort Vaux, the Zeppelin) a spot with no height answers for whichever
      // floor lies nearest, and with it the Zeppelin's seeded battle sent
      // seven parties where it had sent four and never contested the bomb bay.
      if (!route.path.length && d >= 2 && routesJoin(p, [{ ...goal, y: q.y }], g.map) === false) party.unreachable = true;
    }
    while (route.path.length > 1 && dist(p, route.path[0]) < 0.8) route.path.shift();
    const step = d < 2 ? goal : (route.path[0] ?? goal),
      s = Math.max(0.1, dist(p, step));
    c.x = d > 0.3 ? (step.x - p.x) / s : 0;
    c.z = d > 0.3 ? (step.z - p.z) / s : 0;
    c.sprint = d > 6 && !c.aim;
    c.fire = c.fire && d > 15;
    c.interact = false;
    return c;
  }
  p.mode = "Stretcher";
  const c: Command = {
    x: 0,
    z: 0,
    yaw: p.yaw,
    pitch: 0,
    sprint: false,
    aim: false,
    fire: false,
    reload: false,
    mantle: false,
    grenade: false,
  };
  if (!front || g.tick - party.liftedAt < stretcherRules.liftTicks) return c;
  if (g.tick >= party.routeAt || !party.route.length) {
    party.route = pathfind(p, party.aidPost, g.map, true);
    party.routeAt = g.tick + 45;
  }
  while (party.route.length > 1 && dist(p, party.route[0]) < 1) party.route.shift();
  const step = party.route[0] ?? party.aidPost,
    s = Math.max(0.1, dist(p, step));
  c.x = (step.x - p.x) / s;
  c.z = (step.z - p.z) / s;
  c.yaw = Math.atan2(c.x, -c.z);
  return c;
}

// Presentation: where the stretcher lies, for the renderer.
export function stretcherPlacement(g: Pick<Game, "players">, party: Stretcher): { at: V3; yaw: number; lifted: boolean } | null {
  const front = g.players[party.front],
    back = g.players[party.back],
    q = g.players[party.casualty];
  if (!front || !back || !q) return null;
  if (party.liftedAt === undefined) return { at: { x: q.x, y: q.y, z: q.z }, yaw: q.yaw, lifted: false };
  return {
    at: { x: (front.x + back.x) / 2, y: (front.y + back.y) / 2, z: (front.z + back.z) / 2 },
    yaw: Math.atan2(front.x - back.x, -(front.z - back.z)),
    lifted: true,
  };
}
