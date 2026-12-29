// How a man is built when the battle is drawn as a graphic novel
// (src/engine/render/novel-look.ts): top-heavy, and without his small kit.

/** How much wider a graphic novel draws parts of a man (src/engine/render/novel-look.ts). */
const novelSizes: Record<string, number> = {
  helmet: 1.24,
  "Adrian helmet crest": 1.2,
  boot: 1.35,
  puttee: 1.12,
  hand: 1.35,
  forearm: 1.3,
  "sleeve cuff": 1.45,
  "upper arm": 1.18,
  // Wider than the arm it goes round: it tells a friend from an enemy.
  "team armband": 1.32,
  "elbow joint": 1.2,
  "shoulder cap": 1.25,
  torso: 1.08,
  "coat hem": 1.16,
  "turned coat collar": 1.5,
  collar: 1.3,
};

/** A part's width, height, depth and place: heavier hands, boots and sleeves, and a helmet that shades the eyes. */
export function novelPart(name: string, w: number, h: number, d: number, y: number): [number, number, number, number] {
  const grown = novelSizes[name] ?? 1;
  const tall = name === "helmet" || name === "boot" ? 1 + (grown - 1) * 0.6 : 1;
  return [w * grown, h * tall, d * grown, name === "helmet" ? y - 0.012 : y];
}

/** Small things go, but for the face. */
export const drawnByNovel = (kit: { name: string; small?: boolean }) => !kit.small || /brow|eye|lip|moustache|nose/.test(kit.name);
