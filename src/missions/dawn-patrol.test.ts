import { describe, expect, it } from "vitest";
import { WorldCollision } from "../collision-world";
import { idle, type Command } from "../command";
import { coopSetup } from "../coop/protocol";
import { CoopRoom } from "../coop/room";
import { cloudDepth, cloudsOf, inCloud, nearestCloud } from "../flight/clouds";
import { aerodrome, foeField, landHeight, parkedAt, petrol, tunnelAt } from "../flight/land";
import { fly, handling, toward, type Flying } from "../flight/model";
import { aboard, gunnerEye, ringMuzzle } from "../flight/ring-gun";
import { flandersSkyMap } from "../flight-map";
import type { Difficulty } from "../sim-types";
import { Game } from "../simulation";
import { bombField, parkedLeft, shotField } from "./dawn/airfield";
import { aceHp, isAce, type Ace } from "./dawn/ace";
import { crewBySelf } from "./dawn/by-self";
import { callScouts, flyFoes, groundFire, shaken } from "./dawn/foes";
import { hurt, lead } from "./dawn/planes";
import { patrolRules } from "./dawn/rules";
import { carAt, wagonsLeft } from "./dawn/state";
import { bombFall } from "./dawn/targets";
import "./all";
import { missionMap, missionScript } from "./scripts";

const field = missionMap(flandersSkyMap);
/** Seeds whose flight has the train for its second job, with the red triplane leading the enemy, and the airfield. */
const trainFlight = 3,
  fieldFlight = 7;
function patrol(humans: number[] = [0], difficulty: Difficulty = "regular", seed = trainFlight, stepTicks: 0.5 | 1 = 1, attempt = 0) {
  const g = new Game(
    new WorldCollision(field),
    true,
    60 * 60 * 30,
    seed,
    { difficulty },
    {
      map: field,
      humanPlayerIds: humans,
      teamSize: 2,
      stepTicks,
      attempt,
    },
  );
  return g;
}
const air = (g: Game) => g.mission!.air!;
const seatsOf = (g: Game) => air(g).crews[0];
const own = (g: Game) => g.mission!.planes!.find((p) => p.side === "ours")!;
/** A pilot who flies like the scripted one, beside whoever has the gun. */
const byItself = (g: Game, id: number): Command => crewBySelf(g, g.players[id]) ?? idle();

describe("flying", () => {
  const up = (): Flying => ({ x: 0, y: 300, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 45, throttle: 1 });
  it("comes round to where the pilot looks, banking into the turn, and levels out", () => {
    const p = up();
    let most = 0;
    for (let i = 0; i < 180; i++) {
      fly(p, { yaw: 1.5, pitch: 0 }, handling.brisfit, 0, 1 / 30);
      most = Math.max(most, p.roll);
    }
    expect(p.yaw).toBeCloseTo(1.5, 1);
    expect(most).toBeGreaterThan(0.7);
    expect(Math.abs(p.roll)).toBeLessThan(0.1);
  });
  it("runs along the grass, lifts off, and can be set down again gently", () => {
    const p: Flying = { x: 0, y: 1.75, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, throttle: 1, ground: true };
    for (let i = 0; i < 300; i++) expect(fly(p, { yaw: 0, pitch: 0.2 }, handling.brisfit, 0, 1 / 30)).toBeUndefined();
    expect(p.y).toBeGreaterThan(15);
    p.throttle = 0;
    for (let i = 0; i < 1500 && !(p.ground && p.speed < 1); i++)
      expect(fly(p, { yaw: 0, pitch: p.y > 8 ? -0.15 : -0.03 }, handling.brisfit, 0, 1 / 30)).toBeUndefined();
    expect(p.ground).toBe(true);
    expect(p.speed).toBeLessThan(1);
  });
  it("falls off when she is too slow, and breaks when she is flown into the ground", () => {
    const p = { ...up(), throttle: 0, speed: 24 };
    for (let i = 0; i < 90; i++) fly(p, { yaw: 0, pitch: 0.6 }, handling.brisfit, 0, 1 / 30);
    expect(p.pitch).toBeLessThan(0.45);
    expect(fly({ ...up(), y: 2, pitch: -0.8 }, { yaw: 0, pitch: -0.8 }, handling.brisfit, 0, 1 / 30)).toBe("crash");
  });
});

