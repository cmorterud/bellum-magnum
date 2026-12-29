import { describe, expect, it } from "vitest";
import { loadCoopBattle } from "./coop/maps";
import type { CoopMapId, CoopMode } from "./coop/protocol";
import { loadRoomBattle } from "./coop/room-battle";
import { bodyBlocked, dist, groundHeight, walkSegment } from "./map";
import { ctfMap, ctfLayout } from "./ctf";
import { dominationMap } from "./offensive";
import { everyField } from "./battlefields";
import { mineReach } from "./mine-shape";
import { pathfind, prepareNavigation } from "./navigation";
import { insideFlood } from "./standing-water";
import { ypresFront, ypresWiden } from "./ypres-layout";
import { dugWays, sapRules, ypresBend } from "./ypres-bend";
import { bendPoint, bentFronts, hinge, line } from "./ypres-bend-point";
import { loadTrial } from "./trial-maps";
import { ypresBendMap as map } from "./ypres-bend-map";
import { ypresMap } from "./trench-map";

const bank = 2.4,
  ways = dugWays(bank);

describe("the bent front", () => {
  it("bends the straight front, and nothing behind the support trenches", () => {
    expect(line).toBe(ypresFront + ypresWiden);
    expect(bendPoint({ x: 80, z: -39 })).toEqual({ x: 80, z: -39 });
    // Potsdam's nose is well forward, and the other half of the line where it was.
    expect(bentFronts(-39).east).toBeLessThan(25);
    expect(bentFronts(39).east).toBe(line);
    // The same turned about the centre.
    for (let z = -80; z <= 80; z += 5) expect(bentFronts(z).east).toBeCloseTo(-bentFronts(-z).west);
  });
  it("draws its trenches along the bend, joined end to end", () => {
    for (const [team, sections] of Object.entries(ypresBend.fronts)) {
      for (const [i, s] of sections.entries()) {
        const front = bentFronts(s.z)[team === "blue" ? "west" : "east"];
        expect(Math.abs(s.x - front)).toBeLessThan(9);
        const next = sections[i + 1];
        if (next) expect(s.z + s.length / 2).toBe(next.z - next.length / 2);
      }
    }
  });
  it("leaves today's Ypres alone", () => {
    expect(ypresMap.layoutBend).toBeUndefined();
    expect(ypresMap.offensive!.phases[0].flags).toEqual(["D"]);
    expect(ypresMap.boxes.some((b) => b.id?.startsWith("gallery-"))).toBe(false);
  });
  it("keeps the flood out of every trench, sap and gallery", () => {
    for (const r of [...ways.floors, ...ways.platforms, ...ways.ramps])
      for (const dx of [-0.5, 0.5])
        for (const dz of [-0.5, 0.5]) expect(insideFlood(map.flood!, r.x + dx * r.w, r.z + dz * r.d)).toBeLessThan(0);
    for (const l of map.terrain!.trenchLines!.filter((l) => l.role === "front"))
      for (const s of l.sections) expect(insideFlood(map.flood!, s.x, s.z)).toBeLessThan(-4);
  });
  it("digs clear of the earth the mine throws up", () => {
    for (const r of ways.ramps) expect(dist(r, hinge)).toBeGreaterThan(mineReach(map));
  });
});

describe("the galleries and saps", () => {
  it("can be walked, under their roofs and out at the far end", () => {
    for (const { from, to, z } of ways.roofed) {
      const s = Math.sign(to - from);
      expect(walkSegment({ x: from - s, z }, { x: to + s * 0.5, z }, map)).toBe(true);
      expect(groundHeight((from + to) / 2, z, map)).toBeLessThan(0.2);
      // Walked over as well: the roof lies level with the field.
      expect(bodyBlocked((from + to) / 2, z, bank, 0.45, map)).toBe(false);
    }
  });
  it("hide a crouching man in a sap, and let him stand to look out", () => {
    for (const s of [-1, 1]) {
      const y = groundHeight(sapRules.x * s, -s * 10, map);
      expect(y).toBeGreaterThan(0.7);
      expect(y).toBeLessThan(1.1);
    }
  });
});

it("has a way from each side's start to every flag, in every mode", () => {
  for (const field of [map, dominationMap(map), ctfMap(map)]) {
    prepareNavigation(field);
    for (const flag of field.sectors)
      for (const team of ["blue", "red"] as const) {
        const path = pathfind(field.spawn[team], flag, field),
          end = path.at(-1);
        expect(end ? dist(end, flag) : 999, `${team} to ${flag.id}`).toBeLessThan(5);
      }
  }
}, 60000);

it("gives capture the flag and domination their whole field", () => {
  const even = map.offensive!.even!();
  expect(even.sectors).toHaveLength(7);
  expect(ctfLayout(even)!.pickups).toHaveLength(6);
  expect(even.deployments!.map((d) => d.team)).toEqual(["blue", "red"]);
});

describe("on trial", () => {
  it("is played only by a page that asks for it, never by a room", async () => {
    const laid = async (id: CoopMapId, mode: CoopMode, trial?: boolean) => (await loadCoopBattle(id, mode, trial)).map;
    for (const mode of ["map", "domination", "ctf"] as const) {
      expect((await laid("trenches", mode, true)).layoutBend).toBe(true);
      expect((await laid("trenches", mode)).layoutBend).toBeUndefined();
      expect((await loadRoomBattle("trenches", mode)).map.layoutBend).toBeUndefined();
    }
    expect(ypresMap.layoutBend).toBeUndefined();
    // Nor is it another battlefield for a menu or the map vote to list.
    expect(everyField).not.toContain(map);
    // A map with nothing on trial is played as it is.
    expect(loadTrial("verdun")).toBeUndefined();
    expect(loadTrial("toString")).toBeUndefined();
    expect((await laid("verdun", "map", true)).id).toBe("verdun");
  });
});
