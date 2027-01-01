import { beforeAll, describe, expect, it } from "vitest";
import { battleModes } from "./battle-modes";
import { botCommand } from "./bot-brain";
import { orderLines, mapBriefing } from "./briefings";
import { WorldCollision } from "./collision-world";
import { type Command, idle } from "./command";
import { groundHeight, type MapDefinition } from "./map";
import { planIntro } from "./match-intro";
import { objectiveVerb } from "./objective-markers";
import { OffensiveNotices, offensiveStrip } from "./offensive-hud";
import { flagStatus, teamSpawn } from "./offensive";
import { openOrder, orderSite, ordersDuration, ordersRules, ordersToWin } from "./orders";
import { ordersPrompt } from "./orders-hud";
import { siegeReports } from "./siege-guns";
import type { Event, Team } from "./sim-types";
import { Game } from "./simulation";
import { springOffensiveMap } from "./spring-offensive-map";

let map: MapDefinition;
beforeAll(() => {
  map = battleModes(springOffensiveMap).find((m) => m.id === "orders")!.map;
});
// Everyone but the men a test places is out of the way and stays there.
function battle(index = 0, won: Team[] = [], raider?: Team) {
  const g = new Game(new WorldCollision(map), true, 0, 3, undefined, { map, teamSize: 3, humanPlayerIds: [0, 1, 2, 3, 4, 5] });
  if (index) {
    g.orders = openOrder(g, index, g.tick, { ...g.orders!, won, ...(raider ? { raider } : {}) });
    for (const t of won) g.scores[t]++;
  }
  const men = (team: Team) => g.players.filter((p) => p.team === team);
  const put = (team: Team, n: number, dx = 0, dz = 0) => {
    const p = men(team)[n],
      s = g.sectors[g.orders!.flag];
    Object.assign(p, { x: s.x + dx, z: s.z + dz, vx: 0, vz: 0, hp: 100 });
    p.y = groundHeight(p.x, p.z, map);
    return p;
  };
  const seen: Event[] = [];
  const run = (ticks: number, commands: Record<number, Partial<Command>> = {}) => {
    for (let i = 0; i < ticks && g.phase === "playing"; i++) {
      g.stepPlayers(new Map(g.players.map((p) => [p.id, { ...idle(), ...commands[p.id] }])));
      seen.push(...g.events);
    }
  };
  return { g, put, run, seen, orders: () => seen.flatMap((e) => (e.type === "orders" ? [e.phase] : [])) };
}

