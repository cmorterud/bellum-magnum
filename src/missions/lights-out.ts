// Lights Out: a raiding party crosses no man's land at Ypres in the dark, gets
// through the wire, cuts the telephone line and takes the plans out of a
// dugout, and goes home. Flares go up over the field as they cross, and whoever
// moves under one is seen. A guard who is sure of them shouts: that wakes his
// stretch of the trench, and one man runs for the gong. If he gets there
// everyone is awake, and it is a run for home. Places are in raid-ground.ts.
import { groundHeight, dist } from "../map";
import { requestFlare } from "../flares";
import type { Game } from "../simulation";
import type { Soldier } from "../sim-types";
import { turnToward } from "../awareness";
import { idle } from "../command";
import { apart, bringOn, enemies, hunters, nearestPlayer, onDifficulty, players, standing } from "./crew";
import { finish, hearten, open, recover } from "./flow";
import { doors, dugout, gong, jumpOff, patrolRound, phoneLine, setBeats, spareBeats, starts, type Spot } from "./raid-ground";
import type { CrewRole, MissionGoal, MissionPlan, MissionScript, MissionState, Post, Sentry } from "./types";
import { keepWatch, runTo, sentry, sentryCommand } from "./watch";

export const lightsOutRules = {
  lineTicks: 3 * 30,
  plansTicks: 4 * 30,
  sentries: { recruit: 8, regular: 11, veteran: 13 },
  patrol: { recruit: 2, regular: 3, veteran: 3 },
  // Flares over the field before anyone is found: from the pop to the light, how long one burns, and
  // the least and most ticks of dark between two.
  flare: { warns: 2 * 30, burns: 9 * 30, dark: { recruit: [13 * 30, 20 * 30], regular: [10 * 30, 16 * 30], veteran: [7 * 30, 12 * 30] } },
  // They light the field, not the German trenches: this far east at most.
  flareEast: 24,
  // A shout wakes everyone this near. One of them runs for the gong and beats it so long; if he
  // falls, another goes after a while. With nobody to run, the noise itself wakes the rest in the end.
  shout: 17,
  runs: 40,
  rings: 70,
  next: 4 * 30,
  noise: 25 * 30,
  // After the alarm: men after them at once, for one player and for each more, and how often another comes.
  hunters: { recruit: 3, regular: 4, veteran: 5 },
  huntersEach: 1,
  huntEvery: { recruit: 13 * 30, regular: 9 * 30, veteran: 7 * 30 },
  // With the telephone dead the help comes slower and there is less of it.
  cutSlows: 2,
  cutSpares: 2,
  flareEvery: 24 * 30,
  // How near the sap the whole party must be to be home.
  home: 5,
};

const at = (g: Pick<Game, "map">, s: Spot): Post => ({ ...s, y: groundHeight(s.x, s.z, g.map) });

const plan: MissionPlan = {
  id: "lights-out",
  team: "blue",
  seats: 4,
  crew: 22,
  cutters: true,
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
  const left = [!goal(m, "line")!.done && "cut the phone line", !goal(m, "plans")!.done && "steal the plans"].filter(Boolean).join(" and ");
  const next = left ? `${left[0].toUpperCase()}${left.slice(1)}` : "Go home, back to your own trench";
  return alarmed(m) ? `They know you're here! ${next}${left ? ", then run home" : ", fast"}` : `${next}. Don't be seen`;
}

// ---- The night before anyone is found ---------------------------------------

