import { expect, it } from "vitest";
import { countLines, isGameSource, linesBadge, shortCount } from "./line-count-plugin";

it("counts lines with or without a newline at the end", () => {
  expect(["", "a", "a\n", "a\n\nb"].map(countLines)).toEqual([0, 1, 1, 3]);
});

it("counts the game's code and styles, not its tests or data", () => {
  expect(["main.ts", "style.css", "main.test.ts", "verdun.json"].filter(isGameSource)).toEqual(["main.ts", "style.css"]);
});

it("shortens thousands to a k, rounded down", () => {
  expect([999, 1000, 175_976].map(shortCount)).toEqual(["999", "1k", "175k"]);
  expect(linesBadge(175_976)).toEqual({ schemaVersion: 1, label: "lines of code", message: "175k", color: "blue" });
});
