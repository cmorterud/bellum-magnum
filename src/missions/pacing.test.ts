import { describe, expect, it } from "vitest";
import { everyField } from "../battlefields";
import { WorldCollision } from "../collision-world";
import { idle } from "../command";
import { blocked } from "../map";
import { pathfind } from "../navigation";
import { Game } from "../simulation";
import "./all";
import { chargeBeatRules } from "./charge-beats";
import { chargeSetting } from "./charge";
import { bringOn, enemies, forParty } from "./crew";
import { CoopRoom } from "../coop/room";
import { coopSetup } from "../coop/protocol";
import { burning, standRules } from "./charge-stand";
import { finish, resumeOf } from "./flow";
import { paceRules, resting, stepPace } from "./pacing";
import { missionMap, missionOf, missionScript, supportsMission } from "./scripts";
import type { MissionBeat } from "./types";
import { between, deal, lot, pick } from "./variety";

const map = missionMap(everyField.find((m) => supportsMission(m) && missionOf(m) === "charge")!);
const battle = (seed = 7, humans = [0]) =>
  new Game(new WorldCollision(map), true, 14400, seed, {}, { map, humanPlayerIds: humans, humanTeam: "blue" });

describe("what differs between two goes", () => {
  it("draws the same for the same go in any order, and other things for another", () => {
    const list = ["a", "b", "c", "d", "e"],
      one = { seed: 11 };
    expect(deal(one, "x", list, 3)).toEqual(deal(one, "x", list, 3));
    expect(new Set(deal(one, "x", list)).size).toBe(5);
    const orders = new Set(Array.from({ length: 40 }, (_, seed) => deal({ seed }, "x", list).join("")));
    expect(orders.size).toBeGreaterThan(25);
    for (const letter of list) {
      const share = Array.from({ length: 1000 }, (_, seed) => pick({ seed }, "y", list)).filter((q) => q === letter).length;
      expect(share).toBeGreaterThan(140);
      expect(share).toBeLessThan(260);
    }
    // Names that are nearly the same have nothing to do with each other.
    const alike = Array.from({ length: 300 }, (_, seed) => Math.abs(lot({ seed }, "gun 1") - lot({ seed }, "gun 2")) < 0.1).filter(Boolean);
    expect(alike.length).toBeLessThan(90);
    expect(between(one, "z", 4, 6)).toBeGreaterThanOrEqual(4);
  });
  it("mans other guns and blows the wells in another order", () => {
    const guns = new Set<string>();
    for (let seed = 1; seed < 9; seed++) {
      const g = battle(seed),
        at = g.players.filter((p) => p.mountedGun !== undefined).map((p) => Math.round(p.z));
      expect(at).toHaveLength(3);
      guns.add(at.sort((a, b) => a - b).join());
    }
    expect(guns.size).toBeGreaterThan(2);
  });
});

describe("more enemies for more friends", () => {
  it("counts the players and nobody else", () => {
    const by = { recruit: 4, regular: 10, veteran: 12 };
    expect(forParty(battle(), by)).toBe(10);
    expect(forParty(battle(7, [0, 1, 2, 3]), by, 0.5)).toBe(25);
  });
});

