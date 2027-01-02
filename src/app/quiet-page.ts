// What the game asks and tells the page many times a frame, without the work the
// browser does for it. Both were measured on a phone's battle at a quarter of a
// desktop's speed (2027-01-02).

/**
 * Chrome works out an element's styles again when it is told once more that it is hidden, and some fifteen marks and
 * panels of the battle were told so every frame.
 */
export function quietHidden(proto: object = HTMLElement.prototype) {
  const hidden = Object.getOwnPropertyDescriptor(proto, "hidden");
  if (!hidden?.get || !hidden.set) return;
  const { get, set } = hidden;
  Object.defineProperty(proto, "hidden", {
    ...hidden,
    set(this: HTMLElement, on: unknown) {
      if (typeof on !== "boolean" || get.call(this) !== on) set.call(this, on);
    },
  });
}

/**
 * The window's size, kept until it changes. Each time it is asked for, the browser first lays out all that has changed
 * on the page, and the marks over flags and men asked in the middle of changing it.
 */
export function rememberSize(page: Window & typeof globalThis = window) {
  for (const side of ["innerWidth", "innerHeight"] as const) {
    const real = Object.getOwnPropertyDescriptor(page, side)?.get?.bind(page);
    if (!real) continue;
    let kept: number | undefined;
    const forget = () => void (kept = undefined);
    for (const change of ["resize", "orientationchange", "load", "pageshow"]) page.addEventListener(change, forget, true);
    // Zoomed with two fingers, a phone's page has another size and says so only here.
    page.visualViewport?.addEventListener("resize", forget);
    Object.defineProperty(page, side, { configurable: true, get: () => (kept ??= real()) });
  }
}
