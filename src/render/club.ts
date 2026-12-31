// The trench club: on the belt until it is swung (src/club-swing.ts), in the
// figure's hand and in the player's own view.
import * as pc from "playcanvas";
import { clubCarried, clubSwing, type ClubSwing } from "../club-swing";
import { trenchClub } from "../close-quarters";
import { weaponDesign } from "../weapon-design";
import { rifleGeometry } from "../rifle-geometry";
import type { Soldier } from "../sim-types";
import type { Renderer } from "../rendering";
import { armLengths } from "../weapons";
import { fitBlenderMelee } from "./blender-gun";
import { freeLeftHand } from "./casualties";
import { supportForearmLength, supportUpperLength, type FirstPersonRig, type SoldierRig } from "./shared";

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
  if (view) fitBlenderMelee(self, club, "club");
  return club;
}

// A trench knife: the blade ahead of the fist, down -z as the club's head is.
function makeKnife(self: Renderer, parent: pc.Entity, view: boolean) {
  const group = self.batchGroup,
    knife = self.joint(view ? "view knife" : "knife", parent);
  self.batchGroup = -1;
  const parts = [
    self.cube("knife blade", 0, 0, -0.06, 0.007, 0.03, 0.19, "#a9b0b4", false, knife),
    self.cube("knife guard", 0, 0, 0.04, 0.016, 0.075, 0.012, "#3a3d3f", false, knife),
    self.cube("knife grip", 0, 0, 0.1, 0.026, 0.032, 0.11, "#4b3424", false, knife),
  ];
  if (view) for (const e of parts) if (e.render) e.render.castShadows = false;
  self.batchGroup = group;
  if (view) fitBlenderMelee(self, knife, "knife");
  return knife;
}

/** Turns the club's length (its head down -z) onto the way it points. */
export const clubTurn = (swing: Pick<ClubSwing, "toward">) =>
  new pc.Quat().setFromDirections(pc.Vec3.FORWARD, new pc.Vec3(swing.toward.x, swing.toward.y, swing.toward.z));

// The fist closes round the handle this far behind the club's middle.
const fistAt = 0.2,
  knifeFist = 0.1;
function hold(club: pc.Entity, turn: pc.Quat, hand: pc.Vec3, at = fistAt) {
  const back = turn.transformVector(new pc.Vec3(0, 0, at));
  club.setLocalPosition(hand.x - back.x, hand.y - back.y, hand.z - back.z);
  club.setLocalRotation(turn);
}

export function poseClub(self: Renderer, rig: SoldierRig, p: Soldier, tick: number) {
  const swing = p.melee && p.hp > 0 ? clubSwing(p.melee, tick, "figure") : null;
  if (rig.knife) rig.knife.enabled = !!swing?.knife;
  if (swing?.knife)
    hold(
      (rig.knife ??= makeKnife(self, rig.upper, false)),
      clubTurn(swing),
      new pc.Vec3(swing.hand.x, swing.hand.y, swing.hand.z),
      knifeFist,
    );
  if (!p.club) {
    if (rig.club) rig.club.enabled = false;
    return;
  }
  const club = (rig.club ??= makeClub(self, rig.upper, false));
  club.enabled = true;
  if (swing && !swing.knife) hold(club, clubTurn(swing), new pc.Vec3(swing.hand.x, swing.hand.y, swing.hand.z));
  else {
    // Head down through the belt, behind the right hip.
    club.setLocalPosition(0.21, -0.12, 0.13);
    club.setLocalEulerAngles(-78, 0, 8);
  }
}

/** The rifle across his back, the club in his right fist and the left arm free (Soldier.slung). */
export function poseSlung(self: Renderer, rig: SoldierRig, p: Soldier, tick: number) {
  const swing = clubCarried(p.melee, tick, "figure"),
    fist = new pc.Vec3(swing.hand.x, swing.hand.y, swing.hand.z);
  rig.rifle.setLocalPosition(0.05, 0.28, 0.24);
  rig.rifle.setLocalEulerAngles(72, 0, 28);
  self.poseArm(rig, 1, fist, armLengths.upper, armLengths.forearm);
  self.poseArm(rig, 0, new pc.Vec3(-0.3, -0.06 + 0.04 * Math.sin(rig.phase), -0.14), supportUpperLength, supportForearmLength);
  freeLeftHand(rig);
  if (rig.club && !swing.knife) hold(rig.club, clubTurn(swing), fist);
}

export function poseViewClub(self: Renderer, rig: FirstPersonRig, swing: ClubSwing | null, hand: pc.Vec3) {
  if (rig.club) rig.club.enabled = !!swing && !swing.knife;
  if (rig.knife) rig.knife.enabled = !!swing?.knife;
  if (!swing) return;
  if (swing.knife) return hold((rig.knife ??= makeKnife(self, rig.root, true)), clubTurn(swing), hand, knifeFist);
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
