import { expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { battleModes } from "./battle-modes";
import { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { prepareNavigation } from "./navigation";
import { idle } from "./command";
import { fieldsTanks, supportsTanks, tankRules } from "./tanks";

// Shared by src/tank-progress-*.test.ts. Seeded all-bot battles on every
// battlefield and mode with tanks, the tanks kept alive so they drive the
// whole battle. Whenever a bot driver is trying to move, its tank must move:
// no stretch of `window` seconds spent pressing on without getting anywhere,
// and no ditching. Wedged tanks work free (src/tanks.ts freeTank), so even the
// worst spot costs a few seconds.
export const tankProgressRules = { seconds: 240, window: 15, moved: 1.5, teamSize: 24, travelled: 40 };

export const tankProgressCases = battlefields
  .filter(supportsTanks)
  // Hold the Line has no tanks of its own but one wave's (src/hold-waves.test.ts).
  .flatMap((field) =>
    battleModes(field)
      .filter((mode) => !mode.map.hold)
      .map((mode) => ({ name: `${field.id} ${mode.id}`, field: field.id, map: mode.map })),
  );

export function tankProgressTest(c: (typeof tankProgressCases)[number], seed = 12345) {
  it(`${c.name}: bot tanks keep moving`, () => {
    const g = new Game(
      new WorldCollision(c.map),
      true,
      600 * 30,
      seed,
      { difficulty: "regular" },
      {
        map: c.map,
        humanPlayerIds: [],
        tanks: true,
        teamSize: tankProgressRules.teamSize,
      },
    );
    prepareNavigation(g.map);
    const watch = new Map<
      number,
      { x: number; z: number; tick: number; trying: number; travelled: number; lastX: number; lastZ: number; lastYaw: number }
    >();
    const stuck: string[] = [];
    let ditched = 0;
    const limit = tankProgressRules.window * 30;
    while (g.phase === "playing" && g.tick < tankProgressRules.seconds * 30) {
      g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
      for (const e of g.events) if (e.type === "tank" && e.phase === "ditched") ditched++;
      for (const t of g.tanks.list) {
        if (t.state === "wreck") continue;
        // Kept alive: this test is about driving, not surviving.
        t.hp = tankRules.hp;
        let w = watch.get(t.id);
        if (!w) watch.set(t.id, (w = { x: t.x, z: t.z, tick: g.tick, trying: 0, travelled: 0, lastX: t.x, lastZ: t.z, lastYaw: t.yaw }));
        w.travelled += Math.hypot(t.x - w.lastX, t.z - w.lastZ);
        w.lastX = t.x;
        w.lastZ = t.z;
        const drive = t.driver === undefined ? undefined : g.players[t.driver].command.drive;
        // A Mark IV pivoting on the spot turns at 0.14 rad/s, so a half turn
        // to back out of a crater takes 20 s without going anywhere: turning
        // that swings the hull counts as getting somewhere.
        const swung = Math.abs(t.yaw - w.lastYaw) > 1e-4;
        w.lastYaw = t.yaw;
        if (t.state === "mobile" && drive && (Math.abs(drive.throttle) > 0.1 || (Math.abs(drive.turn) > 0.1 && !swung))) w.trying++;
        if (g.tick - w.tick < limit) continue;
        const moved = Math.hypot(t.x - w.x, t.z - w.z);
        // Trying most of the window and still in the same place.
        if (w.trying > limit * 0.6 && moved < tankProgressRules.moved)
          stuck.push(`${t.team} ${t.name} stuck near ${t.x.toFixed(1)},${t.z.toFixed(1)} at ${(g.tick / 30).toFixed(0)} s`);
        Object.assign(w, { x: t.x, z: t.z, tick: g.tick, trying: 0 });
      }
    }
    expect(stuck).toEqual([]);
    expect(ditched).toBe(0);
    // Each side's tank got somewhere, on the sides that bring one.
    for (const team of (["blue", "red"] as const).filter((t) => fieldsTanks(c.map, t))) {
      const distance = [...watch.entries()]
        .filter(([id]) => g.tanks.list.find((t) => t.id === id)?.team === team)
        .reduce((sum, [, w]) => sum + w.travelled, 0);
      expect(distance, `${team} tank distance`).toBeGreaterThan(tankProgressRules.travelled);
    }
  }, 600_000);
}
