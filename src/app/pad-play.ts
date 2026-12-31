// A game controller in the battle. Its buttons press the keys and mouse
// buttons of the actions they are bound to (src/pad-controls.ts), so every
// rule the page has for those holds for the controller too; the sticks walk
// and look. The tactical map, the glasses, building and the wait to come back
// give a few buttons other work while they last.
import { eased, holdMs, pad, type PadFrame } from "../engine/gamepad";
import { eyeHeightOf } from "../crouch";
import { glassesRules } from "../field-glasses";
import { inputNames } from "../input-names";
import type { ControlAction, ControlSettings } from "../controls";
import { padLabel, shownPadNames, type PadAction, type PadClaim, PadPresses } from "../pad-controls";
import { pads, type PadPlayer } from "../pads";
import type { Game } from "../simulation";
import type { Event as BattleEvent } from "../sim-types";
import { smokeBlocks } from "../smoke";
import { buttons } from "./buttons";

export const padPlayRules = {
  /** Radians a second with the stick right over, from the hip; up and down is slower. */
  turn: 3.3,
  climb: 0.62,
  /** Finer than the mouse's own steps between hip, sights and scope: a stick can't make small moves as well. */
  sights: 0.42,
  scope: 0.16,
  /** Stick travel to turning: small pushes turn slowly. */
  power: 1.9,
  // An enemy in plain sight near the crosshair slows the turn, never moves it.
  steady: { share: 0.55, reach: 70, width: 0.8, least: 0.03, everyMs: 80 },
  /** Metres an explosion is felt in the hands. */
  blast: 26,
  voteMs: 600,
  /** Seconds of a silent battle before the player is told why, and until when. */
  silence: { after: 2, until: 20 },
} as const;

export interface PadHost {
  readonly game: Game;
  readonly settings: ControlSettings;
  readonly canvas: HTMLElement;
  readonly playing: boolean;
  readonly look: { yaw: number; pitch: number };
  readonly glasses: boolean;
  /** Looking through a telescopic sight. */
  readonly inScope: boolean;
  readonly scoped: boolean;
  readonly map: { readonly open: boolean; close(): void; select(): void; toggleMode(): void; steer(x: number, z: number): void };
  /** The key that steps through what the guns can send. */
  readonly callKey: string;
  /** A vote waits for this player's answer. */
  readonly voting: boolean;
  /** Where he may come back while he is down, when there is a choice; and the choosing. */
  deployStep(by: 1 | -1): boolean;
  /** Building between waves: how many works there are to choose from. */
  readonly works: number;
  /** This action's key is down. */
  held(action: ControlAction): boolean;
  /** Enter has something to do: a training step to pass, or the wave to call. */
  readonly next: boolean;
  /** The weapon, or in an aeroplane the seat, that he isn't in now. */
  readonly other: "primary" | "sidearm";
  /** Asking for the rifle already in his hands does something: the plane's gun, or the club. */
  readonly again: boolean;
  /** The browser is still keeping the battle silent; and saying so. */
  readonly silent: boolean;
  sayPressKey(): void;
  turn(yaw: number, pitch: number): void;
  pause(): void;
  /** Takes the mouse out of the way, where the browser lets a controller's button ask for that. */
  holdMouse(): void;
  /** A button went down: the browser may let sound start now. */
  wake(): void;
  handsChanged(): void;
}

export class PadPlay implements PadPlayer {
  /** Walking, as the keys give it: right and forward, up to 1 together. */
  readonly move = { x: 0, z: 0 };
  sprinting = false;
  /** The soldier walks by himself for now (src/auto-walk.ts): a phone's switch, while no thumb is on the stick. */
  walksItself = false;
  /** That switch is on, for the next battle to start as this one ended. */
  autoMove = false;
  private readonly presses = new PadPresses((action, begins) => this.act(action, begins));
  private slow = { until: 0, on: false };
  private shotFelt = 0;
  private hp = 100;
  /** Seconds this battle has been played on the controller without its sound. */
  private silence = 0;

