import { describe, expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { battleModes } from "./battle-modes";
import { fields } from "./site/catalogue";
import { missionBriefs } from "./missions/brief";
import { mapTraits } from "./map-traits";
import type { MapDefinition } from "./map";
import { eastLand, eastSheet, westLand, westSheet } from "./fronts-geography";
import { battlefieldModeNames, frontPins, frontsSheetSVG, inset, modeNames, pinPoint, project } from "./fronts-map";

const rings = (path: string) =>
  path
    .split("M")
    .filter(Boolean)
    .map((ring) =>
      ring
        .replace("Z", "")
        .split("L")
        .map((point) => point.split(" ").map(Number) as [number, number]),
    );
const onLand = (path: string, x: number, y: number) => {
  let inside = false;
  for (const ring of rings(path))
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i],
        [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  return inside;
};

describe("map of the fronts", () => {
  it("pins every battlefield the briefing offers", () => {
    for (const map of battlefields) expect(frontPins[map.id], map.id).toBeDefined();
  });

  it("puts each place on land, where it is, and the airship anywhere", () => {
    // Known towns land where they should: Calais on the coast, Paris inland.
    expect(onLand(westLand, ...project(westSheet, 2.35, 48.86))).toBe(true);
    expect(onLand(westLand, ...project(westSheet, 1.0, 51.6))).toBe(false); // the Thames estuary's sea
    for (const [id, pin] of Object.entries(frontPins)) {
      // Palestine is off both sheets, and its field, a mission's alone, is not on this map.
      if (id === "zeppelin" || id === "beersheba") continue;
      const [x, y] = project(pin.sheet === "west" ? westSheet : eastSheet, pin.lon, pin.lat);
      // A coastal place may sit a hair off the simplified coast.
      const near = [
        [0, 0],
        [4, 0],
        [-4, 0],
        [0, 4],
        [0, -4],
      ].some(([dx, dy]) => onLand(pin.sheet === "west" ? westLand : eastLand, x + dx, y + dy));
      expect(near, id).toBe(true);
    }
  });

  it("keeps medallions apart, on the sheet, and clear of the inset and legend", () => {
    const points = Object.entries(frontPins)
      .filter(([id]) => fields.some((field) => field.id === id) && id !== "beersheba")
      .map(([id, pin]) => ({ id, pin, ...pinPoint(pin) }));
    for (const a of points) {
      expect(a.mx, a.id).toBeGreaterThan(20);
      expect(a.mx, a.id).toBeLessThan(westSheet.width - 20);
      expect(a.my, a.id).toBeGreaterThan(20);
      expect(a.my, a.id).toBeLessThan(westSheet.height - 20);
      const inInset =
        a.mx > inset.x - 18 && a.mx < inset.x + eastSheet.width + 18 && a.my > inset.y - 40 && a.my < inset.y + eastSheet.height + 18;
      expect(inInset, a.id).toBe(a.pin.sheet === "east");
      expect(a.mx > 790 && a.my < 148, `${a.id} under the legend`).toBe(false);
      for (const b of points) if (a !== b) expect(Math.hypot(a.mx - b.mx, a.my - b.my), `${a.id} / ${b.id}`).toBeGreaterThan(40);
    }
  });

  // A mission's field shares its ground with a battlefield, and two names printed over each other read as one.
  it("prints every name clear of the other names and medallions", () => {
    const boxes = fields
      .filter((field) => field.id !== "beersheba")
      .map(({ id, name }) => {
        const pin = frontPins[id],
          { mx, my } = pinPoint(pin),
          // 12.5 px capitals, spaced.
          wide = name.length * 9.6;
        const left = pin.label === "left" ? mx - 23 - wide : pin.label === "right" ? mx + 23 : mx - wide / 2,
          foot = pin.label === "above" ? my - 23 : pin.label === "below" ? my + 31 : my + 4;
        return { id, mx, my, left, right: left + wide, top: foot - 12, foot };
      });
    for (const a of boxes)
      for (const b of boxes) {
        if (a === b) continue;
        const names = a.left < b.right && b.left < a.right && a.top < b.foot && b.top < a.foot;
        expect(names, `${a.id} / ${b.id} names`).toBe(false);
        const over = Math.hypot(b.mx - Math.max(a.left, Math.min(b.mx, a.right)), b.my - Math.max(a.top, Math.min(b.my, a.foot))) < 15;
        expect(over, `${a.id} name over ${b.id}`).toBe(false);
      }
  });

  it("draws the sheet from static data", () => {
    const svg = frontsSheetSVG();
    expect(svg).toContain("THE DARDANELLES");
    expect(svg).toContain("Alsace-Lorraine");
    expect(svg).not.toMatch(/NaN|undefined/);
  });

  it("names the modes each battlefield is played in", () => {
    const spring = battlefields.find((map) => map.id === "spring-offensive")!;
    expect(modeNames(spring)).toEqual(expect.arrayContaining(["Attack and defend", "Domination"]));
    expect(modeNames(battlefields.find((map) => map.id === "training")!)).toContain("Basic training");
  });
});

/** The modes worked out from the map itself, which lays it out. */
function modeNamesOf(map: MapDefinition) {
  if (mapTraits(map).practice) return ["Basic training", "Timed course", "Free practice"];
  return battleModes(map).map(({ id, map: m }) => {
    if (id === "mission") return missionBriefs[m.mission!.id].name;
    if (id === "ctf" || m.scoring === "ctf") return "Capture the flag";
    if (id === "domination") return "Domination";
    if (id === "orders") return "Changing Orders";
    if (id === "hold") return "Hold the Line";
    return m.offensive ? "Attack and defend" : m.scoring === "domination" ? "Domination" : m.scoring;
  });
}

it("the written-out mode list matches every battlefield's modes", () => {
  for (const map of battlefields) expect(battlefieldModeNames[map.id], map.id).toEqual(modeNamesOf(map));
});
