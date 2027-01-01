import { expect, it } from "vitest";
import { slowPhoneRules, SlowWatch, weakPhoneRules } from "./slow-watch";
import { accelerationSteps } from "./slow-help";

const play = (watch: SlowWatch, ms: number, seconds: number) => {
  let told = 0;
  for (let t = 0; t < seconds * 1000; t += ms) if (watch.frame(ms)) told++;
  return told;
};

it("speaks once, after half a minute at about 5 frames a second", () => {
  const watch = new SlowWatch();
  expect(play(watch, 200, 20)).toBe(0);
  expect(play(watch, 200, 8)).toBe(1);
  expect(play(watch, 200, 120)).toBe(0);
});

it("says nothing of a slow start, a freeze, a page put aside or a merely slow battle", () => {
  const watch = new SlowWatch();
  expect(play(watch, 300, 9)).toBe(0);
  for (let i = 0; i < 10; i++) {
    expect(watch.frame(1400)).toBe(false);
    expect(watch.frame(60_000)).toBe(false);
    expect(play(watch, 70, 15)).toBe(0);
  }
});

it("takes a phone for a weak one far below 30 frames a second, which a good one is held to while it saves its battery", () => {
  expect(play(new SlowWatch(weakPhoneRules), 1000 / 30, 120)).toBe(0);
  expect(play(new SlowWatch(weakPhoneRules), 45, 45)).toBe(1);
});

it("tells a phone that stays slow from one with a slow spell", () => {
  const slow = new SlowWatch(slowPhoneRules),
    fine = new SlowWatch(slowPhoneRules);
  expect(play(slow, 45, 24)).toBe(0);
  expect(play(slow, 45, 20)).toBe(1);
  for (let i = 0; i < 5; i++) {
    expect(play(fine, 45, 14)).toBe(0);
    expect(play(fine, 20, 30)).toBe(0);
  }
});

it("knows where each desktop browser keeps the setting, and where there is none", () => {
  const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
  expect(accelerationSteps(chrome)).toContain("In Chrome");
  expect(accelerationSteps(`${chrome} Edg/143.0.0.0`)).toContain("In Edge");
  expect(accelerationSteps(`${chrome} OPR/120.0.0.0`)).toContain("your browser");
  expect(accelerationSteps("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0")).toContain("In Firefox");
  expect(
    accelerationSteps(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
    ),
  ).toBeUndefined();
  expect(accelerationSteps(chrome.replace("Windows NT 10.0; Win64; x64", "X11; CrOS x86_64 14541.0.0"))).toBeUndefined();
  expect(accelerationSteps(chrome.replace("Safari", "Mobile Safari"))).toBeUndefined();
});
