// Burn the Airship: a boarding party rides in on the wings of aeroplanes
// (airship-ride.ts), jumps down on the stern of a Zeppelin, tears an engine
// car off her, lets her own bombs go, does two more jobs that differ from run
// to run (airship-deal.ts), takes the wheel and turns her into the
// next airship, and gets off by parachute ahead of the fire that starts.
// The jobs are in airship-jobs.ts, the fire and the jump in airship-fire.ts.
import { hullRadius, zeppelinHull, zeppelinLevels } from "../zeppelin-map";
import type { Game } from "../simulation";
import { bringOn, enemies, firedSince, hunters, onDifficulty, players, sendAway } from "./crew";
import { airshipField, blast, breaksAt, burnOn, comeDown, fireRules, fireView, flames, lightHer, runForIt, wayOut } from "./airship-fire";
import { crash, pastTheHole, tearable } from "./airship-crash";
import { firstOrders, jobBySelf, jobDone, jobs, jobView, loosenCars, wayToJob, wheelTurning, workJobs } from "./airship-jobs";
import { hearten, open, reached, recover } from "./flow";
import { deal, doors, luck } from "./airship-deal";
import { beginTasks, taskRules } from "./airship-tasks";
import { airshipSteps } from "./airship-steps";
import { dealTroubles } from "./airship-wheel";
import { atMachines, beginRide, carryRider, halfwayOn, rideOn, rideView } from "./airship-ride";
import { resting } from "./pacing";
import { lot } from "./variety";
import type { MissionPlan, MissionScript, MissionState, MissionView } from "./types";

const { gallery, top } = zeppelinLevels;
const toBow = Math.PI / 2;

export const airshipRules = {
  guards: { recruit: 6, regular: 9, veteran: 7 },
  // More of them for each player after the first.
  guardsEach: { recruit: 0.4, regular: 0.8, veteran: 1.7 },
  // Lesser jobs in a run, of the four there are.
  tasks: 2,
  // Men hunting the party at once, for one player and for each more; how often another comes.
  hunters: { recruit: 1.4, regular: 2, veteran: 2 },
  huntersEach: 0.3,
  huntEvery: { recruit: 15 * 30, regular: 12 * 30, veteran: 10 * 30 },
  // On Veteran a shot loosed among the gas cells lets gas out, and the fire starts nearer and runs faster for it.
  leaksMost: 30,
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
  seconds: 900,
  curtain: fireRules.curtain,
  burns: true,
};

function hunt(g: Game, m: MissionState) {
  const party = players(g).filter((p) => p.hp > 0 && p.chute === undefined);
  if (!party.length || g.tick < (m.tally.next ?? 0) || wheelTurning(m) || resting(m)) return;
  // Nobody hunts them until something has given them away.
  const quiet = !m.goals.some((q) => q.done) && !enemies(g).some((p) => p.hp <= 0 && !p.away);
  if (quiet && g.tick - m.began < 40 * 30) return;
  const most = Math.round(onDifficulty(g, airshipRules.hunters) + airshipRules.huntersEach * (party.length - 1));
  m.tally.next =
    g.tick + (onDifficulty(g, airshipRules.huntEvery) / (party.length > 1 ? 1.2 : 1)) * (m.tally.radio ? taskRules.silence : 1);
  if (hunters(g, m).length >= most) return;
  // They come out of any of the crew's spaces the party is well away from.
  const near = (x: number) => Math.min(...party.map((p) => Math.abs(p.x - x)));
  const clear = doors.filter((at) => near(at.x) >= 16);
  if (clear.length) bringOn(g, m, clear[Math.floor(g.random() * clear.length)], { kind: "hunt" });
}

const leaking = (g: Game) => g.botSettings.difficulty === "veteran";

const views: Record<string, Pick<MissionView, "prompt">> = { ride: rideView, jobs: jobView };

export const airship: MissionScript = {
  plan,
  steps: airshipSteps,
  begin(g, m) {
    const guards = onDifficulty(g, airshipRules.guards) + onDifficulty(g, airshipRules.guardsEach) * (players(g).length - 1),
      next = luck(lot(m, "airship")),
      dealt = deal(Math.round(guards), airshipRules.tasks, next);
    m.goals = jobs(dealt);
    m.tally.car = dealt.car;
    dealTroubles(m, next);
    for (const at of dealt.posts) bringOn(g, m, at, { kind: "post", at });
    beginTasks(g, m, dealt);
    beginRide(g, m);
  },
  tick(g, m) {
    if (m.result) {
      // She goes up behind them as they fall, until she breaks (src/render/airship-burning.ts).
      if (g.tick % 14 === 0 && g.tick - m.since < breaksAt * 30) {
        // Bursting out through her sides, where they can see it.
        const x = (g.random() - 0.5) * 120,
          out = (hullRadius(x) + 0.6) * (g.random() < 0.5 ? 1 : -1),
          a = g.random() * 1.2 - 0.3;
        blast(g, x, zeppelinHull.axis + Math.sin(a) * Math.abs(out), out * Math.cos(a), 9);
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
    if (m.stage === "ride") {
      if (!rideOn(g, m)) return;
      // The clock starts when their boots are on her.
      m.began = g.tick;
      m.orders = firstOrders;
      hearten(g);
      open(g, m, "jobs");
      reached(g, m, "aboard");
      return;
    }
    recover(g);
    if (m.stage === "burning") {
      burnOn(g, m);
      return;
    }
    hunt(g, m);
    crash(g, m);
    // The two of them meet, bow to bow, and the fire comes aboard there.
    if (workJobs(g, m)) {
      blast(g, 73, zeppelinHull.axis, 0, 12);
      lightHer(g, m, { x: 58 });
      return;
    }
    if (leaking(g) && (m.tally.leaks ?? 0) < airshipRules.leaksMost)
      for (const p of players(g))
        if (firedSince(g, p) && p.chute === undefined && p.y > gallery - 0.6 && p.y < top - 2) {
          m.tally.leaks = (m.tally.leaks ?? 0) + 1;
        }
  },
  done: jobDone,
  carry(g, m, p, c) {
    if (carryRider(g, m, p, c)) return true;
    if (p.chute === undefined) return false;
    comeDown(g, m, p, c);
    return true;
  },
  halfway: halfwayOn,
  play(g, m, p) {
    if (m.stage === "ride") return atMachines(g, m, p);
    return m.stage === "burning" && m.roles[p.id]?.kind === "flee" ? runForIt(g, m, p) : undefined;
  },
  bySelf: (g, m, p) => (m.stage === "burning" ? runForIt(g, m, p) : jobBySelf(g, m, p)),
  mark: (m, goal, p) => (goal.id === "jump" ? wayOut(m, p) : ((goal.id === "wheel" ? pastTheHole(m, p) : undefined) ?? wayToJob(goal, p))),
  field: (map) => tearable(airshipField({ ...map, boxes: loosenCars(map.boxes) })),
  view: { ...fireView, prompt: (g, p, key) => (views[g.mission!.stage] ?? fireView).prompt!(g, p, key) },
};
