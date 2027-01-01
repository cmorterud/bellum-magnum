import { groundHeight, type Box, type MapDefinition } from "./map";

// One shape you can pick out through the trees at every Verdun flag site
// (proposal item 3, 2026-12-09): the Thiaumont work's armoured turret, the
// four chimneys of the Quatre Cheminées shelter, Fleury's broken church
// tower, the Poudrière's magazine front, the chapel at the Sainte-Fine
// crossroads, the Pamart casemate on Fort Souville's glacis, the forester's
// house in Chapitre Wood and a German dugout in Caillette Wood. Authored stand-ins, not reconstructions.
//
// Laid after the woods and the Fleury ruins, so the forest's layout is
// unchanged: each piece goes only where no trunk, brush, cover or dug ground
// is in the way. Each site lists spots to try, nearest first, and the whole
// group moves to the first spot where every piece of it fits.

// A `baseY` is metres above the ground there.
type Piece = [id: string, dx: number, dz: number, w: number, d: number, h: number, kind: Box["kind"], extra?: Partial<Box>];
interface Landmark {
  site: string;
  spots: [number, number][];
  pieces: Piece[];
}

export const verdunLandmarkRules = {
  // Metres kept clear round every piece, so a soldier can walk past it.
  clearance: 0.9,
  // Nothing within this of the flag's centre: the capture ring stays open.
  ring: 5,
};

