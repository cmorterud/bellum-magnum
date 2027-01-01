import { describe, expect, it } from "vitest";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { readChange, wireChange } from "./coop/protocol";
import { replayDestruction, runtimeMap, type DestructionChange } from "./destruction";
import { groundHeight, walkSegment, type MapDefinition } from "./map";
import { mineLethal, mineRules } from "./mine";
import { mineRim, mineShape, mineTiles } from "./mine-shape";
import { mineLine, mineMarked, mineTremble } from "./mine-view";
import { momentMark, momentOnMap } from "./moment-view";
import { momentWork } from "./moments";
import { nightRaidMap } from "./night-map";
import { Game } from "./simulation";
import { trenchMap, ypresMap } from "./ypres-map";
import type { Event } from "./sim-types";

const battle = (map: MapDefinition, teamSize = 6) =>
  new Game(new WorldCollision(map), true, 14400, 7, undefined, { map, teamSize, humanPlayerIds: [], ambientArtillery: false });
const run = (g: Game, ticks: number, each: (events: Event[]) => void = () => {}) => {
  for (let i = 0; i < ticks; i++) {
    g.step(idle());
    each(g.events);
  }
};

describe("the Ypres mine", () => {
  it("lies under Ypres by day and night until somebody fires it", () => {
    for (const map of [trenchMap, nightRaidMap, ypresMap]) {
      const g = battle(map, 2);
      expect(g.mine!.at).toBeGreaterThan(g.duration * 100);
      expect(mineLine(g)).toBeUndefined();
      expect(mineMarked(g)).toBe(false);
    }
  });

  it("is marked for the attackers until the flag over it is theirs", () => {
    const g = new Game(new WorldCollision(ypresMap), true, 14400, 7, undefined, { map: ypresMap, teamSize: 2, humanTeam: "blue" }),
      p = g.localPlayer,
      charge = g.map.moment!.charge;
    g.tick = g.moment!.opens + 1;
    Object.assign(p, { x: charge.x - 10, z: charge.z });
    expect(momentMark(g)).toBe("FIRE THE MINE · 10 m");
    expect(momentOnMap(g, "blue")).toEqual(charge);
    g.offensive!.phase++;
    // It can still be fired, but nothing sends him there.
    expect(momentWork(g, "blue")).toBe("light");
    expect(momentMark(g)).toBeUndefined();
    expect(momentOnMap(g, "blue")).toBeUndefined();
  });

  it("warns, blows, and opens the same walkable crater on the server and on a page", () => {
    const g = battle(trenchMap),
      m = g.mine!,
      page = runtimeMap(trenchMap),
      changes: DestructionChange[] = [];
    m.at = mineRules.warning + 5;
    const phases: [string, number][] = [];
    let bytes = 0,
      opened = 0;
    run(g, m.at + mineTiles(g.map, m).length * mineRules.ticksPerTile + 5, (events) => {
      for (const e of events) {
        if (e.type === "mine") phases.push([e.phase, g.tick]);
        if (e.type !== "destruction") continue;
        const wire = JSON.stringify(wireChange(e.change));
        if (e.change.kind === "mine") {
          bytes += wire.length;
          opened++;
        }
        changes.push(readChange(JSON.parse(wire)));
      }
    });
    expect(phases).toEqual([
      ["warning", 5],
      ["blow", m.at],
    ]);
    // A patch at a time, never all at once, and next to nothing on the wire.
    expect(opened).toBeGreaterThan(25);
    expect(opened).toBeLessThanOrEqual(mineTiles(g.map, m).length);
    expect(bytes).toBeLessThan(20_000);
    for (const change of changes) expect(replayDestruction(page, change, g.tick)).toBe(true);
    expect(page.destruction!.cuts).toEqual(g.map.destruction!.cuts);
    // Deep in the middle, a lip above the old ground, and a man can walk out of it.
    expect(groundHeight(m.x, m.z, g.map)).toBeLessThan(-0.3);
    const lip = mineRim(g.map) + mineShape.crest / 2;
    expect(groundHeight(m.x, m.z + lip, g.map)).toBeGreaterThan(g.map.terrain!.bankHeight + 0.5);
    let ways = 0;
    for (let a = 0; a < 16; a++) {
      const dx = Math.cos((a * Math.PI) / 8),
        dz = Math.sin((a * Math.PI) / 8);
      let clear = true;
      for (let d = 0; d < lip && clear; d++)
        clear = walkSegment({ x: m.x + dx * d, z: m.z + dz * d }, { x: m.x + dx * (d + 1), z: m.z + dz * (d + 1) }, g.map);
      ways += Number(clear);
    }
    expect(ways).toBeGreaterThanOrEqual(12);
    // What stood there went with it.
    expect(g.map.boxes.filter((b) => Math.hypot(b.x - m.x, b.z - m.z) < 8 && b.kind === "masonry")).toEqual([]);
  });

  it("kills both sides on top of it, throws down those near it and spares those far off", () => {
    const g = battle(trenchMap),
      m = g.mine!;
    g.bots = false;
    m.at = 40;
    run(g, 38);
    const [a, b, near, far] = [
      g.players.find((p) => p.team === "blue")!,
      g.players.find((p) => p.team === "red")!,
      g.players.filter((p) => p.team === "blue")[1],
      g.players.filter((p) => p.team === "red")[1],
    ];
    const put = (p: typeof a, x: number) =>
      Object.assign(p, { x: m.x + x, z: m.z, y: groundHeight(m.x + x, m.z, g.map), hp: 100, protectedUntil: 0, path: [], mantle: null });
    put(a, 2);
    put(b, -8);
    put(near, -(mineLethal(g.map) + 4));
    put(far, 75);
    const hits: number[] = [];
    run(g, 3, (events) => {
      for (const e of events) if (e.type === "mine" && e.phase === "blow") hits.push(...e.hits.map((h) => h.target));
    });
    expect(a.hp).toBeLessThanOrEqual(0);
    expect(b.hp).toBeLessThanOrEqual(0);
    expect(hits).toContain(a.id);
    expect(hits).not.toContain(far.id);
    expect(near.concussedAt).toBe(m.at);
    expect(far.hp).toBe(100);
  });

  it("sends bots clear of it before it goes up", () => {
    const g = battle(trenchMap, 8),
      m = g.mine!;
    run(g, 10);
    m.at = g.tick + mineRules.clearing;
    for (const [i, p] of g.players.entries()) {
      const angle = i * 0.8,
        // Past the culvert's walls, which nobody walks through.
        d = 7 + (i % 4) * 2;
      const x = m.x + Math.cos(angle) * d,
        z = m.z + Math.sin(angle) * d;
      // Nobody fights: this is about their feet.
      Object.assign(p, { x, z, y: groundHeight(x, z, g.map), protectedUntil: Infinity, path: [] });
    }
    run(g, mineRules.clearing - 1);
    const left = g.players.filter((p) => Math.hypot(p.x - m.x, p.z - m.z) < mineLethal(g.map));
    expect(left.length).toBeLessThanOrEqual(1);
  });

  it("tells the player: the news, a count, where he stands, and what to do after", () => {
    const g = battle(trenchMap),
      m = g.mine!,
      p = g.localPlayer;
    const at = (left: number) => {
      g.tick = m.at - left;
      return mineLine(g);
    };
    Object.assign(p, { x: -90, z: 0 });
    expect(at(mineRules.warning + 1)).toBeUndefined();
    expect(at(mineRules.warning)).toContain("20 SECONDS");
    expect(mineMarked(g)).toBe(true);
    expect(at(400)).toBeUndefined();
    expect(at(150)).toBe("THE MINE · 5");
    expect(mineTremble(g)).toBeGreaterThan(0);
    Object.assign(p, { x: m.x, z: m.z });
    expect(at(400)).toContain("GET CLEAR");
    expect(at(-90)).toContain("TAKE THE CRATER");
    expect(mineMarked(g)).toBe(false);
    expect(at(-400)).toBeUndefined();
  });
});
