// Writes src/fronts-geography.ts: the coastlines, rivers and borders drawn on
// the landing page's map of the fronts (src/fronts-map.ts), projected into the
// map's own SVG units. Run once; the output is committed.
//
//   node tools/fronts-geography.mjs <natural-earth-geojson-folder>
//
// The folder holds Natural Earth (public domain) GeoJSON files, from
// https://github.com/nvkelso/natural-earth-vector/tree/master/geojson :
// ne_50m_land, ne_10m_land, ne_10m_rivers_lake_centerlines,
// ne_10m_admin_0_boundary_lines_land.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const folder = process.argv[2];
if (!folder) throw Error("usage: node tools/fronts-geography.mjs <natural-earth-geojson-folder>");
const read = (name) => JSON.parse(readFileSync(join(folder, `${name}.geojson`), "utf8"));

// The Western Front sheet: equirectangular, squeezed by cos(49.5°).
const west = { lon0: -2.4, lon1: 8.0, lat0: 52.3, lat1: 47.2, width: 1000 };
// The Dardanelles inset, drawn in its own frame.
const east = { lon0: 25.95, lon1: 26.75, lat0: 40.5, lat1: 39.95, width: 260 };
for (const sheet of [west, east]) {
  sheet.squeeze = Math.cos((((sheet.lat0 + sheet.lat1) / 2) * Math.PI) / 180);
  sheet.scale = sheet.width / ((sheet.lon1 - sheet.lon0) * sheet.squeeze);
  sheet.height = Math.round((sheet.lat0 - sheet.lat1) * sheet.scale);
}
const project = (sheet, [lon, lat]) => [(lon - sheet.lon0) * sheet.squeeze * sheet.scale, (sheet.lat0 - lat) * sheet.scale];