const landmarks: Landmark[] = [
  {
    // Thiaumont work: a concrete shelter north of the relay pit, its
    // machine-gun turret standing above the broken walls.
    site: "C",
    spots: [
      [0, -12],
      [0, 12],
      [0, -15],
    ],
    pieces: [
      ["work-front", 0, -1.4, 6, 0.8, 1.7, "concrete"],
      ["work-west", -2.6, 0.4, 0.8, 2.8, 1.5, "concrete"],
      ["work-east", 2.6, 0.2, 0.8, 2.4, 1.2, "concrete"],
      ["work-turret", 0, 0.4, 1.7, 1.7, 2.6, "concrete"],
    ],
  },
  {
    // Quatre Cheminées: a deep shelter dug into the bank, its concrete front
    // and door, and the four ventilation chimneys standing up out of the earth.
    site: "H",
    spots: [
      [0, -8],
      [0, 8],
      [-8, 0],
      [8, 0],
    ],
    pieces: [
      ["shelter-front-w", -2.3, 0, 3.4, 0.8, 1.6, "concrete"],
      ["shelter-front-e", 2.3, 0, 3.4, 0.8, 1.6, "concrete"],
      ["shelter-earth", 0, -2.4, 7.4, 2.8, 1.1, "rubble"],
      ["chimney-0", -3, -2.4, 0.7, 0.7, 3.4, "masonry"],
      ["chimney-1", -1, -2.4, 0.7, 0.7, 3.1, "masonry"],
      ["chimney-2", 1, -2.4, 0.7, 0.7, 3.5, "masonry"],
      ["chimney-3", 3, -2.4, 0.7, 0.7, 2.9, "masonry"],
    ],
  },
  {
    // Fleury: the stump of the church tower, the tallest thing in the woods,
    // with a jagged buttress of the nave wall against it.
    site: "A",
    spots: [
      [12, -6],
      [12, 8],
      [0, 19],
      [0, -18],
      [27, 0],
    ],
    pieces: [
      ["church-tower", 0, 0, 3.4, 3.4, 10.5, "masonry"],
      ["church-buttress", 2.6, 0.6, 1.6, 1.6, 6.2, "masonry"],
      ["church-nave", 2.4, 3.4, 0.6, 3.6, 2.4, "masonry"],
      ["church-rubble", -2.6, 2, 2, 1.6, 0.7, "rubble"],
    ],
  },
  {
    // The Poudrière: the concrete front of an earth-covered powder magazine,
    // a lintel over the way in, and the bank of earth over the vault behind it
    // with its iron doors (src/earth-roof.ts). It can be blown up (src/moments.ts).
    site: "I",
    spots: [
      [0, 9],
      [0, -9],
      [9, 0],
    ],
    pieces: [
      ["magazine-front-w", -2.7, 0, 3.6, 0.9, 3, "concrete"],
      ["magazine-front-e", 2.7, 0, 3.6, 0.9, 3, "concrete"],
      [
        "magazine-lintel",
        0,
        0,
        1.8,
        0.9,
        0.7,
        "concrete",
        { baseY: 2.3, supports: ["verdun-landmark-magazine-front-w", "verdun-landmark-magazine-front-e"] },
      ],
      ["magazine-earth", 0, 3.4, 9.4, 5.2, 2.6, "rubble"],
    ],
  },
  {
    // Chapelle Sainte-Fine: a roofless chapel at the crossroads, its gable
    // end standing, and the wayside cross on its plinth.
    site: "J",
    spots: [
      [0, -10],
      [0, 10],
      [-10, 0],
    ],
    pieces: [
      ["chapel-west", -2.6, 0, 0.6, 6.4, 2.6, "masonry"],
      ["chapel-east", 2.6, 0.6, 0.6, 5.2, 1.9, "masonry"],
      ["chapel-gable", 0, -3, 5.8, 0.6, 4.4, "masonry"],
      ["chapel-door-w", -1.7, 3, 1.4, 0.6, 2.2, "masonry"],
      ["chapel-door-e", 1.8, 3, 1.2, 0.6, 1.5, "masonry"],
      ["cross-plinth", 5, 4, 1, 1, 0.8, "masonry"],
      ["cross-post", 5, 4, 0.28, 0.28, 3.6, "wood"],
    ],
  },
  {
    // Fort Souville's glacis: the counterscarp wall along its foot and a
    // Pamart casemate, its steel cupola above the concrete.
    site: "K",
    spots: [
      [0, -9],
      [0, 9],
      [-9, 0],
    ],
    pieces: [
      ["glacis-wall-w", -4.6, 0, 6, 1, 1.4, "concrete"],
      ["glacis-wall-e", 4.6, 0, 6, 1, 1.4, "concrete"],
      ["pamart-base", 0, -2.2, 3.2, 2.8, 1.8, "concrete"],
      ["pamart-cupola", 0, -2.6, 1.6, 1.6, 2.8, "concrete"],
    ],
  },
  {
    // Chapitre Wood, behind the French trenches: the forester's house, its
    // roof gone and its chimney standing among the trees.
    site: "M",
    spots: [
      [0, -10],
      [0, 10],
      [-10, 0],
    ],
    pieces: [
      ["lodge-back", 0, -2.6, 6.4, 0.6, 2.6, "masonry"],
      ["lodge-west", -2.9, 0, 0.6, 4.4, 2.1, "masonry"],
      ["lodge-east", 2.9, -1, 0.6, 2.4, 1.4, "masonry"],
      ["lodge-chimney", 1.4, -1.6, 1.1, 1.1, 5.4, "masonry"],
      ["lodge-front", -1.6, 2.4, 2, 0.6, 1.1, "masonry"],
    ],
  },
  {
    // Caillette Wood: a German dugout entrance shored with timber, and a
    // light-railway wagon left on the track that supplied it.
    site: "L",
    spots: [
      [0, 8],
      [0, -8],
      [8, 0],
    ],
    pieces: [
      ["dugout-frame", 0, 0, 3.2, 0.6, 2, "wood", { farmProp: "timber" }],
      ["dugout-bags-w", -2.4, 0.8, 0.8, 2.2, 1.1, "sandbag"],
      ["dugout-bags-e", 2.4, 0.8, 0.8, 2.2, 1.1, "sandbag"],
      ["feldbahn-wagon", 0, 4, 3, 1.6, 1.4, "wood", { farmProp: "cart" }],
    ],
  },
];

type Rect = Pick<Box, "x" | "z" | "w" | "d">;
// How far a point lies outside a rectangle (0 inside it).
export const rectGap = (r: Rect, p: { x: number; z: number }) =>
  Math.hypot(Math.max(0, Math.abs(p.x - r.x) - r.w / 2), Math.max(0, Math.abs(p.z - r.z) - r.d / 2));
