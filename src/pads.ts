// The game controller, on every page: finds the one in use, reads it once a
// frame, and hands it to the battle while one is being played or to the menus
// otherwise. Light, because the website loads it (src/boot.ts).
import { holdMs, knownPad, padInUse, readPad, type PadFrame } from "./engine/gamepad";
import { PadFocus } from "./engine/ui/pad-focus";

/** The battle's side of it (src/app/pad-play.ts). */
export interface PadPlayer {
  /** A battle is running with no menu over it. */
  playing(): boolean;
  /** Share of a stick's travel to ignore. */
  deadZone(): number;
  step(frame: PadFrame, dt: number, now: number): void;
  /** The controller goes from the battle to the menus. */
  rest(): void;
  /** The battle takes over with these buttons still down from a menu. */
  begin(frame: PadFrame): void;
  /** It was unplugged or ran flat in the middle of a battle. */
  lost(): void;
}

/** The layer in front: a dialog, the loading cover, the game's menu or the page. */
function frontLayer(): HTMLElement {
  const menu = pads.player ? "#menu:not(.hidden), " : "";
  const shown = (el: Element) => el.getClientRects().length > 0 && !el.closest("[inert],[hidden]");
  const layers = Array.from(document.querySelectorAll<HTMLElement>(`${menu}.loading-cover, dialog[open], [aria-modal="true"]`)).filter(
    shown,
  );
  return layers.at(-1) ?? document.body;
}

class Pads {
  /** The last thing touched was the controller, not the mouse or keyboard. */
  active = false;
  /** What the browser calls the controller in use, and whether its layout is known. */
  id = "";
  standard = true;
  player: PadPlayer | undefined;
  /** Told when the player changes hands between controller and keyboard. */
  changed: (() => void) | undefined;
  /** Set to hear which button is pressed next, and whether it was held; -1 when Escape gives up. */
  capture: ((button: number, held: boolean) => void) | undefined;
  private heard: { button: number; since: number; clear: boolean } = { button: -1, since: 0, clear: false };
  private index = -1;
  private running = false;
  private at = 0;
  private menus = new PadFocus(frontLayer);
  private inBattle = false;

  start() {
    if (typeof navigator.getGamepads !== "function") return;
    addEventListener("gamepadconnected", () => this.run());
    addEventListener("gamepaddisconnected", (e) => {
      if (e.gamepad.index !== this.index) return;
      this.index = -1;
      if (this.active && this.player?.playing()) this.player.lost();
    });
    // Events the controller itself sends on are not trusted, so they don't count.
    const hands = (e: Event) => e.isTrusted && this.use(false);
    addEventListener("keydown", hands, true);
    addEventListener("mousedown", hands, true);
    addEventListener(
      "mousemove",
      (e) => {
        // A desk knocked during a battle played without the mouse is not a change of hands.
        if (this.active && Math.abs(e.movementX) + Math.abs(e.movementY) > 8 && (document.pointerLockElement || !this.player?.playing()))
          hands(e);
      },
      true,
    );
    this.run();
  }
  private use(active: boolean) {
    if (active === this.active) return;
    this.active = active;
    document.documentElement.classList.toggle("pad-input", active);
    this.changed?.();
  }
  private run() {
    if (this.running) return;
    this.running = true;
    const loop = (now: number) => {
      if (!this.list().length) {
        this.running = false;
        return;
      }
      requestAnimationFrame(loop);
      this.poll(now);
    };
    requestAnimationFrame(loop);
  }
  private list(): Gamepad[] {
    try {
      return Array.from(navigator.getGamepads()).filter((p): p is Gamepad => !!p?.connected);
    } catch {
      // A page inside another site's frame may not be allowed to look.
      return [];
    }
  }
  /** Reads the controller for this frame, once however many ask. */
  poll(now: number) {
    if (!this.running || now === this.at) return;
    const dt = Math.min(0.1, Math.max(0, (now - this.at) / 1000));
    this.at = now;
    if (!document.hasFocus()) return;
    const dead = this.player?.deadZone() ?? 0.2;
    const all = this.list().map((p) => ({ p, frame: readPad(p, dead) }));
    const busy = all.find((a) => padInUse(a.frame));
    if (busy) {
      if (busy.p.index !== this.index && !all.some((a) => a.p.index === this.index && padInUse(a.frame))) {
        this.index = busy.p.index;
        const other = this.id !== busy.p.id;
        this.id = busy.p.id;
        this.standard = knownPad(busy.p);
        if (other && this.active) this.changed?.();
      }
      this.use(true);
    }
    const mine = all.find((a) => a.p.index === this.index);
    if (!mine) return;
    if (this.capture) {
      this.listen(mine.frame, now);
      this.menus.settle(mine.frame);
      return;
    }
    const battle = !!this.player?.playing();
    if (battle !== this.inBattle) {
      this.inBattle = battle;
      document.documentElement.classList.toggle("pad-playing", battle);
      if (battle) this.player!.begin(mine.frame);
      else {
        this.player?.rest();
        this.menus.settle(mine.frame);
      }
    }
    if (battle) this.player!.step(mine.frame, dt, now);
    else this.menus.step(mine.frame, dt, now);
  }
  /** For the Controls panel: a tap or a hold of whichever button comes first. */
  private listen(frame: PadFrame, now: number) {
    const h = this.heard,
      button = frame.buttons.indexOf(true);
    if (!h.clear) h.clear = button < 0;
    else if (h.button < 0) {
      if (button >= 0) Object.assign(h, { button, since: now });
    } else if (!frame.buttons[h.button] || now - h.since >= holdMs) this.answer(h.button, frame.buttons[h.button]);
  }
  /** Gives the waiting panel its answer. */
  answer(button: number, held: boolean) {
    const told = this.capture;
    this.capture = undefined;
    this.heard = { button: -1, since: 0, clear: false };
    told?.(button, held);
  }
  /** Shakes the controller: `strong` is the slow heavy motor, `weak` the fast light one, each 0 to 1. */
  rumble(strong: number, weak: number, ms: number) {
    if (!this.active) return;
    const motor = this.list().find((p) => p.index === this.index)?.vibrationActuator;
    void motor?.playEffect?.("dual-rumble", { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
  }
}
export const pads = new Pads();
