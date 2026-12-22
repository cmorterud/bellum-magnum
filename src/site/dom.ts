// Small helpers the website's pages share.
export const escapeHTML = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** One element from markup. The markup is always the site's own; anything from outside goes through escapeHTML. */
export function html<T extends HTMLElement = HTMLElement>(markup: string): T {
  const template = document.createElement("template");
  template.innerHTML = markup.trim();
  return template.content.firstElementChild as T;
}

export const calmMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export const savesData = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

/** Runs when the browser has a moment, or soon anyway. */
export function whenIdle(run: () => void, timeout = 1500): () => void {
  if ("requestIdleCallback" in window) {
    const id = requestIdleCallback(run, { timeout });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(run, 60);
  return () => clearTimeout(id);
}

/** What a page started, stopped together when it leaves. */
export class Stops {
  private list: (() => void)[] = [];
  add(stop: () => void) {
    this.list.push(stop);
  }
  run() {
    for (const stop of this.list.splice(0)) stop();
  }
}

/** A page of the website: what it shows and how to stop it. */
export interface Page {
  element: HTMLElement;
  stop(): void;
}
