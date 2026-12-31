import { beforeEach, describe, expect, it } from "vitest";
import { flagJobBotCommand, flagJobPart } from "./bot-flag-jobs";
import { loadCoopBattle } from "./coop/maps";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { artilleryExplosionProfile } from "./destruction";
import type { Vec } from "./engine/vec";
import { flagJobRules, flagWork, isKind, jobAt, jobPlan, ringShut, tankJobGoal, tankWantsEscort, type FlagJob } from "./flag-job-state";
import { advanceFlagJobs, blastRoad, withFlagJobs, workFlagJob } from "./flag-jobs";
import { flagJobMark, flagJobNews, flagJobPrompt, flagJobRingNote, flagJobTask } from "./flag-jobs-view";
import { bodyBlocked, dist, groundHeight } from "./map";
import { pathfind } from "./navigation";
import { advanceOffensive, laneSpawn } from "./offensive";
import { ordersRules } from "./orders";
import { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import { springOffensiveMap } from "./spring-offensive-map";
import { advanceTanks, damageTank, tankRules } from "./tanks";
import { fieldGunSites } from "./field-guns";

const trial = withFlagJobs(springOffensiveMap);
let g: Game;
const flag = (id: string) => g.sectors.findIndex((s) => s.id === id);
const job = (id: string) => jobAt(g, flag(id))!;
const men = (team: "blue" | "red") => g.players.filter((p) => p.team === team);
const put = (p: Soldier, at: Vec) => Object.assign(p, { x: at.x, z: at.z, y: groundHeight(at.x, at.z, g.map), tank: undefined, hp: 100 });
const hold = { ...idle(), interact: true };
/** So many ticks of men holding Interact, with the jobs moving on. */
function work(who: Soldier[], ticks: number) {
  for (let i = 0; i < ticks; i++) {
    g.tick++;
    for (const p of who) workFlagJob(g, p, { ...hold });
    advanceFlagJobs(g);
    advanceOffensive(g);
  }
}
const block = (n: number) => {
  const j = job("I");
  if (!isKind(j, "road")) throw Error("no road");
  return jobPlan(g, j).blocks[n];
};
const beside = (n: number, z = 0) => ({ x: block(n).x + 1.4, z: block(n).z + z });
/** The south lane at this flag, everything before it taken for good. */
function openAt(id: "F" | "C") {
  const lane = g.offensive!.lanes!.find((l) => l.name === "South")!;
  lane.at = lane.best = lane.flags.indexOf(flag(id));
  lane.openUntil = undefined;
  for (const i of lane.flags.slice(0, lane.at)) Object.assign(g.sectors[i], { owner: "red", control: -1 });
  work([], 1);
}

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
  // Nobody but whom a test puts there.
  for (const p of g.players) put(p, { x: p.team === "blue" ? -120 : 120, z: -60 });
  work([], 1);
});

it("gives a spy in the enemy's coat no job to do", () => {
  const p = men("red")[0];
  put(p, beside(0));
  expect(flagWork(g, p)?.work).toBe("clear");
  p.coat = { own: p.faction!, team: "blue" } as never;
  expect(flagWork(g, p)).toBeUndefined();
});

it("is there on the attack, online as well, and in no other mode", async () => {
  expect((await loadCoopBattle("spring-offensive", "map")).map.flagJobs!.jobs.map((j) => j.flag)).toEqual(["I", "F", "C"]);
  for (const mode of ["domination", "ctf", "orders", "hold"] as const)
    expect((await loadCoopBattle("spring-offensive", mode)).map.flagJobs).toBeUndefined();
  // The other two lanes keep their rings.
  expect(["G", "D", "A", "H", "E", "B"].some((id) => ringShut(g, flag(id)))).toBe(false);
});

it("has a place for each job", () => {
  const map = withFlagJobs(springOffensiveMap),
    pieces = map.boxes.filter((b) => b.id?.startsWith("flagjob-")),
    others = map.boxes.filter((b) => !b.id?.startsWith("flagjob-"));
  expect(pieces).toHaveLength(6);
  for (const a of pieces) {
    expect(others.filter((b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.z - b.z) < (a.d + b.d) / 2).map((b) => b.id)).toEqual(
      [],
    );
    expect(dist(a, map.sectors.find((s) => s.id === "I")!)).toBeLessThan(28);
  }
  const c = map.sectors.find((s) => s.id === "C")!,
    { x, z } = map.flagJobs!.spawns!.C.blue!;
  expect(bodyBlocked(c.x, c.z, groundHeight(c.x, c.z, map), 0.4, map)).toBe(false);
  for (const from of [-12, 0, 12]) expect(pathfind({ x, z: z + from }, c, map, true).length).toBeGreaterThan(0);
});