describe("Dawn Patrol", () => {
  it("starts on the grass with a crew of two, and a scripted observer for a player alone", () => {
    const g = patrol();
    g.step(idle());
    expect(seatsOf(g).pilot).toBe(0);
    expect(g.mission!.crewmen?.[0]).toBe(seatsOf(g).gunner);
    expect(own(g).y).toBeCloseTo(aerodrome.y + 1.75, 1);
    expect(landHeight(aerodrome.x, aerodrome.z)).toBeCloseTo(aerodrome.y, 3);
  });
  it.each(["recruit", "regular"] as const)(
    "can be flown from take-off to landing on %s",
    (difficulty) => {
      const g = patrol([0], difficulty);
      for (let i = 0; i < 17 * 60 * 30 && !g.mission!.result; i++) g.step(byItself(g, 0));
      const m = g.mission!;
      expect(m.result, m.reason).toBe("won");
    },
    60_000,
  );
  it("seats two players, and lets them change over once both have asked", () => {
    const g = patrol([0, 1]);
    const step = (c: Partial<Record<number, Partial<Command>>> = {}) =>
      g.stepPlayers(new Map([0, 1].map((id) => [id, { ...idle(), ...c[id] }])));
    step();
    expect(g.mission!.crewmen).toBeUndefined();
    expect([seatsOf(g).pilot, seatsOf(g).gunner]).toEqual([0, 1]);
    step({ 0: { equip: "primary" } });
    expect(seatsOf(g).swap).toBeUndefined();
    step({ 1: { equip: "primary" } });
    expect(seatsOf(g).swap?.by).toBe(1);
    expect(seatsOf(g).pilot).toBe(0);
    step({ 0: { equip: "sidearm" } });
    expect([seatsOf(g).pilot, seatsOf(g).gunner]).toEqual([1, 0]);
  });
  it("gives a player alone the other seat at once", () => {
    const g = patrol();
    g.step(idle());
    g.step({ ...idle(), equip: "sidearm" });
    expect(seatsOf(g).gunner).toBe(0);
    expect(g.mission!.crewmen?.[0]).toBe(seatsOf(g).pilot);
  });
  it("carries both seats evenly at sixty steps a second", () => {
    const g = patrol([0, 1], "recruit", 7, 0.5);
    const fly = () => g.stepPlayers(new Map([0, 1].map((id) => [id, byItself(g, id)])));
    while (g.tick < 700) fly();
    const seat = () => ({ ...g.players[1] });
    let was = seat();
    const strides: number[] = [];
    for (let i = 0; i < 12; i++) {
      fly();
      const now = seat();
      strides.push(Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z));
      was = now;
    }
    expect(Math.min(...strides)).toBeGreaterThan(0.4);
    expect(Math.max(...strides) / Math.min(...strides)).toBeLessThan(1.25);
  });
  it("goes on with a scripted man in the seat of a player who has gone", () => {
    const g = patrol([0, 1], "regular", 7, 0.5);
    for (let i = 0; i < 40; i++) g.stepPlayers(new Map([0, 1].map((id) => [id, byItself(g, id)])));
    Object.assign(g, { humanPlayerIds: [1] });
    for (let i = 0; i < 1000; i++) g.stepPlayers(new Map([[1, byItself(g, 1)]]));
    expect(g.mission!.crewmen?.[0]).toBe(0);
    expect(seatsOf(g).ground).toBe(false);
  });
  it("drops a bomb where the mark said it would fall", () => {
    const g = patrol();
    while (g.tick < 900) g.step(byItself(g, 0));
    const at = bombFall(own(g));
    g.step({ ...byItself(g, 0), grenade: true });
    expect(air(g).falling).toHaveLength(1);
    let last = { ...air(g).falling[0] };
    while (air(g).falling.length) {
      last = { ...air(g).falling[0] };
      g.step(byItself(g, 0));
    }
    expect(Math.hypot(last.x - at.x, last.z - at.z)).toBeLessThan(8);
  });
  it("sends up another machine when one is lost, and fails when there are none", () => {
    const g = patrol([0], "veteran");
    while (g.tick < 400) g.step(byItself(g, 0));
    const spares = air(g).spares;
    const wreck = () => {
      seatsOf(g).hp = -1;
      for (let i = 0; i < 400 && seatsOf(g).hp < 50 && !g.mission!.result; i++) g.step(byItself(g, 0));
    };
    wreck();
    expect(air(g).spares).toBe(spares - 1);
    expect(seatsOf(g).hp).toBeGreaterThan(50);
    air(g).spares = 0;
    wreck();
    expect(g.mission!.result).toBe("failed");
  });
});

describe("the rear gun", () => {
  // A scout sits behind her while the second player, whose screen is `lag` ticks
  // late, keeps the sight on where he sees it. A picture of the pilot kept for
  // that lag used to stand right behind the seat and stop every round, and those
  // going up were dropped at the height where a ground battle has no more use for them.
  const shootAt = (lag: number) => {
    const setup = { ...coopSetup("flanders-sky", false, false), mode: "mission" as const },
      room = new CoopRoom(["rifleman", "marksman"], 907, setup, field, 0, 0.5),
      g = room.game,
      seen: { own: ReturnType<typeof own>; scout: { x: number; y: number; z: number; vx: number; vy: number; vz: number } }[] = [];
    let now = 0,
      shots = 0,
      hits = 0,
      astray = 0,
      behind = 0;
    for (let i = 1; i < 2 * 1000; i++) {
      const she = own(g),
        a = seatsOf(g);
      a.hp = 100;
      if (g.tick < 600) behind = she.yaw;
      const at = { x: she.x - Math.sin(behind) * 110, y: she.y + 12, z: she.z + Math.cos(behind) * 110 };
      let scout = g.mission!.planes!.find((p) => p.id === 90);
      if (g.tick >= 600 && !scout)
        g.mission!.planes!.push((scout = { ...structuredClone(she), id: 90, side: "theirs", kind: "albatros", hp: 1000 }));
      if (scout) {
        if (g.tick > 620) hits += Math.round((1000 - (scout.hp ?? 0)) / patrolRules.lewis.damage);
        Object.assign(scout, at, { yaw: she.yaw, vx: she.vx, vy: she.vy, vz: she.vz, hp: 1000 });
      }
      seen.push({ own: structuredClone(she), scout: { ...at, vx: she.vx, vy: she.vy, vz: she.vz } });
      const then = seen[Math.max(0, seen.length - 1 - lag * 2)],
        eye = aboard(then.own, gunnerEye(then.own, { yaw: then.own.yaw + Math.PI, pitch: 0 })),
        from = { x: then.own.x + eye.x, y: then.own.y + eye.y, z: then.own.z + eye.z },
        way = toward(from, lead(from, then.own, then.scout));
      const flies = { ...byItself(g, a.pilot), fire: false },
        guns = { ...idle(), yaw: way.yaw, pitch: way.pitch, firstPerson: true, fire: g.tick > 620 };
      room.input(a.pilot, { type: "input", sequence: i, command: flies, view: g.tick }, now);
      room.input(a.gunner, { type: "input", sequence: i, command: guns, view: Math.max(0, g.tick - lag) }, now);
      room.step((now += 1000 / 60));
      for (const e of room.takeEvents()) {
        if (e.type !== "fire" || e.actor !== a.gunner) continue;
        shots++;
        const now = own(g),
          muzzle = ringMuzzle(now, way).from;
        astray = Math.max(astray, Math.hypot(e.from.x - now.x - muzzle.x, e.from.y - now.y - muzzle.y, e.from.z - now.z - muzzle.z));
      }
    }
    return { shots, hits, astray };
  };
  it.each([0, 5])("hits what the gunner's sight is on, %i ticks behind the room", (lag) => {
    const { shots, hits, astray } = shootAt(lag);
    expect(shots).toBeGreaterThan(50);
    expect(hits / shots).toBeGreaterThan(0.9);
    // Every round leaves the barrel.
    expect(astray).toBeLessThan(0.3);
  });
});

