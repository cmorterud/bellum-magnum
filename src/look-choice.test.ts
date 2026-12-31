import { afterEach, expect, it, vi } from "vitest";
import { chosenLook, startingLook } from "./look-choice";
import { saveKeys } from "./save-store";

afterEach(() => vi.unstubAllGlobals());
const saved = (look: string | null) =>
  vi.stubGlobal("localStorage", { getItem: (key: string) => (key === saveKeys.look ? look : null), setItem() {}, removeItem() {} });

it("starts everyone with the poster, and keeps the look a player chose", () => {
  expect(startingLook).toBe("poster");
  for (const none of [null, "", "novel"]) {
    saved(none);
    expect(chosenLook()).toBe("poster");
  }
  saved("comic");
  expect(chosenLook()).toBe("comic");
  saved("poster");
  expect(chosenLook()).toBe("poster");
});
