import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { dearest, judge, limitFor } from "./draw-budget.mjs";
import { offeredMapIds } from "./map-ids.mjs";

const limits = JSON.parse(readFileSync(new URL("draw-budget.json", import.meta.url), "utf8"));
const seen = (map, triangles, draws) => ({ map, triangles, draws, at: { place: "A", facing: "east" } });

test("every battlefield on offer has a limit", () => {
  assert.deepEqual(Object.keys(limits).toSorted(), offeredMapIds.toSorted());
});

test("the dearest view counts, for triangles and draw calls apart", () => {
  const top = dearest([
    { place: "A", triangles: 900, draws: 40 },
    { place: "B", triangles: 1000, draws: 30 },
  ]);
  assert.equal(top.triangles, 1000);
  assert.equal(top.draws, 40);
  assert.equal(top.at.place, "B");
});

test("what was drawn when a limit was set fits it, and a tenth more does not", () => {
  const limit = { verdun: limitFor({ triangles: 4_490_000, draws: 471 }) };
  assert.deepEqual(judge([seen("verdun", 4_490_000, 471)], limit).over, []);
  assert.equal(judge([seen("verdun", 4_940_000, 471)], limit).over.length, 1);
  assert.equal(judge([seen("verdun", 4_490_000, 520)], limit).over.length, 1);
});

test("a map without a limit fails, and one far under is named", () => {
  assert.match(judge([seen("somme", 1000, 10)], {}).over[0], /somme has no limit/);
  assert.deepEqual(judge([seen("verdun", 500, 95)], { verdun: { triangles: 1000, draws: 100 } }).roomy, ["verdun"]);
});
