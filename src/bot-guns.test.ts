import { describe, expect, it } from "vitest";
import { gunOrder, gunRules, gunsHeld } from "./ai/guns";
import { reportSighting } from "./ai/picture";
import { artilleryRules, botCallRules, botsMayCall, requestArtillery } from "./artillery";
import { botArtilleryTarget, botGunRules, botGuns } from "./bot-guns";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { testYard, type MapDefinition } from "./map";
import { Game } from "./simulation";
import { squadOf } from "./squads";

const field: MapDefinition = {
  ...testYard,
  // Not the practice yard, where bots never call the guns.
  id: "bot-guns-field" as MapDefinition["id"],
  width: 320,
  depth: 160,
  boxes: [],
  gas: false,
  spawn: { blue: { x: -120, z: 0 }, red: { x: 120, z: 0 } },
  sectors: [
    { id: "a", name: "A", x: 0, z: 0 },
    { id: "b", name: "B", x: 90, z: 50 },
  ],
} as MapDefinition;

function battle({ map = field, humans = [] as number[], size = 12 } = {}) {
  const g = new Game(
    new WorldCollision(map),
    true,
    9000,
    7,
    { linkDelayTicks: 0 },
    { map, teamSize: size, humanPlayerIds: humans, ambientArtillery: false },
  );
  // Everyone well away from the flags and from each other.
  g.players.forEach((q, i) =>
    Object.assign(q, { x: q.team === "blue" ? -150 : 150, z: (i % size) * 12 - 66, y: 0, protectedUntil: 0, objective: -1, prone: false }),
  );
  Object.assign(g.sectors[0], { owner: "red", control: -1, contested: false });
  Object.assign(g.sectors[1], { owner: "red", control: -1, contested: false });
  g.artillery.readyAt.blue = g.artillery.readyAt.red = artilleryRules.initialDelay;
  g.tick = artilleryRules.initialDelay;
  const blue = g.players.filter((q) => q.team === "blue"),
    red = g.players.filter((q) => q.team === "red");
  const put = (list: typeof blue, x: number, z = 0) =>
    list.forEach((q, i) => Object.assign(q, { x: x + (i % 3) * 2, z: z + Math.floor(i / 3) * 2 }));
  // Blue's attack on flag A, `from` metres short of it, with `foe` red on the flag and reported.
  const attack = (from: number, foe: number, men = 6) => {
    put(blue.slice(0, men), -from);
    for (const q of blue.slice(0, men)) q.objective = 0;
    put(red.slice(0, foe), 0);
    for (const q of red.slice(0, foe)) reportSighting(g, blue[0], q);
  };
  const turn = (id: number) => {
    while (g.tick % 30 !== id % 30) g.tick++;
  };
  return { g, blue, red, put, attack, turn };
}

