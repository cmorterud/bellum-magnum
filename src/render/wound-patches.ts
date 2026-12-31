import { markPlacement, type WoundMark } from "../hit-reaction";
import type { Renderer } from "../rendering";
import type { Soldier } from "../sim-types";
import { rehang } from "../engine/render/batched-part";
import type { SoldierRig } from "./shared";

// Moves the dark patches onto the soldier's wounds when they change.
export function showWounds(self: Renderer, p: Soldier, rig: SoldierRig) {
  const marks = p.woundMarks ?? [],
    patches = rig.woundPatches;
  if (!patches) return;
  let key = marks.length;
  for (const m of marks)
    key = key * 31 + (["chest", "stomach", "arms", "head", "legs"].indexOf(m.zone) * 4 + (m.side > 0 ? 2 : 0) + (m.front ? 1 : 0));
  if (rig.woundsShown === key) return;
  rig.woundsShown = key;
  patches.forEach((patch, i) => {
    const mark: WoundMark | undefined = marks[i];
    if (!mark) {
      patch.part.setLocalScale(0, 0, 0);
      return;
    }
    const place = markPlacement(mark);
    const parent = place.joint === "leg" ? rig.legs[mark.side < 0 ? 0 : 1].hip : rig.upper;
    rehang(patch.part, parent);
    patch.part.setLocalPosition(place.x, place.y, place.z);
    patch.part.setLocalEulerAngles(0, 0, place.roll);
    patch.part.setLocalScale(patch.scale);
  });
}
