// A game controller's layout: what each button does when pressed and when
// held, its settings, and the names printed on it. Every action sits on
// exactly one button; moving one swaps it with what was there, so nothing the
// game needs can be lost while rebinding.
import { holdMs, padButtonCount } from "./engine/gamepad";
import type { ControlAction } from "./controls";

/** Everything a button can do: the keyboard's actions but walking (the stick), the mouse buttons, pause and changing weapon. */
export type PadAction =
  Exclude<ControlAction, "forward" | "backward" | "left" | "right" | "primary" | "sidearm"> | "fire" | "aim" | "pause" | "swap";
export interface PadSlot {
  press: PadAction | null;
  hold: PadAction | null;
}
export type PadSlotName = keyof PadSlot;
export interface PadSettings {
  buttons: PadSlot[];
  /** Turning speed, a multiple of the standard. */
  lookSpeed: number;
  /** Stick up looks down. */
  invertY: boolean;
  /** Share of a stick's travel ignored in the middle. */
  deadZone: number;
  /** Walk with the right stick and look with the left. */
  swapSticks: boolean;
  /** The view turns slower while an enemy in plain sight is near the crosshair. */
  steadyAim: boolean;
  vibration: boolean;
  /** Whose names the prompts use. Steam and other helpers pass every controller off as an Xbox one. */
  names: "auto" | PadFamily;
}
export const padLookRange = { min: 0.25, max: 3, step: 0.05 } as const;
export const padDeadRange = { min: 0.02, max: 0.4, step: 0.02 } as const;

const slot = (press: PadAction | null, hold: PadAction | null = null): PadSlot => ({ press, hold });
export const freshPadButtons = (): PadSlot[] => [
  slot("mantle"),
  slot("crouch", "prone"),
  slot("reload", "interact"),
  slot("swap", "emplace"),
  slot("grenade", "smoke"),
  slot("spot", "order"),
  slot("aim"),
  slot("fire"),
  slot("tactical", "scoreboard"),
  slot("pause"),
  slot("sprint"),
  slot("melee"),
  slot("glasses", "view"),
  slot("whistle"),
  slot("mask", "salute"),
  slot("valour", "rally"),
];
export const freshPad = (): PadSettings => ({
  buttons: freshPadButtons(),
  lookSpeed: 1,
  invertY: false,
  deadZone: 0.14,
  swapSticks: false,
  steadyAim: true,
  vibration: true,
  names: "auto",
});
const everyAction = freshPadButtons().flatMap((s) => [s.press, s.hold].filter((a) => a !== null));

/** Actions that go on for as long as the button is down, so they can't share a press with a hold. */
const steady: readonly PadAction[] = ["fire", "aim", "interact", "scoreboard", "sprint"];
/** Why this can't be the layout, or null. */
function trouble(buttons: readonly PadSlot[], names: readonly string[]): string | null {
  const at = buttons.findIndex((s) => s.hold && s.press && steady.includes(s.press));
  if (at < 0) return null;
  return `${padActionLabels[buttons[at].press!]} is held down, so ${names[at]} can't also have a hold action. Move that first.`;
}
/**
 * Puts `action` on a button's press or hold; what was there goes where the
 * action came from. Returns why not, and changes nothing, when it can't be.
 */
export function bindPad(
  settings: PadSettings,
  action: PadAction,
  button: number,
  which: PadSlotName,
  names: readonly string[],
): string | null {
  const next = settings.buttons.map((s) => ({ ...s }));
  for (const s of next) for (const w of ["press", "hold"] as const) if (s[w] === action) s[w] = settings.buttons[button][which];
  next[button][which] = action;
  const why = trouble(next, names);
  if (!why) settings.buttons = next;
  return why;
}

/** Saved settings read back; anything missing or odd takes its default. */
export function loadPad(saved: unknown): PadSettings {
  const settings = freshPad();
  if (typeof saved !== "object" || !saved) return settings;
  const from = saved as Partial<Record<keyof PadSettings, unknown>>;
  const within = (v: unknown, r: { min: number; max: number }): v is number => typeof v === "number" && v >= r.min && v <= r.max;
  if (within(from.lookSpeed, padLookRange)) settings.lookSpeed = from.lookSpeed;
  if (within(from.deadZone, padDeadRange)) settings.deadZone = from.deadZone;
  for (const key of ["invertY", "swapSticks", "steadyAim", "vibration"] as const) {
    const v = from[key];
    if (typeof v === "boolean") settings[key] = v;
  }
  if (padFamilies.some((f) => f === from.names)) settings.names = from.names as PadFamily;
  if (Array.isArray(from.buttons) && from.buttons.length === padButtonCount) {
    const buttons = from.buttons.map((s: Partial<PadSlot> | null) => ({ press: s?.press ?? null, hold: s?.hold ?? null }));
    const used = buttons.flatMap((s) => [s.press, s.hold].filter((a) => a !== null));
    // Every action once: a layout from before an action existed starts afresh.
    if (used.length === everyAction.length && everyAction.every((a) => used.includes(a)) && !trouble(buttons, []))
      settings.buttons = buttons;
  }
  return settings;
}

