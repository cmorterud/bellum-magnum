// Service insignia on your own sleeve, in first person only: the parts of
// the uniform the player actually sees. Positions are in forearm space like
// the sleeve itself (src/view-sleeve.ts): y runs up the forearm from the wrist.
// Only the left forearm (the hand on the handguard) is in view, so
// everything earned is worn there: the crossed rifles of the skill-at-arms
// badge (a gold time through the shoot house) just above the cuff, overseas
// service chevrons above them and gold wound stripes nearer the elbow.
// (The British Army wore chevrons on the right sleeve; the French wore their
// front chevrons on the left. A deliberate liberty, so they can be seen.)
// ANZAC sleeves are rolled above the elbow: badges are sewn to cloth, never
// to skin, so an ANZAC's bare forearm shows none.
import { noInsignia, type Insignia } from "./career";
import type { KitPart } from "./soldier-kit";
import { sleeveRadius, type SleeveCut } from "./view-sleeve";

// The live player's insignia, set by main before each deployment.
export const viewInsignia: Insignia = { ...noInsignia };

const brass = "#c9a544",
  blue = "#2f4f86",
  worsted = "#d8c27a";

/** Parts for the left forearm, sewn to the surface of that army's sleeve. */
export function insigniaParts(insignia: Insignia, sleeve: SleeveCut = "british"): KitPart[] {
  if (sleeve === "anzac") return [];
  const parts: KitPart[] = [];
  // The outer face of the forearm as it is held, toward the camera: +x.
  const top = (y: number, across: number, lift = 0.004): [number, number, number] => [sleeveRadius(sleeve, y) + lift, y, across];
  // The crossed rifles of the skill-at-arms badge sit just above the cuff:
  // the forearm leaves the bottom of the screen about 15 cm from the wrist,
  // so anything higher is never seen. Chevrons and stripes stack above them.
  let y = 0.088;
  if (insignia.crossedRifles) {
    // Two small rifles crossed in an X, worked in worsted on the sleeve: a
    // slim barrel and stock with a broader butt at the foot of each.
    const centre = 0.102,
      angle = (40 * Math.PI) / 180;
    for (const arm of [-1, 1]) {
      const along = (d: number): [number, number] => [centre + Math.cos(arm * angle) * d, Math.sin(arm * angle) * d];
      const rotation: [number, number, number] = [arm * 40, 0, 0];
      parts.push({ name: "crossed rifles", at: top(centre, 0), size: [0.005, 0.048, 0.0045], tint: worsted, shape: "pouch", rotation });
      const [by, bz] = along(-0.019);
      parts.push({
        name: "crossed rifles butt",
        at: top(by, bz, 0.005),
        size: [0.005, 0.012, 0.008],
        tint: worsted,
        shape: "pouch",
        rotation,
      });
    }
    y = 0.134;
  }
  // Small inverted chevrons, one per year, stacked up the sleeve. Service
  // from 1915 on was marked in blue (red was for 1914).
  for (let i = 0; i < insignia.serviceChevrons; i++)
    for (const arm of [-1, 1])
      parts.push({
        name: "service chevron",
        at: top(y + i * 0.016, arm * 0.0095),
        size: [0.006, 0.007, 0.026],
        tint: blue,
        shape: "pouch",
        rotation: [arm * 38, 0, 0],
      });
  // Two-inch gold braid strips side by side, upright, above the chevrons.
  const n = insignia.woundStripes;
  const stripes = Math.max(0.172, y + insignia.serviceChevrons * 0.016 + 0.03);
  for (let i = 0; i < n; i++)
    parts.push({
      name: "wound stripe",
      at: top(stripes, (i - (n - 1) / 2) * 0.014),
      size: [0.006, 0.045, 0.007],
      tint: brass,
      shape: "pouch",
    });
  return parts;
}

/**
 * Rank worn on the cuff, in the same forearm space: French galons (diagonal
 * bars on the lower sleeve for the ranks, short gold bars for officers, as
 * worn from 1915) and British officers' cuff rank (a braid ring and pips;
 * a crown for a Major). Other armies wore rank where first person never looks:
 * the collar, shoulders and upper sleeve (src/personal-kit.ts rankParts).
 */
export function cuffRankParts(faction: string, rank: number): KitPart[] {
  const parts: KitPart[] = [];
  const top = (y: number, across: number, lift = 0.004): [number, number, number] => [
    sleeveRadius(faction === "french" ? "french" : "british", y) + lift,
    y,
    across,
  ];
  const red = "#a8322a",
    gold = "#c9a544";
  if (faction === "french" && rank > 0) {
    if (rank >= 6) {
      // Officers: one to four short gold bars across the outer cuff.
      for (let i = 0; i < rank - 5; i++)
        parts.push({ name: "cuff galon", at: top(0.03 + i * 0.011, 0), size: [0.005, 0.005, 0.036], tint: gold, shape: "pouch" });
    } else {
      // One or two diagonal bars: red wool for soldat de 1re classe and
      // caporal, gold for sergent and sergent-major, gold with a red line
      // for an adjudant.
      const bars = rank === 1 || rank === 3 || rank === 5 ? 1 : 2;
      const tint = rank <= 2 ? red : gold;
      for (let i = 0; i < bars; i++) {
        parts.push({
          name: "cuff galon",
          at: top(0.064 + i * 0.012, 0),
          size: [0.005, 0.006, 0.04],
          tint,
          shape: "pouch",
          rotation: [30, 0, 0],
        });
        if (rank === 5)
          parts.push({
            name: "cuff galon line",
            at: top(0.064, 0, 0.006),
            size: [0.004, 0.002, 0.04],
            tint: red,
            shape: "pouch",
            rotation: [30, 0, 0],
          });
      }
    }
  }
  if (faction === "british" && rank >= 6) {
    // Braid round the cuff, the pips on the cuff's flap below it.
    parts.push({ name: "cuff braid", at: [0, 0.072, 0], size: [0.092, 0.006, 0.096], tint: "#b5a77a", shape: "disc" });
    const pips = rank === 9 ? 1 : rank - 5;
    for (let i = 0; i < pips; i++)
      parts.push({
        name: rank === 9 ? "cuff crown" : "cuff pip",
        at: top(0.054, (i - (pips - 1) / 2) * 0.016, 0.006),
        size: rank === 9 ? [0.004, 0.016, 0.016] : [0.004, 0.011, 0.011],
        tint: worsted,
        shape: "disc",
        rotation: [0, 0, 90],
      });
  }
  return parts;
}
