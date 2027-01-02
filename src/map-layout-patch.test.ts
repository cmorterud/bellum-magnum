import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { battlefields, everyField } from "./battlefields";
import { mapTraits } from "./map-traits";
import { battleModes } from "./battle-modes";
import { createCtf, ctfLayout, ctfMap } from "./ctf";
import { beyondPlayArea, type MapDefinition } from "./map";
import { applyModePatch, layoutPatches, patchMode, withLayoutPatch, type LayoutPatch, type ModePatch } from "./map-layout-patch";
import { dominationMap, phaseSpawn } from "./offensive";
import { railheadMap } from "./railhead-map";
import { sawmillMap } from "./sawmill-map";
import { springOffensiveMap } from "./spring-offensive-map";
import { ypresMap } from "./ypres-map";

const patchFor = (map: MapDefinition, mode: ModePatch): Partial<Record<MapDefinition["id"], LayoutPatch>> => ({
  [map.id]: { version: 1, map: map.id, modes: { [patchMode(map)]: mode } },
});

describe("committed layout patches", () => {
  it("exist for every battlefield, each registered under its map's id", () => {
    // Last Trench plays nothing but its own mode, so the lists of battles leave it out.
    const fought = everyField.filter((b) => !mapTraits(b).missionOnly);
    expect(fought.map((b) => b.id).sort()).toEqual(Object.keys(layoutPatches).sort());
    const files = readdirSync(new URL("./layouts/", import.meta.url)).filter((f) => f.endsWith(".json"));
    expect(files.map((f) => f.replace(/\.json$/, "")).sort()).toEqual(Object.keys(layoutPatches).sort());
    for (const [id, patch] of Object.entries(layoutPatches)) {
      expect(patch!.map).toBe(id);
      expect(patch!.version).toBe(1);
      expect(fought.some((b) => b.id === id)).toBe(true);
    }
  });
  it("apply to every mode and keep what they move inside the play area", () => {
    for (const field of battlefields) {
      if (!layoutPatches[field.id]) continue;
      for (const { map } of battleModes(field)) {
        for (const s of map.sectors) expect(beyondPlayArea(s.x, s.z, map), `${map.id} flag ${s.id}`).toBeLessThan(0);
        for (const team of ["blue", "red"] as const) expect(beyondPlayArea(map.spawn[team].x, map.spawn[team].z, map)).toBeLessThan(0);
      }
    }
  });
});