describe("the enemy in the air", () => {
  it.each(["recruit", "regular", "veteran"] as const)("cannot be outrun on %s", (difficulty) => {
    const g = patrol([0], difficulty);
    while (g.tick < 700) g.step(byItself(g, 0));
    const m = g.mission!;
    m.stage = "home";
    air(g).rails = false;
    m.tally.speed90 = 45;
    // Her engine doesn't catch fire this time.
    m.tally.burnt = 1;
    // Straight and flat out, with the red triplane a long way behind.
    const she = own(g),
      yaw = Math.PI / 2;
    Object.assign(she, { x: -1500, y: 400, z: 0, yaw });
    m.planes!.push({ ...structuredClone(she), id: 90, side: "theirs", kind: "triplane", hp: 1e6, x: -2020 });
    let nearest = Infinity;
    for (let i = 0; i < 45 * 30; i++) {
      seatsOf(g).hp = 100;
      g.step({ ...idle(), yaw, x: 1 });
      const foe = m.planes!.find((p) => p.id === 90)!,
        me = own(g);
      nearest = Math.min(nearest, Math.hypot(foe.x - me.x, foe.y - me.y, foe.z - me.z));
    }
    expect(nearest).toBeLessThan(140);
  });
});

describe("the squadron", () => {
  const friends = (g: Game) => g.mission!.planes!.filter((p) => p.side === "friends" && p.down === undefined);
  const till = (g: Game, stage: string, c?: () => Command) => {
    while (g.mission!.stage !== stage && g.tick < 4000) g.step(c?.() ?? byItself(g, 0));
    expect(g.mission!.stage).toBe(stage);
  };
  it("takes off six together, keeps the players in their place and lets them go past the lines", () => {
    const g = patrol();
    // He looks all over the place and holds one key: she keeps with the rest, and moves aside a little.
    let strays = 0;
    till(g, "balloons", () => {
      const yaw = own(g).yaw + Math.sin(g.tick / 40) * 2;
      if (air(g).rails && g.tick > 700) {
        const by = friends(g)[0];
        strays = Math.max(strays, Math.hypot(own(g).x - by.x, own(g).z - by.z));
      }
      return { ...idle(), yaw, x: Math.cos(yaw), z: Math.sin(yaw) };
    });
    expect(strays).toBeLessThan(75);
    expect(own(g).x).toBeGreaterThan(200);
    expect(own(g).y).toBeGreaterThan(200);
    expect(air(g).rails).toBe(false);
    expect(friends(g).length).toBeGreaterThanOrEqual(4);
  });
  it("never lets the players be shot down before they have the stick", () => {
    const g = patrol([0], "veteran");
    till(g, "cross");
    for (let i = 0; i < 300; i++) {
      seatsOf(g).hp = Math.min(seatsOf(g).hp, patrolRules.scoutHp.regular);
      g.step({ ...byItself(g, 0), fire: false });
    }
    expect(seatsOf(g).hp).toBeGreaterThan(30);
  });
  // An enemy behind one of ours, close, with the rest of the sky empty.
  const chase = () => {
    const g = patrol([0], "regular");
    till(g, "balloons");
    const m = g.mission!,
      friend = friends(g)[1];
    m.planes = m.planes!.filter((p) => p.side !== "theirs" && (p.side !== "friends" || p === friend));
    m.planes.push({ ...structuredClone(friend), id: 90, side: "theirs", kind: "albatros", hp: 60, x: friend.x - 90, prey: friend.id });
    m.tally.speed90 = 45;
    // Her engine doesn't catch fire this time.
    m.tally.burnt = 1;
    return { g, m, friend, foe: m.planes.at(-1)! };
  };
  it("loses a man nobody helps", () => {
    const { g, friend, foe } = chase();
    for (let i = 0; i < 60 * 30 && friend.down === undefined; i++) {
      foe.hp = 60;
      Object.assign(seatsOf(g), { hp: 100 });
      // The rear gunner looks the other way.
      g.players[g.mission!.crewmen![0]].ammo = 0;
      g.players[g.mission!.crewmen![0]].reserve = 0;
      g.step({ ...idle(), yaw: own(g).yaw });
    }
    expect(friend.down).toBeDefined();
    expect(friends(g)).toHaveLength(0);
  });
  it("counts him saved when the players' rounds drive the enemy off", () => {
    const { g, m, friend, foe } = chase();
    for (let i = 0; i < 40 * 30 && foe.onTail === undefined; i++) g.step({ ...idle(), yaw: own(g).yaw });
    foe.hp = 20;
    foe.onTail ??= g.tick;
    m.tally.saved = 0;
    shaken(g, m, foe);
    expect(m.tally.saved).toBe(1);
    expect(foe.prey).toBeUndefined();
    expect(friend.down).toBeUndefined();
  });
  it("lets the gunner point out a plane to the pilot", () => {
    const g = patrol([0, 1]);
    const step = (c: Partial<Command> = {}) =>
      g.stepPlayers(
        new Map([
          [0, byItself(g, 0)],
          [1, { ...idle(), ...c }],
        ]),
      );
    while (!g.mission!.planes!.some((p) => p.side === "theirs")) step();
    const foe = g.mission!.planes!.find((p) => p.side === "theirs")!;
    step({ ...toward(own(g), foe), order: true });
    expect(seatsOf(g).mark?.id).toBe(foe.id);
    g.mission!.planes = g.mission!.planes!.filter((p) => p.side !== "theirs");
    step();
    expect(seatsOf(g).mark).toBeUndefined();
  });
  it("keeps the gun on what the gunner is after while she turns, with a little drift, and goes round with her under empty sky", () => {
    const g = patrol([0, 1]);
    const step = () => g.stepPlayers(new Map([0, 1].map((id) => [id, byItself(g, id)])));
    step();
    const m = g.mission!,
      she = own(g),
      { sky } = air(g),
      gun = (look: { yaw: number; pitch: number }) => missionScript("dawn-patrol").view!.gun!(g, g.players[1], look)!;
    // High over the front in a hard turn to the right, with one enemy behind her and nothing else about.
    m.planes = [she];
    air(g).balloons = [];
    Object.assign(she, { x: 0, y: 900, z: 0, yaw: 0, turn: 0.6 / 30, vx: 0, vy: 0, vz: -45 / 30 });
    Object.assign(g.players[1], { x: 0, y: 900, z: 1.5 });
    expect(inCloud(sky, she)).toBe(false);
    const back = { yaw: Math.PI, pitch: 0.05 };
    expect(gun(back).yaw).toBeCloseTo(0.6, 5);
    m.planes.push({ ...she, id: 99, side: "theirs", kind: "albatros", x: 0, y: 900 + 1.65, z: 180, turn: 0, vz: 0 });
    // On him the turn is all but gone; well to the side of him it is all there.
    expect(Math.abs(gun(back).yaw)).toBeLessThan(0.1);
    expect(gun({ yaw: Math.PI - 0.8, pitch: 0.05 }).yaw).toBeCloseTo(0.6, 5);
    // One abeam goes by, and the gun goes with him: 45 m/s at 150 m.
    Object.assign(m.planes[1], { x: 150, z: 1.5 });
    she.turn = 0;
    expect(gun({ yaw: Math.PI / 2, pitch: 0 }).yaw).toBeGreaterThan(0.24);
    expect(gun({ yaw: Math.PI / 2, pitch: 0 }).yaw).toBeLessThan(0.31);
    // The man who flies her has no such gun.
    expect(missionScript("dawn-patrol").view!.gun!(g, g.players[0], back)).toBeUndefined();
  });
  it("holds the ground he looks at as she goes over it", () => {
    const g = patrol([0, 1]);
    g.stepPlayers(new Map([0, 1].map((id) => [id, byItself(g, id)])));
    const m = g.mission!,
      she = own(g),
      p = g.players[1],
      at = { x: 120, y: landHeight(120, 0), z: 0 },
      look = { yaw: 0, pitch: 0 };
    m.planes = [she];
    air(g).balloons = [];
    Object.assign(she, { x: 0, y: at.y + 110, z: 60, yaw: 0, turn: 0, vx: 0, vy: 0, vz: -45 / 30 });
    const way = () => toward({ x: p.x, y: p.y + 1.65, z: p.z }, at);
    Object.assign(p, { x: she.x, y: she.y, z: she.z });
    Object.assign(look, way());
    const first = look.yaw;
    // Nobody touches the mouse for two seconds.
    for (let i = 0; i < 60; i++) {
      const by = missionScript("dawn-patrol").view!.gun!(g, p, look)!;
      look.yaw += by.yaw / 30;
      look.pitch += by.pitch / 30;
      she.z = p.z += she.vz;
    }
    expect(way().yaw - first).toBeGreaterThan(0.6);
    expect(Math.abs(look.yaw - way().yaw)).toBeLessThan(0.15);
    expect(Math.abs(look.pitch - way().pitch)).toBeLessThan(0.08);
  });
  it("leaves a balloon up once her winch is smashed", () => {
    const g = patrol();
    till(g, "balloons");
    const a = air(g);
    a.balloons[1].hp -= 1;
    const { id, x, z } = a.balloons[1],
      was = a.balloons.map((b) => b.y);
    a.falling.push({ id: 99, x, y: 60, z, vx: 0, vy: 0, vz: 0 });
    for (let i = 0; i < 200; i++) g.step({ ...idle(), yaw: own(g).yaw });
    expect(a.winches[id]).toBe(0);
    expect(a.balloons[1].y - was[1]).toBeGreaterThan(a.balloons[0].y - was[0] + 3);
  });
});

