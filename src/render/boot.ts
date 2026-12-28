// A kick, drawn (src/kick.ts): the player's own boot coming up into view and
// out, and the leg of any other man who kicks.
import type * as pc from "playcanvas";
import { factions } from "../loadouts";
import { modelSurfaceFor } from "../model-surfaces";
import { anzacDress, bodyFit, isKitFaction, looksFor, putteeTint, soldierLookFor, type KitFaction } from "../soldier-kit";
import { kickAmount } from "../kick-pose";
import type { Renderer } from "../rendering";
import type { Soldier } from "../sim-types";
import { sockTint } from "./soldier-legs";
import type { FirstPersonRig, SoldierRig } from "./shared";

const leather = "#2e241c",
  puttee = "#5f5a45";

export function poseViewBoot(self: Renderer, rig: FirstPersonRig, p: Soldier, tick: number) {
  const out = p.kick && p.hp > 0 ? kickAmount(p.kick, tick) : 0;
  if (!out) {
    if (rig.boot) rig.boot.enabled = false;
    return;
  }
  if (!rig.boot) {
    const group = self.batchGroup;
    self.batchGroup = -1;
    const boot = self.joint("view boot", rig.root);
    // The leg of the soldier models from the knee down, in his own army's cloth.
    const kit = isKitFaction(p.faction),
      cloth = factions[p.faction ?? "trainingBlue"].trousers,
      fit = bodyFit(true),
      look = soldierLookFor(p.id),
      bare = p.faction === "anzac" && anzacDress(look).shorts;
    const parts: pc.Entity[] = [
      self.organic("boot", 0, -0.02, -0.05, ...fit.boot, leather, boot, "ankleBoot", modelSurfaceFor("boot")),
      ...(bare
        ? [
            self.organic("rolled sock", 0, 0.085, 0, 0.128, 0.1, 0.138, sockTint, boot, "limb", "cloth"),
            self.organic("shin", 0, 0.21, 0, fit.shin[0], 0.42, fit.shin[1] * 1.05, looksFor(p.faction)[look].skin, boot, "calf", "skin"),
          ]
        : [
            self.organic(
              "puttee",
              0,
              0.155,
              0,
              ...fit.puttee,
              kit ? putteeTint(p.faction as KitFaction, cloth) : puttee,
              boot,
              "puttee",
              modelSurfaceFor("puttee"),
            ),
            self.organic("shin", 0, 0.32, 0, fit.shin[0] * 1.1, 0.34, fit.shin[1] * 1.1, cloth, boot, "trouser", modelSurfaceFor("shin")),
          ]),
    ];
    for (const e of parts) if (e.render) e.render.castShadows = false;
    self.batchGroup = group;
    rig.boot = boot;
  }
  rig.boot.enabled = true;
  rig.boot.setLocalPosition(0.04 - 0.09 * out, -0.85 + 0.48 * out, -0.35 - 0.6 * out);
  rig.boot.setLocalEulerAngles(55 + 45 * out, 0, 4);
  // Heel first, toes up, the knee below the frame.
  // The gun gives way to it, down and to the right.
  const gun = rig.rifle.getLocalPosition();
  rig.rifle.setLocalPosition(gun.x + 0.07 * out, gun.y - 0.09 * out, gun.z + 0.04 * out);
  rig.rifle.rotateLocal(6 * out, -12 * out, -10 * out);
  self.camera.rotateLocal(1.6 * out, 0, -1.2 * out);
}

/** The right leg of a man kicking, over whatever his walk had it doing. */
export function poseKickingLeg(rig: SoldierRig, p: Soldier, tick: number) {
  const out = p.kick && p.hp > 0 ? kickAmount(p.kick, tick) : 0;
  if (!out) return;
  const leg = rig.legs[1];
  leg.hip.setLocalEulerAngles(88 * out, 0, 0);
  leg.knee.setLocalEulerAngles(-70 * (1 - out) * out * 2 - 4, 0, 0);
  leg.ankle.setLocalEulerAngles(8 * out, 0, 0);
}
