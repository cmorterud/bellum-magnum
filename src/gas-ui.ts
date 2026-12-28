// The player's side of gas shells and masks: HUD notices, clouds on the
// minimap and tactical map, the mask's lens, the haze of standing in gas, and
// the alarm gong and breathing. Plain DOM and Web Audio only.
import "./gas.css";
import { cloudPatches, cloudExposure, gasAgent, gasMap, gasRules, maskProgress, masked } from "./gas";
import { playArea } from "./map";
import type { Game } from "./simulation";
import { MaskLayer } from "./gas-mask-paint";
import type { Soldier } from "./sim-types";
import {
  BreathClock,
  breathing,
  dropletLayer,
  faceLayer,
  filmLayer,
  fogLayer,
  handsLayer,
  maskKindFor,
  maskPose,
  maskStyles,
  type MaskKind,
} from "./gas-mask-look";
import { looksFor, soldierLookFor } from "./soldier-kit";

// The standing line at the top of the screen while you are in a cloud.
// Empty when there is nothing to say.
export function gasNotice(g: Game, p: Soldier, maskKey: string) {
  if (p.hp <= 0 || g.phase !== "playing" || !cloudExposure(g, p)) return { text: "", danger: false };
  if (masked(p, g.tick)) return { text: "MASK ON · STILL LEAVE THE GAS", danger: true };
  return { text: `GAS! · PRESS ${maskKey} FOR MASK`, danger: true };
}

// One short line under the weapon, while there is gas about or the mask is on.
export function gasStatus(g: Game, p: Soldier, maskKey: string) {
  if (!p.gasMask?.worn && !cloudExposure(g, p)) return "";
  return `${maskKey} · ${p.gasMask?.worn ? (masked(p, g.tick) ? "TAKE OFF MASK" : "PUTTING ON MASK…") : "PUT ON MASK"}`;
}

// Gas shell clouds drawn over a plan of the play area.
export class GasOverlay {
  readonly root = document.createElement("div");
  private clouds: HTMLElement[] = [];
  constructor() {
    this.root.className = "gas-map";
    this.root.setAttribute("aria-hidden", "true");
  }
  update(g: Game, container: HTMLElement) {
    const { width, depth } = playArea(g.map);
    // One patch of gas on the map for each shell that has burst.
    const live = g.gas.clouds.flatMap((c) => cloudPatches(c, g.tick, { width, depth }, g.map));
    this.root.hidden = !live.length;
    if (!live.length) return;
    if (this.root.parentElement !== container) container.append(this.root);
    while (this.clouds.length < live.length) {
      const dot = document.createElement("b");
      dot.className = "gas-cloud";
      this.root.append(dot);
      this.clouds.push(dot);
    }
    this.clouds.forEach((dot, i) => {
      const patch = live[i];
      dot.hidden = !patch;
      if (!patch) return;
      const r = patch.radius;
      dot.style.left = `${(patch.x / width + 0.5) * 100}%`;
      dot.style.top = `${(patch.z / depth + 0.5) * 100}%`;
      dot.style.width = `${((2 * r) / width) * 100}%`;
      dot.style.height = `${((2 * r) / depth) * 100}%`;
    });
  }
}