describe("the running train", () => {
  const start = () => {
    const g = patrol();
    while (g.mission!.stage !== "train" && g.tick < 6000) g.step(byItself(g, 0));
    expect(g.mission!.stage).toBe("train");
    return g;
  };
  /** Nobody touches it: she goes round and round, out of harm. */
  const wait = (g: Game, ticks: number) => {
    for (let i = 0; i < ticks && g.mission!.stage === "train"; i++) {
      Object.assign(own(g), { x: -600, y: 400, z: 0 });
      seatsOf(g).hp = 100;
      g.step({ ...idle(), yaw: own(g).yaw });
    }
  };
  it("runs north on the rails, wagon behind wagon", () => {
    const g = start(),
      a = air(g),
      was = carAt(a, 7);
    wait(g, 300);
    const now = carAt(a, 7);
    expect(was.z - now.z).toBeGreaterThan(patrolRules.train.speed * 10 * 0.8);
    for (let i = 0; i < 7; i++) expect(a.line.at[i + 1] - a.line.at[i]).toBeCloseTo(patrolRules.train.length, 3);
  });
  it("leaves behind what a wreck cuts off, and the rest runs on", () => {
    const g = start(),
      a = air(g);
    a.train[4] = 0;
    wait(g, 500);
    expect(a.line.speed.slice(0, 5)).toEqual([0, 0, 0, 0, 0]);
    expect(a.line.speed[5]).toBeGreaterThanOrEqual(patrolRules.train.speed);
    for (let i = 0; i < 7; i++) expect(a.line.at[i + 1] - a.line.at[i]).toBeGreaterThan(patrolRules.train.length - 0.01);
  });
  it("sends one more when the first gets away, and flies on without the job when that does", () => {
    const g = start(),
      m = g.mission!,
      a = air(g);
    seatsOf(g).bombs = 0;
    wait(g, 6000 - g.tick + 30 * 60);
    expect(m.tally.second).toBe(1);
    expect(a.train).toHaveLength(patrolRules.train.second);
    expect(seatsOf(g).bombs).toBe(patrolRules.bombs);
    a.line.at = a.line.at.map((s) => s + tunnelAt - a.line.at[4] - 60);
    wait(g, 600);
    expect(m.stage).toBe("melee");
    expect(m.goals.find((q) => q.id === "train")).toMatchObject({ done: false, open: false });
  });
  it("is hit by a bomb let go when the ring stands on a wagon", () => {
    const g = start(),
      a = air(g),
      p = own(g),
      q = carAt(a, 3);
    Object.assign(p, { x: q.x, y: q.y + 110, z: q.z + 200, vx: Math.sin(q.yaw) * 1.5, vy: 0, vz: -Math.cos(q.yaw) * 1.5 });
    // Slid along till the ring is on it.
    for (let i = 0; i < 20; i++) {
      const at = bombFall(p, a);
      p.x += q.x - at.x;
      p.z += q.z - at.z;
    }
    a.falling.push({ id: 5, x: p.x, y: p.y - 1.4, z: p.z, vx: p.vx * 30, vy: 0, vz: p.vz * 30 });
    wait(g, 190);
    expect(a.train[3]).toBe(0);
    expect(wagonsLeft(a)).toBeLessThan(6);
  });
});