  constructor(private readonly host: PadHost) {
    pads.player = this;
    pads.changed = () => this.nameButtons();
    this.nameButtons();
  }
  /** Prompts name the controller's buttons while it is in use, by the present layout. */
  nameButtons() {
    if (!pads.active) inputNames.pad = inputNames.touch;
    else {
      const { bindings, pad: own } = this.host.settings;
      const names = shownPadNames(own, pads.id),
        stick = own.swapSticks ? "RS" : "LS",
        label = (action: PadAction) => padLabel(own.buttons, action, names);
      const keys = new Map<string, string>([
        [bindings.forward, `${stick} ▲`],
        [bindings.backward, `${stick} ▼`],
        [bindings.left, `${stick} ◀`],
        [bindings.right, `${stick} ▶`],
      ]);
      for (const action of Object.keys(bindings) as ControlAction[])
        if (action === "primary" || action === "sidearm") keys.set(bindings[action], label("swap"));
        else if (!keys.has(bindings[action])) keys.set(bindings[action], label(action as PadAction));
      inputNames.pad = {
        keys,
        fire: label("fire"),
        aim: label("aim"),
        pause: label("pause"),
        call: names[pad.y],
        ownGun: names[pad.x],
        again: `HOLD ${label("swap").replace("HOLD ", "")}`,
      };
    }
    this.host.handsChanged();
  }

  playing() {
    return this.host.playing;
  }
  deadZone() {
    return this.host.settings.pad.deadZone;
  }
  lost() {
    this.host.pause();
  }
  begin(frame: PadFrame) {
    this.presses.settle(frame.buttons);
    this.silence = 0;
    if (pads.active) this.host.holdMouse();
    this.hp = this.host.game.localPlayer.hp;
  }
  rest() {
    this.presses.release();
    this.move.x = this.move.z = 0;
    this.sprinting = false;
  }

  step(frame: PadFrame, dt: number, now: number) {
    const { settings, game, map } = this.host,
      own = settings.pad;
    this.presses.step(frame.buttons, now, own.buttons, (button) => this.claim(button));
    // A press may have paused the battle.
    if (!this.host.playing) return;
    // Some browsers don't take a controller's button as leave to make a sound. Said for a while, not all battle.
    if (this.host.silent) {
      this.silence += dt;
      if (this.silence > padPlayRules.silence.after && this.silence < padPlayRules.silence.until) this.host.sayPressKey();
    }
    const walk = own.swapSticks ? frame.right : frame.left,
      look = own.swapSticks ? frame.left : frame.right;
    if (map.open) {
      this.move.x = this.move.z = 0;
      const push = eased({ x: walk.x + look.x, y: walk.y + look.y }, 1.5);
      if (push.x || push.y) map.steer(push.x * 0.55 * dt, push.y * 0.55 * dt);
      return;
    }
    this.move.x = walk.x;
    this.move.z = -walk.y;
    // He runs until the stick comes back or he takes aim.
    if (Math.hypot(walk.x, walk.y) < 0.6 || buttons.aim) this.sprinting = false;
    if (look.x || look.y) this.turn(eased(look, padPlayRules.power), dt, now);
    const p = game.localPlayer;
    if (p.hp < this.hp - 1) this.shake(0.75, 0.45, p.hp <= 0 ? 420 : 170);
    this.hp = p.hp;
  }

