import { describe, expect, it } from "vitest";
import { faceLayer, filmLayer, handsLayer, maskStyles } from "./gas-mask-look";
import { maskPaintRules, pictureSize, standalone } from "./gas-mask-paint";

const box = (svg: string) => /viewBox="([^"]+)"/.exec(svg)![1].split(" ").map(Number);

describe("gas mask pictures", () => {
  it("are as sharp as they need to be and no larger", () => {
    expect(pictureSize(1600, 900, 1)).toEqual({ width: 1792, height: 1008 });
    expect(pictureSize(1600, 900, 1, true)).toEqual({ width: 896, height: 504 });
    // A Retina laptop and a 4K window stop at the widest.
    expect(pictureSize(1600, 900, 2).width).toBe(maskPaintRules.widest);
    expect(pictureSize(3840, 2160, 1).width).toBe(maskPaintRules.widest);
  });

  it("show what the drawing showed when it filled the view itself, with a margin round it", () => {
    const grown = 1 + 2 * maskPaintRules.margin;
    for (const [w, h] of [
      [1600, 900],
      [1600, 1000],
      [2560, 1080],
    ]) {
      const [x, y, width, height] = box(standalone(faceLayer(maskStyles.sbr), pictureSize(w, h, 1)));
      const k = Math.max(w / 160, h / 90);
      expect(width).toBeCloseTo((w / k) * grown, 1);
      expect(height).toBeCloseTo((h / k) * grown, 1);
      expect(x + width / 2).toBeCloseTo(80);
      expect(y + height / 2).toBeCloseTo(45);
    }
  });

  it("carry their colours with them: a picture sees none of the page's styles", () => {
    for (const s of Object.values(maskStyles))
      for (const svg of [faceLayer(s), filmLayer(s, "#c9ccb4"), handsLayer("#bba185")])
        expect(standalone(svg, { width: 160, height: 90 })).not.toContain("var(");
    expect(filmLayer(maskStyles.m2, "#c9ccb4")).toContain('stroke="#c9ccb4"');
    expect(handsLayer("#8a6a50")).toContain('fill="#8a6a50"');
  });
});
