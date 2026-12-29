import { describe, expect, it } from "vitest";
import { reportProblem, type FieldContext, type LostReport } from "./field-reports";
import { goneMs, OpenPages, renewMs } from "./open-pages";
import { saveKeys, SaveStore } from "./save-store";

const context: FieldContext = {
  ...{ build: "abc1234", platform: "site", map: "ypres", mode: "offensive", quality: "high", gpu: "Apple M3" },
  ...{ coop: false, teamSize: 40, dpr: 2, cores: 8, memory: 8 },
};

function browser() {
  const kept = new Map<string, string>();
  const clock = { t: 1e12 };
  const store = new SaveStore(() => ({
    getItem: (k) => kept.get(k) ?? null,
    setItem: (k, v) => void kept.set(k, v),
    removeItem: (k) => void kept.delete(k),
  }));
  const sent: Omit<LostReport, "kind">[] = [];
  const page = () =>
    new OpenPages(
      (lost) => sent.push(lost),
      () => ({ stage: "battle", seconds: 90, context }),
      store,
      () => clock.t,
    );
  return { kept, clock, sent, page };
}

describe("open pages", () => {
  it("reports a page that went without a word, once", () => {
    const { clock, sent, page, kept } = browser();
    page().note();
    clock.t += goneMs;
    const next = page();
    expect(next.look()).toBe(false);
    expect(sent).toEqual([{ stage: "battle", seconds: 90, context }]);
    expect(reportProblem({ kind: "lost", ...sent[0] })).toBeNull();
    page().look();
    expect(sent).toHaveLength(1);
    expect(kept.has(saveKeys.openPages)).toBe(false);
  });

  it("says nothing of a page that was closed or is open in another tab", () => {
    const { clock, sent, page } = browser();
    const closed = page(),
      other = page(),
      mine = page();
    closed.note();
    closed.clear();
    for (let i = 0; i < 10; i++) {
      other.note();
      mine.note();
      expect(mine.look()).toBe(true);
      clock.t += renewMs;
    }
    expect(sent).toEqual([]);
  });

  it("waits to be sure after a quick reload, then reports", () => {
    const { clock, sent, page } = browser();
    page().note();
    clock.t += 2000;
    const next = page();
    next.note();
    expect(next.look()).toBe(true);
    expect(sent).toEqual([]);
    clock.t += goneMs;
    next.note();
    expect(next.look()).toBe(false);
    expect(sent).toHaveLength(1);
  });

  it("survives anything in the store", () => {
    const { kept, page, sent } = browser();
    for (const odd of ["[]", "3", "{", '{"a":null}', '{"a":{"at":"x"}}']) {
      kept.set(saveKeys.openPages, odd);
      const p = page();
      p.look();
      p.note();
      p.clear();
    }
    expect(sent).toEqual([]);
  });
});
