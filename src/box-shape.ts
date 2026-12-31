// Every box of a battle with the same fields, set or not.
//
// Maps are authored with only the fields each box needs, which gave the boxes
// of one battlefield seventeen shapes, and code that loops over objects of
// many shapes looks every field up the slow way (src/sim/soldier-shape.ts).
import type { Box } from "./map";
import { shaped } from "./net/delta";

const boxKeys: Record<keyof Box, 1> = {
  x: 1,
  y: 1,
  z: 1,
  id: 1,
  w: 1,
  d: 1,
  h: 1,
  kind: 1,
  baseY: 1,
  walkable: 1,
  supports: 1,
  founded: 1,
  architecture: 1,
  maxHp: 1,
  startHp: 1,
  spanSupports: 1,
  landmark: 1,
  farmProp: 1,
  footingY: 1,
  rubbleStyle: 1,
  model: 1,
  treeStyle: 1,
};
const architectureKeys: Record<keyof NonNullable<Box["architecture"]>, 1> = {
  building: 1,
  part: 1,
  level: 1,
  bearing: 1,
  tint: 1,
  roofPitch: 1,
  opening: 1,
  corner: 1,
  sign: 1,
  signBothSides: 1,
  exterior: 1,
  wallRow: 1,
  gableSlope: 1,
  ridge: 1,
  eave: 1,
  feature: 1,
  mansard: 1,
  style: 1,
  openingWidth: 1,
  facade: 1,
  ruin: 1,
  brokenTop: 1,
  holes: 1,
  fragment: 1,
  preset: 1,
};
const blankBox = shaped(Object.keys(boxKeys)),
  blankArchitecture = shaped(Object.keys(architectureKeys));

/** A copy of a box in the one shape all of a battle's boxes share. */
export function shapedBox(box: Box): Box {
  const out = Object.assign({ ...blankBox }, box) as unknown as Box;
  if (out.architecture) out.architecture = Object.assign({ ...blankArchitecture }, out.architecture);
  return out;
}
