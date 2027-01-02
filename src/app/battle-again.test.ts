import { afterEach, beforeEach, expect, it, vi } from "vitest";

// "Play again" and Restart: nothing heavy at the press, and always a battle at the end.
const now = vi.hoisted(() => ({
  log: [] as string[],
  started: true,
  mouse: true,
  fails: false,
  offered: undefined as (() => void) | undefined,
  canvas: {} as { requestPointerLock?: () => void },
}));
const say = (what: string) => now.log.push(what);
vi.mock("./battle-flow", () => ({
  start: () => say("start"),
  settleBattle: () => say("settled"),
  *makeBattleAhead() {
    say("soldiers");
    yield "soldiers";
    if (now.fails) throw Error("no room");
  },
}));
vi.mock("./battle-state", () => ({
  renderer: { app: { autoRender: true }, canvas: now.canvas, map: { destruction: { revision: 3 } } },
  get started() {
    return now.started;
  },
  setStarted: (on: boolean) => (now.started = on),
  setFramesHeld: (on: boolean) => say(on ? "held" : "let go"),
}));
vi.mock("./loading", () => ({ coveredSliceMs: 34, showBuilding: () => {}, coveredFrame: async () => say("frame") }));
vi.mock("./page-map", () => ({ map: { id: "railhead", boxes: [] }, pageCoopMode: undefined, training: undefined }));
vi.mock("./params", () => ({ coopMode: false, demo: false }));
vi.mock("./reports", () => ({ fieldReports: { error: () => say("reported") } }));
vi.mock("../loading-cover", () => ({
  raiseCover: () => say("cover"),
  coverProgress: () => {},
  coverReady: (_label: string, go: () => void) => (now.offered = go),
}));
vi.mock("../render/battlefield", () => ({
  *rebuildMapSteps() {
    say("map");
    yield "boxes";
  },
}));
vi.mock("../destruction", () => ({ runtimeMap: (map: unknown) => map }));
vi.mock("../pads", () => ({ pads: { active: false } }));
vi.mock("../phone-visit", () => ({ phoneVisit: { on: false } }));
vi.mock("../site/card", () => ({ coverCard: () => ({}) }));
vi.mock("../site/catalogue", () => ({ fieldById: () => ({}), modeOf: () => ({ id: "default" }) }));
const { startAgain } = await import("./battle-again");

beforeEach(() => {
  Object.assign(now, { log: [], started: true, mouse: true, fails: false, offered: undefined });
  now.canvas.requestPointerLock = () => say("mouse");
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => setTimeout(f));
  vi.stubGlobal("document", {
    hidden: false,
    get pointerLockElement() {
      return now.mouse ? now.canvas : null;
    },
  });
});

afterEach(() => void vi.unstubAllGlobals());

it("raises the cover at the press, and builds behind it", async () => {
  startAgain();
  expect(now.log).toEqual(["cover", "settled", "held"]);
  // A second press changes nothing.
  startAgain();
  await vi.waitFor(() => expect(now.log.at(-1)).toBe("start"));
  expect(now.log).toEqual(["cover", "settled", "held", "map", "soldiers", "let go", "frame", "let go", "start"]);
});

it("offers a button when the mouse is not in hand", async () => {
  now.mouse = false;
  startAgain();
  expect(now.log).toContain("mouse");
  await vi.waitFor(() => expect(now.offered).toBeDefined());
  expect(now.log).not.toContain("start");
  now.offered!();
  expect(now.log.at(-1)).toBe("start");
});

it("still starts a battle when the building fails", async () => {
  now.fails = true;
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  startAgain();
  await vi.waitFor(() => expect(now.log.at(-1)).toBe("start"));
  expect(now.log).toContain("reported");
  quiet.mockRestore();
});

it("starts at once where no battle has been fought yet", () => {
  now.started = false;
  startAgain();
  expect(now.log).toEqual(["start"]);
});
