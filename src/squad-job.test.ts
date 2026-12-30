import { describe, expect, it, test } from "vitest";
import { botJobRules, jobPart } from "./bot-job";
import { WorldCollision } from "./collision-world";
import { type Command, idle } from "./command";
import { artilleryRules, nextAmbientShell } from "./artillery";
import type { Vec } from "./engine/vec";
import { blocked, dist, groundHeight } from "./map";
import { routesJoin } from "./navigation";
import { dominationMap } from "./offensive";
import { gunsSilent, jobGun, jobHomes, jobRules, jobWork } from "./job-state";
import { askJob, createJob, workJob } from "./squad-job";
import type { Event, Team } from "./sim-types";
import { Game } from "./simulation";
import { withFlagJobs } from "./flag-jobs";
import { springOffensiveMap } from "./spring-offensive-map";

const field = springOffensiveMap;
/** A battle with a squad of two on one side. */
function battle(team: Team) {
  const g = new Game(new WorldCollision(field), true, 90000, 5, undefined, {
    map: field,
    humanPlayerIds: [0, 2],
    humanTeam: team,
    ambientArtillery: false,
  });
  g.tick = g.offensive!.zeroHour!.at + 300;
  g.offensive!.zeroHour!.whistled = true;
  g.offensive!.zeroHour!.barrages = [];
  g.job = createJob(g, team);
  const seen: Event[] = [];
  const step = (ticks: number, orders: Record<number, Partial<Command>> = {}) => {
    for (let i = 0; i < ticks; i++) {
      g.stepPlayers(new Map(g.humanPlayerIds.map((id) => [id, { ...idle(), ...orders[id] }])));
      seen.push(...g.events);
    }
  };
  const put = (id: number, at: Vec) => Object.assign(g.players[id], { x: at.x, z: at.z, y: groundHeight(at.x, at.z, g.map), vy: 0 });
  const phases = () => seen.flatMap((e) => (e.type === "job" ? [e.phase] : []));
  const kill = (id: number) => Object.assign(g.players[id], { hp: 0, respawnAt: g.tick + 1e6 });
  // Nobody but the squad, so that nothing but the test happens there.
  const clear = () => {
    for (const p of g.players) if (!g.humanPlayerIds.includes(p.id)) kill(p.id);
  };
  const fall = (lane = 0) => {
    const o = g.offensive!,
      l = o.lanes![lane];
    Object.assign(g.sectors[l.flags[l.at]], { owner: o.attacker, control: o.attacker === "blue" ? 1 : -1 });
  };
  return { g, job: g.job!, seen, step, put, phases, fall, clear, kill };
}
/** The squad of two has set the bomb and stands off. */
function raid(team: Team) {
  const b = battle(team);
  b.fall();
  b.step(2);
  askJob(b.g, b.g.players[0]);
  b.clear();
  b.put(0, jobGun(b.g));
  b.put(2, { x: jobGun(b.g).x, z: jobGun(b.g).z - 22 });
  b.step(jobRules.setTicks + 2, { 0: { interact: true } });
  return b;
}

