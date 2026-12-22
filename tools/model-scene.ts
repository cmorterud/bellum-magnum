// Actual renderer/component/mesh inspection with a null graphics device.
// This does not submit a frame or measure browser/GPU performance.
import * as pc from "playcanvas";
import { Renderer } from "../src/rendering";
import { Game } from "../src/simulation";
import { WorldCollision } from "../src/collision-world";
import { verdunMap } from "../src/verdun-map";
import type { Soldier } from "../src/sim-types";
const serviceRifles = {
  french: "Berthier Mle 1916",
  german: "Gewehr 98",
  british: "SMLE Mk III",
  anzac: "SMLE Mk III",
  ottoman: "Mauser 1903",
} as const;
export function modelScene(
  faction: keyof typeof serviceRifles = "french",
  id = 0,
  held: Partial<Pick<Soldier, "weapon" | "weaponId">> = {},
) {
  const device = new pc.NullGraphicsDevice();
  const app = new pc.AppBase({ id: `model-review-${faction}` } as HTMLCanvasElement);
  const options = new pc.AppOptions();
  options.graphicsDevice = device;
  options.componentSystems = [pc.RenderComponentSystem];
  options.devtools = false;
  app.init(options);
  const g = new Game(new WorldCollision(verdunMap), false, 1000, 42, undefined, { map: verdunMap, ambientArtillery: false });
  const p = g.players[0];
  Object.assign(p, {
    id,
    faction,
    team: faction === "german" || faction === "ottoman" ? "red" : "blue",
    weapon: "serviceRifle",
    weaponId: serviceRifles[faction],
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    landedAt: -1000,
    ...held,
  });
  const r: any = Object.assign(Object.create(Renderer.prototype), {
    app,
    map: g.map,
    people: [],
    soldiers: [],
    materials: new Map(),
    textures: new Map(),
    kitMeshes: new Map(),
    casualtyTemplates: new Map(),
    actorKits: new Map(),
    actorBatches: [],
    batchGroup: -1,
    activeGame: g,
  });
  r.camera = new pc.Entity("review camera", app);
  app.root.addChild(r.camera);
  r.camera.setPosition(0, 1.6, 0);
  r.ray = () => 1;
  r.createSoldier(p);
  const destroy = () => {
    app.root.destroy();
    for (const mesh of [...r.kitMeshes.values(), ...r.casualtyTemplates.values()]) mesh.destroy();
    for (const material of r.materials.values()) material.destroy();
    for (const texture of r.textures.values()) texture.destroy();
    app.destroy();
  };
  return { r, g, p, destroy };
}
