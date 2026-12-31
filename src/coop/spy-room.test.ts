import { expect, it } from "vitest";
import { spyMarks } from "../app/spy-view";
import { WorldCollision } from "../collision-world";
import { idle, type Command } from "../command";
import { factionFor, type Loadout } from "../loadouts";
import { groundHeight } from "../map";
import { badgeOf } from "../render/shared";
import { Game } from "../simulation";
import type { Event, Soldier, Team } from "../sim-types";
import { spyRules } from "../spy";
import { lineCut, telephoneOf } from "../telephones";
import { applyCoopSnapshot } from "./client";
import { loadCoopBattle } from "./maps";
import { coopSetup, coopTickRate, type Seat } from "./protocol";
import { CoopRoom } from "./room";

const views = { blue: { shownTeam: (q: { team: Team }) => (q.team === "blue" ? "blue" : "red") }, red: {} as unknown };
views.red = { shownTeam: (q: { team: Team }) => (q.team === "red" ? "blue" : "red") };

/** A room of players against each other, and a page for each of them. */
async function battle(kits: Loadout[], versus = true) {
  const { map } = await loadCoopBattle("verdun", "map"),
    room = new CoopRoom(kits, undefined, coopSetup("verdun", false, false, "blue", "regular", "map", versus), map),
    g = room.game,
    seen: Event[] = [];
  const pages = kits.map(
    (_, seat) =>
      new Game(new WorldCollision(map), true, 1800, 12345, undefined, {
        map,
        humanPlayerIds: [...g.humanPlayerIds],
        humanTeam: g.players[seat].team,
      }),
  );
  pages.forEach((page, seat) => (page.localPlayerId = seat));
  const step = (ticks: number, seat?: Seat, command: Partial<Command> = {}) => {
    for (let i = 0; i < ticks; i++) {
      if (seat !== undefined)
        room.input(
          seat,
          { type: "input", sequence: ++sequence, command: { ...idle(), yaw: g.players[seat].yaw, ...command } },
          (g.tick * 1000) / coopTickRate,
        );
      for (const p of g.players) if (!g.humanPlayerIds.includes(p.id)) Object.assign(p, { hp: 0, respawnAt: g.tick + 1e6 });
      room.step((g.tick * 1000) / coopTickRate);
      seen.push(...room.takeEvents());
    }
    pages.forEach((page, seat) =>
      applyCoopSnapshot(page, JSON.parse(JSON.stringify(room.snapshot())), JSON.parse(JSON.stringify(room.localSnapshot(seat as Seat)))),
    );
  };
  let sequence = 0;
  const put = (p: Soldier, x: number, z: number) =>
    Object.assign(p, { x, z, y: groundHeight(x, z, g.map), vx: 0, vz: 0, protectedUntil: 0 });
  return { room, g, pages, step, put, seen };
}

it("puts a spy in the enemy's coat on every page, and only his own side sees whose he is", async () => {
  const { g, pages, step, put, seen } = await battle(["spy", "rifleman", "rifleman", "rifleman"]),
    spy = g.players[0],
    foe = g.humanPlayerIds.map((id) => g.players[id]).find((q) => q.team !== spy.team)!;
  expect(spy.loadout).toBe("spy");
  step(1);
  put(foe, spy.x + 0.8, spy.z);
  g.damage(foe, 1000, spy.id, spy.team, { kind: "bullet", weapon: "x" } as never);
  if (foe.hp > 0) g.damage(foe, 1000, spy.id, spy.team, { kind: "bullet", weapon: "x" } as never);
  for (const id of g.humanPlayerIds) if (id !== spy.id) put(g.players[id], spy.x + 60, spy.z);
  step(spyRules.coat.ticks + 4, 0, { interact: true });
  expect(spy.coat).toBeDefined();
  for (const [seat, page] of pages.entries()) {
    const p = page.players[0];
    expect(p.coat, `seat ${seat}`).toEqual(spy.coat);
    expect(p.faction).toBe(factionFor(g.map, foe.team));
    const side = page.players[seat].team;
    expect(badgeOf(views[side] as never, p)).toBe(side === spy.team ? "blue" : undefined);
  }
  expect(seen.some((e) => e.type === "spy" && e.phase === "coat")).toBe(true);
  // The mark at their telephone is only his; cutting it is news on every page.
  const set = telephoneOf(g, foe.team)!;
  put(spy, set.x + 1, set.z);
  step(3, 0);
  expect(spyMarks(pages[0], pages[0].players[0]).some((m) => m.kind === "line")).toBe(true);
  expect(spyMarks(pages[1], pages[1].localPlayer)).toEqual([]);
  step(spyRules.line.ticks + 4, 0, { interact: true });
  for (const page of pages) expect(lineCut(page, foe.team)).toBe(true);
  // Hit, he is himself again everywhere.
  g.damage(spy, 5, foe.id, foe.team, { kind: "bullet", weapon: "x" } as never);
  step(2, 0);
  for (const page of pages) {
    expect(page.players[0].coat).toBeUndefined();
    expect(page.players[0].faction).toBe(factionFor(g.map, spy.team));
  }
});

it("gives a side two spies, refuses a third, and a place left goes to a bot who is none", async () => {
  const { room, g, step } = await battle(["spy", "spy", "spy", "spy"], false);
  step(1);
  expect(g.humanPlayerIds.length).toBe(4);
  expect(g.humanPlayerIds.filter((id) => g.players[id].loadout === "spy").length).toBe(spyRules.aSide);
  room.leave(0);
  const p = g.players[0];
  p.hp = 0;
  p.respawnAt = g.tick;
  g.respawn(p);
  expect(p.loadout).not.toBe("spy");
  const waiting = g.humanPlayerIds.map((id) => g.players[id]).find((q) => q.team === p.team && q.loadout !== "spy")!;
  g.selectLoadout(waiting, "spy");
  g.respawn(waiting);
  expect(waiting.loadout).toBe("spy");
});
