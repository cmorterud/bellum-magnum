import { describe, expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { battleModes } from "./battle-modes";
import { addItem, editorItems, moveItem } from "./map-editor-model";
import { applyModePatch, type ModePatch } from "./map-layout-patch";
import { layoutChecks, routeChecks, submittable } from "./map-rules";
import { railheadMap } from "./railhead-map";
import { sawmillMap } from "./sawmill-map";
import { prepareNavigation } from "./navigation";

const ok = (edit: { draft: ModePatch } | { error: string }) => {
  if ("error" in edit) throw Error(edit.error);
  return edit.draft;
};

describe("map rule checks", () => {
  it("pass every battlefield's own layout without a red check", () => {
    for (const field of battlefields)
      for (const { id, map } of battleModes(field, {})) {
        const red = layoutChecks(map, {}, map).filter((r) => r.level === "error");
        expect(red, `${field.id} ${id}`).toEqual([]);
      }
  });
  it("block a flag moved out of the play area or into a wall", () => {
    const base = battleModes(railheadMap, {})[0].map;
    const flag = editorItems(base, {}).find((i) => i.list === "flags")!;
    const out = ok(moveItem(base, {}, flag, 40, 0));
    expect(submittable(layoutChecks(base, out, applyModePatch(base, out)))).toBe(false);
    const wall = base.boxes.find((b) => b.kind === "container" && b.w > 2 && b.d > 2)!;
    const inside = ok(moveItem(base, {}, flag, wall.x, wall.z));
    expect(layoutChecks(base, inside, applyModePatch(base, inside)).some((r) => r.level === "error" && /inside a wall/.test(r.text))).toBe(
      true,
    );
  });
  it("warn when a mirrored map loses its twin, and when new cover blocks a sidecar", () => {
    const base = battleModes(sawmillMap, {})[0].map;
    const shed = editorItems(base, {}).find((i) => i.list === "motorcycles")!;
    const lonely = ok(moveItem(base, {}, shed, shed.x + 6, shed.z));
    expect(layoutChecks(base, lonely, applyModePatch(base, lonely)).some((r) => r.level === "warn" && /no twin/.test(r.text))).toBe(true);
    const ahead = { x: shed.x + Math.sin(shed.yaw!) * 3, z: shed.z - Math.cos(shed.yaw!) * 3 };
    const blocked = ok(addItem(base, {}, "wall", ahead.x, ahead.z));
    const results = layoutChecks(base, blocked, applyModePatch(base, blocked));
    expect(results.some((r) => /blocks a sidecar/.test(r.text) || /can't drive out/.test(r.text))).toBe(true);
  });
  it("let bots walk into both Sawmill blockhouses, where the flags and drops are", () => {
    const base = battleModes(sawmillMap, {})[0].map;
    prepareNavigation(base);
    expect(routeChecks(base, {}, base)!.map((r) => r.text)).toEqual(["Bots can walk from every spawn to every flag"]);
  });
  it("find a flag bots can't walk to", () => {
    const base = battleModes(railheadMap, {})[0].map;
    prepareNavigation(base);
    expect(routeChecks(base, {}, base)!.map((r) => r.text)).toEqual(["Bots can walk from every spawn to every flag"]);
    // A flag inside a ring of walls, wide enough that the nearest walkable spot is inside too.
    const ring: ModePatch = {
      flags: { add: [{ id: "Z", x: 10, z: -10 }] },
      cover: {
        add: [
          { id: "n", kind: "wall", x: 10, z: -16, w: 12, d: 0.5, h: 3 },
          { id: "s", kind: "wall", x: 10, z: -4, w: 12, d: 0.5, h: 3 },
          { id: "w", kind: "wall", x: 4, z: -10, w: 0.5, d: 12, h: 3 },
          { id: "e", kind: "wall", x: 16, z: -10, w: 0.5, d: 12, h: 3 },
        ],
      },
    };
    const map = applyModePatch(base, ring);
    prepareNavigation(map);
    const results = routeChecks(base, ring, map)!;
    expect(results.some((r) => r.level === "error" && /flag z/i.test(r.text))).toBe(true);
  });
});
