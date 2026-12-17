import { describe, it, expect } from "vitest";
import { markTrainingDone, shownHints, trainingDone } from "./onboarding";
import { recordTrialTime } from "./training-trial";
import { controlHints } from "./control-hints";
import { freshControls } from "./controls";

const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
};

describe("first-time onboarding", () => {
  it("counts the course as done once it is marked", () => {
    const store = memory();
    expect(trainingDone(store)).toBe(false);
    markTrainingDone(store);
    expect(trainingDone(store)).toBe(true);
  });
  it("counts a recorded course time as trained and survives blocked storage", () => {
    const store = memory();
    recordTrialTime(9000, store);
    expect(trainingDone(store)).toBe(true);
    const blocked = {
      getItem: () => {
        throw Error("blocked");
      },
      setItem: () => {
        throw Error("blocked");
      },
    };
    expect(trainingDone(blocked)).toBe(false);
    expect(() => markTrainingDone(blocked)).not.toThrow();
    expect(trainingDone(undefined)).toBe(false);
  });
  it("trims the controls strip to kit and vehicle controls once trained, but never in training", () => {
    const settings = freshControls();
    const foot = controlHints(settings, { kind: "foot" }),
      tank = controlHints(settings, { kind: "tank" });
    expect(shownHints(foot, false, false)).toEqual(foot);
    expect(shownHints(foot, true, true)).toEqual(foot);
    expect(shownHints(foot, true, false)).toEqual([]);
    expect(shownHints(controlHints(settings, { kind: "foot", flame: true }), true, false).map((h) => h.text)).toEqual(["LMB FLAME"]);
    expect(shownHints(tank, true, false).every((h) => h.context)).toBe(true);
    expect(shownHints(tank, true, false).length).toBeGreaterThan(0);
  });
});
