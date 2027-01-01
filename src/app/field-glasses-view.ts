// The picture through field glasses (src/field-glasses.ts), drawn every frame:
// - the two round fields of a binocular, closing in as the glasses come up;
// - the circle the call will cover, laid on the ground under the cross;
// - along the bottom: what can be called, what a click does or why it can't.
// Presentation only: the cross is the page's look, unchanged here.
import { aimName, fireName } from "../input-names";
/** A point of the circle on the screen: its foot, and the top of its post. */
export interface RingPoint {
  x: number;
  y: number;
  top: number;
  /** In front of the camera. */
  shown: boolean;
}
export interface GlassesFrame {
  /** 0 lowered to 1 at the eyes. */
  raise: number;
  /** Vertical field of view, degrees. */
  fov: number;
  /** What can be called here, with the key for each. */
  calls: { key: string; name: string; chosen: boolean }[];
  /** On a controller, the button that takes the next one. */
  next?: string;
  /** Range in metres under the cross, or null against the sky. */
  range: number | null;
  /** Why a click would not call now. */
  refusal?: string;
  /** What a click does. */
  verb: string;
  ring?: readonly RingPoint[];
  note?: string;
  /** The key for the map. */
  map: string;
}

const ns = "http://www.w3.org/2000/svg";

export class FieldGlassesView {
  readonly root: HTMLElement;
  private readonly mask: SVGSVGElement;
  private readonly maskPath: SVGPathElement;
  private readonly scale: SVGSVGElement;
  private readonly cross: SVGGElement;
  private readonly ring: SVGPathElement;
  private readonly slip: HTMLElement;
  private readonly lines: HTMLElement[];
  private size = { w: 0, h: 0, fov: 0 };
  private shown = false;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "field-glasses";
    this.root.hidden = true;
    this.root.setAttribute("aria-hidden", "true");
    this.mask = document.createElementNS(ns, "svg");
    this.mask.setAttribute("class", "glasses-mask");
    this.maskPath = document.createElementNS(ns, "path");
    this.maskPath.setAttribute("fill-rule", "evenodd");
    this.mask.append(this.maskPath);
    this.scale = document.createElementNS(ns, "svg");
    this.scale.setAttribute("class", "glasses-scale");
    this.cross = document.createElementNS(ns, "g");
    this.ring = document.createElementNS(ns, "path");
    this.scale.append(this.ring, this.cross);
    this.slip = document.createElement("div");
    this.slip.className = "glasses-slip";
    this.lines = [0, 1, 2].map(() => {
      const line = document.createElement("p");
      this.slip.append(line);
      return line;
    });
    this.root.append(this.scale, this.mask, this.slip);
    parent.append(this.root);
  }

  hide() {
    if (!this.shown) return;
    this.shown = false;
    this.root.hidden = true;
  }

  draw(f: GlassesFrame, width: number, height: number) {
    if (f.raise <= 0.01) return this.hide();
    if (!this.shown) {
      this.shown = true;
      this.root.hidden = false;
    }
    if (width !== this.size.w || height !== this.size.h || Math.abs(f.fov - this.size.fov) > 0.05) this.layout(width, height, f.fov);
    // The fields close in as the glasses come up to the eyes.
    this.root.style.setProperty("--raise", f.raise.toFixed(3));
    this.mask.style.transform = `scale(${(1 + (1 - f.raise) * 0.8).toFixed(3)})`;
    this.scale.style.opacity = String(Math.max(0, (f.raise - 0.6) / 0.4));
    this.drawRing(f);
    this.text(
      0,
      f.calls
        .map((c) => `<span class="choice${c.chosen ? " chosen" : ""}">${c.key ? `<kbd>${c.key}</kbd> ` : ""}${c.name}</span>`)
        .join("") + (f.next ? `<span>${f.next} NEXT</span>` : ""),
    );
    this.text(
      1,
      f.refusal
        ? `<span class="refused">${f.refusal}</span>`
        : `<span class="ready">${f.verb.startsWith(fireName()) ? "" : `${fireName()} `}${f.verb}</span>${f.range === null ? "" : ` · ${Math.round(f.range)} m AWAY`}`,
    );
    this.text(2, `${aimName()} PUT AWAY · ${f.map} MAP${f.note ? ` · ${f.note}` : ""}`);
  }

  // The circle's outline and its posts, broken where it runs behind the camera.
  private drawRing(f: GlassesFrame) {
    let line = "",
      posts = "",
      open = false;
    const points = f.ring ?? [];
    for (let i = 0; i <= points.length && points.length; i++) {
      const p = points[i % points.length];
      if (!p.shown) {
        open = false;
        continue;
      }
      line += `${open ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      open = true;
      if (p.top !== p.y && i < points.length) posts += `M${p.x.toFixed(1)},${p.y.toFixed(1)}V${p.top.toFixed(1)}`;
    }
    this.ring.setAttribute("d", line + posts);
    this.ring.setAttribute("class", f.refusal ? "call-ring refused" : "call-ring");
  }

  private text(i: number, html: string) {
    if (this.lines[i].innerHTML !== html) this.lines[i].innerHTML = html;
  }

  // Two overlapping round fields on black, and the cross for this size.
  private layout(w: number, h: number, fov: number) {
    this.size = { w, h, fov };
    const r = Math.min(h * 0.47, w * 0.29),
      gap = r * 0.78,
      cx = w / 2,
      cy = h / 2;
    for (const svg of [this.mask, this.scale]) {
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      svg.setAttribute("width", String(w));
      svg.setAttribute("height", String(h));
    }
    const circle = (x: number) => `M${x - r},${cy} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0 Z`;
    // The two fields overlap: their union is cut out of the black.
    const left = cx - gap,
      right = cx + gap,
      dy = Math.sqrt(Math.max(0, r * r - gap * gap));
    const union =
      gap < r
        ? `M${cx},${cy - dy} A${r},${r} 0 1,0 ${cx},${cy + dy} A${r},${r} 0 1,0 ${cx},${cy - dy} Z`
        : `${circle(left)} ${circle(right)}`;
    this.maskPath.setAttribute("d", `M-${w},-${h} H${2 * w} V${2 * h} H-${w} Z ${union}`);
    // The cross, open in the middle.
    const arm = (dx: number, dy: number) =>
      `<line x1="${cx + dx * 5}" y1="${cy + dy * 5}" x2="${cx + dx * 16}" y2="${cy + dy * 16}" stroke="#101411" stroke-opacity=".85" stroke-width="1.5"/>`;
    this.cross.innerHTML = arm(1, 0) + arm(-1, 0) + arm(0, 1) + arm(0, -1);
  }
}
