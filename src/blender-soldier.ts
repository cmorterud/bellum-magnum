// What soldiers wear, made in Blender, in place of the shapes made in code:
// their clothes (art/soldier_parts.py) and their helmets and kit
// (art/soldier_kit.py, put on by src/soldier-kit-models.ts). A piece fills the
// same unit box as the shape it replaces and hangs on the same joints, so
// nothing else about a soldier changes.
import type { CharacterShape } from "./character-geometry";
import type { FigureMesh } from "./figure-geometry";
import { inGoodTime } from "./in-good-time";
import { askForModel, blenderShown, modelHere } from "./model-files";

/** A piece of kit made in Blender: its name in the file. Those ending in `~plain` hang on the hips, where meshes carry no shade. */
export type KitPiece = `kit:${string}`;
export const isKitPiece = (shape: string): shape is KitPiece => shape.startsWith("kit:");
export const carriesShade = (shape: string) => isKitPiece(shape) && !shape.endsWith("~plain");

const files = ["soldier_parts", "soldier_kit"] as const;
type File = (typeof files)[number];
const pieces: Partial<Record<CharacterShape, readonly [File, string]>> = {
  coat: ["soldier_parts", "coat"],
  ankleBoot: ["soldier_parts", "boot"],
  sleeve: ["soldier_parts", "sleeve"],
  foresleeve: ["soldier_parts", "foresleeve"],
  breech: ["soldier_parts", "breech"],
  trouser: ["soldier_parts", "trouser"],
  puttee: ["soldier_parts", "puttee"],
  coatHem: ["soldier_parts", "hem"],
  stahlhelm: ["soldier_kit", "stahlhelm"],
  brodie: ["soldier_kit", "brodie"],
  adrian: ["soldier_kit", "adrian"],
  adrianCrest: ["soldier_kit", "adrianCrest"],
};

let clothes: Promise<unknown> | undefined;
/** Before the soldiers are built: gives the files a few seconds to come. */
export function soldierClothes(): Promise<unknown> | undefined {
  if (!blenderShown("clothes")) return undefined;
  return (clothes ??= Promise.all(files.map((file) => inGoodTime(askForModel(file)))));
}
let settled: ReadonlySet<File> | undefined;
/** What is here when the first soldier is made is what everybody wears for the whole visit, so no two men differ. A file that
 * took longer than the wait still counts if something else held the battle up longer. */
const came = () => (settled ??= new Set(blenderShown("clothes") ? files.filter((file) => modelHere(file)) : []));
/** Whether soldiers wear the helmets and kit made in Blender. */
export const kitCame = () => came().has("soldier_kit");
const found = (file: File, group: string) => (came().has(file) ? modelHere(file)?.find((p) => p.group === group) : undefined);

/** Where a piece made to be worn in one place lies, and its layers; those left out far off are `small`. */
export function kitLayers(piece: string) {
  const start = `${piece}/`;
  return (modelHere("soldier_kit") ?? [])
    .filter((p) => p.group.startsWith(start) && p.group.endsWith("-near"))
    .map((p) => {
      const name = p.group.slice(start.length, -"-near".length),
        { at, size } = p.extras as { at: [number, number, number]; size: [number, number, number] };
      return { name, at, size, shape: `kit:${start}${name}` as KitPiece, small: !found("soldier_kit", `${start}${name}-far`) };
    });
}

export function blenderShape(shape: CharacterShape | KitPiece, detail: "near" | "far"): FigureMesh | undefined {
  const [file, piece] = isKitPiece(shape) ? (["soldier_kit", shape.slice(4).replace("~plain", "")] as const) : (pieces[shape] ?? []);
  // A layer with no far shape is left out of the far soldier; the near one only stands for it here.
  const made = file && (found(file, `${piece}-${detail}`) ?? found(file, `${piece}-near`));
  if (!made) return undefined;
  return {
    positions: Array.from(made.positions),
    normals: Array.from(made.normals),
    indices: Array.from(made.indices),
    uvs: Array.from(made.uvs),
    shade: Array.from({ length: made.colors.length / 4 }, (_, i) => made.colors[i * 4]),
  };
}
