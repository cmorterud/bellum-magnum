// The jobs of Spring Offensive's north and centre lanes, on trial (src/maps/spring-offensive/flag-jobs.ts).
import { beforeEach, expect, it } from "vitest";
import { flagJobPart } from "./bot-flag-jobs";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { calledShellProfile, grenadeExplosionProfile } from "./destruction";
import type { Vec } from "./engine/vec";
import { flagJobRules, flagLoad, isKind, isLoad, jobAt, jobPlan, ringShut, type FlagJobPlan } from "./flag-job-state";
import { advanceFlagJobs, strainRoad, strikePillbox, withFlagJobs, workFlagJob } from "./flag-jobs";
import { flagJobMark, flagJobPrompt, flagJobTask } from "./flag-jobs-view";
import { loadCommand } from "./flag-loads";
import { bodyBlocked, dist, groundHeight } from "./map";
import { pathfind } from "./navigation";
import { advanceOffensive } from "./offensive";
import { ordersRules } from "./orders";
import type { Soldier } from "./sim-types";
import { Game } from "./simulation";
import { springOffensiveMap } from "./spring-offensive-map";
import { chargeExplosionProfile } from "./sapper";

const trial = withFlagJobs(springOffensiveMap, true);
let g: Game;
const flag = (id: string) => g.sectors.findIndex((s) => s.id === id);
const job = (id: string) => jobAt(g, flag(id))!;
const men = (team: "blue" | "red") => g.players.filter((p) => p.team === team);
const put = (p: Soldier, at: Vec) => Object.assign(p, { x: at.x, z: at.z, y: groundHeight(at.x, at.z, g.map), tank: undefined, hp: 100 });
const hold = { ...idle(), interact: true };
function work(who: Soldier[], ticks: number) {
  for (let i = 0; i < ticks; i++) {
    g.tick++;
    for (const p of who) workFlagJob(g, p, { ...hold });
    advanceFlagJobs(g);
    advanceOffensive(g);
  }
}
const planOf = <K extends FlagJobPlan["kind"]>(id: string, kind: K) => {
  const j = job(id);
  if (!isKind(j, kind)) throw Error(`no ${kind}`);
  return jobPlan(g, j);
};
/** A lane at this flag, everything before it taken for good. */
function openAt(id: string) {
  const lane = g.offensive!.lanes!.find((l) => l.flags.includes(flag(id)))!;
  lane.at = lane.best = lane.flags.indexOf(flag(id));
  lane.openUntil = undefined;
  for (const i of lane.flags.slice(0, lane.at)) Object.assign(g.sectors[i], { owner: "red", control: -1 });
  work([], 1);
}
const owner = (id: string) => g.sectors[flag(id)].owner;

beforeEach(() => {
  g = new Game(
    new WorldCollision(trial),
    true,
    480 * 30,
    3,
    { difficulty: "regular" },
    { map: trial, humanPlayerIds: [0], humanTeam: "red", tanks: true, teamSize: 8 },
  );
  g.tick = g.offensive!.zeroHour!.at;
  for (const p of g.players) put(p, { x: p.team === "blue" ? -160 : 160, z: 0 });
  work([], 1);
});

it("has a job at every flag but the quarry, only when asked for", () => {
  expect(trial.flagJobs!.jobs.map((j) => j.flag).sort()).toEqual(["A", "B", "C", "D", "E", "F", "H", "I"]);
  expect(withFlagJobs(springOffensiveMap).flagJobs!.jobs).toHaveLength(3);
  expect(ringShut(g, flag("G"))).toBe(false);
});

