// Lights Out: a raiding party crosses no man's land at Ypres in the dark, gets
// through the wire, cuts the telephone line and takes the plans out of a
// dugout, and goes home. Flares go up over the field as they cross, and whoever
// moves under one is seen. A guard who is sure of them shouts: that wakes his
// stretch of the trench, and one man runs for the gong. The theft is found out
// in any case a while after it. Once everyone is awake it is a run for home,
// with our guns' shells round the trench behind. Places are in raid-ground.ts.
import { groundHeight, dist, playArea } from "../map";
import { requestFlare } from "../flares";
import type { Game } from "../simulation";
import type { Soldier } from "../sim-types";
import { turnToward } from "../awareness";
import { idle } from "../command";
import { pathfind } from "../navigation";
import { apart, bringOn, enemies, firedSince, hunters, nearestPlayer, onDifficulty, placeAt, players, sendAway, standing } from "./crew";
import { finish, hearten, open, reached, recover } from "./flow";
import {
  bunkHeight,
  bunks,
  doors,
  drainBeats,
  drains,
  dugout,
  generator,
  gong,
  inDugout,
  jumpOff,
  lever,
  officerBeat,
  patrolRound,
  phoneLine,
  room,
  setBeats,
  spareBeats,
  starts,
  store,
  type Spot,
} from "./raid-ground";
import { blownFor, isFuse, litFuse, loneFuse, storeGoals, storeRules, tendStore } from "./raid-store";
import { raidBeats } from "./raid-beats";
import { tendErrands } from "./raid-errands";
import { resting } from "./pacing";
import { deal, lot, pick } from "./variety";
import { kitRaider } from "./raider";
import type { CrewRole, MissionGoal, MissionPlan, MissionScript, MissionState, MissionStep, Post, Sentry } from "./types";
import { keepWatch, runTo, sentry, sentryCommand, watching } from "./watch";

export const lightsOutRules = {
  lineTicks: 3 * 30,
  plansTicks: 4 * 30,
  sentries: { recruit: 7, regular: 9, veteran: 9 },
  patrol: { recruit: 2, regular: 2, veteran: 2 },
  // Flares over the field before anyone is found: from the pop to the light, how long one burns, and
  // the least and most ticks of dark between two.
  flare: { warns: 2 * 30, burns: 9 * 30, dark: { recruit: [13 * 30, 20 * 30], regular: [10 * 30, 16 * 30], veteran: [7 * 30, 12 * 30] } },
  // They light the field, not the German trenches: this far east at most.
  flareEast: 24,
  // The searchlight goes up and down in front of the wire, x and half its length, and the seconds of a round.
  sweep: { x: 31, half: 36, round: { recruit: 56, regular: 42, veteran: 34 } },
  // After the alarm it follows whoever is out there, metres a second.
  follows: 6,
  // How long the lever takes, and how many come to see what is wrong with the generator.
  powerTicks: 45,
  lanterns: 2,
  sleepers: { recruit: 1, regular: 2, veteran: 2 },
  // How long the gong takes to unhook. Without it only the noise can wake the whole line, and later.
  gongTicks: 60,
  deaf: 1.6,
  // A shout wakes everyone this near. One of them runs for the gong and beats it so long; if he
  // falls, another goes after a while. With nobody to run, the noise itself wakes the rest in the end.
  shout: 17,
  runs: 60,
  rings: 4 * 30,
  next: 4 * 30,
  noise: 25 * 30,
  // After the alarm: men after them at once, for one player and for each more, and how often another comes.
  hunters: { recruit: 3, regular: 4, veteran: 4 },
  huntersEach: 1,
  huntEvery: { recruit: 13 * 30, regular: 9 * 30, veteran: 9 * 30 },
  // With the telephone dead the help comes slower and there is less of it.
  cutSlows: 2,
  cutSpares: 2,
  flareEvery: 24 * 30,
  // The theft is found out this long after it, longer with the telephone dead, and at once where a guard has shouted.
  found: { clean: 40 * 30, cut: 20 * 30, messy: 3 * 30 },
  // On the hardest level the staff burn the plans once the gong has gone: the party has this long, and longer
  // with the telephone dead.
  burn: { clean: 60 * 30, cut: 20 * 30 },
  // Then our guns put a wall of shells round the trench: behind it and to both sides, one every so many ticks. None
  // comes nearer than this to anybody of the party or to his way home. Through it their help comes slower still.
  box: { every: 13, clear: 20, west: 38, side: 26, behind: 12, slows: 1.4 },
  // The last man down may drag himself up at least so often.
  winds: 2,
  // How near the sap the whole party must be to be home.
  home: 5,
};

