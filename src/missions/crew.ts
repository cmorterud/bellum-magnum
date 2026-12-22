// The enemy's men in a mission: brought on where the script wants them, each
// with a post to hold or a player to hunt.
import { dist } from "../map";
import { turnToward } from "../awareness";
import type { Command } from "../command";
import type { V3 } from "../engine/vec";
import type { Game } from "../simulation";
import type { Difficulty, Soldier } from "../sim-types";
import type { CrewRole, MissionState, Post } from "./types";

export const standing = (p: Soldier | undefined): p is Soldier => !!p && p.hp > 0 && !p.downed;
export const never = Number.MAX_SAFE_INTEGER;
/** Where a man off the field is kept, out of sight and reach of everyone. */
export const nowhere = -500;

export const isPlayer = (g: Pick<Game, "humanPlayerIds">, p: Pick<Soldier, "id">) => g.humanPlayerIds.includes(p.id);
export const players = (g: Game) => g.humanPlayerIds.map((id) => g.players[id]).filter((p): p is Soldier => !!p);
export const enemies = (g: Game) => g.players.filter((p) => p.team !== g.map.mission!.team);
export const onDifficulty = <T>(g: Game, by: Record<Difficulty, T>) => by[g.botSettings.difficulty] ?? by.regular;

export const apart = (a: V3, b: V3) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.6, a.z - b.z);
export const nearestPlayer = (g: Game, at: V3) =>
  players(g)
    .filter((p) => standing(p) && p.chute === undefined)
    .sort((a, b) => apart(a, at) - apart(b, at))[0] as Soldier | undefined;

/** Whether he has fired since the last whole tick: at 60 Hz a player's round may go on the half step before it. */
export const firedSince = (g: Pick<Game, "tick">, p: Pick<Soldier, "lastShotAt">) => g.tick - (p.lastShotAt ?? -Infinity) < 1;

/** A handful of men against a whole crew take fewer of the hits that would drop a soldier in a battle. */
export const hurt = { recruit: 0.3, regular: 0.4, veteran: 0.42 };
export const missionHurt = (g: Game, victim: Soldier, source: number) =>
  isPlayer(g, victim) && g.players[source] && g.players[source].team !== victim.team ? onDifficulty(g, hurt) : 1;

/** Takes a man off the field without a death. */
export function sendAway(p: Soldier) {
  p.hp = 0;
  p.downed = p.tending = null;
  p.away = true;
  p.path = [];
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

/** At his post with nobody in sight he looks where he was put to look. */
export function crewBotCommand(g: Game, p: Soldier, c: Command): Command {
  const role = g.mission?.roles[p.id];
  // Bombing the charge would do the players' work for them: they come to pull it out by hand.
  if (role?.kind === "pull") return { ...c, grenade: false };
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
  // Straight for the charge, shooting as he comes.
  if (role.kind === "pull") return { goal: role.goal, press: true, facing: p.yaw, low: false };
  const prey = nearestPlayer(g, p);
  if (!prey) return { goal: { x: p.x, y: p.y, z: p.z }, press: false, facing: p.yaw, low: false };
  const here = p.target >= 0 && dist(prey, p) < 14 && Math.abs(prey.y - p.y) < 2;
  const at = here ? p : prey;
  return { goal: { x: at.x, y: at.y, z: at.z }, press: !here, facing: p.yaw, low: false };
}
