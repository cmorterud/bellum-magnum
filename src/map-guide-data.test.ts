import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { groundStamp, guideMarks, guideModes, layoutStamp } from "./map-guide-data";
import { overheadFrame } from "./map-overhead";
import { mapCard } from "./maps/cards";
import { nightRaidMap } from "./night-map";
import { railheadMap } from "./railhead-map";
import { sawmillMap } from "./sawmill-map";
import { ypresMap } from "./ypres-map";

const publicFile = (path: string) => new URL(`../public/${path}`, import.meta.url);
type Overheads = { images: { file: string; ground: string; modes: string[] }[] };

describe("map guide", () => {
  // Every battlefield needs a picture for the guide: render one with
  // tools/map-overheads.mjs. A night map without one is drawn as a plan.
  it.each(battlefields.filter((m) => !m.night && !mapCard(m.id)?.phone).map((m) => m.id))("has an overhead picture of %s", (id) => {
    const manifest = publicFile(`map-guide/overheads/${id}.json`);
    expect(existsSync(manifest), `Render it: node tools/map-overheads.mjs dist public/map-guide/overheads ${id}`).toBe(true);
    const { images } = JSON.parse(readFileSync(manifest, "utf8")) as Overheads;
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) expect(existsSync(publicFile(`map-guide/overheads/${image.file}`))).toBe(true);
  });

  // The raid's dugout and generator trench are dug into it, so it is no longer the same ground.
  it("tells Ypres at night from Ypres by day", () => {
    expect(groundStamp(nightRaidMap)).not.toBe(groundStamp(ypresMap));
    expect(layoutStamp(nightRaidMap)).not.toBe(layoutStamp(ypresMap));
  });

  it("frames the overview camera's view", () => {
    expect(overheadFrame({ width: 48, depth: 48 })).toEqual({ x0: -24, z0: -29, width: 48, height: 58 });
  });

  it("hands every attacked flag to the defender, with its phase", () => {
    const plan = ypresMap.offensive!,
      defender = plan.attacker === "blue" ? "red" : "blue";
    const marks = guideMarks(ypresMap);
    expect(marks.flags.length).toBe(ypresMap.sectors.length);
    for (const flag of marks.flags) {
      expect(flag.side).toBe(defender);
      expect(plan.phases[flag.phase! - 1].flags).toContain(flag.id);
    }
    // Each phase has a spawn for both sides.
    for (const team of ["blue", "red"] as const)
      expect(
        marks.spawns
          .filter((s) => s.team === team)
          .flatMap((s) => s.phases)
          .sort(),
      ).toEqual(plan.phases.map((_, i) => i + 1));
  });

  it("marks capture the flag pickups that are also drop points", () => {
    const marks = guideMarks(sawmillMap);
    expect(marks.flags).toEqual([]);
    expect(marks.pickups.map((p) => [p.team, p.drop])).toEqual([
      ["blue", true],
      ["red", true],
    ]);
    expect(marks.drops).toEqual([]);
    expect(marks.vehicles.map((v) => v.label)).toEqual(expect.arrayContaining(["Patrol car", "MG nest", "Scoped rifle"]));
    const ctf = guideMarks(guideModes(railheadMap).find((m) => m.id === "ctf")!.map);
    expect(ctf.pickups).toHaveLength(6);
    expect(ctf.drops.map((d) => d.team)).toEqual(["blue", "red"]);
  });

  it("names each mode", () => {
    expect(guideModes(ypresMap).map((m) => m.label)).toEqual(["Attack and defend", "Domination", "Capture the flag"]);
    expect(guideModes(sawmillMap).map((m) => m.label)).toEqual(["Capture the flag"]);
  });
});
