// The Zeppelin's fittings made in Blender (src/airship-models.ts), drawn: one mesh
// under her skin, which throws no shadow since no sun comes there, one in the
// open with another for what is too small to cast one, and for the mission that
// takes her engine cars off, a mesh for each on the parent it falls with.
import type * as pc from "playcanvas";
import { airshipModel, fitOut, single } from "../airship-models";
import type { Rect } from "../zeppelin-map";
import { joined, type PartPlace, stand } from "../painted-parts";
import type { Renderer } from "../rendering";
import type { Work } from "../engine/sliced-work";
import type { V3 } from "../engine/vec";
import { propModel } from "./blender-props";
import { showPainted } from "./painted-show";

/** What src/render/zeppelin-light.ts keeps the sun off. */
export const fittedInside = "airship fittings under her skin";

export const airshipParts = () => propModel(airshipModel);

/** Everything of hers that stands still. `inside` is the material of her frame, which tears where the mission opens her. */
export function* fitShip(
  self: Renderer,
  inside: pc.Material,
  racked: boolean,
  lamps: readonly V3[],
  loose?: { parents: pc.Entity[]; box(id: string): number; car(c: Rect): number },
): Work {
  const parts = airshipParts();
  if (!parts) return;
  const fitted = fitOut(parts, self.map, loose && { ...loose, count: loose.parents.length }, racked);
  for (const at of lamps) stand(fitted.inside, parts, "lamp", at);
  yield "zeppelin";
  showPainted(self, fittedInside, self.mapRoot, joined(fitted.inside.solid, fitted.inside.fine), inside, false, true);
  yield "zeppelin";
  showPainted(self, "airship fittings", self.mapRoot, fitted.outside.solid, self.paintedMaterial(), true);
  showPainted(self, "airship fittings, small", self.mapRoot, fitted.outside.fine, self.paintedMaterial(), false, true);
  for (const [i, car] of fitted.loose.entries()) {
    showPainted(self, "airship fittings", loose!.parents[i], car.solid, self.paintedMaterial(), true);
    showPainted(self, "airship fittings, small", loose!.parents[i], car.fine, self.paintedMaterial(), false, true);
  }
}

/** One piece on a parent of its own that moves: a chest, a propeller, the wheel, a bomb. False when no model came. */
export function fitOne(self: Renderer, parent: pc.Entity, group: string, place: PartPlace = {}, castShadows = false): boolean {
  const parts = airshipParts();
  if (!parts) return false;
  const { solid, fine } = single(parts, group, place);
  showPainted(self, `airship ${group}`, parent, joined(solid, fine), self.paintedMaterial(), castShadows);
  return true;
}

/** A piece drawn in a material of its own: the lamps' glass, the blur of the blades. */
export function pieceMesh(self: Renderer, group: string) {
  const part = airshipParts()?.get(`${group} fine`);
  return (
    part &&
    self.modelMesh(`airship:${group}`, () => ({
      positions: part.positions,
      normals: part.normals,
      uvs: Array.from(part.uvs),
      indices: part.indices,
    }))
  );
}