describe("what a side's strike is for", () => {
  it("goes onto the flag its squads are about to attack, once they are close enough to follow it in", () => {
    const { g, blue, attack } = battle();
    attack(80, 6);
    // On their way: too far off yet, and the guns wait for them.
    expect(gunOrder(g, blue[0], undefined)).toBeNull();
    expect(gunsHeld(g, "blue")).toBe(true);
    attack(45, 6);
    const order = gunOrder(g, blue[0], undefined)!;
    expect(order).toMatchObject({ kind: "shells", flag: 0 });
    expect(Math.hypot(order.at.x, order.at.z)).toBeLessThan(5);
  });

  it("does not wait for ever, nor for a flag its own side holds", () => {
    const { g, attack } = battle();
    attack(80, 6);
    g.tick = g.artillery.readyAt.blue + gunRules.holdTicks;
    expect(gunsHeld(g, "blue")).toBe(false);
    g.tick = g.artillery.readyAt.blue;
    g.sectors[0].owner = "blue";
    expect(gunsHeld(g, "blue")).toBe(false);
  });

  it("never falls on its own men, on an empty flag, or for a man or two", () => {
    const { g, blue, attack } = battle();
    attack(45, 6);
    Object.assign(blue[11], { x: -g.ai.fireMissionDanger + 2, z: 0 });
    expect(gunOrder(g, blue[0], undefined)).toBeNull();
    const empty = battle();
    empty.attack(45, 0);
    expect(gunOrder(empty.g, empty.blue[0], undefined)).toBeNull();
    const few = battle({ size: 24 });
    few.attack(45, 6, 3);
    expect(gunOrder(few.g, few.blue[0], undefined)).toBeNull();
  });

  it("lays smoke short of a thinly held flag across open ground, and shells one behind cover", () => {
    const { g, blue, attack } = battle();
    attack(50, 3);
    const order = gunOrder(g, blue[0], undefined)!;
    expect(order.kind).toBe("smoke");
    // Between the attack and the flag.
    expect(order.at.x).toBeLessThan(-8);
    expect(order.at.x).toBeGreaterThan(-25);
    // A wall half way hides most of the way in; the caller stands clear of its end.
    const wall = battle({ map: { ...field, boxes: [{ x: -16, z: 0, w: 1, d: 30, h: 4, kind: "building" }] } as MapDefinition });
    wall.attack(50, 3);
    Object.assign(wall.blue[0], { x: -30, z: 34 });
    expect(gunOrder(wall.g, wall.blue[0], undefined)?.kind).toBe("shells");
  });

  it("shells a pillbox whoever is believed in it", () => {
    const { g, blue, attack } = battle();
    attack(50, 0);
    g.ai.strongpoint = () => true;
    expect(gunOrder(g, blue[0], undefined)?.kind).toBe("shells");
  });

  it("goes onto a bunch of five when no attack is coming, not onto four", () => {
    const { g, blue, red, put, turn } = battle();
    put([blue[0]], -30);
    put(red.slice(0, 4), 20);
    turn(blue[0].id);
    expect(botArtilleryTarget(g, blue[0])).toBeNull();
    put(red.slice(0, botGunRules.bunch), 20);
    expect(botArtilleryTarget(g, blue[0])!.x).toBeGreaterThan(18);
    const c = idle();
    botGuns(g, blue[0], squadOf(g, blue[0]), c);
    expect(c.artillery).toBeDefined();
  });

  it("is kept back from a bunch while an attack is coming", () => {
    const { g, blue, red, put, attack, turn } = battle();
    attack(80, 0);
    put([blue[11]], 40, 40);
    put(red.slice(0, 5), 90, 40);
    turn(blue[11].id);
    expect(botArtilleryTarget(g, blue[11])).not.toBeNull();
    const c = idle();
    botGuns(g, blue[11], squadOf(g, blue[11]), c);
    expect(c.artillery).toBeUndefined();
  });
});

describe("bots beside a player", () => {
  it.each(["blue", "red"] as const)("leave %s's guns to him until they have lain unused for 45 seconds", (team) => {
    const human = team === "blue" ? 0 : 12;
    const { g, blue, red, put } = battle({ humans: [human] });
    const own = team === "blue" ? blue : red,
      foe = team === "blue" ? red : blue;
    put([own[1]], -30);
    put(foe.slice(0, 5), 20);
    const ready = g.artillery.readyAt[team];
    for (const hp of [100, 0]) {
      own[0].hp = hp;
      g.tick = ready + botCallRules.idle - 1;
      expect(botsMayCall(g, team)).toBe(false);
      expect(requestArtillery(g, own[1], foe[0])).toBe(false);
      g.tick = ready + botCallRules.idle;
      expect(botsMayCall(g, team)).toBe(true);
    }
    // Not while he looks through his glasses or has the map open.
    own[0].command.observing = true;
    expect(botsMayCall(g, team)).toBe(false);
    own[0].command.observing = false;
    own[0].command.planning = true;
    expect(botsMayCall(g, team)).toBe(false);
    own[0].command.planning = undefined;
    expect(requestArtillery(g, own[1], foe[0])).toBe(true);
    // And then he has the next minute's charge to himself again.
    g.tick = g.artillery.readyAt[team];
    expect(botsMayCall(g, team)).toBe(false);
    // The other side's bots never wait.
    expect(botsMayCall(g, team === "blue" ? "red" : "blue")).toBe(true);
  });

  it("never call shells down on him", () => {
    const { g, blue, red, put, turn } = battle({ humans: [0] });
    put([blue[1]], -30);
    put(red.slice(0, 5), 20);
    g.tick = g.artillery.readyAt.blue + botCallRules.idle;
    turn(blue[1].id);
    expect(botArtilleryTarget(g, blue[1])).not.toBeNull();
    put([blue[0]], 10);
    expect(botArtilleryTarget(g, blue[1])).toBeNull();
  });
});
