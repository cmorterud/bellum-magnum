// The sight picture through a marksman's telescope, drawn every frame:
// - each army's own period reticle (British post and hair, German post and
//   bars, French crosshair with post), always centred on the aim line;
// - the tube's dark ring closing in as the rifle comes up to the eye;
// - the eye-relief shadow: a dark crescent that creeps in from one side when
//   the eye leaves the scope's sweet spot, as it does when the view swings,
//   the rifle kicks, the soldier walks or works the bolt;
// - the lens: a faint edge falloff and colour fringe;
// - the breath (src/scope-steady.ts): a thin arc along the bottom of the lens.
// Presentation only: what is aimed at is the page's look, unchanged here.
import type { FactionId } from "../loadouts";

export type ReticleStyle = "post-and-hair" | "post-and-bars" | "crosshair-post";

export const reticleFor = (faction: FactionId | undefined): ReticleStyle =>
  faction === "german" || faction === "ottoman" ? "post-and-bars" : faction === "french" ? "crosshair-post" : "post-and-hair";

const ink = 'fill="#0a0c0b" fill-opacity=".92"';
// In lens units: the lens runs from -100 to 100 across.
const reticles: Record<ReticleStyle, string> = {
  // Aldis and PPCo sights on the SMLE: a pointed post rising from below to
  // the aim point, and a fine horizontal hair across the field.
  "post-and-hair": `<path d="M-3.2 110 L-3.2 9 L0 0 L3.2 9 L3.2 110 Z" ${ink}/><rect x="-110" y="-0.45" width="220" height="0.9" ${ink}/>`,
  // Goerz and Zeiss sights on the Gewehr 98 (and the Mauser): the pointed
  // post and two thick bars that stop short of it.
  "post-and-bars": `<path d="M-3.6 110 L-3.6 8 L0 0 L3.6 8 L3.6 110 Z" ${ink}/><rect x="-110" y="-2.2" width="96" height="4.4" ${ink}/><rect x="14" y="-2.2" width="96" height="4.4" ${ink}/>`,
  // APX 1916 on the Lebel: a fine cross, its lower arm thickening to a post.
  "crosshair-post": `<rect x="-110" y="-0.4" width="220" height="0.8" ${ink}/><rect x="-0.4" y="-110" width="0.8" height="122" ${ink}/><path d="M-3 110 L-3 22 L-1.2 14 L1.2 14 L3 22 L3 110 Z" ${ink}/>`,
};

export interface ScopeFrame {
  /** 0 off the sights to 1 at the eye. */
  raise: number;
  style: ReticleStyle;
  /** The look this frame, radians (to feel how fast the view swings). */
  yaw: number;
  pitch: number;
  /** Walking speed, m/s. */
  speed: number;
  /** The shot's kick, 1 just fired falling to 0 (src/recoil.ts recoilPulse). */
  kick: number;
  /** The bolt's travel, 0 to 1 (src/weapons.ts boltMotion lift). */
  bolt: number;
  /** Lungs 0..1, holding, steadiness 0..1, strain 0..1 (src/scope-steady.ts). */
  breath: number;
  holding: boolean;
  steadiness: number;
  strain: number;
  /** Resting the rifle on cover or lying prone. */
  rested: "rested" | "prone" | undefined;
  /** The hold-breath key's label, while the hint should show. */
  hint?: string;
}

