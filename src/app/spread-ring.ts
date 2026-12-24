// The hip-fire cone's ring. The HUD aims it 20 times a second and it glides to
// each new size with the game's own pictures. A CSS transition did the gliding
// before: it runs at the screen's rate, and a ring that never rests had Chrome
// put the whole page together two or three times for every picture.
export const glideMs = 90;

export class SpreadRing {
  private from = 0;
  // Below zero until the first aim, which shows or hides it.
  private to = -1;
  private at = 0;
  private shown = 0;
  constructor(private el: Pick<HTMLElement, "classList" | "style">) {}

  /** The radius it should have, in pixels; 0 hides it. */
  aim(radius: number, now: number) {
    if (radius === this.to) return;
    // Coming back into view it starts at its size, not from the old one.
    this.from = this.to > 0 && radius ? this.radius(now) : radius;
    this.to = radius;
    this.at = now;
    this.el.classList.toggle("hidden", !radius);
    this.draw(now);
  }

  draw(now: number) {
    const radius = Math.round(this.radius(now) * 4) / 4;
    if (!radius || radius === this.shown) return;
    this.shown = radius;
    this.el.style.setProperty("--r", `${radius}px`);
  }

  private radius(now: number) {
    const done = Math.max(0, Math.min(1, (now - this.at) / glideMs));
    return this.from + (this.to - this.from) * done;
  }
}
