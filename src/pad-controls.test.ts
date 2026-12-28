import { describe, expect, it } from "vitest";
import { controlHints } from "./control-hints";
import { freshControls, keyLabel, loadControls, ownKeys, saveControls } from "./controls";
import { deadZone, eased, holdMs, knownPad, pad, type PadSource, readPad } from "./engine/gamepad";
import { nearestBox } from "./engine/ui/pad-focus";
import { inputNames } from "./input-names";
import {
  bindPad,
  freshPad,
  loadPad,
  type PadAction,
  padActionLabels,
  padButtonNames,
  padFamily,
  padLabel,
  shownPadNames,
  PadPresses,
} from "./pad-controls";

const xbox = padButtonNames("xbox");
const down = (...buttons: number[]) => Array.from({ length: 16 }, (_, i) => buttons.includes(i));

it("ignores a stick's drift, reaches full travel at the rim and keeps its direction", () => {
  expect(deadZone(0.1, 0.05, 0.14)).toEqual({ x: 0, y: 0 });
  expect(deadZone(1, 0, 0.14).x).toBeCloseTo(1);
  const corner = deadZone(1, 1, 0.14);
  expect(Math.hypot(corner.x, corner.y)).toBeCloseTo(1);
  const fine = eased({ x: 0.3, y: 0.4 }, 2);
  expect(Math.hypot(fine.x, fine.y)).toBeCloseTo(0.25);
  expect(fine.y / fine.x).toBeCloseTo(4 / 3);
});
it("reads a trigger by how far it is pulled, and a controller with fewer parts", () => {
  const button = (value: number, pressed = value > 0) => ({ value, pressed });
  const buttons = Array.from({ length: 8 }, () => button(0));
  buttons[pad.rt] = button(0.1);
  expect(readPad({ buttons, axes: [0, -1] }, 0.14).buttons[pad.rt]).toBe(false);
  buttons[pad.rt] = button(0.6);
  const frame = readPad({ buttons, axes: [0, -1] }, 0.14);
  expect(frame.buttons[pad.rt]).toBe(true);
  expect(frame.left.y).toBeCloseTo(-1);
  expect(frame.right).toEqual({ x: 0, y: 0 });
});
describe("a PlayStation controller", () => {
  const chrome = "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)";
  const made = (id: string, mapping: string, count: number, axes: number[], ...held: number[]): PadSource => ({
    id,
    mapping,
    axes,
    buttons: Array.from({ length: count }, (_, i) => ({ pressed: held.includes(i), value: held.includes(i) ? 1 : 0 })),
  });
  const pressed = (source: PadSource) => readPad(source, 0.14).buttons.flatMap((on, i) => (on ? [i] : []));
  it("opens the map with the touchpad as well as Create", () => {
    expect(pressed(made(chrome, "standard", 18, [0, 0, 0, 0], 17))).toEqual([pad.back]);
    // Button 17 is something else on other makes.
    expect(
      pressed(made("Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)", "standard", 18, [0, 0, 0, 0], 17)),
    ).toEqual([]);
  });
  // Firefox before 153: square first, triggers' travel at -1 between the right stick's two axes, the D-pad after its own buttons.
  it("is put in order where the browser passes it on as it comes", () => {
    const raw = (axes: number[], ...held: number[]) => made("054c-0ce6-DualSense Wireless Controller", "", 19, axes, ...held);
    const rest = [0, 0, 0, -1, -1, 0];
    expect(knownPad(raw(rest))).toBe(true);
    expect(pressed(raw(rest))).toEqual([]);
    expect([0, 1, 2, 3, 6, 7, 8, 9, 13].map((b) => pressed(raw(rest, b))[0])).toEqual([
      pad.x,
      pad.a,
      pad.b,
      pad.y,
      pad.lt,
      pad.rt,
      pad.back,
      pad.start,
      pad.back,
    ]);
    expect([15, 16, 17, 18].map((b) => pressed(raw(rest, b))[0])).toEqual([pad.up, pad.down, pad.left, pad.right]);
    const still = readPad(raw(rest), 0.14);
    expect([still.left, still.right]).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ]);
    expect(readPad(raw([0, 0, 0, -1, -1, 1]), 0.14).right).toEqual({ x: 0, y: 1 });
    // The PS button and the microphone are nobody's.
    expect(pressed(raw(rest, 12, 14))).toEqual([]);
  });
  it("reads a D-pad sent as one axis", () => {
    const hat = (v: number) => pressed(made("Wireless Controller (Vendor: 054c Product: 0df2)", "", 15, [0, 0, 0, -1, -1, 0, 0, 0, 0, v]));
    expect(hat(0)).toEqual([]);
    expect(hat(9 / 7)).toEqual([]);
    expect(hat(-1)).toEqual([pad.up]);
    expect(hat(-1 + 2 / 7)).toEqual([pad.up, pad.right]);
    expect(hat(-1 + 8 / 7)).toEqual([pad.down]);
    expect(hat(1)).toEqual([pad.up, pad.left]);
  });
  it("can be given its names when Steam passes it off as an Xbox one", () => {
    const settings = freshPad(),
      steam = "Xbox 360 Controller (XInput STANDARD GAMEPAD)";
    expect(shownPadNames(settings, steam)[pad.a]).toBe("A");
    expect(shownPadNames(settings, chrome)[pad.a]).toBe("✕");
    settings.names = "playstation";
    expect(shownPadNames(loadPad(settings), steam)[pad.a]).toBe("✕");
    expect(loadPad({ names: "sega" }).names).toBe("auto");
  });
});
it("puts every action on one button, and swaps when one moves", () => {
  const settings = freshPad();
  const all = Object.keys(padActionLabels) as PadAction[];
  const placed = () => settings.buttons.flatMap((s) => [s.press, s.hold]).filter(Boolean);
  expect(placed().sort()).toEqual([...all].sort());
  expect(bindPad(settings, "melee", pad.b, "press", xbox)).toBeNull();
  expect(padLabel(settings.buttons, "melee", xbox)).toBe("B");
  expect(padLabel(settings.buttons, "crouch", xbox)).toBe("RS");
  expect(placed().sort()).toEqual([...all].sort());
  // Fire is held down, so its button can have no hold action.
  const before = structuredClone(settings);
  expect(bindPad(settings, "smoke", pad.rt, "hold", xbox)).toContain("Fire is held down");
  expect(settings).toEqual(before);
});
it("saves with the other controls, and falls back when the saved layout is not whole", () => {
  const settings = freshControls();
  bindPad(settings.pad, "grenade", pad.r3, "press", xbox);
  settings.pad.lookSpeed = 1.5;
  settings.pad.vibration = false;
  let data = "";
  saveControls(settings, { setItem: (_, value) => (data = value) });
  expect(loadControls({ getItem: () => data })).toEqual(settings);
  const broken = structuredClone(settings.pad);
  broken.buttons[pad.rt].press = null;
  expect(loadPad(broken).buttons).toEqual(freshPad().buttons);
  expect(loadPad(broken).lookSpeed).toBe(1.5);
  expect(loadPad({ buttons: "x", deadZone: 9 })).toEqual(freshPad());
});

