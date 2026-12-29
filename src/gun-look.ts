// The look of the man at an emplaced gun or mortar. The mouse keeps its own
// look and the gun follows it: a tick only answers for where the mouse was
// when its input was sent, so taking the look back from the tick threw away
// every move made since, and the view turned only as often as ticks came.
import { angleDelta } from "./awareness";
import { gunAim, type Emplacement } from "./emplacements";
import { fieldGunSeat, layFieldGun } from "./field-guns";
import { ticksPerSecond } from "./engine/tick";

export type Look = { yaw: number; pitch: number };

/**
 * How far the mouse may run ahead of a field gun, which takes a moment over a
 * big swing: about half a second of turning, so it never goes on long after
 * the hand has stopped, and never takes the short way round behind.
 */
export const fieldGunLead = 1;

/**
 * The page's look after a tick at a gun: the mouse's own, as far as the gun
 * can follow it. For a soldier who plays himself it is where the tick left it.
 */
export function gunLook(gun: Emplacement, mouse: Look, soldier: Look, playsItself = false): Look {
  if (playsItself) return { yaw: soldier.yaw, pitch: soldier.pitch };
  const look = gunAim(gun, mouse.yaw, mouse.pitch);
  if (!gun.field) return look;
  const ahead = angleDelta(gun.yaw, look.yaw);
  return Math.abs(ahead) > fieldGunLead ? { ...look, yaw: gun.yaw + Math.sign(ahead) * fieldGunLead } : look;
}

/** The page's own copy of the field gun its player lays, turned on every frame at the pace the battle turns it. */
export class FieldGunLay {
  private lay?: Look & { owner: number; at: number };
  /** Turns the gun toward the look for the time since the last frame. */
  turn(gun: Emplacement, yaw: number, pitch: number, now: number): Look {
    // Left alone for a while, it starts again from where the battle has it.
    const last = this.lay?.owner === gun.owner && now - this.lay.at < 250 ? this.lay : { yaw: gun.yaw, pitch: gun.pitch, at: now };
    const laid = layFieldGun(last, yaw, pitch, Math.max(0, ((now - last.at) * ticksPerSecond) / 1000));
    this.lay = { owner: gun.owner, ...laid, at: now };
    this.keep(gun);
    return laid;
  }
  /** A snapshot's copy of the gun trails the page's: puts the page's back. */
  keep(gun: Emplacement) {
    if (this.lay?.owner !== gun.owner) return;
    gun.yaw = this.lay.yaw;
    gun.pitch = this.lay.pitch;
    gun.seat = fieldGunSeat(gun);
  }
  leave() {
    this.lay = undefined;
  }
}

/**
 * Lays the gun where the mouse points for one drawn frame, and returns what
 * puts it back. The battle must find it as its last tick left it: how far a
 * mortar's tube turned in a tick is what widens its ring.
 */
export function layForDrawing(gun: Emplacement, yaw: number, pitch: number, field: FieldGunLay, now: number): () => void {
  const was = { yaw: gun.yaw, pitch: gun.pitch, seat: gun.seat };
  if (gun.field) field.turn(gun, yaw, pitch, now);
  else Object.assign(gun, gunAim(gun, yaw, pitch));
  return () => void Object.assign(gun, was);
}
