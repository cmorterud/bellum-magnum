import { comicLook } from "./art-look";
import {
  calmMotion,
  controlLabels,
  freshControls,
  hudScales,
  keyName,
  lookSpeedRange,
  rebind,
  type ControlAction,
  type ControlSettings,
  type HudScale,
} from "./controls";
import { hudPresets, type HudPreset } from "./hud-preset";
import { controllerSection } from "./controller-panel";
import { pads } from "./pads";

export const keyActions: Record<ControlAction, string> = {
  forward: "Forward",
  backward: "Back",
  left: "Left",
  right: "Right",
  sprint: "Run",
  crouch: "Crouch",
  reload: "Reload",
  melee: "Bayonet",
  grenade: "Grenade",
  smoke: "Smoke",
  mantle: "Jump / climb / kick",
  tactical: "Map",
  view: "Change view",
  scoreboard: "Scoreboard",
  primary: "Main weapon",
  sidearm: "Pistol",
  valour: "Take the plane's gun (reward)",
  order: "Order your men",
  interact: "Use",
  emplace: "Set up gun",
  whistle: "Call a charge",
  mask: "Gas mask",
  salute: "Co-op salute",
  rally: "Call friends to you",
  spot: "Point it out",
  prone: "Lie down",
  glasses: "Call artillery",
};
const keyboardRows = [
  "Escape Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace",
  "Tab KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Backslash",
  "CapsLock KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Enter",
  "ShiftLeft KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight",
  "ControlLeft AltLeft Space AltRight ControlRight ArrowLeft ArrowUp ArrowDown ArrowRight",
];
const keyGlyphs: Record<string, string> = {
  Escape: "Esc",
  Backquote: "`",
  Backspace: "⌫",
  CapsLock: "Caps",
  Backslash: "\\",
  BracketLeft: "[",
  BracketRight: "]",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Minus: "−",
  Equal: "=",
  ShiftLeft: "Shift",
  ShiftRight: "Shift",
  ControlLeft: "Ctrl",
  ControlRight: "Ctrl",
  AltLeft: "Alt",
  AltRight: "Alt",
  ArrowLeft: "←",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowRight: "→",
};
const keyWidths: Record<string, number> = {
  Tab: 1.5,
  Backspace: 1.5,
  Backslash: 2,
  CapsLock: 1.75,
  Enter: 2.75,
  ShiftLeft: 2.25,
  ShiftRight: 3.25,
  ControlLeft: 1.5,
  AltLeft: 1.5,
  Space: 5.5,
  AltRight: 1.5,
  ControlRight: 1.5,
};
const keyboardKey = (code: string) => keyGlyphs[code] ?? keyName(code);

