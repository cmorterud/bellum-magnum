// The controller's part of the Controls panel: every action with the button it
// is on (choose one, then press or hold the button you want), and how the
// sticks, the aim and the motors behave.
import {
  bindPad,
  freshPadButtons,
  padActionLabels,
  padDeadRange,
  padFamilies,
  padLabel,
  padLookRange,
  type PadAction,
  type PadSettings,
  shownPadNames,
} from "./pad-controls";
import { pads } from "./pads";

const switches = [
  ["steadyAim", "Slow the aim near an enemy you can see", "It never moves the aim for you, and never slows for men behind cover or smoke."],
  ["invertY", "Invert looking up and down", ""],
  ["swapSticks", "Swap the sticks (walk with the right, look with the left)", ""],
  ["vibration", "Vibration", ""],
] as const;

const familyNames = [
  ["auto", "Automatic"],
  ["playstation", "PlayStation (✕ ○ □ △)"],
  ["xbox", "Xbox (A B X Y)"],
  ["nintendo", "Nintendo (B A Y X)"],
] as const;

export function controllerSection(settings: PadSettings, changed: () => void): HTMLElement {
  const section = document.createElement("section");
  section.className = "controls-pad";
  let names = shownPadNames(settings, pads.id);
  section.innerHTML = `<h3>Controller</h3>
    <p class="pad-found"></p>
    <div class="pad-actions" role="group" aria-label="Controller buttons"></div>
    <p class="controls-binding-status" role="status"></p>
    <div class="pad-options"></div>`;
  const status = section.querySelector<HTMLElement>("[role=status]")!,
    list = section.querySelector<HTMLElement>(".pad-actions")!,
    options = section.querySelector<HTMLElement>(".pad-options")!;
  section.querySelector(".pad-found")!.textContent = !pads.id
    ? "Connect a controller and press any button on it. Left stick walks, right stick looks."
    : pads.standard
      ? "Choose an action, then press the button you want for it. Hold the button instead to make it a hold."
      : "Your browser doesn't know this controller's layout, so its buttons may have the wrong names. Choose an action, then press or hold the button you want.";

  const draw = (focus?: PadAction) => {
    list.replaceChildren(
      ...(Object.keys(padActionLabels) as PadAction[]).map((action) => {
        const button = document.createElement("button"),
          label = padLabel(settings.buttons, action, names);
        button.type = "button";
        button.dataset.pad = action;
        const key = document.createElement("kbd"),
          does = document.createElement("span");
        key.textContent = label;
        does.textContent = padActionLabels[action];
        button.append(key, does);
        button.setAttribute("aria-label", `${padActionLabels[action]}, on ${label}. Change`);
        button.onclick = () => {
          if (!pads.id) {
            status.textContent = "Press any button on the controller first, so the page can find it.";
            return;
          }
          status.textContent = `Press or hold the button for ${padActionLabels[action].toLowerCase()}, or Escape to cancel.`;
          button.classList.add("waiting");
          pads.capture = (at, held) => {
            if (!section.isConnected) return;
            const why = at < 0 ? "Nothing changed." : bindPad(settings, action, at, held ? "hold" : "press", names);
            if (!why) changed();
            draw(action);
            status.textContent = why ?? `${padActionLabels[action]} is now on ${padLabel(settings.buttons, action, names)}.`;
          };
        };
        return button;
      }),
    );
    if (focus) list.querySelector<HTMLElement>(`[data-pad="${focus}"]`)?.focus();
  };
  draw();

  const slider = (key: "lookSpeed" | "deadZone", label: string, range: { min: number; max: number; step: number }) => {
    const row = document.createElement("label"),
      input = document.createElement("input"),
      value = document.createElement("output");
    row.className = "look-speed";
    input.type = "range";
    input.min = String(range.min);
    input.max = String(range.max);
    input.step = String(range.step);
    input.value = String(settings[key]);
    const show = () => {
      value.textContent = `${Math.round(settings[key] * 100)}%`;
      input.setAttribute("aria-valuetext", value.textContent);
    };
    show();
    input.oninput = () => {
      settings[key] = Number(input.value);
      show();
    };
    input.onchange = changed;
    row.append(`${label} `, input, " ", value);
    options.append(row);
  };
  const named = document.createElement("label"),
    family = document.createElement("select");
  named.className = "look-speed";
  for (const [value, text] of familyNames) family.add(new Option(text, value, false, value === settings.names));
  family.onchange = () => {
    settings.names = padFamilies.find((f) => f === family.value) ?? "auto";
    names = shownPadNames(settings, pads.id);
    changed();
    draw();
  };
  named.append(
    "Button names ",
    family,
    Object.assign(document.createElement("small"), {
      textContent: "Steam makes every controller look like an Xbox one. Choose yours here if the names are wrong.",
    }),
  );
  options.append(named);
  slider("lookSpeed", "Stick look speed", padLookRange);
  slider("deadZone", "Dead zone (raise it if the view drifts)", padDeadRange);
  for (const [key, label, about] of switches) {
    const row = document.createElement("label"),
      box = document.createElement("input");
    row.className = "reduce-motion";
    box.type = "checkbox";
    box.checked = settings[key];
    box.onchange = () => {
      settings[key] = box.checked;
      changed();
    };
    row.append(box, ` ${label}`);
    if (about) row.append(Object.assign(document.createElement("small"), { textContent: about }));
    options.append(row);
  }
  const reset = document.createElement("button");
  reset.type = "button";
  reset.className = "secondary";
  reset.textContent = "Reset controller buttons";
  reset.onclick = () => {
    settings.buttons = freshPadButtons();
    changed();
    draw();
    status.textContent = "The buttons are back as they were.";
  };
  options.append(reset);
  return section;
}
