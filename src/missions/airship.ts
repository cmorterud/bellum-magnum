// Burn the Airship: a boarding party drops onto the stern of a Zeppelin, sets
// a charge at each of its three hearts in any order, and gets off by
// parachute before the fire the last one starts has run the length of her.
import { hullRadius, zeppelinHull, zeppelinLevels } from "../zeppelin-map";
import type { Game } from "../simulation";
import type { Soldier } from "../sim-types";
import { bringOn, enemies, firedSince, hunters, isPlayer, onDifficulty, players, standing } from "./crew";
import { finish, hearten, open, recover } from "./flow";
import type { MissionGoal, MissionPlan, MissionScript, MissionState, Post } from "./types";

const { keel, gallery, top } = zeppelinLevels;
const toStern = -Math.PI / 2,
  toBow = Math.PI / 2;
// The ends of the top walk, where a man can step off her, and where her fire starts.
const end = 57.4,
  tip = 64;

export const airshipRules = {
  plantTicks: 5 * 30,
  // The crew have this long to pull a charge out before its clockwork catches, and need this long at it.
  catchTicks: 28 * 30,
  pullTicks: 3 * 30,
  // How many come for it: for one player, and for each more.
  rush: { recruit: 2, regular: 3, veteran: 4 },
  rushEach: 0.5,
  // How long the fire takes to run from one end of the hull to the other.
  burnSeconds: { recruit: 125, regular: 100, veteran: 85 },
  // Hit points a second in it.
  burn: 40,
  guards: { recruit: 7, regular: 9, veteran: 11 },
  // Men hunting the party at once, for one player and for each more; how often another comes.
  hunters: { recruit: 2, regular: 3, veteran: 4 },
  huntersEach: 0.7,
  huntEvery: { recruit: 15 * 30, regular: 11 * 30, veteran: 8 * 30 },
  // On Veteran a shot loosed among the gas cells lets gas out, and the fire runs faster for it.
  leakSeconds: 1,
  leaksMost: 30,
};

const goal = (id: string, label: string, x: number): MissionGoal => ({
  id,
  label,
  verb: "SET THE CHARGE",
  mark: "SET",
  said: `CHARGE SET · ${label.toUpperCase()} · HERE THEY COME`,
  x,
  y: keel,
  z: 0,
  reach: 2.4,
  ticks: airshipRules.plantTicks,
  progress: 0,
  open: true,
  done: false,
});

// The watch, in the order they are filled: every place has someone at the
// easiest setting but the last few.
const watch: Post[] = [
  // Out on the forward half of the walk, his back to the men climbing over the stern.
  { x: -20, y: top, z: 3, yaw: toBow },
  { x: -28, y: keel, z: 0.6, yaw: toBow },
  { x: -6, y: keel, z: -3.6, yaw: toStern },
  { x: 28, y: keel, z: -0.6, yaw: toStern },
  { x: 6, y: keel, z: 3.6, yaw: toBow },
  { x: -12, y: gallery, z: 0, yaw: toStern },
  { x: -25.5, y: keel, z: 9, yaw: 0 },
  { x: 14, y: top, z: -3, yaw: toStern },
  { x: 25.5, y: keel, z: -9, yaw: Math.PI },
  { x: 16, y: gallery, z: 0.6, yaw: toStern },
  { x: 35, y: keel, z: 0.8, yaw: toStern },
];
const doors: Record<"stern" | "bow", Post> = {
  stern: { x: -51, y: keel, z: -1.6, yaw: toBow },
  bow: { x: 51, y: keel, z: 1.6, yaw: toStern },
};

const plan: MissionPlan = {
  id: "airship",
  team: "blue",
  seats: 4,
  crew: 16,
  start: [
    { x: -51.5, y: top, z: 0.9, yaw: toBow },
    { x: -52.6, y: top, z: -1.2, yaw: toBow },
    { x: -54.6, y: top, z: -0.6, yaw: toBow },
    { x: -56, y: top, z: -1.5, yaw: toBow },
  ],
  seconds: 600,
};

