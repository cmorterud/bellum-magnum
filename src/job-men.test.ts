import { beforeEach, describe, expect, it } from "vitest";
import { allyMarks } from "./ally-marks";
import { closeGesture } from "./battle-close";
import { WorldCollision } from "./collision-world";
import { type Command, idle } from "./command";
import type { Vec } from "./engine/vec";
import { menPlaces } from "./job-men";
import { jobHomes, jobMan, jobWork, menRules } from "./job-state";
import { jobMark, JobNotices, prizeNote } from "./job-view";
import { dist, groundHeight } from "./map";
import type { Event } from "./sim-types";
import { Game } from "./simulation";
import { springOffensiveMap } from "./spring-offensive-map";
import { askJob, createJob } from "./squad-job";

const field = springOffensiveMap;
// Behind the British line once the first German flag has fallen in the north.
const place = field.offensive!.jobPlaces!.find((at) => at.x === -6 && at.z === -26)!;

/** A German squad of two has said yes to a job about men, and nobody else is about. */
function sent(kind: "officer" | "patrol") {
  const g = new Game(new WorldCollision(field), true, 90000, 5, undefined, {
    map: field,
    humanPlayerIds: [0, 2],
    humanTeam: "red",
    ambientArtillery: false,
  });
  g.tick = g.offensive!.zeroHour!.at + 300;
  g.offensive!.zeroHour!.whistled = true;
  g.offensive!.zeroHour!.barrages = [];
  const job = (g.job = createJob(g, "red")!),
    seen: Event[] = [];
  const step = (ticks: number, orders: Record<number, Partial<Command>> = {}) => {
    for (let i = 0; i < ticks; i++) {
      g.stepPlayers(new Map(g.humanPlayerIds.map((id) => [id, { ...idle(), ...orders[id] }])));
      seen.push(...g.events);
    }
  };
  const put = (id: number, at: Vec) => Object.assign(g.players[id], { x: at.x, z: at.z, y: groundHeight(at.x, at.z, g.map) });
  const kill = (id: number) => Object.assign(g.players[id], { hp: 0, respawnAt: g.tick + 1e6 });
  const l = g.offensive!.lanes![0];
  Object.assign(g.sectors[l.flags[l.at]], { owner: "red", control: -1 });
  step(2);
  Object.assign(job, { kind, at: place });
  for (const p of g.players) if (!g.humanPlayerIds.includes(p.id)) kill(p.id);
  askJob(g, g.players[0]);
  step(1);
  const phases = () => seen.flatMap((e) => (e.type === "job" ? [e.phase] : []));
  return { g, job, seen, step, put, kill, phases, men: () => job.men.map((m) => g.players[m.id]) };
}

describe("the enemy's officer", () => {
  let b: ReturnType<typeof sent>;
  beforeEach(() => {
    b = sent("officer");
  });
  const take = () => {
    b.put(0, { x: place.x + 1.5, z: place.z });
    b.step(menRules.takeTicks + 1, { 0: { interact: true } });
  };
  it("waits at his post, is taken by hand and walked home, and his side fights worse without him", () => {
    const { g, job, step, put, phases, men } = b,
      [man] = men();
    expect(man.team).toBe("blue");
    expect(dist(man, place)).toBeLessThan(0.5);
    // Nobody can shoot him.
    expect(man.protectedUntil).toBeGreaterThan(g.tick);
    expect(jobMark(g)).toMatchObject({ home: false });
    put(0, { x: place.x + 1.5, z: place.z });
    expect(jobWork(g, g.players[0])).toBe("take");
    take();
    expect(phases()).toEqual(["offered", "taken", "found"]);
    expect(closeGesture(g, man, g.tick)).toMatchObject({ kind: "surrender" });
    expect(jobMark(g)).toMatchObject({ home: true });
    // He follows whoever took him.
    put(0, { x: place.x + 9, z: place.z });
    const from = dist(man, g.players[0]);
    step(60);
    expect(dist(man, g.players[0])).toBeLessThan(from - 3);
    const usual = g.settingsOf("blue").aimError,
      home = jobHomes(g)[0];
    put(0, home);
    put(man.id, { x: home.x + 2, z: home.z });
    step(1);
    expect(phases().slice(-1)).toEqual(["won"]);
    expect(job).toMatchObject({ stage: "none", prize: { kind: "officer" } });
    expect(g.settingsOf("blue").aimError).toBeCloseTo(usual * menRules.leaderless.aim);
    expect(g.settingsOf("red").aimError).toBeCloseTo(usual);
    step(1);
    expect(g.charges.readyAt.blue).toBeGreaterThan(g.tick);
    expect(prizeNote(g)).toBe("ENEMY HAS NO OFFICER");
    // He sits there with his hands up while they are about, and is gone once they are not.
    expect(closeGesture(g, man, g.tick)).toBeDefined();
    put(0, { x: -60, z: 60 });
    put(2, { x: -60, z: 64 });
    step(1);
    expect(job.men).toEqual([]);
    expect(closeGesture(g, man, g.tick)).toBeUndefined();
  });

  it("is freed by his own men when he is left alone, and they charge", () => {
    take();
    const { g, job, step, put, seen, men } = b,
      [man] = men(),
      foe = g.players.find((p) => p.team === "blue" && p !== man)!;
    foe.hp = 100;
    put(foe.id, { x: man.x + 1, z: man.z });
    expect(jobWork(g, foe)).toBeUndefined();
    put(0, { x: place.x + 60, z: place.z });
    expect(jobWork(g, foe)).toBe("free");
    for (let i = 0; i < 300 && job.stage === "home"; i++) step(1);
    expect(seen.filter((e) => e.type === "job").at(-1)).toMatchObject({ phase: "failed", why: "freed" });
    step(1);
    expect(job.men).toEqual([]);
    expect(man.protectedUntil).toBeLessThanOrEqual(g.tick);
  });

  it("goes along with another of the squad when his captor falls", () => {
    take();
    const { g, job, step, put, kill, men } = b,
      [man] = men();
    kill(0);
    step(1);
    expect(job.men[0].by).toBe(-1);
    put(2, { x: man.x + 2, z: man.z });
    step(1);
    expect(job.men[0].by).toBe(2);
  });
});