describe("the enemy airfield", () => {
  const start = (humans = [0], difficulty: Difficulty = "regular") => {
    const g = patrol(humans, difficulty, fieldFlight),
      m = g.mission!;
    while (g.tick < 700) step(g);
    // The balloons go at once.
    for (const b of air(g).balloons) b.burnt = g.tick;
    m.tally.scouted = m.tally.raided = 1;
    air(g).rails = false;
    for (let i = 0; i < 900 && m.stage !== "field"; i++) step(g);
    expect(m.stage).toBe("field");
    return g;
  };
  const step = (g: Game) => {
    g.stepPlayers(new Map(g.humanPlayerIds.map((id) => [id, byItself(g, id)])));
  };
  /** Nobody touches it: they keep away, out of harm. */
  const wait = (g: Game, ticks: number, at = { x: -900, z: 0 }) => {
    for (let i = 0; i < ticks && g.mission!.stage === "field"; i++) {
      Object.assign(own(g), { ...at, y: 400 });
      seatsOf(g).hp = 100;
      g.step({ ...idle(), yaw: own(g).yaw });
    }
  };
  it("is the other job, with no train that morning", () => {
    const g = start();
    expect(air(g).train).toHaveLength(0);
    expect(parkedLeft(air(g))).toBe(patrolRules.field.planes);
    expect(g.mission!.goals.map((q) => q.id)).toEqual(["balloons", "field", "dogfight", "home"]);
    expect(g.mission!.goals[1].open).toBe(true);
  });
  it("sleeps till somebody comes near, then sends them up one after another", () => {
    const g = start(),
      a = air(g);
    wait(g, 900);
    expect(g.mission!.tally.alarm).toBeUndefined();
    expect(parkedLeft(a)).toBe(8);
    wait(g, patrolRules.field.wakes + patrolRules.field.scramble.regular + 20, { x: foeField.x - 500, z: foeField.z });
    expect(parkedLeft(a)).toBe(6);
    expect(g.mission!.tally.away).toBe(2);
    // The first of them is off the grass, and nobody has run into the ground.
    const up = g.mission!.planes!.filter((p) => p.side === "theirs" && p.down === undefined);
    expect(up.some((p) => p.y > foeField.y + 20)).toBe(true);
  });
  it("burns what stands under a bomb, and most of a row with the petrol", () => {
    const g = start(),
      a = air(g);
    bombField(g, g.mission!, parkedAt(0));
    expect(a.parked[0]).toBe(0);
    expect(parkedLeft(a)).toBeLessThanOrEqual(7);
    const left = parkedLeft(a);
    bombField(g, g.mission!, petrol);
    expect(a.petrol).toBe(0);
    expect(parkedLeft(a)).toBeLessThan(left);
    expect(g.mission!.tally.burned).toBe(8 - parkedLeft(a));
  });
  it("can be shot up with the guns", () => {
    const g = start(),
      a = air(g);
    for (let i = 0; i < 40 && a.parked[3] > 0; i++) expect(shotField(g, g.mission!, parkedAt(3))).toBe(true);
    expect(a.parked[3]).toBe(0);
    expect(shotField(g, g.mission!, { x: foeField.x - 150, y: 0, z: foeField.z })).toBe(false);
  });
  it("leaves those that burned out of the dogfight, and is no loss of the flight when they all get away", () => {
    const met = (burn: number) => {
      const g = start(),
        m = g.mission!,
        a = air(g);
      for (let i = 0; i < burn; i++) bombField(g, m, parkedAt(i));
      const burned = m.tally.burned ?? 0;
      a.parked = a.parked.map(() => 0);
      m.tally.alarm ??= g.tick;
      if (!burn) m.tally.away = 8;
      step(g);
      expect(m.stage).toBe("melee");
      expect(m.result).toBeUndefined();
      expect(m.goals.find((q) => q.id === "field")!.done).toBe(burned >= 4);
      return m.tally.fightNeed;
    };
    expect(met(8)).toBeLessThan(met(0));
  });
  it("has more on the grass for two crews", () => {
    const g = start([0, 1, 2]);
    expect(parkedLeft(air(g))).toBe(patrolRules.field.planes + patrolRules.pair.parked);
  });
  it("can be flown to the end by a scripted crew", () => {
    const g = patrol([0], "recruit", fieldFlight);
    for (let i = 0; i < 17 * 60 * 30 && !g.mission!.result; i++) g.step(byItself(g, 0));
    expect(g.mission!.result).toBe("won");
    expect(g.mission!.tally.burned).toBeGreaterThan(0);
  }, 30_000);
});

