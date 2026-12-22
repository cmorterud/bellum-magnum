// Lights Out: a raiding party crosses no man's land at Ypres in the dark, gets
// through the wire, cuts the telephone line and takes the plans out of a
// dugout, and goes home. Nobody knows they are there until a sentry is sure
// of it; then the flares go up and it is a run for home.
import { groundHeight, dist } from "../map";
import { requestFlare } from "../flares";
import type { Game } from "../simulation";
import type { Soldier } from "../sim-types";
import { apart, bringOn, enemies, hunters, nearestPlayer, onDifficulty, players, standing } from "./crew";
import { finish, hearten, open, recover } from "./flow";
import type { MissionGoal, MissionPlan, MissionScript, MissionState, Post } from "./types";
import { keepWatch, sentry, sentryCommand } from "./watch";

const west = -Math.PI / 2,
  east = Math.PI / 2,
  north = 0,
  south = Math.PI;

export const lightsOutRules = {
  lineTicks: 3 * 30,
  plansTicks: 4 * 30,
  sentries: { recruit: 8, regular: 11, veteran: 13 },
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

// Everything is given on the ground plan; the height comes from the ground itself.
type Spot = { x: number; z: number; yaw?: number };
const beats: Spot[][] = [
  // Up top behind the middle of their wire, looking the way the raiders come.
  [
    { x: 39, z: -5, yaw: west },
    { x: 39, z: 9, yaw: west },
  ],
  // The front trench either side of the middle.
  [
    { x: 45, z: -10, yaw: west },
    { x: 47, z: -26, yaw: west },
  ],
  [
    { x: 45, z: 4, yaw: west },
    { x: 53, z: 24, yaw: west },
  ],
  // By the telephone, and at the dugout door.
  [
    { x: 61, z: 7, yaw: north },
    { x: 61, z: 14, yaw: south },
  ],
  [{ x: 68.6, z: -24, yaw: west }],
  // The support trench, the ways into it, and the trench between.
  [
    { x: 61, z: -17, yaw: south },
    { x: 61, z: -1, yaw: north },
  ],
  [{ x: 50, z: -6, yaw: west }],
  [
    { x: 53, z: -12, yaw: south },
    { x: 53, z: 1, yaw: north },
  ],
  [{ x: 56, z: -15, yaw: west }],
  [
    { x: 62, z: 18, yaw: north },
    { x: 69, z: 27, yaw: west },
  ],
  [
    { x: 51, z: -38, yaw: west },
    { x: 51, z: -31, yaw: west },
  ],
  [
    { x: 54, z: -39, yaw: west },
    { x: 63, z: -38, yaw: south },
  ],
  [
    { x: 40, z: -13, yaw: west },
    { x: 41, z: -27, yaw: west },
  ],
];
// Where help comes from once they are found.
const doors: Spot[] = [
  { x: 63, z: -46 },
  { x: 65, z: 45 },
  { x: 78, z: -24 },
  { x: 69, z: 31 },
  { x: 47, z: 46 },
  { x: 45, z: -47 },
];
const sap = { x: 12, z: 4 };
const line = { x: 61.7, z: 4.6 },
  dugout = { x: 70, z: -26.4 };

const at = (g: Pick<Game, "map">, s: Spot): Post => ({ ...s, y: groundHeight(s.x, s.z, g.map) });

const plan: MissionPlan = {
  id: "lights-out",
  team: "blue",
  seats: 4,
  crew: 18,
  cutters: true,
  start: [
    { x: 14, y: 0, z: 4, yaw: east },
    { x: 13, y: 0, z: 6, yaw: east },
    { x: 13, y: 0, z: 2, yaw: east },
    { x: 11.5, y: 0, z: 4, yaw: east },
  ],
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
  const left = [!goal(m, "line")!.done && "cut the telephone line", !goal(m, "plans")!.done && "take the plans"]
    .filter(Boolean)
    .join(" and ");
  const next = left ? `${left[0].toUpperCase()}${left.slice(1)}` : "Get back to your sap";
  return alarmed(m) ? `The alarm is up. ${next}${left ? ", then run for home" : " as fast as you can"}` : `${next}, and don't be seen`;
}

// Comrades found dead this match; the simulation's own.
const found = new WeakMap<MissionState, Set<number>>();

function raise(g: Game, m: MissionState, by: Soldier) {
  m.tally.alarm = g.tick;
  m.wary = [];
  g.emit({ type: "mission", phase: "alarm", actor: by.id });
  if (g.botSettings.difficulty === "veteran") {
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
  finish(g, m, "won", alarmed(m) ? "Home, with half the German line awake" : "Nobody knew you had been", 6);
}

export const lightsOut: MissionScript = {
  plan,
  begin(g, m) {
    m.stage = "out";
    for (const p of players(g)) p.y = groundHeight(p.x, p.z, g.map);
    m.goals = [
      job(g, "line", "Telephone line", "CUT THE LINE", line, lightsOutRules.lineTicks, "THE LINE IS DEAD · HELP WILL COME SLOWLY"),
      job(g, "plans", "Plans", "TAKE THE PLANS", dugout, lightsOutRules.plansTicks, "YOU HAVE THE PLANS"),
      { ...job(g, "home", "Your sap", "", sap, 1, ""), mark: "HOME", place: true, open: false },
    ];
    m.goals[0].mark = "CUT";
    m.orders = `Get through the wire. ${orders(m)}`;
    found.set(m, new Set());
    for (const beat of beats.slice(0, onDifficulty(g, lightsOutRules.sentries))) {
      const route = beat.map((s) => at(g, s));
      bringOn(g, m, route[0], sentry(route));
    }
  },
  tick(g, m) {
    if (m.result) return;
    recover(g);
    if (!alarmed(m)) {
      let lost = found.get(m);
      if (!lost) found.set(m, (lost = new Set()));
      const by = keepWatch(g, m, lost);
      if (by) raise(g, m, by);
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
  play: (g, m, p) => (m.result ? undefined : sentryCommand(g, m, p)),
};
