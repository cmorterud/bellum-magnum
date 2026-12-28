// The ships lying off a landing (src/fleet.ts), drawn with the land around the battlefield:
// one mesh a ship, their rigging, and what lies on the water round them. Their turrets turn,
// so the batteries draw those (src/battery-render.ts). Fetched only for a battlefield with a fleet (map-models.ts).
import * as pc from "playcanvas";
import type { Work } from "../engine/sliced-work";
import { gallipoliShips } from "../fleet";
import { fleetWater, shipMesh, type ShipMesh } from "../fleet-mesh";
import type { Renderer } from "../rendering";

export { turretGuns, turretMesh } from "../fleet-mesh";

function upload(self: Renderer, shape: ShipMesh) {
  const mesh = new pc.Mesh(self.app.graphicsDevice);
  mesh.setPositions(shape.positions);
  mesh.setNormals(shape.normals);
  mesh.setColors(shape.colors);
  mesh.setIndices(shape.indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  return mesh;
}
/** The dark and the wash on the water: painted flat on it, as the foam along the beach is. */
function waterMaterial(self: Renderer) {
  const key = "ships on the water";
  let m = self.materials.get(key);
  if (!m) {
    m = new pc.StandardMaterial();
    m.useLighting = false;
    m.diffuse = new pc.Color(0, 0, 0);
    m.emissive = new pc.Color(1, 1, 1);
    m.emissiveVertexColor = true;
    m.opacity = 0.62;
    m.opacityVertexColor = true;
    m.opacityVertexColorChannel = "a";
    m.blendType = pc.BLEND_NORMAL;
    m.depthWrite = false;
    m.cull = pc.CULLFACE_NONE;
    m.update();
    self.materials.set(key, m);
  }
  return m;
}
export function* fleetInstances(self: Renderer, root: pc.Entity): Work<pc.MeshInstance[]> {
  const instances: pc.MeshInstance[] = [],
    rigging: number[] = [];
  for (const ship of gallipoliShips) {
    yield "backdrop";
    const shape = shipMesh(ship);
    instances.push(new pc.MeshInstance(upload(self, shape), self.paintedMaterial(), root));
    rigging.push(...shape.rigging);
  }
  yield "backdrop";
  const lines = new pc.Mesh(self.app.graphicsDevice);
  lines.setPositions(rigging);
  lines.setNormals(rigging.map((_, i) => (i % 3 === 1 ? 1 : 0)));
  lines.update(pc.PRIMITIVE_LINES);
  instances.push(new pc.MeshInstance(lines, self.wireMaterial("#4a5153"), root));
  instances.push(new pc.MeshInstance(upload(self, fleetWater()), waterMaterial(self), root));
  return instances;
}