export class ScopeSight {
  readonly root: HTMLElement;
  private readonly tube: HTMLElement;
  private readonly reticle: SVGSVGElement;
  private readonly arc: SVGPathElement;
  private readonly arcTrack: SVGPathElement;
  private readonly note: HTMLElement;
  private style?: ReticleStyle;
  private last?: { yaw: number; pitch: number; at: number };
  /** The eye's drift off the scope's axis, in lens radii, with its velocity. */
  private eye = { x: 0, y: 0, vx: 0, vy: 0 };
  private walk = 0;
  private shown = false;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "scope-sight";
    this.root.hidden = true;
    this.root.setAttribute("aria-hidden", "true");
    this.tube = document.createElement("div");
    this.tube.className = "scope-tube";
    const ns = "http://www.w3.org/2000/svg";
    this.reticle = document.createElementNS(ns, "svg");
    this.reticle.setAttribute("class", "scope-reticle");
    this.reticle.setAttribute("viewBox", "-100 -100 200 200");
    const breath = document.createElementNS(ns, "svg");
    breath.setAttribute("class", "scope-breath");
    breath.setAttribute("viewBox", "-100 -100 200 200");
    // Along the bottom of the lens, 120 degrees of arc.
    const d = `M${(-92 * Math.sin(Math.PI / 3)).toFixed(2)} ${(92 * Math.cos(Math.PI / 3)).toFixed(2)} A92 92 0 0 0 ${(92 * Math.sin(Math.PI / 3)).toFixed(2)} ${(92 * Math.cos(Math.PI / 3)).toFixed(2)}`;
    this.arcTrack = document.createElementNS(ns, "path");
    this.arcTrack.setAttribute("d", d);
    this.arcTrack.setAttribute("class", "track");
    this.arc = document.createElementNS(ns, "path");
    this.arc.setAttribute("d", d);
    this.arc.setAttribute("pathLength", "100");
    this.arc.setAttribute("class", "lungs");
    breath.append(this.arcTrack, this.arc);
    this.note = document.createElement("div");
    this.note.className = "scope-note";
    this.root.append(this.tube, this.reticle, breath, this.note);
    parent.append(this.root);
  }

  hide() {
    if (!this.shown) return;
    this.shown = false;
    this.root.hidden = true;
    this.last = undefined;
    this.eye = { x: 0, y: 0, vx: 0, vy: 0 };
  }

  /** Draws this frame. `now` in milliseconds; `width`/`height` the view in CSS pixels. */
  draw(f: ScopeFrame, now: number, width: number, height: number) {
    // The tube's ring starts to close in once the rifle is most of the way up.
    const show = Math.max(0, Math.min(1, (f.raise - 0.55) / 0.4));
    if (show <= 0) return this.hide();
    if (!this.shown) {
      this.shown = true;
      this.root.hidden = false;
    }
    if (f.style !== this.style) {
      this.style = f.style;
      this.reticle.innerHTML = reticles[f.style];
    }
    const dt = this.last ? Math.max(0.001, Math.min(0.1, (now - this.last.at) / 1000)) : 1 / 60;
    let turn = { x: 0, y: 0 };
    if (this.last) {
      let dyaw = f.yaw - this.last.yaw;
      dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      turn = { x: dyaw / dt, y: (f.pitch - this.last.pitch) / dt };
    }
    this.last = { yaw: f.yaw, pitch: f.pitch, at: now };
    // Where the eye is pushed off the axis: it lags a swing of the view, the
    // kick throws it back and down, the bolt lifts the cheek off the stock,
    // and walking bobs it. A spring brings it home.
    this.walk += dt * (f.speed > 0.3 ? 8.5 : 0);
    const walking = Math.min(1, f.speed / 3);
    const target = {
      x: Math.max(-0.3, Math.min(0.3, -turn.x * 0.12)) + f.bolt * 0.1 + Math.sin(this.walk) * 0.07 * walking,
      y: Math.max(-0.3, Math.min(0.3, turn.y * 0.12)) + f.kick * 0.16 + f.bolt * 0.22 + Math.abs(Math.cos(this.walk)) * 0.06 * walking,
    };
    // A held breath and a rest let the eye settle closer.
    const firm = 1 - 0.4 * f.steadiness - (f.rested ? 0.25 : 0);
    const k = 90,
      damp = 2 * Math.sqrt(k) * 0.8;
    this.eye.vx += ((target.x * firm - this.eye.x) * k - this.eye.vx * damp) * dt;
    this.eye.vy += ((target.y * firm - this.eye.y) * k - this.eye.vy * damp) * dt;
    this.eye.x += this.eye.vx * dt;
    this.eye.y += this.eye.vy * dt;
    // The lens and the tube's ring, then the exit pupil offset by the eye.
    const r = Math.min(width, height) * 0.44,
      open = r + (Math.hypot(width, height) - r) * (1 - show) ** 2,
      shade = (0.4 + 0.6 * show).toFixed(3);
    const px = (this.eye.x * r).toFixed(1),
      py = (this.eye.y * r).toFixed(1),
      pupil = open * (1.03 - 0.03 * f.kick);
    const dark = `rgba(4,6,5,${shade})`;
    this.tube.style.background = [
      // The exit pupil: where the eye can see through the glass at all.
      `radial-gradient(circle ${pupil.toFixed(1)}px at calc(50% + ${px}px) calc(50% + ${py}px), transparent 86%, rgba(4,6,5,.55) 95%, ${dark} 100%)`,
      // The lens edge: falloff and a faint colour fringe, inside the tube.
      `radial-gradient(circle ${open.toFixed(1)}px at 50% 50%, transparent 80%, rgba(10,14,12,.28) 95%, rgba(70,120,200,.22) 97.6%, rgba(220,130,60,.18) 98.8%, ${dark} 100%)`,
    ].join(",");
    this.tube.style.opacity = show.toFixed(3);
    // The reticle sits in the scope's focal plane, centred on the aim line;
    // the bolt cants the rifle a little as the hand works it.
    const size = 2 * open;
    const t = this.reticle.style;
    t.width = t.height = `${size.toFixed(1)}px`;
    t.opacity = show < 1 ? (show * show).toFixed(3) : "1";
    t.transform = `translate(-50%, -50%) rotate(${(f.bolt * 4).toFixed(2)}deg)`;
    // The breath: hidden at full lungs; brightens held, reddens past the hold.
    const breathEl = this.arc.parentElement as unknown as SVGSVGElement;
    const showBreath = show >= 1 && (f.holding || f.breath < 0.999);
    breathEl.style.width = breathEl.style.height = `${(2 * r).toFixed(1)}px`;
    breathEl.style.opacity = showBreath ? "1" : "0";
    this.arc.style.strokeDasharray = `${(f.breath * 100).toFixed(1)} 100`;
    this.arc.classList.toggle("held", f.holding && f.strain <= 0);
    this.arc.classList.toggle("strained", f.strain > 0);
    const note =
      show < 1 ? "" : f.hint ? `${f.hint} · HOLD BREATH` : f.rested === "rested" ? "RESTED" : f.rested === "prone" ? "PRONE" : "";
    if (this.note.textContent !== note) this.note.textContent = note;
    this.note.style.top = `calc(50% + ${(r * 1.04).toFixed(1)}px)`;
  }
}
