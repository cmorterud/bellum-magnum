import { describe, expect, it } from "vitest";
import { mapTraits, mapsWith } from "./map-traits";
import { battlefields } from "./battlefields";
import { factionFor, kitFor } from "./loadouts";
import { groundMaterial } from "./impact-surface";

// The lists shared code used to hard-code, before the traits table. The
// table must reproduce them exactly.
describe("map traits", () => {
  const sorted = (ids: string[]) => [...ids].sort();
  it("reproduce the battlefield lists shared code used to name", () => {
    expect(sorted(mapsWith((t) => t.tanks))).toEqual(sorted(["trenches", "spring-offensive"]));
    expect(sorted(mapsWith((t) => t.rain))).toEqual(["trenches"]);
    expect(sorted(mapsWith((t) => t.mortars === false))).toEqual(sorted(["industrial", "training", "headland", "sawmill"]));
    expect(sorted(mapsWith((t) => t.front))).toEqual(
      sorted(["trenches", "night-raid", "village", "verdun", "spring-offensive", "gallipoli", "headland"]),
    );
    expect(sorted(mapsWith((t) => t.trenchSpawns))).toEqual(sorted(["trenches", "night-raid", "verdun"]));
    expect(sorted(mapsWith((t) => t.coverPosts))).toEqual(
      sorted(["village", "verdun", "spring-offensive", "gallipoli", "headland", "sawmill", "fort-vaux", "zeppelin"]),
    );
    expect(sorted(mapsWith((t) => t.brick))).toEqual(sorted(["spring-offensive", "trenches", "night-raid", "railhead"]));
    expect(sorted(mapsWith((t) => t.landmark))).toEqual(sorted(["headland", "village", "industrial", "spring-offensive", "sawmill"]));
    expect(mapsWith((t) => t.ctfOnly)).toEqual(["sawmill"]);
    expect(mapsWith((t) => t.scopedPerches)).toEqual(["sawmill"]);
    expect(mapsWith((t) => t.phosgene)).toEqual(["verdun"]);
    expect(mapsWith((t) => t.gasPools)).toEqual(["verdun"]);
    expect(mapsWith((t) => t.practice)).toEqual(["training"]);
    expect(mapsWith((t) => t.testRange)).toEqual(["industrial"]);
  });

  it("dress each side in the armies it always had", () => {
    const old = (id: string, team: "blue" | "red") =>
      id === "gallipoli"
        ? team === "blue"
          ? "anzac"
          : "ottoman"
        : id === "industrial"
          ? team === "blue"
            ? "trainingBlue"
            : "trainingRed"
          : team === "red"
            ? "german"
            : ["verdun", "headland", "sawmill", "fort-vaux", "zeppelin"].includes(id)
              ? "french"
              : "british";
    for (const map of battlefields)
      for (const team of ["blue", "red"] as const) expect(factionFor({ id: map.id }, team), `${map.id} ${team}`).toBe(old(map.id, team));
    expect(kitFor({ id: "industrial" })).toBe("industrial");
  });

  it("keep each battlefield's ground material", () => {
    const old: Record<string, string> = {
      "spring-offensive": "chalk",
      gallipoli: "sand",
      trenches: "mud",
      "night-raid": "mud",
      "fort-vaux": "stone",
      zeppelin: "metal",
    };
    for (const map of battlefields) expect(groundMaterial({ id: map.id }), map.id).toBe(old[map.id] ?? "earth");
  });

  it("covers every battlefield, and an unknown map has no traits", () => {
    for (const map of battlefields) expect(mapsWith(() => true)).toContain(map.id);
    expect(mapTraits({ id: "quarry" })).toEqual({ armies: { blue: "british", red: "german" } });
  });
});
