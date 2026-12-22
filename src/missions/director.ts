// Runs a mission inside the battle's own tick (src/simulation.ts): who is on
// the field, the work at its goals, men down and getting up, and when it is
// over. What happens is the script's (src/missions/scripts.ts).
import { dist } from "../map";
import type { MapDefinition } from "../map";
import type { Command } from "../command";
import { switchWeapon } from "../loadouts";
import type { Game } from "../simulation";
import type { Soldier, Team } from "../sim-types";
import { enemies, isPlayer, never, onDifficulty, placeAt, players, sendAway, standing } from "./crew";
import { finish } from "./flow";
import { scripts } from "./scripts";
import type { MissionGoal, MissionState } from "./types";

export const missionRules = {
  // How often a man with nobody left standing to help him gets himself up again, and how long it takes him.
  winds: { recruit: 3, regular: 2, veteran: 1 },
  riseTicks: 3 * 30,
  riseHp: 45,
};

export function createMission(map: MapDefinition): MissionState | undefined {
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
    roles: {},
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
  scripts[m.id].begin(g, m);
}
const startOf = (g: Game, p: Soldier) => g.map.mission!.start[p.teamIndex % g.map.mission!.start.length];

// Seats fill and empty as players come and go: a newcomer comes in beside
// someone on his feet, and nobody plays for a player who has left.
function seats(g: Game) {
  for (const p of own(g)) {
    if (isPlayer(g, p)) {
      if (p.away) {
        const mate = players(g).find((q) => q !== p && standing(q) && q.chute === undefined);
        placeAt(g, p, mate ? { x: mate.x, y: mate.y, z: mate.z, yaw: mate.yaw } : startOf(g, p));
      }
      // He may be put down, patched up and put down again.
      p.downedThisLife = p.dressed = false;
    } else if (!p.away) sendAway(p);
  }
  for (const p of g.players) if (p.hp <= 0) p.respawnAt = never;
}

/** Whether nobody is left to help him, and he may still get up by himself. */
export const canRise = (g: Game, p: Soldier) =>
  !!g.mission && g.mission.winds > 0 && !!p.downed && !players(g).some((q) => q !== p && standing(q) && q.chute === undefined);
/** The last man down: holding Interact gets him up again instead of giving up. */
export function riseAlone(g: Game, p: Soldier, c: Command) {
  const m = g.mission!;
  if (!isPlayer(g, p) || !p.downed) return;
  if (!canRise(g, p)) {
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

/** The goal this man could work at from where he stands. */
export function goalInReach(g: Pick<Game, "mission">, p: Soldier): MissionGoal | undefined {
  return g.mission?.goals
    .filter((q) => q.open && !q.done && !q.place && dist(q, p) <= q.reach && Math.abs(q.y - p.y) < 1.3)
    .sort((a, b) => dist(a, p) - dist(b, p))[0];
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
  scripts[m.id].done(g, m, goal, p);
  return true;
}
/** A player the script moves itself (under a parachute): his tick is done. */
export function carryPlayer(g: Game, p: Soldier, c: Command): boolean {
  const m = g.mission!;
  if (!isPlayer(g, p) || !scripts[m.id].carry?.(g, m, p, c)) return false;
  p.yaw = c.yaw;
  p.pitch = Math.max(-1.1, Math.min(1.1, c.pitch));
  p.triggerPressed = p.triggerHeld = false;
  c.x = c.z = 0;
  c.fire = c.aim = c.sprint = false;
  return true;
}

export const playEnemy = (g: Game, p: Soldier): Command | undefined => {
  const m = g.mission!;
  return p.team === g.map.mission!.team ? undefined : scripts[m.id].play?.(g, m, p);
};

/** Once a tick, after everyone has moved: the winner once the last scene is over. */
export function advanceMission(g: Game): Team | undefined {
  const m = g.mission,
    plan = g.map.mission;
  if (!m || !plan || g.phase !== "playing") return undefined;
  m.began ||= g.tick;
  if (!m.result) seats(g);
  scripts[m.id].tick(g, m);
  if (!m.result) judge(g, m, plan.seconds);
  if (!m.result || g.tick < m.curtain!) return undefined;
  return m.result === "won" ? plan.team : plan.team === "blue" ? "red" : "blue";
}
function judge(g: Game, m: MissionState, seconds: number) {
  const party = players(g);
  if (!party.length) return;
  if (g.tick - m.began >= seconds * 30) return finish(g, m, "failed", "You ran out of time");
  const aboard = party.filter((p) => p.hp > 0 && m.out[p.id] === undefined);
  if (aboard.some((p) => standing(p) || canRise(g, p))) return;
  // Those who got away wait for nobody who can't be reached any more.
  if (Object.keys(m.out).length) finish(g, m, "won", "Not everyone came back");
  else finish(g, m, "failed", party.length > 1 ? "Everyone is down" : "You were killed");
}
