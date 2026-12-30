import { serialize } from "node:v8";
import { expect, it } from "vitest";
import { soldierSnapshot, type SoldierSnapshot } from "../coop/soldier-snapshot";
import { loadCoopBattle } from "../coop/maps";
import { idle } from "../command";
import { WorkerBattle } from "./battle";
import type { SimBattle } from "./protocol";
import { SoldierPacker, SoldierUnpacker } from "./packed-soldiers";

const man = (id: number, more: object = {}) =>
  ({ id, x: id, y: 0, z: 0.1 + id, vx: 0, vz: 0, yaw: 1, pitch: 0, hp: 100, weapon: "pistol", ...more }) as unknown as SoldierSnapshot;

it("says of each man only what is new, and what is over", () => {
  const packer = new SoldierPacker(),
    page = new SoldierUnpacker(),
    pass = (men: SoldierSnapshot[]) => {
      const packed = structuredClone(packer.pack(men));
      expect(page.unpack(packed)).toEqual(men);
      return packed;
    };
  const wounds = [{ part: "arm", at: 1 }];
  expect(Object.keys(pass([man(0), man(1, { woundMarks: wounds })]).changed)).toEqual(["0", "1"]);
  // He only walks.
  expect(pass([man(0, { x: 3.123456789 }), man(1, { woundMarks: wounds })])).toMatchObject({ changed: {}, gone: {} });
  // The battle adds to its own list; the page's copy must hear of it.
  wounds.push({ part: "leg", at: 2 });
  expect(pass([man(0), man(1, { woundMarks: wounds })]).changed).toEqual({ 1: { woundMarks: wounds } });
  expect(pass([man(0), man(1, { throwUntil: 0.123456 })])).toMatchObject({
    changed: { 1: { throwUntil: 0.123456 } },
    gone: { 1: ["woundMarks"] },
  });
  // One leaves, another comes, and those left keep what is known of them.
  pass([man(1, { throwUntil: 0.123456 }), man(7)]);
  pass([man(7), man(1)]);
  pass([man(0), man(1)]);
});

it("brings a whole battle across as it is, in a small part of the size", async () => {
  const battle: SimBattle = {
    map: "railhead",
    mode: "map",
    bots: true,
    durationTicks: 3000,
    seed: 5,
    teamSize: 12,
    humanPlayerIds: [],
    humanTeam: "blue",
    tanks: false,
    rain: false,
    zeroHour: false,
    standTo: 0,
    loadout: "rifleman",
    masteries: [],
    tank: false,
    navigationMs: 3,
    stepTicks: 1,
  };
  const { game } = new WorkerBattle(battle, (await loadCoopBattle(battle.map, battle.mode)).map);
  const packer = new SoldierPacker(),
    page = new SoldierUnpacker();
  let whole = 0,
    sent = 0;
  for (let tick = 0; tick < 900; tick++) {
    game.step(idle());
    const men = game.players.map((p) => soldierSnapshot(p, game.tick)),
      packed = packer.pack(men);
    if (tick) {
      whole += serialize(men).length;
      sent += serialize(packed).length;
    }
    expect(page.unpack(structuredClone(packed))).toEqual(structuredClone(men));
  }
  expect(sent).toBeLessThan(whole / 6);
});
