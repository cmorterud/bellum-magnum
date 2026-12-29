// The end of a battle on the field itself: the fight is decided, the guns die
// away, the winners cheer and the beaten give up, and the players still walk
// about for a few seconds before the results.
//
// Without it a battle stopped dead on the tick that decided it. The game's
// phase goes "playing", "ending", "ended". Nothing that belongs to the fight
// runs while it is ending: no score, no flag, no shell called, nobody hurt and
// nobody back from the dead. A battle nobody watches (tests, bot matches) has
// closingTicks 0 and ends at once; a mission has its own last scene
// (src/missions/flow.ts) and does too.
import { advanceArtillery } from "./artillery";
import { idle, type Command } from "./command";
import { dismount } from "./emplacements";
import { dist } from "./engine/vec";
import { switchWeapon } from "./loadouts";
import { cancelMelee } from "./melee";
import { isPrisoner } from "./prisoner";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { layDown } from "./weapon-drops";

export const closeRules = {
  ticks: 12 * 30,
  // The last bot still firing stops this long after the end. They stop one by one.
  dying: 80,
  // From when a man stops firing to when he gives up or cheers.
  breath: [14, 50],
  // A winner this near a man who gave up keeps an eye on him instead of cheering.
  guard: 9,
  // Rifles thrown down near a player lie on the ground; the rest only leave the hands.
  seen: 40,
  thrown: 12,
  // Health of a wounded player who is helped to his feet.
  helpedUp: 40,
};

export interface BattleClose {
  at: number;
  until: number;
  /** Rifles thrown down so far. */
  thrown?: number;
}
type Closing = Pick<Game, "phase" | "close">;
/** The end of the battle, while it is playing out on the field. */
export const closingNow = (g: Closing): BattleClose | undefined => (g.phase === "ending" ? g.close : undefined);

const share = (id: number, salt: number) => (Math.imul(id + 1, 2654435761 + salt * 40503) >>> 0) / 2 ** 32;
/** When a bot stops firing, and when he then cheers or gives up. */
export function closeTimes(id: number, c: BattleClose) {
  const stops = c.at + Math.round(share(id, 1) ** 1.4 * closeRules.dying),
    [least, most] = closeRules.breath;
  return { stops, acts: stops + Math.round(least + share(id, 2) * (most - least)) };
}

type Standing = Pick<Game, "phase" | "close" | "winner" | "humanPlayerIds">;
/** Whether a man has given up by this tick: any bot of the beaten side who is on his feet. */
export function givenUp(g: Standing, p: Soldier, tick: number): number | undefined {
  const c = g.phase === "playing" ? undefined : g.close;
  if (!c || g.winner === "draw" || p.team === g.winner || !free(p) || g.humanPlayerIds.includes(p.id)) return undefined;
  const { acts } = closeTimes(p.id, c);
  return tick >= acts ? acts : undefined;
}
/** When a winner began to cheer, if he does. */
export function cheering(g: Standing & Pick<Game, "players">, p: Soldier, tick: number): number | undefined {
  const c = g.phase === "playing" ? undefined : g.close;
  if (!c || p.team !== g.winner || !free(p) || g.humanPlayerIds.includes(p.id)) return undefined;
  const { acts } = closeTimes(p.id, c);
  return tick >= acts && !guarded(g, p) ? acts : undefined;
}
// On his own feet with his hands his own.
const free = (p: Soldier) =>
  p.hp > 0 &&
  !p.downed &&
  p.tank === undefined &&
  p.sidecar === undefined &&
  p.mountedGun === undefined &&
  !p.mantle &&
  !p.fall &&
  !p.hop &&
  !p.horse &&
  !p.slide;

/** The nearest man of the other side close enough for a winner to stand guard over. */
function guarded(g: Standing & Pick<Game, "players">, p: Soldier): Soldier | undefined {
  let near: Soldier | undefined,
    far = closeRules.guard;
  for (const q of g.players) {
    if (q.team === p.team || !free(q) || g.humanPlayerIds.includes(q.id)) continue;
    const d = dist(p, q);
    if (d < far && Math.abs(q.y - p.y) < 2.5) [near, far] = [q, d];
  }
  return near;
}

/** The battle is won, lost or drawn: it ends here, or plays out first where somebody is there to see it. */
export function decideBattle(g: Game, winner?: Game["winner"]) {
  const { blue, red } = g.scores;
  g.winner = winner ?? (blue === red ? "draw" : blue > red ? "blue" : "red");
  for (const p of g.players) {
    cancelMelee(g, p);
    p.meleeThreat = null;
    p.throwAction = null;
    p.throwUntil = 0;
  }
  g.artillery.missions = [];
  g.assaults.missions = [];
  if (g.closingTicks > 0 && !g.mission) beginClose(g);
  else endBattle(g);
}
export function endBattle(g: Game) {
  g.phase = "ended";
  g.projectiles = [];
  g.grenades = [];
  g.artillery.shells = [];
  g.smokeClouds = [];
  g.emit({ type: "end", winner: g.winner });
}
// From now until `close.until` it only plays out.
function beginClose(g: Game) {
  g.phase = "ending";
  g.close = { at: g.tick, until: g.tick + g.closingTicks };
  for (const p of g.players) {
    if (p.hp <= 0) continue;
    // A player who lies wounded is helped to his feet; the rest of the wounded lie quiet.
    if (p.downed && g.humanPlayerIds.includes(p.id)) {
      p.downed = null;
      p.hp = Math.max(p.hp, closeRules.helpedUp);
      if (p.equippedSlot === "sidearm" && p.inventory && p.loadout !== "emplacement" && p.loadout !== "mortar")
        switchWeapon(p, "primary", g.tick);
    }
    if (p.tending) {
      const q = g.players[p.tending.target];
      if (q?.downed?.rescuer === p.id) q.downed.rescuer = undefined;
      p.tending = null;
    }
  }
  g.emit({ type: "decided", winner: g.winner, ticks: g.closingTicks });
}