function hands() {
  const said: string[] = [];
  const presses = new PadPresses((action, begins) => said.push(`${begins ? "+" : "-"}${action}`));
  const { buttons } = freshPad();
  return { said, presses, step: (now: number, ...b: number[]) => presses.step(down(...b), now, buttons, () => undefined) };
}
it("fires at once, and tells a tap from a hold on a shared button", () => {
  const { said, step } = hands();
  step(0, pad.rt);
  expect(said).toEqual(["+fire"]);
  step(20);
  expect(said.splice(0)).toEqual(["+fire", "-fire"]);
  step(100, pad.x);
  expect(said).toEqual([]);
  step(180);
  expect(said.splice(0)).toEqual(["+reload", "-reload"]);
  step(200, pad.x);
  step(200 + holdMs, pad.x);
  expect(said).toEqual(["+interact"]);
  step(2000, pad.x);
  step(2010);
  expect(said).toEqual(["+interact", "-interact"]);
});
it("ignores buttons still down from a menu, and ends a hold when the battle stops", () => {
  const { said, presses, step } = hands();
  presses.settle(down(pad.rt));
  step(0, pad.rt);
  step(10);
  expect(said).toEqual([]);
  step(20, pad.rt);
  presses.release();
  step(30, pad.rt);
  expect(said).toEqual(["+fire", "-fire"]);
});
it("lets the moment take a button, at once or after holding it", () => {
  const { said, presses } = hands();
  const { buttons } = freshPad();
  let ran = 0;
  const now = (t: number, b: number[], after?: number) =>
    presses.step(down(...b), t, buttons, () => (after ? { after, run: () => ran++ } : () => ran++));
  now(0, [pad.a]);
  now(10, []);
  expect(ran).toBe(1);
  now(20, [pad.up], 600);
  now(300, [pad.up], 600);
  now(310, [], 600);
  expect(ran).toBe(1);
  now(400, [pad.up], 600);
  now(1000, [pad.up], 600);
  now(2000, [pad.up], 600);
  expect(ran).toBe(2);
  expect(said).toEqual([]);
});
it("names the buttons as the controller does, only while it is in use", () => {
  expect(padFamily("Xbox 360 Controller (XInput STANDARD GAMEPAD)")).toBe("xbox");
  expect(padFamily("DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)")).toBe("playstation");
  expect(padFamily("Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)")).toBe("xbox");
  expect(padFamily("Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)")).toBe("nintendo");
  const settings = freshControls();
  const text = () => controlHints(settings, { kind: "tank" }).map((h) => h.text);
  expect(text()[0]).toBe("WASD DRIVE");
  inputNames.pad = {
    keys: new Map([
      [settings.bindings.forward, "LS ▲"],
      [settings.bindings.interact, "HOLD X"],
    ]),
    fire: "RT",
    aim: "LT",
    pause: "MENU",
    call: "Y",
    ownGun: "X",
    again: "HOLD Y",
  };
  try {
    expect(keyLabel(settings.bindings.interact)).toBe("HOLD X");
    expect(ownKeys("Press E to circle, W for a low pass. 3 or 4 players. Take flag E", settings)).toBe(
      "Press HOLD X to circle, LS ▲ for a low pass. 3 or 4 players. Take flag E",
    );
    expect(text().slice(0, 4)).toEqual(["LS DRIVE", "RT MACHINE GUNS", "LT MAIN GUN", "HOLD X GET OUT"]);
  } finally {
    inputNames.pad = undefined;
  }
});
it("moves to the control that lies that way, in line before merely near", () => {
  const box = (left: number, top: number, w = 100, h = 40) => ({ left, top, right: left + w, bottom: top + h });
  const from = box(0, 0);
  const boxes = [box(120, 0), box(0, 60), box(110, 50), box(0, 300)];
  expect(nearestBox(from, boxes, "right")).toBe(0);
  expect(nearestBox(from, boxes, "down")).toBe(1);
  expect(nearestBox(from, boxes, "up")).toBe(-1);
  expect(nearestBox(boxes[3], [from, ...boxes.slice(0, 3)], "up")).toBe(2);
});
