// The War Office board in the briefing: the whole war's tally (src/war-tally.ts),
// ticking upward between fetches, and after a battle what that battle added.
import { TallyTicker, tallyKeys, tallyLabels, type TallyClient, type TallyCounts } from "./war-tally";

const pollMs = 60_000;
const ticker = new TallyTicker();
let lastFetch = -Infinity;
let fetching: Promise<void> | undefined;

const figure = (n: number) => Math.floor(n).toLocaleString("en-GB");

/** Markup for the board; hidden until the first totals arrive. */
export function warOfficeHTML(added?: TallyCounts): string {
  const cells = tallyKeys
    .map(
      (key) =>
        `<li data-key="${key}"><b data-tally="${key}">${ticker.ready ? figure(ticker.values(performance.now())[key]) : "—"}</b><span>${tallyLabels[key].name}</span></li>`,
    )
    .join("");
  const parts = added
    ? tallyKeys
        .filter((key) => added[key] > 0)
        .map((key) => `<b>${figure(added[key])}</b> ${added[key] === 1 ? tallyLabels[key].one : tallyLabels[key].name.toLowerCase()}`)
    : [];
  const yours = parts.length ? `<p class="war-office-added">Your battle added ${parts.join(" · ")}.</p>` : "";
  return `<section class="war-office" aria-labelledby="war-office-title"${ticker.ready ? "" : " hidden"}><h2 id="war-office-title"><span>WAR OFFICE</span> The war so far, every battle by every player</h2><ul>${cells}</ul>${yours}</section>`;
}

/** Keeps every board on the page fetched and ticking while it is shown. */
export function runWarOffice(root: ParentNode, client: TallyClient): void {
  if (!client.available || running) return;
  const boards = () => Array.from(root.querySelectorAll<HTMLElement>(".war-office"));
  const paint = () => {
    const shown = boards();
    if (!shown.length || !ticker.ready) return shown.length > 0;
    const values = ticker.values(performance.now());
    for (const board of shown) {
      board.hidden = false;
      for (const cell of Array.from(board.querySelectorAll<HTMLElement>("[data-tally]"))) {
        const text = figure(values[cell.dataset.tally as keyof TallyCounts]);
        if (cell.textContent !== text) cell.textContent = text;
      }
    }
    return true;
  };
  // An unreachable War Office leaves the board hidden (or showing its last
  // figures) and the client backs off; nothing here can stop the briefing.
  const refresh = () => {
    const now = performance.now();
    if (fetching || now - lastFetch < pollMs || document.visibilityState !== "visible") return;
    lastFetch = now;
    fetching = client
      .totals()
      .then((reply) => {
        if (reply) {
          ticker.update(reply, performance.now());
          paint();
        }
      })
      .catch(() => undefined)
      .finally(() => {
        fetching = undefined;
      });
  };
  let slow = false;
  try {
    slow = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    /* ignore */
  }
  const timer = setInterval(
    () => {
      try {
        if (!boards().length) {
          clearInterval(timer);
          running = false;
          return;
        }
        refresh();
        paint();
      } catch {
        /* The board is decoration; never let it throw into the page. */
      }
    },
    slow ? 1000 : 120,
  );
  running = true;
  try {
    refresh();
    paint();
  } catch {
    /* ignore */
  }
}
let running = false;
/** True while a board is being kept up to date. */
export const warOfficeRunning = () => running;
