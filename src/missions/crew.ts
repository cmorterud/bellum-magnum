// The enemy's men in a mission: brought on where the script wants them, each
// with a post to hold or a player to hunt.
import { dist, mantleLanding } from "../map";
import { turnToward } from "../awareness";
import type { Command } from "../command";
import { horseTakes } from "../cavalry/horse";
import type { V3 } from "../engine/vec";
import type { Game } from "../simulation";
import { weaponProfile } from "../weapons";
import type { Difficulty, Soldier } from "../sim-types";
import { kitRaider } from "./raider";
import type { CrewRole, MissionGoal, MissionState, Post } from "./types";

export const standing = (p: Soldier | undefined): p is Soldier => !!p && p.hp > 0 && !p.downed;
export const never = Number.MAX_SAFE_INTEGER;
/** Where a man off the field is kept, out of sight and reach of everyone. */
export const nowhere = -500;

/** One of the party: a player, or the man who fills in for a player who isn't there (MissionState.partner, or MissionState.crewmen). */
export const isPlayer = (g: Pick<Game, "humanPlayerIds" | "mission">, p: Pick<Soldier, "id">) =>
  g.humanPlayerIds.includes(p.id) || g.mission?.partner === p.id || !!g.mission?.crewmen?.includes(p.id);
export const players = (g: Pick<Game, "humanPlayerIds" | "mission" | "players">) => {
  const { partner, crewmen = [] } = g.mission ?? {};
  const ids = [...g.humanPlayerIds, ...(partner === undefined ? crewmen : [partner, ...crewmen])];
  return ids.map((id) => g.players[id]).filter((p): p is Soldier => !!p);
};
/** Off the ground and out of reach: under a parachute or in an aeroplane. */
export const off = (p: Pick<Soldier, "chute" | "aloft">) => p.chute !== undefined || !!p.aloft;
/** Whether nobody is left standing to help him, and he may still get up by himself. */
export const canStandAgain = (g: Game, p: Soldier) =>
  !!g.mission && g.mission.winds > 0 && !!p.downed && !players(g).some((q) => q !== p && standing(q) && !off(q));
/** The goal this man could work at from where he stands. */
export function goalInReach(g: Pick<Game, "mission">, p: Soldier): MissionGoal | undefined {
  if (p.aloft) return undefined;
  return g.mission?.goals
    .filter((q) => q.open && !q.done && !q.place && dist(q, p) <= q.reach && Math.abs(q.y - p.y) < 1.3)
    .sort((a, b) => dist(a, p) - dist(b, p))[0];
}
export const enemies = (g: Game) => g.players.filter((p) => p.team !== g.map.mission!.team);
export const onDifficulty = <T>(g: Game, by: Record<Difficulty, T>) => by[g.botSettings.difficulty] ?? by.regular;
/**
 * How many of something for the party there is: what the level says for one
 * player, and this share of it more for each friend beside them. Players only:
 * a man who fills in for one doesn't count.
 */
export const forParty = (g: Game, by: Record<Difficulty, number>, each = 0.35) =>
  Math.round(onDifficulty(g, by) * (1 + each * Math.max(0, g.humanPlayerIds.length - 1)));

export const apart = (a: V3, b: V3) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.6, a.z - b.z);
export const nearestPlayer = (g: Game, at: V3) =>
  players(g)
    .filter((p) => standing(p) && !off(p))
    .sort((a, b) => apart(a, at) - apart(b, at))[0] as Soldier | undefined;

/** Whether he has fired since the last whole tick: at 60 Hz a player's round may go on the half step before it. */
export const firedSince = (g: Pick<Game, "tick">, p: Pick<Soldier, "lastShotAt">) => g.tick - (p.lastShotAt ?? -Infinity) < 1;

/** A handful of men against a whole crew take fewer of the hits that would drop a soldier in a battle. */
export const hurt = { recruit: 0.3, regular: 0.4, veteran: 0.42 };
/** The man who fills in is nobody's to steer, so he is given more rope still. */
const partnerHurt = 0.55;
/** What the first, second and third player on foot take of it while another flies over them (Eye in the Sky): one alone has nobody to help him up. */
const footHurt = [0.62, 0.75, 0.8];
const onFoot = (g: Game) => (g.mission?.eye ? (footHurt[players(g).filter((q) => !q.aloft).length - 1] ?? 1) : 1);
/** How much of a wound to a man on horseback his horse takes. */
const horseHurt = { recruit: 0.6, regular: 0.75, veteran: 1.1 };
// A man who has just gone down is let be for as long as getting up by himself takes.
const mercy = 4.5 * 30;
export function missionHurt(g: Game, victim: Soldier, source: number, amount = 0) {
  // Whoever is up in an aeroplane is not hit: the aeroplane is.
  if (victim.aloft) return 0;
  const by = g.players[source];
  if (!isPlayer(g, victim) || !by || by.team === victim.team) return 1;
  if (victim.downed && g.tick - victim.downed.since < mercy) return 0;
  const share = onDifficulty(g, hurt) * (g.map.mission?.hurt ?? 1) * (g.mission?.partner === victim.id ? partnerHurt : onFoot(g));
  return victim.horse ? share * horseTakes(victim, amount * share * onDifficulty(g, horseHurt), g.tick) : share;
}

/** Takes a man off the field without a death. */
export function sendAway(p: Soldier) {
  p.hp = 0;
  p.downed = p.tending = null;
  p.away = true;
  p.path = [];
  p.horse = p.thrown = p.behind = undefined;
  p.y = nowhere;
  p.vx = p.vz = 0;
  p.respawnAt = never;
  p.mode = "Respawn";
}