it("has a way to every place for a man on foot", () => {
  const places: Vec[] = [
    ...planOf("E", "houses").houses.flatMap((h) => h.rooms),
    planOf("B", "maps").from,
    planOf("B", "maps").to,
    planOf("D", "kiln").from,
    planOf("D", "kiln").to,
  ];
  for (const at of places) {
    // From the flag of the lane before, on the German side.
    const way = pathfind({ x: at.x + 24, z: at.z }, at, trial);
    expect(way.length, JSON.stringify(at)).toBeGreaterThan(0);
    expect(dist(way.at(-1)!, at), JSON.stringify(at)).toBeLessThan(2);
  }
  for (const { from, to } of [planOf("B", "maps"), planOf("D", "kiln")]) {
    expect(dist(from, to)).toBeGreaterThan(45);
    // The maps lie on the manor's own floor.
    for (const at of [from, to].filter((at) => at !== planOf("B", "maps").from))
      expect(bodyBlocked(at.x, at.z, groundHeight(at.x, at.z, trial), 0.4, trial), JSON.stringify(at)).toBe(false);
  }
});

it("silences the enemy's artillery once the phone cable is cut", () => {
  const [a, b] = men("red"),
    at = planOf("H", "cable").blocks[0];
  put(a, { x: at.x + 1.2, z: at.z });
  expect(flagJobPrompt(g, a, "F")).toContain("HOLD F · CUT THE PHONE CABLE");
  a.loadout = b.loadout = "rifleman";
  work([a], flagJobRules.cable / 2);
  put(b, { x: at.x - 1.2, z: at.z });
  // Two of them need half the time.
  work([a, b], flagJobRules.cable / 4);
  expect(owner("H")).toBe("red");
  expect(g.artillery.readyAt.blue - g.tick).toBeGreaterThan(flagJobRules.silence - 5);
});

it("takes the village house by house, and only from an empty one", () => {
  openAt("E");
  const [a] = men("red"),
    foe = men("blue")[0],
    { houses } = planOf("E", "houses");
  expect(flagJobTask(g, flag("E"))).toBe("CLEAR THE HOUSES · 0 OF 3");
  put(a, houses[0]);
  put(foe, houses[0]);
  work([], flagJobRules.house * 2);
  expect(job("E").houses![0]).toBe(0);
  expect(flagJobPrompt(g, a, "F")).toContain("CLEAR THE ENEMY OUT OF THE TOWN HALL");
  put(foe, { x: -160, z: 0 });
  work([], flagJobRules.house);
  expect(flagJobTask(g, flag("E"))).toBe("CLEAR THE HOUSES · 1 OF 3");
  // It stays taken when the enemy comes back to it.
  put(foe, houses[0]);
  for (const h of houses.slice(1)) {
    expect(owner("E")).not.toBe("red");
    put(a, h);
    work([], flagJobRules.house);
  }
  expect(owner("E")).toBe("red");
});

it("steals the maps: both hands full, dropped by whoever falls, brought home by the next", () => {
  openAt("B");
  const [a, b] = men("red"),
    foe = men("blue")[0],
    { from, to } = planOf("B", "maps");
  put(a, from);
  work([], 1);
  expect(flagLoad(g, a)).toBe(job("B"));
  const c = { ...idle(), fire: true, grenade: true, sprint: true };
  loadCommand(g, a, c);
  expect([c.fire, c.grenade, c.sprint]).toEqual([false, false, false]);
  expect(flagJobMark(g, "F")?.text).toContain("BRING THE MAPS HERE");
  const half = { x: (from.x + to.x) / 2, z: to.z };
  put(a, half);
  work([], 1);
  a.hp = 0;
  work([], 1);
  expect(job("B").load).toMatchObject({ by: undefined, at: { x: half.x } });
  // Left with the enemy they go back; taken up in time they go on.
  put(foe, half);
  work([], flagJobRules.back - 5);
  put(b, half);
  work([], 1);
  // The player had his half minute's grace, but he is dead: a bot takes them.
  expect(job("B").load!.by).toBe(b.id);
  put(b, to);
  work([], 1);
  expect(owner("B")).toBe("red");
});

