import { expect, it } from "vitest";
import { calmMotion, freshControls, loadControls, saveControls, rebind, SprintInput } from "./controls";
const key = (code: string) => ({ code, ctrlKey: false, metaKey: false, altKey: false });
it("persists bindings, sprint and camera settings and tolerates invalid or unavailable storage", () => {
  const settings = freshControls();
  expect(settings.firstPerson).toBe(true);
  expect(rebind(settings, "sprint", key("KeyK"))).toBeNull();
  expect(settings.cameraShake).toBe(true);
  settings.toggleSprint = true;
  settings.firstPerson = false;
  settings.cameraShake = false;
  let data = "";
  saveControls(settings, {
    setItem: (_, value) => {
      data = value;
    },
  });
  expect(loadControls({ getItem: () => data })).toEqual(settings);
  expect(loadControls({ getItem: () => "broken" })).toEqual(freshControls());
  expect(
    loadControls({
      getItem: () => {
        throw Error();
      },
    }),
  ).toEqual(freshControls());
  saveControls(settings, {
    setItem: () => {
      throw Error();
    },
  });
});
it("rejects conflicts and browser shortcut combinations without changing bindings", () => {
  const settings = freshControls(),
    before = structuredClone(settings);
  expect(rebind(settings, "sprint", key("KeyW"))).toContain("Already assigned");
  expect(rebind(settings, "sprint", key("Escape"))).not.toBeNull();
  expect(rebind(settings, "sprint", { ...key("KeyW"), ctrlKey: true })).not.toBeNull();
  expect(rebind(settings, "sprint", key("<script>"))).not.toBeNull();
  expect(settings).toEqual(before);
  const invalid = { ...settings, bindings: { ...settings.bindings, sprint: "KeyW" } };
  expect(loadControls({ getItem: () => JSON.stringify(invalid) }).bindings).toEqual(before.bindings);
});
it("debounces toggle sprint and clears the latch on lifecycle resets", () => {
  const sprint = new SprintInput();
  sprint.press(false, false);
  expect(sprint.active).toBe(false);
  sprint.press(false, true);
  expect(sprint.active).toBe(true);
  sprint.press(true, true);
  expect(sprint.active).toBe(true);
  sprint.reset();
  expect(sprint.active).toBe(false);
  sprint.press(false, true);
  sprint.press(false, true);
  expect(sprint.active).toBe(false);
});

it("adds the emplacement binding without resetting an older custom layout", () => {
  const original = freshControls();
  const { emplace: _missing, salute: _newerAction, rally: _rally, glasses: _glasses, ...bindings } = original.bindings;
  const saved = { ...original, bindings: { ...bindings, forward: "KeyB", interact: "KeyH" } };
  const restored = loadControls({ getItem: () => JSON.stringify(saved) });
  expect(restored.bindings.forward).toBe("KeyB");
  expect(restored.bindings.interact).toBe("KeyH");
  expect(restored.bindings.emplace).not.toBe("KeyB");
  expect(restored.bindings.emplace).toBe("KeyJ");
  expect(restored.bindings.salute).toBe("KeyK");
});

it("adds the whistle binding to a layout saved before it existed, on Z or the first free letter", () => {
  const original = freshControls();
  expect(original.bindings.whistle).toBe("KeyZ");
  // Older than prone too, as any layout without the whistle is.
  const { whistle: _missing, prone: _prone, ...bindings } = original.bindings;
  const free = loadControls({ getItem: () => JSON.stringify({ ...original, bindings }) });
  expect(free.bindings.whistle).toBe("KeyZ");
  const taken = loadControls({ getItem: () => JSON.stringify({ ...original, bindings: { ...bindings, crouch: "KeyZ" } }) });
  expect(taken.bindings.crouch).toBe("KeyZ");
  expect(taken.bindings.whistle).toBe("KeyX");
  expect(rebind(taken, "whistle", key("KeyW"))).toContain("Already assigned");
});

it("adds the gas mask binding to an older layout without taking a key already in use", () => {
  expect(freshControls().bindings.mask).toBe("KeyM");
  const { mask: _mask, emplace: _emplace, prone: _prone, ...bindings } = freshControls().bindings;
  const restored = loadControls({ getItem: () => JSON.stringify({ ...freshControls(), bindings: { ...bindings, reload: "KeyM" } }) });
  expect(restored.bindings.reload).toBe("KeyM");
  expect(restored.bindings.emplace).toBe("KeyB");
  expect(restored.bindings.mask).toBe("KeyX");
});

