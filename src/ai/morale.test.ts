import { expect, it } from "vitest";
import { Game } from "../simulation";
import { botCommand } from "../bot-brain";
import { WorldCollision } from "../collision-world";
import type { Event } from "../sim-types";
import { idle } from "../command";
import { villageMap } from "../village-map";
import { moraleRules, moraleState, nerve, observeMorale } from "./morale";

const scene = (difficulty: "recruit" | "regular" | "veteran" = "regular") => {
  const g = new Game(
    new WorldCollision(villageMap),
    true,
    1800,
    7,
    { difficulty },
    { map: villageMap, humanPlayerIds: [], ambientArtillery: false },
  );
  // Past the first tick, whose deployment events start everyone afresh.
  g.step(idle());
  g.step(idle());
  return g;
};
const deathBeside = (g: Game, p: { x: number; z: number; team: string }, n: number) => {
  const comrades = g.players.filter((q) => q.team === p.team && q !== (p as never)).slice(0, n);
  const events: Event[] = comrades.map((q, i) => {
    q.x = p.x + 2;
    q.z = p.z + i * 0.5;
    return { id: 1000 + i, tick: g.tick, type: "death", actor: q.id } as Event;
  });
  observeMorale(g, events);
};

it("comrades falling beside a hive soldier shake him, then break him, and recruits break sooner", () => {
  const broken = (difficulty: "recruit" | "veteran") => {
    const g = scene(difficulty);
    const p = g.players.find((q) => q.team === "blue" && q.teamIndex === 3)!;
    expect(nerve(g, p)).toBe(1);
    let deaths = 0;
    while (moraleState(g, p) !== "broken" && deaths < 20) {
      deathBeside(g, p, 1);
      deaths++;
    }
    return deaths;
  };
  expect(broken("recruit")).toBeLessThan(broken("veteran"));
  const g = scene();
  const p = g.players.find((q) => q.team === "blue" && q.teamIndex === 3)!;
  deathBeside(g, p, 3);
  expect(moraleState(g, p)).toBe("shaken");
});

it("a broken soldier runs back toward his own side without firing, then rallies", () => {
  const g = scene();
  const p = g.players.find((q) => q.team === "blue" && q.teamIndex === 3)!;
  // Out in the open, well forward of his own side.
  p.x += 40;
  deathBeside(g, p, 8);
  expect(moraleState(g, p)).toBe("broken");
  const home = g.map.spawn.blue,
    before = Math.hypot(p.x - home.x, p.z - home.z);
  // Six seconds: his way home goes round the town hall, not through it.
  for (let i = 0; i < 180; i++) {
    const c = botCommand(g, p);
    expect(c.fire).toBe(false);
    g.step(idle());
  }
  expect(Math.hypot(p.x - home.x, p.z - home.z)).toBeLessThan(before);
  while (g.tick < 400) g.step(idle());
  expect(nerve(g, p)).toBeGreaterThanOrEqual(moraleRules.rally);
  expect(moraleState(g, p)).not.toBe("broken");
});
