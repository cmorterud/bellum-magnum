import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { targetRules } from "./hive-soldier";
import {
  battleAxis, beliefWeight, believedNear, cellAt, control, drawPicture, observePicture, pictureRules, reportHeard, reportSighting,
} from "./hive-picture";
import { Game, TestCollision, botCommand, idle, type Event, type Soldier } from "./simulation";
import { trenchMap } from "./trench-map";
import { verdunMap } from "./verdun-map";

// Maps that start on the new brain, without that choice: these checks set the brain themselves.
const plainVerdun = { ...verdunMap, botBrain: undefined }, plainTrench = { ...trenchMap, botBrain: undefined };
const hive = (map = verdunMap, teamSize = 6) =>
  new Game(new TestCollision(map), true, 9000, 7, { brain: "hive" }, { map, teamSize, humanPlayerIds: [], ambientArtillery: false });
const sides = (g: Game) => ({ blue: g.players.filter((p) => p.team === "blue"), red: g.players.filter((p) => p.team === "red") });
const put = (p: Soldier, x: number, z: number) => { p.x = x; p.z = z; };

test("the picture exists only for the hive brain", () => {
  const legacy = new Game(new TestCollision(plainVerdun), true, 900, 7, undefined, { map: plainVerdun, teamSize: 4, humanPlayerIds: [] });
  expect(legacy.botSettings.brain).toBe("legacy");
  expect(legacy.picture).toBeUndefined();
  const g = hive();
  expect(g.picture).toBeDefined();
  expect(g.picture!.cols * pictureRules.cell).toBeGreaterThanOrEqual(verdunMap.playArea?.width ?? verdunMap.width);
});

test("the battle's axis runs from blue's spawn to red's", () => {
  expect(battleAxis({ spawn: { blue: { x: -50, z: 0 }, red: { x: 50, z: 0 } } })).toEqual({ x: 1, z: 0 });
  const a = battleAxis({ spawn: { blue: { x: 0, z: 40 }, red: { x: 0, z: -40 } } });
  expect(a.x).toBeCloseTo(0);
  expect(a.z).toBeCloseTo(-1);
  expect(battleAxis({ spawn: { blue: { x: 3, z: 3 }, red: { x: 3, z: 3 } } })).toEqual({ x: 1, z: 0 });
});

test("a side believes what its soldiers see, hear and are shot from, and nothing else", () => {
  const g = hive();
  const { blue, red } = sides(g);
  const beliefs = g.picture!.sides.blue!.beliefs;
  expect(beliefs.size).toBe(0);
  put(red[0], 30, 4);
  reportSighting(g, blue[1], red[0]);
  expect(beliefs.get(red[0].id)).toMatchObject({ x: 30, z: 4, kind: "seen", by: blue[1].id, tick: g.tick });
  // A sound does not overwrite a fresh sighting; once the sighting is stale it does.
  put(red[0], 34, 8);
  reportHeard(g, blue[2], red[0]);
  expect(beliefs.get(red[0].id)).toMatchObject({ x: 30, kind: "seen" });
  g.tick += pictureRules.freshTicks;
  reportHeard(g, blue[2], red[0]);
  expect(beliefs.get(red[0].id)).toMatchObject({ x: 34, z: 8, kind: "heard" });
  // A wound tells the victim's side where the shot came from.
  const wound: Event = { id: 1, tick: g.tick, type: "damage", actor: blue[0].id, source: red[1].id, from: { x: 44, y: 1, z: -6 } };
  observePicture(g, [wound]);
  expect(beliefs.get(red[1].id)).toMatchObject({ x: 44, z: -6, kind: "shot", by: blue[0].id });
  // Its own soldiers are never beliefs, and red's picture heard none of this.
  reportSighting(g, blue[1], blue[2]);
  expect(beliefs.has(blue[2].id)).toBe(false);
  expect(g.picture!.sides.red!.beliefs.size).toBe(0);
  // The unseen enemies are unknown, wherever they truly stand.
  expect(beliefs.size).toBe(2);
  // A death the side can see ends the belief.
  observePicture(g, [{ id: 2, tick: g.tick, type: "death", actor: red[1].id } as Event]);
  expect(beliefs.has(red[1].id)).toBe(false);
});