export const charges = (m: MissionState) => m.goals.filter((q) => q.id !== "jump");
/** How far the fire has come, and which way it runs: 0 before there is one. */
export const fireLine = (m: MissionState) => ({ x: m.tally.fire ?? 0, way: m.tally.way ?? 0 });

/** Set, and past the point where the crew could still pull it. */
const caught = (g: Game, q: MissionGoal) => q.done && (q.until === undefined || g.tick >= q.until);

// While a charge ticks the crew come for it from both ends; one of them alone
// with it for a few seconds has it out and over the side.
function ticking(g: Game, m: MissionState) {
  for (const q of charges(m)) {
    if (q.until === undefined) continue;
    if (g.tick >= q.until) {
      q.until = q.pull = undefined;
      g.emit({ type: "mission", phase: "caught", goal: q.id, label: q.label });
      hearten(g);
      for (const p of enemies(g)) if (m.roles[p.id]?.kind === "pull") m.roles[p.id] = { kind: "hunt" };
      next(g, m, q);
      continue;
    }
    const at = (p: Soldier, reach: number) =>
      p.hp > 0 && !p.downed && Math.abs(p.y - q.y) < 1.5 && Math.hypot(p.x - q.x, p.z - q.z) < reach;
    const theirs = enemies(g).some((p) => at(p, 1.8)),
      ours = players(g).some((p) => at(p, q.reach));
    q.pull = theirs && !ours ? (q.pull ?? 0) + 1 : Math.max(0, (q.pull ?? 0) - 1);
    if (q.pull >= airshipRules.pullTicks) {
      q.done = false;
      q.progress = 0;
      q.until = q.pull = undefined;
      g.emit({ type: "mission", phase: "lost", goal: q.id, label: q.label });
      for (const p of enemies(g)) if (m.roles[p.id]?.kind === "pull") m.roles[p.id] = { kind: "hunt" };
      m.orders = `They have pulled the charge out of the ${q.label.toLowerCase()}. Set another`;
    }
  }
}
function rush(g: Game, m: MissionState, q: MissionGoal) {
  const men = Math.round(onDifficulty(g, airshipRules.rush) + airshipRules.rushEach * (players(g).length - 1));
  // Two together from each end, the nearer lot a few seconds ahead.
  m.tally.rush = men;
  m.tally.rushAt = g.tick + 30;
  m.tally.rushFor = charges(m).indexOf(q);
}
function send(g: Game, m: MissionState) {
  if (!m.tally.rush || g.tick < m.tally.rushAt) return;
  const q = charges(m)[m.tally.rushFor];
  if (q.until === undefined) {
    m.tally.rush = 0;
    return;
  }
  m.tally.rush--;
  m.tally.rushAt = g.tick + 5 * 30;
  const far = Math.abs(q.x) < 1 ? (m.tally.rush % 2 ? doors.bow : doors.stern) : q.x < 0 ? doors.stern : doors.bow;
  const party = players(g).filter((p) => p.hp > 0);
  const clear = party.every((p) => Math.abs(p.x - far.x) > 14);
  bringOn(g, m, clear ? far : far === doors.bow ? doors.stern : doors.bow, { kind: "pull", goal: { x: q.x, y: q.y, z: q.z } });
}

function hunt(g: Game, m: MissionState) {
  const party = players(g).filter((p) => p.hp > 0 && p.chute === undefined);
  // While a charge ticks they have eyes for nothing else.
  if (!party.length || g.tick < (m.tally.next ?? 0) || charges(m).some((q) => q.until !== undefined)) return;
  // Nobody hunts them until something has given them away.
  const quiet = !charges(m).some((q) => q.done) && !enemies(g).some((p) => p.hp <= 0 && !p.away);
  if (quiet && g.tick - m.began < 40 * 30) return;
  const most = Math.round(onDifficulty(g, airshipRules.hunters) + airshipRules.huntersEach * (party.length - 1));
  m.tally.next = g.tick + onDifficulty(g, airshipRules.huntEvery) / (party.length > 1 ? 1.4 : 1);
  if (hunters(g, m).length >= most) return;
  // They come out of whichever crew space the party is farther from, or on the way out ahead of it.
  const near = (x: number) => Math.min(...party.map((p) => Math.abs(p.x - x)));
  const way = m.tally.way ?? 0;
  const door = way ? (way > 0 ? doors.bow : doors.stern) : near(doors.bow.x) >= near(doors.stern.x) ? doors.bow : doors.stern;
  if (near(door.x) < 16) return;
  bringOn(g, m, door, { kind: "hunt" });
}

