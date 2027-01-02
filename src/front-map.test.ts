import { expect, it } from "vitest";
import { eastSheet, westSheet } from "./fronts-geography";
import { frontPins, frontsSheetSVG, inset, legend, pinPoint } from "./fronts-map";
import { eastFrontSVG, frontLegend, lineNow, plateHeight, platesSVG, plates, plateWide, westFrontSVG } from "./front-map";
import { freshLine, frontParts } from "./shared-front";
import { fields } from "./site/catalogue";

it("the plates stand clear of each other, the pins, their names and the legend, at their widest", () => {
  const boxes = frontParts.map((part) => {
    const [left, top] = plates[part];
    return { part, left, top, right: left + plateWide(part, true), foot: top + plateHeight };
  });
  const names = fields
    .filter(({ id }) => id !== "beersheba")
    .flatMap(({ id, name }) => {
      const pin = frontPins[id],
        { mx, my } = pinPoint(pin),
        wide = name.length * 9.6,
        left = pin.label === "left" ? mx - 23 - wide : pin.label === "right" ? mx + 23 : mx - wide / 2,
        foot = pin.label === "above" ? my - 23 : pin.label === "below" ? my + 31 : my + 4;
      return [
        { of: id, left, top: foot - 12, right: left + wide, foot },
        { of: `${id}'s pin`, left: mx - 15, top: my - 15, right: mx + 15, foot: my + 15 },
      ];
    });
  const others = [
    ...names,
    { of: "legend", left: legend.x, top: legend.y, right: legend.x + legend.width, foot: legend.y + legend.height },
    ...boxes.map((b) => ({ ...b, of: b.part as string })),
  ];
  for (const a of boxes) {
    expect(a.right, a.part).toBeLessThan(westSheet.width);
    for (const b of others)
      if (b.of !== a.part)
        expect(a.left < b.right && b.left < a.right && a.top < b.foot && b.top < a.foot, `${a.part} over ${b.of}`).toBe(false);
  }
  const east = boxes.at(-1)!;
  expect(east.right).toBeLessThanOrEqual(inset.x + eastSheet.width);
  expect(east.foot).toBeLessThanOrEqual(inset.y + eastSheet.height);
});

it("the line moves where ground was gained, and stays at the sea and in Switzerland", () => {
  const start = lineNow(freshLine()),
    somme = lineNow({ ...freshLine(), somme: { km: 20 } });
  const gone = start.map(([x, y], i) => Math.hypot(somme[i][0] - x, somme[i][1] - y));
  // 20 km at the map's own scale.
  expect(Math.max(...gone)).toBeCloseTo((20 * westSheet.scale) / 111.2, 0);
  expect(gone[0] + gone.at(-1)!).toBeLessThan(0.01);
  expect(gone.filter((g) => g > 0.5).length).toBeLessThan(start.length / 2);
  const east = somme.every(([x], i) => x >= start[i][0] - 0.01);
  expect(east).toBe(true);
});

it("colours the ground by who gained it, and never breaks at the furthest", () => {
  const line = freshLine();
  expect(westFrontSVG(line)).not.toContain("fm-gain");
  for (const [i, part] of frontParts.entries()) line[part] = { km: i % 2 ? -40 : 40, owner: i % 2 ? "germany" : "allies" };
  const svg = westFrontSVG(line) + eastFrontSVG(line) + platesSVG({ line, push: "verdun" });
  expect(svg.match(/fm-gain allies/g)!.length).toBe(4);
  expect(svg.match(/fm-gain germany/g)!.length).toBe(3);
  expect(svg.match(/×2/g)).toHaveLength(1);
  expect(svg).not.toMatch(/NaN|undefined|Infinity/);
});

it("the sheet has a place for everything the moving front fills in", () => {
  const sheet = frontsSheetSVG();
  for (const name of Object.keys(frontLegend(0))) expect(sheet).toContain(`data-legend="${name}"`);
  expect(sheet).toContain(`<g class="fm-line">`);
  expect(sheet).toContain(`<g class="fm-east">`);
});