export const padActionLabels: Record<PadAction, string> = {
  fire: "Fire",
  aim: "Aim",
  pause: "Pause",
  swap: "Change weapon (in an aeroplane: change seat)",
  sprint: "Sprint / hold breath in the scope",
  crouch: "Crouch / slide",
  prone: "Prone / dive",
  reload: "Reload",
  melee: "Bayonet / charge",
  grenade: "Grenade",
  smoke: "Smoke",
  mantle: "Hop / mantle / kick",
  tactical: "Map",
  view: "Change view",
  scoreboard: "Scoreboard",
  valour: "Spend valour",
  order: "Order section",
  interact: "Interact",
  emplace: "Set up kit",
  whistle: "Whistle",
  mask: "Gas mask",
  salute: "Co-op salute",
  rally: "Co-op regroup",
  spot: "Point out to squad (online)",
  glasses: "Call artillery",
};

export const padFamilies = ["playstation", "xbox", "nintendo"] as const;
export type PadFamily = (typeof padFamilies)[number];
/** Whose names are on the buttons, from what the browser calls the controller. */
export function padFamily(id: string): PadFamily {
  if (/054c|playstation|dualshock|dualsense|wireless controller/i.test(id) && !/xbox|045e/i.test(id)) return "playstation";
  if (/057e|nintendo|joy-?con|switch/i.test(id)) return "nintendo";
  return "xbox";
}
const dpad = ["D-PAD ▲", "D-PAD ▼", "D-PAD ◀", "D-PAD ▶"];
const buttonNames: Record<PadFamily, readonly string[]> = {
  xbox: ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "VIEW", "MENU", "LS", "RS", ...dpad],
  playstation: ["✕", "○", "□", "△", "L1", "R1", "L2", "R2", "CREATE", "OPTIONS", "L3", "R3", ...dpad],
  // The browser numbers buttons by place, so the bottom one is B here.
  nintendo: ["B", "A", "Y", "X", "L", "R", "ZL", "ZR", "−", "+", "LS", "RS", ...dpad],
};
/** The names to show: the player's choice, or the controller's own. */
export const shownPadNames = (settings: Pick<PadSettings, "names">, id: string) =>
  buttonNames[settings.names === "auto" ? padFamily(id) : settings.names];
export const padButtonNames = (family: PadFamily) => buttonNames[family];
/** The button that does `action`, as a prompt says it: "RT", or "HOLD X". */
export function padLabel(buttons: readonly PadSlot[], action: PadAction, names: readonly string[]): string {
  for (let i = 0; i < buttons.length; i++) {
    if (buttons[i].press === action) return names[i];
    if (buttons[i].hold === action) return `HOLD ${names[i]}`;
  }
  return "?";
}

/** What a moment of the battle does with a button instead of its own action: at once, or after holding it (`tap`: when let go sooner). */
export type PadClaim = (() => void) | HeldClaim;
interface HeldClaim {
  after: number;
  run: () => void;
  tap?: () => void;
}
interface Down {
  since: number;
  sent?: PadAction;
  claim?: HeldClaim;
  /** Done with until it is let go. */
  spent?: boolean;
}
/**
 * Turns buttons into actions beginning and ending. A button with one action
 * begins it at once; one with a hold action as well does its press as it is
 * let go early, or its hold once it has been down long enough.
 */
export class PadPresses {
  private down: (Down | undefined)[] = [];
  constructor(private readonly emit: (action: PadAction, begins: boolean) => void) {}

  /** Buttons down now belong to what came before (a menu): ignored until let go. */
  settle(buttons: readonly boolean[]) {
    this.release();
    this.down = buttons.map((d) => (d ? { since: 0, spent: true } : undefined));
  }
  /** Ends whatever is going on. */
  release() {
    for (const d of this.down) if (d?.sent) this.emit(d.sent, false);
    this.down = this.down.map((d) => d && { since: d.since, spent: true });
  }
  step(buttons: readonly boolean[], now: number, slots: readonly PadSlot[], claim: (button: number) => PadClaim | undefined) {
    for (let i = 0; i < slots.length; i++) {
      const { press, hold } = slots[i],
        was = this.down[i];
      if (buttons[i] && !was) {
        const d: Down = (this.down[i] = { since: now });
        const taken = claim(i);
        if (typeof taken === "function") {
          d.spent = true;
          taken();
        } else if (taken) d.claim = taken;
        else if (press && !hold) {
          d.sent = press;
          this.emit(press, true);
        }
      } else if (buttons[i] && was && !was.spent && !was.sent) {
        if (was.claim) {
          if (now - was.since < was.claim.after) continue;
          was.spent = true;
          was.claim.run();
        } else if (hold && now - was.since >= holdMs) {
          was.sent = hold;
          this.emit(hold, true);
        }
      } else if (!buttons[i] && was) {
        this.down[i] = undefined;
        if (was.sent) this.emit(was.sent, false);
        else if (was.claim && !was.spent) was.claim.tap?.();
        else if (!was.spent && !was.claim && press) {
          this.emit(press, true);
          this.emit(press, false);
        }
      }
    }
  }
}
