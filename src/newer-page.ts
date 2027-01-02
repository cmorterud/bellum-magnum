// A tab opened before a release asks for files that go a day after the next one
// (--old-asset-ttl in .github/workflows/ci.yml). A Chromebook left open overnight
// pressed Play and was told that the game's files didn't arrive (2026-12-29).
// The new page has files of its own, so the tab goes there by itself. The
// battle he chose is in the address by then.
//
// A file can also be lost on the way, on a connection that drops for a moment. A
// player was told so, and his own "Try again" then opened the battle in 7 seconds
// (2027-01-01). A browser may keep a lost script as lost until
// the page is opened anew, so the page does that by itself, once.
import { coverProgress } from "./loading-cover";

export interface PageAround {
  document: Pick<Document, "querySelectorAll">;
  history: Pick<History, "state" | "replaceState">;
  location: Pick<Location, "reload">;
  fetch: (url: string, init: RequestInit) => Promise<Pick<Response, "ok" | "text">>;
}

/** A server that still hands out an older page must not send him round for ever. */
const mostTries = 2;
const patienceMs = 5000;
/** How long a connection that dropped may take to come back before he is told, and how often it is tried, ms. */
const backWithinMs = 8000,
  askEveryMs = 1500;

/** Whether this is a file that didn't come, in the words of Chrome, Firefox, Safari or our build tool, and no fault in the code. */
export const fileLost = (error: unknown) =>
  /dynamically imported module|Importing a module script failed|Failed to fetch|NetworkError|Load failed|Unable to preload CSS/i.test(
    String(error),
  );

/**
 * Loads this address again when the site has a newer page than this one; false when it has none, or doesn't answer.
 * When a file was `lost` the same page will do too, once, and the site has a few seconds to answer.
 */
export async function openNewerPage(url: string, page: PageAround = window, lost = false): Promise<boolean> {
  for (const end = Date.now() + backWithinMs; ; ) {
    const site = await ask(url, page, lost);
    if (site !== "silent") return site === "opening";
    if (!lost || Date.now() + askEveryMs > end) return false;
    await new Promise((done) => setTimeout(done, askEveryMs));
  }
}

async function ask(url: string, page: PageAround, lost: boolean): Promise<"opening" | "nothing newer" | "silent"> {
  try {
    const mine = [...page.document.querySelectorAll('script[type="module"][src*="/assets/"]')].map(
        (script) => script.getAttribute("src")!.split("/").at(-1)!,
      ),
      tries = Number(page.history.state?.newerPage ?? 0);
    if (tries >= mostTries) return "nothing newer";
    const answer = await page.fetch(url, { cache: "no-store", signal: AbortSignal.timeout(patienceMs) });
    if (!answer.ok) return "silent";
    const html = await answer.text();
    // An error page of somebody else's names no script of ours, nor does a hotel's sign-in page.
    // Most of the scripts are the same from one release to the next.
    if (!html.includes("/assets/")) return "nothing newer";
    const newer = !mine.every((name) => html.includes(name));
    if (!newer && (!lost || page.history.state?.openedAgain)) return "nothing newer";
    page.history.replaceState({ ...page.history.state, ...(newer ? { newerPage: tries + 1 } : { openedAgain: true }) }, "");
    page.location.reload();
    return "opening";
  } catch {
    return "silent";
  }
}

/** The game's code didn't come: on to the newer page if there is one, or this one once more, or `say` so. */
export async function gameMissing(error: unknown, say: (message: string) => void) {
  console.error(error);
  // On /health too: a visit that says this lost a file, whether or not he noticed.
  coverProgress(0, "Getting the game's files again");
  if (await openNewerPage(import.meta.env.BASE_URL, window, true)) return;
  say("The game's files didn't arrive. Check your connection and try again.");
}