const at = (g: Pick<Game, "map">, s: Spot): Post => ({ ...s, y: groundHeight(s.x, s.z, g.map) });

const plan: MissionPlan = {
  id: "lights-out",
  team: "blue",
  seats: 4,
  crew: 25,
  cutters: true,
  raid: { tins: 5 },
  start: starts.map((s) => ({ ...s, y: 0 })),
  seconds: 15 * 60,
};

const job = (g: Game, id: string, label: string, verb: string, s: Spot, ticks: number, said: string): MissionGoal => ({
  id,
  label,
  verb,
  said,
  mark: "TAKE",
  x: s.x,
  y: groundHeight(s.x, s.z, g.map),
  z: s.z,
  reach: 2,
  ticks,
  progress: 0,
  open: true,
  done: false,
});
const goal = (m: MissionState, id: string) => m.goals.find((q) => q.id === id);
export const alarmed = (m: MissionState) => m.tally.alarm !== undefined;

function orders(m: MissionState) {
  const cut = goal(m, "line")!.done;
  if (goal(m, "plans")!.done) return alarmed(m) ? "They know! Run home, our guns cover you" : "Go home before they find out";
  if (alarmed(m) && m.tally.burns) return "They know! Take the plans before they burn them";
  if (alarmed(m)) return "They know you're here! Steal the plans, then run home";
  if (m.stage === "blown") return "They are all looking at the crater. Steal the plans";
  return cut ? "Steal the plans. Don't be seen" : "Cut the phone line for more time. Steal the plans";
}

// ---- The night before anyone is found ---------------------------------------