function pick<T>(g: Game, from: readonly T[], n: number): T[] {
  const left = [...from],
    out: T[] = [];
  while (left.length && out.length < n) out.push(...left.splice(Math.floor(g.random() * left.length), 1));
  return out;
}
function setWatch(g: Game, m: MissionState) {
  for (const beat of [...setBeats, ...pick(g, spareBeats, onDifficulty(g, lightsOutRules.sentries) - setBeats.length)]) {
    const route = beat.map((s) => at(g, s));
    bringOn(g, m, route[0], sentry(route));
  }
  // The patrol sets out from anywhere on its round.
  const from = Math.floor(g.random() * patrolRound.length),
    round = [...patrolRound.slice(from), ...patrolRound.slice(0, from)].map((s) => at(g, s));
  let leader = -1;
  for (let place = 0; place < onDifficulty(g, lightsOutRules.patrol); place++) {
    const p = bringOn(g, m, at(g, { x: round[0].x + place * 1.2, z: round[0].z, yaw: round[0].yaw }), sentry(round));
    if (!p) break;
    if (!place) leader = p.id;
    (m.roles[p.id] as Sentry).file = { leader, place };
  }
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
  m.tally.shout = g.tick;
  m.tally.runs = g.tick + lightsOutRules.runs;
  g.emit({ type: "mission", phase: "stir", actor: by.id });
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
  } else if (g.tick >= m.tally.runs) {
    // Whoever is nearest the gong, of those who aren't out in the field.
    const next = men.filter((p) => p.x > 38).sort((a, b) => apart(a, to) - apart(b, to))[0];
    if (next) {
      m.roles[next.id] = { kind: "gong", goal: to, since: g.tick };
      next.path = [];
    }
  }
  if (g.tick - m.tally.shout >= lightsOutRules.noise) raise(g, m, runner ?? men[0]);
}

// Comrades found dead this match; the simulation's own.
const found = new WeakMap<MissionState, Set<number>>();

function raise(g: Game, m: MissionState, by: Soldier) {
  m.tally.alarm = g.tick;
  m.wary = [];
  g.emit({ type: "mission", phase: "alarm", actor: by.id });
  if (g.botSettings.difficulty === "veteran" && !goal(m, "plans")!.done) {
    finish(g, m, "failed", "They raised the alarm");
    return;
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
  if (g.tick < m.tally.next) return;
  const cut = goal(m, "line")!.done,
    party = players(g).filter(standing);
  if (!party.length) return;
  m.tally.next = g.tick + onDifficulty(g, lightsOutRules.huntEvery) * (cut ? lightsOutRules.cutSlows : 1);
  const most =
    onDifficulty(g, lightsOutRules.hunters) + lightsOutRules.huntersEach * (party.length - 1) - (cut ? lightsOutRules.cutSpares : 0);
  if (hunters(g, m).length >= most) return;
  const door = doors
    .map((d) => at(g, d))
    .filter((d) => party.every((p) => dist(p, d) > 20))
    .sort((a, b) => apart(a, party[0]) - apart(b, party[0]))[0];
  if (door) bringOn(g, m, door, { kind: "hunt" });
}

function homeward(g: Game, m: MissionState) {
  const home = goal(m, "home")!;
  if (!home.open) return;
  const party = players(g).filter((p) => p.hp > 0);
  if (!party.length || !party.every((p) => dist(p, home) < lightsOutRules.home && !p.downed)) return;
  for (const p of party) m.out[p.id] = g.tick;
  finish(g, m, "won", alarmed(m) ? "You got home, but they saw you" : "Nobody saw you", 6);
}

export const lightsOut: MissionScript = {
  plan,
  begin(g, m) {
    m.stage = "out";
    m.goals = [
      job(g, "line", "Phone line", "CUT THE LINE", phoneLine, lightsOutRules.lineTicks, "PHONE LINE CUT · THEIR HELP COMES SLOWLY"),
      job(g, "plans", "Plans", "STEAL THE PLANS", dugout, lightsOutRules.plansTicks, "YOU HAVE THE PLANS"),
      { ...job(g, "home", "Your trench", "", jumpOff, 1, ""), mark: "HOME", place: true, open: false },
    ];
    m.goals[0].mark = "CUT";
    m.orders = `Cross to the German trench. ${orders(m)}`;
    found.set(m, new Set());
    setWatch(g, m);
  },
  tick(g, m) {
    if (m.result) return;
    recover(g);
    if (!alarmed(m)) {
      let lost = found.get(m);
      if (!lost) found.set(m, (lost = new Set()));
      const by = keepWatch(g, m, lost);
      if (by) stir(g, m, by);
      if (isStirred(m)) spread(g, m);
      if (!alarmed(m)) skyLight(g, m);
    } else {
      light(g, m);
      help(g, m);
    }
    if (!m.result) homeward(g, m);
  },
  done(g, m, q) {
    hearten(g);
    if (goal(m, "plans")!.done && goal(m, "line")!.done) {
      goal(m, "home")!.open = true;
      open(g, m, "home");
    }
    m.orders = orders(m);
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
