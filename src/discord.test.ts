import { expect, test } from "vitest";
import { discordUrl } from "./discord";

const url = "https://discord.gg/abc";

test("an invite is shown until it runs out, and never after", () => {
  const invite = { url, ends: "2027-01-31T00:00:00Z" };
  expect(discordUrl(Date.parse("2027-01-30T23:59:59Z"), invite)).toBe(url);
  expect(discordUrl(Date.parse("2027-01-31T00:00:00Z"), invite)).toBeUndefined();
});

test("an invite without an end is always shown", () => {
  expect(discordUrl(Date.parse("2040-01-01T00:00:00Z"), { url })).toBe(url);
});