export class ControlsPanel {
  private panel = document.createElement("section");
  private waiting: ControlAction | null = null;
  private status = document.createElement("p");
  private opener?: HTMLElement;
  open = false;
  constructor(
    private settings: ControlSettings,
    private changed: () => void,
  ) {
    this.panel.className = "controls-panel hidden";
    this.panel.setAttribute("role", "dialog");
    this.panel.setAttribute("aria-modal", "true");
    this.panel.setAttribute("aria-label", "Controls");
    document.getElementById("ui")!.append(this.panel);
    // A press anywhere outside the dialog dismisses it, like Done. Capture
    // phase, so the press closes the dialog without also reaching the game.
    document.addEventListener(
      "pointerdown",
      (event) => {
        if (!this.open || this.panel.contains(event.target as Node)) return;
        event.preventDefault();
        event.stopPropagation();
        this.close();
      },
      true,
    );
  }
  show(opener: HTMLElement) {
    this.open = true;
    this.opener = opener;
    this.waiting = null;
    document.getElementById("menu")!.inert = true;
    this.panel.classList.remove("hidden");
    this.draw();
    this.panel.querySelector<HTMLButtonElement>("button")?.focus();
  }
  close() {
    if (pads.capture) pads.answer(-1, false);
    this.open = false;
    this.waiting = null;
    this.panel.classList.add("hidden");
    document.getElementById("menu")!.inert = false;
    this.opener?.focus();
  }
  key(event: KeyboardEvent) {
    if (!this.open) return false;
    if (event.code === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (pads.capture) pads.answer(-1, false);
      else if (this.waiting) {
        this.waiting = null;
        this.status.textContent = "Binding canceled.";
      } else this.close();
      return true;
    }
    if (!this.waiting) {
      if (event.code === "Tab") {
        const items = Array.from(this.panel.querySelectorAll<HTMLElement>("button,input"));
        const index = items.indexOf(document.activeElement as HTMLElement);
        if ((!event.shiftKey && index === items.length - 1) || (event.shiftKey && index === 0)) {
          event.preventDefault();
          items[event.shiftKey ? items.length - 1 : 0]?.focus();
        }
      }
      return true;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return true;
    const error = rebind(this.settings, this.waiting, event);
    if (error) {
      this.status.textContent = error;
      return true;
    }
    const action = this.waiting;
    this.waiting = null;
    this.changed();
    this.draw();
    this.panel.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)?.focus();
    return true;
  }
  private drawKeyboard() {
    const keyboard = document.createElement("div");
    keyboard.className = "controls-keyboard";
    keyboard.setAttribute("role", "group");
    keyboard.setAttribute("aria-label", "Keyboard bindings");
    const actions = new Map(
      (Object.keys(keyActions) as ControlAction[]).map((action) => [this.settings.bindings[action], action] as const),
    );
    for (const keys of keyboardRows) {
      const row = document.createElement("div");
      row.className = "keyboard-row";
      for (const code of keys.split(" ")) {
        const action = actions.get(code) ?? (code === "ShiftRight" ? actions.get("ShiftLeft") : undefined);
        const label = action ? keyActions[action] : code === "Escape" ? "Pause" : "";
        const key = action ? document.createElement("button") : document.createElement("span");
        key.className = "keyboard-key";
        key.style.setProperty("--units", String(keyWidths[code] ?? 1));
        const glyph = document.createElement("kbd");
        glyph.textContent = keyboardKey(code);
        key.append(glyph);
        if (label) {
          const caption = document.createElement("small");
          caption.textContent = label;
          key.append(caption);
        } else key.setAttribute("aria-hidden", "true");
        if (action && key instanceof HTMLButtonElement) {
          key.type = "button";
          key.dataset.action = action;
          key.title = controlLabels[action];
          key.setAttribute("aria-label", `Rebind ${controlLabels[action]} (currently ${keyboardKey(code)})`);
          key.onclick = () => {
            this.waiting = action;
            this.status.textContent = `Press a key for ${controlLabels[action].toLowerCase()}, or Escape to cancel.`;
          };
        }
        row.append(key);
      }
      keyboard.append(row);
    }
    return keyboard;
  }

  private drawMechanics() {
    const key = (action: ControlAction) => `<kbd>${keyboardKey(this.settings.bindings[action])}</kbd>`;
    const guide = document.createElement("section");
    guide.className = "controls-mechanics";
    guide.innerHTML = `
      <h3>How things work</h3>
      <div class="mechanic-grid">
        <article><h4>Artillery</h4><p>${key("glasses")} raises your binoculars. Put the circle on the enemy and click. <kbd>1</kbd> shells, <kbd>2</kbd> smoke, <kbd>3</kbd> gas. ${key("tactical")} opens the map to call on ground you can't see.</p></article>
        <article><h4>Call a charge</h4><p>Look where you want to go and press ${key("whistle")}. Up to 12 men form up on you. Press again to go. Your side can do it every 50 seconds.</p></article>
        <article><h4>Bayonet charge</h4><p>Run at an enemy with a rifle and press ${key("melee")} when the prompt appears. Keep running.</p></article>
        <article><h4>Your men</h4><p>Up to five riflemen follow you. Look at a flag and press ${key("order")} to send them. Press it again to call them back. They come to help when you are down.</p></article>
        <article><h4>Reward</h4><p>Kills, flags and saving friends fill the bar beside your health. When it is full, press ${key("valour")} to shoot from a plane over the battle for 30 seconds. You keep it when you die.</p></article>
        <article><h4>Gas mask</h4><p>Press ${key("mask")} to put it on or take it off. Gas hurts less with it on, but you can't aim down the sights.</p></article>
      </div>`;
    return guide;
  }

  private drawMouse() {
    const mouse = document.createElement("section");
    mouse.className = "controls-mouse";
    mouse.innerHTML = `
      <h3>Mouse</h3>
      <div class="mouse-diagram" aria-hidden="true"><span>L</span><span>R</span></div>
      <dl>
        <div><dt>Left click</dt><dd>Fire</dd></div>
        <div><dt>Right click</dt><dd data-aim-hint>${this.settings.toggleAim ? "Aim on / off" : "Hold to aim"}</dd></div>
        <div><dt>Move mouse</dt><dd>Look around</dd></div>
      </dl>`;
    return mouse;
  }

