// The great things each battlefield is known by, drawn: its horizon
// (src/skylines.ts), the monuments past its wire (src/monuments.ts) and the
// siege guns that fire over it (src/siege-guns.ts).
import * as pc from "playcanvas";
import type { ArchitectureMesh } from "../architecture-geometry";
import { mapScenes } from "../maps/scenes";
import { applyHorizonHaze } from "../height-fog";
import { hazeSector, hazeToward, horizonOpen, skylineTone } from "../horizon-haze";
import { hexColor } from "../map-look";
import { monumentMeshes } from "../monuments";
import type { Renderer } from "../rendering";
import { beyondModel, uploadPainted } from "./beyond-models";
import { emptyBoxMesh } from "../backdrop";
import { layBeyond } from "../beyond-models";
import { gallipoliDressed, sphinxPiece } from "../gallipoli-dressing";
import { SiegeGunView } from "../siege-gun-view";
import { skylineAt, skylineFoot, skylineMesh, type Skyline } from "../skylines";
import { architectureMaterial } from "./destruction";
import { drawMomentFall, type MomentFall } from "./moment-fall";
import type { RenderScene } from "./scene";

export interface SetPieces {
  guns?: SiegeGunView;
  fall?: MomentFall;
  skyline?: { material: pc.StandardMaterial; kind: Skyline; foot: number; shown: number };
}

export function buildSetPieces(self: Renderer) {
  const scene = mapScenes[self.map.id],
    pieces: SetPieces = (self.setPieces = {});
  if (scene?.skyline && self.map.backdrop) {
    const material = new pc.StandardMaterial();
    material.diffuse = material.specular = pc.Color.BLACK;
    material.emissiveVertexColor = true;
    material.useLighting = material.useFog = material.useSkybox = false;
    material.update();
    const root = self.joint("skyline", self.mapRoot),
      kind = scene.skyline;
    root.addComponent("render", {
      meshInstances: [
        new pc.MeshInstance(
          self.modelMesh(`skyline-${self.map.id}`, () => skylineMesh(self.map, kind, beyondModel)),
          material,
          root,
        ),
      ],
      castShadows: false,
      receiveShadows: false,
    });
    pieces.skyline = { material, kind, foot: skylineFoot(self.map, kind), shown: -1 };
  }
  if (gallipoliDressed(self.map) && beyondModel("far_sea")) {
    const root = self.joint("sphinx", self.mapRoot),
      rock = emptyBoxMesh();
    layBeyond(rock, beyondModel, sphinxPiece(self.map));
    root.addComponent("render", {
      meshInstances: [new pc.MeshInstance(uploadPainted(self.app.graphicsDevice, rock), self.paintedMaterial(), root)],
      castShadows: false,
    });
  }
  for (const m of self.map.backdrop ? (scene?.monuments ?? []) : []) {
    const root = self.joint(m.kind, self.mapRoot),
      { stone, soil } = monumentMeshes(self.map, m),
      key = `monument-${self.map.id}-${m.kind}`;
    const part = (sheet: ArchitectureMesh, name: string, material: pc.Material) =>
      new pc.MeshInstance(
        self.modelMesh(`${key}-${name}`, () => sheet),
        material,
        root,
      );
    root.addComponent("render", {
      meshInstances: [
        ...stone.map((s) => part(s, s.surface, architectureMaterial(self, s.surface))),
        ...soil.map((s) => part(s, "soil", self.paintedMaterial())),
      ],
      castShadows: true,
      receiveShadows: true,
    });
  }
  if (self.map.siegeGuns?.length)
    pieces.guns = new SiegeGunView(
      {
        root: self.mapRoot,
        mesh: (key, data) => self.modelMesh(key, () => data),
        material: (surface) => architectureMaterial(self, surface),
        fx: () => self.fx(),
        battle: () => self.battle(),
      },
      self.map,
    );
}

export function drawSetPieces(self: Renderer, g: RenderScene, alpha: number) {
  const { guns, skyline } = self.setPieces ?? {};
  guns?.draw(g, self.drawTick(g, alpha), self.camera.getPosition());
  drawMomentFall(self, g, self.drawTick(g, alpha));
  const device = self.app.graphicsDevice as pc.GraphicsDevice,
    fog = self.app.scene.fog,
    k = skyline ? horizonOpen(fog.end, self.look.fog.end) * skylineAt[skyline.kind].depth : 0;
  if (!skyline || k <= 0) applyHorizonHaze(device);
  if (!skyline) return;
  const at = skylineAt[skyline.kind],
    eye = self.camera.getPosition(),
    up = self.sun.up,
    day = 1 - 0.97 * self.dusk,
    c = fog.color;
  const [red, green, blue] = skylineTone(
    hazeToward(
      [c.r, c.g, c.b],
      hexColor(self.look.sky.glow).map((v) => v ** 2.2 * day) as [number, number, number],
      [up.x, up.y, up.z],
      [at.x - eye.x, skyline.foot + 10 - eye.y, at.z - eye.z],
      self.fogSettings,
    ),
    k,
  );
  // The land before it goes over to the same colour, so it stands on something.
  if (k > 0) applyHorizonHaze(device, { color: [red, green, blue], sector: hazeSector(eye, at, at.half), foot: skyline.foot });
  // Set again only when what the colour comes to has moved.
  const shown = Math.round(red * 255) + Math.round(green * 255) * 256 + Math.round(blue * 255) * 65536;
  if (shown === skyline.shown) return;
  skyline.shown = shown;
  skyline.material.emissive = new pc.Color(red, green, blue);
  skyline.material.update();
}