// Sutherland-Hodgman, against a rectangle a little larger than the sheet.
function clipRing(ring, x0, y0, x1, y1) {
  const edges = [
    [
      (p) => p[0] >= x0,
      (a, b) => {
        const t = (x0 - a[0]) / (b[0] - a[0]);
        return [x0, a[1] + t * (b[1] - a[1])];
      },
    ],
    [
      (p) => p[0] <= x1,
      (a, b) => {
        const t = (x1 - a[0]) / (b[0] - a[0]);
        return [x1, a[1] + t * (b[1] - a[1])];
      },
    ],
    [
      (p) => p[1] >= y0,
      (a, b) => {
        const t = (y0 - a[1]) / (b[1] - a[1]);
        return [a[0] + t * (b[0] - a[0]), y0];
      },
    ],
    [
      (p) => p[1] <= y1,
      (a, b) => {
        const t = (y1 - a[1]) / (b[1] - a[1]);
        return [a[0] + t * (b[0] - a[0]), y1];
      },
    ],
  ];
  let out = ring;
  for (const [inside, cut] of edges) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const a = input[i],
        b = input[(i + 1) % input.length];
      if (inside(b)) {
        if (!inside(a)) out.push(cut(a, b));
        out.push(b);
      } else if (inside(a)) out.push(cut(a, b));
    }
    if (!out.length) break;
  }
  return out;
}
// Douglas-Peucker on an open line.
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a],
      [bx, by] = points[b];
    const dx = bx - ax,
      dy = by - ay,
      length = Math.hypot(dx, dy) || 1;
    let far = -1,
      worst = tolerance;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((points[i][0] - ax) * dy - (points[i][1] - ay) * dx) / length;
      if (d > worst) {
        worst = d;
        far = i;
      }
    }
    if (far >= 0) {
      keep[far] = 1;
      stack.push([a, far], [far, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}
const number = (n) => (Math.round(n * 10) / 10).toString();
const pathOf = (lines, closed) =>
  lines.map((line) => `M${line.map((p) => `${number(p[0])} ${number(p[1])}`).join("L")}${closed ? "Z" : ""}`).join("");
const lineStrings = (geometry) =>
  geometry.type === "LineString"
    ? [geometry.coordinates]
    : geometry.type === "MultiLineString"
      ? geometry.coordinates
      : geometry.type === "Polygon"
        ? geometry.coordinates
        : geometry.coordinates.flat();

function land(sheet, source, tolerance, minArea) {
  const pad = 20,
    rings = [];
  for (const feature of read(source).features) {
    for (const ring of lineStrings(feature.geometry)) {
      const lons = ring.map((p) => p[0]),
        lats = ring.map((p) => p[1]);
      if (
        Math.max(...lons) < sheet.lon0 - 1 ||
        Math.min(...lons) > sheet.lon1 + 1 ||
        Math.max(...lats) < sheet.lat1 - 1 ||
        Math.min(...lats) > sheet.lat0 + 1
      )
        continue;
      const clipped = clipRing(
        ring.map((p) => project(sheet, p)),
        -pad,
        -pad,
        sheet.width + pad,
        sheet.height + pad,
      );
      if (clipped.length < 3) continue;
      let area = 0;
      for (let i = 0; i < clipped.length; i++) {
        const a = clipped[i],
          b = clipped[(i + 1) % clipped.length];
        area += a[0] * b[1] - b[0] * a[1];
      }
      if (Math.abs(area) / 2 < minArea) continue;
      // A closed ring simplifies as two open halves, split at its far point.
      let far = 0,
        best = -1;
      for (let i = 1; i < clipped.length; i++) {
        const d = Math.hypot(clipped[i][0] - clipped[0][0], clipped[i][1] - clipped[0][1]);
        if (d > best) {
          best = d;
          far = i;
        }
      }
      const ring2 = [
        ...simplify(clipped.slice(0, far + 1), tolerance),
        ...simplify([...clipped.slice(far), clipped[0]], tolerance).slice(1, -1),
      ];
      if (ring2.length >= 3) rings.push(ring2);
    }
  }
  return pathOf(rings, true);
}
function lines(sheet, source, keep, tolerance) {
  const out = [];
  for (const feature of read(source).features) {
    if (!keep(feature.properties)) continue;
    for (const line of lineStrings(feature.geometry)) {
      // Split where the line leaves the sheet.
      let run = [];
      for (const point of line) {
        const [x, y] = project(sheet, point);
        if (x < -10 || y < -10 || x > sheet.width + 10 || y > sheet.height + 10) {
          if (run.length > 1) out.push(run);
          run = [];
          continue;
        }
        run.push([x, y]);
      }
      if (run.length > 1) out.push(run);
    }
  }
  return pathOf(
    out.map((line) => simplify(line, tolerance)).filter((line) => line.length > 1),
    false,
  );
}

const riverNames = new Set([
  "Seine",
  "Marne",
  "Maas",
  "Mosel",
  "Rhine",
  "Rhin",
  "Nederrijn",
  "Waal",
  "Thames",
  "Schelde",
  "Loire",
  "Main",
  "Severn",
  "Lek",
]);
// The 1871-1918 Franco-German border along the Vosges, which modern data
// does not have (Alsace-Lorraine was German until 1918). Lon/lat, north to south.
const vosges = [
  [5.97, 49.47],
  [5.99, 49.3],
  [6.0, 49.1],
  [6.03, 48.98],
  [6.23, 48.9],
  [6.42, 48.83],
  [6.62, 48.72],
  [6.81, 48.64],
  [7.02, 48.58],
  [7.17, 48.51],
  [7.11, 48.35],
  [7.1, 48.17],
  [7.02, 48.06],
  [6.92, 47.93],
  [6.84, 47.82],
  [6.97, 47.68],
  [7.02, 47.55],
  [7.0, 47.5],
];

const westLand = land(west, "ne_50m_land", 0.6, 4);
const rivers = lines(west, "ne_10m_rivers_lake_centerlines", (p) => riverNames.has(p.name), 0.8);
const borders =
  lines(
    west,
    "ne_10m_admin_0_boundary_lines_land",
    (p) => {
      const pair = [p.ADM0_LEFT, p.ADM0_RIGHT].sort().join("|");
      // Today's France-Germany line runs down the Rhine; 1914's ran along the Vosges.
      return pair !== "France|Germany";
    },
    0.8,
  ) + pathOf([vosges.map((p) => project(west, p))], false);
const eastLand = land(east, "ne_10m_land", 0.5, 2);

const file = `// Generated by tools/fronts-geography.mjs from Natural Earth (public domain).
// Do not edit by hand: change the tool and run it again.

export interface FrontsSheet { lon0: number; lat0: number; squeeze: number; scale: number; width: number; height: number }
export const westSheet: FrontsSheet = ${JSON.stringify({ lon0: west.lon0, lat0: west.lat0, squeeze: +west.squeeze.toFixed(6), scale: +west.scale.toFixed(4), width: west.width, height: west.height })};
export const eastSheet: FrontsSheet = ${JSON.stringify({ lon0: east.lon0, lat0: east.lat0, squeeze: +east.squeeze.toFixed(6), scale: +east.scale.toFixed(4), width: east.width, height: east.height })};
export const westLand = "${westLand}";
export const westRivers = "${rivers}";
export const westBorders = "${borders}";
export const eastLand = "${eastLand}";
`;
writeFileSync("src/fronts-geography.ts", file);
console.log(
  `src/fronts-geography.ts: ${(file.length / 1024).toFixed(1)} KB, west ${west.width}x${west.height}, east ${east.width}x${east.height}`,
);
