// The garrison's things in Fort Vaux, made in Blender (art/garrison.py): which
// piece stands for each bunk, cot, table and barricade, and the lanterns.
// What hangs on the walls and lies about is dealt out by src/fort-life.ts.
//
// Each fills the box that the rules know, which stays what stops a round. What
// lies on a bunk or a table goes with it when it is shot to pieces.
import type { Box } from "./map";
import { emptyPainted, type Painted, type PaintedParts, stand } from "./painted-parts";

export { garrisonModel } from "./place-models";
type Piece = Pick<Box, "id" | "w" | "h" | "d" | "architecture">;

/** What each of a coat's or a sack's colours is multiplied by. */
export const wools = [
    [1, 1, 1],
    [1.16, 1.14, 1.1],
    [0.8, 0.82, 0.86],
    [1.12, 1.0, 0.74],
  ] as const,
  sackings = [
    [1, 1, 1],
    [0.84, 0.82, 0.8],
    [1.12, 1.12, 1.16],
  ] as const;

/** One piece of furniture about the middle of its box's foot; undefined for anything else. */
export function furniture(parts: PaintedParts, b: Piece): Painted | undefined {
  const feature = b.architecture?.feature,
    seed = [...(b.id ?? "")].reduce((n, c) => (Math.imul(n, 33) + c.charCodeAt(0)) >>> 0, 7),
    out = emptyPainted();
  // Not every bunk has its head at the same end.
  const yaw = seed % 2 ? Math.PI : 0;
  if (feature === "bed") {
    const place = { yaw, scale: [b.w / 2, b.h / 0.85, b.d / 1.1] as const };
    if (b.id?.startsWith("fort-cot-")) stand(out, parts, "cot", place);
    else {
      stand(out, parts, "bunk", place);
      stand(out, parts, seed % 3 ? "bedding_a" : "bedding_b", { ...place, dye: wools[(seed >> 2) % 4] });
    }
  } else if (feature === "workbench") {
    stand(out, parts, "table", { yaw, scale: [b.w / 2.4, b.h, b.d] });
    // Bread and bottles keep their own size.
    stand(out, parts, "meal", { y: b.h, yaw });
  } else if (feature === "barricade") stand(out, parts, "barricade", { yaw, scale: [b.w / 2.8, b.h / 1.02, b.d / 0.48] });
  else return undefined;
  return out;
}

/** A lantern's iron about the hook it swings from, and what it hangs by, `over` metres up. */
export function lantern(parts: PaintedParts, over: number): Painted {
  const out = emptyPainted();
  stand(out, parts, "lantern", {});
  stand(out, parts, "chain", { scale: [1, over, 1] });
  return out;
}
