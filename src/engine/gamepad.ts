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
  readonly id?: string;
  readonly mapping?: string;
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
  const from = padLayout(source),
    axis = (i: number) => source.axes[from.axes[i]] ?? 0,
    // Four buttons after its own, or one axis with a place for each direction.
    cross = from.rawCross ? source.buttons.length - 4 : pad.up,
    hat = from.rawCross && source.buttons.length < sonyButtons + 4 ? source.axes[hatAxis] : undefined;
  return {
    buttons: Array.from({ length: padButtonCount }, (_, i) => {
      if (i >= pad.up && hat !== undefined) return hatPoints(hat, i);
      const b = source.buttons[i >= pad.up ? cross + i - pad.up : from.buttons[i]];
      if (i === pad.back && source.buttons[from.touchpad]?.pressed) return true;
      return !!b && (i === pad.lt || i === pad.rt ? b.value > triggerPoint || (b.pressed && b.value === 0) : b.pressed);
    }),
    left: deadZone(axis(0), axis(1), dead),
    right: deadZone(axis(2), axis(3), dead),
  };
}

/** Where a controller keeps each thing the standard layout has. */
interface PadLayout {
  /** The first twelve buttons, in the standard order. */
  buttons: readonly number[];
  /** Left stick across and down, right stick across and down. */
  axes: readonly number[];
  /** The touchpad pressed in, -1 without one. It does what the small button beside it does. */
  touchpad: number;
  /** The D-pad comes as the controller sends it, not as buttons 12 to 15. */
  rawCross: boolean;
}
const inOrder = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const standardLayout: PadLayout = { buttons: inOrder, axes: [0, 1, 2, 3], touchpad: -1, rawCross: false };
const sonyLayout: PadLayout = { ...standardLayout, touchpad: 17 };
// A PS4 or PS5 controller as it sends itself, for a browser that doesn't know
// it (Firefox before 153 with a PS5 one): square comes first, and the triggers'
// travel is axes 3 and 4, in the middle of the right stick's 2 and 5.
const rawSonyLayout: PadLayout = { buttons: [1, 2, 0, ...inOrder.slice(3)], axes: [0, 1, 2, 5], touchpad: 13, rawCross: true };
/** Buttons a PS4 controller has of its own; a PS5 one has another, for the microphone. */
const sonyButtons = 14;
/** The axis some browsers give the D-pad: -1 is up, then clockwise in sevenths of 2, and past 1 when it is let go. */
const hatAxis = 9;
function hatPoints(value: number, button: number): boolean {
  const at = ((value + 1) * 7) / 2,
    eighth = Math.round(at);
  // An axis nobody has touched yet says 0, which is no direction.
  if (eighth < 0 || eighth > 7 || Math.abs(at - eighth) > 0.2) return false;
  const middle = button === pad.up ? 0 : button === pad.right ? 2 : button === pad.down ? 4 : 6,
    off = Math.abs(eighth - middle);
  return Math.min(off, 8 - off) <= 1;
}
const sonyMaker = /054c/i,
  // DualShock 4 (both), its USB adapter, DualSense and DualSense Edge.
  sonyModels = /05c4|09cc|0ba0|0ce6|0df2|dualsense|dualshock ?4/i;
function padLayout({ id = "", mapping }: PadSource): PadLayout {
  const sony = sonyModels.test(id) && (sonyMaker.test(id) || /dualsense|dualshock/i.test(id));
  if (mapping === "standard" || mapping === undefined) return sony ? sonyLayout : standardLayout;
  return sony ? rawSonyLayout : standardLayout;
}
/** Its buttons are where their names say: the browser knows this controller, or we do. */
export const knownPad = (source: PadSource) => source.mapping === "standard" || padLayout(source) === rawSonyLayout;

/** Someone is using it: a button down or a stick well over. */
export const padInUse = (frame: PadFrame) =>
  frame.buttons.some(Boolean) || Math.hypot(frame.left.x, frame.left.y) > 0.3 || Math.hypot(frame.right.x, frame.right.y) > 0.3;