  private draw() {
    this.panel.replaceChildren();
    const title = document.createElement("h2");
    title.textContent = "Controls";
    this.panel.append(title);
    const hint = document.createElement("p");
    hint.className = "controls-keyboard-hint";
    hint.textContent = "Select a highlighted key to rebind it.";
    this.status = document.createElement("p");
    this.status.className = "controls-binding-status";
    this.status.setAttribute("role", "status");
    const inputLayout = document.createElement("div");
    inputLayout.className = "controls-input-layout";
    inputLayout.append(this.drawKeyboard(), this.drawMouse());
    const controller = controllerSection(this.settings.pad, this.changed);
    // Whichever the player has in hand comes first.
    if (pads.active) this.panel.append(controller);
    this.panel.append(hint, inputLayout, this.status);
    if (!pads.active) this.panel.append(controller);
    this.panel.append(this.drawMechanics());
    const sprint = document.createElement("label");
    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.checked = this.settings.toggleSprint;
    toggle.onchange = () => {
      this.settings.toggleSprint = toggle.checked;
      this.changed();
    };
    sprint.append(toggle, " Toggle sprint");
    this.panel.append(sprint);
    const camera = document.createElement("label");
    const first = document.createElement("input");
    first.type = "checkbox";
    first.checked = this.settings.firstPerson;
    first.onchange = () => {
      this.settings.firstPerson = first.checked;
      this.changed();
    };
    camera.append(first, " Start in first person");
    this.panel.append(camera);
    const shake = document.createElement("label");
    const shakeBox = document.createElement("input");
    shakeBox.type = "checkbox";
    shakeBox.checked = this.settings.cameraShake;
    shakeBox.onchange = () => {
      this.settings.cameraShake = shakeBox.checked;
      this.changed();
    };
    shake.append(shakeBox, " Camera shake near explosions");
    this.panel.append(shake);
    // Mouse: look speed, invert, toggle aim.
    const speed = document.createElement("label");
    speed.className = "look-speed";
    const speedRange = document.createElement("input");
    speedRange.type = "range";
    speedRange.min = String(lookSpeedRange.min);
    speedRange.max = String(lookSpeedRange.max);
    speedRange.step = String(lookSpeedRange.step);
    speedRange.value = String(this.settings.lookSpeed);
    const speedValue = document.createElement("output");
    const showSpeed = () => {
      speedValue.textContent = `${Math.round(this.settings.lookSpeed * 100)}%`;
      speedRange.setAttribute("aria-valuetext", speedValue.textContent);
    };
    showSpeed();
    speedRange.oninput = () => {
      this.settings.lookSpeed = Number(speedRange.value);
      showSpeed();
    };
    speedRange.onchange = () => this.changed();
    speed.append("Mouse look speed ", speedRange, " ", speedValue);
    this.panel.append(speed);
    const invert = document.createElement("label");
    const invertBox = document.createElement("input");
    invertBox.type = "checkbox";
    invertBox.checked = this.settings.invertY;
    invertBox.onchange = () => {
      this.settings.invertY = invertBox.checked;
      this.changed();
    };
    invert.append(invertBox, " Invert mouse up and down");
    this.panel.append(invert);
    const aimToggle = document.createElement("label");
    const aimBox = document.createElement("input");
    aimBox.type = "checkbox";
    aimBox.checked = this.settings.toggleAim;
    aimBox.onchange = () => {
      this.settings.toggleAim = aimBox.checked;
      const hint = this.panel.querySelector("[data-aim-hint]");
      if (hint) hint.textContent = aimBox.checked ? "Aim on / off" : "Hold to aim";
      this.changed();
    };
    aimToggle.append(aimBox, " Toggle aim (right-click to raise the sights, again to lower)");
    this.panel.append(aimToggle);
    for (const [key, label] of [
      ["battleVolume", "Battle sounds"],
      ["ambienceVolume", "Ambience (weather, wind, the distant front)"],
      ["musicVolume", "Music"],
      ["posterLook", "Poster strength"],
    ] as const) {
      // Only the poster has a strength to choose.
      if (key === "posterLook" && comicLook()) continue;
      const level = document.createElement("label");
      level.className = "look-speed";
      const range = document.createElement("input");
      range.type = "range";
      range.min = "0";
      range.max = "100";
      range.value = String(Math.round(this.settings[key] * 100));
      const value = document.createElement("output");
      const show = () => {
        value.textContent = `${range.value}%`;
        range.setAttribute("aria-valuetext", value.textContent);
      };
      show();
      range.oninput = () => {
        this.settings[key] = Number(range.value) / 100;
        show();
        this.changed();
      };
      level.append(`${label} `, range, " ", value);
      this.panel.append(level);
    }
    const cues = document.createElement("label");
    cues.className = "reduce-motion";
    const cuesBox = document.createElement("input");
    cuesBox.type = "checkbox";
    cuesBox.checked = this.settings.soundCues;
    cuesBox.onchange = () => {
      this.settings.soundCues = cuesBox.checked;
      this.changed();
    };
    const cuesNote = document.createElement("small");
    cuesNote.textContent = "Marks shells landing near you, enemy fire close by and rounds cracking past, in the direction they came from.";
    cues.append(cuesBox, " Show sounds on screen", cuesNote);
    this.panel.append(cues);
    const again = document.createElement("label");
    again.className = "reduce-motion";
    const againBox = document.createElement("input");
    againBox.type = "checkbox";
    againBox.checked = this.settings.killcam;
    againBox.onchange = () => {
      this.settings.killcam = againBox.checked;
      this.changed();
    };
    const againNote = document.createElement("small");
    againNote.textContent =
      "While you wait to come back, the last two seconds again from behind whoever killed you. It never makes the wait longer, and it stays off with Reduce motion.";
    again.append(againBox, " Show the killcam after a death", againNote);
    this.panel.append(again);
    const shapes = document.createElement("label");
    shapes.className = "reduce-motion";
    const shapesBox = document.createElement("input");
    shapesBox.type = "checkbox";
    shapesBox.checked = this.settings.teamShapes;
    shapesBox.onchange = () => {
      this.settings.teamShapes = shapesBox.checked;
      this.changed();
    };
    const shapesNote = document.createElement("small");
    shapesNote.textContent =
      "On the map, in the world and along the top: enemy flags are square with a dark bar, contested ones have a dashed edge.";
    shapes.append(shapesBox, " Mark flags by shape as well as colour", shapesNote);
    this.panel.append(shapes);
    const calm = document.createElement("label");
    calm.className = "reduce-motion";
    const calmBox = document.createElement("input");
    calmBox.type = "checkbox";
    calmBox.checked = calmMotion(this.settings);
    calmBox.onchange = () => {
      this.settings.reduceMotion = calmBox.checked;
      shakeBox.disabled = calmBox.checked;
      this.changed();
    };
    shakeBox.disabled = calmBox.checked;
    const calmNote = document.createElement("small");
    calmNote.textContent =
      "No camera shake, light flashing off shell bursts, shell-shock whiteout, knock-down roll or aim wander, and a gentler death. Follows your system's reduce motion setting until you change it.";
    calm.append(calmBox, " Reduce motion and flashes", calmNote);
    this.panel.append(calm);
    const size = document.createElement("label");
    size.className = "hud-size";
    const sizeSelect = document.createElement("select");
    for (const scale of hudScales) {
      const option = document.createElement("option");
      option.value = String(scale);
      option.textContent = scale === 1 ? "Standard" : `${Math.round(scale * 100)}%`;
      option.selected = scale === this.settings.hudScale;
      sizeSelect.append(option);
    }
    sizeSelect.onchange = () => {
      this.settings.hudScale = Number(sizeSelect.value) as HudScale;
      this.changed();
    };
    size.append("HUD text size ", sizeSelect);
    this.panel.append(size);
    const preset = document.createElement("label");
    preset.className = "hud-preset";
    const names: Record<HudPreset, string> = { standard: "What matters now", full: "Everything", frontLine: "Almost nothing (Front line)" };
    const presetSelect = document.createElement("select");
    for (const id of hudPresets) {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = names[id];
      option.selected = id === this.settings.hud;
      presetSelect.append(option);
    }
    const reload = keyName(this.settings.bindings.reload);
    const notes: Record<HudPreset, string> = {
      standard: `Health, rewards and extra keys show when they matter. Press ${reload} to see everything for a moment.`,
      full: "Everything stays on screen.",
      frontLine:
        "No minimap, kill feed, scores, health or controls bar. Ammo shows while reloading or when you press " +
        `${reload}; flag state shows near a flag. ${keyboardKey(this.settings.bindings.scoreboard)} opens the scoreboard.`,
    };
    const note = document.createElement("small");
    note.textContent = notes[this.settings.hud];
    presetSelect.onchange = () => {
      this.settings.hud = presetSelect.value as HudPreset;
      note.textContent = notes[this.settings.hud];
      this.changed();
    };
    preset.append("On screen ", presetSelect, note);
    this.panel.append(preset);
    const reset = document.createElement("button");
    reset.textContent = "Reset controls";
    reset.className = "secondary";
    reset.onclick = () => {
      Object.assign(this.settings, freshControls());
      this.changed();
      this.waiting = null;
      this.draw();
    };
    const close = document.createElement("button");
    close.textContent = "Done";
    close.onclick = () => this.close();
    this.panel.append(reset, close);
  }
}
