// The bomb in the player's own fist before he throws it, and the smoke canister:
// made in Blender (art/explosives.py), or in code while that can't be had.
import * as pc from "playcanvas";
import { bombModel } from "../bomb-geometry";
import type { GrenadeLook } from "../grenade-look";
import type { Renderer } from "../rendering";
import { hangPiece } from "./blender-gun";
import { addBomb } from "./thrown-bombs";

/** A little over life size, as his hands and guns are. */
const inHand = 1.2;

/** Says whether it is the one made in Blender. */
export function heldBomb(self: Renderer, joint: pc.Entity, bomb: GrenadeLook): boolean {
  const made = bomb.shape !== "stick" && hangPiece(self, "explosives", bomb.shape, joint);
  if (made) {
    made.setLocalPosition(0, 0.015, 0);
    // The cast ball is drawn large to be seen in the air; at that size no hand would close on it.
    const size = bomb.shape === "ball" ? 0.92 : inHand;
    made.setLocalScale(size, size, size);
    return true;
  }
  if (bomb.shape === "tin") {
    // A jam tin bound with wire, its fuse standing out of the lid.
    self.cube("held jam tin", 0, 0.015, 0, 0.09, 0.12, 0.09, bomb.body, false, joint);
    for (const y of [-0.02, 0.05]) self.cube("held jam tin wire", 0, y, 0, 0.096, 0.012, 0.096, "#6d5f47", false, joint);
    self.cube("held jam tin fuse", 0.015, 0.11, 0, 0.012, 0.07, 0.012, bomb.fuse, false, joint, 12);
  } else if (bomb.shape === "ball") {
    const ball = new pc.Entity("held cricket-ball bomb");
    ball.addComponent("render", { type: "sphere", material: self.material(bomb.body) });
    ball.setLocalPosition(0, 0.015, 0);
    ball.setLocalScale(0.11, 0.11, 0.11);
    joint.addChild(ball);
    self.cube("held bomb fuse", 0, 0.075, 0, 0.025, 0.03, 0.025, bomb.fuse, false, joint);
  } else if (bomb.shape === "stick") {
    // Held by the handle, the can over the fist and leaning away.
    const stick = self.joint("held stick grenade", joint, 0, 0.055, -0.01);
    stick.setLocalEulerAngles(-18, 0, -14);
    return addBomb(self, stick, "stick", bombModel("stick", bomb.body, bomb.fuse), 1, true);
  } else {
    // A cast-iron segmented bomb: the body cut into a grid of squares, a
    // base plug, the striker lever down its side and the ring of the pin.
    self.riflePart("held grenade shell", 0, 0.015, 0, 0.1, 0.13, 0.1, "dark", joint, "knob");
    for (const y of [-0.025, 0.015, 0.055])
      self.riflePart(
        "held grenade groove",
        0,
        y,
        0,
        0.1 * Math.sqrt(1 - (y - 0.015) ** 2 / 0.0042),
        0.006,
        0.1 * Math.sqrt(1 - (y - 0.015) ** 2 / 0.0042),
        "steel",
        joint,
        "shroud",
      );
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4;
      self
        .riflePart("held grenade rib", 0, 0.015, 0, 0.103, 0.125, 0.006, "steel", joint, "knob")
        .setLocalEulerAngles(0, (a * 180) / Math.PI, 0);
    }
    self.riflePart("held grenade base plug", 0, -0.052, 0, 0.04, 0.014, 0.04, "edge", joint, "shroud");
    self.riflePart("held grenade striker top", 0, 0.08, 0, 0.032, 0.02, 0.032, "steel", joint, "shroud");
    self.riflePart("held grenade lever", 0.042, 0.04, 0, 0.012, 0.09, 0.022, "steel", joint, "slot").setLocalEulerAngles(0, 0, 12);
    self.riflePart("held grenade pin", -0.012, 0.085, 0, 0.032, 0.032, 0.008, "edge", joint, "hood");
  }
  return false;
}

export function heldSmoke(self: Renderer, joint: pc.Entity) {
  const made = hangPiece(self, "explosives", "canister", joint);
  if (made) {
    made.setLocalPosition(0, 0.025, 0);
    made.setLocalScale(inHand, inHand, inHand);
    return;
  }
  self.riflePart("held smoke canister", 0, 0.025, 0, 0.085, 0.16, 0.085, "edge", joint, "shroud");
  self.cube("held smoke cap", 0, 0.115, 0, 0.05, 0.025, 0.05, "#414d29", false, joint);
}
