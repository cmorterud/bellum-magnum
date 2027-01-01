// Railhead's powder vans as the page draws them: the blast goes off on a map
// with no other set pieces, once, and a shell beside a van leaves its looks alone.
import { describe, expect, it, vi } from "vitest";
import { runtimeMap } from "../destruction";
import { loadCoopBattle } from "../coop/maps";
import type { Renderer } from "../rendering";
import { buildDestructible } from "./destruction";
import { drawMomentFall } from "./moment-fall";
import type { RenderScene } from "./scene";

const railhead = (await loadCoopBattle("railhead", "map")).map;
const yard = () => {
  const core = { blast: vi.fn(), stoneDust: vi.fn(), shake: vi.fn(), smoulder: vi.fn() },
    self = { map: runtimeMap(railhead), battle: () => ({ core }), debris: { spawn: vi.fn() } };
  return { core, self: self as unknown as Renderer };
};
const scene = (stage: string, at = 3000) => ({ moment: { stage, at, team: "blue" } }) as unknown as RenderScene;

describe("Railhead's powder vans, drawn", () => {
  it("go up one after the other, and smoke afterwards", () => {
    const { core, self } = yard();
    for (let tick = 2990; tick < 3000; tick++) drawMomentFall(self, scene("lit"), tick);
    expect(core.blast).not.toHaveBeenCalled();
    for (let tick = 3000; tick < 3060; tick++) drawMomentFall(self, scene(tick < 3003 ? "falling" : "down"), tick);
    expect(core.blast.mock.calls.map(([, kind]) => kind)).toEqual(["heavy", "field", "heavy"]);
    expect(core.smoulder).toHaveBeenCalled();
  });
  it("only smoke for a page that joins later", () => {
    const { core, self } = yard();
    drawMomentFall(self, scene("down"), 6000);
    expect(core.blast).not.toHaveBeenCalled();
    expect(core.smoulder).toHaveBeenCalledTimes(2);
  });
  it("keep their looks when a shell lands beside them", () => {
    const { self } = yard(),
      van = self.map.destruction!.objects["railhead-wagon-2-west"];
    expect(van).toBeDefined();
    expect(buildDestructible(self, van)).toBe(false);
  });
});