const watchedDrain = (m: MissionState) => pick(m, "drain", drainBeats);
function setWatch(g: Game, m: MissionState) {
  for (const beat of [
    ...setBeats,
    // One of the two drains is watched, and nobody knows which.
    watchedDrain(m),
    ...deal(m, "beats", spareBeats, onDifficulty(g, lightsOutRules.sentries) - setBeats.length - 1),
  ]) {
    const route = beat.map((s) => at(g, s));
    bringOn(g, m, route[0], sentry(route));
  }
  // The headquarters: an officer awake, and men asleep.
  bringOn(g, m, at(g, officerBeat[0]), sentry(officerBeat.map((s) => at(g, s))));
  for (const b of bunks.slice(0, onDifficulty(g, lightsOutRules.sleepers))) {
    const bed = { ...at(g, b), y: room.floor + bunkHeight };
    bringOn(g, m, bed, { ...sentry([bed]), asleep: true });
  }
  // The patrol sets out from anywhere on its round.
  const from = Math.floor(lot(m, "patrol") * patrolRound.length),
    round = [...patrolRound.slice(from), ...patrolRound.slice(0, from)].map((s) => at(g, s));
  let leader = -1;
  for (let place = 0; place < onDifficulty(g, lightsOutRules.patrol); place++) {
    const p = bringOn(g, m, at(g, { x: round[0].x + place * 1.2, z: round[0].z, yaw: round[0].yaw }), sentry(round));
    if (!p) break;
    if (!place) leader = p.id;
    (m.roles[p.id] as Sentry).file = { leader, place };
  }
}
/** The searchlight, for as long as the generator runs: up and down the wire, and after the alarm on whoever is in the open. */
function searchlight(g: Game, m: MissionState) {
  const t = m.tally;
  if (t.dark !== undefined) return;
  const R = lightsOutRules.sweep,
    turn = ((g.tick / 30 / onDifficulty(g, R.round)) * 2 + 0.5) * Math.PI;
  let x = R.x + Math.sin(turn * 3.3) * 2.5,
    z = R.half * Math.sin(turn);
  const prey = alarmed(m) && players(g).find((p) => p.hp > 0 && p.x > -30 && p.x < 42);
  if (prey && t.beamX !== undefined) {
    const d = Math.max(0.01, Math.hypot(prey.x - t.beamX, prey.z - t.beamZ)),
      step = Math.min(1, lightsOutRules.follows / 30 / d);
    x = t.beamX + (prey.x - t.beamX) * step;
    z = t.beamZ + (prey.z - t.beamZ) * step;
  }
  t.beamX = Math.round(x * 100) / 100;
  t.beamZ = Math.round(z * 100) / 100;
}
/** The lever is over: every bulb and the searchlight are out at once, and the nearest men come with lanterns to see why. */
function blackout(g: Game, m: MissionState, by: Soldier) {
  m.tally.dark = g.tick;
  delete m.tally.beamX;
  delete m.tally.beamZ;
  g.emit({ type: "mission", phase: "dark", actor: by.id });
  if (alarmed(m)) return;
  const men = enemies(g)
    .filter((p) => p.hp > 0 && !inDugout(p))
    .map((p) => ({ p, s: watching(m, p) }))
    .filter(({ s }) => s && !s.file && s.sureAt === undefined)
    .sort((a, b) => apart(a.p, by) - apart(b.p, by))
    // Of the nearest few, those the trenches lead there: a man up on the bank would only fall in.
    .slice(0, 6)
    .filter(({ p }) => pathfind(p, at(g, lever), g.map, true).length)
    .slice(0, lightsOutRules.lanterns);
  for (const [i, { p, s }] of men.entries()) {
    Object.assign(s!, {
      route: [at(g, { x: generator.x - 1.6 - i, z: generator.z - 1.4 })],
      at: 0,
      wait: g.tick + 45 + i * 50,
      lantern: true,
    });
    delete s!.arrived;
    delete s!.way;
  }
  m.lanterns = men.map(({ p }) => p.id);
}
/** A flare over whoever is out in the field, every so often: a pop, a breath to stand still in, and light. */
function skyLight(g: Game, m: MissionState) {
  const R = lightsOutRules.flare,
    [least, most] = onDifficulty(g, R.dark);
  m.tally.flare ??= g.tick + 8 * 30;
  if (g.tick < m.tally.flare) return;
  const out = players(g).filter((p) => p.hp > 0 && p.x > jumpOff.x + 4 && p.x < 40),
    over = out[Math.floor(g.random() * out.length)],
    by = enemies(g).find((p) => p.hp > 0);
  if (!over || !by) return;
  const burstAt = g.tick + R.warns,
    flare = {
      id: ++g.flares.sequence,
      team: by.team,
      actor: by.id,
      x: Math.min(lightsOutRules.flareEast, over.x + (g.random() - 0.3) * 24),
      z: over.z + (g.random() - 0.5) * 30,
      heading: Math.PI / 2,
      burstAt,
      endsAt: burstAt + R.burns,
    };
  g.flares.flares.push(flare);
  g.emit({
    type: "flare",
    phase: "call",
    flare: flare.id,
    actor: by.id,
    team: by.team,
    at: { x: flare.x, z: flare.z },
    burstAt,
    endsAt: flare.endsAt,
  });
  m.tally.flare = Math.round(flare.endsAt + least + g.random() * (most - least));
}

// ---- Found: the shout, the gong, the alarm ----------------------------------

const awake = (g: Game, m: MissionState) =>
  enemies(g).filter((p) => p.hp > 0 && (m.roles[p.id]?.kind === "hunt" || m.roles[p.id]?.kind === "gong"));
const isStirred = (m: MissionState) => m.tally.shout !== undefined;

