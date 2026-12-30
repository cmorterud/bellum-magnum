// The sums behind the touch controls (src/phone/touch-play.ts), apart from
// the page so they can be tested without one.

export const thumbRules = {
  /** CSS pixels from where the left thumb lands to a full push. */
  reach: 54,
  /** Share of that which does nothing: a thumb never rests quite still. */
  dead: 0.16,
  /** Pushed this far past a full push, and mostly forward, he runs. */
  runAt: 1.25,
  /** Running, he goes on until the thumb is back inside this, so that a thumb on the edge doesn't make him stutter. */
  runKeep: 0.95,
  /** The stick's middle comes along behind a thumb pushed further than this, so that turning back is always as short. */
  leash: 1.45,
  /** Radians the view turns for each CSS pixel the right thumb slides, from the hip. */
  look: 0.0058,
  climb: 0.8,
  sights: 0.5,
  scope: 0.2,
  /** With an enemy he can see close by the crosshair the view turns slower. It is never turned for him. */
  steady: 0.6,
  /** A touch shorter and stiller than this is a tap. */
  tap: { ms: 260, px: 12 },
  /** A thumb that has slid this far from where it landed on a button is turning the view, and the button isn't pressed. */
  slid: 8,
  /** Use has to be held for some things: a thumb still on it this long begins (ms). */
  hold: 140,
  /** Pushed on against a ledge for `ms`, slower than `speed` metres a second, he climbs it; not again for `rest` ms. */
  climbing: { push: 0.75, speed: 0.8, ms: 250, rest: 900 },
} as const;

export interface Push {
  /** Right and forward, up to 1 together. */
  x: number;
  z: number;
  run: boolean;
}
/** What the left thumb asks for, `dx` and `dy` pixels from the stick's middle. */
export function push(dx: number, dy: number, running = false, r = thumbRules): Push {
  const far = Math.hypot(dx, dy) / r.reach;
  if (far <= r.dead) return { x: 0, z: 0, run: false };
  const strength = Math.min(1, (far - r.dead) / (1 - r.dead)),
    unit = strength / (far * r.reach);
  return { x: dx * unit, z: -dy * unit || 0, run: far >= (running ? r.runKeep : r.runAt) && -dy > Math.abs(dx) * (running ? 0.6 : 1) };
}

/** Where the stick's middle goes as the thumb moves: it stays, until the thumb drags it along. */
export function dragged(middle: { x: number; y: number }, thumb: { x: number; y: number }, r = thumbRules) {
  const dx = thumb.x - middle.x,
    dy = thumb.y - middle.y,
    far = Math.hypot(dx, dy),
    most = r.reach * r.leash;
  return far <= most ? middle : { x: thumb.x - (dx * most) / far, y: thumb.y - (dy * most) / far };
}

/** Climbs what he is pushed against, so that the thumb needn't leave the view for Jump. */
export class ClimbAhead {
  private since: number | undefined;
  private next = 0;
  /** Asked a few times a second; true once for each climb. `ledge` is only looked for when he is stopped. */
  step(now: number, strength: number, speed: number, ledge: () => boolean): boolean {
    const r = thumbRules.climbing;
    if (now < this.next || strength < r.push || speed > r.speed || !ledge()) {
      this.since = undefined;
      return false;
    }
    this.since ??= now;
    if (now - this.since < r.ms) return false;
    this.since = undefined;
    this.next = now + r.rest;
    return true;
  }
}

/** How far the view turns for a slide of the right thumb. */
export function turnFor(dx: number, dy: number, s: { aiming: boolean; scoped: boolean; steady: boolean; speed: number; invert: boolean }) {
  const r = thumbRules,
    k = r.look * s.speed * (s.aiming ? (s.scoped ? r.scope : r.sights) : 1) * (s.steady ? r.steady : 1);
  return { yaw: dx * k, pitch: -dy * k * r.climb * (s.invert ? -1 : 1) };
}

export const followRules = {
  /** The view comes round by itself only this long after a thumb last turned it or fired (ms). */
  quiet: 900,
  /** Radians either side of ahead that are left alone, so that he may look about a little. */
  free: 0.12,
  /** Share of the way made each second, and the most, in radians a second. */
  share: 2.4,
  most: 1.7,
} as const;
/** How far the view turns by itself in `seconds` towards where he walks: `off` is the way to it, in radians. */
export function comeRound(off: number, seconds: number, r = followRules) {
  const turn = Math.atan2(Math.sin(off), Math.cos(off)),
    far = Math.abs(turn) - r.free;
  return far <= 0 ? 0 : Math.sign(turn) * Math.min(far, Math.min(r.most, Math.abs(turn) * r.share) * seconds);
}

/** Whether a prompt on screen asks for the button with this name: "USE · TAKE THE GUN", "HOLD USE". */
export const promptNames = (prompts: string, name: string) => new RegExp(`(^|[^A-Z])${name}( ·|$|\\n| TO )`).test(prompts);
