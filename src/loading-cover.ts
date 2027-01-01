// The loading screen between the website and a battle. Deploy raises it at
// once, over whatever page is showing; the game's code then downloads, the
// battlefield is built and the engine warmed up behind it, and it lifts onto
// a battle that is ready to run. The page itself never waits on a battlefield.
//
// Light: boot.ts and the website use it before the game's code has loaded.
import { flashWarningHTML } from "./flash-warning";
import "./loading-cover.css";

export interface CoverCard {
  /** "NOW LOADING", "JOINING YOUR FRIENDS AT"… */
  eyebrow: string;
  name: string;
  /** Where and when, and how it is fought. */
  facts: readonly string[];
  /** The card's small picture, which the page mostly has already: a soft wash until the large one is in. */
  picture: string;
  /** The same moment large enough to fill the screen (public/covers/). */
  large: string;
  /** For someone's first battles, in place of the field notes: what he is there to do, and the keys. */
  first?: { goal: string; keys: readonly (readonly [key: string, does: string])[] };
}

/** Field notes to read while the battlefield is laid out, one at a time. */
export const fieldNotes: readonly string[] = [
  "Left-click to shoot, right-click to aim. Hold Shift to run.",
  "CALL ARTILLERY: press Q to raise your glasses, aim, and click.",
  "Hear a shell coming? Get in a trench, or press X to lie flat.",
  "Down? Crawl to a friend. They can save you.",
  "Hear the gong? That's gas. Press M for your mask.",
  "Shoot near enemies to make them hide while your side moves.",
  "Bring friends to a flag. More of you take it faster.",
  "Machine guns overheat. Fire in short bursts.",
  "Shell holes are cover. They stay all battle.",
];
const noteSeconds = 6;

/** What becomes of a loading, for whoever keeps count (src/visits.ts). */
export type CoverNews =
  | { what: "up" | "ready" | "battle" | "screen" }
  /** What is being done now, or what went wrong. */
  | { what: "stage" | "failed"; text: string };
let tell: (news: CoverNews) => void = () => {};
export const watchCover = (listener: typeof tell) => {
  tell = listener;
};

let cover: HTMLElement | undefined,
  notes = 0,
  counting = 0;

// The bar goes to what is done, then creeps on through a long step, so it never
// looks stuck. The browser moves it by itself, even while the page is busy.
const barRules = { arriveMs: 400, creepMs: 80_000, creepTo: 0.99 };
let from = 0,
  to = 0,
  since = 0;
function barAt(ms: number) {
  if (ms < barRules.arriveMs) return from + ((to - from) * ms) / barRules.arriveMs;
  return to + Math.max(0, barRules.creepTo - to) * Math.min(1, (ms - barRules.arriveMs) / barRules.creepMs);
}
/**
 * Firefox makes the battle's shaders and every new picture of the page in turn, on one thread, so a cover that moves
 * holds the battle up: by about 3 s in 17 on Mons (Windows without a graphics card, 2027-01-01). So there it holds still,
 * and the bar goes on a percent at a time.
 */
const holdsStill = () => /firefox/i.test(navigator.userAgent);
const barNow = () => barAt(performance.now() - since);
function moveBar(done: number) {
  from = barNow();
  to = done;
  since = performance.now();
  cover!.dataset.done = done.toFixed(3);
  const { arriveMs, creepMs, creepTo } = barRules,
    duration = arriveMs + creepMs,
    at = (share: number, offset: number) => ({ transform: `scaleX(${share.toFixed(4)})`, offset });
  if (cover!.classList.contains("still")) return count();
  const bar = part("bar")!;
  for (const old of bar.getAnimations?.() ?? []) old.cancel();
  bar.animate?.([at(from, 0), at(to, arriveMs / duration), at(Math.max(to, creepTo), 1)], { duration, fill: "forwards" });
  count();
}
function count() {
  const percent = part("percent"),
    now = Math.floor(barNow() * 100 + 0.001),
    text = `${now}%`;
  if (!percent || percent.textContent === text) return;
  percent.textContent = text;
  if (cover!.classList.contains("still")) part("bar")!.style.transform = `scaleX(${now / 100})`;
}
// Deploy takes the mouse, so say how to get it back.
const held = () => cover?.classList.toggle("held", !!document.pointerLockElement);
const part = <T extends HTMLElement>(name: string) => cover?.querySelector<T>(`[data-cover="${name}"]`) ?? undefined;

export const coverUp = () => !!cover;

