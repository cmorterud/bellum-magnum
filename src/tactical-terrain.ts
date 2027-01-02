import { coastDistance, groundHeight, hillHeight, playArea, terrainResolution, type MapDefinition } from "./map";
import { type TerrainArea, terrainChangesSince } from "./terrain-changes";
import { roofArea, type FortLevel, type FortRect } from "./fort-plan";
import { breachRamp } from "./fort-breach";
import { breachOpen } from "./fort-lamps";
import { hullRadius } from "./zeppelin-map";
import type { Team } from "./sim-types";
import { runtimeSource } from "./destruction";
import type { Work } from "./engine/sliced-work";
import { shownTeam } from "./team-colors";

// Sample real, excavated terrain only when its revision changes. No actor data.
export function tacticalRelief(map: MapDefinition, size = 256) {
  const raster = blankRelief(map, size);
  paintRelief(map, raster, 0, raster.width - 1, 0, raster.height - 1);
  return raster;
}
type Relief = ReturnType<typeof blankRelief>;
function blankRelief(map: MapDefinition, size: number) {
  const area = playArea(map),
    width = size,
    height = Math.round((size * area.depth) / area.width);
  return { width, height, pixels: new Uint8ClampedArray(width * height * 4) };
}

// Paints the texels from column x0 to x1 and row z0 to z1, inclusive.
function paintRelief(map: MapDefinition, raster: Relief, x0: number, x1: number, z0: number, z1: number) {
  const area = playArea(map),
    { width, height, pixels } = raster;
  // Texels are written one channel at a time: a temporary array per texel
  // (tens of thousands per redraw) fed garbage-collection pauses mid-battle.
  const put = (i: number, r: number, g: number, b: number) => {
    pixels[i] = r;
    pixels[i + 1] = g;
    pixels[i + 2] = b;
    pixels[i + 3] = 255;
  };
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      const wx = (x / width - 0.5) * area.width,
        wz = (z / height - 0.5) * area.depth;
      const ground = groundHeight(wx, wz, map),
        hill = hillHeight(wx, wz, map);
      const i = (z * width + x) * 4;
      if (map.coast && coastDistance(wx, wz, map) < 0) {
        put(i, 62, 86, 98);
        continue;
      }
      // Trenches read against the local ground; a hillside (Gallipoli) adds a
      // gentle wash that lightens with height, so the climb shows too.
      const h = ground - hill,
        slope = groundHeight(wx + 0.5, wz - 0.5, map) - ground;
      const shade = Math.max(-40, Math.min(35, h * 8 + slope * 22)) + (hill ? Math.max(-24, Math.min(24, hill * 0.9 - 18)) : 0);
      put(i, 108 + shade, 105 + shade, 78 + shade);
    }
}

// Repaints only the texels whose ground (or the slope sample half a metre
// across) a terrain change can reach: one crater redrew the whole raster.
export function patchRelief(map: MapDefinition, raster: Relief, changes: readonly TerrainArea[]) {
  const area = playArea(map),
    { width, height } = raster,
    // A cut cell moves the ground one cell around it; the slope reads 0.5 m off.
    pad = terrainResolution + 0.5;
  for (const [ax0, ax1, az0, az1] of changes) {
    const col = (wx: number) => Math.round((wx / area.width + 0.5) * width),
      row = (wz: number) => Math.round((wz / area.depth + 0.5) * height);
    const x0 = Math.max(0, col(ax0 - pad) - 1),
      x1 = Math.min(width - 1, col(ax1 + pad) + 1),
      z0 = Math.max(0, row(az0 - pad) - 1),
      z1 = Math.min(height - 1, row(az1 + pad) + 1);
    if (x0 <= x1 && z0 <= z1) paintRelief(map, raster, x0, x1, z0, z1);
  }
}

// Fallen trees and broken cover change the destruction revision but not the
// ground, so keep the sampled relief until the terrain itself is cut again,
// and then repaint only where it was cut (src/terrain-changes.ts).
// The ground before its first crater, by the map a battle's own copy was made
// from: painted while the map loads, as it cost a battle's first frame 20 ms.
const untouchedRelief = new WeakMap<MapDefinition, Relief>(),
  reliefSize = 256,
  rowsAtOnce = 16;
