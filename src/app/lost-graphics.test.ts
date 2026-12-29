import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const error = vi.hoisted(() => vi.fn());
vi.mock("./reports", () => ({ fieldReports: { error } }));
import { lighterAddress, patienceMs, watchGraphics } from "./lost-graphics";

function stage() {
  const heard: Record<string, () => void> = {},
    shown: object[] = [];
  const page = {
    hidden: false,
    seen: () => {},
    addEventListener: (_: string, run: () => void) => void (page.seen = run),
    exitPointerLock: vi.fn(),
    createElement: () => {
      const notice = {
        setAttribute() {},
        querySelector: () => ({ focus() {} }),
        remove: () => void shown.splice(shown.indexOf(notice), 1),
      };
      return notice;
    },
    body: { append: (notice: object) => void shown.push(notice) },
  };
  watchGraphics({ on: (name, run) => void (heard[name] = run) }, page as unknown as Document);
  return { page, shown, lose: () => heard.devicelost(), restore: () => heard.devicerestored() };
}

describe("graphics taken away", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    error.mockClear();
  });

  it("says so, frees the mouse and reports it once when they stay away", () => {
    const { page, shown, lose } = stage();
    lose();
    vi.advanceTimersByTime(patienceMs - 1);
    expect(shown).toHaveLength(0);
    vi.advanceTimersByTime(1);
    page.seen();
    vi.advanceTimersByTime(patienceMs);
    expect(shown).toHaveLength(1);
    expect(page.exitPointerLock).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledOnce();
  });

  it("says nothing when they are back in time, and takes it back when they come late", () => {
    const { shown, lose, restore } = stage();
    lose();
    vi.advanceTimersByTime(1000);
    restore();
    vi.advanceTimersByTime(patienceMs);
    expect(error).not.toHaveBeenCalled();
    lose();
    vi.advanceTimersByTime(patienceMs);
    expect(shown).toHaveLength(1);
    restore();
    expect(shown).toHaveLength(0);
  });

  it("waits for him to come back to a hidden tab", () => {
    const { page, shown, lose } = stage();
    page.hidden = true;
    lose();
    vi.advanceTimersByTime(60_000);
    expect(shown).toHaveLength(0);
    page.hidden = false;
    page.seen();
    vi.advanceTimersByTime(patienceMs);
    expect(shown).toHaveLength(1);
  });

  it("loads the same battle again at Low", () => {
    expect(lighterAddress("https://x.test/?map=verdun&quality=high&play=1")).toBe("https://x.test/?map=verdun&quality=low&play=1");
  });
});