/** One man has shouted: those near him are awake and come for the party. */
function stir(g: Game, m: MissionState, by: Soldier) {
  for (const p of enemies(g))
    if (p.hp > 0 && m.roles[p.id]?.kind === "watch" && (p === by || apart(p, by) < lightsOutRules.shout)) {
      m.roles[p.id] = { kind: "hunt" };
      p.path = [];
    }
  if (isStirred(m)) return;
  m.tally.messy = 1;
  if (m.tally.found) sooner(g, m, lightsOutRules.found.messy);
  m.tally.shout = g.tick;
  m.tally.runs = g.tick + lightsOutRules.runs;
  g.emit({ type: "mission", phase: goal(m, "gong")!.done ? "heard" : "stir", actor: by.id });
}
function spread(g: Game, m: MissionState) {
  const men = awake(g, m);
  if (!men.length) {
    // Every man who knew is dead, and nobody else has heard.
    delete m.tally.shout;
    delete m.tally.runs;
    g.emit({ type: "mission", phase: "calm", actor: players(g)[0]?.id ?? 0 });
    return;
  }
  const runner = men.find((p) => m.roles[p.id].kind === "gong"),
    to = at(g, gong);
  if (runner) {
    const role = m.roles[runner.id] as Extract<CrewRole, { kind: "gong" }>;
    // Shown to everyone: he is the man to stop.
    (m.wary ??= []).push([runner.id, 2]);
    m.tally.runs = g.tick + lightsOutRules.next;
    if (dist(runner, to) < 1.3) role.rings ??= g.tick;
    if (role.rings !== undefined && g.tick - role.rings >= lightsOutRules.rings) return raise(g, m, runner);
  } else if (g.tick >= m.tally.runs && !goal(m, "gong")!.done) {
    // Whoever is nearest the gong, of those who aren't out in the field.
    const next = men.filter((p) => p.x > 38).sort((a, b) => apart(a, to) - apart(b, to))[0];
    if (next) {
      m.roles[next.id] = { kind: "gong", goal: to, since: g.tick };
      next.path = [];
    }
  }
  if (g.tick - m.tally.shout >= lightsOutRules.noise * (goal(m, "gong")!.done ? lightsOutRules.deaf : 1)) raise(g, m, runner ?? men[0]);
}

// Comrades found dead this match; the simulation's own.
const found = new WeakMap<MissionState, Set<number>>();

function raise(g: Game, m: MissionState, by: Soldier) {
  m.tally.alarm = g.tick;
  m.wary = [];
  m.deadline = m.clock = undefined;
  g.emit({ type: "mission", phase: "alarm", actor: by.id });
  if (g.botSettings.difficulty === "veteran" && !goal(m, "plans")!.done) {
    m.tally.burns = m.deadline = g.tick + lightsOutRules.burn.clean + (goal(m, "line")!.done ? lightsOutRules.burn.cut : 0);
    m.clock = "PLANS BURN IN";
  }
  m.orders = orders(m);
  // The nearest come for them at once; the rest stand to at their posts, awake now.
  const party = players(g).filter((p) => p.hp > 0);
  const near = (p: Soldier) => Math.min(...party.map((q) => apart(p, q)));
  const men = enemies(g)
    .filter((p) => p.hp > 0)
    .sort((a, b) => near(a) - near(b));
  for (const [i, p] of men.entries())
    m.roles[p.id] =
      i < onDifficulty(g, lightsOutRules.hunters) + party.length - 1
        ? { kind: "hunt" }
        : { kind: "post", at: { x: p.x, y: p.y, z: p.z, yaw: p.yaw } };
  m.tally.next = g.tick + 5 * 30;
  m.tally.flare = g.tick + 20;
  delete m.tally.shout;
}

// A star shell over the party every so often: there is no more hiding.
function light(g: Game, m: MissionState) {
  if (g.tick < m.tally.flare) return;
  const by = enemies(g).find((p) => p.hp > 0),
    over = by && nearestPlayer(g, by);
  if (!over) return;
  m.tally.flare = g.tick + lightsOutRules.flareEvery;
  g.flares.readyAt[by.team] = 0;
  requestFlare(g, by, { x: over.x, z: over.z });
}