describe("the big dogfight", () => {
  const start = (difficulty: Difficulty = "regular") => {
    const g = patrol([0], difficulty);
    while (g.mission!.stage !== "train" && g.tick < 6000) g.step(byItself(g, 0));
    // The train goes up at once.
    g.mission!.tally.away = 0;
    air(g).train = air(g).train.map(() => 0);
    g.step(byItself(g, 0));
    expect(g.mission!.stage).toBe("melee");
    return g;
  };
  it.each(["recruit", "veteran"] as const)(
    "sends few of them at the players, and lets few be deadly to a friend, on %s",
    (difficulty) => {
      const g = start(difficulty),
        m = g.mission!,
        up = (side: string) => m.planes!.filter((p) => p.side === side && p.down === undefined);
      expect(up("theirs").length).toBeGreaterThanOrEqual(13);
      let at = 0,
        deadly = 0;
      while (m.stage === "melee" && g.tick < 12000) {
        seatsOf(g).hp = 100;
        g.step(byItself(g, 0));
        at = Math.max(at, up("theirs").filter((p) => !isAce(p) && m.tally[`for${p.id}`]).length);
        deadly = Math.max(deadly, up("theirs").filter((p) => p.onTail !== undefined).length);
      }
      expect(at).toBeGreaterThan(0);
      expect(at).toBeLessThanOrEqual(patrolRules.onPlayers[difficulty]);
      expect(deadly).toBeGreaterThan(0);
      expect(deadly).toBeLessThanOrEqual(patrolRules.deadly[difficulty]);
      // Then home, with only the triplane still after them.
      expect(m.stage).toBe("home");
      for (let i = 0; i < 1300 && !m.result; i++) {
        seatsOf(g).hp = 100;
        g.step({ ...idle(), yaw: -Math.PI / 2, pitch: 0.1 });
      }
      expect(up("theirs").every((p) => p.kind === "triplane")).toBe(true);
    },
    30_000,
  );
  it("ends by itself for a crew that hits nothing", () => {
    const g = start();
    for (let i = 0; i < (patrolRules.fightSeconds + 5) * 30 && g.mission!.stage === "melee"; i++) {
      seatsOf(g).hp = 100;
      const spare = g.players[g.mission!.crewmen![0]];
      spare.ammo = spare.reserve = 0;
      g.step({ ...idle(), yaw: g.tick / 90 });
    }
    expect(g.mission!.stage).toBe("home");
  });
  it("sees the triplane off once before he can be shot down for good", () => {
    const g = start(),
      m = g.mission!,
      ace = m.planes!.find((p) => p.kind === "triplane")!;
    m.stage = "home";
    ace.hp = patrolRules.aceHp.regular * 0.4;
    shaken(g, m, ace);
    expect(m.tally[`rest${ace.id}`]).toBe(g.tick + patrolRules.aceBack);
    expect(m.tally.aceFled).toBe(1);
  });
});

describe("the man who leads them", () => {
  /** Over the front on the way home with one of them about, or two brothers. */
  const start = (ace: Ace) => {
    const g = patrol();
    while (g.tick < 700) g.step(byItself(g, 0));
    const m = g.mission!;
    Object.assign(air(g), { ace, rails: false });
    m.stage = "home";
    m.planes = m.planes!.filter((p) => p.side !== "theirs");
    callScouts(g, m, own(g), ace === "brother" ? 2 : 1, ace);
    return { g, m, them: m.planes!.filter(isAce) };
  };
  it("comes as one man, or as two brothers", () => {
    expect(start("triplane").them).toHaveLength(1);
    expect(start("black").them).toHaveLength(1);
    expect(start("brother").them).toHaveLength(2);
  });
  it("runs for home once the black Albatros is hurt, and can still be caught", () => {
    const { g, m, them } = start("black");
    them[0].hp = aceHp(g, "black") * 0.4;
    shaken(g, m, them[0]);
    expect(m.tally[`flees${them[0].id}`]).toBe(g.tick);
    const x = them[0].x;
    for (let i = 0; i < 120; i++) {
      g.tick++;
      flyFoes(g, m);
    }
    expect(them[0].x).toBeGreaterThan(x + 100);
    hurt(g, m, seatsOf(g), 0);
    expect(m.planes).toContain(them[0]);
  });
  it("leaves the last brother angry", () => {
    const { g, m, them } = start("brother");
    g.events.length = 0;
    Object.assign(own(g), { x: 0, y: 300, z: 0 });
    them[0].hp = 1;
    const at = them[0];
    g.projectiles.push({
      ...{ id: 1, weapon: "machineGun", weaponId: "Vickers", damage: 9, actor: 0, team: "blue", remaining: 500, bornAt: g.tick },
      ...{ x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: -600, origin: { x: at.x, y: at.y, z: at.z + 20 } },
    } as Game["projectiles"][number]);
    g.step(idle());
    expect(m.tally.brother).toBe(1);
    expect(g.events).toContainEqual(expect.objectContaining({ news: "aceDown", count: 1 }));
  });
});

describe("the clouds", () => {
  it("stand in the same places for everybody, within reach of a plane", () => {
    for (const sky of [0, 1, 2] as const) {
      const c = cloudsOf(sky)[3];
      expect(cloudsOf(sky)[3]).toBe(c);
      expect(cloudDepth(sky, { x: c.x, y: c.y + c.size * 0.12, z: c.z })).toBeCloseTo(1, 5);
      expect(inCloud(sky, { x: c.x, y: c.y + c.size * 2, z: c.z }) && nearestCloud(sky, c) === c).toBe(false);
    }
  });
  it("hide a plane from the enemy in the air and on the ground", () => {
    const shots = (hidden: boolean) => {
      const g = patrol();
      while (g.tick < 700) g.step(byItself(g, 0));
      const m = g.mission!,
        c = cloudsOf(air(g).sky)[0],
        her = own(g),
        at = hidden ? { x: c.x, y: c.y + c.size * 0.12, z: c.z } : { x: 500, y: 300, z: 0 };
      Object.assign(air(g), { rails: false });
      m.stage = "home";
      m.planes = m.planes!.filter((p) => p === her);
      Object.assign(her, at);
      callScouts(g, m, her, 2);
      g.projectiles.length = 0;
      let fired = 0;
      for (let i = 0; i < 400; i++) {
        g.tick++;
        Object.assign(her, at, { vx: 0, vy: 0, vz: 0, turn: 0, nod: 0 });
        seatsOf(g).hp = 100;
        flyFoes(g, m);
        groundFire(g, m);
        fired += g.projectiles.length;
        g.projectiles.length = 0;
      }
      return fired;
    };
    expect(shots(false)).toBeGreaterThan(0);
    expect(shots(true)).toBe(0);
  });
});

