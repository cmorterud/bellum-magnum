// The sums behind the touch controls (src/phone/touch-play.ts), apart from
// the page so they can be tested without one.

export const thumbRules = {
  /** CSS pixels from where the left thumb lands to a full push. */
  reach: 54,
  /** Share of that which does nothing: a thumb never rests quite still. */
  dead: 0.16,
  /** Pushed this far past a full push, and mostly forward, he runs. */
  runAt: 1.25,
  /** Radians the view turns for each CSS pixel the right thumb slides, from the hip. */
  look: 0.0058,
  climb: 0.8,
  sights: 0.5,
  scope: 0.2,
  /** With an enemy he can see close by the crosshair the view turns slower. It is never turned for him. */
  steady: 0.6,
  /** A touch shorter and stiller than this is a tap. */
  tap: { ms: 260, px: 12 },
} as const;

export interface Push {
  /** Right and forward, up to 1 together. */
  x: number;
  z: number;
  run: boolean;
}
/** What the left thumb asks for, `dx` and `dy` pixels from where it landed. */
export function push(dx: number, dy: number, r = thumbRules): Push {
  const far = Math.hypot(dx, dy) / r.reach;
  if (far <= r.dead) return { x: 0, z: 0, run: false };
  const strength = Math.min(1, (far - r.dead) / (1 - r.dead)),
    unit = strength / (far * r.reach);
  return { x: dx * unit, z: -dy * unit || 0, run: far >= r.runAt && -dy > Math.abs(dx) };
}

/** How far the view turns for a slide of the right thumb. */
export function turnFor(dx: number, dy: number, s: { aiming: boolean; scoped: boolean; steady: boolean; speed: number; invert: boolean }) {
  const r = thumbRules,
    k = r.look * s.speed * (s.aiming ? (s.scoped ? r.scope : r.sights) : 1) * (s.steady ? r.steady : 1);
  return { yaw: dx * k, pitch: -dy * k * r.climb * (s.invert ? -1 : 1) };
}

/** Whether a prompt on screen asks for the button with this name: "USE · TAKE THE GUN", "HOLD USE". */
export const promptNames = (prompts: string, name: string) => new RegExp(`(^|[^A-Z])${name}( ·|$|\\n| TO )`).test(prompts);
