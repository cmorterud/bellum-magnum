import { verdunPlaces } from "./job-places";
import { mineMoment } from "./mine-moment";
import { groundHeight, hillHeight, type MapDefinition, type Box, type WireSegment } from "./map";
import { seatCover } from "./seat-cover";
import type { Vec } from "./engine/vec";
import { buildTrenchBanks } from "./trench-banks";
import { lazyMap, mapWork, onceWork } from "./lazy-map";
import { finish } from "./engine/sliced-work";
import { buildTrenchElevation, buildTrenchRelief } from "./terrain-relief";
import { buildVerdunForest, verdunWoodland, verdunFlankX, woodlandDensity } from "./verdun-forest";
import { siegeGunBoxes } from "./siege-guns";
import { buildVerdunHill, verdunRelief } from "./verdun-relief";
import { gateBoxes, gateGround, souvilleGate } from "./maps/verdun/gate";
import { buildVerdunLandmarks, verdunLandmarkClearings, rectGap } from "./verdun-landmarks";

// Fleury and Thiaumont, 23 June 1916: the German push toward Fort Souville under
// the first big phosgene barrage. The flags carry the names of real positions in
// the sector, but the ground is authored for play rather than surveyed.
// The fought-over 304 x 128 m area sits inside a 16 m dead zone: a barbed-wire
// belt marks its edge, and soldiers who stay past it are shelled. Terrain patches
// are 8 m and start at whole multiples of 8, so both half extents stay multiples of 8.
// The trenches and Thiaumont between them were authored first on a 208 m field; verdunRear metres of woodland were then added behind each side
// (2026-12-09), so the attack runs on through Fleury to Fort Souville's
// approaches and every mode is fought over the whole depth.
export const verdunRear = 48;
const playWidth = 208 + verdunRear * 2,
  playDepth = 128,
  deadZone = 16,
  bankHeight = 2.4;
const width = playWidth + deadZone * 2,
  depth = playDepth + deadZone * 2;
// Overlapping drumfire craters laid over no man's land after the spaced scars.
export const verdunCraterRules = { drumfire: 44 };
// Every place a flag stands in some mode, by landmark id. The first five are
// the original field's (box.landmark keeps those letters); the rest stand in
// the depth added behind each side. Flags take their letters per mode, west
// to east in domination and in the order of the attack's phases.
type Site = NonNullable<MapDefinition["landmarks"]>[number];
export const verdunSites = {
  fleury: { id: "A", name: "Fleury", kind: "farmhouse", x: -45, z: 25, radius: 8 },
  chapitre: { id: "B", name: "Chapitre Wood", kind: "woodland", x: -42, z: -31, radius: 10 },
  thiaumont: { id: "C", name: "Thiaumont", kind: "relay", x: 0, z: 0, radius: 12 },
  dame: { id: "D", name: "Dame Ravine", kind: "gunpit", x: 44, z: -17, radius: 8 },
  hardaumont: { id: "E", name: "Hardaumont Work", kind: "bunker", x: 49, z: 29, radius: 9 },
  cheminees: { id: "H", name: "Quatre Cheminées", kind: "bunker", x: -14, z: -40, radius: 8 },
  poudriere: { id: "I", name: "The Poudrière", kind: "bunker", x: -47, z: -6, radius: 8 },
  // The attack's own Chapitre Wood, among the living trees behind the French trenches.
  chapitreRear: { id: "M", name: "Chapitre Wood", kind: "woodland", x: -95, z: -38, radius: 10 },
  steFine: { id: "J", name: "Chapelle Sainte-Fine", kind: "farmhouse", x: -114, z: 18, radius: 8 },
  souville: { id: "K", name: "Souville glacis", kind: "bunker", x: -130, z: -26, radius: 9 },
  caillette: { id: "L", name: "Caillette Wood", kind: "woodland", x: 130, z: 26, radius: 9 },
} satisfies Record<string, Site>;
const flag = (site: keyof typeof verdunSites, id: string, home?: "blue" | "red") => {
  const l = verdunSites[site];
  return { id, name: l.name, x: l.x, z: l.z, ...(home ? { home } : {}) };
};
// The French posts, west to east as they stand on the field: `wing` is the end
// (north -1, south 1) whose trench turns toward the enemy.
const verdunPosts: { role: "front" | "rear"; x: number; z: number; length: number; wing: 1 | -1 }[] = [
  { role: "rear", x: -80, z: -14, length: 16, wing: -1 },
  { role: "rear", x: -88, z: 34, length: 16, wing: -1 },
  { role: "front", x: -60, z: -40, length: 16, wing: -1 },
  { role: "front", x: -68, z: 2, length: 18, wing: 1 },
  { role: "front", x: -72, z: 36, length: 16, wing: 1 },
];
// Trenches are laid out on the original 208 m field and moved apart afterwards (verdunFlankX).
const authored = (x: number) => x + 24;
const allSites: Site[] = Object.values(verdunSites);

