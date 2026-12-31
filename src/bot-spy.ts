// A bot as the enemy's spy (src/spy.ts). Now and then a rifleman of a side with
// no spy among its players comes back as one. He fights like anybody until a
// fallen enemy lies near in a quiet moment, puts on his coat, and walks in among
// them: to their telephone, to a gun, or up behind a man with the knife.
//
// A player must have a fair way to know him, so a bot does what a player spy
// need not: his boots sound like an enemy's (betrays in src/spy.ts), the
// news tells of him as he puts the coat on (src/app/spy-view.ts), he only walks,
// and he is behind a player a while before the knife comes out. He shows no blue,
// and the player's own bots grow suspicious of him as of anybody.
import { angleDelta, turnToward } from "./awareness";
import { type Command, idle } from "./command";
import { advanceSpies, enemyGuns, isSpy, otherSpies, spyRules, spyWork, watchedBy } from "./spy";
import type { V3 } from "./engine/vec";
import { worksOffered } from "./engineer-works";
import { dist, groundHeight, walkSegment } from "./map";
import { mapTraits } from "./map-traits";
import { behind } from "./iron-rules";
import { kitIssued } from "./issued-kits";
import { meleeReady, meleeRules } from "./melee";
import { pathfind } from "./navigation";
import { teamSpawn } from "./offensive";
import { sectionOf } from "./section-roster";
import type { Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";
import { lineCut, telephoneOf } from "./telephones";
import { dropCenter } from "./weapon-drops";

export const botSpyRules = {
  // Only in battles this big, not before this long, and this long after a side's last one.
  sideOf: 12,
  firstTicks: 90 * 30,
  againTicks: 120 * 30,
  // How far he goes for a coat, and how long he gives it.
  coat: 28,
  coatTicks: 14 * 30,
  // How far for each kind of work.
  line: 110,
  // A side's bots cut the other's line no more often than this: its artillery must stay worth waiting for.
  lineAgainTicks: 240 * 30,
  gun: 70,
  man: 60,
  // Among them with nothing to do, he walks to within this of a flag.
  flag: 12,
  // One job, or one man, he gives this long.
  jobTicks: 40 * 30,
  // Nobody is stabbed this near where his side comes back.
  spawnClear: 24,
  // Behind a player: this near, for this long, before the knife; and the same player no sooner than this.
  player: { near: 7, ticks: 60, againTicks: 150 * 30 },
  // With no way to a man's back he leaves him after this long near him, and for this long.
  patience: { ticks: 8 * 30, awayTicks: 45 * 30 },
  // Clear of his own bomb by this much.
  clear: 14,
  routeTicks: 45,
};
const rules = botSpyRules;
type Job = { kind: "coat" | "line" | "gun" | "man"; at: () => V3 | undefined; victim?: number; until: number };
type Mind = { job?: Job; look: number; path: { x: number; z: number; y?: number }[]; routeAt: number; behind: number };
const minds = new WeakMap<Soldier, Mind>();
type Turns = { next: Record<Team, number>; left: Map<number, number>; line: Record<Team, number> };
const battles = new WeakMap<Game, Turns>();
function turnsOf(g: Game) {
  let t = battles.get(g);
  if (!t)
    battles.set(
      g,
      (t = { next: { blue: g.tick + rules.firstTicks, red: g.tick + rules.firstTicks }, left: new Map(), line: { blue: 0, red: 0 } }),
    );
  return t;
}

/** Whether bots spy in this battle: not where newcomers start, in missions or training, nor for a carried flag. */
export const botsSpy = (g: Pick<Game, "map" | "hold" | "ctf" | "teamSize" | "bots">) =>
  g.bots && !g.hold && !g.ctf && g.teamSize >= rules.sideOf && worksOffered(g.map) && !mapTraits(g.map).gentleStart;

/** Once a tick: a side with no spy sends one of its fallen riflemen back as one, and one who has fallen comes back as he was. */
export function postSpies(g: Game) {
  if (g.tick % 15 !== 0 || !botsSpy(g)) return;
  const turns = turnsOf(g),
    bot = (p: Soldier) => !g.humanPlayerIds.includes(p.id);
  for (const p of g.players)
    if (bot(p) && p.hp <= 0 && p.loadout === "spy" && p.pendingLoadout === "spy") {
      p.pendingLoadout = "rifleman";
      turns.next[p.team] = g.tick + rules.againTicks;
    }
  for (const team of ["blue", "red"] as const) {
    if (g.tick < turns.next[team]) continue;
    const ours = g.players.filter((p) => p.team === team && bot(p));
    // One bot a side, and only where no player is one.
    if (ours.some((p) => isSpy(p) || p.pendingLoadout === "spy") || (ours[0] && otherSpies(g, ours[0]))) continue;
    const p = ours.find(
      (q) =>
        q.hp <= 0 &&
        q.loadout === "rifleman" &&
        q.pendingLoadout === "rifleman" &&
        !sectionOf(g, q.id) &&
        kitIssued(g.map, q.faction ?? "british", "spy", g.tanks.enabled),
    );
    if (p) p.pendingLoadout = "spy";
  }
}

/** Every spy's coat, and who is the next bot to take one. */
export function stepSpies(g: Game) {
  advanceSpies(g);
  postSpies(g);
}

const quiet = (g: Game, p: Soldier) =>
  p.target < 0 &&
  p.suppression < 0.3 &&
  p.hp > 0 &&
  !p.downed &&
  !p.aloft &&
  p.tank === undefined &&
  p.mountedGun === undefined &&
  p.sidecar === undefined &&
  !p.artilleryEvade &&
  g.tick >= p.protectedUntil;

function coatJob(g: Game, p: Soldier): Job | undefined {
  let best: Job | undefined,
    near = rules.coat;
  for (const d of g.weaponDrops.list) {
    if (!d.fallen || d.team === p.team) continue;
    const at = dropCenter(d),
      far = dist(at, p);
    if (far >= near || Math.abs(at.y - p.y) > 2.5) continue;
    best = { kind: "coat", at: () => (g.weaponDrops.list.includes(d) ? at : undefined), until: g.tick + rules.coatTicks };
    near = far;
  }
  return best;
}

/** A man he could come up behind: on his feet, on his own ground, not just stabbed at. */
function fair(g: Game, p: Soldier, q: Soldier) {
  if (q.team === p.team || q.hp <= 0 || q.downed || q.aloft || q.away || q.prone || q.tank !== undefined || q.sidecar !== undefined)
    return false;
  if (g.tick < q.protectedUntil || Math.abs(q.y - p.y) > 3 || dist(teamSpawn(g, q.team), q) < rules.spawnClear) return false;
  return g.tick >= (turnsOf(g).left.get(q.id) ?? 0);
}
function workJob(g: Game, p: Soldier): Job | undefined {
  const until = g.tick + rules.jobTicks,
    foe: Team = p.team === "blue" ? "red" : "blue",
    set = g.artillery.enabled ? telephoneOf(g, foe) : undefined;
  if (set && !lineCut(g, foe) && g.tick >= turnsOf(g).line[p.team] && dist(set, p) < rules.line)
    return {
      kind: "line",
      at: () => (lineCut(g, foe) || telephoneOf(g, foe) !== set ? undefined : { ...set, y: groundHeight(set.x, set.z, g.map) }),
      until,
    };
  if (!p.bombed) {
    const gun = enemyGuns(g, p)
      .filter((e) => dist(e.at, p) < rules.gun && !g.grenades.some((b) => b.gun === e.owner))
      .sort((a, b) => dist(a.at, p) - dist(b.at, p))[0];
    if (gun) return { kind: "gun", at: () => (!p.bombed && g.emplacements.get(gun.owner) === gun ? gun.at : undefined), until };
  }
  let victim: Soldier | undefined,
    near = rules.man;
  for (const q of g.players) {
    if (!fair(g, p, q)) continue;
    // One who looks the other way is worth a few steps more.
    const far = dist(p, q) + (behind(q, p, 1.2) ? 0 : 12);
    if (far < near) [victim, near] = [q, far];
  }
  const q = victim;
  return q && { kind: "man", victim: q.id, at: () => (fair(g, p, q) ? { x: q.x, y: q.y, z: q.z } : undefined), until };
}

const facing = (p: Soldier, at: { x: number; z: number }) => Math.atan2(at.x - p.x, p.z - at.z);

/** Walks him to a place, on his route or straight at it when nothing is between. */
function walk(g: Game, p: Soldier, mind: Mind, to: V3, c: Command) {
  const straight = dist(p, to) < 6 && walkSegment(p, to, g.map);
  if (!straight && g.tick >= mind.routeAt) {
    mind.path = pathfind(p, to, g.map, true);
    mind.routeAt = g.tick + rules.routeTicks;
  }
  while (mind.path.length > 1 && dist(p, mind.path[0]) < 1) mind.path.shift();
  const step = straight ? to : mind.path[0];
  if (!step) return false;
  const s = Math.max(0.1, dist(p, step));
  c.x = (step.x - p.x) / s;
  c.z = (step.z - p.z) / s;
  c.yaw = turnToward(p.yaw, facing(p, step), 0.12);
  return true;
}

/** What a bot spy does, or null to leave him to fight as anybody. */
export function spyBotCommand(g: Game, p: Soldier): Command | null {
  if (!isSpy(p) || p.downed || p.hp <= 0 || (!p.coat && !quiet(g, p))) return null;
  let mind = minds.get(p);
  if (!mind) minds.set(p, (mind = { look: 0, path: [], routeAt: 0, behind: 0 }));
  const bomb = p.bombed ? g.grenades.find((b) => b.gun !== undefined && b.actor === p.id && dist(b, p) < rules.clear) : undefined;
  if (bomb) {
    p.mode = "Clear of his bomb";
    if (mind.job) mind.routeAt = 0;
    p.target = -1;
    const c = stroll(p),
      home = teamSpawn(g, p.team);
    if (walk(g, p, mind, { x: home.x, y: groundHeight(home.x, home.z, g.map), z: home.z }, c)) c.sprint = true;
    mind.job = undefined;
    return c;
  }
  let at = mind.job && g.tick < mind.job.until && (mind.job.kind === "coat") === !p.coat ? mind.job.at() : undefined;
  if (!at) {
    if (g.tick < mind.look) return p.coat ? onward(g, p, mind) : null;
    mind.look = g.tick + 20;
    mind.job = p.coat ? workJob(g, p) : coatJob(g, p);
    mind.behind = 0;
    if (mind.job) mind.routeAt = 0;
    at = mind.job?.at();
    if (!at) return p.coat ? onward(g, p, mind) : null;
  }
  const job = mind.job!,
    c = stroll(p),
    far = dist(p, at);
  p.target = -1;
  p.mode = { coat: "Taking a coat", line: "To their telephone", gun: "To their gun", man: "Behind a man" }[job.kind];
  if (job.kind === "man") return stalk(g, p, mind, g.players[job.victim!], c);
  // In reach: his hands do the rest. Looked at beside a body, he waits.
  const work = spyWork(g, p);
  if (work === (job.kind === "gun" ? "bomb" : job.kind) && !p.spied && far < spyRules.bomb.reach) {
    c.yaw = turnToward(p.yaw, facing(p, at), 0.12);
    c.interact = true;
    if (work === "line" && (p.spying?.ticks ?? 0) > spyRules.line.ticks - 10) turnsOf(g).line[p.team] = g.tick + rules.lineAgainTicks;
    return c;
  }
  if (!walk(g, p, mind, at, c)) mind.job = undefined;
  // To a body he runs; in the coat he walks like one of them.
  if (job.kind === "coat") c.sprint = far > 5;
  return c;
}
/** With nothing to do near him he walks on among them to the flag he was sent to, and there he drops the part and fights. */
function onward(g: Game, p: Soldier, mind: Mind) {
  const flag = g.sectors[p.objective],
    c = stroll(p);
  if (!flag || dist(p, flag) < rules.flag) return null;
  p.target = -1;
  p.mode = "Among them";
  return walk(g, p, mind, { x: flag.x, y: flag.y ?? groundHeight(flag.x, flag.z, g.map), z: flag.z }, c) ? c : null;
}
const stroll = (p: Soldier): Command => ({ ...idle(), yaw: p.yaw, pitch: 0 });

function stalk(g: Game, p: Soldier, mind: Mind, q: Soldier, c: Command): Command {
  const far = dist(p, q),
    player = g.humanPlayerIds.includes(q.id),
    knife = meleeRules.takedown;
  if (far < rules.player.near) mind.behind++;
  if (mind.behind > rules.patience.ticks) turnsOf(g).left.set(q.id, g.tick + rules.patience.awayTicks);
  const ready = !player || mind.behind >= rules.player.ticks;
  // To just behind his back, and no nearer to a player until he has had his while.
  const gap = ready ? 1.1 : 3.2,
    back = { x: q.x - Math.sin(q.yaw) * gap, y: q.y, z: q.z + Math.cos(q.yaw) * gap };
  // Near enough behind him, he stands; where no ground is behind him, he comes only so near.
  const open = walkSegment(q, back, g.map),
    there = far < gap + 0.4 && (!open || behind(q, p, knife.back));
  if (!there && dist(p, back) > 0.4 && !walk(g, p, mind, open ? back : q, c)) mind.job = undefined;
  if (far > 3) return c;
  c.yaw = turnToward(p.yaw, facing(p, q), 0.2);
  if (
    ready &&
    far < knife.range &&
    behind(q, p, knife.back) &&
    Math.abs(angleDelta(p.yaw, facing(p, q))) < knife.halfAngle * 0.7 &&
    meleeReady(g, p) &&
    // Not with another of them looking on, unless it is a player: he has had his warning.
    (player || !watchedBy(g, p, spyRules.witness, q.id))
  ) {
    c.melee = true;
    if (player) turnsOf(g).left.set(q.id, g.tick + rules.player.againTicks);
  }
  return c;
}