describe.each(["red", "blue"] as const)("a %s squad", (team) => {
  it("brings nobody home by flying over a flag in the aeroplane, nor joins the raid by flying over the gun", () => {
    const { g, job, step, put } = raid(team);
    put(0, { x: jobGun(g).x, z: jobGun(g).z - 27 });
    step(jobRules.fuseTicks + 1);
    expect(job.stage).toBe("home");
    const flier = g.players[0];
    flier.aloft = true;
    put(0, jobHomes(g)[0]);
    step(1);
    expect(job.home).toEqual([]);
    flier.aloft = undefined;
    put(0, jobHomes(g)[0]);
    step(1);
    expect(job.home).toEqual([0]);
    Object.assign(job, { stage: "go", kind: "guns", out: [], until: g.tick + 900 });
    flier.aloft = true;
    put(0, jobGun(g));
    step(1);
    expect(job.out).not.toContain(0);
  });
  it("is offered the job when a flag falls, sets the bomb, gets home and silences the guns", () => {
    const { g, job, step, put, phases, kill } = raid(team);
    expect(phases()).toEqual(["offered", "taken", "set"]);
    expect(job.stage).toBe("lit");
    expect([...job.out].sort()).toEqual([0, 2]);
    const away = jobHomes(g)[0];
    // Off to a safe distance, but not home.
    put(0, { x: jobGun(g).x, z: jobGun(g).z - 27 });
    step(jobRules.fuseTicks + 1);
    expect(job).toMatchObject({ stage: "home", sent: 2, blown: [{ gun: jobGun(g).gun }] });
    expect(gunsSilent(g, team === "red" ? "blue" : "red")).toBe(false);
    put(0, away);
    step(1);
    expect(phases().slice(-2)).toEqual(["home", "won"]);
    const enemy: Team = team === "red" ? "blue" : "red";
    expect(gunsSilent(g, enemy)).toBe(true);
    expect(gunsSilent(g, team)).toBe(false);
    step(1);
    expect(g.artillery.readyAt[enemy]).toBeGreaterThan(g.tick);
    // The other one is still out there, and his death ends it.
    kill(2);
    step(1);
    expect(phases().at(-1)).toBe("done");
    expect(job.stage).toBe("none");
    // Quiet until the next flag falls, and for a minute and a half at least; then he has a new gun.
    g.tick = job.prize!.least + 10;
    step(1);
    expect(gunsSilent(g, enemy)).toBe(true);
    const o = g.offensive!,
      l = o.lanes![1];
    g.sectors[l.flags[l.at]].owner = o.attacker;
    step(1);
    expect(gunsSilent(g, enemy)).toBe(false);
    expect(phases().at(-1)).toBe("back");
    expect(g.artillery.readyAt[enemy]).toBeLessThanOrEqual(g.tick + artilleryRules.initialDelay);
    expect(job.blown).toEqual([]);
  });

  it("brings a charge on its own side when nobody gets home, or nobody sets the bomb in time", () => {
    const { g, job, step, phases, seen, kill } = raid(team);
    kill(0);
    kill(2);
    step(jobRules.fuseTicks + 1);
    expect(phases().slice(-2)).toEqual(["blown", "failed"]);
    expect(seen.filter((e) => e.type === "job").at(-1)).toMatchObject({ why: "lost" });
    expect(g.offensive!.lanes!.some((l) => l.flags.some((i) => i === job.charge!.flag))).toBe(true);
    expect(job.prize).toBeUndefined();

    const late = battle(team);
    late.fall();
    late.step(2);
    askJob(late.g, late.g.players[2]);
    late.step(1);
    late.g.tick = late.job.until;
    late.step(1);
    expect(late.seen.filter((e) => e.type === "job").at(-1)).toMatchObject({ phase: "failed", why: "late" });
  });

  it("can walk to the gun, and back", () => {
    const { g } = battle(team),
      home = jobHomes(g)[0],
      gun = jobGun(g);
    expect(routesJoin(home, [gun], g.map)).toBe(true);
    // Room to stand and work there.
    g.job!.stage = "go";
    Object.assign(g.players[0], { x: gun.x, z: gun.z, y: groundHeight(gun.x, gun.z, g.map) });
    expect(jobWork(g, g.players[0])).toBe("set");
    expect(blocked(gun.x, gun.z, 0.4, g.map)).toBe(false);
  });
});

test("the enemy can stop the bomb, and the squad gets time for another", () => {
  const { g, job, put } = raid("red"),
    foe = g.players.find((p) => p.team === "blue")!;
  foe.hp = 100;
  put(foe.id, jobGun(g));
  put(0, { x: 80, z: 0 });
  expect(jobWork(g, foe)).toBe("stop");
  g.events.length = 0;
  for (let i = 0; i < jobRules.stopTicks; i++, g.tick++) expect(workJob(g, foe, { ...idle(), interact: true })).toBe(true);
  expect(g.events).toMatchObject([{ type: "job", phase: "stopped", actor: foe.id }]);
  expect(job.stage).toBe("go");
  expect(job.until - g.tick).toBeGreaterThanOrEqual(jobRules.againTicks - 2);
  // Only the squad's own men set it.
  const mate = g.players.find((p) => p.team === "red" && !g.humanPlayerIds.includes(p.id))!;
  mate.hp = 100;
  put(mate.id, jobGun(g));
  expect(jobWork(g, mate)).toBeUndefined();
});

