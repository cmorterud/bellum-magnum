import { describe, expect, it } from "vitest";
import { battleModes } from "./battlefields";
import { ctfLayout } from "./ctf";
import {
  addItem,
  editorDraft,
  editorDraftKey,
  editorItems,
  laidOut,
  layoutFile,
  layoutText,
  moveItem,
  removeItem,
  setItem,
  setPhase,
  tidy,
  type EditorItem,
} from "./map-editor-model";
import { applyModePatch, withLayoutPatch, type ModePatch } from "./map-layout-patch";
import { railheadMap } from "./railhead-map";
import { sawmillMap, sawmillPlaces } from "./sawmill-map";
import { armouryHeight, outOfReach } from "./map-armoury";
import { groundHeight, type MapDefinition } from "./map";
import { layoutChecks } from "./map-rules";
import { springOffensiveMap } from "./spring-offensive-map";
import { ypresMap } from "./trench-map";
import { fieldGunSites } from "./field-guns";
import { WorldCollision } from "./collision-world";

const ok = (edit: ReturnType<typeof moveItem>): ModePatch => {
  if ("error" in edit) throw Error(edit.error);
  return edit.draft;
};
const find = (map: MapDefinition, draft: ModePatch, list: EditorItem["list"], key?: string) =>
  editorItems(map, draft).find((i) => i.list === list && (key === undefined || i.key === key))!;
const railhead = battleModes(railheadMap, {})[0].map;
const sawmill = battleModes(sawmillMap, {})[0].map;
const spring = battleModes(springOffensiveMap, {})[0].map;

