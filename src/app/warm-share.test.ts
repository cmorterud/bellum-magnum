import { describe, expect, it } from "vitest";
import { WarmShare } from "./warm-share";

describe("the loading bar after the battlefield stands", () => {
  it("counts what is left and only ever goes forward", () => {
    const share = new WarmShare(),
      seen = [
        share.now({ surfaces: 40, shaders: 0, warmedUp: false }),
        share.now({ surfaces: 10, shaders: 9, warmedUp: false }),
        share.now({ surfaces: 0, shaders: 60, warmedUp: false }),
        share.now({ surfaces: 0, shaders: 78, warmedUp: true }),
        share.now({ surfaces: 0, shaders: 18, warmedUp: true }),
        share.now({ surfaces: 0, shaders: 0, warmedUp: true }),
      ];
    expect(seen.map(([, , detail]) => detail)).toEqual(["0 of 40", "30 of 40", "", "0 of 78", "60 of 78", ""]);
    const done = seen.map(([at]) => at);
    expect(done).toEqual([...done].sort((a, b) => a - b));
    expect(done.at(-1)).toBeLessThan(1);
  });
});
