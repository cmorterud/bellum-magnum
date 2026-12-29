// The page ?phone=1 opens: what this is, and one button. Every load of a
// phone's battle comes through here, a reload by the browser included, so a
// phone that ran out of memory is told so instead of trying again for ever.
import type { launch } from "../site/launch";
import type { coverCard } from "../site/card";
import type { fieldById } from "../site/catalogue";
import type { lightBattle } from "../light-battle";
import { takeWholeScreen } from "./whole-screen";
import "./start.css";

/** What the website's own code lends this page. Handed over, not imported: shared, it would leave the website in smaller, worse packed files. */
export interface PhoneTools {
  launch: typeof launch;
  coverCard: typeof coverCard;
  fieldById: typeof fieldById;
  lightBattle: typeof lightBattle;
  /** The notes of pages the browser closed (src/open-pages.ts). */
  openPages: unknown;
}

/** What the address asks for beside goes through to the battle: another map, a switch for a test. */
export const phoneQuery = (params: URLSearchParams, light: typeof lightBattle) => {
  const query = new URLSearchParams({ ...light });
  for (const [key, value] of params) query.set(key, value);
  query.set("phone", "1");
  query.set("play", "1");
  return query;
};

const thumbs = [
  ["Left thumb", "Walk. Push further to run"],
  ["Right thumb", "Look around"],
  ["Fire, Aim", "Buttons on the right"],
] as const;

type Lost = { stage?: string; seconds?: number };
/** The last battle here that the browser closed without a word (src/open-pages.ts keeps the note). */
export function lostBattle(notes: unknown): string {
  const lost = notes && typeof notes === "object" ? (Object.values(notes as Record<string, Lost | null>).at(-1) ?? undefined) : undefined;
  if (!lost) return "";
  const when =
    lost.stage === "battle" ? `${Math.round(Number(lost.seconds) || 0)} seconds into the battle` : "while the battle was loading";
  return `Last time your phone closed the game ${when}. That usually means it ran out of memory. Close your other tabs and try again.`;
}

/** Things iPhones lack that the game asks for without looking. */
function fillGaps() {
  const doc = document as { exitPointerLock?: () => void };
  doc.exitPointerLock ??= () => {};
}

export function openPhone(params: URLSearchParams, { launch, coverCard, fieldById, lightBattle, openPages }: PhoneTools) {
  fillGaps();
  document
    .querySelector('meta[name="viewport"]')
    ?.setAttribute("content", "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover");
  document.documentElement.classList.add("phone-play");
  // Two fingers on the battle are two thumbs, never a zoom.
  for (const type of ["gesturestart", "dblclick"]) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  document.querySelector(".static-article")?.remove();
  const query = phoneQuery(params, lightBattle),
    field = fieldById(query.get("map")) ?? fieldById(lightBattle.map)!;
  query.set("map", field.id);
  const lost = lostBattle(openPages),
    page = document.createElement("main");
  page.className = "phone-start";
  page.innerHTML = `<div class="phone-start-body">
      <p class="phone-eyebrow">Phone version · early test</p>
      <h1>Bellum Magnum</h1>
      <div class="phone-computer" role="note">
        <strong>Play this on a desktop or laptop</strong>
        <p>The game is made for a mouse and keyboard. Touch controls are clumsy, and this is only a small taste of it. For the real thing, open bellummagnum.com on a computer.</p>
      </div>
      ${lost ? `<p class="phone-lost" role="status">${lost}</p>` : ""}
      <button type="button" class="phone-go">Try it here</button>
      <p class="phone-turn">Turn your phone sideways to see more.</p>
    </div>`;
  document.body.append(page);
  page.querySelector<HTMLButtonElement>(".phone-go")!.onclick = () => {
    takeWholeScreen();
    launch(query, { ...coverCard("Now loading", field), first: { goal: "Stand by a flag to take it.", keys: thumbs } }, () =>
      page.remove(),
    );
  };
}
