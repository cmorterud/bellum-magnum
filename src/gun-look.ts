// The look of the man at an emplaced machine gun or mortar. The mouse keeps its
// own look and the gun follows it: a tick only answers for where the mouse was
// when its input was sent, so taking the look back from the tick threw away
// every move made since, and the view turned only as often as ticks came.
import { gunAim, type Emplacement } from "./emplacements";

export type Look = { yaw: number; pitch: number };

/**
 * The page's look after a tick at a gun. A field gun's handwheels are slower
 * than the mouse, so there, and for a soldier who plays himself, it is where
 * the tick left it.
 */
export function gunLook(gun: Emplacement, mouse: Look, soldier: Look, playsItself = false): Look {
  if (gun.field || playsItself) return { yaw: soldier.yaw, pitch: soldier.pitch };
  return gunAim(gun, mouse.yaw, mouse.pitch);
}

/**
 * Lays the gun where the mouse points for one drawn frame, and returns what
 * puts it back. The battle must find it as its last tick left it: how far a
 * mortar's tube turned in a tick is what widens its ring.
 */
export function layForDrawing(gun: Emplacement, yaw: number, pitch: number): (() => void) | undefined {
  if (gun.field) return undefined;
  const was = { yaw: gun.yaw, pitch: gun.pitch };
  Object.assign(gun, gunAim(gun, yaw, pitch));
  return () => void Object.assign(gun, was);
}
