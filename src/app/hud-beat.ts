// Endless HUD animations (the ring round an open flag, a low tally's blink)
// step with the game's own pictures. Left to Chrome they run at the screen's
// rate, and each step puts the whole page together again: on a 144 Hz screen
// that was 130 times a second for 48 pictures. `?hudbeat=0` leaves them to Chrome.
export class HudBeat {
  private held = new Set<Animation>();
  // The class has the stylesheet start them held (`--endless`), so a new one never runs free first.
  constructor(root: Pick<Element, "addEventListener" | "classList">) {
    root.classList.add("on-the-beat");
    root.addEventListener("animationstart", (e) => this.adopt(e.target as Element));
  }
  // The ring is a pseudo-element, which only `subtree` finds from its owner.
  private adopt(target: Element) {
    for (const a of target.getAnimations({ subtree: true })) {
      if (a.effect?.getComputedTiming().iterations !== Infinity || this.held.has(a)) continue;
      a.pause();
      this.held.add(a);
      // Its element is gone, or no longer animated. A step may have come in between and set it going again.
      const gone = () => {
        this.held.delete(a);
        a.cancel();
      };
      a.addEventListener("cancel", gone, { once: true });
    }
  }
  // One clock for all, so a mark that is built again carries on where it was.
  // Never ask one for its `playState` here: Chrome works out the page's styles
  // anew for each answer, up to 2 ms a frame on a hot M3 (2026-12-23).
  draw(now: number) {
    for (const a of this.held) a.currentTime = now;
  }
}