function help(g: Game, m: MissionState) {
  // A lull now and then, so that they can bandage and reload.
  if (g.tick < m.tally.next || resting(m)) return;
  const cut = goal(m, "line")!.done,
    party = players(g).filter(standing);
  if (!party.length) return;
  m.tally.next =
    g.tick + onDifficulty(g, lightsOutRules.huntEvery) * (cut ? lightsOutRules.cutSlows : 1) * (boxed(m) ? lightsOutRules.box.slows : 1);
  const most =
    onDifficulty(g, lightsOutRules.hunters) + lightsOutRules.huntersEach * (party.length - 1) - (cut ? lightsOutRules.cutSpares : 0);
  if (hunters(g, m).length >= most) return;
  const door = doors
    // None out of the crater, nor from behind it.
    .filter((d) => blownFor(g) === undefined || Math.hypot(d.x - store.x, d.z - store.z) > 26)
    .map((d) => at(g, d))
    .filter((d) => party.every((p) => dist(p, d) > 20))
    .sort((a, b) => apart(a, party[0]) - apart(b, party[0]))[0];
  if (door) bringOn(g, m, door, { kind: "hunt" });
}

/** The store has gone up. */
function blown(g: Game, m: MissionState) {
  // Nobody comes to help for a while, and whoever was found out is no better known for it.
  if (alarmed(m)) m.tally.next = Math.max(m.tally.next, g.tick + storeRules.gapes / 2);
  else if (m.tally.found) sooner(g, m, storeRules.gapes / 2);
  if (!goal(m, "plans")!.done) m.stage = "blown";
  m.orders = orders(m);
}

// ---- The run home ------------------------------------------------------------

/** The table is bare, and somebody will notice: the clock starts. */
function missed(g: Game, m: MissionState) {
  const R = lightsOutRules.found;
  if (alarmed(m)) return;
  m.tally.found = m.deadline = g.tick + (m.tally.messy ? R.messy : R.clean + (goal(m, "line")!.done ? R.cut : 0));
  m.clock = "UNTIL THEY FIND OUT";
}
function sooner(g: Game, m: MissionState, ticks: number) {
  m.tally.found = m.deadline = Math.min(m.tally.found, g.tick + ticks);
}
const boxed = (m: MissionState) => alarmed(m) && goal(m, "plans")!.done;

