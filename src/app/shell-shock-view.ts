// Shell shock as the player feels it (src/shell-shock.ts sets the state):
// - a strong close burst whites out the eyes, then the world swims back in,
//   blurred and drained of colour, over a few seconds;
// - earth thrown up comes down on the helmet and spatters the view, the
//   clods sliding off as it clears;
// - the ears ring and the battle goes dull for longer the harder the blast
//   (returned as `muffle`, which src/app/frame.ts mixes with the near-blast duck);
// - knocked off his feet, the view drops and rolls for half a second (`knock`);
// - shelling that goes on leaves the aim wandering (`wander`, added to the
//   look as the scope's sway is, so the sim and the co-op wire don't change).
import { shellShockRules } from "../shell-shock";
import type { Soldier } from "../sim-types";

export const shellShockViewRules = {
  // Below this a concussion only rings the ears.
  whiteout: 0.3,
  // Seconds the ringing holds at full before it fades, per unit of strength.
  ringHold: 1.6,
  ringFade: 3.2,
  // Strongest wander of a fully shaken man's aim, radians.
  wander: 0.011,
  // Clods on the view per unit of strength.
  clods: 14,
};

export interface ShockFrame {
  muffle: number;
  knock: number;
  /** Radians to add to the look this frame. */
  yaw: number;
  pitch: number;
  /** A clod struck the helmet this frame (for its sound). */
  grit: number;
}

// `x`, `y`, `size` and `slide` are in hundredths of the view.
type Clod = { el: HTMLCanvasElement; x: number; y: number; size: number; born: number; slide: number; painted: boolean };
// A clod's specks lie within this many of its sizes, up and down and to each side.
const reach = { x: 1.5, y: 2.4 };

export class ShellShockView {
  readonly root: HTMLElement;
  private readonly flash: HTMLElement;
  private readonly earth: HTMLElement;
  private readonly buried: HTMLElement;
  private readonly buriedPrompt: HTMLElement;
  /** The Interact key's label for the dig-out prompt. */
  digKey = "E";
  private clods: Clod[] = [];
  private seen = -1;
  private blast = { at: -Infinity, strength: 0 };
  private wanderPhase = Math.random() * 100;
  private lastWander = { yaw: 0, pitch: 0 };
  private pendingGrit: number[] = [];
  private canvasFilter = "";
  /** Reduce motion and flashes (src/controls.ts): no whiteout, blur, knock-down roll or aim wander; the ears still ring. */
  calm = false;

  constructor(
    parent: HTMLElement,
    private canvas: HTMLCanvasElement,
  ) {
    this.root = document.createElement("div");
    this.root.id = "shell-shock";
    this.root.setAttribute("aria-hidden", "true");
    this.flash = document.createElement("div");
    this.flash.className = "shock-flash";
    this.earth = document.createElement("div");
    this.earth.className = "shock-earth";
    // Half-buried: earth up over the chest and the edge of the view.
    this.buried = document.createElement("div");
    this.buried.className = "shock-buried";
    this.buriedPrompt = document.createElement("div");
    this.buriedPrompt.className = "shock-buried-prompt";
    this.buried.append(this.buriedPrompt);
    this.root.append(this.flash, this.earth, this.buried);
    parent.append(this.root);
  }

  // `p` is the page's own soldier; `tick` the drawn tick, `now` ms.
  update(p: Soldier, tick: number, now: number, dt: number, enabled: boolean): ShockFrame {
    const at = p.concussedAt ?? -1;
    if (p.hp <= 0) this.clear();
    else if (at !== this.seen && at > this.seen && tick - at < 30) this.hit(p.concussion ?? 0, now);
    this.seen = Math.max(this.seen, at);
    const age = (now - this.blast.at) / 1000,
      s = this.blast.strength;
    // Ringing and dull hearing: held, then fading.
    const hold = shellShockViewRules.ringHold * s,
      muffle = age < hold ? s : s * Math.exp(-(age - hold) / (shellShockViewRules.ringFade * Math.max(0.3, s)));
    // White, then blur and grey easing off.
    const white = s >= shellShockViewRules.whiteout ? Math.max(0, 1 - age / (0.25 + 0.9 * s)) * Math.min(1, s * 1.3) : 0;
    const swim = s >= shellShockViewRules.whiteout ? Math.max(0, 1 - age / (1 + 3 * s)) * s : 0;
    this.flash.style.opacity = enabled && !this.calm ? (white * 0.92).toFixed(3) : "0";
    // Calm keeps only the colour draining, so the hit still reads without a flash or blur.
    const filter =
      enabled && swim > 0.02
        ? this.calm
          ? `saturate(${(1 - swim * 0.5).toFixed(2)})`
          : `blur(${(swim * 4).toFixed(2)}px) saturate(${(1 - swim * 0.7).toFixed(2)}) contrast(${(1 - swim * 0.25).toFixed(2)})`
        : "";
    if (filter !== this.canvasFilter) this.canvas.style.filter = this.canvasFilter = filter;
    this.drawClods(now);
    // Half-buried: the earth stands while he's in it and falls away as he digs.
    const left = p.hp > 0 && enabled ? (p.buriedUntil ?? 0) - tick : 0;
    this.buried.style.opacity = left > 0 ? Math.min(1, left / 20).toFixed(2) : "0";
    if (left > 0) {
      this.buried.style.setProperty("--depth", `${Math.round(18 + 22 * Math.min(1, left / shellShockRules.buryTicks))}%`);
      const prompt = `BURIED · PRESS ${this.digKey} TO DIG OUT`;
      if (this.buriedPrompt.textContent !== prompt) this.buriedPrompt.textContent = prompt;
    }
    // Knocked down: the view drops and rolls back over half a second.
    const knockAge = (tick - at) / shellShockRules.knockTicks;
    const knock =
      p.hp > 0 && (p.concussion ?? 0) >= shellShockRules.knock && knockAge >= 0 && knockAge < 1.6
        ? Math.sin(Math.min(1, knockAge / 1.6) * Math.PI)
        : 0;
    // A slow wander that grows with the shaking.
    this.wanderPhase += dt;
    const amount = (p.hp > 0 && !this.calm ? (p.shock ?? 0) : 0) * shellShockViewRules.wander,
      t = this.wanderPhase;
    const wander = {
      yaw: amount * (Math.sin(t * 1.7) * 0.6 + Math.sin(t * 4.3 + 1.1) * 0.4),
      pitch: amount * 0.7 * (Math.sin(t * 1.3 + 2) * 0.6 + Math.sin(t * 3.7) * 0.4),
    };
    const yaw = enabled ? wander.yaw - this.lastWander.yaw : 0,
      pitch = enabled ? wander.pitch - this.lastWander.pitch : 0;
    if (enabled) this.lastWander = wander;
    let grit = 0;
    while (this.pendingGrit.length && this.pendingGrit[0] <= now) grit = Math.max(grit, this.pendingGrit.shift()!);
    return {
      muffle: enabled ? Math.min(1, muffle) : 0,
      knock: enabled && !this.calm ? knock * Math.min(1, (p.concussion ?? 0) * 1.4) : 0,
      yaw,
      pitch,
      grit,
    };
  }