/** What is left of a player's orders: walking, looking, climbing, and getting out of what he is in. */
export function handsDown({ x, z, yaw, pitch, sprint, crouch, prone, mantle, interact, drive, firstPerson, nameSeed }: Command): Command {
  return { ...idle(), x, z, yaw, pitch, sprint, crouch, prone, mantle, interact, drive, firstPerson, nameSeed };
}

/** Nobody fights on: what a man does with his hands now. Undefined before the battle is decided. */
export function closeCommand(g: Game, p: Soldier, input: Command | undefined): Command | undefined {
  const c = closingNow(g);
  if (!c) return undefined;
  const human = g.humanPlayerIds.includes(p.id);
  if (human || input) {
    return handsDown(
      input ?? {
        ...idle(),
        yaw: p.yaw,
        pitch: p.pitch,
        crouch: p.crouched,
        prone: p.prone,
        firstPerson: p.command.firstPerson,
      },
    );
  }
  const { stops, acts } = closeTimes(p.id, c),
    still: Command = { ...idle(), yaw: p.yaw, pitch: p.pitch };
  if (p.downed) return { ...still, prone: p.prone };
  if (g.tick < stops) {
    // The rounds he had ready, at whoever he was firing at.
    const was = p.command,
      firing = p.target >= 0 && (was.fire || was.aim);
    return { ...still, aim: firing, fire: firing && g.tick % 6 < 3, crouch: p.crouched, prone: p.prone };
  }
  if (p.mountedGun !== undefined) dismount(g, p);
  p.target = -1;
  p.path = [];
  if (g.tick < acts) return { ...still, pitch: p.pitch * 0.9, crouch: p.crouched, prone: p.prone };
  // Up out of cover. The beaten turn to whoever has beaten them, and the winners to the men they hold.
  const face = g.winner === "draw" ? undefined : p.team === g.winner ? guarded(g, p) : nearestVictor(g, p);
  return { ...still, yaw: face ? turned(p.yaw, Math.atan2(face.x - p.x, -(face.z - p.z)), 0.13) : p.yaw, pitch: p.pitch * 0.85 };
}
function nearestVictor(g: Game, p: Soldier) {
  let near: Soldier | undefined,
    far = 60;
  for (const q of g.players) {
    if (q.team === p.team || q.hp <= 0) continue;
    const d = dist(p, q);
    if (d < far) [near, far] = [q, d];
  }
  return near;
}
function turned(from: number, to: number, most: number) {
  const by = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-most, Math.min(most, by));
}

/** Runs once a tick while the battle is ending, and ends it. */
export function advanceClose(g: Game) {
  const c = closingNow(g);
  if (!c) return;
  // Shells already on their way still land.
  advanceArtillery(g);
  for (const p of g.players) {
    if (givenUp(g, p, g.tick) !== g.tick) continue;
    const near = g.humanPlayerIds.some((id) => dist(g.players[id], p) < closeRules.seen);
    if (near && (c.thrown ?? 0) < closeRules.thrown && layDown(g, p)) c.thrown = (c.thrown ?? 0) + 1;
  }
  if (g.tick >= c.until) endBattle(g);
}

/** Ends it now: a solo player who has seen enough. */
export function skipClose(g: Game) {
  const c = closingNow(g);
  if (c) c.until = Math.min(c.until, Math.ceil(g.tick) + 1);
}

const ease = (value: number) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};
/** What a man's arms do at the end: hands up, a fist in the air, or his rifle held over his head. */
export type CloseGesture =
  { kind: "surrender"; lift: number } | { kind: "salute"; lift: number; punch: number } | { kind: "aloft"; lift: number; punch: number };
export function closeGesture(g: Standing & Pick<Game, "players" | "job">, p: Soldier, tick: number): CloseGesture | undefined {
  // The officer a co-op squad has taken (src/job-men.ts).
  if (isPrisoner(g, p)) return { kind: "surrender", lift: 1 };
  if (g.phase === "playing" || !g.close) return undefined;
  const beaten = givenUp(g, p, tick);
  if (beaten !== undefined) return { kind: "surrender", lift: ease((tick - beaten) / (12 + share(p.id, 5) * 14)) };
  const since = cheering(g, p, tick);
  if (since === undefined) return undefined;
  const how = share(p.id, 3),
    // Some are only glad that it is over.
    length = how < 0.15 ? 0 : 110 + share(p.id, 4) * 150,
    t = tick - since;
  const lift = ease(t / 9) * (1 - ease((t - length) / 16));
  if (lift <= 0) return undefined;
  const punch = 0.5 - 0.5 * Math.cos((t / (19 + share(p.id, 6) * 7)) * 2 * Math.PI);
  return { kind: how < 0.55 || !longArm(p) ? "salute" : "aloft", lift, punch };
}
const longArm = (p: Soldier) => p.weapon === "serviceRifle" || p.weapon === "rifle" || p.weapon === "shotgun";
