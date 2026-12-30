import { expect, it } from "vitest";
import { WorldCollision } from "../collision-world";
import { idle } from "../command";
import { gunnerRules, overheadOf, turnOf } from "../gunner-turn";
import { Game } from "../simulation";
import { valourRules } from "../valour";
import { applyCoopSnapshot } from "./client";
import { loadCoopBattle } from "./maps";
import { coopSetup, coopTickRate } from "./protocol";
import { CoopRoom } from "./room";

it("takes a squad mate up to the aeroplane's gun, and every page sees her go, the clock and him back on the ground", async () => {
  const { map } = await loadCoopBattle("spring-offensive", "map"),
    room = new CoopRoom(
      ["rifleman", "rifleman"],
      undefined,
      coopSetup("spring-offensive", true, false, "red", "regular", "map", false),
      map,
    ),
    g = room.game,
    pages = [0, 1].map((seat) => {
      const page = new Game(new WorldCollision(map), true, 1800, 12345, undefined, {
        map,
        humanPlayerIds: [0, 1],
        humanTeam: "red",
      });
      page.localPlayerId = seat;
      return { page, read: () => applyCoopSnapshot(page, JSON.parse(JSON.stringify(room.snapshot())), room.localSnapshot(seat)) };
    });
  let sequence = 0;
  const step = (ticks: number, valour = false) => {
    for (let i = 0; i < ticks; i++) {
      const now = (g.tick * 1000) / coopTickRate;
      room.input(1, { type: "input", sequence: ++sequence, command: { ...idle(), valour: valour && i === 0 } }, now);
      room.step(now);
    }
  };
  if (g.offensive) g.offensive.zeroHour = undefined;
  const me = g.players[1];
  // Not enough yet: the press does nothing.
  Object.assign(me, { valour: valourRules.cost - 1, hp: 100 });
  step(2, true);
  expect(g.gunners).toHaveLength(0);
  me.valour = valourRules.cost;
  const stood = { x: me.x, z: me.z };
  step(2, true);
  expect(g.gunners).toHaveLength(1);
  for (const ticks of [1, 40]) {
    step(ticks);
    for (const { page, read } of pages) {
      read();
      const seen = page.players[1],
        turn = turnOf(page, 1)!;
      expect(seen.aloft).toBe(true);
      expect(turn.until).toBe(g.gunners[0].until);
      // What he went up from stays with the room.
      expect(turn).not.toHaveProperty("kept");
      expect(Math.hypot(seen.x - me.x, seen.y - me.y, seen.z - me.z)).toBeLessThan(0.1);
      const mine = overheadOf(page, 1)!.plane,
        hers = overheadOf(g, 1)!.plane;
      expect(Math.hypot(mine.x - hers.x, mine.y - hers.y, mine.z - hers.z)).toBeLessThan(0.1);
    }
  }
  step(gunnerRules.seconds * 30);
  for (const { page, read } of pages) {
    read();
    expect(turnOf(page, 1)).toBeUndefined();
    expect(page.players[1].aloft).toBeFalsy();
    if (me.hp > 0) expect(Math.hypot(page.players[1].x - stood.x, page.players[1].z - stood.z)).toBeLessThan(3);
  }
}, 60_000);