/** Raises the cover, or changes what it says. */
export function raiseCover(card: CoverCard, doc: Document = document) {
  if (!cover) {
    cover = doc.createElement("div");
    cover.className = "loading-cover";
    cover.classList.toggle("still", holdsStill());
    cover.setAttribute("role", "status");
    cover.innerHTML = `<div class="cover-frame" aria-hidden="true"><div class="cover-picture" data-cover="picture"></div></div>
      <div class="cover-body">
        <div class="cover-eyebrow" data-cover="eyebrow"></div>
        <div class="cover-name" data-cover="name"></div>
        <ul class="cover-facts" data-cover="facts"></ul>
        <div class="cover-foot">
          <div class="cover-progress"><div class="cover-bar" aria-hidden="true"><i data-cover="bar"></i></div><div class="cover-stage"><span data-cover="stage">Loading</span><span data-cover="detail" aria-hidden="true"></span><b data-cover="percent" aria-hidden="true"></b></div></div>
          <button type="button" class="cover-go" data-cover="go" hidden></button>
          <p class="cover-note" data-cover="note" aria-live="off"></p>
          <div class="cover-first" data-cover="first" hidden></div>
          <a class="cover-back" data-cover="back">Back to home page</a>
          ${flashWarningHTML}
          <p class="cover-mouse">Esc frees your mouse</p>
        </div>
      </div>`;
    part<HTMLAnchorElement>("back")!.href = import.meta.env.BASE_URL;
    let at = Math.floor(Math.random() * fieldNotes.length);
    const next = () => {
      const note = part("note");
      if (!note) return;
      note.textContent = fieldNotes[at++ % fieldNotes.length];
      note.classList.remove("fresh");
      void note.offsetWidth;
      note.classList.add("fresh");
    };
    doc.body.append(cover);
    doc.addEventListener("pointerlockchange", held);
    held();
    next();
    notes = window.setInterval(next, noteSeconds * 1000);
    from = to = 0;
    moveBar(0);
    counting = window.setInterval(count, 100);
    tell({ what: "up" });
  }
  part("eyebrow")!.textContent = card.eyebrow;
  part("name")!.textContent = card.name;
  part("facts")!.replaceChildren(
    ...card.facts.filter(Boolean).map((text) => Object.assign(doc.createElement("li"), { textContent: text })),
  );
  const first = part("first")!;
  first.hidden = !card.first;
  part("note")!.hidden = !!card.first;
  if (card.first) first.replaceChildren(...firstLines(card.first, doc));
  showPicture(part("picture")!, card);
}

function firstLines({ goal, keys }: NonNullable<CoverCard["first"]>, doc: Document) {
  const line = Object.assign(doc.createElement("p"), { textContent: goal }),
    list = doc.createElement("ul");
  for (const [key, does] of keys) {
    const item = doc.createElement("li");
    item.append(Object.assign(doc.createElement("kbd"), { textContent: key }), ` ${does}`);
    list.append(item);
  }
  return [line, list];
}

/**
 * The small picture stretched over a Retina screen shows every speck five
 * times its size, so it is only ever seen blurred, and the large one fades in
 * over it once it can be drawn whole.
 */
function showPicture(frame: HTMLElement, { picture, large }: CoverCard) {
  if (frame.dataset.large === large) return;
  frame.dataset.large = large;
  frame.classList.remove("sharp");
  frame.style.setProperty("--soft", `url("${picture}")`);
  const image = new Image();
  image.fetchPriority = "high";
  image.src = large;
  image.decode().then(
    () => {
      if (frame.dataset.large !== large) return;
      frame.style.setProperty("--sharp", `url("${large}")`);
      frame.classList.add("sharp");
    },
    () => {}, // The soft picture stays.
  );
}

/** How far along the loading is, 0 to 1 (it never runs backwards), what is being done, and how much of that ("12 of 40"). */
export function coverProgress(done: number, stage?: string, detail = "") {
  if (!cover) return;
  if (Math.min(1, done) > Math.max(to, barNow())) moveBar(Math.min(1, done));
  part("detail")!.textContent = detail;
  const line = part("stage")!;
  if (stage && line.textContent !== stage) {
    line.textContent = stage;
    tell({ what: "stage", text: stage });
  }
}

/**
 * The battle is ready but this visit has not been clicked yet (a refreshed or
 * shared deploy link): one button starts it, and gives the battle the mouse.
 */
export function coverReady(label: string, go: () => void) {
  if (part("go")) tell({ what: "ready" });
  offer(label, go);
}

function offer(label: string, go: () => void) {
  const button = part<HTMLButtonElement>("go");
  if (!button) return go();
  coverProgress(1, "Ready");
  cover!.classList.add("ready");
  button.textContent = label;
  button.hidden = false;
  button.onclick = () => go();
  button.focus({ preventScroll: true });
}

/** Something went wrong before the battle: say so, with a way on. */
export function coverFailed(message: string, retry: () => void = () => location.reload()) {
  if (!cover) return;
  tell({ what: "failed", text: message });
  if (document.pointerLockElement) document.exitPointerLock();
  cover.classList.add("failed");
  part("stage")!.textContent = message;
  offer("Try again", retry);
  part("stage")!.textContent = message;
}

/**
 * Lifts the cover onto a screen to read and click (a squad's lobby, a failed
 * join), not a battle. The click that raised the cover took the mouse for the
 * battle, so it goes back to the player; the battle asks for it when it starts.
 */
export function liftCoverToScreen() {
  if (document.pointerLockElement) document.exitPointerLock();
  lift("screen");
}

/** Lifts the cover off the battle. */
export const liftCover = () => lift("battle");

function lift(onto: "battle" | "screen") {
  if (!cover) return;
  tell({ what: onto });
  const going = cover;
  cover = undefined;
  clearInterval(notes);
  clearInterval(counting);
  document.removeEventListener("pointerlockchange", held);
  going.classList.add("lifting");
  const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.setTimeout(() => going.remove(), calm ? 0 : 700);
}