test("a belief counts in full while fresh, fades, and is forgotten", () => {
  const b = { enemy: 9, x: 0, z: 0, tick: 100, kind: "seen" as const, by: 1 };
  expect(beliefWeight(b, 100 + pictureRules.freshTicks)).toBe(1);
  const mid = beliefWeight(b, 100 + (pictureRules.freshTicks + pictureRules.forgetTicks) / 2);
  expect(mid).toBeCloseTo(0.5);
  expect(beliefWeight(b, 100 + pictureRules.forgetTicks)).toBe(0);
  expect(beliefWeight({ ...b, kind: "heard" }, 100)).toBe(pictureRules.heardWeight);
  expect(beliefWeight({ ...b, kind: "shot" }, 100)).toBe(pictureRules.shotWeight);
});

test("the map shows each side's ground, and the front lies where its own strength ends", () => {
  const g = hive(verdunMap, 6);
  const { blue, red } = sides(g);
  // Blue in a line at x = -20, red at x = +24, spread over z.
  blue.forEach((p, i) => put(p, -20, -25 + i * 10));
  red.forEach((p, i) => put(p, 24, -25 + i * 10));
  // Blue has seen the three red soldiers nearest the middle.
  for (const q of red.slice(1, 4)) reportSighting(g, blue[0], q);
  g.tick = pictureRules.refreshTicks - 1;
  g.step(idle());
  const side = g.picture!.sides.blue!;
  expect(side.drawnAt).toBe(g.tick);
  // Strong where it stands, the enemy's where it believes them, nothing far off.
  expect(control(g, "blue", blue[2].x, blue[2].z)).toBeGreaterThan(1);
  expect(control(g, "blue", red[2].x, red[2].z)).toBeLessThan(-1);
  expect(control(g, "blue", -70, 60)).toBe(0);
  // The unseen red soldiers on the wings leave no mark on blue's map.
  const wing = cellAt(g.picture!, red[5].x, red[5].z)!;
  const seen = cellAt(g.picture!, red[2].x, red[2].z)!;
  expect(side.foe[wing]).toBeLessThan(side.foe[seen] / 2);
  // In the lanes it stands in, blue's front is ahead of its line by no more
  // than its reach, and short of the red line.
  const held = side.lanes.filter((l) => l.front !== null);
  expect(held.length).toBeGreaterThanOrEqual(3);
  for (const l of held) {
    expect(l.front!).toBeGreaterThanOrEqual(-20 - pictureRules.cell);
    expect(l.front!).toBeLessThan(24);
  }
  // Red's front, measured its own way forward, mirrors it.
  g.tick = pictureRules.refreshTicks + pictureRules.refreshTicks / 2 - 1;
  g.step(idle());
  for (const l of g.picture!.sides.red!.lanes.filter((l) => l.front !== null)) expect(l.front!).toBeLessThan(20 + pictureRules.cell);
  expect(believedNear(g, "blue", red[2], 6).map((b) => b.enemy)).toContain(red[2].id);
  expect(drawPicture(g, "blue").split("\n")).toHaveLength(g.picture!.rows);
});

