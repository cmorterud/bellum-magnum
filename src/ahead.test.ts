import { afterEach, expect, test, vi } from "vitest";

// The frame's side: src/ahead.ts reads what page it is on as it loads.
async function page(name: string, inert: boolean) {
  vi.resetModules();
  const frame = { inert, remove: vi.fn() },
    heard = new Map<string, (event: object) => void>(),
    own: Record<string, unknown> = { name, parent: {}, frameElement: frame };
  vi.stubGlobal("window", own);
  vi.stubGlobal("addEventListener", (type: string, hear: (event: object) => void) => heard.set(type, hear));
  vi.stubGlobal("removeEventListener", (type: string) => heard.delete(type));
  vi.stubGlobal("location", { origin: "https://game.example" });
  vi.stubGlobal("document", { querySelector: () => null });
  const ahead = await import("./ahead"),
    { behind } = await import("./engine/sliced-work");
  return { ...ahead, behind, frame, heard, own: own as { battleAhead?: { go(): void } } };
}
afterEach(() => vi.unstubAllGlobals());

test("only the website's own hidden frame waits for Play", async () => {
  expect((await page("battle-ahead", true)).ahead).toMatchObject({ waiting: true, misplaced: false });
  expect((await page("", true)).ahead).toMatchObject({ waiting: false, misplaced: false });
});

test("a page the battle opens in the shown frame belongs in the whole tab", async () => {
  expect((await page("battle-ahead", false)).ahead).toMatchObject({ waiting: false, misplaced: true });
});

test("it works in short slices until Play is pressed, then at full speed", async () => {
  const { ahead, waitForPlay, behind, own, heard } = await page("battle-ahead", true),
    pressed = vi.fn();
  waitForPlay(pressed);
  let played = false;
  void ahead.played.then(() => (played = true));
  await Promise.resolve();
  expect([behind.on, played, pressed.mock.calls.length]).toEqual([true, false, 0]);
  own.battleAhead!.go();
  await Promise.resolve();
  expect([behind.on, ahead.waiting, played, pressed.mock.calls.length]).toEqual([false, false, true, 1]);
  // From here on it is the player's battle: a script error does not take it away.
  expect(heard.size).toBe(0);
});

test("anything that goes wrong before Play takes the frame away, and never afterwards", async () => {
  for (const trouble of ["error", "unhandledrejection", "webglcontextlost"]) {
    const { waitForPlay, frame, heard, own } = await page("battle-ahead", true);
    waitForPlay(() => {});
    heard.get(trouble)!({ target: own });
    expect(frame.remove).toHaveBeenCalledOnce();
    expect(own.battleAhead).toBeUndefined();
  }
  const { waitForPlay, giveUpAhead, frame, own } = await page("battle-ahead", true);
  waitForPlay(() => {});
  own.battleAhead!.go();
  giveUpAhead();
  expect(frame.remove).not.toHaveBeenCalled();
});

test("what an ad blocker stops or an extension breaks is no trouble of the battle's", async () => {
  const { waitForPlay, frame, heard } = await page("battle-ahead", true);
  waitForPlay(() => {});
  const fail = heard.get("error")!;
  fail({ target: { src: "https://static.cloudflareinsights.com/beacon.min.js" } });
  fail({ filename: "chrome-extension://abc/content.js", message: "Uncaught TypeError" });
  fail({ message: "Script error." });
  expect(frame.remove).not.toHaveBeenCalled();
  fail({ target: { src: "https://game.example/assets/main.js" } });
  expect(frame.remove).toHaveBeenCalledOnce();
});

test.each([
  { filename: "https://game.example/assets/main.js", message: "Uncaught TypeError" },
  { filename: "blob:https://game.example/1234", message: "Uncaught TypeError" },
  { target: { href: "https://game.example/assets/main.css" } },
])("the game's own failure takes the frame away: %o", async (event) => {
  const { waitForPlay, frame, heard } = await page("battle-ahead", true);
  waitForPlay(() => {});
  heard.get("error")!(event);
  expect(frame.remove).toHaveBeenCalledOnce();
});