  private hit(strength: number, now: number) {
    // A weaker blast doesn't cut short the ringing of a stronger one.
    const age = (now - this.blast.at) / 1000;
    if (strength < this.blast.strength * Math.exp(-age / 2)) return;
    this.blast = { at: now, strength };
    if (strength < 0.2) return;
    // Earth comes down a moment after the blast, clod after clod.
    const count = Math.round(strength * shellShockViewRules.clods);
    for (let i = 0; i < count; i++) {
      const delay = 250 + Math.random() * 900 * strength;
      const size = 1.2 + Math.random() * 5 * strength;
      const el = document.createElement("canvas");
      this.clods.push({
        el,
        x: 4 + Math.random() * 92,
        y: Math.random() * 70,
        size,
        born: now + delay,
        slide: 2 + Math.random() * 7,
        painted: false,
      });
      if (i < 5) this.pendingGrit.push(now + delay);
    }
    this.pendingGrit.sort((a, b) => a - b);
  }

  private drawClods(now: number) {
    this.clods = this.clods.filter((c) => {
      const age = (now - c.born) / 1000;
      if (age > 4) {
        c.el.remove();
        return false;
      }
      if (age < 0) return true;
      if (!c.painted) this.paint(c);
      const fade = age < 0.06 ? age / 0.06 : Math.max(0, 1 - (age - 1.2) / 2.8);
      c.el.style.opacity = (fade * 0.92).toFixed(3);
      c.el.style.transform = `translateY(${((c.slide * age * age * 50) / (c.size * reach.y)).toFixed(2)}%)`;
      return true;
    });
  }

  // Each clod is painted once, soft edge and shadow included, as it lands. A
  // CSS filter over all of them was worked out anew for the whole screen every
  // time Chrome put the page together.
  private paint(c: Clod) {
    c.painted = true;
    const w = c.size * reach.x,
      h = c.size * reach.y,
      ratio = Math.min(2, devicePixelRatio || 1),
      { el } = c;
    el.width = Math.max(1, Math.ceil((innerWidth * ratio * w * 2) / 100));
    el.height = Math.max(1, Math.ceil((innerHeight * ratio * h * 2) / 100));
    Object.assign(el.style, { left: `${c.x - w}%`, top: `${c.y - h}%`, width: `${w * 2}%`, height: `${h * 2}%` });
    const ctx = el.getContext("2d");
    if (ctx) {
      // Safari knows no canvas filters: there only the soft edge is missing.
      if ("filter" in ctx) ctx.filter = `blur(${0.7 * ratio}px)`;
      ctx.shadowColor = "#0006";
      ctx.shadowOffsetY = ratio;
      ctx.shadowBlur = 2 * ratio;
      ctx.scale(el.width / (w * 2), el.height / (h * 2));
      ctx.translate(w, h);
      ctx.fillStyle = Math.random() < 0.5 ? "#2a2117" : "#3b2e20";
      ctx.fill(new Path2D(clodPath(c.size)));
    }
    this.earth.append(el);
  }

  clear() {
    for (const c of this.clods) c.el.remove();
    this.clods = [];
    this.pendingGrit = [];
    this.blast = { at: -Infinity, strength: 0 };
    this.flash.style.opacity = "0";
    this.buried.style.opacity = "0";
    if (this.canvasFilter) this.canvas.style.filter = this.canvasFilter = "";
  }
}

// A lumpy clod of wet earth with a few specks thrown off it, in view units.
function clodPath(size: number) {
  const points = 9,
    parts: string[] = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2,
      r = size * (0.6 + Math.random() * 0.5);
    parts.push(`${(Math.cos(a) * r * 0.6).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`);
  }
  let d = `M${parts[0]} L${parts.slice(1).join(" L")} Z`;
  for (let i = 0; i < 3; i++) {
    const a = Math.random() * Math.PI * 2,
      r = size * (1.2 + Math.random()),
      k = size * 0.12;
    d += ` M${(Math.cos(a) * r * 0.6).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)} h${k.toFixed(2)} v${k.toFixed(2)} h-${k.toFixed(2)} Z`;
  }
  return d;
}