describe("the rhythm of a mission", () => {
  /** Steps only the pace, with nobody of the enemy about. */
  const alone = () => {
    const g = battle(),
      m = g.mission!;
    for (const p of g.players) if (p.team === "red") p.hp = 0;
    g.players[0].hp = 100;
    m.stage = "wells";
    const wait = (seconds: number, beats?: MissionBeat[], each?: () => void) => {
      for (let i = 0; i < seconds * 30; i++) {
        g.tick++;
        each?.();
        stepPace(g, m, beats && { list: beats });
      }
    };
    return { g, m, wait };
  };
  it("sends nobody for a while once the party has had enough, and then goes on", () => {
    const { g, m, wait } = alone();
    wait(1);
    expect(resting(m)).toBe(false);
    for (let hit = 0; hit < 4; hit++) {
      g.players[0].hp = 100;
      wait(0.1);
      g.players[0].hp = 40;
      wait(0.1);
    }
    expect(m.pace.mood).toBe("peak");
    wait(paceRules.crest + 1);
    expect(resting(m)).toBe(true);
    wait(paceRules.rest.regular * 2 + 1);
    expect(resting(m)).toBe(false);
  });
  it("goes quiet before something happens, lets it run, and rests after it", () => {
    const { g, m, wait } = alone();
    const log: string[] = [];
    const beat = (id: string, more: Partial<MissionBeat> = {}): MissionBeat => ({
      id,
      seconds: 3,
      begin: () => void log.push(`${id} ${m.pace.mood}`),
      ...more,
    });
    const beats = [beat("one"), beat("never", { during: ["ride"] }), beat("not now", { can: () => false }), beat("no", { chance: 0 })];
    wait(paceRules.settles + 1, beats);
    expect(m.pace.mood).toBe("hush");
    expect(log).toEqual([]);
    wait(paceRules.hush, beats);
    expect(log).toEqual(["one peak"]);
    expect(g.events.filter((e) => e.type === "mission" && e.phase === "beat")).toHaveLength(1);
    wait(3, beats);
    expect(resting(m)).toBe(true);
    wait(120, beats);
    // Each comes once, and only where and when it can.
    expect(log).toEqual(["one peak"]);
  });
  it("brings the enemy's reserve on where they can walk to the wells", () => {
    const s = chargeSetting(map);
    for (let seed = 1; seed < 7; seed++) {
      const g = battle(seed),
        m = g.mission!;
      for (const p of g.players) if (p.team === "red") Object.assign(p, { hp: 0, away: true });
      missionReserve(g);
      const men = g.players.filter((p) => p.team === "red" && p.hp > 0);
      expect(men).toHaveLength(chargeBeatRules.reserve.regular);
      for (const p of men) {
        expect(blocked(p.x, p.z, 0.4, g.map)).toBe(false);
        expect(pathfind(p, { x: s.wells[0].x + 3, z: s.wells[0].z }, g.map, true).length).toBeGreaterThan(0);
        expect(m.roles[p.id].kind).toBe("hunt");
      }
    }
  });
});
function missionReserve(g: Game) {
  missionScript("charge")
    .beats!.list.find((b) => b.id === "reserve")!
    .begin(g, g.mission!);
}

describe("starting again from the last big step", () => {
  const again = (step: string, humans = [0]) =>
    new Game(
      new WorldCollision(map),
      true,
      14400,
      99,
      {},
      {
        map,
        humanPlayerIds: humans,
        humanTeam: "blue",
        missionFrom: { step, seed: 7, spent: 3000, goes: 1 },
      },
    );
  it("leaves the last step behind when they fail, and nothing when they win or fail before the first", () => {
    const m = battle().mission!;
    m.result = "failed";
    expect(resumeOf(m)).toBeUndefined();
    Object.assign(m, { step: "wells", took: 900 });
    expect(resumeOf(m)).toEqual({ step: "wells", seed: 7, spent: 900, goes: 1 });
    m.result = "won";
    expect(resumeOf(m)).toBeUndefined();
  });
  it("sets the field at each step, with the same guns as before", () => {
    const before = battle(7).mission!;
    for (const step of missionScript("charge").steps!) {
      const g = again(step.id, [0, 1]),
        m = g.mission!;
      expect(m.stage).toBe(step.id === "guns" ? "split" : step.id.replace("-2", ""));
      expect(m.seed).toBe(before.seed);
      for (let i = 0; i < 60; i++) g.stepPlayers(new Map([0, 1].map((id) => [id, idle()])));
      expect(m.result).toBeUndefined();
      for (const p of g.players.slice(0, 2)) {
        expect(p.hp).toBeGreaterThan(0);
        expect(p.horse).toBeDefined();
        expect(blocked(p.x, p.z, 0.4, g.map)).toBe(false);
      }
      expect(m.goals.some((q) => q.open && !q.done)).toBe(true);
      // The time of the go before counts.
      finish(g, m, "won", "");
      expect(m.took).toBeGreaterThan(3000);
    }
  });
  it("a room and a battle on a worker start from the same step", () => {
    const from = { step: "wells", seed: 7, spent: 3000, goes: 2 };
    const room = new CoopRoom(
      ["rifleman", "rifleman"],
      907,
      { ...coopSetup("beersheba", false, false), mode: "mission" as const },
      map,
      0,
      0.5,
      1,
      42,
      from,
    );
    for (let i = 0; i < 20; i++) room.step(1000 + i * 17);
    const seen = structuredClone(room.snapshot()).mission!;
    expect(seen).toMatchObject({ step: "wells", stage: "wells", seed: 7, before: { spent: 3000, goes: 2 } });
  });
});

