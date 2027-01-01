import { expect, it, vi } from "vitest";
import { browserScriptError } from "./browser-script-error";
import { FieldReporter } from "./field-reports";
import { Visits } from "./visits";

const context = {
  build: "abc1234",
  platform: "site",
  map: "sawmill",
  mode: "ctf",
  quality: "low",
  gpu: "Apple GPU",
  coop: false,
  teamSize: 12,
  dpr: 3,
  cores: 4,
  memory: 0,
};
const iPhone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const chrome = `${iPhone} CriOS/153.0.8010.24 Mobile/15E148 Safari/604.1`,
  google = `${iPhone} GSA/400.0.1 Mobile/15E148 Safari/604.1`,
  safari = `${iPhone} Version/18.7 Mobile/15E148 Safari/604.1`;

const overflow = (stack: string) => Object.assign(new RangeError("Maximum call stack size exceeded."), { stack });
const message = "RangeError: Maximum call stack size exceeded.",
  page = "https://bellummagnum.com/?phone=1&map=sawmill";
const theirs = { message, filename: page, lineno: 199, colno: 39, error: overflow(`Qk@${page}:199:39\nOk@${page}:199:63`) };
const ours = { ...theirs, error: overflow("step@https://bellummagnum.com/assets/main-D5KEq4uB.js:12:345") };

it("knows the script that Chrome and the Google app add on an iPhone", () => {
  expect(browserScriptError(theirs, chrome)).toBe(true);
  expect(browserScriptError(theirs, google)).toBe(true);
  expect(browserScriptError({ message }, chrome)).toBe(true);
});

it("still tells of the game's own errors, and of any in Safari", () => {
  expect(browserScriptError(ours, chrome)).toBe(false);
  expect(browserScriptError({ message, filename: "https://bellummagnum.com/assets/main-D5KEq4uB.js" }, chrome)).toBe(false);
  expect(browserScriptError({ ...theirs, message: "TypeError: x is undefined" }, chrome)).toBe(false);
  expect(browserScriptError(theirs, safari)).toBe(false);
});

it("is left out of the field reports and the visit, which still hear of ours", () => {
  vi.useFakeTimers();
  vi.stubGlobal("navigator", { userAgent: chrome });
  const reports: string[] = [],
    visit: string[] = [],
    heard: ((e: unknown) => void)[] = [];
  const target = {
    addEventListener: (type: string, hear: (e: unknown) => void) => void (type === "error" && heard.push(hear)),
    location: { pathname: "/" },
  } as unknown as Window;
  const visits = new Visits((body) => visit.push(JSON.parse(body).step), "abc1234", { get: () => null, set: () => {} } as never);
  visits.install(target);
  visits.touch();
  new FieldReporter(
    (body) => reports.push(body),
    () => context,
  ).install(target);
  expect(heard).toHaveLength(2);
  for (const hear of heard) hear(theirs);
  expect(reports).toEqual([]);
  expect(visit).toEqual(["here"]);
  for (const hear of heard) hear(ours);
  expect(reports).toHaveLength(1);
  expect(visit).toEqual(["here", "error"]);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
