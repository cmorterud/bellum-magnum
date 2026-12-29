import { describe, expect, it } from "vitest";
import { battlefields } from "../battlefields";
import { WorldCollision } from "../collision-world";
import { botCommand } from "../bot-brain";
import { idle } from "../command";
import { prepareNavigation } from "../navigation";
import { loadCoopBattle } from "../coop/maps";
import { coopMapRevision } from "../coop/protocol";
import { rifleTrial } from "../rifle-trial";
import { Game } from "../simulation";
import { WorkerBattle } from "./battle";
import { applySimResult } from "./client";
import type { SimBattle } from "./protocol";

const battle: SimBattle = {
  map: "railhead",
  mode: "map",
  bots: true,
  durationTicks: 480 * 30,
  seed: 12345,
  botSettings: { difficulty: "regular" },
  teamSize: 6,
  humanPlayerIds: [],
  humanTeam: "blue",
  tanks: false,
  rain: false,
  zeroHour: true,
  standTo: 0,
  loadout: "rifleman",
  tank: false,
  navigationMs: Infinity,
  stepTicks: 1,
};

// The page's copy, built the way src/app/battle-flow.ts builds a solo battle.
function pageGame(b: SimBattle) {
  const map = battlefields.find((m) => m.id === b.map)!;
  const game = new Game(new WorldCollision(map), b.bots, b.durationTicks, b.seed, b.botSettings, {
    map,
    teamSize: b.teamSize,
    humanPlayerIds: b.humanPlayerIds,
    humanTeam: b.humanTeam,
    tanks: b.tanks,
    rain: b.rain,
    zeroHour: b.zeroHour,
    standTo: b.standTo,
  });
  game.selectLoadout(game.localPlayer, b.loadout);
  return game;
}

describe("solo battle in a worker", () => {
  it("lays out the same battlefield the page does", async () => {
    const page = battlefields.find((m) => m.id === "railhead")!;
    const { map } = await loadCoopBattle("railhead", "map");
    expect(coopMapRevision(map)).toBe(coopMapRevision(page));
  });

  it("carries a rifle trial into the battle it runs", async () => {
    const { map } = await loadCoopBattle(battle.map, battle.mode);
    expect(rifleTrial(new WorkerBattle({ ...battle, rifles: "one" }, map).game)).toBe("one");
    expect(rifleTrial(new WorkerBattle(battle, map).game)).toBeUndefined();
  });

  it("keeps the page's copy in step with the battle it runs", async () => {
    const { map } = await loadCoopBattle(battle.map, battle.mode);
    const worker = new WorkerBattle(battle, map);
    // Run alongside: the same battle stepped on the page as before.
    const plain = pageGame(battle);
    prepareNavigation(plain.map);
    const page = pageGame(battle);
    // What the worker posts crosses to the page as a structured clone.
    applySimResult(page, structuredClone(worker.snapshot()));
    let events = 0;
    for (let frame = 0; frame < 120; frame++) {
      const ticks = 1 + (frame % 2);
      const inputs = Array.from({ length: ticks }, () => ({ command: { ...idle(), firstPerson: true }, bot: true }));
      const result = structuredClone(worker.step(inputs));
      expect(result.events).toHaveLength(ticks);
      events += applySimResult(page, result).length;
      for (let i = 0; i < ticks; i++)
        plain.step(
          plain.localPlayer.hp > 0 ? { ...botCommand(plain, plain.localPlayer), firstPerson: true } : { ...idle(), firstPerson: true },
        );
    }
    expect(events).toBeGreaterThan(0);
    expect(page.tick).toBe(worker.game.tick);
    expect(page.scores).toEqual(worker.game.scores);
    expect(page.map.destruction!.revision).toBe(worker.game.map.destruction!.revision);
    for (const p of worker.game.players) {
      const q = page.players[p.id];
      expect([q.x, q.y, q.z, q.hp, q.team, q.weaponId]).toEqual([p.x, p.y, p.z, p.hp, p.team, p.weaponId]);
    }
    // The bots' battle in the worker is the one the page would have run.
    expect(worker.game.players.map((p) => [p.x, p.z, p.hp])).toEqual(plain.players.map((p) => [p.x, p.z, p.hp]));
  });

  it("carries the page's copy over half ticks, and has it whole on whole ones", async () => {
    const own: SimBattle = { ...battle, humanPlayerIds: [0], stepTicks: 0.5 };
    const { map } = await loadCoopBattle(own.map, own.mode);
    const worker = new WorkerBattle(own, map),
      page = pageGame(own);
    applySimResult(page, structuredClone(worker.snapshot()));
    let events = 0,
      nearer = 0,
      moving = 0;
    // One step a frame, two, and three: batches that end on either kind of step.
    for (let frame = 0; frame < 300; frame++) {
      const steps = 1 + (frame % 3),
        was = page.players.map((p) => ({ x: p.x, z: p.z })),
        wasTick = page.tick;
      const inputs = Array.from({ length: steps }, () => ({ command: { ...idle(), z: -1, firstPerson: true } }));
      const result = structuredClone(worker.step(inputs));
      expect(result.events).toHaveLength(steps);
      events += applySimResult(page, result).length;
      expect(page.tick).toBe(worker.game.tick);
      expect(page.tick).toBe(wasTick + steps / 2);
      expect(page.map.destruction!.revision).toBe(worker.game.map.destruction!.revision);
      const mine = worker.game.localPlayer;
      expect([page.localPlayer.x, page.localPlayer.y, page.localPlayer.z]).toEqual([mine.x, mine.y, mine.z]);
      expect(page.projectiles).toEqual(worker.game.projectiles);
      for (const p of worker.game.players) {
        const q = page.players[p.id];
        expect([q.hp, q.team, q.weaponId, q.ammo]).toEqual([p.hp, p.team, p.weaponId, p.ammo]);
        const off = Math.hypot(q.x - p.x, q.z - p.z);
        if (Number.isInteger(page.tick)) expect(off).toBe(0);
        else expect(off).toBeLessThan(0.31);
        // Between whole ticks a walking bot is shown on his way, not standing.
        if (!Number.isInteger(page.tick) && steps === 1 && p.id && off > 0) {
          moving++;
          if (Math.hypot(q.x - was[p.id].x, q.z - was[p.id].z) > 0) nearer++;
        }
      }
    }
    expect(events).toBeGreaterThan(0);
    expect(moving).toBeGreaterThan(50);
    expect(nearer).toBe(moving);
  });
});
