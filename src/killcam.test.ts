import { expect, it } from "vitest";
import { WorldCollision } from "./collision-world";
import { Killcam, killcamClock, killcamLength, killcamRules, Reel, showsKiller, type KillcamShow } from "./killcam";
import { testYard } from "./map";
import { redeployTicks } from "./offensive";
import type { Event } from "./sim-types";
import { Game } from "./simulation";

const scene = () =>
  new Game(new WorldCollision(testYard), true, 60000, 1, undefined, {
    wounds: false,
    map: testYard,
    teamSize: 6,
    humanPlayerIds: [0],
    ambientArtillery: false,
  });
type Hurt = { damage: (...a: unknown[]) => void };
/** The player stands still while enemy 6 walks along x, a tenth of a metre a tick; he falls at tick 1100. */
function battle(kind = "bullet", source = 6, before?: (g: Game) => void) {
  const g = scene(),
    cam = new Killcam();
  for (const q of g.players) Object.assign(q, { x: q.id * 10, z: 0, hp: 100, protectedUntil: 0 });
  const walk = (until: number) => {
    for (; g.tick <= until; g.tick++) {
      g.players[6].x = 60 + (g.tick - 1000) * 0.1;
      g.players[6].command.fire = g.tick === 1099;
      cam.record(g);
    }
    g.tick--;
  };
  g.tick = 1000;
  walk(1099);
  const shot = { type: "fire", id: 1, tick: 1099, actor: 6, from: { x: 69, y: 1.5, z: 0 }, to: { x: 0, y: 1, z: 0 }, projectile: 5 };
  cam.event(g, { ...shot, id: 0, tick: 1030 } as unknown as Event);
  cam.event(g, shot as unknown as Event);
  before?.(g);
  g.tick = 1100;
  (g as unknown as Hurt).damage(g.players[0], 200, source, source < 6 ? "blue" : "red", { kind, weapon: "x", from: shot.from });
  cam.record(g);
  g.tick++;
  return { g, cam, walk };
}
const play = (g: Game, cam: Killcam, until: number, step = 1) => {
  const seen: { tick: number; show: KillcamShow; x: number; hp: number }[] = [];
  for (; g.tick <= until; g.tick += step) {
    cam.record(g);
    const show = cam.update(g, g.tick);
    if (show) seen.push({ tick: g.tick, show: { ...show }, x: show.men.get(6)!.x, hp: show.men.get(0)!.hp });
  }
  return seen;
};

it("plays the killer's side of it again once the fall is over, and is done before he comes back", () => {
  const { g, cam } = battle(),
    p = g.players[0];
  expect(p.respawnAt).toBe(1100 + redeployTicks);
  const seen = play(g, cam, 1100 + redeployTicks);
  expect(seen[0].tick).toBe(1100 + killcamRules.after);
  expect(seen.at(-1)!.tick).toBeLessThan(p.respawnAt);
  expect(seen[0].show).toMatchObject({ killer: 6, victim: 0, blow: 1100 });
  // Two seconds and more of him coming, where he was then.
  expect(seen[0].show.tick).toBeLessThan(1100 - 50);
  for (const { show, x } of seen.filter((s) => s.show.tick < 1099)) expect(x).toBeCloseTo(60 + (show.tick - 1000) * 0.1, 3);
  // Alive until the blow lands, and fallen after.
  for (const { show, hp } of seen) expect(hp > 0).toBe(show.tick <= 1099);
  expect(seen.at(-1)!.hp).toBe(0);
  // Time only goes forward, and slows at the shot.
  for (let i = 1; i < seen.length; i++) expect(seen[i].show.tick).toBeGreaterThan(seen[i - 1].show.tick);
  expect(seen.filter((s) => s.show.rate < 1).length).toBeGreaterThan(15);
  // The shot is heard and seen once, and those from before it began not at all.
  expect(seen.flatMap((s) => s.show.told)).toHaveLength(1);
});

it("leaves the battle's own soldiers alone", () => {
  const { g, cam } = battle(),
    before = structuredClone(g.players[6]);
  play(g, cam, 1220, 0.5);
  expect(g.players[6]).toEqual(before);
});

it("comes in from the dark and goes back to it", () => {
  const { g, cam } = battle(),
    seen = play(g, cam, 1260, 0.5);
  expect(seen[0].show.veil).toBeGreaterThan(0.9);
  expect(seen[40].show.veil).toBe(0);
  expect(seen.at(-1)!.show.veil).toBeGreaterThan(0.7);
});

it("ends at a click and doesn't come back for that death", () => {
  const { g, cam } = battle();
  expect(play(g, cam, 1170).length).toBeGreaterThan(0);
  cam.skip();
  expect(play(g, cam, 1240)).toEqual([]);
});

it("ends when he is back, when the battle is decided, and when it is not wanted", () => {
  for (const stop of [(g: Game) => (g.players[0].hp = 100), (g: Game) => (g.phase = "ending"), undefined]) {
    const { g, cam } = battle();
    play(g, cam, 1170);
    expect(cam.show).toBeDefined();
    stop?.(g);
    expect(cam.update(g, g.tick, !!stop)).toBeUndefined();
  }
});

