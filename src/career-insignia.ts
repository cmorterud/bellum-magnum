// Service insignia on your own sleeve, in first person only: the parts of
// the uniform the player actually sees. Positions are in forearm space like
// viewCuffParts (src/soldier-kit.ts): y runs up the forearm from the wrist.
// Only the left forearm (the hand on the handguard) is in view, so
// everything earned is worn there: the crossed rifles of the skill-at-arms
// badge (a gold time on the Training course) just above the cuff, overseas
// service chevrons above them and gold wound stripes nearer the elbow.
// (The British Army wore chevrons on the right sleeve; the French wore their
// front chevrons on the left. A deliberate liberty, so they can be seen.)
import { noInsignia, type Insignia } from "./career";
import type { KitPart } from "./soldier-kit";

// The live player's insignia, set by main before each deployment.
export const viewInsignia: Insignia = { ...noInsignia };

const brass = "#c9a544",
  blue = "#2f4f86",
  worsted = "#d8c27a";

/** Parts for the left forearm. sleeve: the forearm's half widths across and front to back. */
export function insigniaParts(insignia: Insignia, sleeve: { x: number; z: number } = { x: 0.073, z: 0.086 }): KitPart[] {
  const parts: KitPart[] = [];
  // The outer face of the forearm as it is held, toward the camera: +x.
  const top = (y: number, across: number, lift = 0.004): [number, number, number] => [sleeve.x + lift, y, across];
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
