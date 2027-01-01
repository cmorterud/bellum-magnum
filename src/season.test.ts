import { expect, it } from "vitest";
import { season, seasonAt, christmasEnds } from "./season";

it("keeps Christmas until the end of 6 January in Detroit, and then stops by itself", () => {
  expect(seasonAt(christmasEnds - 1, "?map=sawmill")).toBe("christmas");
  expect(seasonAt(christmasEnds, "?map=sawmill")).toBeUndefined();
  expect(new Date(christmasEnds - 1).toLocaleDateString("en-US", { timeZone: "America/Detroit" })).toBe("1/6/2027");
});

it("shows it on any day to whoever asks, and never to whoever asks not to", () => {
  expect(seasonAt(christmasEnds + 1, "?season=christmas")).toBe("christmas");
  expect(seasonAt(0, "?season=0")).toBeUndefined();
});

it("leaves servers, tests and our own checks in the ordinary year, whatever the date", () => {
  expect(seasonAt(0, undefined)).toBeUndefined();
  expect(seasonAt(0, "?map=sawmill&autoplay&playtest")).toBeUndefined();
  expect(seasonAt(0, "?map=sawmill&renderReview")).toBeUndefined();
  expect(season).toBeUndefined();
});
