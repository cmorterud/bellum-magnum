// What a player whose battle runs at about 5 frames a second is told
// (src/slow-watch.ts): a line in the battle, and where to look on the pause
// page. It may already be as it should on a weak chip, so it promises nothing.
// Imports nothing, so that fetching it splits nothing off the rest.

/** Where a desktop browser keeps the setting; undefined where there is none to change, as in Safari and on phones. */
export function accelerationSteps(agent: string): string | undefined {
  if (/Mobi|Android|iPhone|iPad|CrOS/.test(agent)) return;
  if (/Firefox\//.test(agent))
    return "In Firefox, open Settings and find Performance. Untick “Use recommended performance settings”, tick “Use hardware acceleration when available”, then restart Firefox.";
  if (/Edg\//.test(agent)) return "In Edge, open Settings, then System and performance. Turn on graphics acceleration, then restart Edge.";
  if (/OPR\/|Vivaldi\//.test(agent))
    return "Open your browser's settings and search for “acceleration”. Turn it on, then restart the browser.";
  if (/Chrome\//.test(agent))
    return "In Chrome, open Settings, then System. Turn on “Use graphics acceleration when available”, then restart Chrome.";
}

export const slowHelpHTML = (steps: string) => `<section class="pause-slow"><h2>Is the game very slow?</h2>
  <p>Your browser may not be using your graphics chip. Check that hardware acceleration is on. ${steps}</p>
  <p>If it is on already, this computer may be too weak for the game. Railhead on Low graphics is the lightest battle.</p></section>`;

const lineMs = 15_000;
/** Puts the line among the battle's news for a while. */
export function tellSlow(news: HTMLElement, pauseKey: string) {
  const line = document.createElement("div");
  line.className = "job-notice slow-notice";
  line.setAttribute("role", "status");
  line.innerHTML = `<strong>GAME VERY SLOW?</strong><small>Press ${pauseKey} to see what to check</small>`;
  // Before your name card, which can wait; after what the battle has to say.
  news.insertBefore(line, news.querySelector(".identity-notice"));
  setTimeout(() => line.remove(), lineMs);
}
