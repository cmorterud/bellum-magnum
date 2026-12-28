// The minimap's flags, letters and symbols as small pictures, each drawn once
// for the way it looks and then only laid down where it belongs (src/minimap.ts).

export type FlagLook = {
  id: string;
  state: "blue" | "red" | "contested" | "neutral" | "empty";
  status: "open" | "locked" | "taken";
  /** One of the open phase's objectives: larger, framed and ringed. */
  active: boolean;
  /** Waiting on the rim, beyond the map's reach. */
  rim: boolean;
  /** The last report of it is old. */
  old: boolean;
  /** In a fort: the floor it is on, seen from the player's. */
  level: "" | "up" | "down";
};
type Ink = { ctx: CanvasRenderingContext2D; font: string; shapes: boolean };

const fills = { blue: "#64bdd6", red: "#e38e77", contested: "#efd07b", neutral: "#d0c7a3", empty: "#142323cc" };
const dark = "#132222",
  paper = "#ede5c8";

/** A colour three quarters of the way to grey and a fifth darker: a flag that is not in play. */
export function dulled(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)),
    grey = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return `rgb(${[r, g, b].map((c) => Math.round((c * 0.25 + grey * 0.75) * 0.8)).join(",")})`;
}

/** Every look has a name, so the same picture serves until something about it changes. */
export const flagKey = (f: FlagLook, shapes: boolean) => [f.id, f.state, f.status, +f.active, +f.rim, +f.old, f.level, +shapes].join("|");

/** How strongly a flag shows, and how large. */
export const flagStrength = (f: FlagLook) => ({
  alpha: f.rim ? (f.active ? 1 : 0.8) : f.status !== "open" ? 0.6 : f.old ? 0.45 : 1,
  size: f.status !== "open" ? 0.85 : 1,
});

function text({ ctx, font }: Ink, letters: string, x: number, y: number, px: number, weight: number, colour: string) {
  ctx.font = `${weight} ${px}px ${font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = colour;
  // Centred on the capitals themselves, whatever the font leaves above and below them.
  const m = ctx.measureText(letters);
  ctx.fillText(letters, x, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
}

export function paintFlag(ink: Ink, f: FlagLook) {
  const { ctx, shapes } = ink,
    shut = f.status !== "open",
    side = f.active ? 17 : 13,
    r = side / 2,
    rim = f.active ? 2 : 1,
    tone = (c: string) => (shut && c.length === 7 ? dulled(c) : c),
    square = shapes && f.state === "red";
  const outline = (radius: number) => {
    ctx.beginPath();
    if (square) ctx.rect(-radius, -radius, radius * 2, radius * 2);
    else ctx.arc(0, 0, radius, 0, Math.PI * 2);
  };
  if (f.rim) {
    ctx.fillStyle = "#ede5c899";
    outline(r + 1);
    ctx.fill();
  }
  ctx.fillStyle = tone(fills[f.state]);
  outline(r);
  ctx.fill();
  if (square) {
    // A bar across the foot, for eyes that take its red for a neutral flag's buff.
    ctx.fillStyle = dark;
    ctx.fillRect(-r, r - side * 0.18, side, side * 0.18);
  }
  ctx.lineWidth = rim;
  ctx.strokeStyle = tone(f.active ? paper : f.state === "empty" ? "#d0c7a3aa" : "#1c2929");
  if (f.old) ctx.setLineDash([2, 2]);
  outline(r - rim / 2);
  ctx.stroke();
  if (shapes && f.state === "contested") {
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = tone("#efd07b");
    outline(r + 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  text(ink, f.id, 0, 0, f.active ? 11 : 9, f.active ? 800 : 700, f.state === "empty" ? "#d0c7a3" : dark);
  if (shut) paintPadlock(ctx, r - 2, -r - 4);
  if (f.level) {
    glow(ctx, "#000", 2);
    text(ink, f.level === "up" ? "▲" : "▼", 0, r + 2, 7, 700, paper);
    glow(ctx);
  }
}

// `x` and `y` are its top left corner; 7 by 8 pixels, as on the page's other flags (src/offensive-hud.ts).
function paintPadlock(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(0.68, 0.68);
  glow(ctx, "#000", 1.4);
  ctx.strokeStyle = ctx.fillStyle = "#b9b6a9";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(2.5, 5);
  ctx.lineTo(2.5, 3.5);
  ctx.arc(5, 3.5, 2.5, Math.PI, 0);
  ctx.lineTo(7.5, 5);
  ctx.stroke();
  ctx.fillRect(1, 5, 8, 6.5);
  ctx.restore();
}

function glow(ctx: CanvasRenderingContext2D, colour = "transparent", blur = 0) {
  ctx.shadowColor = colour;
  // Shadows are measured in the canvas's own pixels.
  ctx.shadowBlur = blur * ctx.getTransform().a;
}

/** Capture the flag's ground marks: where a side drops a flag, and a flag off its stand. */
export function paintSymbol(ink: Ink, symbol: string, px: number, colour: string) {
  glow(ink.ctx, "#091516", 2);
  text(ink, symbol, 0, 0, px, 700, colour);
  text(ink, symbol, 0, 0, px, 700, colour);
  glow(ink.ctx);
}

export function paintNorth(ink: Ink) {
  const { ctx } = ink;
  ctx.fillStyle = "#142323e6";
  ctx.beginPath();
  ctx.roundRect?.(-6.2, -6.5, 12.4, 13, 2);
  ctx.fill();
  text(ink, "N", 0, 0, 9, 700, "#f1d58c");
}

/** The player: fixed in the middle and always pointing up. */
export function paintArrow({ ctx }: Ink) {
  ctx.beginPath();
  for (const [x, y] of [
    [0, -8.25],
    [5.5, 6.75],
    [0, 3],
    [-5.5, 6.75],
  ])
    ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = "#fffbee";
  glow(ctx, "#091516", 2);
  ctx.fill();
  ctx.fill();
  glow(ctx);
}

export function paintGas({ ctx }: Ink, r: number) {
  const cloud = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  cloud.addColorStop(0.3, "#c1c04ccc");
  cloud.addColorStop(0.72, "#c1c04c00");
  ctx.fillStyle = cloud;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Pictures of marks, by name, drawn when first asked for. */
export class MarkPictures {
  private pictures = new Map<string, { canvas: HTMLCanvasElement; half: number }>();
  scale = 1;
  font = "sans-serif";
  /** Enemy and contested flags told apart by shape as well as colour. */
  shapes = false;
  clear() {
    this.pictures.clear();
  }
  /** Lays the mark `name` down at a place, making it with `paint` within `half` pixels of its middle. */
  lay(on: CanvasRenderingContext2D, name: string, half: number, x: number, y: number, paint: (ink: Ink) => void, size = 1) {
    let picture = this.pictures.get(name);
    if (!picture) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = Math.ceil(half * 2 * this.scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.scale(this.scale, this.scale);
      ctx.translate(half, half);
      paint({ ctx, font: this.font, shapes: this.shapes });
      // A long battle changes flags often; none of the old looks is worth keeping for ever.
      if (this.pictures.size > 120) this.pictures.clear();
      this.pictures.set(name, (picture = { canvas, half }));
    }
    const r = picture.half * size;
    on.drawImage(picture.canvas, x - r, y - r, r * 2, r * 2);
  }
}
