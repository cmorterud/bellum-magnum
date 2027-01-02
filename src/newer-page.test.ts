import { afterEach, describe, expect, it, vi } from "vitest";
import { fileLost, openNewerPage, type PageAround } from "./newer-page";

// Most files keep their names from one release to the next.
const html = (name: string) =>
  ["shared-1.js", name].map((file) => `<script type="module" crossorigin src="/assets/${file}"></script>`).join("");
function tab(answer: () => Promise<{ ok: boolean; text: () => Promise<string> }>, state: unknown = { game: true }) {
  const history = { state, replaceState: (s: unknown) => (history.state = s) },
    reload = vi.fn();
  const page = {
    document: { querySelectorAll: () => ["shared-1.js", "index-old.js"].map((file) => ({ getAttribute: () => `/assets/${file}` })) },
    history,
    location: { reload },
    fetch: answer,
  } as unknown as PageAround;
  return { page, history, reload };
}
const says =
  (text: string, ok = true) =>
  async () => ({ ok, text: async () => text });

describe("a tab from before a release whose files are gone", () => {
  it("opens the new page, and keeps what the address's history held", async () => {
    const { page, history, reload } = tab(says(html("index-new.js")));
    expect(await openNewerPage("/", page)).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
    expect(history.state).toEqual({ game: true, newerPage: 1 });
  });
  it.each([
    ["the page is the newest", says(html("index-old.js"))],
    ["the site is down", says(html("index-new.js"), false)],
    ["another page answers, such as a hotel's sign-in", says("<h1>Sign in</h1>")],
    [
      "there is no connection",
      async () => {
        throw new TypeError("Failed to fetch");
      },
    ],
  ])("stays when %s", async (_, answer) => {
    const { page, reload } = tab(answer);
    expect(await openNewerPage("/", page)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
  it("does not go round for ever when it keeps getting the older page", async () => {
    const { page, reload } = tab(says(html("index-new.js")), { newerPage: 2 });
    expect(await openNewerPage("/", page)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("a file lost on the way", () => {
  afterEach(() => void vi.useRealTimers());
  const same = says(html("index-old.js"));
  it("opens the same page once more, and only once", async () => {
    const { page, history, reload } = tab(same);
    expect(await openNewerPage("/", page, true)).toBe(true);
    expect(history.state).toEqual({ game: true, openedAgain: true });
    expect(await openNewerPage("/", page, true)).toBe(false);
    expect(reload).toHaveBeenCalledOnce();
  });
  it("waits a little for a connection that dropped", async () => {
    vi.useFakeTimers();
    let asked = 0;
    const { page, reload } = tab(async () => {
      if (++asked < 3) throw new TypeError("Failed to fetch");
      return same();
    });
    const opened = openNewerPage("/", page, true);
    await vi.runAllTimersAsync();
    expect(await opened).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
  });
  it("gives up on one that stays away", async () => {
    vi.useFakeTimers();
    const { page, reload } = tab(async () => {
      throw new TypeError("Failed to fetch");
    });
    const opened = openNewerPage("/", page, true);
    await vi.runAllTimersAsync();
    expect(await opened).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
  it("is told from a fault in the code", () => {
    for (const text of [
      "Failed to fetch dynamically imported module: https://x/assets/a.js",
      "error loading dynamically imported module: https://x/assets/a.js",
      "Importing a module script failed.",
      "Unable to preload CSS for /assets/a.css",
    ])
      expect(fileLost(new TypeError(text)), text).toBe(true);
    expect(fileLost(new Error("WebGL 2 is not supported"))).toBe(false);
  });
});
