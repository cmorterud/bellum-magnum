import { expect, it } from "vitest";
import { phoneBannerHTML, phoneNoticeHTML, needsDesktopNotice, playsAnyway, windowsComputer, type InputSupport } from "./device-gate";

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

it("stops Android phones that say they have a fine pointer, as those with a pen do", () => {
  const pen: InputSupport = { finePointer: true, coarsePointer: true, touchPoints: 5, pointerLock: true, android: true };
  expect(needsDesktopNotice(pen, none)).toBe(true);
  expect(needsDesktopNotice({ ...pen, coarsePointer: false }, none)).toBe(false);
});

it("stops any browser that cannot capture the mouse", () => {
  expect(needsDesktopNotice({ ...desktop, pointerLock: false }, none)).toBe(true);
});

it("is skipped with ?desktop and in automated runs", () => {
  for (const q of ["desktop", "demo", "autoplay&playtest"]) expect(needsDesktopNotice(phone, new URLSearchParams(q))).toBe(false);
});

it("keeps the PC notice on the phone briefing, with share or copy and try anyway", () => {
  const html = phoneNoticeHTML(false);
  expect(html).toContain("Play this on a desktop or laptop");
  expect(html).toContain("made for a keyboard and mouse");
  expect(html).toContain("Copy link");
  expect(html).toContain("Try anyway");
  expect(phoneNoticeHTML(true)).toContain("Share link");
  expect(phoneNoticeHTML(true, true)).toContain("?phone=1");
  expect(phoneNoticeHTML(true, true)).not.toContain("Try anyway");
  // A Windows touchscreen: both.
  expect(phoneNoticeHTML(true, true, true)).toContain("Try anyway");
  expect(phoneNoticeHTML(true, true, true)).toContain("?phone=1");
});

it("opens the website on a phone with the same warning, and a link to send", () => {
  expect(phoneBannerHTML(true, true)).toContain("Play this on a desktop or laptop");
  expect(phoneBannerHTML(true, true)).toContain("Send the link");
  expect(phoneBannerHTML(false, true)).toContain("Copy the link");
});

it("knows a Windows computer from a phone, and lets its next battles through", () => {
  expect(windowsComputer("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0")).toBe(
    true,
  );
  expect(windowsComputer("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36")).toBe(false);
  expect(windowsComputer("Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1")).toBe(
    false,
  );
  expect(needsDesktopNotice({ ...phone, pointerLock: true }, new URLSearchParams({ [playsAnyway]: "1" }))).toBe(false);
});

it("offers the phone version below the warning, only where there is touch", () => {
  const html = phoneBannerHTML(true, true);
  expect(html.indexOf("?phone=1")).toBeGreaterThan(html.indexOf("Send the link"));
  expect(phoneBannerHTML(true, false)).not.toContain("?phone=1");
});