// Laid out on first use (src/lazy-map.ts).
const verdun = onceWork(function* () {
  const heights = new Float32Array(width * depth).fill(bankHeight);
  const terrain: NonNullable<MapDefinition["terrain"]> = {
    bankHeight,
    cellSize: 1,
    columns: width,
    rows: depth,
    heights,
    rectangles: [],
    ramps: [],
    lining: [],
    craters: [],
    shellScars: [],
    trenchLines: [],
    communicationRoutes: [],
    branchRoutes: [],
    shelterBays: [],
  };
  const boxes: Box[] = [],
    vegetation: Box[] = [];
  function dig(x: number, z: number, w: number, d: number, h = 0) {
    terrain.rectangles.push({ x, z, w, d, h });
  }
  function route(points: Vec[], team: "blue" | "red") {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      dig((a.x + b.x) / 2, (a.z + b.z) / 2, Math.abs(a.x - b.x) + 2, Math.abs(a.z - b.z) + 2);
    }
    terrain.communicationRoutes!.push({ team, entrance: points[0], points });
  }
  yield "map";
  // France has no line, only posts among the trees (Cody, 2026-12-23): two
  // facing trench systems made Verdun play like Ypres with trees on it. Each
  // post is a short trench with a ramp out behind, a wing toward the enemy
  // with a ramp out in front, and a shelter bay. They stand at different
  // depths, so there are ways round every one of them.
  for (const role of ["rear", "front"] as const) {
    const posts = verdunPosts.filter((p) => p.role === role);
    terrain.trenchLines!.push({
      team: "blue",
      role,
      sections: posts.map((p) => ({ x: authored(p.x), z: p.z, length: p.length })),
      floor: { offset: 0, half: 1 },
    });
    for (const p of posts) {
      const x = authored(p.x),
        end = p.z + p.wing * (p.length / 2 - 1);
      dig(x, p.z, 2, p.length);
      route(
        [
          { x, z: end },
          { x: x + 6, z: end },
          { x: x + 6, z: end + p.wing * 4 },
        ],
        "blue",
      );
      terrain.ramps.push({ x: x + 10.5, z: end + p.wing * 4, w: 9, d: 3, low: 0, high: bankHeight, direction: 1 });
      terrain.ramps.push({ x: x - 4.5, z: p.z + p.wing * 3, w: 9, d: 3, low: 0, high: bankHeight, direction: -1 });
      const bay = { x: x - 2, z: p.z - p.wing * (p.length / 2 - 3) };
      dig(bay.x, bay.z, 6, 5);
      terrain.shelterBays!.push({ ...bay, team: "blue" });
    }
  }
  for (const role of ["rear", "front"] as const) {
    const x = role === "rear" ? 55 : 43;
    const sections = [
      { x, z: -38, length: 26 },
      { x: x - 4, z: -8, length: 34 },
      { x: x + 2, z: 29, length: 40 },
    ];
    // Every Verdun trench is a 2 m cut centred on its line, front and rear alike.
    terrain.trenchLines!.push({ team: "red", role, sections, floor: { offset: 0, half: 1 } });
    sections.forEach((s, i) => {
      dig(s.x, s.z, 2, s.length);
      if (i) {
        const prev = sections[i - 1],
          z = s.z - s.length / 2;
        dig((prev.x + s.x) / 2, z, Math.abs(prev.x - s.x) + 2, 2);
      }
    });
  }
  for (const [i, z] of [-36, 0, 34].entries()) {
    const rear = i === 1 ? 51 : i === 2 ? 57 : 55,
      front = i === 1 ? 39 : i === 2 ? 45 : 43;
    route(
      [
        { x: rear, z },
        { x: 48, z },
        { x: 48, z: z + 4 },
        { x: front, z: z + 4 },
      ],
      "red",
    );
    terrain.ramps.push({ x: rear + 4.5, z, w: 9, d: 3, low: 0, high: bankHeight, direction: 1 });
    // Red's northern exit continues as a low sap trench into the woods below.
    if (i !== 0) terrain.ramps.push({ x: front - 4.5, z: z + 4, w: 9, d: 3, low: 0, high: bankHeight, direction: -1 });
    dig(rear + 2, z + 8, 6, 5);
    terrain.shelterBays!.push({ x: rear + 2, z: z + 8, team: "red" });
  }
  // A protected southern route with turns and two exits into the objective area.
  route(
    [
      { x: 45, z: 38 },
      { x: 36, z: 38 },
      { x: 36, z: 34 },
      { x: 28, z: 34 },
      { x: 28, z: 32 },
      { x: 17, z: 32 },
    ],
    "red",
  );
  terrain.ramps.push({ x: 12.5, z: 32, w: 9, d: 3, low: 0, high: bankHeight, direction: -1 });
  // Forward sap trenches turn around woodland islands; separated exits avoid
  // turning the woods into a single long shooting corridor.
  route(
    [
      { x: 43, z: -32 },
      { x: 33, z: -32 },
      { x: 33, z: -25 },
      { x: 29, z: -25 },
      { x: 29, z: -19 },
    ],
    "red",
  );
  terrain.ramps.push({ x: 24.5, z: -19, w: 9, d: 3, low: 0, high: bankHeight, direction: -1 });
  route(
    [
      { x: 45, z: 40 },
      { x: 35, z: 40 },
      { x: 35, z: 47 },
      { x: 27, z: 47 },
      { x: 27, z: 41 },
    ],
    "red",
  );
  terrain.ramps.push({ x: 22.5, z: 41, w: 9, d: 3, low: 0, high: bankHeight, direction: -1 });
  // Shift the old home halves as intact trench systems, then excavate the new
  // central relay position. Bake the shared height field after all authoring.
  yield "map";
  for (const r of [...terrain.rectangles, ...terrain.ramps, ...terrain.shelterBays!]) r.x = verdunFlankX(r.x);
  yield "map";
  for (const line of terrain.trenchLines!) for (const section of line.sections) section.x = verdunFlankX(section.x);
  yield "map";
  for (const r of terrain.communicationRoutes!) {
    const points = r.points.map((p) => ({ ...p, x: verdunFlankX(p.x) }));
    r.points = points;
    r.entrance = points[0];
  }
  dig(0, 0, 14, 12, 1.5);
  yield "map";
  for (const side of [-1, 1] as const)
    for (const end of [-1, 1]) {
      const z = end < 0 && side > 0 ? -10 : end * 9;
      const points = [
        { x: side * 6, z: end * 3 },
        { x: side * 10, z: end * 3 },
        { x: side * 10, z },
        { x: side * 15, z },
      ];
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i];
        dig((a.x + b.x) / 2, (a.z + b.z) / 2, Math.abs(a.x - b.x) + 2, Math.abs(a.z - b.z) + 2, 1.5);
      }
      terrain.branchRoutes!.push({ team: side < 0 ? "blue" : "red", entrance: points[0], points });
      terrain.ramps.push({ x: side * 18, z, w: 6, d: 3, low: 1.5, high: bankHeight, direction: side });
    }
  yield "map";
  for (const r of terrain.rectangles)
    for (let row = 0; row < depth; row++)
      for (let col = 0; col < width; col++)
        if (Math.abs(col + 0.5 - width / 2 - r.x) < r.w / 2 && Math.abs(row + 0.5 - depth / 2 - r.z) < r.d / 2)
          heights[row * width + col] = r.h;
  // The Souville and Fleury ridges, the Hardaumont spur and the Ravin de la
  // Dame (src/verdun-relief.ts), under everything authored above.
  yield "map";
  terrain.hill = buildVerdunHill(width, depth);

  const verdunMap: MapDefinition = {
    id: "verdun",
    name: "Verdun sector",
    width,
    depth,
    navSpacing: 4,
    scoring: "domination",
    playArea: { width: playWidth, depth: playDepth },
    boundary: { warningTicks: 5 * 30, wireDepth: 3, gaps: [{ ...gateGround, x: souvilleGate.x }] },
    backdrop: true,
    navigationPoints: [],
    spawn: { blue: { x: -93 - verdunRear, z: 0 }, red: { x: 93 + verdunRear, z: 0 } },
    boxes,
    vegetation,
    terrain,
    woodland: verdunWoodland,
    // Domination and capture the flag: seven flags end to end, from the glacis
    // of Fort Souville in the French rear to Caillette Wood in the German.
    sectors: [
      flag("souville", "A", "blue"),
      flag("fleury", "B", "blue"),
      flag("chapitre", "C", "blue"),
      flag("thiaumont", "D"),
      flag("dame", "E", "red"),
      flag("hardaumont", "F", "red"),
      flag("caillette", "G", "red"),
    ],
    // Soldiers come back 17 m behind each forward flag their side still holds.
    // From the rear alone they walked about 230 m between lives, 50 s before
    // they met anyone (map review, 2026-12-22).
    deployments: [
      { sector: "B", x: -62, z: 25 },
      { sector: "C", x: -60, z: -31 },
      { sector: "E", x: 62, z: -17 },
      { sector: "F", x: 66, z: 29 },
    ],
    landmarks: allSites.map((l) => ({ ...l })),
  };
  const add = (id: string, x: number, z: number, w: number, d: number, h: number, kind: Box["kind"] = "masonry") => {
    const b: Box = { id, x, z, w, d, h, kind };
    boxes.push(b);
    return b;
  };
  // Open tops and broken ends permit entry from several directions.
  yield "map";
  for (const flag of allSites.filter((s) => s.id !== "C")) {
    const heavy = flag.id === "E" || flag.id === "K";
    add(`${flag.id}-west`, flag.x - 5, flag.z - 1, 0.65, 5, heavy ? 2 : 1.2, heavy ? "concrete" : "masonry");
    add(`${flag.id}-north`, flag.x - 1.5, flag.z - 5, 7, 0.65, heavy ? 1.5 : 1);
    // Hardaumont Work's stops short of the trench that runs in south of it.
    const cut = flag.id === "E" ? 2 : 0;
    add(`${flag.id}-east`, flag.x + 5, flag.z + 2 - cut / 2, 0.65, 5 - cut, 1.1, "sandbag");
    for (const [i, dx, dz] of [
      [0, -4, 4],
      [1, 3, -3],
      [2, 5, 5],
    ]) {
      // Keep the gun-pit sap's new walk-out clear of the old rubble pile.
      const shifted = flag.id === "D" && i === 1;
      add(`${flag.id}-rubble-${i}`, flag.x + (shifted ? 10 : dx), flag.z + (shifted ? 5 : dz), 1.7, 1.1, 0.55, "rubble");
    }
  }
  // A ruined signal post, not an intact elevated strongpoint. The central three
  // meters stay clear; low equipment/roof pieces sit around the capture space.
  const relay = (id: string, x: number, z: number, w: number, d: number, h: number, kind: Box["kind"] = "wood") => {
    const b = add(`relay-${id}`, x, z, w, d, h, kind);
    b.landmark = "C";
    return b;
  };
  relay("mast", -4.7, -4.4, 0.42, 0.42, 4.3).farmProp = "relayMast";
  relay("fallen-crossbar", 5.6, 6.8, 4.5, 0.35, 0.28);
  relay("roof-west", -1.9, -4.3, 0.35, 1.5, 0.45);
  relay("roof-east", 1.9, -4.3, 0.35, 1.5, 0.45);
  const roof = relay("collapsed-roof", 0, -4.3, 4.4, 1.6, 0.3);
  roof.baseY = 0.45;
  roof.supports = ["relay-roof-west", "relay-roof-east"];
  relay("radio", 3.8, -4.1, 1.1, 0.65, 0.65).farmProp = "radio";
  relay("ammo", -4.5, 1.4, 0.9, 0.7, 0.55).farmProp = "crate";
  relay("crate", 4.5, 1.1, 0.8, 0.6, 0.45).farmProp = "crate";
  relay("bags-west", -5, 0, 0.6, 2, 0.75, "sandbag");
  relay("bags-east", 5, 0, 0.6, 2, 0.75, "sandbag");
  relay("bags-south-west", -2.5, 4.7, 3, 0.65, 0.7, "sandbag");
  relay("bags-south-east", 3.3, 4.8, 2.1, 0.65, 0.65, "sandbag");
  yield "map";
  for (const side of [-1, 1]) for (const z of [-14, 14]) add(`relay-approach-${side}-${z}`, side * 29, z, 2.7, 0.6, 0.7, "log");
  // Low broken cover anchors the exposed central route between the tree belts.
  yield "map";
  for (let i = 0; i < 12; i++) {
    const x = verdunFlankX(-33 + (i % 6) * 12),
      z = -5 + Math.floor(i / 6) * 14 + (i % 2) * 3;
    if (allSites.some((f) => Math.hypot(x - f.x, z - f.z) < 7)) continue;
    add(`verdun-central-${i}`, x, z, 2.3, 0.8, 0.75, i % 3 ? "sandbag" : "log");
  }
  yield "map";
  for (let i = 0; i < 17; i++)
    terrain.shellScars!.push({
      x: verdunFlankX(-31 + (i % 6) * 12 + (i % 2) * 2),
      z: -23 + Math.floor(i / 6) * 19,
      radiusX: 2.6 + (i % 3) * 0.5,
      radiusZ: 2.3 + (i % 4) * 0.3,
      depth: 0.65 + (i % 3) * 0.18,
      rotation: i * 0.7,
      irregularity: 0.13,
      phase: i * 1.4,
    });
  yield "map";
  for (const [x, z] of [
    [-24, -3],
    [24, 3],
    [-23, 21],
    [24, -23],
    [0, -21],
    [3, 22],
  ])
    terrain.shellScars!.push({ x, z, radiusX: 3.2, radiusZ: 2.8, depth: 0.7, rotation: x * 0.1, irregularity: 0.15, phase: z });
  // The ground each flag site's landmark will stand on (src/verdun-landmarks.ts):
  // no later crater cuts into it.
  yield "map";
  const landmarkGround = verdunLandmarkClearings(verdunMap, allSites);
  const onLandmark = (x: number, z: number, r: number) => landmarkGround.some((g) => rectGap(g, { x, z }) < r + 1.2);
  // By June 1916 the ground between the lines was a field of overlapping craters.
  // More shell holes go only where no tree can grow (outside every belt and grove)
  // and clear of flags, cover, trenches and the wire, so the woods, routes and
  // objectives are unchanged; the woods themselves are stripped in buildVerdunForest.
  {
    const clear = (x: number, z: number, r: number) => {
      for (let a = 0; a < 12; a++)
        for (const f of [0, 0.5, 1]) {
          const px = x + Math.cos((a * Math.PI) / 6) * (r + 1.5) * f,
            pz = z + Math.sin((a * Math.PI) / 6) * (r + 1.5) * f;
          if (woodlandDensity(verdunWoodland, px, pz) > 0) return false;
        }
      if (allSites.some((f) => Math.hypot(f.x - x, f.z - z) < r + 8)) return false;
      if (onLandmark(x, z, r)) return false;
      if (boxes.some((b) => Math.abs(b.x - x) < b.w / 2 + r + 1.5 && Math.abs(b.z - z) < b.d / 2 + r + 1.5)) return false;
      if ([...terrain.rectangles, ...terrain.ramps].some((q) => Math.abs(q.x - x) < q.w / 2 + r + 3 && Math.abs(q.z - z) < q.d / 2 + r + 3))
        return false;
      return terrain.shellScars!.every((s) => Math.hypot(s.x - x, s.z - z) > Math.max(s.radiusX, s.radiusZ) + r - 0.8);
    };
    let n = 0;
    for (let i = 0; i < 400 && n < 24; i++) {
      // A fixed scatter, independent of the battle's random seed.
      const x = Math.round((((i * 0.618034) % 1) - 0.5) * 104),
        z = Math.round((((i * 0.754877) % 1) - 0.5) * 116);
      const r = 2.4 + (i % 4) * 0.45;
      if (!clear(x, z, r)) continue;
      terrain.shellScars!.push({
        x,
        z,
        radiusX: r,
        radiusZ: r * (0.82 + (i % 3) * 0.08),
        depth: 0.55 + (i % 3) * 0.15,
        rotation: i * 0.9,
        irregularity: 0.16,
        phase: i * 1.7,
      });
      n++;
    }
    // Then the drumfire itself: shell holes on shell holes, thickest in the
    // middle of no man's land and thinning toward each line. These may cut into
    // older scars (only no two share a centre) and into the thin edges of the
    // woods, but still keep off flags, cover, trenches and the wire.
    const overlapping = (x: number, z: number, r: number) => {
      if (Math.abs(x) > 50 || Math.abs(z) > 56) return false;
      for (let a = 0; a < 8; a++) {
        const px = x + Math.cos((a * Math.PI) / 4) * r,
          pz = z + Math.sin((a * Math.PI) / 4) * r;
        if (woodlandDensity(verdunWoodland, px, pz) >= 0.25) return false;
      }
      if (allSites.some((f) => Math.hypot(f.x - x, f.z - z) < r + 8)) return false;
      if (onLandmark(x, z, r)) return false;
      if (boxes.some((b) => Math.abs(b.x - x) < b.w / 2 + r + 1.2 && Math.abs(b.z - z) < b.d / 2 + r + 1.2)) return false;
      if ([...terrain.rectangles, ...terrain.ramps].some((q) => Math.abs(q.x - x) < q.w / 2 + r + 3 && Math.abs(q.z - z) < q.d / 2 + r + 3))
        return false;
      return terrain.shellScars!.every((s) => Math.hypot(s.x - x, s.z - z) > Math.max(s.radiusX, s.radiusZ) * 0.6 + r * 0.6);
    };
    let drum = 0;
    for (let i = 0; i < 1600 && drum < verdunCraterRules.drumfire; i++) {
      const u = (i * 0.56984) % 1,
        v = (i * 0.236068 + 0.31) % 1,
        keep = (i * 0.414214 + 0.17) % 1;
      const x = (u - 0.5) * 100,
        z = (v - 0.5) * 112;
      if (keep > Math.exp(-Math.abs(x) / 30)) continue;
      const r = 1.7 + (i % 5) * 0.4;
      if (!overlapping(x, z, r)) continue;
      terrain.shellScars!.push({
        x,
        z,
        radiusX: r,
        radiusZ: r * (0.8 + (i % 4) * 0.06),
        depth: 0.4 + (i % 3) * 0.14,
        rotation: i * 1.3,
        irregularity: 0.2,
        phase: i * 2.3,
      });
      drum++;
    }
  }
  yield "map";
  terrain.banks = buildTrenchBanks(verdunMap);
  yield "map";
  terrain.elevation = buildTrenchElevation(verdunMap);
  // Every shell scar between the front lines is a real bowl, so the water that
  // stands in them pools below the rim (the cuts fade out short of the wire).
  yield "map";
  terrain.relief = buildTrenchRelief(verdunMap, terrain.shellScars!, 56);
  yield "map";
  for (const b of [...boxes, ...vegetation]) b.baseY = groundHeight(b.x, b.z, verdunMap) - 0.03 + (b.baseY ?? 0);
  yield "map";
  const forest = buildVerdunForest(verdunMap);
  vegetation.push(...forest.filter((b) => b.kind === "tree" || b.kind === "brush"));
  boxes.push(...forest.filter((b) => b.kind !== "tree" && b.kind !== "brush"));
  // One landmark at every flag site, laid after the woods and before the
  // Fleury ruins (which then keep clear of the church tower).
  yield "map";
  const verdunLandmarkBoxes = (() => {
    const { boxes: placed, missing } = buildVerdunLandmarks(verdunMap, allSites, vegetation);
    if (missing.length) throw Error(`Verdun landmarks found no room at ${missing.join(", ")}`);
    boxes.push(...placed);
    return placed;
  })();
  // The magazine's great moment (src/moments.ts): a charge at its door, or shells
  // through its roof, and it goes up with the wood round it.
  {
    const vault = verdunLandmarkBoxes.find((b) => b.id === "verdun-landmark-magazine-earth")!;
    Object.assign(
      verdunMap,
      mineMoment(verdunMap, vault, {
        id: "powder-magazine",
        by: "either",
        charge: { x: vault.x, z: vault.z - vault.d / 2 - 2 },
        opens: 60,
        strength: 420,
        pieces: "verdun-landmark-magazine-",
        fells: 36,
        words: {
          name: "THE POWDER MAGAZINE",
          light: "BLOW THE MAGAZINE",
          under: "ON THE MAGAZINE",
          done: "THE POWDER MAGAZINE HAS GONE UP",
          weapon: "Powder magazine",
        },
      }),
    );
  }
  // Fleury itself (laid out after the woods, clear of every trunk): by June 1916 the village was a field of brick and stone with
  // only knee-high wall stumps tracing where its houses stood along the street.
  // Each plot keeps a few broken stretches of its outline (low enough to vault,
  // high enough to crouch behind) and a heap where the house came down; a well
  // ring stands at the old crossroads. Nothing goes within 8 m of the flag, near
  // a sap, ramp, trench or shell scar, or on other cover, so every approach stays open.
  yield "map";
  const fleuryRuins = (() => {
    const flag = verdunSites.fleury,
      placed: Box[] = [];
    const hash = (n: number) => {
      const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    const free = (x: number, z: number, w: number, d: number) => {
      if (Math.hypot(x - flag.x, z - flag.z) < 8 + Math.max(w, d) / 2) return false;
      if (terrain.shellScars!.some((c) => Math.hypot(c.x - x, c.z - z) < Math.min(c.radiusX, c.radiusZ) * 0.8 + Math.max(w, d) / 4))
        return false;
      if (
        [...terrain.rectangles, ...terrain.ramps].some(
          (q) => Math.abs(q.x - x) < (q.w + w) / 2 + 2.5 && Math.abs(q.z - z) < (q.d + d) / 2 + 2.5,
        )
      )
        return false;
      // Clear of trunks and brush alike, so rebuilding the woods round the ruins lays them out the same.
      if (vegetation.some((t) => Math.abs(t.x - x) < (t.w + w) / 2 + 1 && Math.abs(t.z - z) < (t.d + d) / 2 + 1)) return false;
      return boxes.every((b) => Math.abs(b.x - x) >= (b.w + w) / 2 + 1.2 || Math.abs(b.z - z) >= (b.d + d) / 2 + 1.2 || placed.includes(b));
    };
    const piece = (id: string, x: number, z: number, w: number, d: number, h: number, kind: Box["kind"]) => {
      if (!free(x, z, w, d)) return;
      const b = add(`fleury-${id}`, x, z, w, d, h, kind);
      b.landmark = "A";
      placed.push(b);
      // Laid after the woods (so the forest's own layout is unchanged), on the
      // ground as it lies; the lowest corner keeps the stump from floating.
      b.baseY =
        Math.min(...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => groundHeight(x + (sx * w) / 2, z + (sz * d) / 2, verdunMap)))) - 0.05;
    };
    // Plots on both sides of the street (east-west through the flag) and of the
    // lane that crossed it, each about 6 m by 5 m.
    let plot = 0;
    for (const row of [-2, -1, 1, 2])
      for (const dx of [-11, -4, 3, 10, 17, 24]) {
        const cx = flag.x + dx + (hash(plot) - 0.5) * 1.5,
          cz = flag.z + Math.sign(row) * (Math.abs(row) * 6.5 + 1 + hash(plot + 9) * 1.5),
          w = 5.4 + hash(plot + 3) * 1.4,
          d = 4.4 + hash(plot + 5) * 1.2;
        // Four walls in two stretches each; about a third of them are gone.
        const walls: [number, number, number, number][] = [
          [cx - w / 4, cz - d / 2, w / 2, 0.5],
          [cx + w / 4, cz - d / 2, w / 2, 0.5],
          [cx - w / 4, cz + d / 2, w / 2, 0.5],
          [cx + w / 4, cz + d / 2, w / 2, 0.5],
          [cx - w / 2, cz - d / 4, 0.5, d / 2],
          [cx - w / 2, cz + d / 4, 0.5, d / 2],
          [cx + w / 2, cz - d / 4, 0.5, d / 2],
          [cx + w / 2, cz + d / 4, 0.5, d / 2],
        ];
        walls.forEach(([x, z, ww, dd], i) => {
          const roll = hash(plot * 11 + i);
          if (roll < 0.34) return;
          // Broken ends: each stretch keeps 60-100% of its length.
          const keep = 0.6 + hash(plot * 13 + i) * 0.4;
          piece(`plot-${plot}-wall-${i}`, x, z, ww > dd ? ww * keep : ww, dd > ww ? dd * keep : dd, 0.4 + roll * 0.5, "masonry");
        });
        piece(
          `plot-${plot}-heap`,
          cx + (hash(plot + 21) - 0.5) * 2,
          cz + (hash(plot + 23) - 0.5) * 1.5,
          1.8 + hash(plot + 25),
          1.3 + hash(plot + 27) * 0.8,
          0.5 + hash(plot + 29) * 0.35,
          "rubble",
        );
        plot++;
      }
    // The well at the crossroads east of the flag: a low ring of stone.
    const well = { x: flag.x + 11, z: flag.z - 1 };
    for (const [i, ox, oz, w, d] of [
      [0, 0, -0.75, 1.6, 0.3],
      [1, 0, 0.75, 1.6, 0.3],
      [2, -0.75, 0, 0.3, 1.2],
      [3, 0.75, 0, 0.3, 1.2],
    ] as const)
      piece(`well-${i}`, well.x + ox, well.z + oz, w, d, 0.75, "masonry");
    return placed;
  })();
  yield "map";
  for (const line of terrain.trenchLines!)
    for (const s of line.sections)
      for (const side of [-1, 1])
        for (let z = s.z - s.length / 2 + 1; z < s.z + s.length / 2; z += 2) {
          const x = s.x + side * 1.15;
          if (
            groundHeight(x + side * 0.25, z, verdunMap) - hillHeight(x + side * 0.25, z, verdunMap) > 0.3 &&
            groundHeight(x - side * 0.35, z, verdunMap) - hillHeight(x - side * 0.35, z, verdunMap) < 0.1
          )
            terrain.lining.push({ x, z, w: 0.12, d: 1.8 });
        }

  // Wire belts about 5 m in front of each front line, in 4 m segments that only
  // the enemy is slowed by. A segment is left out wherever a dug sap, route,
  // ramp or trench comes within 2 m, a trunk or cover stands on its wire, or a
  // flag is close, so every exit and track stays open. The wire follows the
  // rolling ground; only trench floors and deep scars are refused.
  const wireBelts: WireSegment[] = [];
  const near = (b: { x: number; z: number; w: number; d: number }, x: number, z: number, w: number, d: number, margin: number) =>
    Math.abs(b.x - x) < (b.w + w) / 2 + margin && Math.abs(b.z - z) < (b.d + d) / 2 + margin;
  yield "map";
  for (const line of terrain.trenchLines!) {
    if (line.role !== "front") continue;
    const side = line.team === "blue" ? -1 : 1;
    for (const s of line.sections) {
      const x = s.x - side * 6;
      for (let z = s.z - s.length / 2 + 2; z <= s.z + s.length / 2 - 2; z += 4) {
        if ([...terrain.rectangles, ...terrain.ramps].some((r) => near(r, x, z, 3, 4, 2))) continue;
        // The two picket rows and the coil between them, 1 m apart.
        if (
          [...boxes, ...vegetation].some(
            (b) =>
              b.kind !== "brush" && Math.abs(b.z - z) < 2 + b.d / 2 && [-1, 0, 1].some((row) => Math.abs(b.x - (x + row)) < b.w / 2 + 0.35),
          )
        )
          continue;
        if (allSites.some((f) => Math.hypot(f.x - x, f.z - z) < 9)) continue;
        let lowest = Infinity;
        for (let dx = -2; dx <= 2; dx += 1)
          for (let dz = -2.5; dz <= 2.5; dz += 1)
            lowest = Math.min(lowest, groundHeight(x + dx, z + dz, verdunMap) - hillHeight(x + dx, z + dz, verdunMap));
        // And none across a ravine, which is the way round (coveredWays).
        if (lowest < bankHeight - 1.2 || groundHeight(x, z, verdunMap) < bankHeight - 1.2) continue;
        wireBelts.push({ id: `belt-${line.team}-${Math.round(s.x)}-${z}`, team: line.team, x, z, w: 3, d: 4 });
      }
    }
  }
  verdunMap.wireBelts = wireBelts;
  // The 42 cm howitzer (src/siege-guns.ts), in the clearing behind the German
  // lines: M-Gerät batteries shelled Souville from these woods that June.
  verdunMap.siegeGuns = [{ model: "howitzer-42cm", x: 94, z: 4, facing: -1, first: 11, every: 47 }];
  boxes.push(...siegeGunBoxes(verdunMap.siegeGuns, verdunMap));
  seatCover(verdunMap);
  boxes.push(...gateBoxes((x, z) => groundHeight(x, z, verdunMap)));
  // Water stands in the shell scars, and the debris of earlier fighting lies
  // across the whole field between the front lines.
  verdunMap.noMansLand = { width: 112, scarPonds: true };

  // Fine local waypoints connect narrow ruin entrances to the coarse field graph.
  yield "map";
  for (const flag of allSites)
    for (let x = -8; x <= 8; x += 2) for (let z = -8; z <= 8; z += 2) verdunMap.navigationPoints!.push({ x: flag.x + x, z: flag.z + z });

  yield "map";
  for (const r of terrain.branchRoutes!) for (const point of r.points) verdunMap.navigationPoints!.push({ ...point });
  yield "map";
  for (const r of terrain.ramps.filter((r) => r.low === 1.5))
    for (const x of [r.x - r.w / 2, r.x, r.x + r.w / 2]) verdunMap.navigationPoints!.push({ x, z: r.z });
  return { verdunMap, verdunLandmarkBoxes, fleuryRuins };
});
export const verdunMap: MapDefinition = lazyMap({ id: "verdun", name: "Verdun sector" }, function* () {
  return (yield* verdun()).verdunMap;
});
// One landmark at every flag site.
export const verdunLandmarkBoxes = () => finish(verdun()).verdunLandmarkBoxes;
// Fleury's wall stumps and rubble heaps.
export const fleuryRuins = () => finish(verdun()).fleuryRuins;

