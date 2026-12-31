import { describe, expect, it } from "vitest";
import { breachVault, testYard, type Box, type MapDefinition } from "./map";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { pathfind } from "./navigation";
import { idle } from "./command";
import { artilleryExplosionProfile, grenadeExplosionProfile, replayDestruction, scriptedHp, type DestructionChange } from "./destruction";
import { buildKitHouse } from "./house-kit";
import { narrowTownhouse } from "./house-kit-plans";
import { presetPanel, presetPlan } from "./wall-presets";

// The townhouse of src/wall-holes.test.ts, its west wall whole from end to end.
const townhouse = (bots = false, extra: Partial<MapDefinition> = {}) => {
  const map: MapDefinition = {
    ...testYard,
    width: 60,
    depth: 60,
    boxes: [],
    buildings: [],
    navigationPoints: [],
    sectors: [],
    spawn: { blue: { x: -25, z: 0 }, red: { x: 25, z: 0 } },
    ...extra,
  };
  buildKitHouse(map, narrowTownhouse, { id: "house", x: 0, z: 0, baseY: 0 });
  return new Game(new WorldCollision(map), bots, 6000, 5, undefined, { map, ambientArtillery: false, teamSize: 2, presetWalls: true });
};
const blast = (p: typeof grenadeExplosionProfile) => ({ ...p, damage: 0, craterRadius: 0, craterDepth: 0, terrainReach: 0 });
const panel = (row: number, bay = 2, level = 0) => `kit-house-wall-${level}-z-0-${bay}-${row}`;
const objects = (g: Game) => g.map.destruction!.objects;
const pieces = (g: Game, id: string) => g.map.boxes.filter((b) => b.id?.startsWith(id + "~"));
/** Breaks these panels of one bay with a burst outside it, `along` from its middle. */
function hit(g: Game, ids: string[], along = 0.4, shell = false) {
  for (const id of ids) objects(g)[id].hp = 1;
  const b = objects(g)[ids[0]].original,
    y = ids.reduce((n, id) => n + (objects(g)[id].original.baseY ?? 0) + objects(g)[id].original.h / 2, 0) / ids.length;
  g.explode(
    { x: b.x + b.architecture!.exterior! * 0.4, y, z: b.z + along },
    -1,
    null,
    blast(shell ? artilleryExplosionProfile : grenadeExplosionProfile),
  );
}
const forms = (g: Game, bay = 2) => [0, 1, 2].map((row) => g.map.destruction!.presets?.[panel(row, bay)]?.form);
const standingPieces = (g: Game) =>
  g.map.boxes
    .filter((b) => b.architecture?.fragment)
    .map((b) => JSON.stringify([b.id, b.x, b.z, b.w, b.d, b.h, b.baseY, b.architecture!.preset]))
    .sort();
const changes = (g: Game) => g.events.flatMap((e) => (e.type === "destruction" ? [e.change] : []));

