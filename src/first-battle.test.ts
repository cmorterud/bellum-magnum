import { describe, expect, it } from "vitest";
import { firstStepHTML } from "./app/first-battle-view";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { freshControls } from "./controls";
import { FirstBattle, firstBattleRules, stillNew } from "./first-battle";
import { battlefields } from "./battlefields";
import { Game } from "./simulation";

const field = battlefields.find((m) => m.id === "spring-offensive")!;
const battle = () => {
  const g = new Game(new WorldCollision(field), true, 9000, 5, undefined, { map: field, teamSize: 4, humanTeam: "red" });
  const help = new FirstBattle();
  help.begin(true);
  // Nobody but him within sight, and he stands where he is put.
  for (const q of g.players) if (q.id !== 0) Object.assign(q, { hp: 0, respawnAt: 1e9 });
  return { g, help, p: g.localPlayer };
};
const words = (html: string) => html.replace(/<[^>]+>/g, "");

describe("what a newcomer is told to do next", () => {
  it("teaches walking, then the wait for the whistle, then the way to the nearest flag", () => {
    const { g, help, p } = battle();
    expect(help.step(g)).toEqual({ do: "move" });
    p.x -= firstBattleRules.walked + 1;
    expect(help.step(g)).toMatchObject({ do: "wait" });
    g.tick = g.offensive!.zeroHour!.at;
    const step = help.step(g);
    expect(step).toMatchObject({ do: "go", defend: false });
    expect(words(firstStepHTML(step, freshControls()))).toMatch(/^TAKE FLAG [GHI] · \d+ m Shift RUN$/);
  });

  it("says how to shoot while an enemy is in view, until he has hit one", () => {
    const { g, help, p } = battle();
    help.step(g);
    p.x -= 8;
    const foe = g.players.find((q) => q.team !== p.team)!;
    g.collision.ray = () => 1;
    Object.assign(foe, { hp: 100, x: p.x + 20 * Math.sin(p.yaw), z: p.z - 20 * Math.cos(p.yaw), y: p.y });
    expect(help.step(g)).toEqual({ do: "shoot" });
    help.event(g, { id: 1, tick: 1, type: "damage", actor: foe.id, source: p.id, amount: 40, kind: "bullet" });
    expect(help.step(g)?.do).not.toBe("shoot");
  });

  it("is quiet on the flag, shows the whole HUD after the first and leaves after the second", () => {
    const { g, help, p } = battle();
    help.step(g);
    g.tick = g.offensive!.zeroHour!.at;
    const flag = g.sectors.find((s) => s.id === "G")!;
    g.collision.ray = () => 1;
    Object.assign(p, { x: flag.x, z: flag.z, y: flag.y ?? 0 });
    // Down to the ground at the flag.
    g.commandOverride = () => idle();
    g.step(idle());
    expect(help.plain(g)).toBe(true);
    expect(help.step(g)).toBeUndefined();
    const taken = { id: 2, tick: g.tick, type: "capture", sector: "G", team: p.team } as const;
    help.event(g, taken);
    expect(help.plain(g)).toBe(false);
    help.event(g, taken);
    p.x += 40;
    expect(help.step(g)).toBeUndefined();
  });

  it("is for someone who has yet to take a flag, in his first few battles", () => {
    expect(stillNew({ battles: 0, captures: 0 })).toBe(true);
    expect(stillNew({ battles: 1, captures: 2 })).toBe(false);
    expect(stillNew({ battles: firstBattleRules.battles, captures: 0 })).toBe(false);
  });
});