describe("clearing the road", () => {
  it("takes the flag, and opens the next one", () => {
    const [p] = men("red");
    expect(ringShut(g, flag("I"))).toBe(true);
    for (const n of [0, 1]) {
      put(p, beside(n));
      work([p], flagJobRules.road / 3);
      expect(g.map.destruction!.objects[`flagjob-${block(n).id}-0`].stage).toBe(2);
      expect(g.map.destruction!.objects[`flagjob-${block(n).id}-2`].stage).toBe(0);
      work([p], (flagJobRules.road * 2) / 3 + 1);
    }
    expect(g.sectors[flag("I")].owner).toBe("red");
    expect(p.captures).toBe(1);
    expect(g.offensive!.lanes!.find((l) => l.name === "South")!.at).toBe(1);
    // Britain may win it back in the ring as ever.
    expect(ringShut(g, flag("I"))).toBe(false);
  });
  it("keeps what one man has done for the next, and goes faster with an engineer or with more hands", () => {
    const [a, b, c, d] = men("red"),
      done = () => job("I").blocks![0].work;
    for (const [i, p] of [a, b, c, d].entries()) {
      p.loadout = "rifleman";
      put(p, beside(0, i - 2));
    }
    work([a], 30);
    work([b], 30);
    expect(done()).toBe(60);
    a.loadout = "sapper";
    work([a], 30);
    expect(done()).toBe(120);
    a.loadout = "rifleman";
    // Three at most.
    work([a, b, c, d], 30);
    expect(done()).toBe(210);
  });
  it("is not the defence's work, and no shell does it", () => {
    const [p] = men("blue");
    put(p, beside(0));
    work([p], 60);
    expect(job("I").blocks![0].work).toBe(0);
    const { x, z } = block(0),
      [attacker] = men("red");
    for (let i = 0; i < 6; i++) g.explode({ x, y: groundHeight(x, z, g.map) + 0.5, z }, attacker.id, "red", artilleryExplosionProfile);
    expect([0, 1, 2].every((n) => g.map.destruction!.objects[`flagjob-east-${n}`].stage === 0)).toBe(true);
  });
  it("is done at once by an engineer's charge, but only the attack's", () => {
    blastRoad(g, block(0), men("blue")[0].id);
    expect(job("I").blocks![0].work).toBe(0);
    blastRoad(g, block(0), men("red")[0].id);
    expect(job("I").blocks![0].work).toBe(flagJobRules.road);
  });
  it("gives way to the ring after three minutes, and what is left is cleared when the flag falls", () => {
    g.tick += flagJobRules.ringAfter;
    work([], 1);
    expect(ringShut(g, flag("I"))).toBe(false);
    Object.assign(g.sectors[flag("I")], { owner: "red", control: -1 });
    work([], 1);
    expect(job("I").done).toBeDefined();
    expect(g.map.destruction!.objects["flagjob-west-1"].stage).toBe(2);
  });
});

describe("bringing up the tank", () => {
  beforeEach(() => advanceTanks(g));
  const tank = () => g.tanks.list.find((t) => t.team === "red")!;
  it("waits behind the barricades, then for men on foot, and takes the flag when it is there with one", () => {
    expect(tankJobGoal(g, "blue")).toBeUndefined();
    expect(tankJobGoal(g, "red")!.x + tankRules.standoff).toBeGreaterThan(block(0).x);
    openAt("F");
    const goal = tankJobGoal(g, "red")!;
    // On the road past the windmill, which stands some 20 m off it.
    expect(dist(goal, g.sectors[flag("F")])).toBeLessThan(22);
    expect(tankWantsEscort(g, tank())).toBe(true);
    const [p] = men("red");
    put(p, { x: tank().x + 5, z: tank().z });
    expect(tankWantsEscort(g, tank())).toBe(false);
    Object.assign(tank(), { x: goal.x + 10, z: goal.z });
    work([], 1);
    expect(g.sectors[flag("F")].owner).toBe("blue");
    put(p, { x: goal.x + 16, z: goal.z });
    work([], 1);
    expect(g.sectors[flag("F")].owner).toBe("red");
    expect(tankJobGoal(g, "red")).toBeUndefined();
  });
  it("is mended by the men beside it, under fire too, and rolls again", () => {
    openAt("F");
    const t = tank(),
      [p, q] = men("red");
    damageTank(g, t, 420, -1, "blue");
    expect(t.state).toBe("immobilized");
    expect(ringShut(g, flag("F"))).toBe(true);
    work([], 30);
    expect(t.hp).toBe(180);
    put(p, { x: t.x + 5, z: t.z });
    work([], 100);
    const alone = t.hp - 180;
    expect(alone).toBeCloseTo(100 * flagJobRules.mend);
    put(q, { x: t.x - 5, z: t.z });
    work([], 100);
    expect(t.hp - 180 - alone).toBeCloseTo(2 * alone);
    t.hp = 299.9;
    work([], 1);
    expect(t.state).toBe("mobile");
  });
  it("waits where no British field gun can see it", () => {
    const { x, z } = jobPlan(g, job("F") as FlagJob & { kind: "tank" }).waits,
      // A crew stops short of where it is sent.
      at = { x: x + tankRules.standoff + 1, z },
      guns = fieldGunSites(trial, (a, b) => g.collision.ray(a, b)).filter((s) => s.team === "blue");
    expect(guns.length).toBeGreaterThan(0);
    for (const gun of guns)
      expect(
        g.collision.ray({ ...gun, y: gun.y + 1.4 }, { ...at, y: groundHeight(at.x, at.z, trial) + tankRules.height / 2 }),
      ).toBeLessThan(0.995);
  });
  it("is a flag like any other once the tank is lost", () => {
    openAt("F");
    expect(ringShut(g, flag("F"))).toBe(true);
    tank().state = "wreck";
    work([], 1);
    expect(ringShut(g, flag("F"))).toBe(false);
  });
});

