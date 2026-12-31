import { describe, expect, it } from "vitest";
import { atHandRules, attentive, foeAtHand } from "./bot-foe-at-hand";
import { testYard } from "./map";
import type { Difficulty } from "./sim-types";
import { Game } from "./simulation";

const open = (difficulty: Difficulty = "regular", ray: () => number = () => 1) => {
  const g = new Game(
    { ray, move: (p) => ({ x: p.x, z: p.z }) },
    true,
    1800,
    12345,
    { difficulty },
    {
      map: { ...testYard, boxes: [] },
      teamSize: 1,
      assaults: false,
      humanPlayerIds: [],
      ambientArtillery: false,
    },
  );
  g.tick = 600;
  const p = g.players.find((q) => q.team === "blue")!,
    q = g.players.find((o) => o.team === "red")!;
  Object.assign(p, { x: 0, z: 0, yaw: 0 });
  Object.assign(q, { x: 0, y: p.y, z: -6 });
  return { g, p, q };
};
const seen = ({ g, p }: ReturnType<typeof open>) => {
  let any = false;
  for (let i = 0; i < atHandRules.every; i++, g.tick++) any = foeAtHand(g, p) || any;
  return any;
};

describe("an enemy a few steps off", () => {
  it("is noticed within a few ticks, and remembered a moment after he has gone", () => {
    const s = open();
    expect(seen(s)).toBe(true);
    s.q.z = -60;
    expect(foeAtHand(s.g, s.p)).toBe(true);
    s.g.tick += atHandRules.keeps + 1;
    expect(seen(s)).toBe(false);
  });

  it("is not noticed farther off, behind a wall, or in the bot's own army's coat", () => {
    const far = open();
    far.q.z = -(atHandRules.near + 2);
    expect(seen(far)).toBe(false);
    expect(seen(open("regular", () => 0.3))).toBe(false);
    const spy = open();
    spy.q.coat = {} as NonNullable<typeof spy.q.coat>;
    expect(seen(spy)).toBe(false);
  });

  it("keeps a bot's mind on the fight, except on Easy", () => {
    for (const [level, kept] of [
      ["recruit", false],
      ["regular", true],
      ["veteran", true],
    ] as const) {
      const { g, p, q } = open(level);
      p.target = q.id;
      p.awareness.visible = true;
      expect(attentive(g, p)).toBe(kept);
      q.z = -(atHandRules.attentive + 2);
      expect(attentive(g, p)).toBe(false);
    }
  });
});
