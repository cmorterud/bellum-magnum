import { expect, test } from "vitest";
import { saveKeys } from "../save-store";
import { madeFrom, roomToBuild } from "./battle-ahead";

const able = { hardwareConcurrency: 8, deviceMemory: 8, webdriver: false } as Navigator & { deviceMemory: number };
const none = new URLSearchParams();

test("only a computer with room to spare builds a battle nobody has asked for", () => {
  expect(roomToBuild(able, false, none)).toBe(true);
  // Safari and Firefox don't say how much memory there is.
  expect(roomToBuild({ hardwareConcurrency: 8, webdriver: false } as Navigator, false, none)).toBe(true);
  // A slow graphics chip lives on the computer's memory.
  expect(roomToBuild(able, true, none)).toBe(true);
  expect(roomToBuild({ ...able, deviceMemory: 4 }, true, none)).toBe(false);
  expect(roomToBuild({ ...able, deviceMemory: 4 }, false, none)).toBe(true);
  expect(roomToBuild({ ...able, hardwareConcurrency: 2 }, false, none)).toBe(false);
  expect(roomToBuild({ ...able, deviceMemory: 2 }, false, none)).toBe(false);
  expect(roomToBuild({ ...able, connection: { saveData: true } } as unknown as Navigator, false, none)).toBe(false);
});

test("the checks' browsers build ahead only when asked, and ?ahead=0 never does", () => {
  const checked = { ...able, webdriver: true };
  expect(roomToBuild(checked, false, none)).toBe(false);
  expect(roomToBuild(checked, false, new URLSearchParams("ahead=1"))).toBe(true);
  expect(roomToBuild(able, false, new URLSearchParams("ahead=0"))).toBe(false);
});

test("another address, or another setting the battle reads, is another battle", () => {
  const kept: Record<string, string> = {},
    store = { get: (key: string) => kept[key] ?? null },
    query = new URLSearchParams("map=railhead&play=1"),
    made = madeFrom(query, store);
  expect(madeFrom(new URLSearchParams("map=railhead&play=1"), store)).toBe(made);
  expect(madeFrom(new URLSearchParams("map=verdun&play=1"), store)).not.toBe(made);
  for (const key of ["loadout", "side", "difficulty", "controls", "quality", "career"] as const) {
    kept[saveKeys[key]] = "changed";
    expect(madeFrom(query, store), key).not.toBe(made);
    delete kept[saveKeys[key]];
  }
  // Bookkeeping changes by itself while he reads.
  kept[saveKeys.lastHere] = kept[saveKeys.openPages] = kept[saveKeys.chip] = "changed";
  expect(madeFrom(query, store)).toBe(made);
});