test("an offer let go by costs nothing, and the next is a while off", () => {
  const { g, job, step, phases, fall } = battle("red");
  fall();
  step(1);
  expect(job.stage).toBe("offered");
  g.tick = job.until;
  step(1);
  expect(phases()).toEqual(["offered", "passed"]);
  expect(job.charge).toBeUndefined();
  g.tick += jobRules.apart / 2;
  fall(1);
  step(1);
  expect(job.stage).toBe("none");
  g.tick = job.readyAt + 1;
  g.offensive!.lull = undefined;
  g.offensive!.deadline = g.tick + 9000;
  fall(2);
  step(1);
  expect(job.stage).toBe("offered");
});

test("silent guns drop no stray shells", () => {
  const { g, job } = battle("red");
  g.artillery.ambient.enabled = true;
  let blue = 0;
  for (let seed = 1; seed < 40 && !blue; seed++) {
    g.artillery.ambient.seed = seed;
    if (nextAmbientShell(g)?.team === "blue") blue = seed;
  }
  expect(blue).toBeGreaterThan(0);
  job.prize = { kind: "guns", least: g.tick + 999, fell: false };
  expect(nextAmbientShell(g)).toBeNull();
});

test("he sends his men in after a failed job, once the quiet is over", () => {
  const { g, job, step, put, clear } = battle("red");
  clear();
  const flag = g.offensive!.lanes![0].flags[0],
    at = g.sectors[flag];
  const blues = g.players.filter((p) => p.team === "blue").slice(0, 6);
  blues.forEach((p, i) => {
    put(p.id, { x: at.x - 20, z: at.z + i });
    p.hp = 100;
    p.weapon = "serviceRifle";
  });
  job.charge = { flag, until: g.tick + jobRules.charge.ticks, left: 1 };
  g.offensive!.lull = { at: g.tick, until: g.tick + 40 };
  step(30);
  expect(job.charge?.left).toBe(1);
  step(30);
  expect(job.charge).toBeUndefined();
  expect(g.charges.readyAt.blue).toBeGreaterThan(g.tick);
});

test("his bots guard the gun while the squad is after it, and run to the bomb", () => {
  const g = new Game(new WorldCollision(field), true, 90000, 5, undefined, { map: field, humanPlayerIds: [0], humanTeam: "red" });
  g.tick = g.offensive!.zeroHour!.at + 300;
  g.offensive!.zeroHour!.whistled = true;
  g.job = createJob(g, "red");
  const gun = jobGun(g);
  // One of them near enough to be there in time.
  const foe = g.players.find((p) => p.team === "blue")!;
  Object.assign(foe, { x: gun.x + 12, z: gun.z - 4, y: groundHeight(gun.x + 12, gun.z - 4, g.map) });
  Object.assign(g.job!, { stage: "lit", until: g.tick + 600, raidUntil: g.tick + 900 });
  let stopped = false;
  for (let i = 0; i < 590 && !stopped; i++) {
    g.stepPlayers(new Map([[0, idle()]]));
    stopped = g.events.some((e) => e.type === "job" && e.phase === "stopped");
  }
  expect(stopped).toBe(true);
  // They are sent, and no more of them than the job is worth.
  const guards = g.players.filter((p) => jobPart(g, p));
  expect(guards).toHaveLength(1);
  for (const p of guards) expect(dist(jobPart(g, p)!.goal, gun)).toBeLessThan(botJobRules.post + 1);
}, 30_000);

test("the big gun stands only in the attack, not in the other modes", () => {
  expect(field.siegeGuns).toHaveLength(2);
  expect(dominationMap(field).siegeGuns).toHaveLength(1);
  expect(dominationMap(field).boxes.some((b) => b.id?.startsWith("siege-gun-1-"))).toBe(false);
});

it("never sends a squad to a gun that a flag falls with", () => {
  const { flagJobs } = withFlagJobs(field);
  for (const [team, guns] of [
    ["red", false],
    ["blue", true],
  ] as const) {
    const kinds = new Set<string>();
    for (const turn of [0, 0.5, 0.9]) {
      const b = battle(team);
      b.g.map.flagJobs = flagJobs;
      b.g.random = () => turn;
      b.fall();
      b.step(2);
      expect(b.job.stage).toBe("offered");
      kinds.add(b.job.kind);
    }
    expect(kinds.has("guns")).toBe(guns);
    expect(kinds.size).toBeGreaterThan(1);
  }
});
