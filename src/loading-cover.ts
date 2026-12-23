// The loading screen between the website and a battle. Deploy raises it at
// once, over whatever page is showing; the game's code then downloads, the
// battlefield is built and the engine warmed up behind it, and it lifts onto
// a battle that is ready to run. The page itself never waits on a battlefield.
//
// Light: boot.ts and the website use it before the game's code has loaded.
import "./loading-cover.css";

export interface CoverCard {
  /** "DEPLOYING TO", "JOINING A SQUAD AT"… */
  eyebrow: string;
  name: string;
  /** Where and when, and how it is fought. */
  facts: readonly string[];
  picture: string;
}

/** Field notes to read while the battlefield is laid out, one at a time. */
export const fieldNotes: readonly string[] = [
  "Left-click fires, right-click aims. Hold Shift to sprint, and tap C to crouch below a parapet.",
  "When the gold ARTILLERY READY banner shows, press N to raise your field glasses and mark the guns' target.",
  "Hear a shell coming? Get into a trench or flat on the ground with X.",
  "Badly hit, you go down and bleed. A comrade can bandage you, so crawl to where one can reach you.",
  "Gas drifts with the wind. Press M for your mask when you hear the gong, and take it off when the air clears.",
  "Near misses drive soldiers into cover. Fire at the parapet to keep heads down while your side moves.",
  "More of you on a flag take it faster, up to twice as fast with five.",
  "A machine gun jams when its barrel overheats. Fire in bursts and watch the gauge.",
  "Craters are cover, and they stay where the shells make them.",
];
const noteSeconds = 6;

let cover: HTMLElement | undefined,
  notes = 0;
// Deploy takes the mouse, so say how to get it back.
const held = () => cover?.classList.toggle("held", !!document.pointerLockElement);
const part = <T extends HTMLElement>(name: string) => cover?.querySelector<T>(`[data-cover="${name}"]`) ?? undefined;

export const coverUp = () => !!cover;

/** Raises the cover, or changes what it says. */
export function raiseCover(card: CoverCard, doc: Document = document) {
  if (!cover) {
    cover = doc.createElement("div");
    cover.className = "loading-cover";
    cover.setAttribute("role", "status");
    cover.innerHTML = `<div class="cover-frame" aria-hidden="true"><div class="cover-picture" data-cover="picture"></div></div>
      <div class="cover-body">
        <div class="cover-eyebrow" data-cover="eyebrow"></div>
        <div class="cover-name" data-cover="name"></div>
        <ul class="cover-facts" data-cover="facts"></ul>
        <div class="cover-foot">
          <div class="cover-progress"><div class="cover-bar" aria-hidden="true"><i data-cover="bar"></i></div><div class="cover-stage" data-cover="stage">Moving up to the line</div></div>
          <button type="button" class="cover-go" data-cover="go" hidden></button>
          <p class="cover-note" data-cover="note" aria-live="off"></p>
          <a class="cover-back" data-cover="back">Back to headquarters</a>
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
  }
  part("eyebrow")!.textContent = card.eyebrow;
  part("name")!.textContent = card.name;
  part("facts")!.replaceChildren(
    ...card.facts.filter(Boolean).map((text) => Object.assign(doc.createElement("li"), { textContent: text })),
  );
  part("picture")!.style.backgroundImage = `url("${card.picture}")`;
}

/** How far along the loading is, 0 to 1 (it never runs backwards), and what is being done. */
export function coverProgress(done: number, stage?: string) {
  if (!cover) return;
  const before = Number(cover.dataset.done ?? 0),
    now = Math.max(before, Math.min(1, done));
  cover.dataset.done = String(now);
  part("bar")!.style.transform = `scaleX(${now.toFixed(3)})`;
  const line = part("stage")!;
  if (stage && line.textContent !== stage) line.textContent = stage;
}

/**
 * The battle is ready but this visit has not been clicked yet (a refreshed or
 * shared deploy link): one button starts it, and gives the battle the mouse.
 */
export function coverReady(label: string, go: () => void) {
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
  if (document.pointerLockElement) document.exitPointerLock();
  cover.classList.add("failed");
  part("stage")!.textContent = message;
  coverReady("Try again", retry);
  part("stage")!.textContent = message;
}

/**
 * Lifts the cover onto a screen to read and click (a squad's lobby, a failed
 * join), not a battle. The click that raised the cover took the mouse for the
 * battle, so it goes back to the player; the battle asks for it when it starts.
 */
export function liftCoverToScreen() {
  if (document.pointerLockElement) document.exitPointerLock();
  liftCover();
}

/** Lifts the cover off the battle. */
export function liftCover() {
  if (!cover) return;
  const going = cover;
  cover = undefined;
  clearInterval(notes);
  document.removeEventListener("pointerlockchange", held);
  going.classList.add("lifting");
  const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.setTimeout(() => going.remove(), calm ? 0 : 700);
}
