// Battlefields laid out as one place, whose floor, walls and surroundings a kit
// draws as a few painted meshes: the Training Grounds' depot and the Railhead
// goods yard. A map asks for one on its card (traits.dressing); a new kit is a
// row in `fetched`.
import type { Work } from "../engine/sliced-work";
import type * as pc from "playcanvas";
import type { ArchitectureMesh, ArchitectureSurface } from "../architecture-geometry";
import type { Box, MapDefinition } from "../map";
import { mapTraits, type Dressing } from "../map-traits";
import type { Renderer } from "../rendering";
import type { RollingModel } from "./rolling-stock";

export interface YardKit {
  /** A kit with much to make hands it over in steps. */
  build(self: Renderer, material: (surface: ArchitectureSurface) => pc.Material): Work | void;
  /** Solid boxes the kit's own mesh stands for, so they are not drawn again. */
  drawsBox?(box: Pick<Box, "kind" | "id">): boolean;
  /** The model of a box the yard has its own look for, about the box's foot, for as long as the box stands. */
  standIn?(box: Box): ArchitectureMesh[] | undefined;
  /** The yard's wagons that move, each its own mesh (src/render/rolling-stock.ts). */
  rolls?(): RollingModel[];
}
const kits: Partial<Record<Dressing, YardKit>> = {};
/** Most battles never draw one, so each is fetched by loadYardKit. */
const fetched: Partial<Record<Dressing, () => Promise<YardKit>>> = {
  "beersheba-town": async () => (await import("./beersheba-kit")).beershebaKit,
  "training-camp": async () => (await import("./training-kit")).trainingKit,
  "railhead-yard": async () => (await import("./railhead-kit")).railheadKit,
};
/** Fetches the map's kit, if it has one of its own: before its battlefield is built (map-models.ts). */
export async function loadYardKit(map: Pick<MapDefinition, "id">) {
  for (const name of mapTraits(map).dressing ?? []) if (!kits[name] && fetched[name]) kits[name] = await fetched[name]();
}
/** The kit that draws this whole battlefield, if it is laid out as one place. */
export const yardKit = (map: Pick<MapDefinition, "id">) =>
  mapTraits(map)
    .dressing?.map((name) => {
      if (fetched[name] && !kits[name]) throw Error(`${name}: loadMapModels comes before the battlefield`);
      return kits[name];
    })
    .find(Boolean);
