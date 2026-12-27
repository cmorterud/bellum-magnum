import { beforeAll, expect, it } from "vitest";
import { idle } from "../command";
import { spotAt, spotFrom, spotOnMap, spotRules } from "../spotting";
import { spawnTank } from "../tanks";
import { loadCoopBattle } from "./maps";
import { battleSetup, readClientMessage, type Input } from "./protocol";
import { CoopRoom } from "./room";
import { MarkEar, squadMarks } from "./squad-marks";

let room: CoopRoom;
let sequences: number[];
beforeAll(async () => {
  const setup = battleSetup("railhead");
  const { map } = await loadCoopBattle(setup.map, setup.mode);
  room = new CoopRoom(["rifleman", "rifleman", "rifleman", "rifleman"], 120, setup, map);
  sequences = [0, 0, 0, 0];
}, 60_000);
function press(seat: number, extra: Partial<Input>, aim = { yaw: 0, pitch: -1.2 }) {
  room.input(seat, { type: "input", sequence: ++sequences[seat], command: { ...idle(), ...aim }, spot: true, ...extra }, 0);
  room.step(0);
}
const shown = (viewer: number, seats: number[]) => {
  const g = room.game;
  return squadMarks(g, viewer, seats, room.snapshot().spots!, g.tick, (seat) => `Man ${seat}`).map((m) => m.text);
};

it("points at a flag on the map, and a squadmate who points there too answers it", () => {
  const g = room.game,
    flag = g.sectors[2];
  press(0, { point: { x: flag.x + 3, z: flag.z } });
  expect(room.snapshot().spots![0]).toMatchObject({ flag: 2, at: { x: flag.x, z: flag.z } });
  expect(shown(0, [0, 2])).toEqual([`◆ Flag ${flag.id}`]);
  expect(shown(2, [2, 0])).toEqual([`◆ Flag ${flag.id} · Man 0`]);
  press(2, { point: { x: flag.x, z: flag.z - 2 } });
  press(2, { point: { x: flag.x, z: flag.z - 2 } });
  const spots = room.snapshot().spots!;
  expect(spots[0]?.going).toEqual([2]);
  expect(spots[2]).toBeNull();
  expect(shown(0, [0, 2])).toEqual([`◆ Flag ${flag.id} · Man 2 is going`]);
  expect(shown(2, [2, 0])).toEqual([`◆ Flag ${flag.id} · Man 0 · you're going`]);
  // The other side's players neither answer it nor see it named to them.
  press(1, { point: { x: flag.x, z: flag.z } });
  expect(room.snapshot().spots![0]?.going).toEqual([2]);
});

it("keeps to the battlefield, and refuses a place that isn't one", () => {
  const g = room.game;
  expect(spotOnMap(g, g.players[0], { x: 5000, z: 0 })).toBeNull();
  const open = spotOnMap(g, g.players[0], { x: g.sectors[0].x + 12, z: g.sectors[0].z });
  expect(open?.flag).toBeUndefined();
  const message = { type: "input", round: 1, sequence: 1, command: idle(), spot: true };
  const read = (point: unknown) => readClientMessage(JSON.stringify({ ...message, point }));
  expect(read({ x: 4, z: 5, y: 9 })).toMatchObject({ spot: true, point: { x: 4, z: 5 } });
  expect(read({ x: "4", z: 5 })).not.toHaveProperty("point");
});

it("points at a tank and at a wounded man for as long as they are one", () => {
  const g = room.game,
    me = g.players[0],
    clear = { ...g, collision: { ray: () => 1 }, players: [me], sectors: [], smokeClouds: [] };
  const tank = spawnTank(g, me.team === "blue" ? "red" : "blue");
  if (!tank) throw new Error("no tank");
  Object.assign(tank, { x: me.x + 40, y: me.y, z: me.z, state: "mobile" });
  const field = { ...clear, tanks: { ...g.tanks, list: [tank] } };
  const mark = spotFrom(field, me, Math.PI / 2, 0)!;
  expect(mark.tank).toBe(tank.id);
  expect(spotAt(field, mark)).toBe(tank);
  tank.state = "wreck";
  expect(spotAt(field, mark)).toBeNull();
  expect(spotFrom(field, me, Math.PI / 2, 0)).toBeNull();
  const mate = { ...me, id: 2, x: me.x + 10, downed: { since: 0 } as never as typeof me.downed };
  const hurt = spotFrom({ ...clear, players: [me, mate] }, me, Math.PI / 2, Math.atan2(-1.2, 10))!;
  expect(hurt.hurt).toBe(2);
  // Up again, or gone: nothing to point at.
  const byId = [me, me, mate];
  expect(spotAt({ players: byId }, hurt)).toBe(mate);
  mate.downed = null;
  expect(spotAt({ players: byId }, hurt)).toBeNull();
});

it("is heard once when made and once when answered", () => {
  const ear = new MarkEar(),
    mark = { tick: 100, at: { x: 0, y: 0, z: 0 } };
  expect(ear.listen([0, 2], [mark, null, null], 101)).toBe("mark");
  expect(ear.listen([0, 2], [mark, null, null], 102)).toBeUndefined();
  expect(ear.listen([0, 2], [{ ...mark, going: [2] }, null, null], 103)).toBe("answer");
  expect(ear.listen([0, 2], [{ ...mark, going: [2] }, null, null], 104)).toBeUndefined();
  expect(ear.listen([0, 2], [mark, null, null], 100 + spotRules.placeTicks)).toBeUndefined();
});