it("leaves the screen to a scene as a line falls, and comes after one it had not begun before", () => {
  const scene = (g: Game, at: number) => {
    g.offensive = { scene: { at, until: at + 120 } } as unknown as Game["offensive"];
    g.players[0].respawnAt += 120;
  };
  // One on the screen is over.
  const a = battle(),
    cut = 1100 + killcamRules.after + 20;
  play(a.g, a.cam, cut - 1);
  expect(a.cam.show).toBeDefined();
  scene(a.g, cut);
  expect(play(a.g, a.cam, 1100 + redeployTicks + 120)).toHaveLength(0);
  // One that was still to come waits.
  const b = battle();
  scene(b.g, 1120);
  const seen = play(b.g, b.cam, 1100 + redeployTicks + 120);
  expect(seen[0].tick).toBe(1240);
  expect(seen.at(-1)!.tick).toBeLessThan(b.g.players[0].respawnAt);
});

it("shows nobody for a shell, gas, a fall or his own side's doing", () => {
  for (const [kind, source] of [
    ["artillery", 6],
    ["gas", 6],
    ["fall", 0],
    ["redeploy", 0],
    ["bullet", 1],
  ] as const) {
    const { g, cam } = battle(kind, source);
    expect(play(g, cam, 1260), kind).toEqual([]);
  }
});

it("shows who threw a grenade only from near by", () => {
  const g = scene(),
    [victim] = g.players,
    killer = g.players[6],
    report = { kind: "grenade", source: 6 } as Parameters<typeof showsKiller>[0];
  Object.assign(victim, { x: 0, z: 0 });
  Object.assign(killer, { x: 30, z: 0 });
  expect(showsKiller(report, victim, killer)).toBe(true);
  killer.x = 90;
  expect(showsKiller(report, victim, killer)).toBe(false);
});

it("leaves out a killer in a tank, and one it has too little of", () => {
  const tank = battle("bullet", 6, (g) => (g.players[6].tank = 0));
  for (let t = 1000; t < 1099; t++) tank.g.players[6].tank = 0;
  expect(play(tank.g, tank.cam, 1260)).toEqual([]);
  // The battle began, or he came back, just before.
  expect(killcamLength(1095, 1100, 100)).toBeLessThan(killcamRules.least);
  expect(killcamLength(1000, 1100, 100)).toBe(killcamRules.length);
});

it("shows the moment he was put down when he bleeds to death later", () => {
  const g = scene(),
    cam = new Killcam(),
    p = g.players[0];
  for (const q of g.players) Object.assign(q, { x: q.id * 10, z: 0, hp: 100, protectedUntil: 0 });
  for (g.tick = 1000; g.tick < 1100; g.tick++) cam.record(g);
  p.downed = { since: 1100, wound: { source: 6 } } as unknown as typeof p.downed;
  for (; g.tick < 1400; g.tick++) {
    // Long after, he who did it is somewhere else.
    if (g.tick > 1200) g.players[6].x = 500;
    cam.record(g);
  }
  p.downed = undefined;
  (g as unknown as Hurt).damage(p, 200, 6, "red", { kind: "bullet", weapon: "x", from: { x: 60, y: 1, z: 0 } });
  cam.event(g, { type: "death", id: 2, tick: 1400, actor: 0, fate: "bled" } as unknown as Event);
  const seen = play(g, cam, 1560);
  expect(seen[0].show.blow).toBe(1100);
  for (const { x } of seen) expect(x).toBe(60);
});

it("slows only round the blow, without a jump", () => {
  const { length } = killcamRules;
  let last = killcamClock(0, length, 1000);
  expect(last.tick).toBeCloseTo(1000 - killcamLengthOfLead());
  for (let age = 0.25; age <= length; age += 0.25) {
    const now = killcamClock(age, length, 1000);
    expect(now.tick - last.tick).toBeGreaterThan(0);
    expect(now.tick - last.tick).toBeLessThanOrEqual(0.2501);
    last = now;
  }
});
const killcamLengthOfLead = () => {
  const { length, tail, slow } = killcamRules;
  return length - tail - slow.before / slow.rate + slow.before;
};

it("keeps a steady soldier's record once, however long it runs", () => {
  const g = scene(),
    reel = new Reel();
  for (g.tick = 0; g.tick < 300; g.tick++) {
    // The worker and the room send new objects with the same in them.
    for (const q of g.players) q.barrel = { ...q.barrel };
    reel.record(g);
  }
  expect(reel.first).toBe(300 - killcamRules.kept);
  expect(reel.steadyAt(3, reel.place(210))).toBe(reel.steadyAt(3, reel.place(299)));
  // Seen within two ticks, and his own at once.
  g.players[0].crouched = g.players[3].crouched = true;
  reel.record(g);
  g.tick++;
  reel.record(g);
  expect(reel.steadyAt(3, reel.place(299))!.crouched).toBe(false);
  expect(reel.steadyAt(3, reel.place(301))!.crouched).toBe(true);
  expect(reel.steadyAt(0, reel.place(300))!.crouched).toBe(true);
});
