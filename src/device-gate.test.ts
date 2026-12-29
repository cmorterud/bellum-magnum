import { expect, it } from "vitest";
import { phoneBannerHTML, phoneNoticeHTML, needsDesktopNotice, type InputSupport } from "./device-gate";

const none = new URLSearchParams();
const desktop: InputSupport = { finePointer: true, coarsePointer: false, touchPoints: 0, pointerLock: true };
const phone: InputSupport = { finePointer: false, coarsePointer: true, touchPoints: 5, pointerLock: false };

it("lets desktops, touchscreen laptops and tablets with a mouse straight through", () => {
  expect(needsDesktopNotice(desktop, none)).toBe(false);
  expect(needsDesktopNotice({ ...desktop, touchPoints: 10 }, none)).toBe(false);
  expect(needsDesktopNotice({ finePointer: true, coarsePointer: true, touchPoints: 5, pointerLock: true }, none)).toBe(false);
});

it("stops phones, and touch tablets that have no mouse", () => {
  expect(needsDesktopNotice(phone, none)).toBe(true);
  expect(needsDesktopNotice({ ...phone, pointerLock: true }, none)).toBe(true);
  expect(needsDesktopNotice({ finePointer: false, coarsePointer: false, touchPoints: 5, pointerLock: true }, none)).toBe(true);
});

it("stops any browser that cannot capture the mouse", () => {
  expect(needsDesktopNotice({ ...desktop, pointerLock: false }, none)).toBe(true);
});

it("is skipped with ?desktop and in automated runs", () => {
  for (const q of ["desktop", "demo", "autoplay&playtest"]) expect(needsDesktopNotice(phone, new URLSearchParams(q))).toBe(false);
});

it("keeps the PC notice on the phone briefing, with share or copy and try anyway", () => {
  const html = phoneNoticeHTML(false);
  expect(html).toContain("can't play this on a phone or tablet");
  expect(html).toContain("needs a computer with a keyboard and mouse");
  expect(html).toContain("Copy link");
  expect(html).toContain("Try anyway");
  expect(phoneNoticeHTML(true)).toContain("Share link");
});

it("opens the website on a phone with the same warning, and a link to send", () => {
  expect(phoneBannerHTML(true)).toContain("can't play this on a phone or tablet");
  expect(phoneBannerHTML(true)).toContain("Send the link");
  expect(phoneBannerHTML(false)).toContain("Copy the link");
});