/** Puts a man on the field here, whole and with a fresh kit. */
export function placeAt(g: Game, p: Soldier, at: Post) {
  g.respawn(p);
  p.x = at.x;
  p.y = at.y;
  p.z = at.z;
  if (at.yaw !== undefined) p.yaw = at.yaw;
  p.pitch = 0;
  kitRaider(g, p);
}

// How long a fallen man lies before he may come on again as another.
const lies = 7 * 30;

/** Brings a man on at a place with something to do, if one is to be had. */
export function bringOn(g: Game, m: MissionState, at: Post, role: CrewRole): Soldier | undefined {
  const free = enemies(g).filter((p) => p.hp <= 0 && (p.away || !p.lastDeath || g.tick - p.lastDeath.tick > lies));
  // Someone who hasn't been seen yet, before the longest dead.
  const p = free.sort((a, b) => Number(!!b.away) - Number(!!a.away) || (a.lastDeath?.tick ?? 0) - (b.lastDeath?.tick ?? 0))[0];
  if (!p) return undefined;
  placeAt(g, p, at);
  p.protectedUntil = g.tick;
  m.roles[p.id] = role;
  return p;
}

export const hunters = (g: Game, m: MissionState) => enemies(g).filter((p) => p.hp > 0 && m.roles[p.id]?.kind === "hunt");

/**
 * After a player who has got up out of the trench: no route leads up its
 * side, so he makes straight for him and climbs, as a man at the parapet does.
 */
export function climbOut(g: Game, p: Soldier, c: Command, to: V3 | undefined = nearestPlayer(g, p)): Command {
  if (!g.map.terrain || !to || to.y - p.y < 1 || p.path.length || p.hop || p.fall || p.downed) return c;
  if (p.mantle) return c;
  const d = Math.max(0.1, dist(p, to)),
    way = { x: (to.x - p.x) / d, z: (to.z - p.z) / d };
  const mantle = g.tick >= p.nextMantle && !!mantleLanding(p, way, g.map);
  return { ...c, ...way, yaw: Math.atan2(way.x, -way.z), fire: false, aim: false, crouch: false, prone: false, sprint: false, mantle };
}

/** At his post with nobody in sight he looks where he was put to look. */
export function crewBotCommand(g: Game, p: Soldier, c: Command): Command {
  const role = g.mission?.roles[p.id];
  if (role?.kind === "hunt") return climbOut(g, p, c);
  // Bombing the charge would do the players' work for them: they come to pull it out by hand.
  if (role?.kind === "pull") return { ...c, grenade: false };
  // Off her while he can: he looks where he is going and shoots at nobody.
  if (role?.kind === "flee")
    return { ...c, fire: false, aim: false, grenade: false, melee: false, crouch: false, prone: false, sprint: true };
  if (role?.kind !== "post" || p.target >= 0 || c.fire || dist(p, role.at) > 1.2) return c;
  if (p.awareness.observed && g.tick - p.awareness.seenAt < 90) return c;
  const sweep = Math.sin((g.tick + p.id * 97) / 70) * 0.7;
  return { ...c, x: 0, z: 0, yaw: turnToward(p.yaw, (role.at.yaw ?? p.yaw) + (role.at.yaw === undefined ? 0 : sweep), 0.03), pitch: 0 };
}

type Part = { goal: V3; press: boolean; facing: number; low: boolean; over?: undefined };
/** Where one of the enemy's men is to go (src/bot-brain.ts follows it). */
export function crewPart(g: Game, p: Soldier): Part | undefined {
  const role = g.mission?.roles[p.id];
  if (!role) return undefined;
  if (role.kind === "post") {
    const { x, y, z, yaw } = role.at;
    return { goal: { x, y, z }, press: false, facing: yaw ?? p.yaw, low: false };
  }
  if (role.kind === "flee") {
    const out = g.mission!.goals.find((q) => q.place && !q.done) ?? p;
    return { goal: { x: out.x, y: out.y, z: out.z }, press: true, facing: p.yaw, low: false };
  }
  // Straight at a place the enemy holds.
  if (role.kind === "run") return { goal: role.goal, press: false, facing: p.yaw, low: false };
  if (role.kind === "storm") return { goal: role.goal, press: true, facing: p.yaw, low: false };
  // Straight for the charge, shooting as he comes.
  if (role.kind === "pull") return { goal: role.goal, press: true, facing: p.yaw, low: false };
  const prey = nearestPlayer(g, p);
  if (!prey) return { goal: { x: p.x, y: p.y, z: p.z }, press: false, facing: p.yaw, low: false };
  const here = p.target >= 0 && dist(prey, p) < 14 && Math.abs(prey.y - p.y) < 2;
  const at = here ? p : prey;
  return { goal: { x: at.x, y: at.y, z: at.z }, press: !here, facing: p.yaw, low: false };
}

/** Sights, trigger and magazine for a man who is carried along: the rest of his tick is the machine's. */
export function gunAloft(g: Game, p: Soldier, c: Command) {
  p.triggerPressed = c.fire && !g.mission!.result;
  p.triggerHeld = c.fire;
  const profile = weaponProfile(p);
  if (p.reloadAt && g.tick >= p.reloadAt) {
    const n = Math.min(profile.magazine - p.ammo, p.reserve);
    p.ammo += n;
    p.reserve -= n;
    p.reloadAt = 0;
  } else if (!p.reloadAt && p.ammo < profile.magazine && p.reserve > 0 && (c.reload || p.ammo === 0)) {
    p.reloadAt = g.tick + profile.reloadTicks;
    g.emit({ type: "reload", actor: p.id });
  }
}
