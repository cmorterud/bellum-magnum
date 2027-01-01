// The pictures of the guns in the class menu, drawn ahead from the models made
// in Blender by `npm run gun-pictures` (tools/gun-pictures.ts).
import { blenderGun, blenderGuns } from "./render/blender-guns";

export interface PictureShape {
  /** What follows the gun's name in the file's. */
  ending: string;
  width: number;
  height: number;
  /** How many metres wide the picture is. */
  across: number;
}
const whole: PictureShape = { ending: "", width: 896, height: 304, across: 1.34 };
/** A pistol on its own scale, for where it stands alone. */
const near: PictureShape = { ending: "-near", width: 240, height: 150, across: 0.38 };
const pistols = ["webley", "luger", "ruby", "c96"];

export const picturedGuns = blenderGuns.flatMap((g) => g.weapons).filter((w) => !w.endsWith("· AP"));
export const pictureShapes = (weapon: string) => (pistols.includes(blenderGun(weapon)?.file ?? "") ? [whole, near] : [whole]);
/** The models a picture shows: the gun and what is fitted to it. */
export function pictureFiles(weapon: string) {
  const gun = blenderGun(weapon)!,
    fitted = gun.fitted?.[weapon];
  return fitted ? [gun.file, fitted] : [gun.file];
}
export const pictureFile = (weapon: string) => pictureFiles(weapon).join("-");
/** `public/guns/<name>.webp` for this weapon, or undefined where there is none. */
export function gunPicture(weapon: string, alone = false) {
  const plain = weapon.replace(/ · AP$/, "");
  if (!picturedGuns.includes(plain)) return undefined;
  return `guns/${pictureFile(plain)}${alone && pictureShapes(plain).includes(near) ? near.ending : ""}.webp`;
}