describe("applyModePatch", () => {
  it("leaves a map with no patch as the same object", () => {
    expect(withLayoutPatch(railheadMap, {})).toBe(railheadMap);
  });
  it("moves and renames a domination flag and a spawn without touching the original", () => {
    const flag = railheadMap.sectors[0],
      spawn = railheadMap.spawn.blue;
    const map = withLayoutPatch(
      railheadMap,
      patchFor(railheadMap, {
        flags: { move: { [flag.id]: { x: flag.x + 2, name: "Coal stage" } } },
        spawns: { blue: { z: spawn.z - 1 } },
      }),
    );
    expect(map).not.toBe(railheadMap);
    expect(map.sectors[0]).toMatchObject({ id: flag.id, x: flag.x + 2, z: flag.z, name: "Coal stage" });
    expect(map.spawn.blue).toEqual({ ...spawn, z: spawn.z - 1 });
    expect(railheadMap.sectors[0].x).toBe(flag.x);
    expect(railheadMap.spawn.blue.z).toBe(spawn.z);
  });
  it("adds cover bedded on the ground", () => {
    const n = railheadMap.boxes.length;
    const map = applyModePatch(railheadMap, {
      cover: {
        add: [
          { id: "c1", kind: "crate", x: 3, z: 4, w: 1, d: 1, h: 0.9 },
          { id: "s1", kind: "sandbag", x: -3, z: 4, w: 2.6, d: 0.9, h: 0.95 },
        ],
      },
    });
    expect(map.boxes).toHaveLength(n + 2);
    expect(map.boxes.at(-2)).toMatchObject({ id: "patch-c1", kind: "wood", farmProp: "crate", x: 3, z: 4, h: 0.9 });
    expect(map.boxes.at(-1)).toMatchObject({ id: "patch-s1", kind: "sandbag" });
    expect(Number.isFinite(map.boxes.at(-1)!.baseY)).toBe(true);
    expect(railheadMap.boxes).toHaveLength(n);
  });
  it("moves capture the flag stands and drops, and the match uses them", () => {
    const base = ctfMap(sawmillMap),
      layout = ctfLayout(base)!,
      pick = layout.pickups[0];
    const map = withLayoutPatch(
      base,
      patchFor(base, { flags: { move: { [pick.id]: { x: pick.x + 5 } } }, drops: { red: { x: layout.drops.red.x - 4 } } }),
    );
    expect(ctfLayout(map)!.pickups[0]).toMatchObject({ id: pick.id, x: pick.x + 5, z: pick.z });
    expect(ctfLayout(map)!.drops.red.x).toBe(layout.drops.red.x - 4);
    const ctf = createCtf(map)!;
    expect(ctf.flags[0].home.x).toBe(pick.x + 5);
    expect(ctf.drops.red.x).toBe(layout.drops.red.x - 4);
    expect(map.sectors.find((s) => s.id === pick.id)!.x).toBe(pick.x + 5);
  });
  it("moves a drop on a map whose capture the flag layout is built in code (Ypres)", () => {
    const base = ctfMap(ypresMap),
      drop = ctfLayout(base)!.drops.blue;
    const map = applyModePatch(base, { drops: { blue: { z: drop.z + 2 } } });
    expect(ctfLayout(map)!.drops.blue).toMatchObject({ x: drop.x, z: drop.z + 2 });
    expect(ctfLayout(base)!.drops.blue.z).toBe(drop.z);
  });
  it("reorders attack phases and moves a phase spawn", () => {
    const plan = springOffensiveMap.offensive!;
    const flags = plan.phases.flatMap((p) => p.flags);
    const phases = plan.phases.map((p) => [...p.flags]);
    phases[0].push(phases[1].shift()!);
    if (!phases[1].length) phases.splice(1, 1);
    const defender = plan.attacker === "blue" ? "red" : "blue";
    const before = phaseSpawn(springOffensiveMap, 0, defender);
    const map = applyModePatch(springOffensiveMap, { phases, phaseSpawns: { 0: { [defender]: { x: before.x + 3 } } } });
    expect(map.offensive!.phases.map((p) => p.flags)).toEqual(phases);
    expect(map.offensive!.phases.flatMap((p) => p.flags).sort()).toEqual(flags.sort());
    expect(phaseSpawn(map, 0, defender)).toMatchObject({ x: before.x + 3, z: before.z });
    expect(springOffensiveMap.offensive!.phases[0].flags).toEqual(plan.phases[0].flags);
  });
  it("moves sidecar sheds, MG nests and pickups", () => {
    const shed = sawmillMap.motorcycles![0],
      nest = sawmillMap.nests![0],
      gun = sawmillMap.weaponPickups![0];
    const map = applyModePatch(ctfMap(sawmillMap), {
      motorcycles: { move: { 0: { x: shed.x + 1, yaw: 1 } } },
      nests: { move: { [nest.id]: { z: nest.z + 1 } } },
      weaponPickups: { move: { [gun.id]: { x: gun.x - 1 } } },
    });
    expect(map.motorcycles![0]).toMatchObject({ team: shed.team, x: shed.x + 1, z: shed.z, yaw: 1 });
    expect(map.nests![0]).toMatchObject({ id: nest.id, z: nest.z + 1 });
    expect(map.weaponPickups![0]).toMatchObject({ id: gun.id, x: gun.x - 1 });
  });
  it("adds and removes domination flags", () => {
    const [first, ...rest] = railheadMap.sectors;
    const map = applyModePatch(railheadMap, { flags: { remove: [first.id], add: [{ id: "Z", name: "Signal box", x: 1, z: 2 }] } });
    expect(map.sectors.map((s) => s.id)).toEqual([...rest.map((s) => s.id), "Z"]);
    expect(map.sectors.at(-1)).toMatchObject({ id: "Z", name: "Signal box", x: 1, z: 2 });
    expect(() => applyModePatch(railheadMap, { flags: { add: [{ id: first.id === "A" ? "B" : "A", x: 0, z: 0 }] } })).toThrow(/two flags/);
    expect(() => applyModePatch(railheadMap, { flags: { add: [{ id: "lower", x: 0, z: 0 }] } })).toThrow(/capital letter/);
    expect(() => applyModePatch(railheadMap, { flags: { remove: railheadMap.sectors.map((s) => s.id) } })).toThrow(/needs a flag/);
    const sawmillCtf = battleModes(sawmillMap, {})[0].map,
      nest = sawmillCtf.nests![0];
    expect(() => applyModePatch(sawmillCtf, { nests: { move: { [nest.id]: { onTop: "yes" as unknown as boolean } } } })).toThrow(
      /onTop must be true or false/,
    );
    expect(applyModePatch(sawmillCtf, { nests: { move: { [nest.id]: { onTop: true } } } }).nests![0].onTop).toBe(true);
  });
  it("adds and removes capture the flag stands", () => {
    const base = ctfMap(railheadMap),
      layout = ctfLayout(base)!;
    const red = layout.pickups.filter((p) => p.team === "red");
    const map = applyModePatch(base, { flags: { remove: [red[0].id], add: [{ id: "X", team: "red", name: "Water tower", x: 4, z: -4 }] } });
    const ctf = createCtf(map)!;
    expect(ctf.flags.map((f) => f.id)).not.toContain(red[0].id);
    expect(ctf.flags.find((f) => f.id === "X")).toMatchObject({ team: "red", home: { x: 4, z: -4 } });
    expect(map.sectors.find((s) => s.id === "X")).toMatchObject({ home: "red", name: "Water tower" });
    expect(() => applyModePatch(base, { flags: { remove: red.map((p) => p.id) } })).toThrow(/red needs a flag stand/);
    expect(() => applyModePatch(base, { flags: { add: [{ id: "Y", x: 0, z: 0 }] } })).toThrow(/side/);
  });
  it("adds a flag to an attack phase, opens a new phase, and drops a removed flag from its phase", () => {
    const plan = springOffensiveMap.offensive!,
      last = plan.phases.length;
    const gone = plan.phases[0].flags[0];
    const map = applyModePatch(springOffensiveMap, {
      flags: {
        remove: plan.phases[0].flags.length > 1 ? [gone] : [],
        add: [
          { id: "Y", x: 0, z: 0, phase: 1 },
          { id: "Z", x: 0, z: 10, phase: last },
        ],
      },
    });
    expect(map.offensive!.phases[1].flags).toContain("Y");
    expect(map.offensive!.phases[last].flags).toEqual(["Z"]);
    if (plan.phases[0].flags.length > 1) expect(map.offensive!.phases[0].flags).not.toContain(gone);
    expect(() => applyModePatch(springOffensiveMap, { flags: { add: [{ id: "Y", x: 0, z: 0 }] } })).toThrow(/phase is missing/);
    expect(() => applyModePatch(springOffensiveMap, { flags: { remove: plan.phases[0].flags } })).toThrow(/phase 0 has no flags/);
  });
  it("adds and removes sidecar sheds, nests, pickups, cover and the tank depot", () => {
    const base = ctfMap(sawmillMap),
      nest = sawmillMap.nests![0],
      gun = sawmillMap.weaponPickups![0];
    const cover = sawmillMap.boxes.find(
      (b) => b.kind === "sandbag" && b.id && !b.architecture && !sawmillMap.boxes.some((o) => o.supports?.includes(b.id!)),
    )!;
    const map = applyModePatch(base, {
      motorcycles: { remove: ["1"], add: [{ team: "red", x: 100, z: 0, yaw: 3 }] },
      nests: { remove: [nest.id], add: [{ id: "ford-nest", x: 0, z: 20, yaw: 0 }] },
      weaponPickups: { remove: [gun.id], add: [{ id: "mill-rifle", team: "blue", x: 0, z: -20, yaw: 1 }] },
      cover: { remove: [cover.id!] },
    });
    expect(map.motorcycles).toHaveLength(sawmillMap.motorcycles!.length);
    expect(map.motorcycles!.at(-1)).toMatchObject({ team: "red", x: 100, yaw: 3 });
    expect(map.nests!.map((n) => n.id)).toEqual([...sawmillMap.nests!.slice(1).map((n) => n.id), "ford-nest"]);
    expect(map.weaponPickups!.at(-1)).toMatchObject({ id: "mill-rifle", kind: "scoped", team: "blue" });
    expect(map.boxes.some((b) => b.id === cover.id)).toBe(false);
    const wall = sawmillMap.boxes.find((b) => b.id && (b.kind === "building" || b.architecture));
    if (wall) expect(() => applyModePatch(base, { cover: { remove: [wall.id!] } })).toThrow(/not loose cover/);
    expect(() => applyModePatch(base, { nests: { add: [{ id: nest.id, x: 0, z: 0, yaw: 0 }] } })).toThrow(/two MG nests/);
    const depots = applyModePatch(base, { tankDepots: { blue: { x: -100, z: 0 }, red: { x: 100, z: 0 } } });
    expect(depots.tankDepot).toEqual({ blue: { x: -100, z: 0 }, red: { x: 100, z: 0 } });
    expect(() => applyModePatch(base, { tankDepots: { blue: { x: -100, z: 0 } } })).toThrow(/red x is missing/);
    expect("tankDepot" in applyModePatch(springOffensiveMap, { tankDepots: null })).toBe(false);
  });
  it("adds, moves and removes forward deployments, and drops those of a removed flag", () => {
    const [a, b] = railheadMap.sectors;
    const base: MapDefinition = {
      ...railheadMap,
      deployments: [
        { sector: a.id, x: 1, z: 1 },
        { sector: b.id, x: 2, z: 2 },
      ],
    };
    const map = applyModePatch(base, { deployments: { move: { 0: { x: 3 } }, remove: ["1"], add: [{ sector: b.id, x: 5, z: 5 }] } });
    expect(map.deployments).toEqual([
      { sector: a.id, x: 3, z: 1 },
      { sector: b.id, x: 5, z: 5 },
    ]);
    expect(() => applyModePatch(base, { deployments: { add: [{ sector: "QQ", x: 0, z: 0 }] } })).toThrow(/no such flag/);
    expect(applyModePatch(base, { flags: { remove: [a.id] } }).deployments).toEqual([{ sector: b.id, x: 2, z: 2 }]);
  });
  it("refuses a patch that names something the map no longer has or breaks a rule", () => {
    expect(() => applyModePatch(railheadMap, { flags: { move: { Q: { x: 1 } } } })).toThrow(/no flag "Q"/);
    expect(() => applyModePatch(railheadMap, { phases: [["A"]] })).toThrow(/attack mode/);
    expect(() => applyModePatch(railheadMap, { drops: { blue: { x: 1 } } })).toThrow(/capture the flag/);
    expect(() => applyModePatch(railheadMap, { nests: { remove: ["gone"] } })).toThrow(/no MG nest "gone"/);
    expect(() => applyModePatch(railheadMap, { flags: { move: { [railheadMap.sectors[0].id]: { x: Number.NaN } } } })).toThrow(
      /not a number/,
    );
    expect(() => applyModePatch(railheadMap, { cover: { add: [{ id: "big", kind: "wall", x: 0, z: 0, w: 40, d: 1, h: 2 }] } })).toThrow(
      /must be/,
    );
    const plan = springOffensiveMap.offensive!;
    expect(() => applyModePatch(springOffensiveMap, { phases: plan.phases.slice(1).map((p) => p.flags) })).toThrow(/each flag once/);
    expect(() => applyModePatch(dominationMap(springOffensiveMap), { phases: [] })).toThrow(/attack mode/);
  });
});