/** Paints the ground that every battle on this map starts from, some rows at a time. */
export function* prepareRelief(map: MapDefinition): Work {
  const source = runtimeSource(map) ?? map;
  if (map.fort || map.zeppelin || untouchedRelief.has(source)) return;
  const raster = blankRelief(source, reliefSize);
  for (let z = 0; z < raster.height; z += rowsAtOnce) {
    paintRelief(source, raster, 0, raster.width - 1, z, Math.min(raster.height, z + rowsAtOnce) - 1);
    yield;
  }
  untouchedRelief.set(source, raster);
}
const reliefCache = new WeakMap<object, Map<number, { terrainRevision: number; raster: Relief }>>();
export function cachedRelief(map: MapDefinition, size: number) {
  const state = map.destruction;
  if (!state) return tacticalRelief(map, size);
  const terrainRevision = state.terrainRevision ?? state.revision;
  let bySize = reliefCache.get(state);
  if (!bySize) reliefCache.set(state, (bySize = new Map()));
  let entry = bySize.get(size);
  const untouched = !entry && size === reliefSize && untouchedRelief.get(runtimeSource(map) ?? map);
  if (untouched) bySize.set(size, (entry = { terrainRevision: 0, raster: { ...untouched, pixels: untouched.pixels.slice() } }));
  if (entry && entry.terrainRevision !== terrainRevision) {
    const changes = terrainChangesSince(state, entry.terrainRevision);
    if (changes) {
      patchRelief(map, entry.raster, changes);
      entry.terrainRevision = terrainRevision;
    }
  }
  if (entry?.terrainRevision !== terrainRevision) bySize.set(size, (entry = { terrainRevision, raster: tacticalRelief(map, size) }));
  return entry.raster;
}
/** Fort Vaux has a plan for each of its levels; the galleries' unless another is asked for. */
export function drawTacticalTerrain(
  canvas: HTMLCanvasElement,
  map: MapDefinition,
  size = map.fort || map.zeppelin ? 720 : reliefSize,
  level: FortLevel = "gallery",
  viewer?: Team,
) {
  // Zeppelin floor plan: the hull from above, the keel's rooms and corridor
  // filled in, the top walk over them in a lighter wash, the gallery as the
  // line along the middle and each stair tower dark.
  if (map.zeppelin) {
    const z = map.zeppelin,
      area = playArea(map);
    canvas.width = size;
    canvas.height = Math.round((size * area.depth) / area.width);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#2c3149";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(canvas.width / area.width, canvas.height / area.depth);
    ctx.translate(area.width / 2, area.depth / 2);
    ctx.beginPath();
    for (let x = -z.hull.half; x <= z.hull.half; x += 1) ctx.lineTo(x, -hullRadius(x));
    for (let x = z.hull.half; x >= -z.hull.half; x -= 1) ctx.lineTo(x, hullRadius(x));
    ctx.fillStyle = "#8f8b7d";
    ctx.fill();
    const fill = (rects: FortRect[], color: string) => {
      ctx.fillStyle = color;
      for (const r of rects) ctx.fillRect(r.x0, r.z0, r.x1 - r.x0, r.z1 - r.z0);
    };
    fill(z.plan.keel, "#d8c79f");
    ctx.globalAlpha = 0.35;
    fill(z.plan.top, "#f4ead0");
    ctx.globalAlpha = 1;
    fill(
      z.plan.gallery.map((r) => ({ ...r, z0: -0.35, z1: 0.35 })),
      "#f6eccb",
    );
    fill(
      z.towers.map((t) => t.interior),
      "#5e5b52",
    );
    fill(z.bombDoors, "#2c3149");
    // Where her bombs went, and the stairs that came down there.
    if (breachOpen(map)) fill(z.hatches, "#5e5b52");
    // What hangs under her, the two cars and the catwalk between them, as a dotted outline.
    ctx.strokeStyle = "#2c3149";
    ctx.lineWidth = 0.3;
    ctx.setLineDash([0.9, 0.6]);
    for (const r of [...z.slungCars, ...z.plan.under]) ctx.strokeRect(r.x0, r.z0, r.x1 - r.x0, r.z1 - r.z0);
    ctx.setLineDash([]);
    ctx.fillStyle = "#f0dfb4";
    ctx.font = "1.7px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("STAIRS", -55, -4.5);
    ctx.fillText("STAIRS", 55, 6.5);
    ctx.fillText("GALLERY ALONG THE MIDDLE · TOP WALK ABOVE · CATWALK BELOW (DOTTED)", 0, -12);
    return;
  }
  if (map.fort) {
    canvas.width = size;
    canvas.height = Math.round((canvas.width * playArea(map).depth) / playArea(map).width);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#222d2b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(canvas.width / playArea(map).width, canvas.height / playArea(map).depth);
    ctx.translate(playArea(map).width / 2, playArea(map).depth / 2);
    const rect = ({ x0, x1, z0, z1 }: FortRect, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
    };
    const { fort } = map,
      up = fort.stairs.filter((s) => s.base > 0),
      down = fort.stairs.filter((s) => s.base === 0),
      // The rubble under the turrets, once they have gone up (src/fort-breach.ts).
      blown = breachOpen(map) ? fort.breaches.map((b) => ({ ...b, z1: breachRamp.z1 })) : [];
    const label = (text: string, x: number, z: number) => {
      ctx.fillStyle = "#f0dfb4";
      ctx.font = "1.85px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(text, x, z);
    };
    if (level === "roof") {
      rect(roofArea, "#7d7a58");
      ctx.fillStyle = "#5d5540";
      for (const h of fort.shellHoles) {
        ctx.beginPath();
        ctx.arc(h.x, h.z, h.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const b of map.boxes)
        if (/^fort-(dome|turret-(west-)?dome|breach-lid|block|post)/.test(b.id ?? ""))
          rect({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2 }, "#c9bf9e");
      rect(fort.yard, "#2a2f28");
      for (const s of [...up, ...blown]) rect(s, "#1f2624");
      label("SUNKEN YARD", 0, fort.yard.z0 - 1);
    } else if (level === "gallery") {
      for (const room of [...fort.passages, ...fort.rooms]) rect(room, "#b7ad90");
      rect(fort.yard, "#c0a174");
      for (const s of [...up, ...blown]) rect(s, "#8a8064");
      for (const s of down) rect(s, "#4d5a58");
      label("SUNKEN YARD", 0, fort.yard.z1 + 2.5);
      label("SERVICE PASSAGE", 0, -19.5);
    } else {
      for (const room of [...fort.passages, ...fort.rooms, fort.yard]) rect(room, "#323d3a");
      for (const room of [...fort.lowPassages, ...fort.lowRooms]) rect(room, "#b7ad90");
      for (const s of down) rect(s, "#8a8064");
      rect(fort.water, "#82a8a5");
    }
    return;
  }
  const raster = cachedRelief(map, size);
  canvas.width = raster.width;
  canvas.height = raster.height;
  const ctx = canvas.getContext("2d")!;
  ctx.putImageData(new ImageData(raster.pixels, raster.width, raster.height), 0, 0);
  const sx = canvas.width / playArea(map).width,
    sz = canvas.height / playArea(map).depth;
  for (const b of map.boxes) {
    ctx.fillStyle = ["building", "container", "masonry", "concrete", "bunker"].includes(b.kind)
      ? "#3c4142"
      : b.kind === "tree" || b.kind === "brush"
        ? "#52614a"
        : "#85765c";
    ctx.fillRect(
      (b.x - b.w / 2 + playArea(map).width / 2) * sx,
      (b.z - b.d / 2 + playArea(map).depth / 2) * sz,
      Math.max(1, b.w * sx),
      Math.max(1, b.d * sz),
    );
  }
  drawWire(ctx, map, viewer, sx, sz);
}
// Wire that stands as a dark line with barbs across it, and a bright mark in each gap this side's engineers cut.
function drawWire(ctx: CanvasRenderingContext2D, map: MapDefinition, viewer: Team | undefined, sx: number, sz: number) {
  const { wire: cut, gaps } = map.destruction ?? {},
    area = playArea(map);
  for (const b of map.wireBelts ?? []) {
    const x = (b.x + area.width / 2) * sx,
      z = (b.z + area.depth / 2) * sz,
      w = b.w * sx,
      d = b.d * sz;
    if (!cut?.[b.id]) {
      ctx.fillStyle = "#2b2824";
      if (b.w > b.d) {
        ctx.fillRect(x - w / 2, z - 0.5, w, 1);
        for (const at of [-0.25, 0.25]) ctx.fillRect(x + at * w - 0.5, z - 1.5, 1, 3);
      } else {
        ctx.fillRect(x - 0.5, z - d / 2, 1, d);
        for (const at of [-0.25, 0.25]) ctx.fillRect(x - 1.5, z + at * d - 0.5, 3, 1);
      }
    } else if (viewer && gaps?.[b.id] === viewer) {
      ctx.fillStyle = "#fff1b7";
      ctx.fillRect(x - 2, z - 2, 4, 4);
    }
  }
}

// Roads and trench markings are shared by the full tactical map and minimap.
// Trenches are drawn in the viewer's colours: their own side blue, the enemy red.
export function createTacticalRoutes(map: MapDefinition, viewer: Team = "blue") {
  const ink = (team: Team) => (shownTeam(team, viewer) === "blue" ? "#64bdd6" : "#e38e77");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${playArea(map).width} ${playArea(map).depth}`);
  svg.setAttribute("preserveAspectRatio", "none");
  for (const street of map.streets ?? []) {
    const d = street.points
      .map((p, i) => (i ? "L" : "M") + (p.x + playArea(map).width / 2) + "," + (p.z + playArea(map).depth / 2))
      .join(" ");
    const road = document.createElementNS(svg.namespaceURI, "path");
    road.setAttribute("d", d);
    road.setAttribute("stroke", "#b1a587");
    road.setAttribute("stroke-width", String(street.width));
    road.setAttribute("fill", "none");
    svg.append(road);
  }
  for (const line of map.terrain?.trenchLines ?? [])
    for (const s of line.sections) {
      const path = document.createElementNS(svg.namespaceURI, "path");
      path.setAttribute("d", `M${s.x + playArea(map).width / 2},${s.z - s.length / 2 + playArea(map).depth / 2} v${s.length}`);
      path.setAttribute("stroke", ink(line.team));
      path.setAttribute("stroke-width", "2");
      svg.append(path);
    }
  for (const route of [...(map.terrain?.communicationRoutes ?? []), ...(map.terrain?.branchRoutes ?? [])]) {
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute(
      "d",
      route.points.map((p, i) => `${i ? "L" : "M"}${p.x + playArea(map).width / 2},${p.z + playArea(map).depth / 2}`).join(" "),
    );
    path.setAttribute("stroke", ink(route.team));
    path.setAttribute("stroke-width", "1.5");
    path.setAttribute("fill", "none");
    svg.append(path);
  }
  for (const bay of map.terrain?.shelterBays ?? []) {
    const room = document.createElementNS(svg.namespaceURI, "rect");
    room.setAttribute("x", String(bay.x + playArea(map).width / 2 - 2));
    room.setAttribute("y", String(bay.z + playArea(map).depth / 2 - 2));
    room.setAttribute("width", "4");
    room.setAttribute("height", "4");
    room.setAttribute("fill", ink(bay.team));
    svg.append(room);
  }
  return svg;
}

/** The same lines onto a canvas whose units are metres from the play area's corner. */
export function paintTacticalRoutes(ctx: CanvasRenderingContext2D, routes: SVGSVGElement) {
  for (const shape of Array.from(routes.children)) {
    const of = (name: string) => shape.getAttribute(name) ?? "",
      stroke = of("stroke"),
      fill = of("fill");
    if (shape.tagName === "rect") {
      ctx.fillStyle = fill;
      ctx.fillRect(+of("x"), +of("y"), +of("width"), +of("height"));
      continue;
    }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = +of("stroke-width");
    ctx.stroke(new Path2D(of("d")));
  }
}
