import { test, expect } from "vitest";
import { villageMap, villageOffensiveMap } from "./village-map";
import { mapLooks, sunDirection } from "./map-look";
import { BattlefieldFeedback, bellRules, type SoundCue } from "./battlefield";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { groundHeight } from "./map";

test("Nimy opens on a misty Sunday morning that turns hot", () => {
  const look = mapLooks.village;
  // Morning: a low sun over the German side, east of the canal.
  expect(look.sun.elevation).toBeLessThan(20);
  expect(sunDirection(look)[0]).toBeGreaterThan(0);
  expect(look.fogLift!.start).toBeLessThan(look.fog.start);
  // The heat of the day: the sun climbs, strengthens and hardens the shadows.
  expect(look.sunPath!.elevation).toBeGreaterThan(look.sun.elevation + 20);
  expect(look.sunPath!.intensity).toBeGreaterThan(look.sun.intensity);
  expect(look.sunPath!.shadowStrength).toBeGreaterThan(look.sun.shadowStrength);
});

test("the church bells ring for mass until the first shell, then never again", () => {
  const bells = villageMap.bells!;
  const tower = villageMap.boxes.find((b) => b.id === "village-church-tower")!;
  expect(Math.hypot(bells.x - tower.x, bells.z - tower.z)).toBeLessThan(0.1);
  expect(bells.y).toBeGreaterThan(8);
  // The bombardment holds off for the bells.
  const quiet = villageOffensiveMap.offensive!.zeroHour!.quietSeconds!;
  expect(quiet).toBeGreaterThanOrEqual(5);
  const attack = new Game(new WorldCollision(villageOffensiveMap), true, 5000, 12345, undefined, {
    map: villageOffensiveMap,
    humanPlayerIds: [],
  });
  let first = -1;
  while (first < 0 && attack.tick < 900) {
    attack.step(idle());
    if (attack.events.some((e) => e.type === "artilleryImpact")) first = attack.tick;
  }
  expect(first).toBeGreaterThanOrEqual(quiet * 30);
  const g = new Game(new WorldCollision(villageMap), false, 5000, 12345, undefined, { map: villageMap });
  Object.assign(g.players[0], { x: 20, z: 20, y: groundHeight(20, 20, villageMap), protectedUntil: 0 });
  const cues: SoundCue[] = [],
    f = new BattlefieldFeedback((c) => cues.push(c));
  f.reset(g);
  const rung = () => cues.filter((c) => c.kind === "churchBell");
  for (let i = 0; i < 6 * 30; i++) {
    f.step(g);
    g.tick++;
  }
  // Rounds: every bell of the ring, treble to tenor, from the tower.
  expect(rung().length).toBeGreaterThan(bellRules.bells * 2);
  expect(new Set(rung().map((c) => c.seed)).size).toBe(bellRules.bells);
  expect(rung().every((c) => Math.hypot(c.at.x - bells.x, c.at.z - bells.z) < 0.1)).toBe(true);
  // A shell anywhere silences them for good.
  g.events.push({ type: "artilleryImpact", tick: g.tick, id: 1, at: { x: 120, y: 2, z: -40 }, radius: 6 } as never);
  f.step(g);
  g.events.length = 0;
  const before = rung().length;
  for (let i = 0; i < 60 * 30; i++) {
    f.step(g);
    g.tick++;
  }
  expect(rung().length).toBe(before);
}, 60000);
