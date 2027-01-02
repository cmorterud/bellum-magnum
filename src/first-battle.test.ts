import { describe, expect, it } from "vitest";
import { angleDelta } from "./awareness";
import { firstStepHTML } from "./app/first-battle-view";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { freshControls } from "./controls";
import { FirstBattle, firstBattleRules } from "./first-battle";
import { battlefields } from "./battlefields";
import { inputNames } from "./input-names";
import { groundHeight } from "./map";
import { facingYaw } from "./match-intro";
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

describe("what a newcomer is told to do next", () => {
  it("teaches walking, then the wait for the whistle, then the way to the nearest flag", () => {
    const { g, help, p } = battle();
    expect(help.step(g)).toEqual({ do: "move" });
    p.x -= firstBattleRules.walked + 1;
    expect(help.step(g)).toMatchObject({ do: "wait" });
    expect(help.goal).toBeUndefined();
    g.tick = g.offensive!.zeroHour!.at;
    const step = help.step(g);
    expect(step).toMatchObject({ do: "go", defend: false });
    expect(help.goal).toBe(step);
    expect(firstStepHTML(step, freshControls())).toMatch(/^TAKE FLAG <b>[GHI]<\/b> · \d+ m <kbd>Shift<\/kbd> RUN$/);
  });

  it("teaches a phone's player to look round, and the way out from against a wall", () => {
    const { g, help, p } = battle();
    help.begin(true, true);
    g.tick = g.offensive!.zeroHour!.at;
    help.step(g);
    p.x -= firstBattleRules.walked + 1;
    expect(help.step(g)).toEqual({ do: "look" });
    expect(help.goal).toMatchObject({ defend: false });
    p.yaw += 0.4;
    help.step(g);
    p.yaw -= 0.4;
    expect(help.step(g)).toMatchObject({ do: "go" });
    // Pushing on and getting nowhere.
    const push = (ticks: number, metres = 0) => {
      let step = help.step(g);
      for (let t = 0; t < ticks; t++, g.tick++) {
        p.x -= metres;
        step = help.step(g);
      }
      return step;
    };
    p.command = { ...idle(), z: 1 };
    expect(push(60, 0.1)).toMatchObject({ do: "go" });
    expect(push(60)).toEqual({ do: "turn", again: false });
    expect(push(200, 0.1)).toMatchObject({ do: "go" });
    expect(push(60)).toEqual({ do: "turn", again: true });
    expect(firstStepHTML({ do: "turn", again: true }, freshControls())).toBe("STUCK? TRY <kbd>AUTO MOVE</kbd>");
    // The first time, but for long.
    help.begin(true, true);
    help.step(g);
    p.yaw += 1;
    p.x -= firstBattleRules.walked + 1;
    expect(push(60)).toEqual({ do: "turn", again: false });
    expect(push(200)).toEqual({ do: "turn", again: true });
    // Standing still is no wall, and a mouse needs none of this.
    p.command = idle();
    expect(push(200)).toMatchObject({ do: "go" });
    help.begin(true);
    help.step(g);
    p.x -= firstBattleRules.walked + 1;
    p.command = { ...idle(), z: 1 };
    expect(push(60)).toMatchObject({ do: "go" });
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
    expect(help.fought).toBe(false);
    help.event(g, { id: 2, tick: 2, type: "death", actor: foe.id, killer: p.id });
    expect(help.fought).toBe(true);
  });

  it("takes a phone's player through his first shot one thing at a time", () => {
    const { g, help, p } = battle();
    help.begin(true, true);
    help.step(g);
    p.yaw += 1;
    p.x -= 8;
    const foe = g.players.find((q) => q.team !== p.team)!;
    g.collision.ray = () => 1;
    const to = p.yaw + 0.2;
    Object.assign(foe, { hp: 100, x: p.x + 20 * Math.sin(to), z: p.z - 20 * Math.cos(to), y: p.y });
    p.pitch = 0;
    expect(help.step(g)).toEqual({ do: "shoot", next: "aim" });
    p.command = { ...idle(), aim: true };
    expect(help.step(g)).toEqual({ do: "shoot", next: "onto" });
    p.yaw = to;
    expect(help.step(g)).toEqual({ do: "shoot", next: "fire" });
    // A small shake of the thumb doesn't send him back a step; over the enemy's head does.
    p.yaw = to + 0.012;
    expect(help.step(g)).toEqual({ do: "shoot", next: "fire" });
    p.pitch = 0.1;
    expect(help.step(g)).toEqual({ do: "shoot", next: "onto" });
    expect(help.teachingShot).toBe(true);
    // Gone behind something: nobody is told to shoot at it.
    p.pitch = 0;
    g.collision.ray = () => 0;
    g.tick += firstBattleRules.shotHoldTicks;
    expect(help.step(g)?.do).not.toBe("shoot");
    expect(help.teachingShot).toBe(false);
    // The words, and a computer's stay as they were.
    const words = (next: "aim" | "onto" | "fire") => firstStepHTML({ do: "shoot", next }, freshControls());
    expect(words("aim")).toBe("ENEMY! <kbd>RMB</kbd> AIM <kbd>LMB</kbd> SHOOT");
    const names = { keys: new Map(), fire: "FIRE", aim: "AIM", pause: "", call: "", ownGun: "", again: "", look: "RIGHT THUMB" };
    inputNames.pad = inputNames.touch = names;
    try {
      expect([words("aim"), words("onto"), words("fire")]).toEqual([
        "ENEMY! TAP <kbd>AIM</kbd>",
        "<kbd>RIGHT THUMB</kbd> AIM AT HIM",
        "NOW TAP <kbd>FIRE</kbd>",
      ]);
    } finally {
      inputNames.pad = inputNames.touch = undefined;
    }
  });

  it("tells him of his mask as gas comes near, in place of the way to a flag", () => {
    const { g, help, p } = battle();
    help.step(g);
    p.x -= 8;
    g.tick = g.offensive!.zeroHour!.at;
    const flag = help.step(g);
    const gas = (x: number) =>
      (g.gas.clouds = [
        { id: 1, team: "blue", actor: 1, x: p.x - x, z: p.z, heading: 0, scatter: 0, landAt: g.tick - 300, endsAt: g.tick + 900 },
      ]);
    gas(30);
    expect(help.step(g)).toEqual(flag);
    gas(12);
    const near = help.step(g);
    expect(near).toEqual({ do: "mask", inside: false });
    expect(firstStepHTML(near, freshControls())).toBe("GAS NEAR! <kbd>M</kbd> PUT ON MASK");
    // His flag stays marked in the world.
    expect(help.goal).toEqual(flag);
    gas(1);
    expect(firstStepHTML(help.step(g), freshControls())).toBe("YOU ARE IN GAS! <kbd>M</kbd> PUT ON MASK");
    p.gasMask = { worn: true, since: g.tick, from: 0 };
    expect(help.step(g)).toEqual(flag);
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
    // Not at once, where a flag falls in seconds.
    expect(help.plain(g)).toBe(true);
    g.tick += firstBattleRules.plainLeastTicks;
    expect(help.plain(g)).toBe(false);
    help.event(g, taken);
    p.x += 40;
    expect(help.step(g)).toMatchObject({ do: "go" });
    g.tick += firstBattleRules.leastTicks;
    expect(help.step(g)).toBeUndefined();
    expect(help.goal).toBeUndefined();
  });
  it("starts him on Railhead looking at the flag he is sent to, with nothing in his way", () => {
    const map = battlefields.find((m) => m.id === "railhead")!;
    for (const humanTeam of ["blue", "red"] as const) {
      const g = new Game(new WorldCollision(map), true, 9000, 5, undefined, { map, teamSize: 6, humanTeam }),
        p = g.localPlayer,
        help = new FirstBattle();
      help.begin(true);
      const yaw = facingYaw(g, p.team, p);
      help.step(g);
      for (let walked = 0; walked <= firstBattleRules.walked; walked++) {
        p.x += Math.sin(yaw);
        p.z -= Math.cos(yaw);
        help.step(g);
      }
      expect(help.goal?.flag.id).toBe(humanTeam === "blue" ? "E" : "A");
      const { flag } = help.goal!,
        start = g.map.spawn[humanTeam],
        y = groundHeight(start.x, start.z, g.map) + 1.5;
      expect(g.collision.ray({ ...start, y }, { x: flag.x, y, z: flag.z })).toBeGreaterThan(0.99);
      // Back from the dead he looks at it again.
      expect(Math.abs(angleDelta(help.lookBack(g)!, Math.atan2(flag.x - p.x, p.z - flag.z)))).toBeLessThan(0.01);
    }
  });
  it("sends him for the enemy's flag in Sawmill Valley, and is quiet while he carries it", () => {
    const map = battlefields.find((m) => m.id === "sawmill")!,
      g = new Game(new WorldCollision(map), true, 9000, 5, undefined, { map, teamSize: 6, humanTeam: "blue" }),
      p = g.localPlayer,
      help = new FirstBattle();
    help.begin(true);
    for (const q of g.players) if (q.id !== p.id) Object.assign(q, { hp: 0, respawnAt: 1e9 });
    help.step(g);
    p.x += firstBattleRules.walked + 1;
    const flag = g.ctf!.flags.find((f) => f.team === "red")!,
      step = help.step(g);
    expect(step).toMatchObject({ do: "steal", id: flag.id });
    expect(firstStepHTML(step, freshControls())).toMatch(/^TAKE THEIR FLAG <b>\w<\/b> · \d+ m /);
    expect(Math.abs(angleDelta(help.lookBack(g)!, Math.atan2(flag.home.x - p.x, p.z - flag.home.z)))).toBeLessThan(0.01);
    Object.assign(flag, { state: "carried", carrier: p.id });
    expect(help.step(g)).toBeUndefined();
  });
});