describe("a patrol that is cut off", () => {
  it("lies low until the squad finds it, follows home, and shows the enemy on the map", () => {
    const { g, job, step, put, phases, men, kill } = sent("patrol"),
      lads = men();
    expect(lads).toHaveLength(menRules.patrol);
    for (const p of lads) {
      expect(p.team).toBe("red");
      expect(dist(p, place)).toBeLessThan(3);
      expect(jobMan(g, p.id)).toBeDefined();
    }
    step(45);
    expect(lads.every((p) => p.prone)).toBe(true);
    put(0, { x: place.x + 3, z: place.z });
    step(1);
    expect(job).toMatchObject({ stage: "home", sent: 3 });
    put(0, { x: place.x + 14, z: place.z });
    const from = dist(lads[0], g.players[0]);
    step(120);
    expect(dist(lads[0], g.players[0])).toBeLessThan(from - 3);
    // They are soldiers again: one of them falls.
    kill(lads[2].id);
    const home = jobHomes(g)[0];
    put(lads[0].id, home);
    step(1);
    expect(phases().at(-1)).toBe("won");
    expect(job.stage).toBe("home");
    put(lads[1].id, { x: home.x + 1, z: home.z });
    step(2);
    expect(phases().at(-1)).toBe("done");
    expect(job).toMatchObject({ stage: "none", home: [lads[0].id, lads[1].id], prize: { kind: "patrol" } });
    const foe = g.players.find((p) => p.team === "blue")!;
    foe.hp = 100;
    expect(allyMarks(g).some((m) => m.hostile && m.id === foe.id)).toBe(true);
    step(1);
    expect(job.men).toEqual([]);
  });

  it("is lost when none of them is left", () => {
    const { g, step, put, seen, men, kill } = sent("patrol");
    put(0, { x: place.x + 3, z: place.z });
    step(1);
    for (const p of men()) kill(p.id);
    step(1);
    const failed = seen.filter((e) => e.type === "job").at(-1)!;
    expect(failed).toMatchObject({ phase: "failed", why: "lost" });
    const notices = new JobNotices();
    notices.event(g, failed, 0);
    expect(notices.show(g, "J", 1)?.html).toContain("THE PATROL IS LOST");
  });
});

it("sends nobody to a place his own side holds, or into the enemy's return point", () => {
  const { g, job } = sent("officer");
  job.stage = "none";
  const places = menPlaces(g, { team: "red" }, []);
  expect(places.length).toBeGreaterThan(3);
  // All of them lie behind a flag the British hold.
  for (const at of places) expect([...g.sectors].sort((a, c) => dist(a, at) - dist(c, at))[0].owner).toBe("blue");
  expect(menPlaces(g, { team: "red" }, places)).toEqual([]);
});
