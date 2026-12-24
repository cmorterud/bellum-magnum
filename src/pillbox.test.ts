import { describe, expect, it, vi } from "vitest";
import { garrisonNest } from "./bot-garrison";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { blocked, groundHeight, walkSegment } from "./map";
import { nestOwner } from "./map-armoury";
import { pathfind, prepareNavigation } from "./navigation";
import { pillboxRules, pillboxWays } from "./pillbox";
import { Game } from "./simulation";
import { ypresMap } from "./trench-map";

vi.setConfig({ testTimeout: 60000 });

const boxes = ypresMap.pillboxes!;

describe("Ypres' closed pillboxes", () => {
  it("gives every objective of the attack at least one, and Frezenberg two", () => {
    expect(boxes.map((b) => b.flag).sort()).toEqual(["C", "D", "E", "F", "F", "G", "G"]);
  });

  it("can be walked into by the door and nowhere else", () => {
    for (const b of boxes) {
      const ways = pillboxWays(b, b.facing);
      for (let i = 2; i < ways.length; i++) expect(walkSegment(ways[i - 1], ways[i], ypresMap), `${b.id} way ${i}`).toBe(true);
      const inside = { x: b.x, z: b.z };
      expect(blocked(inside.x, inside.z, 0.35, ypresMap), b.id).toBe(false);
      for (const [x, z] of [
        [b.x + b.facing * 6, b.z],
        [b.x, b.z - 5],
        [b.x, b.z + 5],
      ])
        expect(walkSegment({ x, z }, inside, ypresMap), `${b.id} from ${x},${z}`).toBe(false);
    }
  });

  it("stops a bullet on its walls and lets one through the embrasure", () => {
    const c = new WorldCollision(ypresMap),
      R = pillboxRules;
    for (const b of boxes) {
      const floor = groundHeight(b.x, b.z, ypresMap),
        shot = (z: number, y: number) =>
          c.ray({ x: b.x + b.facing * 5, y: floor + y, z: b.z + z }, { x: b.x + b.facing * 0.5, y: floor + y, z: b.z + z });
      expect(shot(0, (R.gun.from + R.gun.to) / 2), `${b.id} embrasure`).toBe(1);
      expect(shot(R.d / 2 - 0.3, 1.2), `${b.id} cheek`).toBeLessThan(1);
      expect(shot(0, 0.4), `${b.id} sill`).toBeLessThan(1);
    }
  });

  it("is on a route from the German rear", () => {
    prepareNavigation(ypresMap);
    // One a budgeted search: Potsdam's, the hardest, up its ramp from the support trench.
    const door = pillboxWays(boxes[0], boxes[0].facing)[2];
    expect(pathfind({ x: 114, z: -1 }, door, ypresMap, true).at(-1)).toMatchObject(door);
  });

  it("calls a rifleman to each gun while its flag is German, and lets him go when it falls", () => {
    const g = new Game(new WorldCollision(ypresMap), true, 3600, 7, undefined, {
      map: ypresMap,
      humanPlayerIds: [],
      ambientArtillery: false,
      teamSize: 10,
      zeroHour: false,
    });
    g.commandOverride = () => idle();
    g.offensive!.phase = 2;
    const i = boxes.findIndex((b) => b.id === "G0"),
      b = boxes[i],
      flag = g.sectors.find((s) => s.id === "G")!,
      p = g.players.find((q) => q.team === "red" && q.loadout === "rifleman")!;
    Object.assign(p, { x: b.x - b.facing * 6, z: b.z });
    g.tick += 60;
    expect(garrisonNest(g, p)).toBe(nestOwner(i));
    flag.owner = "blue";
    g.tick += 60;
    expect(garrisonNest(g, p)).toBeUndefined();
  });
});