describe("map editor model", () => {
  it("lists a tank map's anti-tank guns, moves one exactly, adds one and deletes one", () => {
    const ypres = battleModes(ypresMap, {})[0].map;
    const own = editorItems(ypres, {}).filter((i) => i.list === "fieldGuns");
    expect(own.length).toBeGreaterThanOrEqual(2);
    expect(own.every((g) => !g.added && g.yaw !== undefined)).toBe(true);
    let draft = ok(moveItem(ypres, {}, own[0], own[0].x + 3, own[0].z));
    draft = ok(addItem(ypres, draft, "atgun", -60, 0, "blue"));
    draft = ok(removeItem(ypres, draft, find(ypres, draft, "fieldGuns", own[1].key)));
    const laid = laidOut(ypres, draft);
    if ("error" in laid) throw Error(laid.error);
    const sites = fieldGunSites(laid.map, (a, b) => new WorldCollision(laid.map).ray(a, b));
    expect(sites).toHaveLength(own.length);
    expect(sites[0]).toMatchObject({ x: own[0].x + 3, z: own[0].z, team: own[0].team });
    // The new gun is laid toward the enemy (east of it).
    expect(sites.at(-1)).toMatchObject({ x: -60, z: 0, team: "blue" });
    expect(sites.at(-1)!.yaw).toBeCloseTo(Math.PI / 2, 1);
    expect(
      editorItems(ypres, draft)
        .filter((i) => i.list === "fieldGuns")
        .map((i) => i.key),
    ).toEqual([...own.filter((g) => g.key !== own[1].key).map((g) => g.key), "a0"]);
    // A map without tanks has none to place.
    expect("error" in addItem(railhead, {}, "atgun", 0, 0)).toBe(true);
    expect(editorItems(railhead, {}).some((i) => i.list === "fieldGuns")).toBe(false);
  });
  it("puts an MG nest on top of a blockhouse, and unticking brings it down", () => {
    const b = sawmillPlaces.blockhouse,
      nest = find(sawmill, {}, "nests");
    let draft = ok(moveItem(sawmill, {}, nest, b.x + 1, b.z + 1));
    const inside = laidOut(sawmill, draft);
    if ("error" in inside) throw Error(inside.error);
    const low = inside.map.nests!.find((n) => n.id === nest.key)!;
    draft = ok(setItem(sawmill, draft, find(sawmill, draft, "nests", nest.key), { onTop: true }));
    expect(draft.nests!.move![nest.key]).toEqual({ x: b.x + 1, z: b.z + 1, onTop: true });
    const roofed = laidOut(sawmill, draft);
    if ("error" in roofed) throw Error(roofed.error);
    const high = roofed.map.nests!.find((n) => n.id === nest.key)!;
    expect(find(sawmill, draft, "nests", nest.key).onTop).toBe(true);
    // The roof slab is over 3 m above the blockhouse floor.
    expect(armouryHeight(high, roofed.map) - armouryHeight(low, inside.map)).toBeGreaterThan(3);
    // The blockhouse has steps up, so bots can reach it.
    expect(outOfReach(high, roofed.map)).toBe(false);
    expect(layoutChecks(sawmill, draft, roofed.map).some((r) => /MG nest.*roof/.test(r.text))).toBe(false);
    draft = ok(setItem(sawmill, draft, find(sawmill, draft, "nests", nest.key), { onTop: false }));
    expect(draft.nests!.move![nest.key]).toEqual({ x: b.x + 1, z: b.z + 1 });
    // On top over open ground stands on the ground, with a warning.
    const placed = ok(addItem(sawmill, {}, "rifle", 0, 40, "blue"));
    const open = ok(setItem(sawmill, placed, find(sawmill, placed, "weaponPickups", "rifle-1"), { onTop: true }));
    expect(open.weaponPickups!.add![0].onTop).toBe(true);
    const laid = laidOut(sawmill, open);
    if ("error" in laid) throw Error(laid.error);
    const rifle = laid.map.weaponPickups!.find((w) => w.id === "rifle-1")!;
    expect(rifle.onTop).toBe(true);
    expect(armouryHeight(rifle, laid.map)).toBeCloseTo(groundHeight(0, 40, laid.map), 1);
    expect(layoutChecks(sawmill, open, laid.map).some((r) => r.level === "warn" && /no roof here/.test(r.text))).toBe(true);
  });
  it("lists what the code's own layout has, with nothing added", () => {
    const items = editorItems(sawmill, {});
    expect(items.filter((i) => i.list === "flags")).toHaveLength(ctfLayout(sawmill)!.pickups.length);
    expect(items.filter((i) => i.list === "spawns").map((i) => i.key)).toEqual(["blue", "red"]);
    expect(items.filter((i) => i.list === "motorcycles").map((i) => i.key)).toEqual(sawmill.motorcycles!.map((_, i) => `m${i}`));
    expect(items.some((i) => i.list === "mapCover")).toBe(true);
    expect(items.every((i) => !i.added)).toBe(true);
    // Attack flags are the defender's.
    const defender = spring.offensive!.attacker === "blue" ? "red" : "blue";
    expect(
      editorItems(spring, {})
        .filter((i) => i.list === "flags")
        .every((f) => f.team === defender || spring.offensive!.held?.includes(f.key)),
    ).toBe(true);
  });
  it("moves the map's own flag by a move entry, snapped to half a metre", () => {
    const flag = find(railhead, {}, "flags");
    const draft = ok(moveItem(railhead, {}, flag, flag.x + 1.26, flag.z - 0.2));
    expect(draft).toEqual({ flags: { move: { [flag.key]: { x: flag.x + 1.5, z: flag.z } } } });
    expect(find(railhead, draft, "flags", flag.key)).toMatchObject({ x: flag.x + 1.5, added: false });
  });
  it("adds a flag, edits it in its add entry, and deleting it leaves nothing behind", () => {
    let draft = ok(addItem(railhead, {}, "flag", 3.2, -4.1));
    const added = editorItems(railhead, draft).find((i) => i.added)!;
    expect(added).toMatchObject({ list: "flags", x: 3, z: -4 });
    draft = ok(setItem(railhead, draft, added, { name: "Water tower" }));
    draft = ok(moveItem(railhead, draft, find(railhead, draft, "flags", added.key), 6, 6));
    expect(draft.flags!.add).toEqual([{ id: added.key, name: "Water tower", x: 6, z: 6 }]);
    expect(tidy(ok(removeItem(railhead, draft, find(railhead, draft, "flags", added.key))))).toEqual({});
  });
  it("deletes the map's own items by remove entries and refuses what the game would refuse", () => {
    const nest = find(sawmill, {}, "nests"),
      shed = find(sawmill, {}, "motorcycles"),
      cover = find(sawmill, {}, "mapCover");
    let draft = ok(removeItem(sawmill, {}, nest));
    draft = ok(removeItem(sawmill, draft, shed));
    draft = ok(removeItem(sawmill, draft, cover));
    expect(draft).toEqual({ nests: { remove: [nest.key] }, motorcycles: { remove: [shed.key.slice(1)] }, cover: { remove: [cover.key] } });
    expect(laidOut(sawmill, draft)).toHaveProperty("map");
    expect(removeItem(sawmill, {}, find(sawmill, {}, "spawns"))).toHaveProperty("error");
    const blue = editorItems(sawmill, {}).filter((i) => i.list === "flags" && i.team === "blue");
    let last: ModePatch = {};
    for (const f of blue.slice(0, -1)) last = ok(removeItem(sawmill, last, f));
    expect(removeItem(sawmill, last, blue.at(-1)!)).toMatchObject({ error: expect.stringMatching(/blue needs a flag stand/) });
  });
  it("keeps added sheds apart from the map's own after a removal", () => {
    let draft = ok(removeItem(sawmill, {}, find(sawmill, {}, "motorcycles", "m0")));
    draft = ok(addItem(sawmill, draft, "sidecar", 10, 10, "red"));
    const sheds = editorItems(sawmill, draft).filter((i) => i.list === "motorcycles");
    expect(sheds.map((s) => s.key)).toEqual([...sawmill.motorcycles!.slice(1).map((_, i) => `m${i + 1}`), "a0"]);
    draft = ok(moveItem(sawmill, draft, sheds.at(-1)!, 12, 10));
    expect(draft.motorcycles!.add![0]).toMatchObject({ team: "red", x: 12, z: 10 });
  });
  it("places cover, nests, rifles, tank depots and stands", () => {
    let draft = ok(addItem(sawmill, {}, "crate", 1, 1));
    draft = ok(addItem(sawmill, draft, "nest", 2, 2));
    draft = ok(addItem(sawmill, draft, "rifle", 3, 3, "red"));
    draft = ok(addItem(sawmill, draft, "stand", -100, 20, "blue"));
    expect(draft.cover!.add![0]).toMatchObject({ id: "crate-1", kind: "crate", x: 1, z: 1 });
    expect(draft.nests!.add![0]).toMatchObject({ id: "nest-1" });
    expect(draft.weaponPickups!.add![0]).toMatchObject({ team: "red" });
    expect(draft.flags!.add![0]).toMatchObject({ team: "blue", x: -100, z: 20 });
    const depots = ok(addItem(sawmill, {}, "depot", -50, 10, "blue"));
    expect(depots.tankDepots).toEqual({ blue: { x: -50, z: 10 }, red: { x: 50, z: -10 } });
    expect(addItem(sawmill, {}, "flag", 0, 0)).toHaveProperty("error");
  });
  it("moves flags between attack phases, new flags too", () => {
    const plan = spring.offensive!,
      first = plan.phases[0].flags[0];
    let draft = ok(setPhase(spring, {}, first, 1));
    let map = applyModePatch(spring, draft);
    expect(map.offensive!.phases[1].flags).toContain(first);
    draft = ok(addItem(spring, draft, "flag", 0, 30));
    const added = editorItems(spring, draft).find((i) => i.added)!;
    map = applyModePatch(spring, draft);
    expect(map.offensive!.phases.at(-1)!.flags).toContain(added.key);
    draft = ok(setPhase(spring, draft, added.key, 0));
    expect(applyModePatch(spring, draft).offensive!.phases[0].flags).toContain(added.key);
  });
  it("writes one file for all modes, leaving untouched modes out", () => {
    const file = layoutFile("sawmill", { ctf: ok(addItem(sawmill, {}, "sandbag", 0, 5)), domination: {} });
    expect(Object.keys(file.modes)).toEqual(["ctf"]);
    expect(JSON.parse(layoutText(file))).toEqual(file);
    expect(layoutText(file).endsWith("}\n")).toBe(true);
  });
});

describe("editor drafts for a playtest", () => {
  it("reads this browser's draft as a patch the game lays on, and nothing when there is none or it is broken", () => {
    const draft = ok(addItem(railhead, {}, "flag", 3, 3));
    const store = new Map([
      [editorDraftKey("railhead"), JSON.stringify({ modes: { domination: draft } })],
      [editorDraftKey("sawmill"), "{oops"],
    ]);
    const storage = { getItem: (k: string) => store.get(k) ?? null };
    const patches = editorDraft("railhead", storage)!;
    expect(withLayoutPatch(railhead, patches).sectors.map((s) => s.id)).toContain("D");
    expect(editorDraft("sawmill", storage)).toBeUndefined();
    expect(editorDraft("verdun", storage)).toBeUndefined();
    expect(editorDraft("verdun", undefined)).toBeUndefined();
  });
});