  private turn(push: { x: number; y: number }, dt: number, now: number) {
    const { settings, glasses, scoped } = this.host,
      own = settings.pad,
      r = padPlayRules;
    const scale = glasses ? glassesRules.sensitivity / 0.002 : buttons.aim ? (scoped ? r.scope : r.sights) : 1;
    const steady = own.steadyAim && !glasses && this.nearEnemy(now) ? r.steady.share : 1;
    const rate = r.turn * scale * steady * own.lookSpeed * dt;
    this.host.turn(push.x * rate, -push.y * rate * r.climb * (own.invertY ? -1 : 1));
  }
  /** An enemy he can see stands close by the crosshair. Looked for a few times a second. */
  nearEnemy(now: number): boolean {
    if (now < this.slow.until) return this.slow.on;
    const { game: g, look } = this.host,
      p = g.localPlayer,
      r = padPlayRules.steady;
    this.slow = { until: now + r.everyMs, on: false };
    if (p.hp <= 0) return false;
    const eye = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z };
    let best: { x: number; y: number; z: number } | undefined,
      least = Infinity;
    for (const q of g.players) {
      if (q.team === p.team || q.hp <= 0 || q.coat || q.tank !== undefined) continue;
      const at = { x: q.x, y: q.y + eyeHeightOf(q) * 0.75, z: q.z };
      const flat = Math.hypot(at.x - eye.x, at.z - eye.z);
      if (flat > r.reach || flat < 0.5) continue;
      const turn = Math.atan2(at.x - eye.x, eye.z - at.z) - look.yaw,
        aside = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))),
        above = Math.abs(Math.atan2(at.y - eye.y, flat) - look.pitch);
      const off = Math.hypot(aside, above * 0.7);
      if (off < Math.max(r.least, r.width / flat) && off < least) {
        least = off;
        best = at;
      }
    }
    // Only one he could see himself: this must not feel out men behind cover or smoke.
    return (this.slow.on = !!best && g.collision.ray(eye, best) >= 0.999 && !smokeBlocks(g, eye, best));
  }

  /** What this moment wants of a button instead of its own action. */
  private claim(button: number): PadClaim | undefined {
    const h = this.host;
    if (h.voting && (button === pad.up || button === pad.down))
      return { after: padPlayRules.voteMs, run: () => this.tap(button === pad.up ? "F1" : "F2") };
    if (h.map.open) {
      if (button === pad.a || button === pad.rt) return () => h.map.select();
      if (button === pad.b || button === pad.lt) return () => h.map.close();
      if (button === pad.y) return () => h.map.toggleMode();
      return undefined;
    }
    if (h.glasses && button === pad.y) return () => this.tap(h.callKey);
    if (h.glasses && button === pad.b) return () => this.tap(h.settings.bindings.glasses);
    if (buttons.building) {
      if (button === pad.lb || button === pad.rb)
        return () => window.dispatchEvent(new WheelEvent("wheel", { deltaY: button === pad.rb ? 1 : -1 }));
      if (button === pad.b) return () => this.click(2);
      if (button === pad.x) return () => this.tap(`Digit${h.works + 1}`);
    }
    if (h.again && h.settings.pad.buttons[button].press === "swap")
      return { after: holdMs, run: () => this.tap(h.settings.bindings.primary), tap: () => this.tap(h.settings.bindings[h.other]) };
    if (h.next && button === pad.down) return () => this.tap("Enter");
    if ((button === pad.left || button === pad.right) && h.deployStep(button === pad.right ? 1 : -1)) return () => {};
    return undefined;
  }

  private act(action: PadAction, begins: boolean) {
    if (begins) this.host.wake();
    const { bindings } = this.host.settings;
    if (action === "fire" || action === "aim") this.mouse(action === "fire" ? 0 : 2, begins);
    else if (action === "pause") {
      if (begins) this.tap("Escape");
    } else if (action === "swap") {
      if (begins) this.tap(bindings[this.host.other]);
    } else if (action === "sprint") {
      // In the scope it is the breath, held; on his feet one press sets him running.
      if (!begins || this.host.inScope) this.key(bindings.sprint, begins);
      else this.sprinting = !this.sprinting;
    } else this.key(bindings[action], begins);
  }
  private key(code: string, down: boolean) {
    window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, bubbles: true, cancelable: true }));
  }
  private tap(code: string) {
    this.key(code, true);
    this.key(code, false);
  }
  private mouse(button: 0 | 2, down: boolean) {
    this.host.canvas.dispatchEvent(new MouseEvent(down ? "mousedown" : "mouseup", { button, bubbles: true, cancelable: true }));
  }
  private click(button: 0 | 2) {
    this.mouse(button, true);
    this.mouse(button, false);
  }

  /** What the hands feel of the battle's events: his own shots and near blasts. */
  event(e: BattleEvent) {
    if (!pads.active) return;
    const p = this.host.game.localPlayer;
    if (e.type === "fire" && e.actor === p.id) {
      const now = performance.now();
      if (now - this.shotFelt < 60) return;
      this.shotFelt = now;
      const automatic = p.weapon === "machineGun" || p.weapon === "smg";
      if (automatic) this.shake(0.3, 0.3, 60);
      else this.shake(p.weapon === "pistol" ? 0.35 : 0.6, 0.6, 110);
    } else if (e.type === "grenadeExplosion" || e.type === "artilleryImpact") {
      const near = 1 - Math.hypot(e.at.x - p.x, e.at.z - p.z) / padPlayRules.blast;
      if (near > 0) this.shake(near, near * 0.6, 160 + 260 * near);
    }
  }
  /** A hit of his own, by its weight (src/app/hit-feel.ts). */
  struck(weight: number, down: boolean) {
    if (pads.active) this.shake(down ? 0.55 * weight : 0.15, down ? 0.4 : 0.5 * weight, down ? 90 : 45);
  }
  private shake(strong: number, weak: number, ms: number) {
    if (this.host.settings.pad.vibration) pads.rumble(strong, weak, ms);
  }
}
