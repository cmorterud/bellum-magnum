// The great things each battlefield is known by, drawn: its horizon
// (src/skylines.ts), the monuments past its wire (src/monuments.ts) and the
// siege guns that fire over it (src/siege-guns.ts).
import * as pc from "playcanvas";
import type { ArchitectureMesh } from "../architecture-geometry";
import { mapScenes } from "../maps/scenes";
import { monumentMeshes } from "../monuments";
import type { Renderer } from "../rendering";
import { SiegeGunView } from "../siege-gun-view";
import { skylineAt, skylineMesh } from "../skylines";
import { architectureMaterial } from "./destruction";
import type { RenderScene } from "./scene";

// How thin a morning's mist must be before the horizon's shapes show at all,
// and when they show in full: shares of the day's own sight.
const horizon = { from: 0.15, full: 0.6 };

export interface SetPieces {
  guns?: SiegeGunView;
  skyline?: { material: pc.StandardMaterial; depth: number; shown: number };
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
          self.modelMesh(`skyline-${self.map.id}`, () => skylineMesh(self.map, kind)),
          material,
          root,
        ),
      ],
      castShadows: false,
      receiveShadows: false,
    });
    pieces.skyline = { material, depth: skylineAt[kind].depth, shown: -1 };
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
  if (!skyline) return;
  const fog = self.app.scene.fog,
    open = Math.min(1, Math.max(0, (fog.end / self.look.fog.end - horizon.from) / (horizon.full - horizon.from))),
    k = open * open * (3 - 2 * open) * skyline.depth,
    c = fog.color;
  // Told apart by what the colour comes to, so it is set again only when it moves.
  const shown = Math.round(k * 128) + Math.round((c.r + c.g * 3 + c.b * 9) * 256) * 256;
  if (shown === skyline.shown) return;
  skyline.shown = shown;
  // The sky's own colour, taken down toward a cold dark.
  skyline.material.emissive = new pc.Color(c.r * (1 - k), c.g * (1 - k * 0.95), c.b * (1 - k * 0.86));
  skyline.material.update();
}
