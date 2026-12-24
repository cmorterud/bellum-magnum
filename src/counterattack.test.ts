import { describe, expect, it, vi } from "vitest";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { counterattackRules } from "./counterattack";
import { respawnTicks } from "./offensive";
import { OffensiveNotices } from "./offensive-hud";
import { Game } from "./simulation";
import type { Event } from "./sim-types";
import { ypresMap } from "./trench-map";
import { groundHeight } from "./map";

vi.setConfig({ testTimeout: 60000 });

describe("a phase's counterattack", () => {
  it("brings the fallen back at once, blows the whistle and is spent after one go", () => {
    const g = new Game(new WorldCollision(ypresMap), true, 3600, 7, undefined, {
      map: ypresMap,
      humanPlayerIds: [],
      ambientArtillery: false,
      teamSize: 10,
      zeroHour: false,
    });
    g.commandOverride = () => idle();
    const o = g.offensive!,
      last = o.phases.length - 1,
      flag = g.sectors.find((s) => s.id === "G")!,
      red = g.players.filter((p) => p.team === "red"),
      heard: Event[] = [];
    const run = (ticks: number) => {
      for (let i = 0; i < ticks; i++) {
        g.step(idle());
        heard.push(...g.events);
      }
    };
    o.phase = last;
    // Out of sight behind the lines, so that nobody fights.
    red.forEach((p, i) =>
      Object.assign(p, { x: 124, z: -8 + i * 1.6, y: groundHeight(124, -8 + i * 1.6, ypresMap), weapon: "serviceRifle" }),
    );
    run(5);
    expect(o.counterattack).toBeUndefined();
    const usual = respawnTicks(g, "red");
    for (const p of red.slice(0, 3)) Object.assign(p, { hp: 0, respawnAt: g.tick + 500 });
    const first = g.players.find((p) => p.team === "blue")!;
    Object.assign(first, { x: flag.x, z: flag.z, y: groundHeight(flag.x, flag.z, ypresMap), protectedUntil: Infinity });
    run(3);
    expect(o.counterattack).toMatchObject({ phase: last });
    expect(red.every((p) => p.hp > 0)).toBe(true);
    expect(respawnTicks(g, "red")).toBeLessThan(usual);
    run(counterattackRules.formTicks + 5);
    const told = heard.filter((e) => e.type === "offensive" && e.phase === "counterattack");
    expect(told).toHaveLength(1);
    const notices = new OffensiveNotices();
    notices.event(g, told[0], 0);
    expect(notices.text(1)).toMatch(/^COUNTERATTACK AT FREZENBERG/);
    expect(heard.some((e) => e.type === "whistle" && e.team === "red")).toBe(true);
    g.tick = o.counterattack!.until;
    expect(respawnTicks(g, "red")).toBe(usual);
    const seen = heard.length;
    run(10);
    expect(heard.slice(seen).some((e) => e.type === "offensive" && e.phase === "counterattack")).toBe(false);
  });
});
