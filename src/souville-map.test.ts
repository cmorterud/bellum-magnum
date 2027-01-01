import { describe, expect, it } from "vitest";
import { blocked, groundHeight, inWire } from "./map";
import { mapCards } from "./maps/cards";
import { pathfind } from "./navigation";
import { phoneMaps } from "./phone-visit";
import { fieldById, fields, phoneFields } from "./site/catalogue";
import { souvilleCut } from "./souville-cut";
import { souvilleMap, souvilleOffensiveMap } from "./souville-map";
import { verdunMap } from "./verdun-map";

const { play } = souvilleCut;
const inside = (p: { x: number; z: number }) => Math.abs(p.x) < play.width / 2 && Math.abs(p.z) < play.depth / 2;

describe("the last fort, cut out of Verdun", () => {
  it("is Verdun's own ground, as far as anyone can walk", () => {
    let worst = 0;
    for (let x = 3 - play.width / 2; x < play.width / 2 - 2; x += 2.3)
      for (let z = 3 - play.depth / 2; z < play.depth / 2 - 2; z += 2.3)
        worst = Math.max(worst, Math.abs(groundHeight(x, z, souvilleMap) - groundHeight(x + souvilleCut.x, z, verdunMap)));
    expect(worst).toBeLessThan(0.01);
  });

  it("holds nothing outside its wire but the fort's gate", () => {
    expect(souvilleMap.boxes.length).toBeLessThan(verdunMap.boxes.length);
    for (const b of souvilleMap.boxes) expect(inside(b) || b.id?.startsWith("souville-gate"), b.id).toBe(true);
    expect(souvilleMap.boxes.some((b) => b.id?.startsWith("souville-gate"))).toBe(true);
    for (const b of souvilleMap.vegetation!) expect(Math.abs(b.x) <= play.width / 2 && Math.abs(b.z) <= play.depth / 2, b.id).toBe(true);
  });

  it("can be walked from every start to every flag of its mode", () => {
    const walk = (from: { x: number; z: number }, to: { x: number; z: number; id: string }, map: typeof souvilleMap) => {
      const path = pathfind(from, to, map, true),
        end = path.at(-1);
      expect(end && Math.hypot(end.x - to.x, end.z - to.z), `from ${from.x}, ${from.z} to ${to.id}`).toBeLessThan(1);
    };
    for (const team of ["blue", "red"] as const)
      for (const to of [...souvilleMap.sectors, ...souvilleMap.ctfLayout!.pickups]) walk(souvilleMap.spawn[team], to, souvilleMap);
    for (const phase of souvilleOffensiveMap.offensive!.phases)
      for (const spawn of Object.values(phase.spawn!))
        for (const id of phase.flags) walk(spawn, souvilleOffensiveMap.sectors.find((s) => s.id === id)!, souvilleOffensiveMap);
  }, 30_000);

  it("stands its flags and its starts on open ground inside the wire", () => {
    const { pickups, drops } = souvilleMap.ctfLayout!;
    for (const p of [
      ...souvilleMap.sectors,
      ...souvilleOffensiveMap.sectors,
      ...pickups,
      drops.blue,
      drops.red,
      ...Object.values(souvilleMap.spawn),
    ]) {
      const where = `${p.x}, ${p.z}`;
      expect(inside(p), where).toBe(true);
      expect(blocked(p.x, p.z, 0.5, souvilleMap), where).toBe(false);
      for (const team of ["blue", "red"] as const) expect(inWire(p.x, p.z, souvilleMap, team), where).toBe(false);
    }
  });

  it("has a flag in the middle that neither side starts with", () => {
    const of = (home?: string) => souvilleMap.sectors.filter((s) => s.home === home).length;
    expect([of("blue"), of(undefined), of("red")]).toEqual([2, 1, 2]);
  });

  it("is a phone's alone, and no list for computers shows it", () => {
    expect(mapCards.filter((card) => card.phone).map((card) => card.id)).toEqual(["souville"]);
    expect(phoneFields.map((f) => f.id)).toEqual(["souville"]);
    expect(fields.map((f) => f.id)).not.toContain("souville");
    expect(fieldById("souville")?.name).toBe(souvilleMap.name);
    // Behind a link until Cody has seen it: this goes the day phones are offered it.
    expect(phoneMaps).not.toContain("souville");
  });
});