function blast(g: Game, x: number, y: number, z: number, radius: number) {
  g.emit({ type: "grenadeExplosion", actor: -1, grenade: -1, at: { x, y, z }, radius, hits: [] });
}

// Flames kept burning along the last few metres of the front, on every deck.
function light(g: Game, x: number, y: number, z: number) {
  const f = g.fires;
  const id = ++f.sequence;
  f.list.push({ id, x, y, z, object: `mission-${id}`, bornAt: g.tick, flamesUntil: g.tick + 14 * 30, outAt: g.tick + 18 * 30 });
  while (f.list.length > 14) f.list.shift();
}

function burn(g: Game, m: MissionState) {
  const { way } = fireLine(m);
  const left = Math.max(1, (m.deadline ?? g.tick) - g.tick);
  const before = m.tally.fire;
  // Whatever leaks have taken off the clock, she is alight from end to end when it runs out.
  m.tally.fire += (way * tip - before) / left;
  const x = m.tally.fire;
  if (g.tick % 24 === 0) {
    const deck = [keel + 0.1, gallery + 0.1, top + 0.1][(g.tick / 24) % 3];
    if (Math.abs(x) < 58) light(g, x - way * (1 + g.random() * 3), deck, (g.random() - 0.5) * 3);
  }
  if (Math.floor(x / 14) !== Math.floor(before / 14) && Math.abs(x) < 60) blast(g, x, gallery + 2, 0, 6);
  for (const p of g.players)
    if (p.hp > 0 && p.chute === undefined && (p.x - x) * way < 0)
      g.damage(p, airshipRules.burn / 30, -1, null, {
        kind: "burn",
        weapon: "The burning airship",
        from: { x: x - way * 2, y: p.y + 1, z: p.z },
      });
}

const leaking = (g: Game) => g.botSettings.difficulty === "veteran";

// A charge has caught: on to the next, or if it was the last, out.
function next(g: Game, m: MissionState, goal: MissionGoal) {
  const left = charges(m).filter((q) => !caught(g, q));
  if (left.length) {
    m.orders = `${left.length === 2 ? "Two charges" : "One charge"} to go: ${left.map((q) => q.label.toLowerCase()).join(" and ")}`;
    return;
  }
  // The last one lights her, at the end he must run away from.
  const way = goal.x < 0 ? 1 : -1;
  m.tally.way = way;
  m.tally.fire = -way * tip;
  m.deadline = g.tick + (onDifficulty(g, airshipRules.burnSeconds) - airshipRules.leakSeconds * (m.tally.leaks ?? 0)) * 30;
  m.clock = "SHE BURNS THROUGH";
  m.orders = `She is alight. Get up to the ${way > 0 ? "bow" : "stern"} end of the top walk and jump`;
  m.goals.push({
    id: "jump",
    label: way > 0 ? "Bow, top walk" : "Stern, top walk",
    verb: "JUMP",
    mark: "JUMP",
    x: way * end,
    y: top,
    // Clear of the hatch over the last stair.
    z: way * 0.9,
    reach: 2.6,
    ticks: 12,
    progress: 0,
    open: true,
    done: false,
  });
  open(g, m, "burning");
  blast(g, -way * 58, gallery, 0, 9);
  blast(g, goal.x, keel + 1, 0, 3);
  m.tally.next = g.tick + 4 * 30;
}

