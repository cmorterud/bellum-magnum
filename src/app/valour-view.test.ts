import { afterEach, expect, it, vi } from "vitest";
import { WorldCollision } from "../collision-world";
import { idle } from "../command";
import { testYard, type MapDefinition } from "../map";
import { Game } from "../simulation";
import { valourRules } from "../valour";
import { ValourView, valourViewRules } from "./valour-view";

afterEach(() => vi.unstubAllGlobals());

it("prompts him for its full time when the plane's gun is his, and once more if he leaves it", () => {
  vi.stubGlobal("document", { createElement: () => ({}) });
  const box = { append: () => {}, prepend: () => {} } as unknown as HTMLElement,
    view = new ValourView({ feedback: box, news: box }),
    map: MapDefinition = { ...testYard, boxes: [] },
    g = new Game(new WorldCollision(map), true, 10000, 5, undefined, { map, teamSize: 3, ambientArtillery: false }),
    p = g.localPlayer,
    { bannerMs, remindMs } = valourViewRules,
    up = (now: number) => !!view.banner(g, p, "3", now);
  g.step(idle());
  p.valour = valourRules.cost - 1;
  expect(up(0)).toBe(false);
  p.valour = valourRules.cost;
  expect(view.banner(g, p, "3", 1000)).toMatchObject({ key: "3", title: "TAKE THE PLANE'S GUN", first: true });
  expect(up(1000 + bannerMs - 1)).toBe(true);
  expect(up(1000 + bannerMs)).toBe(false);
  const again = 1000 + bannerMs + remindMs;
  expect(up(again - 1)).toBe(false);
  expect(up(again)).toBe(true);
  expect(up(again + bannerMs)).toBe(false);
  expect(up(again + 10 * remindMs)).toBe(false);
  // Spent and earned again, it is news again.
  p.valour = 0;
  expect(up(again + 10 * remindMs + 1)).toBe(false);
  p.valour = valourRules.cost;
  expect(up(again + 10 * remindMs + 2)).toBe(true);
});
