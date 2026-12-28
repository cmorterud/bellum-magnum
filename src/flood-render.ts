import * as pc from "playcanvas";
import { coastalWaterNormals } from "./coastal-scenery";
import type { MapDefinition } from "./map";
import type { Renderer } from "./rendering";
import { floodBanks, floodSurface, mineBlown, type Flood } from "./standing-water";
import { color } from "./render/shared";
import { nightField } from "./night";
import { moonlitWater } from "./render/night-look";

// A flooded valley's water (src/standing-water.ts), drawn as one flat sheet
// from bank to bank, whose edges lie hidden in ground that no shell digs away
// (heldGround). The mud cuts it: wherever the ground stands higher the
// sheet runs under it, so digging and thrown earth need no new mesh. Only a
// mine's bowl, which its lip keeps dry, takes a piece out of the sheet.

/** The sheet as a grid `step` metres apart, with holes where the flood doesn't reach. */
export function floodSheet(map: MapDefinition, step = 1.5) {
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [],
    flood = map.flood;
  if (!flood) return { positions, uvs, indices };
  const first = flood.banks[0].z,
    rows = Math.ceil((flood.banks[flood.banks.length - 1].z - first) / step),
    // Fixed distances from the west bank to the middle, and from there to the east one.
    columns = Math.ceil(Math.max(...flood.banks.map((b) => b.east - b.west)) / step),
    wet: boolean[] = [];
  for (let r = 0; r <= rows; r++) {
    const z = Math.min(first + r * step, flood.banks[flood.banks.length - 1].z),
      { west, east } = floodBanks(flood, z);
    for (let c = 0; c <= columns; c++) {
      // The bank itself, not a hair past it.
      const x = Math.min(east, west + ((east - west) * c) / columns),
        y = floodSurface(x, z, map);
      wet.push(y !== undefined);
      positions.push(x, y ?? 0, z);
      uvs.push(x / 2, z / 2);
    }
  }
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < columns; c++) {
      const a = r * (columns + 1) + c,
        b = a + columns + 1;
      if (wet[a] && wet[a + 1] && wet[b] && wet[b + 1]) indices.push(a, b, b + 1, a, b + 1, a + 1);
    }
  return { positions, uvs, indices };
}

const views = new WeakMap<Renderer, { flood: Flood; mesh: pc.Mesh; blown: boolean }>();
function layFlood(mesh: pc.Mesh, map: MapDefinition) {
  const { positions, uvs, indices } = floodSheet(map);
  mesh.setPositions(positions);
  mesh.setNormals(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)));
  mesh.setUvs(0, uvs);
  mesh.setIndices(indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
}
export function buildFlood(self: Renderer) {
  const map = self.map,
    root = self.joint("flood", self.mapRoot),
    mesh = new pc.Mesh(self.app.graphicsDevice);
  layFlood(mesh, map);
  const name = nightField(map) ? "black flood water" : "flood water";
  let water = self.materials.get(name);
  if (!water) {
    water = new pc.StandardMaterial();
    // Flanders clay in suspension, a dull grey sheen over it.
    water.diffuse = color("#4e4b40");
    water.specular = color("#525857");
    water.gloss = 0.62;
    water.emissive = color("#1c1a16");
    water.normalMap = self.texture("coastal ripples", 256, 256, () => coastalWaterNormals());
    water.normalMapTiling.set(0.3, 0.3);
    water.bumpiness = 0.35;
    if (nightField(map)) moonlitWater(water);
    water.update();
    self.materials.set(name, water);
  }
  root.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, water, root)], castShadows: false });
  views.set(self, { flood: map.flood!, mesh, blown: mineBlown(map) });
}
/** Takes the mine's bowl out of the sheet once it has blown, and puts it back for a new match. */
export function followFlood(self: Renderer) {
  const view = views.get(self);
  // By the flood, not the map: a match brings its own copy of the map to
  // scenery already built, and the copy's ground is the ground that blows.
  if (!view || view.flood !== self.map.flood) return;
  const blown = mineBlown(self.map);
  if (blown === view.blown) return;
  view.blown = blown;
  layFlood(view.mesh, self.map);
}