it("gives the maps back to an enemy who stands by them", () => {
  openAt("B");
  const [a] = men("red"),
    { from, to } = planOf("B", "maps");
  put(a, from);
  work([], 1);
  put(a, to.x > from.x ? { x: from.x + 20, z: from.z } : from);
  work([], 1);
  a.hp = 0;
  work([], 1);
  put(men("blue")[0], { x: from.x + 20, z: from.z });
  work([], flagJobRules.back + 1);
  expect(dist(job("B").load!.at, from)).toBeLessThan(0.1);
});

it("puts down what he carries with the key", () => {
  openAt("D");
  const [a] = men("red");
  put(a, planOf("D", "kiln").from);
  work([], 1);
  expect(flagLoad(g, a)).toBeDefined();
  loadCommand(g, a, { ...hold });
  expect(flagLoad(g, a)).toBeUndefined();
  work([], 5);
  expect(flagLoad(g, a)).toBeUndefined();
});

it("carries the explosives to the kiln, lights the fuse and brings it down", () => {
  openAt("D");
  const [a] = men("red"),
    foe = men("blue")[0],
    { from, to, falls } = planOf("D", "kiln");
  put(a, from);
  work([], 1);
  put(a, to);
  work([], 1);
  expect(job("D").load!.home).toBe(true);
  expect(flagJobPrompt(g, a, "F")).toContain("LIGHT THE FUSE");
  work([a], ordersRules.layTicks);
  expect(job("D").charge).toBeDefined();
  put(a, { x: 160, z: 0 });
  put(foe, to);
  work([foe], ordersRules.pullTicks);
  expect(job("D").charge).toBeUndefined();
  put(foe, { x: -160, z: 0 });
  put(a, to);
  work([a], ordersRules.layTicks);
  put(a, { x: 160, z: 0 });
  work([], ordersRules.fuseTicks + 1);
  expect(owner("D")).toBe("red");
  expect(falls.length).toBeGreaterThan(10);
  expect(falls.every((id) => g.map.destruction!.objects[id].stage === 2)).toBe(true);
});

it("breaks the pillbox open with grenades, charges and shells of the attack alone", () => {
  openAt("A");
  const [a] = men("red"),
    foe = men("blue")[0],
    { at, falls, depth } = planOf("A", "pillbox"),
    wall = { x: at.x + depth / 2 + 1, z: at.z };
  strikePillbox(g, wall, foe.id, chargeExplosionProfile);
  strikePillbox(g, { x: wall.x + 6, z: wall.z }, a.id, chargeExplosionProfile);
  expect(job("A").broken).toBe(0);
  strikePillbox(g, wall, a.id, grenadeExplosionProfile);
  strikePillbox(g, wall, a.id, calledShellProfile);
  strikePillbox(g, wall, a.id, chargeExplosionProfile);
  expect(job("A").broken).toBeCloseTo(flagJobRules.breach.grenade + flagJobRules.breach.barrage + flagJobRules.breach.charge);
  // Some of it is down, and it stands no other wear.
  const down = () => falls.filter((id) => g.map.destruction!.objects[id].stage === 2).length;
  expect(down()).toBeGreaterThan(0);
  expect(down()).toBeLessThan(falls.length);
  const left = falls.at(-1)!,
    object = g.map.destruction!.objects[left];
  object.hp -= 100;
  strainRoad(g, { kind: "artillery", objects: [{ id: left, hp: object.hp, stage: 0 }] } as unknown as Parameters<typeof strainRoad>[1]);
  expect(object.hp).toBe(object.maxHp);
  strikePillbox(g, wall, a.id, chargeExplosionProfile);
  work([], 1);
  expect(owner("A")).toBe("red");
  expect(down()).toBe(falls.length);
});

it("sends bots to each of them", () => {
  for (const id of ["H", "E", "B", "D", "A"]) {
    if (id !== "H") openAt(id);
    g.tick += 40 * 30;
    expect(
      men("red").some((p) => flagJobPart(g, p)),
      id,
    ).toBe(true);
  }
  const j = job("B");
  expect(isLoad(j)).toBe(true);
});
