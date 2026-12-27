// The mark at the crosshair when a round of the player's strikes home. It
// snaps in on the picture the man flinches on and is drawn with every picture
// after: the HUD's own beat, 20 a second, put it up to a twentieth of a second
// behind the shot. Its clock is the battle's, so a pause holds it.
import type { HitGrade } from "../hit-beat";

export type MarkKind = HitGrade | "armour";
interface MarkShape {
  /** Where its four bars begin and end, in the 64 pixels it has. */
  from: number;
  to: number;
  /** Ticks it stands, and the further ticks it takes to fade. */
  stand: number;
  fade: number;
  /** How much too large it starts. */
  pop: number;
}
export const markShapes: Record<MarkKind, MarkShape> = {
  hit: { from: 8, to: 16, stand: 4, fade: 4, pop: 0.45 },
  head: { from: 7, to: 18, stand: 5, fade: 5, pop: 0.55 },
  down: { from: 7, to: 20, stand: 8, fade: 6, pop: 0.7 },
  kill: { from: 5, to: 22, stand: 10, fade: 8, pop: 0.9 },
  armour: { from: 8, to: 20, stand: 36, fade: 6, pop: 0.5 },
};
/** Ticks for it to close to its size. */
const settle = 3;

/** Its size and strength at an age in ticks; `calm` leaves the snap out. */
export function markAt(kind: MarkKind, age: number, weight = 1, calm = false) {
  const { stand, fade, pop } = markShapes[kind];
  if (age < 0 || age >= stand + fade) return { scale: 1, opacity: 0 };
  const in_ = Math.max(0, 1 - age / settle),
    size = 0.85 + 0.15 * weight;
  return { scale: size * (1 + (calm ? 0 : pop) * in_ * in_), opacity: age <= stand ? 1 : 1 - (age - stand) / fade };
}

const bars = ({ from, to }: MarkShape) => {
  const a = from * Math.SQRT1_2,
    b = to * Math.SQRT1_2;
  const d = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]
    .map(([x, y]) => `M${(x * a).toFixed(1)} ${(y * a).toFixed(1)}L${(x * b).toFixed(1)} ${(y * b).toFixed(1)}`)
    .join("");
  return `<svg viewBox="-32 -32 64 64" aria-hidden="true"><path d="${d}"/><path d="${d}"/></svg>`;
};

export class HitMark {
  private kind?: MarkKind;
  private weight = 1;
  private since?: number;
  private drawnKind?: MarkKind;
  constructor(private readonly el: HTMLElement) {}
  show(kind: MarkKind, weight = 1) {
    this.kind = kind;
    this.weight = weight;
    this.since = undefined;
  }
  clear() {
    this.kind = undefined;
    this.el.style.opacity = "0";
  }
  draw(tick: number, calm = false) {
    if (!this.kind) return;
    this.since ??= tick;
    const { scale, opacity } = markAt(this.kind, tick - this.since, this.weight, calm);
    if (!opacity) return this.clear();
    if (this.drawnKind !== this.kind) {
      this.drawnKind = this.kind;
      this.el.className = this.kind;
      this.el.innerHTML = bars(markShapes[this.kind]);
    }
    this.el.style.transform = `scale(${scale.toFixed(3)})`;
    this.el.style.opacity = opacity.toFixed(2);
  }
}
