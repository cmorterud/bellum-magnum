// A tab opened before a release asks for files that go a day after the next one
// (--old-asset-ttl in .github/workflows/ci.yml). A Chromebook left open overnight
// pressed Play and was told that the game's files didn't arrive (2026-12-29).
// The new page has files of its own, so the tab goes there by itself. The
// battle he chose is in the address by then.

export interface PageAround {
  document: Pick<Document, "querySelectorAll">;
  history: Pick<History, "state" | "replaceState">;
  location: Pick<Location, "reload">;
  fetch: (url: string, init: RequestInit) => Promise<Pick<Response, "ok" | "text">>;
}

/** A server that still hands out an older page must not send him round for ever. */
const mostTries = 2;
const patienceMs = 5000;

/** Loads this address again when the site has a newer page than this one; false when it has none, or doesn't answer. */
export async function openNewerPage(url: string, page: PageAround = window): Promise<boolean> {
  try {
    const mine = [...page.document.querySelectorAll('script[type="module"][src*="/assets/"]')].map(
        (script) => script.getAttribute("src")!.split("/").at(-1)!,
      ),
      tries = Number(page.history.state?.newerPage ?? 0);
    if (tries >= mostTries) return false;
    const answer = await page.fetch(url, { cache: "no-store", signal: AbortSignal.timeout(patienceMs) });
    if (!answer.ok) return false;
    const html = await answer.text();
    // An error page of somebody else's names no script of ours, nor does a hotel's sign-in page.
    // Most of the scripts are the same from one release to the next.
    if (!html.includes("/assets/") || mine.every((name) => html.includes(name))) return false;
    page.history.replaceState({ ...page.history.state, newerPage: tries + 1 }, "");
    page.location.reload();
    return true;
  } catch {
    return false;
  }
}

/** The game's code didn't come: on to the newer page if there is one, or `say` so. */
export async function gameMissing(error: unknown, say: (message: string) => void) {
  console.error(error);
  if (await openNewerPage(import.meta.env.BASE_URL)) return;
  say("The game's files didn't arrive. Check your connection and try again.");
}
