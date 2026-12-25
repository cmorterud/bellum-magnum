// Burn the Airship: a boarding party drops onto the stern of a Zeppelin, sets
// a charge at each of its three hearts in any order, and gets off by
// parachute before the fire the last one starts has run the length of her.
import { hullRadius, zeppelinHull, zeppelinLevels } from "../zeppelin-map";
import type { Game } from "../simulation";
import type { Soldier } from "../sim-types";
import { bringOn, enemies, firedSince, hunters, onDifficulty, players, sendAway } from "./crew";
import { airshipField, breaksAt, burnOn, comeDown, fireRules, fireView, flames, lightHer, runForIt, wayOut } from "./airship-fire";
import { hearten, recover } from "./flow";
import type { MissionGoal, MissionPlan, MissionScript, MissionState, Post } from "./types";

const { keel, gallery, top } = zeppelinLevels;
const toStern = -Math.PI / 2,
  toBow = Math.PI / 2;

export const airshipRules = {
  plantTicks: 5 * 30,
  // The crew have this long to pull a charge out before its clockwork catches, and need this long at it.
  catchTicks: 28 * 30,
  pullTicks: 3 * 30,
  // How many come for it: for one player, and for each more.
  rush: { recruit: 2, regular: 3, veteran: 4 },
  rushEach: 0.5,
  guards: { recruit: 7, regular: 9, veteran: 11 },
  // Men hunting the party at once, for one player and for each more; how often another comes.
  hunters: { recruit: 2, regular: 3, veteran: 4 },
  huntersEach: 0.7,
  huntEvery: { recruit: 15 * 30, regular: 11 * 30, veteran: 8 * 30 },
  // On Veteran a shot loosed among the gas cells lets gas out, and the fire starts nearer and runs faster for it.
  leaksMost: 30,
};

const goal = (id: string, label: string, x: number): MissionGoal => ({
  id,
  label,
  verb: "PLANT THE BOMB",
  mark: "BOMB",
  said: `BOMB PLANTED · GUARD IT`,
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
// easiest setting but the last few. Each stands clear of the bomb racks and
// where the way to the rest of her starts, or he could never leave it.
const watch: Post[] = [
  // Out on the forward half of the walk, his back to the men climbing over the stern.
  { x: -20, y: top, z: 3, yaw: toBow },
  { x: -30, y: keel, z: 0.6, yaw: toBow },
  { x: -6, y: keel, z: -3, yaw: toStern },
  { x: 30, y: keel, z: -0.6, yaw: toStern },
  { x: 6, y: keel, z: 3, yaw: toBow },
  { x: -12, y: gallery, z: 0, yaw: toStern },
  { x: -25.5, y: keel, z: 9, yaw: 0 },
  { x: 14, y: top, z: -3, yaw: toStern },
  { x: 25.5, y: keel, z: -9, yaw: Math.PI },
  { x: 14, y: gallery, z: 0.6, yaw: toStern },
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
  curtain: fireRules.curtain,
  burns: true,
};

export const charges = (m: MissionState) => m.goals.filter((q) => q.id !== "jump");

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
      m.orders = `They removed a bomb. Plant it again: ${q.label.toLowerCase()}`;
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
  // They come out of whichever crew space the party is farther from.
  const near = (x: number) => Math.min(...party.map((p) => Math.abs(p.x - x)));
  const door = near(doors.bow.x) >= near(doors.stern.x) ? doors.bow : doors.stern;
  if (near(door.x) < 16) return;
  bringOn(g, m, door, { kind: "hunt" });
}

const blaster = (g: Game) => (x: number, y: number, z: number, radius: number) =>
  g.emit({ type: "grenadeExplosion", actor: -1, grenade: -1, at: { x, y, z }, radius, hits: [] });

const leaking = (g: Game) => g.botSettings.difficulty === "veteran";

// A charge has caught: on to the next, or if it was the last, out.
function next(g: Game, m: MissionState, goal: MissionGoal) {
  const left = charges(m).filter((q) => !caught(g, q));
  if (left.length) {
    m.orders = `${left.length === 2 ? "Two bombs" : "One bomb"} to go: ${left.map((q) => q.label.toLowerCase()).join(" and ")}`;
    return;
  }
  // The last one lights her, and he must run from it to the far end.
  lightHer(g, m, goal, blaster(g));
}

export const airship: MissionScript = {
  plan,
  begin(g, m) {
    m.stage = "charges";
    m.goals = [goal("aft", "Back engines", -30), goal("bay", "Bomb bay", 0), goal("fore", "Front engines", 30)];
    m.orders = "Plant 3 bombs: back engines, bomb bay, front engines";
    for (const at of watch.slice(0, onDifficulty(g, airshipRules.guards))) bringOn(g, m, at, { kind: "post", at });
  },
  tick(g, m) {
    if (m.result) {
      // She goes up behind them as they fall, until she breaks (src/render/airship-burning.ts).
      if (g.tick % 14 === 0 && g.tick - m.since < breaksAt * 30) {
        // Bursting out through her sides, where they can see it.
        const x = (g.random() - 0.5) * 120,
          out = (hullRadius(x) + 0.6) * (g.random() < 0.5 ? 1 : -1),
          a = g.random() * 1.2 - 0.3;
        blaster(g)(x, zeppelinHull.axis + Math.sin(a) * Math.abs(out), out * Math.cos(a), 9);
        flames(g, x, zeppelinHull.axis + Math.sin(a) * Math.abs(out), out * Math.cos(a));
      }
      // Whoever and whatever is still aboard goes with her.
      if (g.tick === m.since + Math.ceil(breaksAt * 30)) {
        for (const p of g.players) if (p.chute === undefined) sendAway(p);
        g.weaponDrops.list.length = 0;
        g.fires.list.length = 0;
      }
      return;
    }
    recover(g);
    if (m.stage === "burning") {
      burnOn(g, m, blaster(g));
      return;
    }
    hunt(g, m);
    send(g, m);
    ticking(g, m);
    if (leaking(g) && (m.tally.leaks ?? 0) < airshipRules.leaksMost)
      for (const p of players(g))
        if (firedSince(g, p) && p.chute === undefined && p.y > gallery - 0.6 && p.y < top - 2) {
          m.tally.leaks = (m.tally.leaks ?? 0) + 1;
        }
  },
  done(g, m, goal) {
    goal.until = g.tick + airshipRules.catchTicks;
    m.orders = `Guard the bomb: ${goal.label.toLowerCase()}`;
    rush(g, m, goal);
  },
  carry(g, m, p, c) {
    if (p.chute === undefined) return false;
    comeDown(g, m, p, c);
    return true;
  },
  play: (g, m, p) => (m.stage === "burning" && m.roles[p.id]?.kind === "flee" ? runForIt(g, m, p) : undefined),
  bySelf: (g, m, p) => (m.stage === "burning" ? runForIt(g, m, p) : undefined),
  mark: (m, goal, p) => (goal.id === "jump" ? wayOut(m, p) : undefined),
  field: airshipField,
  view: fireView,
};