export const airship: MissionScript = {
  plan,
  begin(g, m) {
    m.stage = "charges";
    m.goals = [goal("aft", "Aft engines", -30), goal("bay", "Bomb bay", 0), goal("fore", "Forward engines", 30)];
    m.orders = "Set a charge at the aft engines, the bomb bay and the forward engines";
    for (const at of watch.slice(0, onDifficulty(g, airshipRules.guards))) bringOn(g, m, at, { kind: "post", at });
  },
  tick(g, m) {
    if (m.result) {
      // She goes up behind them as they hang there.
      if (g.tick % 14 === 0 && g.tick - m.since < 9 * 30) {
        // Bursting out through her sides, where they can see it.
        const x = (g.random() - 0.5) * 120,
          out = (hullRadius(x) + 0.6) * (g.random() < 0.5 ? 1 : -1),
          a = g.random() * 1.2 - 0.3;
        blast(g, x, zeppelinHull.axis + Math.sin(a) * Math.abs(out), out * Math.cos(a), 9);
        light(g, x, zeppelinHull.axis + Math.sin(a) * Math.abs(out), out * Math.cos(a));
      }
      return;
    }
    hunt(g, m);
    send(g, m);
    ticking(g, m);
    recover(g);
    if (leaking(g) && (m.tally.leaks ?? 0) < airshipRules.leaksMost)
      for (const p of players(g))
        if (firedSince(g, p) && p.chute === undefined && p.y > gallery - 0.6 && p.y < top - 2) {
          m.tally.leaks = (m.tally.leaks ?? 0) + 1;
          if (m.deadline) m.deadline -= airshipRules.leakSeconds * 30;
        }
    if (m.stage !== "burning") return;
    burn(g, m);
    if (g.tick >= m.deadline!) {
      for (let x = -48; x <= 48; x += 16) blast(g, x, gallery + 2, 0, 9);
      for (const p of g.players)
        if (p.hp > 0 && p.chute === undefined) {
          p.downed = null;
          g.damage(p, p.hp, -1, null, { kind: "fall", weapon: "The burning airship" });
        }
      const out = players(g).some((p) => p.chute !== undefined);
      finish(g, m, out ? "won" : "failed", out ? "She burned from end to end" : "She went up with you still aboard");
    }
  },
  done(g, m, goal, by) {
    if (goal.id === "jump") {
      jump(g, m, by);
      return;
    }
    goal.until = g.tick + airshipRules.catchTicks;
    m.orders = `Keep them off the charge in the ${goal.label.toLowerCase()} until its clockwork catches`;
    rush(g, m, goal);
  },
  carry(g, m, p) {
    if (p.chute === undefined) return false;
    const t = (g.tick - p.chute) / 30,
      way = fireLine(m).way,
      seat = p.teamIndex;
    // A second's fall, the canopy cracks open, and he hangs in the slipstream.
    const drop = t < 1.4 ? 9 * t : Math.max(3.2, 12.6 - (t - 1.4) * 14),
      along = t < 1.4 ? 4 : 1.6;
    p.x += (way * along) / 30;
    // He leaps for the side, clear of the hull swelling out below the walk.
    const clear = Math.max(1 + seat * 0.5, t < 1 ? 8 : 8 - (t - 1) * 8);
    p.z += ((seat % 2 ? 1 : -1) * clear) / 30;
    p.y -= drop / 30;
    p.vx = way * along;
    p.vz = 0;
    return true;
  },
};

function jump(g: Game, m: MissionState, p: Soldier) {
  p.chute = g.tick;
  p.mantle = p.hop = p.fall = p.melee = null;
  p.reloadAt = 0;
  p.crouched = p.prone = false;
  m.out[p.id] = g.tick;
  g.emit({ type: "mission", phase: "away", actor: p.id });
  // The next man has the same step to take.
  const goal = m.goals.find((q) => q.id === "jump")!;
  if (players(g).some((q) => q.hp > 0 && q.chute === undefined)) {
    goal.done = false;
    goal.progress = 0;
    m.orders = players(g).some((q) => isPlayer(g, q) && standing(q) && q.chute === undefined)
      ? `${Object.keys(m.out).length} away. Get off her before she goes`
      : m.orders;
  } else finish(g, m, "won", "She burned from end to end");
}