// Verdun as it opens by default: attack and defend (?mode=domination for the
// seven flags end to end, ?mode=ctf for the raids). Fleury, 23 June 1916:
// Germany comes out of its trenches after a drumfire of phosgene and high
// explosive and fights west through the whole wood in four phases (Cody,
// 2026-12-23): the French forward positions at the Thiaumont work and the
// Quatre Cheminées shelter; the village of Fleury and the Poudrière magazine
// in front of the French trenches; the living wood behind them, at Chapitre
// Wood and the Sainte-Fine crossroads; then, alone, the glacis under the gate
// of Fort Souville. With all three flags of the village line open together,
// 9 of 12 bot matches ended there and never saw the fort. Germany forms up
// in its support trench and may file up to the front trench before the
// whistle; as each phase falls it comes up into the ground just won and France
// falls back behind the next.
export const verdunOffensiveMap: MapDefinition = lazyMap({ id: "verdun", name: "Verdun sector" }, function* () {
  yield* mapWork(verdunMap);
  return {
    ...verdunMap,
    // The northern one ends in the wood; from there it is a few paces to the side of the chapel.
    coveredWays: [[...verdunRelief.ravine.points, { x: -116, z: -8 }], verdunRelief.southRavine.points],
    // The attack moves the spawns with the front instead.
    deployments: undefined,
    sectors: [
      flag("thiaumont", "A", "blue"),
      flag("cheminees", "B", "blue"),
      flag("fleury", "C", "blue"),
      flag("poudriere", "D", "blue"),
      flag("chapitreRear", "E", "blue"),
      flag("steFine", "F", "blue"),
      flag("souville", "G", "blue"),
    ],
    offensive: {
      attacker: "red",
      goRound: 3,
      // 40 rather than 50 (Cody, 2026-12-23): in bot matches a man near an open
      // flag had about a quarter fewer enemies with a line on him (docs/MATCH_ANALYTICS.md).
      teamSize: 40,
      lull: true,
      jobPlaces: verdunPlaces,
      guns: { red: { x: 94, z: 7.2, gun: 0 } },
      phases: [
        { flags: ["A", "B"], spawn: { red: { x: 50, z: 0 }, blue: { x: -120, z: 0 } } },
        { flags: ["C", "D"], spawn: { red: { x: -14, z: 0 }, blue: { x: -140, z: 0 } } },
        { flags: ["E", "F"], spawn: { red: { x: -70, z: 0 }, blue: { x: -145, z: 0 } } },
        { flags: ["G"], spawn: { red: { x: -102, z: 0 }, blue: { x: -145, z: 0 } } },
      ],
      // With everyone back in 5 s these won 0 of 4 bot matches at 40 a side, and
      // 2 of 4 once the attack went over in waves (2026-12-24).
      pool: { perSoldier: 5.5, perPhase: 3 },
      clock: { start: 480, perPhase: 25 },
      captureTicks: 10 * 30,
      waves: true,
      // Four men in a line, Germany coming up close behind and a flag falling in 10 s, since the
      // whole attack has some ten minutes (src/battle-length.ts). With the ravines to go round by
      // it won 5 of 8 bot battles so, and 7 or 8 of 8 with the French coming back south of the
      // last wood, as they did before (2027-01-02).
      stand: 4,
      zeroHour: { bombardSeconds: 25, creep: { liftMetres: 8, liftSeconds: 3 } },
      // Domination and capture the flag play the seven flags end to end.
      even: () => verdunMap,
    },
  };
});
