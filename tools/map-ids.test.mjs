import assert from "node:assert/strict";
import { test } from "node:test";
import { listedIds, mapIds, offeredMapIds } from "./map-ids.mjs";

test("reads the battlefields in the briefing's order, each with a folder", () => {
  assert.deepEqual(
    listedIds('import { b } from "./b-side/card";\nimport { a } from "./a/card";\nconst list = [\n  b,\n  a,\n] as const;'),
    ["b-side", "a"],
  );
  assert.deepEqual([...offeredMapIds, "test-yard"].sort(), [...mapIds].sort());
  assert.equal(offeredMapIds[0], "fort-vaux");
});
