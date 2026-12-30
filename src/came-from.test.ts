import { expect, it } from "vitest";
import { cameFrom, fromPattern, linkName } from "./came-from";

function tab() {
  const kept = new Map<string, string>();
  return () => ({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
}

it("remembers the link for as long as the tab is open", () => {
  const storage = tab();
  expect(cameFrom("", storage)).toBe("");
  expect(cameFrom("?from=ig-40-soldiers", storage)).toBe("ig-40-soldiers");
  // The battle's address no longer has it.
  expect(cameFrom("?map=verdun&play=1", storage)).toBe("ig-40-soldiers");
  expect(cameFrom("?from=yt-40-soldiers", storage)).toBe("yt-40-soldiers");
  expect(cameFrom("", tab())).toBe("");
});
it("makes a name out of anything", () => {
  expect(linkName(" IG 40_Soldiers! ")).toBe("ig-40-soldiers");
  for (const text of [null, "", "<b>", "é", "-".repeat(90), "a ".repeat(90)]) expect(linkName(text)).toMatch(fromPattern);
});
it("does without storage", () => {
  const none = () => {
    throw new Error("blocked");
  };
  expect(cameFrom("?from=ig-a", none)).toBe("ig-a");
  expect(cameFrom("", none)).toBe("");
});
