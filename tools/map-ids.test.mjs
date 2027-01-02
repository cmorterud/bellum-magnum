import assert from "node:assert/strict";
import { test } from "node:test";
import { listedIds, mapIds, offeredMapIds, pickerMapIds } from "./map-ids.mjs";

test("reads the battlefields in the briefing's order, each with a folder", () => {
  assert.deepEqual(
    listedIds('import { b } from "./b-side/card";\nimport { a } from "./a/card";\nconst list = [\n  b,\n  a,\n] as const;'),
    ["b-side", "a"],
  );
  assert.deepEqual([...offeredMapIds, "test-yard"].sort(), [...mapIds].sort());
  assert.equal(offeredMapIds[0], "fort-vaux");
});

test("a battlefield for phones only is in the picker only while it is open", () => {
  assert.ok(!pickerMapIds("verdun").includes("souville"));
  assert.ok(pickerMapIds("verdun").includes("verdun"));
  assert.deepEqual(
    pickerMapIds("souville"),
    offeredMapIds.filter((id) => id !== "last-trench"),
  );
  assert.ok(pickerMapIds("last-trench").includes("last-trench"));
});
