// Burn the Airship: a boarding party rides in on the wings of aeroplanes
// (airship-ride.ts), jumps down on the stern of a Zeppelin, tears an engine
// car off her, lets her own bombs go, takes the wheel and turns her into the
// next airship, and gets off by parachute ahead of the fire that starts.
// The jobs are in airship-jobs.ts, the fire and the jump in airship-fire.ts.
import { hullRadius, zeppelinHull, zeppelinLevels } from "../zeppelin-map";
import type { Game } from "../simulation";
import { bringOn, enemies, firedSince, hunters, onDifficulty, players, sendAway } from "./crew";
import { airshipField, blast, breaksAt, burnOn, comeDown, fireRules, fireView, flames, lightHer, runForIt, wayOut } from "./airship-fire";
import { firstOrders, jobBySelf, jobDone, jobs, jobView, loosenCar, wayToJob, wheelTurning, workJobs } from "./airship-jobs";
import { hearten, open, recover } from "./flow";
import { atMachines, beginRide, carryRider, halfwayOn, rideOn, rideView } from "./airship-ride";
import type { MissionPlan, MissionScript, MissionState, MissionView, Post } from "./types";

const { keel, gallery, top } = zeppelinLevels;
const toStern = -Math.PI / 2,
  toBow = Math.PI / 2;

export const airshipRules = {
  guards: { recruit: 7, regular: 9, veteran: 11 },
  // Men hunting the party at once, for one player and for each more; how often another comes.
  hunters: { recruit: 2, regular: 2, veteran: 3 },
  huntersEach: 0.3,
  huntEvery: { recruit: 15 * 30, regular: 12 * 30, veteran: 10 * 30 },
  // On Veteran a shot loosed among the gas cells lets gas out, and the fire starts nearer and runs faster for it.
  leaksMost: 30,
};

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
  { x: -36, y: gallery, z: 0, yaw: toStern },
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
  seconds: 900,
  curtain: fireRules.curtain,
  burns: true,
};

function hunt(g: Game, m: MissionState) {
  const party = players(g).filter((p) => p.hp > 0 && p.chute === undefined);
  if (!party.length || g.tick < (m.tally.next ?? 0) || wheelTurning(m)) return;
  // Nobody hunts them until something has given them away.
  const quiet = !m.goals.some((q) => q.done) && !enemies(g).some((p) => p.hp <= 0 && !p.away);
  if (quiet && g.tick - m.began < 40 * 30) return;
  const most = Math.round(onDifficulty(g, airshipRules.hunters) + airshipRules.huntersEach * (party.length - 1));
  m.tally.next = g.tick + onDifficulty(g, airshipRules.huntEvery) / (party.length > 1 ? 1.2 : 1);
  if (hunters(g, m).length >= most) return;
  // They come out of whichever crew space the party is farther from.
  const near = (x: number) => Math.min(...party.map((p) => Math.abs(p.x - x)));
  const door = near(doors.bow.x) >= near(doors.stern.x) ? doors.bow : doors.stern;
  if (near(door.x) < 16) return;
  bringOn(g, m, door, { kind: "hunt" });
}

const leaking = (g: Game) => g.botSettings.difficulty === "veteran";

const views: Record<string, Pick<MissionView, "prompt">> = { ride: rideView, jobs: jobView };

export const airship: MissionScript = {
  plan,
  begin(g, m) {
    m.goals = jobs();
    for (const at of watch.slice(0, onDifficulty(g, airshipRules.guards))) bringOn(g, m, at, { kind: "post", at });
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
      return;
    }
    recover(g);
    if (m.stage === "burning") {
      burnOn(g, m);
      return;
    }
    hunt(g, m);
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
  mark: (m, goal, p) => (goal.id === "jump" ? wayOut(m, p) : wayToJob(goal, p)),
  field: (map) => airshipField({ ...map, boxes: loosenCar(map.boxes) }),
  view: { ...fireView, prompt: (g, p, key) => (views[g.mission!.stage] ?? fireView).prompt!(g, p, key) },
};