test("a seeded battle is the same with the picture on, and the picture is close to the truth", () => {
  const play = (brain: "legacy" | "hive") => {
    const g = new Game(new TestCollision(plainTrench), true, 9000, 12345, { brain }, { map: plainTrench, teamSize: 16, humanPlayerIds: [] });
    const hash = createHash("sha256");
    const until = (g.offensive?.zeroHour?.at ?? 0) + 60 * 30;
    while (g.tick < until) { g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle()); hash.update(JSON.stringify(g.events)); }
    hash.update(JSON.stringify(g.snapshot()));
    return { g, hash: hash.digest("hex") };
  };
  // Soldier scoring (src/hive-soldier.ts) is a hive layer of its own that
  // changes play by design: off here, so only the picture is compared.
  targetRules.scoring = false;
  let legacy, withPicture;
  try { legacy = play("legacy"); withPicture = play("hive"); } finally { targetRules.scoring = true; }
  expect(withPicture.hash).toBe(legacy.hash);
  const g = withPicture.g;
  for (const team of ["blue", "red"] as const) {
    const side = g.picture!.sides[team]!;
    expect(side.drawnAt).toBeGreaterThan(g.tick - pictureRules.refreshTicks - 1);
    const errors: number[] = [];
    for (const b of side.beliefs.values()) {
      const q = g.players.find((p) => p.id === b.enemy)!;
      expect(q.team).not.toBe(team);
      if (q.hp > 0 && g.tick - b.tick < pictureRules.freshTicks) errors.push(Math.hypot(b.x - q.x, b.z - q.z));
    }
    // A fresh belief is where the enemy was a moment ago: within a few seconds' walk.
    for (const e of errors) expect(e).toBeLessThan(25);
  }
  // Redrawing the pictures is counted with the bots' work, and is a small
  // part of it: the legacy round did the same thinking without them.
  const extra = g.scheduler.summary().total - legacy.g.scheduler.summary().total;
  expect(extra).toBeGreaterThan(0);
  expect(extra).toBeLessThan(legacy.g.scheduler.summary().total * 0.05);
}, 120_000);

test("one side can run the hive brain against the other's legacy brain", () => {
  const g = new Game(new TestCollision(plainVerdun), true, 900, 7, undefined,
    { map: plainVerdun, teamSize: 4, humanPlayerIds: [], sideBrain: { red: "hive" } });
  expect(g.settingsOf("red").brain).toBe("hive");
  expect(g.settingsOf("blue").brain).toBe("legacy");
  expect(g.settingsOf("red").difficulty).toBe(g.botSettings.difficulty);
  expect(g.picture!.sides.red).toBeDefined();
  expect(g.picture!.sides.blue).toBeUndefined();
  for (let i = 0; i < 60; i++) g.step(idle());
  expect(g.picture!.sides.red!.drawnAt).toBeGreaterThan(0);
});

test("a level sets how fast a report reaches the side and how long it is kept", () => {
  const at = (difficulty: "recruit" | "regular" | "veteran") => {
    const g = new Game(new TestCollision(verdunMap), true, 9000, 7, { brain: "hive", difficulty }, { map: verdunMap, teamSize: 6, humanPlayerIds: [], ambientArtillery: false });
    const { blue, red } = sides(g);
    put(red[0], 30, 4);
    reportSighting(g, blue[1], red[0]);
    const known = () => believedNear(g, "blue", { x: 30, z: 4 }, 10).length;
    const settings = g.settingsOf("blue");
    let delay = 0;
    while (!known() && delay < 600) { g.tick++; delay++; }
    expect(delay).toBe(settings.linkDelayTicks);
    // In contact, a fresh sighting moves him at once: no second wait.
    put(red[0], 33, 4);
    reportSighting(g, blue[1], red[0]);
    expect(believedNear(g, "blue", { x: 33, z: 4 }, 2).length).toBe(1);
    const seen = g.tick;
    g.tick = seen + settings.pictureMemoryTicks - 1;
    expect(known()).toBe(1);
    g.tick++;
    expect(known()).toBe(0);
    return settings;
  };
  const recruit = at("recruit"), regular = at("regular"), veteran = at("veteran");
  expect(recruit.linkDelayTicks).toBeGreaterThan(regular.linkDelayTicks);
  expect(regular.linkDelayTicks).toBeGreaterThan(veteran.linkDelayTicks);
  expect(veteran.pictureMemoryTicks).toBeGreaterThan(regular.pictureMemoryTicks);
  expect(regular.pictureMemoryTicks).toBeGreaterThan(recruit.pictureMemoryTicks);
});
