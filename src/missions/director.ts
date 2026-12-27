import type { MapDefinition } from "../map";
import type { Command } from "../command";
import { switchWeapon } from "../loadouts";
import type { Game } from "../simulation";
import type { Soldier, Team } from "../sim-types";
import { canStandAgain, enemies, goalInReach, isPlayer, never, off, onDifficulty, placeAt, players, sendAway, standing } from "./crew";
import { finish } from "./flow";
import { newPace, stepPace } from "./pacing";
import { missionScript } from "./scripts";
import type { MissionResume, MissionState } from "./types";

export const missionRules = {
  // How often a man with nobody left standing to help him gets himself up again, and how long it takes him.
  winds: { recruit: 3, regular: 2, veteran: 1 },
  riseTicks: 3 * 30,
  riseHp: 45,
};

export function createMission(map: MapDefinition, attempt?: number, seed = 12345, from?: MissionResume): MissionState | undefined {
  const plan = map.mission;
  if (!plan) return undefined;
  return {
    id: plan.id,
    stage: "",
    since: 0,
    began: 0,
    goals: [],
    orders: "",
    winds: 0,
    rising: {},
    out: {},
    tally: {},
    // The same guards at the same posts as when they failed.
    seed: from?.seed ?? seed,
    ...(from ? { step: from.step, before: { spent: from.spent, goes: from.goes } } : {}),
    pace: newPace(),
    roles: {},
    ...(attempt ? { attempt } : {}),
  };
}
const own = (g: Game) => g.players.filter((p) => p.team === g.map.mission!.team);

/** Sets the field once every soldier exists: the players in their places, the watch at its posts. */
export function beginMission(g: Game) {
  const m = g.mission;
  if (!m) return;
  for (const p of enemies(g)) sendAway(p);
  for (const p of own(g))
    if (isPlayer(g, p)) placeAt(g, p, startOf(g, p));
    else sendAway(p);
  m.winds = onDifficulty(g, missionRules.winds);
  const script = missionScript(m.id);
  script.begin(g, m);
  if (m.before) script.steps?.find((s) => s.id === m.step)?.set(g, m);
}
const startOf = (g: Game, p: Soldier) => g.map.mission!.start[p.teamIndex % g.map.mission!.start.length];

// Seats fill and empty as players come and go: a newcomer comes in beside
// someone on his feet, and nobody plays for a player who has left.
function seats(g: Game) {
  for (const p of own(g)) {
    if (isPlayer(g, p)) {
      // A bot of ours the script had out there was in this seat: the newcomer comes in as himself.
      const taken = !!g.mission!.roles[p.id] && g.humanPlayerIds.includes(p.id);
      if (taken) delete g.mission!.roles[p.id];
      if (p.away || taken) {
        const mate = players(g).find((q) => q !== p && standing(q) && !off(q));
        placeAt(g, p, mate ? { x: mate.x, y: mate.y, z: mate.z, yaw: mate.yaw } : startOf(g, p));
      }
      // He may be put down, patched up and put down again.
      p.downedThisLife = p.dressed = false;
      // A man of ours the script has put out there stays.
    } else if (!p.away && p.id !== g.mission!.tally.casualty && !g.mission!.roles[p.id]) sendAway(p);
  }
  for (const p of g.players) if (p.hp <= 0) p.respawnAt = never;
}

/** The last man down: holding Interact gets him up again instead of giving up. */
export function riseAlone(g: Game, p: Soldier, c: Command) {
  const m = g.mission!;
  if (!isPlayer(g, p) || !p.downed) return;
  if (!canStandAgain(g, p)) {
    delete m.rising[p.id];
    // With friends about there is nothing to give up for.
    c.interact = false;
    return;
  }
  const held = c.interact ? (m.rising[p.id] ?? 0) + 1 : 0;
  m.rising[p.id] = held;
  c.interact = false;
  if (held < missionRules.riseTicks) return;
  delete m.rising[p.id];
  m.winds--;
  p.downed = null;
  p.hp = missionRules.riseHp;
  p.protectedUntil = g.tick + 45;
  if (p.inventory && p.equippedSlot === "sidearm") switchWeapon(p, "primary", g.tick);
  g.emit({ type: "mission", phase: "up", actor: p.id });
}