// The mask in first person, and the yellow haze of standing in gas. Both are
// screen overlays, so the gas billboards can stay out of the camera's way
// instead of washing out the view.
//
// The view is your own army's respirator from inside (src/gas-mask-look.ts):
// the facepiece, rims and scratched glass, then separate layers for the
// breath's mist, the condensation that gathers, a film of gas on the glass and
// your hands while it goes on. Each is painted before it is needed (`prepare`,
// src/gas-mask-paint.ts). Per frame only those layers' opacity and the mask's
// transform change, which the compositor does without repainting.
const reducedMotion = () => {
  try {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};
const windowView = () => ({ width: innerWidth, height: innerHeight, ratio: devicePixelRatio || 1 });
const unpaintedMs = 1500;
export class GasScreen {
  private lens = document.createElement("div");
  private haze = document.createElement("div");
  private layers: Record<"face" | "fog" | "drops" | "film" | "hands", HTMLElement>;
  private pictures: Record<"face" | "fog" | "drops" | "film" | "hands", MaskLayer>;
  private drawn = "";
  private painting = Promise.resolve();
  private view = windowView();
  private last = 0;
  private since = 0;
  readonly breath = new BreathClock();
  kind: MaskKind = "sbr";
  constructor(parent: HTMLElement) {
    this.lens.className = "gas-lens";
    this.lens.setAttribute("aria-hidden", "true");
    this.lens.hidden = true;
    this.layers = Object.fromEntries(
      (["face", "fog", "drops", "film", "hands"] as const).map((name) => {
        const layer = document.createElement("div");
        layer.className = `gas-layer gas-${name}`;
        this.lens.append(layer);
        return [name, layer];
      }),
    ) as unknown as GasScreen["layers"];
    this.pictures = Object.fromEntries(
      Object.entries(this.layers).map(([name, layer]) => [name, new MaskLayer(layer)]),
    ) as GasScreen["pictures"];
    this.haze.className = "gas-haze";
    this.haze.setAttribute("aria-hidden", "true");
    // Measured here, not each frame, and once the window has settled.
    let settled = 0;
    addEventListener("resize", () => {
      clearTimeout(settled);
      settled = window.setTimeout(() => (this.view = windowView()), 400);
    });
    // First in the HUD, so health, ammo and notices draw over them.
    parent.prepend(this.haze, this.lens);
  }
  // Paints this soldier's mask for this window, one layer after another, if it
  // isn't painted yet. Called while the battle loads; a new side, a new face or
  // another window size paints again.
  prepare(g: Game, p: Soldier) {
    if (!gasMap(g.map)) return;
    const kind = maskKindFor(p.faction, p.team),
      skin = looksFor(p.faction)[soldierLookFor(p.id) % 4]?.skin ?? "#bba185",
      film = gasAgent(g.map).cloud,
      { view } = this,
      key = [kind, skin, film, view.width, view.height, view.ratio].join();
    if (this.drawn === key) return;
    this.drawn = key;
    this.lens.dataset.mask = kind;
    const s = maskStyles[kind];
    for (const [layer, picture] of [
      [this.pictures.face, { svg: faceLayer(s) }],
      [this.pictures.hands, { svg: handsLayer(skin), soft: true }],
      [this.pictures.fog, { svg: fogLayer(s), soft: true }],
      [this.pictures.drops, { svg: dropletLayer(s) }],
      [this.pictures.film, { svg: filmLayer(s, film), soft: true }],
    ] as const)
      this.painting = this.painting
        .then(() => (this.drawn === key ? layer.paint(picture, view) : undefined))
        .catch((error) => console.warn("Gas mask not painted", error));
  }
  update(g: Game | undefined, p: Soldier | undefined, firstPerson: boolean, visible: boolean) {
    const now = performance.now(),
      dt = this.last ? (now - this.last) / 1000 : 0;
    this.last = now;
    const live = !!g && !!p && p.hp > 0 && visible;
    const progress = live ? maskProgress(p!, g!.tick) : 0;
    const lens = firstPerson ? progress : 0;
    if (p) this.kind = maskKindFor(p.faction, p.team);
    // A battle entered before his mask was painted has its first steps to itself.
    this.since ||= now;
    if (g && p && (this.drawn || progress > 0 || now - this.since > unpaintedMs)) this.prepare(g, p);
    const sealed = live && masked(p!, g!.tick);
    // Effort: running, then wounds. Breathing follows it over a few seconds.
    const effort = live
      ? Math.min(1, Math.max(0, (Math.hypot(p!.vx, p!.vz) - 3) / 4) * 0.85 + (p!.command.sprint ? 0.15 : 0) + (1 - p!.hp / 100) * 0.45)
      : 0;
    this.breath.advance(dt, effort);
    if (!sealed) this.breath.phase = 0;
    // Condensation gathers over a minute of wear.
    const wornFor = sealed ? (g!.tick - p!.gasMask!.since) / 30 : 0;
    const wet = Math.min(1, wornFor / 45);
    this.lens.hidden = lens <= 0;
    let haze = 0;
    if (live) {
      const cloud = cloudExposure(g!, p!, 2);
      haze = cloud ? Math.min(0.85, 0.3 + cloud.strength * 0.6) : 0;
      // Through a mask the gas is still there, but the glass keeps it off your eyes.
      if (sealed) haze *= 0.5;
    }
    this.haze.style.opacity = haze.toFixed(2);
    if (lens <= 0) return;
    const s = maskStyles[this.kind],
      m = p!.gasMask!,
      pose = maskPose(lens, !!m.worn);
    this.lens.style.transform = `translateY(${pose.y.toFixed(2)}%) rotate(${pose.rotate.toFixed(2)}deg) scale(${pose.scale.toFixed(3)})`;
    // The glass mists as the seal closes and you blow out hard to clear it,
    // clears over a second and a half, then mists with each breath out.
    const sinceSeal = sealed ? (g!.tick - m.since - (1 - m.from) * gasRules.donTicks) / 30 : Infinity;
    const seal = sealed ? 0.8 * Math.exp(-sinceSeal / 0.8) : 0;
    const mist = sealed ? (reducedMotion() ? 0.4 : this.breath.mist()) * s.breathFog * (0.65 + 0.7 * this.breath.effort) : 0;
    // The longer it stays on, the less the glass clears between breaths.
    const stale = sealed ? 0.06 + 0.14 * wet * s.droplets : 0;
    this.layers.fog.style.opacity = Math.min(0.92, Math.max(seal, mist) + stale).toFixed(3);
    this.layers.drops.style.opacity = (wet * Math.min(1, 0.4 + s.droplets)).toFixed(3);
    const cloud = sealed ? cloudExposure(g!, p!, 1) : undefined;
    const film = cloud ? Math.min(0.85, 0.25 + cloud.strength * 0.7) : 0;
    this.layers.film.hidden = film <= 0;
    if (film > 0) this.layers.film.style.opacity = film.toFixed(3);
    this.layers.hands.hidden = pose.hands <= 0;
    if (pose.hands > 0) {
      this.layers.hands.style.opacity = pose.hands.toFixed(3);
      this.layers.hands.style.transform = `translateY(${(-pose.spread * 30).toFixed(1)}%) scaleX(${(1 + pose.spread * 0.9).toFixed(3)})`;
    }
  }
}

// The alarm and the breathing, on the game's own audio context.
export class GasAudio {
  private out?: GainNode;
  private noise?: AudioBuffer;
  constructor(private context: () => { context: AudioContext; capture: MediaStreamAudioDestinationNode } | undefined) {}
  private output() {
    const a = this.context();
    if (!a) return undefined;
    if (!this.out || this.out.context !== a.context) {
      const c = a.context;
      this.out = c.createGain();
      this.out.connect(c.destination);
      this.out.connect(a.capture);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return this.out;
  }
  volume(value: number) {
    const out = this.output();
    if (out) out.gain.value = value;
  }
  // A struck shell case: a few inharmonic partials, rung three times. Gas
  // alarms along the line were gongs and rattles.
  gong(level = 1) {
    const out = this.output();
    if (!out || out.context.state !== "running") return;
    const c = out.context,
      now = c.currentTime;
    for (let strike = 0; strike < 3; strike++)
      for (const [freq, gain] of [
        [196, 0.05],
        [303, 0.035],
        [447, 0.025],
        [618, 0.014],
      ]) {
        const o = c.createOscillator(),
          g = c.createGain(),
          t = now + strike * 0.55;
        o.frequency.value = freq * (1 + strike * 0.004);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.setValueAtTime(gain * level, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + 1.9);
        o.onended = () => {
          o.disconnect();
          g.disconnect();
        };
      }
  }
  // A burst of filtered noise: breath, cloth, rubber. `flutter` shakes it at
  // that rate, as a rubber exhale valve does; `sweep` slides the filter.
  private noiseBurst(
    at: number,
    length: number,
    freq: number,
    q: number,
    level: number,
    opts: { flutter?: number; sweep?: number; attack?: number } = {},
  ) {
    const out = this.output();
    if (!out || !this.noise) return;
    const c = out.context,
      source = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      g = c.createGain();
    source.buffer = this.noise;
    source.loop = true;
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freq, at);
    if (opts.sweep) filter.frequency.exponentialRampToValueAtTime(opts.sweep, at + length);
    filter.Q.value = q;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(level, at + length * (opts.attack ?? 0.35));
    g.gain.linearRampToValueAtTime(0.0001, at + length);
    let tail: AudioNode = g;
    const nodes: AudioNode[] = [source, filter, g];
    if (opts.flutter) {
      const shake = c.createGain(),
        lfo = c.createOscillator(),
        depth = c.createGain();
      shake.gain.value = 0.55;
      lfo.frequency.value = opts.flutter;
      depth.gain.value = 0.45;
      lfo.connect(depth).connect(shake.gain);
      g.connect(shake);
      tail = shake;
      lfo.start(at);
      lfo.stop(at + length + 0.05);
      nodes.push(shake, lfo, depth);
    }
    source.connect(filter).connect(g);
    tail.connect(out);
    source.start(at, Math.random());
    source.stop(at + length + 0.05);
    source.onended = () => {
      for (const n of nodes) n.disconnect();
    };
  }
  // Putting it on: cloth and rubber at the face, the straps snapped back over
  // the head, and the hard breath out that clears the facepiece of gas, as
  // drilled. Taking it off: rubber peeling from the skin, then open air.
  don(worn: boolean, kind: MaskKind) {
    const out = this.output();
    if (out?.context.state !== "running") return;
    const now = out.context.currentTime,
      s = maskStyles[kind];
    if (worn) {
      for (let i = 0; i < 3; i++)
        this.noiseBurst(now + i * 0.13 + Math.random() * 0.04, 0.12, kind === "m2" ? 1800 : 2600, 0.7, 0.03, { attack: 0.2 });
      this.noiseBurst(now + 0.82, 0.05, 1400, 2.2, 0.06, { attack: 0.1 });
      this.noiseBurst(now + 1.0, 0.55, s.exhale[0] * 1.2, s.exhale[1], s.exhale[2] * 1.9, { flutter: s.flutter, attack: 0.15 });
    } else {
      this.noiseBurst(now, 0.28, 600, 1.4, 0.04, { sweep: 1500, attack: 0.3 });
      this.noiseBurst(now + 0.42, 0.5, 1300, 0.5, 0.035, { attack: 0.25 });
    }
  }
  private heard?: { cycle: number; inhale: boolean; exhale: boolean };
  // Breaths in time with the mask's breathing clock (src/gas-mask-look.ts),
  // which also mists the glass on each breath out.
  update(masked: boolean, clock: BreathClock, kind: MaskKind) {
    const out = this.output();
    if (!out || out.context.state !== "running" || !masked) {
      this.heard = undefined;
      return;
    }
    if (!this.heard) {
      this.heard = { cycle: clock.cycle, inhale: true, exhale: clock.phase >= breathing.exhaleAt };
      return;
    }
    if (clock.cycle !== this.heard.cycle) this.heard = { cycle: clock.cycle, inhale: false, exhale: false };
    const now = out.context.currentTime,
      s = maskStyles[kind],
      loud = 1 + 0.7 * clock.effort;
    if (!this.heard.inhale) {
      this.heard.inhale = true;
      // In: up the hose from the box, through the drum's granules, or
      // through the soaked pad.
      this.noiseBurst(now, clock.period * breathing.inhale, s.inhale[0], s.inhale[1], s.inhale[2] * loud, { attack: 0.45 });
    }
    if (!this.heard.exhale && clock.phase >= breathing.exhaleAt) {
      this.heard.exhale = true;
      const length = clock.period * breathing.exhale;
      // Out: through the flutter valve, back through the drum, or the pad.
      this.noiseBurst(now, length, s.exhale[0], s.exhale[1], s.exhale[2] * loud, { flutter: s.flutter, attack: 0.25 });
      if (kind === "sbr") this.noiseBurst(now + length * 0.92, 0.035, 1900, 3, 0.02 * loud, { attack: 0.2 });
    }
  }
}