/** How far this place is from the straight way between two others. */
function offWay(at: Spot, from: Spot, to: Spot) {
  const dx = to.x - from.x,
    dz = to.z - from.z,
    t = Math.max(0, Math.min(1, ((at.x - from.x) * dx + (at.z - from.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(at.x - from.x - dx * t, at.z - from.z - dz * t);
}
/** Where the next shell of the box falls; none where every place tried is too near the party or its way home. */
export function boxShell(g: Pick<Game, "random" | "map">, party: Spot[]): Spot | undefined {
  const R = lightsOutRules.box,
    { width, depth } = playArea(g.map),
    east = width / 2 - 6,
    side = depth / 2 - 6;
  const deepest = Math.max(R.west, ...party.map((p) => p.x)),
    middle = party.reduce((sum, p) => sum + p.z, 0) / (party.length || 1);
  for (let go = 0; go < 8; go++) {
    const back = g.random() < 0.45;
    const z = back ? (g.random() * 2 - 1) * side : middle + (g.random() < 0.5 ? -1 : 1) * (R.side + g.random() * 30);
    const x = back ? deepest + R.behind + g.random() * 30 : R.west + g.random() * (east - R.west);
    if (x > east || Math.abs(z) > side) continue;
    if (party.every((p) => offWay({ x, z }, p, jumpOff) > R.clear)) return { x, z };
  }
  return undefined;
}
/** For the eye and the ear, and to keep the Germans' heads down: these shells hurt nobody and dig nothing. */
function boxBarrage(g: Game, m: MissionState) {
  if (!boxed(m) || g.tick % lightsOutRules.box.every) return;
  const shell = boxShell(
    g,
    players(g).filter((p) => p.hp > 0),
  );
  if (shell) g.emit({ type: "mission", phase: "burst", kind: "shell", at: at(g, shell) });
}

// ---- What the report says -----------------------------------------------------

function keepCount(g: Game, m: MissionState) {
  const t = m.tally;
  for (const p of enemies(g)) if (p.hp > 0 && watching(m, p)?.sureAt === g.tick) t.seen = (t.seen ?? 0) + 1;
  for (const p of players(g)) if (p.hp > 0 && firedSince(g, p)) t.shots = (t.shots ?? 0) + 1;
  for (const e of [...g.earlier, ...g.events])
    if (e.type === "death" && e.killer !== undefined && g.players[e.actor].team !== plan.team && g.players[e.killer]?.team === plan.team)
      t.kills = (t.kills ?? 0) + 1;
  // In and out of the dugout before any guard was sure of them.
  if (goal(m, "plans")!.done && t.unseen === undefined && !players(g).some((p) => p.hp > 0 && inDugout(p)))
    t.unseen = t.seen || alarmed(m) ? 0 : 1;
}

function homeward(g: Game, m: MissionState) {
  const home = goal(m, "home")!;
  if (!home.open) return;
  const party = players(g).filter((p) => p.hp > 0);
  if (!party.length || !party.every((p) => dist(p, home) < lightsOutRules.home && !p.downed)) return;
  for (const p of party) m.out[p.id] = g.tick;
  finish(g, m, "won", alarmed(m) ? "You got home with the plans" : "You were home before they knew", 6);
}

// ---- Starting again from the last big step ------------------------------------

/** Puts the party two abreast, with their backs to the west. */
function formUp(g: Game, x: number, z: number) {
  for (const [i, p] of players(g).entries())
    placeAt(g, p, at(g, { x: x - Math.floor(i / 2) * 0.9, z: z + (i % 2 ? 0.45 : -0.45), yaw: Math.PI / 2 }));
}
/**
 * What was done on the way is not carried over, but for what the step itself needs: the lights are on and the
 * shell store stands, there to be done again. Nobody has seen them yet.
 */
const steps: MissionStep[] = [
  {
    id: "trench",
    label: "the German trench",
    set(g, m) {
      // Out of the drain that nobody watches.
      const drain = drains[1 - drainBeats.indexOf(watchedDrain(m))];
      formUp(g, drain.to - 0.5, drain.z);
      m.orders = orders(m);
    },
  },
  {
    id: "plans",
    label: "the plans",
    set(g, m) {
      for (const id of ["line", "plans"]) goal(m, id)!.done = true;
      // The officer who was awake in the room is out of the way.
      for (const p of enemies(g)) if (p.hp > 0 && inDugout(p) && !watching(m, p)?.asleep) sendAway(p);
      formUp(g, dugout.x - 1.2, dugout.z + 0.9);
      goal(m, "home")!.open = true;
      m.stage = "home";
      missed(g, m);
      m.orders = orders(m);
    },
  },
];

export const lightsOut: MissionScript = {
  plan,
  steps,
  // The one crater of the night is the shell store's.
  field: (map) => ({ ...map, mine: { ...store, seconds: 0 } }),
  beats: raidBeats,
  begin(g, m) {
    m.stage = "out";
    // One man's fall is not the end of it on any level: it is a long way back to here.
    m.winds = Math.max(m.winds, lightsOutRules.winds);
    m.goals = [
      job(g, "line", "Phone line", "CUT THE LINE", phoneLine, lightsOutRules.lineTicks, "PHONE LINE CUT · YOU HAVE MORE TIME"),
      job(g, "plans", "Plans", "STEAL THE PLANS", dugout, lightsOutRules.plansTicks, "YOU HAVE THE PLANS"),
      job(g, "power", "Lights", "PUT OUT THE LIGHTS", lever, lightsOutRules.powerTicks, "THE LIGHTS ARE OUT"),
      {
        ...job(g, "gong", "Gong", "TAKE DOWN THE GONG", gong, lightsOutRules.gongTicks, "NO GONG · THEY CAN'T WAKE THE WHOLE LINE"),
        near: storeRules.near,
      },
      ...storeGoals(g),
      { ...job(g, "home", "Your trench", "", jumpOff, 1, ""), mark: "HOME", place: true, open: false },
    ];
    m.goals[0].mark = "CUT";
    Object.assign(m.goals[2], { mark: "LIGHTS", near: storeRules.near });
    m.goals[3].mark = "GONG";
    m.orders = `Cross to the German trench. ${orders(m)}`;
    found.set(m, new Set());
    setWatch(g, m);
  },
  tick(g, m) {
    boxBarrage(g, m);
    if (m.result) return;
    // His class is issued again as the page sets out, and with it goes what a raider carries.
    if (g.tick === m.began) for (const p of players(g)) kitRaider(g, p);
    recover(g);
    searchlight(g, m);
    tendErrands(g, m);
    if (tendStore(g, m)) blown(g, m);
    m.asleep = enemies(g)
      .filter((p) => p.hp > 0 && watching(m, p)?.asleep)
      .map((p) => p.id);
    if (m.lanterns) m.lanterns = m.lanterns.filter((id) => g.players[id].hp > 0);
    if (!alarmed(m)) {
      let lost = found.get(m);
      if (!lost) found.set(m, (lost = new Set()));
      // Nobody wonders at the dead the shell store left.
      const gone = blownFor(g);
      if (gone !== undefined && gone < 60)
        for (const p of enemies(g)) if (p.hp <= 0 && Math.hypot(p.x - store.x, p.z - store.z) < 26) lost.add(p.id);
      const by = keepWatch(g, m, lost);
      if (by) stir(g, m, by);
      if (isStirred(m)) spread(g, m);
      if (!alarmed(m) && m.tally.found && g.tick >= m.tally.found) raise(g, m, enemies(g).find((p) => p.hp > 0) ?? enemies(g)[0]);
      if (!alarmed(m)) skyLight(g, m);
    } else {
      light(g, m);
      help(g, m);
      if (m.tally.burns && !goal(m, "plans")!.done && g.tick >= m.tally.burns) finish(g, m, "failed", "They burned the plans");
    }
    // Over the wire and nobody the wiser.
    if (!m.step && !alarmed(m) && players(g).some((p) => standing(p) && p.x > 44)) reached(g, m, "trench");
    keepCount(g, m);
    if (!m.result) homeward(g, m);
  },
  done(g, m, q, by) {
    if (q.id === "power") return blackout(g, m, by);
    if (isFuse(q)) return litFuse(g, m, q);
    if (q.id === "gong") {
      // Whoever was on his way to it turns on the party.
      for (const p of enemies(g)) if (m.roles[p.id]?.kind === "gong") m.roles[p.id] = { kind: "hunt" };
      return;
    }
    hearten(g);
    if (q.id === "plans") {
      goal(m, "home")!.open = true;
      open(g, m, "home");
      missed(g, m);
      reached(g, m, "plans");
      if (alarmed(m)) m.deadline = m.clock = undefined;
    } else if (m.tally.burns) m.tally.burns = m.deadline = m.tally.burns + lightsOutRules.burn.cut;
    else if (m.tally.found && !alarmed(m) && !m.tally.messy) m.tally.found = m.deadline = m.tally.found + lightsOutRules.found.cut;
    m.orders = orders(m);
  },
  view: {
    chip(g) {
      const lone = loneFuse(g);
      return lone && { text: `OTHER FUSE ${Math.ceil(lone.left / 30)}s`, urgent: true };
    },
  },
  play(g, m, p) {
    if (m.result) return undefined;
    const role = m.roles[p.id];
    if (role?.kind !== "gong") return sentryCommand(g, m, p);
    // At the gong he stands and beats it.
    if (role.rings === undefined) return runTo(g, p, role.goal);
    return { ...idle(), yaw: turnToward(p.yaw, Math.PI / 2, 0.2), pitch: 0 };
  },
};