describe("Changing Orders", () => {
  it("is laid out on Spring Offensive alone, five orders with every flag on the field", () => {
    expect(map.offensive).toBeUndefined();
    expect(map.orders!.orders.map((o) => o.kind)).toEqual(["hold", "raid", "defend", "hold", "raid"]);
    expect(ordersToWin(map)).toBe(3);
    const ids = map.sectors.map((s) => s.id);
    for (const [index, plan] of map.orders!.orders.entries())
      for (const [attacker, raider] of plan.kind === "hold"
        ? ([[null]] as const)
        : ([
            ["blue", "blue"],
            ["blue", "red"],
            ["red", "blue"],
            ["red", "red"],
          ] as const)) {
        const site = orderSite(map, { index, attacker, raider });
        expect(ids).toContain(site.flag);
        const flag = map.sectors.find((s) => s.id === site.flag)!;
        // Nobody comes back on top of the flag.
        for (const team of ["blue", "red"] as const)
          expect(Math.hypot(site.spawn[team].x - flag.x, site.spawn[team].z - flag.z), `${site.flag} ${team}`).toBeGreaterThan(25);
        if (plan.kind === "raid") {
          const gun = map.siegeGuns![map.orders!.guns[site.flag]];
          expect(Math.hypot(gun.x - flag.x, gun.z - flag.z), `gun at ${site.flag}`).toBeLessThan(8);
        }
      }
  });

  it("is won by holding the flag longest, then moves everyone to the next order after a pause", () => {
    const { g, put, run, orders } = battle();
    const flag = g.orders!.flag;
    put("blue", 0);
    Object.assign(g.sectors[flag], { owner: "blue", control: 1 });
    run(ordersRules.holdTicks + 2);
    expect(g.scores).toEqual({ blue: 1, red: 0 });
    expect(g.orders).toMatchObject({ index: 1, kind: "raid", attacker: "blue", raider: "blue", won: ["blue"] });
    expect(orders()).toEqual(["open", "won", "next"]);
    expect(flagStatus(g, flag)).toBe("locked");
    expect(flagStatus(g, g.orders!.flag)).toBe("open");
    expect(teamSpawn(g, "blue")).toBe(orderSite(map, g.orders!).spawn.blue);
    expect(g.orders!.opensAt - g.tick).toBeGreaterThan(ordersRules.pauseTicks - 5);
  });

  it("blows up the gun when the bomb is set and nobody stops it", () => {
    const { g, put, run, orders } = battle(1, ["blue"]);
    const p = put("blue", 0);
    expect(ordersPrompt(g, p, "E")).toContain("SET THE BOMB");
    run(ordersRules.layTicks + 2, { [p.id]: { interact: true } });
    expect(g.orders!.charge?.by).toBe(p.id);
    // He gets clear, and the other side never comes.
    put("blue", 0, 40, 0);
    run(ordersRules.fuseTicks + 2);
    expect(orders()).toEqual(expect.arrayContaining(["laid", "blown", "won", "next"]));
    expect(g.orders).toMatchObject({ index: 2, kind: "defend", attacker: "red" });
    const gun = g.orders!.blown[0];
    expect(gun.gun).toBe(map.orders!.guns.F);
    // The wreck is silent.
    const only = [map.siegeGuns![gun.gun]];
    expect(siegeReports(only, only[0].first * 30, p, [{ gun: 0 }])).toEqual([]);
  });

  it("lets the other side stop the bomb, and a man who lets go starts again", () => {
    const { g, put, run, orders } = battle(1, ["blue"]);
    const p = put("blue", 0);
    run(ordersRules.layTicks - 20, { [p.id]: { interact: true } });
    run(ordersRules.graceTicks + 5);
    run(30, { [p.id]: { interact: true } });
    expect(g.orders!.charge).toBeUndefined();
    run(ordersRules.layTicks, { [p.id]: { interact: true } });
    expect(g.orders!.charge).toBeDefined();
    put("blue", 0, 60, 0);
    const q = put("red", 0);
    expect(objectiveVerb(g, g.sectors[g.orders!.flag], "blue")).toBe("GUARD");
    expect(objectiveVerb(g, g.sectors[g.orders!.flag], "red")).toBe("SAVE");
    expect(ordersPrompt(g, q, "E")).toContain("STOP THE BOMB");
    run(ordersRules.pullTicks + 2, { [q.id]: { interact: true } });
    expect(g.orders!.charge).toBeUndefined();
    expect(orders()).toContain("pulled");
    expect(g.phase).toBe("playing");
  });

  it("gives a defended flag to whoever has it when time runs out", () => {
    const { g, run } = battle(2, ["blue", "blue"], "blue");
    expect(g.orders!.attacker).toBe("red");
    expect(g.sectors[g.orders!.flag].owner).toBe("blue");
    g.orders!.deadline = g.tick + 10;
    run(15);
    // Three orders won ends the match.
    expect(g).toMatchObject({ phase: "ended", winner: "blue", scores: { blue: 3, red: 0 } });
  });

  it("defends the ground by the gun just fought over, whoever won it", () => {
    for (const [won, attacker] of [
      ["blue", "red"],
      ["red", "blue"],
    ] as const) {
      const { g } = battle(2, ["blue", won], "blue");
      expect(g.orders).toMatchObject({ kind: "defend", attacker });
      expect(g.sectors[g.orders!.flag]).toMatchObject({ id: "E", owner: won });
      const gun = g.sectors.find((s) => s.id === "F")!,
        next = g.sectors[g.orders!.flag];
      expect(Math.hypot(gun.x - next.x, gun.z - next.z)).toBeLessThan(90);
    }
  });

  it("gives the second raid to the side that has not had one", () => {
    const { g } = battle(4, ["blue", "blue", "red", "red"], "blue");
    expect(g.orders).toMatchObject({ kind: "raid", attacker: "red" });
  });

  it("never runs out of time before its orders do, and holds a flag that nobody took", () => {
    const { g, run } = battle();
    expect(g.duration).toBeGreaterThanOrEqual(ordersDuration(map));
    g.orders!.deadline = g.tick;
    run(ordersRules.overtimeTicks + 5);
    expect(g.orders!.index).toBe(1);
  });

  it("tells each side its own part in plain words", () => {
    const { g } = battle(1, ["blue"]);
    const flag = g.sectors[g.orders!.flag];
    expect(objectiveVerb(g, flag, "blue")).toBe("BLOW UP");
    expect(objectiveVerb(g, flag, "red")).toBe("DEFEND");
    expect(objectiveVerb(g, g.sectors[(g.orders!.flag + 1) % g.sectors.length], "red")).toBeUndefined();
    const strip = offensiveStrip(g);
    expect(strip).toContain("ORDER 2 OF 5 · WIN 3");
    expect(strip).toContain("BLOW UP F · HEAVY HOWITZER");
    const notices = new OffensiveNotices();
    notices.event(g, { id: 0, tick: 0, type: "orders", phase: "next", index: 1, kind: "raid", flag: "F", attacker: "blue" }, 0);
    expect(notices.text(100)).toBe("ORDER WON · NOW BLOW UP F · HEAVY HOWITZER");
    expect(mapBriefing(map, 24)).toContain("Five orders, one after another. First to win three wins.");
    expect(orderLines(map, false)).toContain("Ruined village");
  });

  it("names every place the orders may send you in the intro", () => {
    const { g } = battle();
    const plan = planIntro(g, "blue");
    for (const s of map.sectors) expect(plan.stops.map((q) => q.label)).toContain(`${s.id} · ${s.name!.toUpperCase()}`);
    expect(plan.title.mode).toBe("CHANGING ORDERS");
  });

  it("sends whoever attacks in together, and nobody in waves while both sides are after the flag", () => {
    // Who has sent a wave a minute into an order, or sooner if anyone does.
    const fought = (index: number, won: Team[]) => {
      const g = new Game(new WorldCollision(map), true, 0, 5, { linkDelayTicks: 0 }, { map, humanPlayerIds: [] });
      if (index) g.orders = openOrder(g, index, g.tick, { ...g.orders!, won });
      for (const p of g.players) g.respawn(p);
      for (let i = 0; i < 60 * 30; i++) {
        g.step(botCommand(g, g.players[0]));
        for (const e of g.events) if (e.type === "wave") return e.team;
      }
      return undefined;
    };
    expect(fought(0, [])).toBeUndefined();
    expect(fought(1, ["blue"])).toBe("blue");
    expect(fought(1, ["red"])).toBe("red");
  }, 180_000);
});