/** Holding Interact at a goal: he stands to it until it is done. Returns true while he does. */
export function workGoal(g: Game, p: Soldier, c: Command): boolean {
  if (!c.interact || !isPlayer(g, p) || p.mantle || p.melee || p.mountedGun !== undefined) return false;
  const m = g.mission!,
    goal = goalInReach(g, p);
  if (!goal) return false;
  c.x = c.z = 0;
  c.fire = c.aim = c.sprint = c.grenade = c.smoke = c.melee = c.mantle = false;
  c.equip = undefined;
  if (++goal.progress < goal.ticks) return true;
  goal.done = true;
  g.emit({ type: "mission", phase: "goal", goal: goal.id, label: goal.label, actor: p.id });
  missionScript(m.id).done(g, m, goal, p);
  return true;
}
/** Between two whole ticks whoever is up in an aeroplane goes half a tick on with it, or his view would jerk along. */
export function rideAlong(g: Game, p: Soldier, c: Command) {
  if (g.mission && missionScript(g.mission.id).halfway?.(g, g.mission, p, c)) return true;
  const own = p.aloft && p.hp > 0 && g.mission?.planes?.find((q) => q.side === "ours");
  if (!own) return false;
  p.x += own.vx / 2;
  p.y += own.vy / 2;
  p.z += own.vz / 2;
  return true;
}
/** A man the script moves itself (under a parachute, or a player in an aeroplane): his tick is done. */
export function carryPlayer(g: Game, p: Soldier, c: Command): boolean {
  const m = g.mission!;
  if (!(isPlayer(g, p) || p.chute !== undefined) || !missionScript(m.id).carry?.(g, m, p, c)) return false;
  p.yaw = c.yaw;
  p.pitch = Math.max(-1.1, Math.min(1.1, c.pitch));
  if (p.horse) return true;
  if (!p.aloft) p.triggerPressed = p.triggerHeld = false;
  c.x = c.z = 0;
  c.fire = c.aim = c.sprint = false;
  return true;
}

/** The command for a man no player drives, where the script plays him itself. */
export const playScripted = (g: Game, p: Soldier): Command | undefined => {
  const m = g.mission!;
  return missionScript(m.id).play?.(g, m, p);
};

/** What a player does with nobody at the keys, where a mission has more to it than a bot knows. */
export const playsItself = (g: Game, p: Soldier): Command | undefined => g.mission && missionScript(g.mission.id).bySelf?.(g, g.mission, p);

/** Once a tick, after everyone has moved: the winner once the last scene is over. */
export function advanceMission(g: Game): Team | undefined {
  const m = g.mission,
    plan = g.map.mission;
  if (!m || !plan || g.phase !== "playing") return undefined;
  m.began ||= g.tick;
  if (!m.result) seats(g);
  const script = missionScript(m.id);
  if (!m.result) stepPace(g, m, script.beats);
  script.tick(g, m);
  if (!m.result) judge(g, m, plan.seconds);
  if (!m.result || g.tick < m.curtain!) return undefined;
  return m.result === "won" ? plan.team : plan.team === "blue" ? "red" : "blue";
}
function judge(g: Game, m: MissionState, seconds: number) {
  const party = players(g);
  if (!party.length) return;
  if (g.tick - m.began >= seconds * 30) return finish(g, m, "failed", "You ran out of time");
  const aboard = party.filter((p) => p.hp > 0 && m.out[p.id] === undefined);
  if (aboard.some((p) => standing(p) || canStandAgain(g, p))) return;
  // Those who got away wait for nobody who can't be reached any more.
  if (Object.keys(m.out).length) finish(g, m, "won", "You did it, but not everyone made it");
  else finish(g, m, "failed", party.length > 1 ? "Everyone is down" : "You were killed");
}
