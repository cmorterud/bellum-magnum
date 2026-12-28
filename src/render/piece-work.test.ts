import { expect, it, vi } from "vitest";
import type { Destructible } from "../destruction";
import type { Renderer } from "../rendering";
import { canWait, drawWaitingPieces, pieceRules, PieceWork } from "./piece-work";

const wall = (id: string, stage = 1) =>
  ({ id, stage, original: { x: 0, z: 0, architecture: { part: "wall" } } }) as unknown as Destructible;

function setup(ids: string[]) {
  const objects = Object.fromEntries(ids.map((id) => [id, wall(id)])),
    failing: Record<string, number> = {},
    held = new Set<string>(),
    made: string[] = [],
    self = {
      pieceWork: new PieceWork(),
      map: { destruction: { objects, failing } },
      kitCollapseView: { holds: (id: string) => held.has(id) },
      buildDestructible: (o: Destructible) => made.push(o.id) > 0,
      queueWorldBatch: vi.fn(),
      worldBatch: () => 4,
    };
  for (const id of ids) self.pieceWork.waiting.add(id);
  return { self: self as unknown as Renderer, failing, held, made, objects };
}

it("spreads the pieces a shell cracked over frames, as far as the time goes", () => {
  const { self, made } = setup(["a", "b", "c", "d", "e"]);
  let clock = 0;
  const now = () => (clock += pieceRules.budgetMs / 2);
  drawWaitingPieces(self, false, undefined, now);
  const first = made.length;
  expect(first).toBeGreaterThan(0);
  expect(first).toBeLessThan(5);
  while (self.pieceWork.waiting.size) drawWaitingPieces(self, false, undefined, now);
  expect(made).toEqual(["a", "b", "c", "d", "e"]);
  expect(self.queueWorldBatch).toHaveBeenCalledWith(4);
});

it("leaves the frame a shell lands in alone, but not for ever", () => {
  const { self, made } = setup(["a"]);
  for (let i = 0; i < pieceRules.mostWait; i++) expect(drawWaitingPieces(self, true)).toBe(0);
  expect(drawWaitingPieces(self, true)).toBe(1);
  expect(made).toEqual(["a"]);
});

it("keeps a falling piece waiting, and draws it if it stays up after all", () => {
  const { self, made, failing, held } = setup(["a", "b", "c"]);
  failing.a = 10;
  held.add("b");
  drawWaitingPieces(self, false);
  expect(made).toEqual(["c"]);
  delete failing.a;
  held.clear();
  drawWaitingPieces(self, false);
  expect(made).toEqual(["c", "a", "b"]);
});

it("lets damaged pieces wait, never one that is gone or a tree", () => {
  expect(canWait(wall("a"))).toBe(true);
  expect(canWait(wall("a", 2))).toBe(false);
  expect(canWait({ id: "t", stage: 1, original: { kind: "tree" } } as unknown as Destructible)).toBe(false);
  expect(canWait({ id: "r", stage: 0, original: { kind: "rubble" } } as unknown as Destructible)).toBe(true);
});
