// The picture through field glasses (src/field-glasses.ts), drawn every frame:
// - the two round fields of a binocular, closing in as the glasses come up;
// - a period mil scale across the middle and a range ladder below it, so a
//   burst can be read off against the mark;
// - the observer's slip along the bottom: what is called, the range and
//   sector under the cross, what each button does or why the battery can't,
//   and where the last ranging round fell.
// Presentation only: the cross is the page's look, unchanged here.
import { aimName, fireName } from "../input-names";
export interface GlassesFrame {
  /** 0 lowered to 1 at the eyes. */
  raise: number;
  /** Vertical field of view, degrees (to space the mil scale). */
  fov: number;
  /** "HE", "GAS" or "FLARE". */
  kind: string;
  /** Range in metres and sector under the cross, or null against the sky. */
  range: number | null;
  sector?: string;
  /** What the two buttons will do now, or why not. */
  primary: { label: string; ready: boolean };
  secondary?: { label: string; ready: boolean };
  /** A line about the battery: reloading, rounds left, the last fall of shot. */
  note?: string;
  fall?: string;
  /** Keys for cycling the shell kind and opening the map. */
  keys: string;
}

const ns = "http://www.w3.org/2000/svg";

export class FieldGlassesView {
  readonly root: HTMLElement;
  private readonly mask: SVGSVGElement;
  private readonly maskPath: SVGPathElement;
  private readonly scale: SVGSVGElement;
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
    const range = f.range === null ? "NO GROUND IN SIGHT" : `RANGE ${Math.round(f.range)} m${f.sector ? ` · SECTOR ${f.sector}` : ""}`;
    this.text(0, `<b>${f.kind}</b> · ${range}`);
    const button = (key: string, b: { label: string; ready: boolean }) =>
      `<span class="${b.ready ? "ready" : "refused"}">${key} ${b.label}</span>`;
    this.text(
      1,
      [button(fireName(), f.primary), f.secondary ? button(aimName(), f.secondary) : "", `<span>${f.keys}</span>`]
        .filter(Boolean)
        .join(" · "),
    );
    this.text(2, [f.fall ? `LAST ROUND ${f.fall}` : "", f.note ?? ""].filter(Boolean).join(" · "));
  }

  private text(i: number, html: string) {
    if (this.lines[i].innerHTML !== html) this.lines[i].innerHTML = html;
  }

  // Two overlapping round fields on black, and the mil scale for this size.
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
    // A mil is a thousandth of the range: pixels per mil at this field of view.
    const perMil = h / ((fov * Math.PI) / 180) / 1000;
    const ink = 'stroke="#101411" stroke-opacity=".85" fill="none"';
    const parts: string[] = [`<line x1="${cx - 60 * perMil}" y1="${cy}" x2="${cx + 60 * perMil}" y2="${cy}" ${ink} stroke-width="1.2"/>`];
    for (let m = -60; m <= 60; m += 5) {
      if (m === 0) continue;
      const x = cx + m * perMil,
        long = m % 10 === 0;
      parts.push(`<line x1="${x}" y1="${cy - (long ? 9 : 5)}" x2="${x}" y2="${cy + (long ? 9 : 5)}" ${ink} stroke-width="1"/>`);
      if (long && m % 20 === 0) parts.push(`<text x="${x}" y="${cy - 14}" text-anchor="middle" class="mil">${Math.abs(m)}</text>`);
    }
    // The cross: a short upright at the mark, open in the middle.
    parts.push(`<line x1="${cx}" y1="${cy - 30 * perMil}" x2="${cx}" y2="${cy - 4}" ${ink} stroke-width="1.2"/>`);
    parts.push(`<line x1="${cx}" y1="${cy + 4}" x2="${cx}" y2="${cy + 20 * perMil}" ${ink} stroke-width="1.2"/>`);
    // The range ladder: steps below the line for reading a fall short or over.
    for (let m = 5; m <= 20; m += 5) {
      const y = cy + m * perMil,
        half = (m % 10 === 0 ? 6 : 3) * perMil;
      parts.push(`<line x1="${cx - half}" y1="${y}" x2="${cx + half}" y2="${y}" ${ink} stroke-width="1"/>`);
    }
    this.scale.innerHTML = parts.join("");
  }
}