describe("the last stand at the wells", () => {
  const begun = () => {
    const g = new Game(
      new WorldCollision(map),
      true,
      14400,
      99,
      {},
      {
        map,
        humanPlayerIds: [0],
        humanTeam: "blue",
        missionFrom: { step: "stand-2", seed: 7, spent: 0, goes: 1 },
      },
    );
    // Nobody can hurt him, so that only the wells decide it.
    const run = (seconds: number, until = () => false) => {
      for (let i = 0; i < seconds * 30 && !g.mission!.result && !until(); i++) {
        g.players[0].hp = 100;
        g.players[0].protectedUntil = g.tick + 60;
        g.stepPlayers(new Map([[0, idle()]]));
      }
    };
    return { g, m: g.mission!, run };
  };
  const lit = (m: ReturnType<typeof begun>["m"]) => burning(m) !== undefined;
  it("lights a well nobody keeps, and loses it unless the fuse is cut", () => {
    const { g, m, run } = begun();
    const man = (seconds: number) => {
      const w = m.goals.find((q) => q.open && !q.reach)!;
      const p = bringOn(g, m, { x: w.x - 2.4, y: w.y, z: w.z }, { kind: "storm", goal: { x: w.x - 2.4, y: w.y, z: w.z } })!;
      run(seconds, () => {
        p.hp = 100;
        return lit(m);
      });
    };
    man(8);
    expect(lit(m)).toBe(true);
    const goal = m.goals.find((q) => q.open && q.reach > 0)!;
    expect(goal.mark).toBe("CUT THE FUSE");
    goal.done = true;
    missionScript("charge").done(g, m, goal, g.players[0]);
    expect(lit(m)).toBe(false);
    expect(goal).toMatchObject({ open: true, done: false, reach: 0, mark: "HOLD" });
    man(8);
    expect(lit(m)).toBe(true);
    run(30);
    expect(m.result).toBe("failed");
    expect(resumeOf(m)?.step).toBe("stand-2");
  });
  it("is won when the column comes, and then they run", () => {
    const { g, m, run } = begun();
    run(10);
    expect(enemies(g).filter((p) => p.hp > 0).length).toBeGreaterThan(2);
    m.since = g.tick - standRules.seconds.regular * 30;
    run(1);
    expect(m.result).toBe("won");
    for (const p of enemies(g)) if (p.hp > 0) expect(m.roles[p.id].kind).toBe("run");
  });
});

describe("a stranger who comes in part of the way through", () => {
  const room = (from?: string) =>
    new CoopRoom(
      ["rifleman"],
      907,
      { ...coopSetup("beersheba", false, false), mode: "mission" as const },
      map,
      0,
      0.5,
      0,
      42,
      from ? { step: from, seed: 7, spent: 0, goes: 1 } : undefined,
    );
  const run = (r: CoopRoom, seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) r.step(1000 + i * 17);
  };
  it.each([
    ["during the ride", undefined, 40],
    ["at the guns", "guns", 2],
    ["at the wells", "wells", 2],
  ])("is on his feet or his horse beside the others %s", (_when, from, seconds) => {
    const r = room(from);
    run(r, seconds);
    const stage = r.game.mission!.stage;
    r.join(2, "rifleman");
    run(r, 1);
    const [first, second] = [0, 2].map((id) => r.game.players[id]);
    expect(r.game.mission!.stage).toBe(stage);
    expect(second.away).toBeFalsy();
    expect(second.hp).toBeGreaterThan(0);
    expect(Math.hypot(first.x - second.x, first.z - second.z)).toBeLessThan(25);
    expect(second.horse).toBeDefined();
    expect(second.hp).toBe(100);
  });
});
