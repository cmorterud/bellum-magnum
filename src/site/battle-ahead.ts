// While a visitor reads, the battle Play would open is built behind the website, in
// a frame of its own (src/ahead.ts), so pressing Play mostly just shows it. Its page
// is the battle's own page, so nothing of the website or the battle gets in the
// other's way. A pick that changes the battle has it built anew; the old one goes.
// Without a frame that is right and well, Play opens the battle as it always did.
import { aheadFrame, tooSlowEvent } from "../ahead";
import { basicComputer } from "../basic-computer";
import { type SaveKey, saveKeys, type SaveStore, saveStore } from "../save-store";
import type { ChoiceStore } from "./choices";
import { drawnAhead, leavePictures, onDrawnAhead } from "./draw-ahead";

/** How long a new pick stands before its battle is begun, ms. */
const settleMs = 1500;
/** What a battle reads from the browser besides its address: another answer is another battle. */
const readAtStart = [
  "controls",
  "quality",
  "look",
  "difficulty",
  "loadout",
  "side",
  "tanks",
  "rain",
  "career",
  "missions",
  "mastery",
  "fittings",
] as const;
/** Everything the battle at `query` is made from. */
export const madeFrom = (query: URLSearchParams, store: Pick<SaveStore, "get"> = saveStore) =>
  JSON.stringify([query.toString(), ...readAtStart.map((key) => store.get(saveKeys[key] as SaveKey))]);

/**
 * Whether this visitor's computer has the room: a second battle's worth of work beside
 * the page he reads. One with few cores, or a connection that counts its bytes, waits for Play. A slow graphics chip
 * gains the most and draws both smoothly, a few shaders at a time, but shares the computer's memory: it needs 8 GB.
 */
export function roomToBuild(
  { hardwareConcurrency, deviceMemory, connection, webdriver }: Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } },
  basic: boolean,
  params: URLSearchParams,
) {
  if (params.get("ahead") === "0") return false;
  // The checks that press Play mean the page they opened, unless they ask for this (tools/ahead-check.mjs).
  if (params.has("ahead")) return true;
  return !webdriver && (hardwareConcurrency ?? 2) >= 4 && (deviceMemory ?? 8) >= (basic ? 8 : 4) && !connection?.saveData;
}

let frame: HTMLIFrameElement | undefined,
  built = "",
  waiting = 0;

function drop() {
  clearTimeout(waiting);
  frame?.remove();
  frame = undefined;
}

function build(query: URLSearchParams, tooSlow: () => void) {
  drop();
  built = madeFrom(query);
  frame = document.createElement("iframe");
  frame.name = aheadFrame;
  frame.className = "battle-ahead";
  frame.title = "Battle";
  frame.inert = true;
  frame.allow = "fullscreen; autoplay; gamepad; clipboard-write";
  frame.src = `${import.meta.env.BASE_URL}?${query}`;
  frame.addEventListener(tooSlowEvent, tooSlow, { once: true });
  document.body.append(frame);
  leavePictures();
}

/**
 * Begins once the visitor has moved, scrolled or pressed something and what no battle begins without is drawn (src/site/draw-ahead.ts):
 * sooner, the two would only slow each other down, and Play pressed early would open the battle later than without this.
 * `query` is what Play would open now, if it would open a battle.
 */
export async function buildAhead(choices: ChoiceStore, query: () => URLSearchParams | undefined, params: URLSearchParams) {
  await basicComputer.known;
  if (!roomToBuild(navigator, basicComputer.on, params)) return;
  const signs = ["pointermove", "pointerdown", "wheel", "keydown"] as const;
  let here = false;
  const begin = () => {
    const now = here && drawnAhead() ? query() : undefined;
    if (now && !(frame?.isConnected && madeFrom(now) === built)) build(now, () => choices.lighterField());
  };
  const arrived = () => {
    for (const sign of signs) removeEventListener(sign, arrived);
    here = true;
    begin();
  };
  for (const sign of signs) addEventListener(sign, arrived, { passive: true });
  onDrawnAhead(begin);
  choices.listen(() => {
    const now = query();
    if (now && madeFrom(now) === built) return;
    drop();
    waiting = window.setTimeout(begin, settleMs);
  });
}

/** Shows the battle built for this address, if there is one. */
export function showAhead(query: URLSearchParams): boolean {
  clearTimeout(waiting);
  try {
    // A page that never came is the browser's own word on it, another site's to this one: only to ask it anything throws.
    const inside = frame?.isConnected && built === madeFrom(query) ? frame.contentWindow : undefined;
    if (frame && inside?.battleAhead) {
      frame.inert = false;
      inside.focus();
      inside.battleAhead.go();
      return true;
    }
  } catch (error) {
    console.warn("The battle is built afresh", error);
  }
  drop();
  return false;
}