describe("the way home", () => {
  /** On the way home at a place, with nobody about. */
  const start = (at: object = {}, difficulty: Difficulty = "regular") => {
    const g = patrol([0], difficulty),
      m = g.mission!;
    while (m.stage !== "balloons" && g.tick < 6000) g.step(byItself(g, 0));
    m.planes = m.planes!.filter((p) => p.side !== "theirs");
    for (const q of m.goals) {
      q.done = q.id !== "home";
      q.open = q.id === "home";
    }
    m.stage = "home";
    m.since = g.tick - 1000;
    Object.assign(own(g), { x: 200, y: 330, z: 40, yaw: -Math.PI / 2, pitch: 0, roll: 0 }, at);
    Object.assign(seatsOf(g), { hp: 90, leak: undefined, speed: 45, aim: { yaw: -Math.PI / 2, pitch: 0 } });
    return g;
  };
  it.each(["recruit", "regular", "veteran"] as const)(
    "catches fire, is put out from the wing, and is glided home with no engine, on %s",
    (difficulty) => {
      const g = start({}, difficulty),
        m = g.mission!,
        a = seatsOf(g);
      let out = 0,
        dead = 0,
        least = 100;
      while (!m.result && g.tick < 12000) {
        g.step(byItself(g, 0));
        out = Math.max(out, a.fire?.out ?? 0);
        least = Math.min(least, a.hp);
        if (a.engine === "dead") {
          dead++;
          expect(a.throttle).toBe(0);
        }
      }
      expect(out).toBe(1);
      expect(least).toBeGreaterThan(15);
      expect(dead).toBeGreaterThan(200);
      expect(a.lostAt).toBeUndefined();
      expect(m.result).toBe("won");
      expect(a.landed).toBeDefined();
    },
  );
  it("gets nowhere with the fire while she is thrown about", () => {
    const g = start(),
      a = seatsOf(g),
      m = g.mission!;
    while (!(a.fire?.out === 1) && g.tick < 6000) g.step(byItself(g, 0));
    a.hp = 1000;
    const was = a.fire!.left;
    let yaw = own(g).yaw;
    for (let i = 0; i < 60; i++) g.step({ ...idle(), yaw: (yaw += 0.05), pitch: 0 });
    const turning = was - a.fire!.left;
    for (let i = 0; i < 60; i++) g.step({ ...idle(), yaw });
    const before = a.fire!.left;
    for (let i = 0; i < 60; i++) g.step({ ...idle(), yaw });
    expect(m.stage).toBe("home");
    expect(before - a.fire!.left).toBeGreaterThan(turning * 2);
  });
  it("runs on till the field is within a glide, however low she is", () => {
    const g = start({ x: -250, y: 90 }),
      a = seatsOf(g);
    seatsOf(g).engine = "failing";
    g.mission!.tally.burnt = 1;
    a.fireOut = g.tick - 500;
    let from = 0;
    while (!g.mission!.result && g.tick < 12000) {
      g.step(byItself(g, 0));
      if (a.engine === "dead") from ||= Math.hypot(own(g).x - aerodrome.x, own(g).z - aerodrome.z);
    }
    expect(from).toBeGreaterThan(150);
    expect(from).toBeLessThan(620);
    expect(g.mission!.result).toBe("won");
  });
  it("brings the rest in one behind another, with a gap for each who was lost", () => {
    const g = start(),
      m = g.mission!;
    m.planes = m.planes!.filter((p) => p.id !== 4);
    while (!m.result && g.tick < 12000) g.step(byItself(g, 0));
    const down: Record<number, number> = {};
    for (let i = 0; g.tick < m.curtain! - 1; i++) {
      g.step(byItself(g, 0));
      for (const p of m.planes!)
        if (p.side === "friends" && i > 60 && p.y < landHeight(p.x, p.z) + 1.8) down[p.id] ??= (g.tick - m.since) / 30;
    }
    expect(Object.keys(down)).toEqual(["2", "3", "5", "6"]);
    expect(down[5] - down[3]).toBeCloseTo(2 * (down[3] - down[2]), 0);
  });
});