describe("walls that break in ways made ahead", () => {
  it("breaks a small hole in one panel and leaves the brick all round it", () => {
    const g = townhouse();
    expect(presetPanel(objects(g)[panel(1)].original)).toBe(true);
    hit(g, [panel(1)]);
    expect(forms(g)).toEqual([undefined, "cc", undefined]);
    const left = pieces(g, panel(1)),
      wall = objects(g)[panel(1)].original;
    expect(left.length).toBe(3);
    // Leaning to where it was hit, and nothing across the hole.
    const middle = wall.z + (presetPlan.narrow[0] + presetPlan.narrow[1]) / 2;
    expect(left.some((b) => Math.abs(b.z - middle) < b.d / 2 && Math.abs((b.baseY ?? 0) + b.h / 2 - 1.6) < b.h / 2)).toBe(false);
    expect(Math.min(...left.map((b) => b.z - b.d / 2))).toBeCloseTo(wall.z - 1.25);
    expect(Math.max(...left.map((b) => b.z + b.d / 2))).toBeCloseTo(wall.z + 1.25);
  });

  it("leans to the side that was hit", () => {
    const [a, b] = [0.4, -0.4].map((along) => {
      const g = townhouse();
      hit(g, [panel(1)], along);
      return pieces(g, panel(1)).filter((q) => q.h > 1);
    });
    const wide = (list: Box[]) => list.reduce((most, q) => (q.d > most.d ? q : most)).z;
    expect(a.length + b.length).toBe(4);
    expect(wide(a)).toBeLessThan(wide(b));
  });

  it("opens into one hole as the panels under and over it go, and never closes", () => {
    const g = townhouse();
    hit(g, [panel(1)]);
    hit(g, [panel(0)]);
    expect(forms(g)).toEqual(["oo", "oc", undefined]);
    hit(g, [panel(2)]);
    expect(forms(g)).toEqual(["oo", "oo", "oc"]);
    // Only the edges are left of the lower two, and the head carries the floor above.
    expect([0, 1, 2].map((row) => pieces(g, panel(row)).length)).toEqual([2, 2, 3]);
  });

  it("leaves only the edges where a shell strikes", () => {
    const g = townhouse();
    hit(g, [panel(0), panel(1), panel(2)], 0.2, true);
    expect(forms(g).slice(0, 2)).toEqual(["ww", "ww"]);
    const edges = pieces(g, panel(1));
    expect(edges.length).toBe(2);
    for (const b of edges) expect(b.d).toBeLessThan(0.3);
  });

  it("never breaks the edges, whatever hits them", () => {
    const g = townhouse();
    hit(g, [panel(0), panel(1)]);
    const edges = () =>
        pieces(g, panel(1))
          .filter((b) => b.h > 1)
          .map((b) => b.id),
      before = edges();
    expect(before.length).toBe(2);
    for (let i = 0; i < 4; i++) hit(g, [panel(1)], 0.9, true);
    expect(edges()).toEqual(before);
    for (const id of before) expect(objects(g)[id!].hp).toBe(scriptedHp);
  });

  it("brings the edges down with the house", () => {
    const g = townhouse();
    hit(g, [panel(0), panel(1), panel(2)]);
    expect(pieces(g, panel(0)).length).toBeGreaterThan(0);
    const kit = g.map.buildings![0].kit!;
    for (const id of new Set(kit.wings.flatMap((w) => w.bearing)))
      if (objects(g)[id].stage !== 2) {
        const b = objects(g)[id].original;
        objects(g)[id].hp = 1;
        const thin = b.w > b.d ? { x: b.x, z: b.z - 0.5 } : { x: b.x - 0.5, z: b.z };
        g.explode({ ...thin, y: (b.baseY ?? 0) + b.h / 2 }, -1, null, blast(grenadeExplosionProfile));
      }
    for (let i = 0; i < 90; i++) g.step(idle());
    const standing = kit.parts.filter(
      (id) => objects(g)[id].stage !== 2 && objects(g)[id].original.architecture!.part === "floor" && id.includes("floor-1"),
    );
    expect(standing).toEqual([]);
    expect(g.map.boxes.filter((b) => b.architecture?.preset)).toEqual([]);
  });

  it("makes the same pieces on a page replaying the changes", () => {
    const server = townhouse(),
      page = townhouse();
    hit(server, [panel(1)]);
    hit(server, [panel(0), panel(1, 3)], -0.6);
    hit(server, [panel(2), panel(2, 3)], 0.3, true);
    for (const c of changes(server)) expect(replayDestruction(page.map, JSON.parse(JSON.stringify(c)) as DestructionChange)).toBe(true);
    expect(standingPieces(server).length).toBeGreaterThan(6);
    expect(standingPieces(page)).toEqual(standingPieces(server));
    expect(page.map.destruction!.breaches).toEqual(server.map.destruction!.breaches);
  });

  it("leaves the edges of a bay that falls because nothing carries it, on every page alike", () => {
    const server = townhouse(),
      page = townhouse();
    // The page was not told: it learns from the changes.
    delete page.map.destruction!.presetWalls;
    const at = (bay: number) => objects(server)[panel(0, bay)].original;
    const all: DestructionChange[] = [];
    // Shells into the ground at its foot, one bay after another, then some against the wall.
    for (const [bay, out, y] of [
      [2, 0.9, 0.1],
      [1, 0.6, 0.1],
      [2, 0.4, 1.4],
      [1, 0.4, 4.6],
      [3, 0.4, 0.4],
    ]) {
      const b = at(bay);
      server.explode({ x: b.x + b.architecture!.exterior! * out, y, z: b.z + 0.3 }, -1, null, artilleryExplosionProfile);
      // A step starts with an empty list of events.
      for (let i = 0; i < 12; i++) {
        all.push(...changes(server).filter((c) => !all.includes(c)));
        server.step(idle());
      }
      all.push(...changes(server).filter((c) => !all.includes(c)));
    }
    const state = server.map.destruction!;
    const gone = Object.values(state.objects).filter((o) => o.stage === 2 && presetPanel(o.original));
    expect(gone.length).toBeGreaterThan(4);
    for (const o of gone) expect(state.presets![o.id], o.id).toBeDefined();
    for (const c of all) replayDestruction(page.map, JSON.parse(JSON.stringify(c)) as DestructionChange);
    expect(page.map.destruction!.presets).toEqual(state.presets);
    expect(standingPieces(page)).toEqual(standingPieces(server));
    expect(standingPieces(server).length).toBeGreaterThan(6);
  });

  describe("round a window or a door", () => {
    // The front of the townhouse: its left bay has a window.
    const part = (name: string) => `kit-house-wall-0-x-0-0-${name}`;
    const strike = (g: Game, name: string) => {
      const b = objects(g)[part(name)].original;
      objects(g)[b.id!].hp = 1;
      g.explode({ x: b.x, y: b.h / 2, z: b.z - 0.4 }, -1, null, blast(grenadeExplosionProfile));
    };

    it("breaks a pier back to a strip at its own end of the bay", () => {
      for (const [name, end] of [
        ["pier-a", -3.75],
        ["pier-b", -1.25],
      ] as const) {
        const g = townhouse();
        strike(g, name);
        const left = pieces(g, part(name));
        expect(left.map((b) => [b.w, b.h])).toEqual([[presetPlan.pier.stays, 2.25]]);
        expect(Math.abs(left[0].x - end)).toBeCloseTo(presetPlan.pier.stays / 2);
        // The window and the wall over it stand.
        for (const other of ["sill", "2"]) expect(objects(g)[part(other)].stage).not.toBe(2);
      }
    });

    it("breaks a sill to a foot low enough to step over, which makes a way in", () => {
      const g = townhouse(),
        sill = objects(g)[part("sill")].original;
      strike(g, "sill");
      expect(pieces(g, part("sill")).map((b) => [b.w, b.h])).toEqual([[1.25, presetPlan.sill.stays]]);
      expect(g.map.destruction!.breaches).toEqual([{ x: sill.x, z: sill.z, nx: 0, nz: 1 }]);
    });

    it("keeps the head of the wall over the window, standing on what is left of the piers", () => {
      const g = townhouse();
      for (const name of ["pier-a", "pier-b"]) strike(g, name);
      objects(g)[part("2")].hp = 1;
      const top = objects(g)[part("2")].original;
      g.explode({ x: top.x, y: 2.8, z: top.z - 0.4 }, -1, null, blast(grenadeExplosionProfile));
      expect(g.map.destruction!.presets![part("2")].form).toBe("oc");
      expect(pieces(g, part("2")).length).toBe(3);
    });
  });

  it("breaks timber the same ways, as thin as it was", () => {
    const g = townhouse(),
      board = (row: number) => `kit-house-wall-0-z-1-2-${row}`;
    expect(objects(g)[board(1)].original.kind).toBe("wood");
    // One grenade goes through all of it: it leaves the edges, and the head the floor above rests on.
    const b = objects(g)[board(1)].original;
    g.explode({ x: b.x + 0.4, y: 1.4, z: b.z + 0.2 }, -1, null, blast(grenadeExplosionProfile));
    expect([0, 1, 2].map((row) => g.map.destruction!.presets![board(row)]?.form)).toEqual(["oo", "oo", "oc"]);
    for (const q of [0, 1, 2].flatMap((row) => pieces(g, board(row)))) expect([q.kind, q.w]).toEqual(["wood", 0.16]);
  });

  it("lets bots in, climbing a small hole and walking through a big one or a broken sill", () => {
    const run = (rows: number[], sill = false) => {
      const g = townhouse(true, {
        sectors: [{ id: "A", x: -1.2, z: -2.5 }],
        terrain: {
          bankHeight: 0,
          cellSize: 1,
          columns: 60,
          rows: 60,
          heights: new Float32Array(3600),
          rectangles: [],
          ramps: [],
          lining: [],
          craters: [],
        },
      });
      const wall = objects(g)[sill ? "kit-house-wall-0-x-0-0-sill" : panel(1, 0)].original,
        out = wall.architecture!.exterior!;
      if (sill) {
        objects(g)[wall.id!].hp = 1;
        g.explode({ x: wall.x, y: 0.5, z: wall.z + out * 0.4 }, -1, null, blast(grenadeExplosionProfile));
      }
      if (rows.length)
        hit(
          g,
          rows.map((row) => panel(row, 0)),
          0.1,
        );
      const p = g.players.find((q) => q.id !== g.localPlayerId)!;
      for (const q of g.players) if (q !== p) Object.assign(q, { x: 25, z: 25, hp: 0 });
      Object.assign(p, { x: wall.x + (sill ? 0 : out * 3), z: wall.z + (sill ? out * 3 : 0), y: 0, hp: 100, objective: 0 });
      const route = pathfind(p, g.sectors[0], g.map),
        climbs = route.some((q, i) => breachVault(i ? route[i - 1] : p, q, g.map));
      let climbed = false;
      for (let t = 0; t < 120; t++) {
        g.step(idle());
        climbed ||= !!p.mantle;
      }
      return { climbs, climbed, inside: (sill ? p.z - wall.z : p.x - wall.x) * out < 0 };
    };
    expect(run([])).toMatchObject({ climbs: false, climbed: false });
    expect(run([1])).toEqual({ climbs: true, climbed: true, inside: true });
    expect(run([0, 1])).toMatchObject({ climbed: false, inside: true });
    expect(run([], true)).toMatchObject({ climbed: false, inside: true });
  });
});
