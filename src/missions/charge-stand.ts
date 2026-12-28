// The last stand at the wells: once their fate is settled the garrison comes back
// for them in waves out of the town, and half of each wave carries fire. A man
// left alone at a well lights its fuse again. When the column rides in they run.
import type { ChargeSetting } from "../cavalry/setting";
import { groundHeight } from "../map";
import type { Game } from "../simulation";
import { row, waysIn } from "./charge-beats";
import { bringOn, enemies, forParty, onDifficulty, players, standing } from "./crew";
import { finish, hearten, open, reached } from "./flow";
import { deal } from "./variety";
import type { MissionState } from "./types";

export const standRules = {
  // How long they have to hold, and when in it each wave comes, seconds.
  seconds: { recruit: 55, regular: 65, veteran: 70 },
  waves: [4, 21, 38],
  // Men in a wave for one player; the last comes from two sides at once.
  men: { recruit: 3, regular: 4, veteran: 3 },
  // And the share of that more for each friend.
  each: { recruit: 0.35, regular: 0.35, veteran: 0.5 },
  // A man this near a well with nobody of ours this near him has it burning in so many seconds.
  at: 4.5,
  kept: 4,
  lights: { recruit: 6, regular: 5, veteran: 4 },
  // And it goes up so many seconds later.
  fuse: { recruit: 30, regular: 26, veteran: 23 },
};
const S = standRules;
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const wellGoal = (m: MissionState, s: ChargeSetting, i: number) => m.goals.find((q) => q.id === s.wells[i].id)!;

/** The wells to hold: marked, with nothing to be done at them until one burns. */
function keep(m: MissionState, s: ChargeSetting, i: number) {
  Object.assign(wellGoal(m, s, i), { open: true, done: false, reach: 0, progress: 0, mark: "HOLD", said: "FUSE OUT" });
  delete m.tally[`lit${i}`];
  m.tally[`near${i}`] = 0;
}
export function toStand(g: Game, m: MissionState, s: ChargeSetting) {
  hearten(g);
  open(g, m, "stand");
  reached(g, m, m.ride!.blown.length ? "stand-2" : "stand");
  m.orders = "Hold the wells until the column comes";
  m.clock = "HELP COMES IN";
  m.deadline = g.tick + onDifficulty(g, S.seconds) * 30;
  // The guns are long taken: only the wells are left to look after.
  m.goals = m.goals.filter((q) => s.wells.some((w) => w.id === q.id));
  for (const i of m.ride!.safe) keep(m, s, i);
  g.emit({ type: "mission", phase: "stand", news: "hold" });
}
/** Its fuse is out again. */
export const doused = keep;

function wave(g: Game, m: MissionState, s: ChargeSetting, n: number) {
  const ways = deal(m, "stand", waysIn(s)),
    last = n === S.waves.length - 1,
    men = forParty(g, S.men, onDifficulty(g, S.each));
  for (let k = 0; k < men; k++) {
    const from = ways[(n + (last ? k % 2 : 0)) % ways.length],
      at = row(g, from, k, Math.PI / 2),
      // The nearest well still standing to where he comes from.
      well = m.ride!.safe.map((i) => s.wells[i]).sort((a, b) => flat(a, from) - flat(b, from))[k % 4 === 3 ? 1 : 0];
    bringOn(
      g,
      m,
      at,
      k % 2 && well
        ? { kind: "storm", goal: { x: well.x - 2.4, y: groundHeight(well.x - 2.4, well.z, g.map), z: well.z } }
        : { kind: "hunt" },
    );
  }
  g.emit({ type: "mission", phase: "stand", news: "wave" });
}

/** `blow` sends a well up. */
export function stand(g: Game, m: MissionState, s: ChargeSetting, blow: (i: number) => void) {
  const since = (g.tick - m.since) / 30,
    r = m.ride!;
  S.waves.forEach((at, n) => {
    if (since < at || m.tally[`wave${n}`]) return;
    m.tally[`wave${n}`] = 1;
    wave(g, m, s, n);
  });
  for (const i of [...r.safe]) {
    const w = s.wells[i],
      lit = m.tally[`lit${i}`];
    if (lit !== undefined) {
      if (g.tick < lit) continue;
      r.safe.splice(r.safe.indexOf(i), 1);
      delete m.tally[`lit${i}`];
      blow(i);
      if (m.result) return;
      continue;
    }
    const him = enemies(g).find((p) => standing(p) && flat(p, w) < S.at),
      kept = him && players(g).some((p) => standing(p) && flat(p, him) < S.kept);
    m.tally[`near${i}`] = him && !kept ? (m.tally[`near${i}`] ?? 0) + 1 : Math.max(0, (m.tally[`near${i}`] ?? 0) - 1);
    if (!him || m.tally[`near${i}`] < onDifficulty(g, S.lights) * 30) continue;
    m.tally[`lit${i}`] = g.tick + onDifficulty(g, S.fuse) * 30;
    Object.assign(wellGoal(m, s, i), { reach: 4.2, progress: 0, mark: "CUT THE FUSE" });
    g.emit({ type: "mission", phase: "stand", news: "lit", label: w.name });
    // His work is done: he turns on them.
    m.roles[him.id] = { kind: "hunt" };
  }
  if (since < onDifficulty(g, S.seconds)) return;
  // They can hear the column coming: whoever is left throws it in, and nobody waits for a fuse.
  for (const p of enemies(g))
    if (p.hp > 0) m.roles[p.id] = { kind: "run", since: g.tick, goal: { x: s.town.x - 20, y: p.y, z: p.z * 0.8 } };
  g.emit({ type: "mission", phase: "stand", news: "broke" });
  finish(g, m, "won", r.blown.length ? "Two wells are safe. The horses can drink" : s.words.won, 11);
}
/** Seconds until the soonest fuse, for the strip. */
export function burning(m: MissionState): number | undefined {
  const lit = Object.entries(m.tally).flatMap(([k, at]) => (/^lit\d/.test(k) ? [at] : []));
  return lit.length ? Math.min(...lit) : undefined;
}
