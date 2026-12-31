import { describe, expect, it } from "vitest";
import { steadyRules, steadyStance } from "./bot-steady";
import { type Command, idle } from "./command";
import { testYard } from "./map";
import { Game } from "./simulation";

const open = () => {
  const g = new Game({ ray: () => 1, move: (p) => ({ x: p.x, z: p.z }) }, true, 1800, 12345, undefined, {
    map: { ...testYard, boxes: [] },
    teamSize: 3,
    assaults: false,
    humanPlayerIds: [],
    ambientArtillery: false,
  });
  return { g, p: g.players[1] };
};
const order = (c: Partial<Command> = {}): Command => ({ ...idle(), ...c });

describe("a bot's stance", () => {
  it("keeps him down a moment before he gets up", () => {
    const { g, p } = open();
    steadyStance(g, p, order());
    p.crouched = true;
    expect(steadyStance(g, p, order({ sprint: true }))).toMatchObject({ crouch: true, sprint: false });
    g.tick += steadyRules.crouched;
    expect(steadyStance(g, p, order({ sprint: true }))).toMatchObject({ crouch: undefined, sprint: true });
  });

  it("keeps him up a moment before he gets down, unless he is under fire", () => {
    const { g, p } = open();
    p.crouched = true;
    steadyStance(g, p, order({ crouch: true }));
    p.crouched = false;
    expect(steadyStance(g, p, order({ crouch: true })).crouch).toBe(false);
    p.suppression = steadyRules.suppressed + 0.1;
    expect(steadyStance(g, p, order({ crouch: true })).crouch).toBe(true);
  });

  it("changes nothing for a man running from a grenade", () => {
    const { g, p } = open();
    steadyStance(g, p, order());
    p.crouched = true;
    p.mode = "Clear of a grenade";
    expect(steadyStance(g, p, order({ sprint: true }))).toMatchObject({ crouch: undefined, sprint: true });
  });

  it("goes down and up at most a few times however often the order changes", () => {
    const { g, p } = open();
    let changes = 0;
    for (let i = 0; i < 300; i++) {
      g.tick++;
      const { crouch } = steadyStance(g, p, order({ crouch: i % 4 < 2 }));
      if (!!crouch !== p.crouched) changes++;
      p.crouched = !!crouch;
    }
    expect(changes).toBeLessThanOrEqual(Math.ceil(300 / Math.min(steadyRules.up, steadyRules.crouched)) + 1);
  });
});
