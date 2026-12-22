// Reading a game controller (the browser's Gamepad API, "standard" layout):
// which buttons are down and where the sticks are, with the rest of a worn
// stick's drift taken out. Nothing here knows what a button does.

/** Buttons of the standard layout, by their number in Gamepad.buttons. */
export const pad = {
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  lb: 4,
  rb: 5,
  lt: 6,
  rt: 7,
  back: 8,
  start: 9,
  l3: 10,
  r3: 11,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;
/** The buttons a game may use; the one after them is the console's own. */
export const padButtonCount = 16;
/** How long a button is down before that is a hold, not a press. */
export const holdMs = 260;
/** How far a trigger is pulled before it counts. */
export const triggerPoint = 0.3;

export interface Stick {
  x: number;
  y: number;
}
export interface PadFrame {
  /** Down now, by button number. */
  buttons: boolean[];
  /** Right is +x and toward the player +y, 0 to 1 long. */
  left: Stick;
  right: Stick;
}
/** What is read of a Gamepad. */
export interface PadSource {
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
  readonly axes: readonly number[];
}

/** A stick with the middle `dead` of its travel ignored: 0 at the edge of that, 1 at the rim, in any direction. */
export function deadZone(x: number, y: number, dead: number): Stick {
  const r = Math.hypot(x, y);
  if (!(r > dead)) return { x: 0, y: 0 };
  const k = Math.min(1, (r - dead) / (1 - dead)) / r;
  return { x: x * k, y: y * k };
}
/** Small pushes made finer and a full push left alone, whatever the direction. */
export function eased(stick: Stick, power: number): Stick {
  const r = Math.hypot(stick.x, stick.y);
  if (!r) return { x: 0, y: 0 };
  const k = r ** (power - 1);
  return { x: stick.x * k, y: stick.y * k };
}
export function readPad(source: PadSource, dead: number): PadFrame {
  const axis = (i: number) => source.axes[i] ?? 0;
  return {
    buttons: Array.from({ length: padButtonCount }, (_, i) => {
      const b = source.buttons[i];
      return !!b && (i === pad.lt || i === pad.rt ? b.value > triggerPoint || (b.pressed && b.value === 0) : b.pressed);
    }),
    left: deadZone(axis(0), axis(1), dead),
    right: deadZone(axis(2), axis(3), dead),
  };
}
/** Someone is using it: a button down or a stick well over. */
export const padInUse = (frame: PadFrame) =>
  frame.buttons.some(Boolean) || Math.hypot(frame.left.x, frame.left.y) > 0.3 || Math.hypot(frame.right.x, frame.right.y) > 0.3;
