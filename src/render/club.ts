// The trench club: on the belt until it is swung (src/club-swing.ts), in the
// figure's hand and in the player's own view.
import * as pc from "playcanvas";
import { clubSwing, type ClubSwing } from "../club-swing";
import { trenchClub } from "../close-quarters";
import { weaponDesign } from "../weapon-design";
import { rifleGeometry } from "../rifle-geometry";
import type { Soldier } from "../sim-types";
import type { Renderer } from "../rendering";
import type { FirstPersonRig, SoldierRig } from "./shared";

function makeClub(self: Renderer, parent: pc.Entity, view: boolean) {
  const design = weaponDesign({ weapon: "club", weaponId: trenchClub })!,
    group = self.batchGroup;
  const club = self.joint(view ? "view club" : "club", parent);
  self.batchGroup = -1;
  try {
    for (const spec of [...design.parts, design.magazine]) {
      const piece = self.riflePart(spec.name, ...spec.at, ...spec.size, spec.tint, club, spec.shape);
      if (spec.rotation) piece.setLocalEulerAngles(...spec.rotation);
      if (!piece.render) continue;
      piece.render.batchGroupId = -1;
      if (!view) continue;
      piece.render.castShadows = false;
      piece.render.meshInstances[0].mesh = self.modelMesh(`rifle-${spec.shape}-view`, () => rifleGeometry(spec.shape, "view"));
    }
  } finally {
    self.batchGroup = group;
  }
  self.mergeRigidParts(club, new Set<pc.GraphNode>(), view);
  return club;
}

/** Turns the club's length (its head down -z) onto the way it points. */
export const clubTurn = (swing: Pick<ClubSwing, "toward">) =>
  new pc.Quat().setFromDirections(pc.Vec3.FORWARD, new pc.Vec3(swing.toward.x, swing.toward.y, swing.toward.z));

// The fist closes round the handle this far behind the club's middle.
const fistAt = 0.2;
function hold(club: pc.Entity, turn: pc.Quat, hand: pc.Vec3) {
  const back = turn.transformVector(new pc.Vec3(0, 0, fistAt));
  club.setLocalPosition(hand.x - back.x, hand.y - back.y, hand.z - back.z);
  club.setLocalRotation(turn);
}

export function poseClub(self: Renderer, rig: SoldierRig, p: Soldier, tick: number) {
  if (!p.club) {
    if (rig.club) rig.club.enabled = false;
    return;
  }
  const club = (rig.club ??= makeClub(self, rig.upper, false));
  club.enabled = true;
  const swing = p.melee && p.hp > 0 ? clubSwing(p.melee, tick, "figure") : null;
  if (swing) hold(club, clubTurn(swing), new pc.Vec3(swing.hand.x, swing.hand.y, swing.hand.z));
  else {
    // Head down through the belt, behind the right hip.
    club.setLocalPosition(0.21, -0.12, 0.13);
    club.setLocalEulerAngles(-78, 0, 8);
  }
}

export function poseViewClub(self: Renderer, rig: FirstPersonRig, swing: ClubSwing | null, hand: pc.Vec3) {
  if (!swing) {
    if (rig.club) rig.club.enabled = false;
    return;
  }
  rig.club ??= makeClub(self, rig.root, true);
  rig.club.enabled = true;
  hold(rig.club, clubTurn(swing), hand);
}

// A pump-action's slide and the left hand on it, drawn back `pull` metres.
// The hand's own place is given back at the start of the next frame.
export function workPump(rig: Pick<SoldierRig, "supportHand" | "supportRest">, pull: number) {
  rig.supportRest ??= { at: rig.supportHand.getLocalPosition().clone(), rotation: rig.supportHand.getLocalRotation().clone() };
  const { at } = rig.supportRest;
  rig.supportHand.setLocalPosition(at.x, at.y, at.z + pull);
}
