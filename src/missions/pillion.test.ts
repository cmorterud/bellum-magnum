import { describe, expect, it } from "vitest";
import { everyField } from "../battlefields";
import { WorldCollision } from "../collision-world";
import { idle, type Command } from "../command";
import { afoot } from "../movement";
import { Game } from "../simulation";
import "./all";
import { standing } from "./crew";
import { missionMap, missionOf, supportsMission } from "./scripts";

const map = missionMap(everyField.find((m) => supportsMission(m) && missionOf(m) === "charge")!);
/** Two riders past the first trench, the second of them on the ground in front of the first. */
function field() {
  const g = new Game(
      new WorldCollision(map),
      true,
      14400,
      99,
      {},
      {
        map,
        humanPlayerIds: [0, 1],
        humanTeam: "blue",
        missionFrom: { step: "guns", seed: 7, spent: 0, goes: 1 },
      },
    ),
    [rider, friend] = g.players;
  const step = (given: [Partial<Command>, Partial<Command>] = [{}, {}], n = 1) => {
    for (let i = 0; i < n; i++) {
      for (const p of [rider, friend]) p.protectedUntil = g.tick + 60;
      g.stepPlayers(new Map([0, 1].map((id) => [id, { ...idle(), yaw: g.players[id].yaw, ...given[id] }])));
    }
  };
  step();
  rider.horse!.speed = 4;
  rider.horse!.ask = 2;
  friend.horse = undefined;
  Object.assign(friend, { x: rider.x - 1.5, z: rider.z + 1, y: rider.y - 0.76, hp: 30 });
  friend.downed = {
    since: g.tick,
    bleedUntil: g.tick + 900,
    wound: { source: -1, team: null, details: { kind: "bullet", weapon: "Rifle", from: { x: 0, y: 0, z: 0 } } } as never,
    team: "red",
    giveUp: 0,
  };
  return { g, rider, friend, step };
}

describe("two on one horse", () => {
  it("takes up a friend who is down as the rider goes by, and carries him along", () => {
    const { rider, friend, step } = field();
    step([{ interact: true }, {}]);
    expect(friend).toMatchObject({ downed: null, behind: 0 });
    expect(standing(friend)).toBe(true);
    expect(afoot(friend)).toBe(false);
    expect(rider.horse).toBeDefined();
    const from = rider.x;
    step([{}, {}], 45);
    expect(Math.abs(rider.x - from)).toBeGreaterThan(3);
    expect(Math.hypot(friend.x - rider.x, friend.z - rider.z)).toBeLessThan(0.7);
  });
  it("lets him shoot past the rider, and get off again", () => {
    const { rider, friend, step } = field();
    step([{ interact: true }, {}]);
    const had = friend.ammo,
      hp = rider.hp;
    step([{}, {}], 30);
    step([{}, { fire: true, yaw: rider.yaw }], 2);
    step([{}, {}], 20);
    expect(friend.ammo).toBeLessThan(had);
    expect(rider.hp).toBe(hp);
    step([{}, { interact: true }]);
    expect(friend.behind).toBeUndefined();
    expect(friend.horse).toBeUndefined();
    step([{}, {}], 5);
    expect(afoot(friend)).toBe(true);
  });
  it("puts him down when the horse is lost", () => {
    const { rider, friend, step } = field();
    step([{ interact: true }, {}]);
    rider.horse!.hp = 0;
    step([{}, {}], 2);
    expect(friend.behind).toBeUndefined();
    expect(friend.hp).toBeGreaterThan(0);
  });
});