const near = (a: Rect, b: Rect, m: number) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + m && Math.abs(a.z - b.z) < (a.d + b.d) / 2 + m;
// Laid later than the woods: the ruins, and these landmarks themselves.
interface Spot {
  lm: Landmark;
  pieces?: (Rect & { id: string; h: number; kind: Box["kind"]; extra?: Partial<Box> })[];
}
const later = (b: Box) => /^(verdun-landmark-|fleury-|verdun-wood-)/.test(b.id ?? "");

// Where each landmark stands: the first of its spots clear of the flag ring,
// dug ground, shell scars and the cover laid before the woods. The woods
// keep these footprints clear (buildVerdunForest), so the same spot is free
// when the landmarks are laid after them.
export function verdunLandmarkSpots(
  map: MapDefinition,
  sites: readonly { id: string; x: number; z: number }[],
  why?: (site: string, reason: string) => void,
) {
  const { ring } = verdunLandmarkRules;
  const t = map.terrain!;
  const cover = map.boxes.filter((b) => !later(b));
  const free = (site: string, b: Rect) => {
    const fail = (r: string) => (why?.(site, r), false);
    if (sites.some((s) => Math.hypot(s.x - b.x, s.z - b.z) < ring + Math.max(b.w, b.d) / 2 - 0.5)) return fail("ring");
    const hit = cover.find((q) => near(q, b, verdunLandmarkRules.clearance));
    if (hit) return fail(hit.id ?? hit.kind);
    if ([...t.rectangles, ...t.ramps].some((q) => (!("h" in q) || q.h < t.bankHeight) && near(q, b, 1.2))) return fail("dug");
    if (t.shellScars?.some((c) => rectGap(b, c) < Math.min(c.radiusX, c.radiusZ) * 0.8)) return fail("scar");
    if (Math.abs(b.x) > (map.playArea?.width ?? map.width) / 2 - 6 || Math.abs(b.z) > (map.playArea?.depth ?? map.depth) / 2 - 6)
      return fail("edge");
    return true;
  };
  return landmarks.flatMap((lm): Spot[] => {
    const site = sites.find((s) => s.id === lm.site);
    if (!site) return [];
    const spot = lm.spots.find(([sx, sz]) =>
      lm.pieces.every(([, dx, dz, w, d]) => free(lm.site, { x: site.x + sx + dx, z: site.z + sz + dz, w, d })),
    );
    if (!spot) return [{ lm, pieces: undefined }];
    return [
      {
        lm,
        pieces: lm.pieces.map(([id, dx, dz, w, d, h, kind, extra]) => ({
          id,
          x: site.x + spot[0] + dx,
          z: site.z + spot[1] + dz,
          w,
          d,
          h,
          kind,
          extra,
        })),
      },
    ];
  });
}

// The ground the woods leave open for the landmarks.
export const verdunLandmarkClearings = (map: MapDefinition, sites: readonly { id: string; x: number; z: number }[]): Rect[] =>
  verdunLandmarkSpots(map, sites).flatMap((s) => s.pieces ?? []);

export function buildVerdunLandmarks(
  map: MapDefinition,
  sites: readonly { id: string; x: number; z: number }[],
  vegetation: readonly Box[],
): { boxes: Box[]; missing: string[] } {
  const placed: Box[] = [],
    missing: string[] = [],
    reasons: Record<string, Set<string>> = {};
  for (const { lm, pieces } of verdunLandmarkSpots(map, sites, (site, r) => (reasons[site] ??= new Set()).add(r))) {
    if (!pieces) {
      missing.push(`${lm.site} (${[...(reasons[lm.site] ?? [])].slice(0, 8).join(", ")})`);
      continue;
    }
    const blocked = pieces.find((b) => vegetation.some((q) => near(q, b, 0.3)));
    if (blocked) {
      missing.push(`${lm.site} (a tree or brush stands on ${blocked.id})`);
      continue;
    }
    for (const { id, x, z, w, d, h, kind, extra } of pieces) {
      // Sit on the lowest corner so nothing floats on uneven ground.
      const baseY = Math.min(...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => groundHeight(x + (sx * w) / 2, z + (sz * d) / 2, map)))) - 0.05;
      placed.push({ id: `verdun-landmark-${id}`, x, z, w, d, h, kind, landmark: lm.site, ...extra, baseY: baseY + (extra?.baseY ?? 0) });
    }
  }
  return { boxes: placed, missing };
}