it("adds On me on J or the first free letter while preserving a custom salute binding", () => {
  const original = freshControls();
  expect(original.bindings.rally).toBe("KeyJ");
  const { rally: _missing, ...bindings } = original.bindings;
  const saved = { ...original, bindings: { ...bindings, salute: "KeyJ" } };
  const restored = loadControls({ getItem: () => JSON.stringify(saved) });
  expect(restored.bindings.salute).toBe("KeyJ");
  expect(restored.bindings.rally).toBe("KeyK");
  expect(rebind(restored, "rally", key("KeyL"))).toBeNull();
});

it("keeps the HUD text size and reduce motion choices, and follows the system until one is made", () => {
  const settings = freshControls();
  expect(settings.hudScale).toBe(1);
  expect(settings.reduceMotion).toBeNull();
  expect(calmMotion(settings)).toBe(false);
  settings.hudScale = 1.5;
  settings.reduceMotion = true;
  let data = "";
  saveControls(settings, { setItem: (_, v) => (data = v) });
  const loaded = loadControls({ getItem: () => data });
  expect(loaded.hudScale).toBe(1.5);
  expect(calmMotion(loaded)).toBe(true);
  // A size the menu never offered falls back to standard.
  expect(loadControls({ getItem: () => JSON.stringify({ hudScale: 3 }) }).hudScale).toBe(1);
});

it("keeps the mouse, sound cue and mix choices and drops values out of range", () => {
  const settings = freshControls();
  expect([settings.lookSpeed, settings.invertY, settings.toggleAim, settings.soundCues]).toEqual([1, false, false, false]);
  Object.assign(settings, {
    lookSpeed: 1.6,
    invertY: true,
    toggleAim: true,
    soundCues: true,
    battleVolume: 0.4,
    ambienceVolume: 0,
    musicVolume: 0.2,
    posterLook: 0,
  });
  let data = "";
  saveControls(settings, { setItem: (_, v) => (data = v) });
  expect(loadControls({ getItem: () => data })).toEqual(settings);
  const odd = loadControls({
    getItem: () => JSON.stringify({ lookSpeed: 50, battleVolume: -1, ambienceVolume: 7, musicVolume: 3, posterLook: 2 }),
  });
  expect([odd.lookSpeed, odd.battleVolume, odd.ambienceVolume, odd.musicVolume, odd.posterLook]).toEqual([1, 1, 1, 0.1, 0.5]);
});

it("starts the music at 10%, also for a player whose saved settings hold the old 70% default", () => {
  const load = (saved: object) => loadControls({ getItem: () => JSON.stringify(saved) }).musicVolume;
  expect(freshControls().musicVolume).toBe(0.1);
  expect(load({ musicVolume: 0.7, layout: 2 })).toBe(0.1);
  expect(load({ musicVolume: 0.7 })).toBe(0.1);
  // Levels the player chose stay, off among them, and so does 70% picked since.
  expect(load({ musicVolume: 0.4, layout: 2 })).toBe(0.4);
  expect(load({ musicVolume: 0, layout: 2 })).toBe(0);
  let data = "";
  saveControls({ ...freshControls(), musicVolume: 0.7 }, { setItem: (_, v) => (data = v) });
  expect(loadControls({ getItem: () => data }).musicVolume).toBe(0.7);
});

it("raises the glasses with Q and opens the map with N, in layouts saved with the old keys too", () => {
  const original = freshControls(),
    load = (bindings: object, extra = {}) => loadControls({ getItem: () => JSON.stringify({ ...original, bindings, ...extra }) }).bindings;
  expect(original.bindings).toMatchObject({ glasses: "KeyQ", tactical: "KeyN" });
  const old = { ...original.bindings, tactical: "KeyQ", glasses: "KeyN" };
  expect(load(old)).toMatchObject({ glasses: "KeyQ", tactical: "KeyN" });
  // From before the glasses had a key.
  const { glasses: _missing, ...older } = old;
  expect(load(older)).toMatchObject({ glasses: "KeyQ", tactical: "KeyN" });
  // N already taken: the map stays where he had it.
  expect(load({ ...older, emplace: "KeyN" })).toMatchObject({ emplace: "KeyN", tactical: "KeyQ", glasses: "KeyK" });
  // Chosen since: his own.
  expect(load(old, { layout: 2 })).toMatchObject({ tactical: "KeyQ", glasses: "KeyN" });
});