describe("two crews", () => {
  const fly = (g: Game) => g.stepPlayers(new Map(g.humanPlayerIds.map((id) => [id, byItself(g, id)])));
  const till = (g: Game, stage: string) => {
    while (g.mission!.stage !== stage && !g.mission!.result && g.tick < 15000) fly(g);
    expect(g.mission!.stage).toBe(stage);
  };
  const machines = (g: Game) => g.mission!.planes!.filter((p) => p.side === "ours").map((p) => p.id);
  const inSquadron = (g: Game) => g.mission!.planes!.filter((p) => p.side !== "theirs" && p.down === undefined).length;
  it("puts the third and fourth players in the squadron's third machine", () => {
    const g = patrol([0, 1, 2, 3]);
    fly(g);
    expect(air(g).crews.map((c) => [c.id, c.pilot, c.gunner])).toEqual([
      [1, 0, 1],
      [3, 2, 3],
    ]);
    expect(g.mission!.crewmen).toBeUndefined();
    expect(machines(g)).toEqual([1, 3]);
    expect(inSquadron(g)).toBe(6);
    expect(air(g).balloons).toHaveLength(5);
  });
  it("changes hands from one go to the next in both", () => {
    const g = patrol([0, 1, 2, 3], "regular", 7, 1, 1);
    expect(air(g).crews.map((c) => [c.pilot, c.gunner])).toEqual([
      [1, 0],
      [3, 2],
    ]);
  });
  it("lets a third player take over a machine in the air, and gives it back when he goes", () => {
    const g = patrol([0, 1]);
    till(g, "balloons");
    const was = { ...g.mission!.planes!.find((p) => p.id === 3)! };
    Object.assign(g, { humanPlayerIds: [0, 1, 2] });
    fly(g);
    const second = air(g).crews[1],
      she = g.mission!.planes!.find((p) => p.id === 3)!;
    expect(second).toMatchObject({ id: 3, pilot: 2, hp: 100, ground: false });
    expect(g.mission!.crewmen).toEqual([second.gunner]);
    expect(Math.hypot(she.x - was.x, she.y - was.y, she.z - was.z)).toBeLessThan(4);
    expect(g.players[2].aloft).toBe(true);
    for (let i = 0; i < 60; i++) fly(g);
    Object.assign(g, { humanPlayerIds: [0, 1] });
    fly(g);
    expect(air(g).crews).toHaveLength(1);
    expect(g.mission!.crewmen).toBeUndefined();
    expect(machines(g)).toEqual([1]);
    expect(g.mission!.planes!.find((p) => p.id === 3)!.side).toBe("friends");
    for (let i = 0; i < 90; i++) fly(g);
    expect(g.mission!.result).toBeUndefined();
  });
  it("goes on with whoever is left when the first crew goes, and with a scripted man for each who left alone", () => {
    const g = patrol([0, 1, 2, 3]);
    till(g, "balloons");
    Object.assign(g, { humanPlayerIds: [1, 2] });
    fly(g);
    expect(g.mission!.crewmen).toHaveLength(2);
    expect(air(g).crews.map((c) => [c.pilot, c.gunner].filter((id) => g.humanPlayerIds.includes(id)))).toEqual([[1], [2]]);
    Object.assign(g, { humanPlayerIds: [2] });
    for (let i = 0; i < 60; i++) fly(g);
    expect(air(g).crews.map((c) => c.id)).toEqual([3]);
    expect(machines(g)).toEqual([3]);
  });
  it("keeps each crew's hits, rounds and bombs its own", () => {
    const g = patrol([0, 1, 2, 3]);
    till(g, "balloons");
    const [first, second] = air(g).crews;
    first.hp = second.hp = 100;
    const she = g.mission!.planes!.find((p) => p.id === 3)!;
    g.stepPlayers(new Map([[2, { ...byItself(g, 2), grenade: true }]]));
    expect([first.bombs, second.bombs]).toEqual([patrolRules.bombs, patrolRules.bombs - 1]);
    hurt(g, g.mission!, second, 20);
    expect([first.hp, second.hp]).toEqual([100, 80]);
    expect(g.players[2].x).toBeCloseTo(she.x, -1);
  });
  it("leaves a crew with no machine watching the other, and brings them back while it holds on", () => {
    const g = patrol([0, 1, 2, 3]);
    till(g, "balloons");
    air(g).spares = 0;
    const second = air(g).crews[1];
    second.hp = -1;
    for (let i = 0; i < 400 && !second.out; i++) fly(g);
    expect(second.out).toBeGreaterThan(g.tick);
    expect(g.mission!.result).toBeUndefined();
    expect(machines(g)).toEqual([1]);
    const first = own(g);
    fly(g);
    expect(Math.hypot(g.players[2].x - first.x, g.players[2].z - first.z)).toBeLessThan(5);
    second.out = g.tick + 1;
    seatsOf(g).hp = 100;
    fly(g);
    fly(g);
    expect(second.out).toBeUndefined();
    expect(machines(g)).toEqual([1, 3]);
    // Out again, the next job brings them back at once.
    air(g).crews[1].out = g.tick + 900;
    g.mission!.planes = g.mission!.planes!.filter((p) => p.id !== 3);
    for (const b of air(g).balloons) b.burnt = g.tick;
    seatsOf(g).hp = 100;
    fly(g);
    expect(g.mission!.stage).toBe("train");
    expect(machines(g)).toEqual([1, 3]);
  });
  it("fails only when the last of them is down", () => {
    const g = patrol([0, 1, 2, 3]);
    till(g, "balloons");
    air(g).spares = 0;
    for (const c of air(g).crews) c.hp = -1;
    for (let i = 0; i < 400 && !g.mission!.result; i++) fly(g);
    expect(g.mission!.result).toBe("failed");
    for (let i = 0; i < 60; i++) fly(g);
  });
  it("sends the enemy after the one on fire, waits for both to land, and gives up waiting in the end", () => {
    const g = patrol([0, 1, 2, 3], "recruit");
    till(g, "home");
    const m = g.mission!;
    let hounds = 0;
    while (!m.result && g.tick < 20000) {
      fly(g);
      const burning = air(g).crews.find((c) => c.fire);
      if (burning) hounds = Math.max(hounds, m.planes!.filter((p) => p.side === "theirs" && m.tally[`for${p.id}`] === burning.id).length);
    }
    expect(hounds).toBeGreaterThan(0);
    expect(m.result).toBe("won");
    expect(air(g).crews.every((c) => c.safe || c.out)).toBe(true);
  });
  it("carries the second crew evenly at sixty steps a second", () => {
    const g = patrol([0, 1, 2, 3], "recruit", 7, 0.5);
    while (g.tick < 700) fly(g);
    let was = { ...g.players[3] };
    const strides: number[] = [];
    for (let i = 0; i < 12; i++) {
      fly(g);
      const now = { ...g.players[3] };
      strides.push(Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z));
      was = now;
    }
    expect(Math.max(...strides) / Math.min(...strides)).toBeLessThan(1.25);
  });
});

describe("starting again from the last big step", () => {
  const again = (step: string, humans: number[], seed: number) =>
    new Game(
      new WorldCollision(field),
      true,
      60 * 60 * 30,
      99,
      { difficulty: "recruit" },
      {
        ...{ map: field, humanPlayerIds: humans, teamSize: 2 },
        missionFrom: { step, seed, spent: 3000, goes: 1 },
      },
    );
  it.each([
    ["raid", trainFlight, [0]],
    ["raid", fieldFlight, [0, 1, 2]],
    ["melee", trainFlight, [0, 1, 2, 3]],
    ["melee", fieldFlight, [0]],
    ["home", fieldFlight, [0, 1, 2]],
  ] as const)(
    "puts everybody in the air at the %s of flight %i, and it can be won from there",
    (step, seed, humans) => {
      const g = again(step, [...humans], seed),
        m = g.mission!,
        a = air(g);
      expect(m.stage).toBe(step === "raid" ? a.raid : step);
      expect(a.raid).toBe(seed === trainFlight ? "train" : "field");
      expect(m.goals.filter((q) => q.open && !q.done)).toHaveLength(1);
      expect(a.crews).toHaveLength(humans.length > 2 ? 2 : 1);
      const fly = () => g.stepPlayers(new Map(humans.map((id) => [id, byItself(g, id)])));
      for (let i = 0; i < 90; i++) fly();
      expect(m.result).toBeUndefined();
      expect(m.planes!.filter((p) => p.side !== "theirs" && p.y > landHeight(p.x, p.z) + 60)).toHaveLength(6);
      while (!m.result && g.tick < 17 * 60 * 30) fly();
      expect(m.result).toBe("won");
      expect(m.took).toBeGreaterThan(3000);
    },
    30_000,
  );
});

it("is not the same flight every time", () => {
  const flights = Array.from({ length: 24 }, (_, i) => air(patrol([0], "regular", 1 + i * 7919)));
  expect(new Set(flights.map((a) => a.balloons.map((b) => b.id).join())).size).toBeGreaterThan(3);
  expect(new Set(flights.map((a) => a.sky)).size).toBe(3);
  expect(new Set(flights.map((a) => a.raid)).size).toBe(2);
  expect(new Set(flights.map((a) => a.ace)).size).toBe(3);
});
