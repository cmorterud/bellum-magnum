// From the website to a battle without a page load. The loading cover goes up
// in the same frame as the click, the page underneath is put away, the address
// becomes the battle's (so a refresh or a shared link opens the same one), and
// only then does the game's code start and build the battlefield.
import { raiseCover, coverFailed, type CoverCard } from "../loading-cover";
import { coopMode, type Field, type ModeId, type Side } from "./catalogue";
import type { Difficulty } from "../sim-types";
import { squadLink } from "../coop/squads";
import { thisVisit } from "../this-visit";
import { showAhead } from "./battle-ahead";
import { hurryPrograms, stopDrawing } from "./draw-ahead";

export const squadQuery = (
  o: { room: string; field: Field; side: Side; mode: ModeId; difficulty?: Difficulty; versus?: boolean; anyone?: boolean },
  extra?: URLSearchParams,
) => {
  const query = new URL(squadLink("/", o.room, o.field.id, o.side, o.difficulty, coopMode(o.mode), true), "https://x.invalid").searchParams;
  if (o.versus) query.set("versus", "1");
  // Raised for strangers: on the open squads list whatever this browser chose last.
  if (o.anyone) query.set("anyone", "1");
  if (extra?.has("quality")) query.set("quality", extra.get("quality")!);
  for (const key of ["netprofile", "render", "style"]) if (extra?.has(key)) query.set(key, extra.get(key)!);
  return query;
};

let leaving = false;
export const launching = () => leaving;

function openedAt(query: URLSearchParams) {
  history.pushState({ game: true }, "", `${import.meta.env.BASE_URL}?${query}`);
  // Back from a battle is the website again, opened afresh.
  addEventListener("popstate", () => location.reload());
}

/** Puts the website away and opens the game at `query`. */
export function launch(query: URLSearchParams, card: CoverCard, putAway: () => void) {
  if (leaving) return;
  leaving = true;
  if (showAhead(query)) {
    hurryPrograms();
    thisVisit.hush();
    putAway();
    openedAt(query);
    return;
  }
  stopDrawing();
  thisVisit.goingTo(query);
  raiseCover(card);
  // The click that deploys may also take the mouse, so the battle starts with
  // it in hand however long the battlefield takes to build. Esc gives it back.
  try {
    const canvas = document.querySelector<HTMLCanvasElement>("#game");
    const lock = canvas?.requestPointerLock?.() as unknown as Promise<void> | undefined;
    lock?.catch?.(() => {});
  } catch {
    /* the battle asks again on the first click */
  }
  // Two frames: the cover is on screen before anything heavier starts.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      putAway();
      openedAt(query);
      import("../main").catch((error: unknown) => {
        console.error(error);
        coverFailed("The game's files didn't arrive. Check your connection and try again.");
      });
    }),
  );
}

/** Fetches the game's files while the visitor reads, and has its scripts read through, without running any of them. */
export function prefetchGame() {
  let files: string[] = [];
  try {
    // Written into the page by the build (tools/game-files-plugin.ts); a dev server has none.
    files = JSON.parse(document.getElementById("game-files")?.textContent ?? "[]") as string[];
  } catch {
    return;
  }
  for (const file of files) {
    const link = document.createElement("link");
    const script = file.endsWith(".js");
    // A script is also compiled this way, which takes a third of a second at the click otherwise.
    link.rel = script ? "modulepreload" : "prefetch";
    if (!script) link.as = file.endsWith(".css") ? "style" : "fetch";
    link.crossOrigin = "";
    // Only ever a file of our own assets folder, whatever the page's list says.
    link.href = `${import.meta.env.BASE_URL}assets/${encodeURIComponent(file.replace(/^assets\//, ""))}`;
    document.head.append(link);
  }
}
