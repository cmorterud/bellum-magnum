// Turns each posed soldier's head (src/head-turn.ts), after whatever posed the
// rest of him, so it holds in every stance.
import * as pc from "playcanvas";
import { headRules, headState, lookAbout, turnHead, type Look } from "../head-turn";
import { maskProgress } from "../gas";
import { weaponAim } from "../recoil";
import { reloadMotion } from "../soldier-presentation";
import type { Soldier } from "../sim-types";
import type { SoldierRig } from "./shared";

const chest = new pc.Quat(),
  root = new pc.Quat(),
  neck = new pc.Quat(),
  swung = new pc.Vec3();
const look: Look = { yaw: 0, pitch: 0, roll: 0 },
  about: Look = { yaw: 0, pitch: 0, roll: 0 };

/** `heading` is where the drawn body faces (degrees to the right), which in a car or climbing is not quite where he aims. */
export function poseHead(p: Soldier, rig: SoldierRig, tick: number, dt: number, heading: number, watching?: { x: number; z: number }) {
  const torso = rig.upper.render?.meshInstances[0];
  // The training figures' torsos are in a batch, with no neck to turn.
  if (!torso || rig.upper.render!.batchGroupId !== -1) return;
  if (!rig.head) {
    rig.head = headState();
    torso.setParameter("head_turn", rig.head.turn as unknown as number[]);
  }
  const aim = weaponAim(p),
    shouldered = rig.shoulderReady ?? 0,
    busy = p.command.aim || p.command.fire || tick - p.lastShotAt < 45 || !!p.melee || p.throwUntil > tick || p.mountedGun !== undefined;
  look.yaw = ((aim.yaw - p.yaw) * 180) / Math.PI;
  look.pitch = (aim.pitch * 180) / Math.PI;
  look.roll = 0;
  const loading = reloadMotion(p, tick);
  if (loading) look.pitch -= headRules.loadDown * loading.lower * (loading.progress < 0.9 ? 1 : 0.4);
  else if (watching) {
    // Down at the man he is bandaging or dragging.
    look.yaw = 0;
    look.pitch = -38;
  } else if (!busy) {
    // A runner keeps his eyes on where he is going; a man standing looks all round.
    const free = 1 - 0.55 * Math.min(1, rig.motion * 1.5) - 0.35 * rig.sprint;
    lookAbout(p.id, tick / 30, about);
    look.yaw += about.yaw * free;
    look.pitch += about.pitch * free;
  }
  look.roll += headRules.cheekRoll * shouldered;
  look.pitch -= headRules.cheekDown * shouldered;
  root.setFromAxisAngle(pc.Vec3.UP, -heading);
  chest.mul2(root, rig.body.getLocalRotation()).mul(rig.upper.getLocalRotation());
  const masked = maskProgress(p, tick),
    // A hose to the box on his chest, or steel bolted round his head, holds it.
    limit = rig.ironPlate ? 0 : 1 - 0.6 * masked;
  turnHead(rig.head, chest, heading, look, limit, busy ? headRules.aimRate : headRules.lookRate, dt);
  if (rig.gasMask && (masked > 0 || rig.maskTurned)) {
    rig.maskTurned = masked > 0;
    const t = rig.head.turn;
    neck.set(t[0], t[1], t[2], t[3]);
    neck.transformVector(swung.set(0, -headRules.pivot.y, -headRules.pivot.z), swung);
    rig.gasMask.setLocalRotation(neck);
    rig.gasMask.setLocalPosition(
      swung.x,
      swung.y + headRules.pivot.y - 0.4 * (1 - masked),
      swung.z + headRules.pivot.z - 0.1 * (1 - masked),
    );
  }
}
