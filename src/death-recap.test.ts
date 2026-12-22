import { expect, it } from "vitest";
import { WorldCollision } from "./collision-world";
import { CombatFeedback } from "./combat-feedback";
import { pinLabel } from "./app/killer-pin";
import { industrialMap } from "./map";
import { Game } from "./simulation";
import type { Team } from "./sim-types";
import { shownName, soldierName } from "./soldier-names";

const scene = () =>
  new Game(new WorldCollision(industrialMap), true, 6000, 1, undefined, {
    wounds: false,
    map: industrialMap,
    teamSize: 5,
    ambientArtillery: false,
  });
type Damage = (v: Game["players"][number], n: number, by: number, team: Team | null, d: object) => void;
const from = { x: 10, y: 1.65, z: 8 };
const fight = (g: Game, f: CombatFeedback) => {
  const p = g.players[0];
  Object.assign(p, { x: 0, y: 0, z: 8 });
  for (const q of g.players) q.protectedUntil = 0;
  return (actor: number, n: number, by: number, zone?: string) => {
    g.events = [];
    (g as unknown as { damage: Damage }).damage(g.players[actor], n, by, g.players[by].team, {
      kind: "bullet",
      weapon: "Gewehr 98",
      from,
      ...(zone ? { zone } : {}),
    });
    for (const e of g.events) f.event(g, e);
  };
};
const back = (g: Game, f: CombatFeedback, id: number) => {
  g.events = [];
  g.respawn(g.players[id]);
  g.players[id].protectedUntil = 0;
  for (const e of g.events) f.event(g, e);
};

it("says what the killer had left, what you did to them and who else hit you", () => {
  const g = scene(),
    f = new CombatFeedback(),
    hurt = fight(g, f);
  hurt(5, 45, 0);
  hurt(0, 30, 6);
  hurt(0, 100, 5, "head");
  const html = f.html(g, 0);
  expect(html).toContain("They had <b>55 health</b> left · you had hit them for 45");
  expect(html).toContain(`Also hit you: ${soldierName(g.players[6], g.map)} <b>30</b>`);
  expect(html).toContain("hit in the head");
  // A first meeting has no tally.
  expect(html).not.toContain("This battle");
  // Frozen at the moment of death.
  g.players[5].hp = 3;
  expect(f.html(g, 0)).toBe(html);
});

it("starts each life afresh but keeps the score between the two of you", () => {
  const g = scene(),
    f = new CombatFeedback(),
    hurt = fight(g, f);
  hurt(0, 40, 6);
  hurt(0, 100, 5);
  back(g, f, 0);
  hurt(5, 100, 0);
  back(g, f, 5);
  hurt(0, 100, 5);
  const html = f.html(g, 0);
  expect(html).toContain("you never touched them");
  expect(html).not.toContain("Also hit you");
  expect(html).toContain("This battle: killed you twice · you killed them once");
  f.reset();
  expect(f.html(g, 0)).not.toContain("death-recap");
});

it("adds nothing to a voluntary redeploy", () => {
  const g = scene(),
    f = new CombatFeedback();
  g.events = [];
  g.redeploy();
  for (const e of g.events) f.event(g, e);
  expect(f.html(g, 0)).not.toContain("death-recap");
});

it("names the people of an online battle by their seats, and only you as YOU", () => {
  const g = scene(),
    f = new CombatFeedback();
  g.localPlayerId = 5;
  g.humanPlayerIds.push(5);
  expect(shownName(g, g.players[5])).toBe("YOU");
  expect(shownName(g, g.players[0])).toBe("Player 1");
  expect(shownName(g, g.players[1])).toBe(soldierName(g.players[1], g.map));
  // The server's report can't know whose screen it is for.
  fight(g, f)(5, 100, 0);
  expect(f.html(g, 0)).toContain("<h2>Player 1</h2>");
});

it("pins only a round's own place, never one at arm's length or a shell's burst", () => {
  const g = scene();
  fight(g, new CombatFeedback())(0, 100, 5);
  const r = g.players[0].lastDeath!;
  expect(pinLabel(r, g.players[0].deaths)).toBe("Fired from here · 10 m");
  expect(pinLabel(r, g.players[0].deaths + 1)).toBeUndefined();
  expect(pinLabel({ ...r, distance: 2 }, r.life)).toBeUndefined();
  expect(pinLabel({ ...r, kind: "artillery" }, r.life)).toBeUndefined();
});
