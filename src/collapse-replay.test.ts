import { expect, it } from "vitest";
import { replayDestruction, runtimeMap, type DestructionChange } from "./destruction";
import { testYard, type MapDefinition } from "./map";

const map: MapDefinition = {
  ...testYard,
  boxes: [{ id: "pillbox-wall", kind: "concrete", x: 0, z: 0, w: 4, d: 0.8, h: 2 }],
};
const heaps = ["rubble-pillbox-wall-0", "rubble-pillbox-wall-1"];
const collapse = (raised: string[]): DestructionChange => ({
  revision: 1,
  kind: "artillery",
  at: { x: 0, y: 0, z: 0 },
  crater: null,
  terrain: [],
  objects: [{ id: "pillbox-wall", hp: 0, stage: 2 }, ...raised.map((id) => ({ id, hp: 110, stage: 0 }))],
  patches: [],
});

it("shows only the rubble heaps the server's collapse raised", () => {
  for (const raised of [heaps, heaps.slice(0, 1), []]) {
    const screen = runtimeMap(map);
    expect(replayDestruction(screen, collapse(raised))).toBe(true);
    expect(screen.boxes.map((b) => b.id).filter((id) => id !== "pillbox-wall")).toEqual(raised);
    expect(Object.keys(screen.destruction!.objects).filter((id) => id !== "pillbox-wall")).toEqual(raised);
  }
});
