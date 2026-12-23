import { describe, expect, it } from "vitest";
import { fogRules, fogSight } from "./morning-fog";
import { sightLimit } from "./night";
import { mapScenes } from "./maps/scenes";
import { traitsById } from "./maps/traits";
import { springOffensiveMap as map } from "./spring-offensive-map";
import { verdunMap } from "./verdun-map";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { spotFrom } from "./spotting";

describe("morning fog", () => {
  it("hides men just as far as the page draws it", () => {
    let fields = 0;
    for (const [id, traits] of Object.entries(traitsById as Record<string, { fog?: { from: object; to: object; seconds: number } }>)) {
      if (!traits.fog) continue;
      const { fog, fogLift } = mapScenes[id as keyof typeof mapScenes].look;
      expect(traits.fog, id).toEqual({ from: { start: fogLift!.start, end: fogLift!.end }, to: fog, seconds: fogLift!.seconds });
      fields++;
    }
    expect(fields).toBeGreaterThan(0);
  });

  it("lets nobody be seen past 45 m at the whistle, a little farther by his flash, and lifts in three minutes", () => {
    expect(fogSight(map, 0)).toBeCloseTo(44.8);
    expect(fogSight(map, 100, 90)).toBeCloseTo(fogSight(map, 100) * fogRules.flash);
    expect(fogSight(map, 100, 20)).toBe(fogSight(map, 100));
    expect(fogSight(map, 90 * 30)).toBeGreaterThan(100);
    expect(fogSight(map, 180 * 30)).toBe(Infinity);
    expect(sightLimit({ map, tick: 0 }, { x: 0, z: 0 })).toBe(fogSight(map, 0));
    // A field without the rule is unchanged.
    expect(sightLimit({ map: verdunMap, tick: 0 }, { x: 0, z: 0 })).toBe(Infinity);
  });

  it("keeps a player from spotting a man the fog hides", () => {
    const g = new Game(new WorldCollision(map), true, 9000, 7, undefined, {
      map,
      teamSize: 2,
      humanPlayerIds: [],
      ambientArtillery: false,
    });
    g.artillery.enabled = false;
    const [p, , q] = g.players;
    for (const o of g.players) Object.assign(o, { protectedUntil: 0, nextThink: Infinity });
    // Seventy metres apart over open ground, facing each other.
    const open = (d: number) => {
      Object.assign(p, { x: 58, z: -30, y: 2.4, yaw: Math.PI / 2 });
      Object.assign(q, { x: 58 + d, z: -30, y: 2.4, yaw: -Math.PI / 2 });
    };
    const clear = { ray: () => 1 };
    open(30);
    expect(spotFrom({ ...g, players: g.players, map, tick: 0, collision: clear }, p, Math.PI / 2, 0)?.enemy).toBe(q.id);
    open(70);
    expect(spotFrom({ ...g, players: g.players, map, tick: 0, collision: clear }, p, Math.PI / 2, 0)?.enemy).toBeUndefined();
    expect(spotFrom({ ...g, players: g.players, map, tick: 200 * 30, collision: clear }, p, Math.PI / 2, 0)?.enemy).toBe(q.id);
  });
});