describe("blowing up the railway gun", () => {
  it("is stopped by the defence, or takes the last flag of the lane", () => {
    openAt("C");
    const [p] = men("red"),
      [q] = men("blue"),
      at = g.sectors[flag("C")];
    put(p, at);
    work([p], ordersRules.layTicks);
    expect(job("C").charge).toBeDefined();
    put(q, at);
    work([q], ordersRules.pullTicks);
    expect(job("C").charge).toBeUndefined();
    expect(at.owner).toBe("blue");
    put(q, { x: -120, z: -60 });
    work([p], ordersRules.layTicks);
    work([], ordersRules.fuseTicks + 1);
    expect(g.flagJobs!.blown).toMatchObject([{ gun: 0 }]);
    expect(at.owner).toBe("red");
  });
  it("has Britain come back clear of the gun", () => {
    openAt("C");
    const lane = g.offensive!.lanes!.find((l) => l.name === "South")!;
    expect(dist(laneSpawn(g, "blue", lane), g.sectors[flag("C")])).toBeGreaterThan(30);
  });
});

describe("bots", () => {
  it("leave it half a minute to a player who is near, then do it", () => {
    const [me, bot] = men("red");
    expect(me.id).toBe(g.localPlayer.id);
    put(me, { x: 70, z: 50 });
    put(bot, beside(0, -1.7));
    expect(flagJobPart(g, bot)).toBeUndefined();
    g.tick += 31 * 30;
    expect(dist(flagJobPart(g, bot)!.goal, block(0))).toBeLessThan(5);
    const c = flagJobBotCommand(g, bot, idle());
    expect(c).toMatchObject({ interact: true, crouch: true });
    expect(bot.mode).toBe("Clearing the road");
  });
  it("guard the bomb once it is set, and come to stop it", () => {
    openAt("C");
    const [, , p] = men("red"),
      at = g.sectors[flag("C")];
    put(p, at);
    g.tick += 31 * 30;
    expect(flagJobBotCommand(g, p, idle()).interact).toBe(true);
    expect(men("blue").some((q) => flagJobPart(g, q))).toBe(false);
    work([p], ordersRules.layTicks);
    g.tick += 15;
    const [q] = men("blue").filter((q) => flagJobPart(g, q));
    expect(dist(flagJobPart(g, q)!.goal, at)).toBeLessThan(4);
    put(q, at);
    expect(flagJobBotCommand(g, q, idle()).interact).toBe(true);
    expect(q.mode).toBe("Pulling the charge");
    // He who set it stays, and lets it burn.
    expect(dist(flagJobPart(g, p)!.goal, at)).toBeLessThan(4);
    expect(flagJobBotCommand(g, p, idle()).interact).toBeFalsy();
  });
  it("show a player what they do, and with which key", () => {
    const [me, bot] = men("red");
    put(me, { x: 105, z: 60 });
    put(bot, beside(0));
    expect(flagJobTask(g, flag("I"))).toBe("CLEAR THE ROAD");
    expect(flagJobMark(g, "E")!.text).toMatch(/^CLEAR THE ROAD · \d+ m$/);
    const from = g.events.length;
    work([bot], 5);
    const begun = g.events.slice(from).find((e) => e.type === "flagJob")!;
    expect(flagJobNews(g, begun)!.text).toMatch(/ IS CLEARING THE ROAD · YOU CAN HELP$/);
    const mark = flagJobMark(g, "E")!;
    expect(mark.text).toMatch(/ IS CLEARING THE ROAD · HOLD E THERE TO HELP$/);
    expect(dist(mark.at, bot)).toBeLessThan(0.1);
    // At the barricade himself he has the prompt in place of the mark.
    put(me, beside(0, 2));
    expect(flagJobMark(g, "E")).toBeUndefined();
    expect(flagJobPrompt(g, me, "E")).toContain("HOLD E · CLEAR THE ROAD");
    expect(flagJobRingNote(g, me, "I")).toBe("TO TAKE FLAG I · CLEAR THE ROAD");
  });
});
