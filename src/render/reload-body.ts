// A reload as the others see it, with his back and shoulders in the work: he
// bows over the gun, turns after his hand as it goes down to the pouch at his
// hip, leans on the clip as his thumb presses it home and draws the bolt with
// his shoulder. The timing of a rifle's clip is src/rifle-reload.ts; a weapon
// with a magazine follows the steps its owner sees in his own hands
// (src/view-reload.ts), and the magazine goes with the hand that holds it.
import * as pc from "playcanvas";
import type { WeaponDesign } from "../weapon-design";
import { coverAt, holdAt, knockAt, poseAt, viewReloadPlan, type HoldKey, type ViewReloadPlan } from "../view-reload";
import { armLengths, weaponMount, weaponProfile } from "../weapons";
import { rifleHeight } from "../combat-rules";
import { handlingPath } from "../handling-pose";
import { clipBolt, type ClipPlan } from "../rifle-reload";
import { reloadWork } from "../reload-work";
import type { reloadMotion } from "../soldier-presentation";
import type { Soldier } from "../sim-types";
import type { Renderer } from "../rendering";
import { webleyBreak, type SoldierRig } from "./shared";
import { partHeld } from "./view-reload";

/** The plan of a man changing a magazine, pan or drum; undefined where rounds go in some other way. */
export const swapPlan = (design: WeaponDesign | undefined) => {
  const plan = viewReloadPlan(design);
  return plan?.magazine ? plan : undefined;
};

const turn = new pc.Quat(),
  lowered = new pc.Quat(),
  spot = new pc.Vec3();
/** The pouch on the belt over his right hip, from his chest. */
const pouch = new pc.Vec3(0.3, -0.1, -0.13);
/** The knob of a drawn bolt, on a rifle with no shape of its own. */
const boltAt = new pc.Vec3(0.1, 0.08, 0.22);

/** Where the knob is as the bolt is turned up and drawn, in the rifle's frame. */
function knobAt(design: WeaponDesign | undefined, clip: ClipPlan | undefined, t: number) {
  if (!design || !clip) return boltAt;
  const { lift, pull } = clipBolt(clip, t),
    [x, y, z] = design.actionOrigin,
    at = new pc.Vec3(...design.boltGrip);
  turn.setFromEulerAngles(0, 0, (design.lift ?? 65) * lift).transformVector(at, at);
  return at.add(spot.set(x, y, z + pull * design.travel));
}

/** Puts the pan, drum or box back on its gun. */
export function seatMagazine(rig: Pick<SoldierRig, "magazine" | "magazineSeat" | "leftReload">) {
  rig.leftReload = undefined;
  const seat = rig.magazineSeat;
  if (!seat?.off) return;
  rig.magazine.setLocalPosition(seat.at);
  rig.magazine.setLocalRotation(seat.turn);
  seat.off = false;
}

/** The whole reload this frame: the gun in his arms, his back, and the hand that works. */
export function poseReload(
  self: Renderer,
  rig: SoldierRig,
  p: Soldier,
  loading: NonNullable<ReturnType<typeof reloadMotion>>,
  swap: ViewReloadPlan | undefined,
  lean: number,
) {
  const { progress: t, lower } = loading,
    design = rig.design;
  // From wherever he carried it down to where he works on it, and back.
  const down = design?.reload === "shells" ? lower : 1,
    w = lower / down;
  rig.rifle.setLocalPosition(
    spot.lerp(
      rig.rifle.getLocalPosition(),
      new pc.Vec3(weaponMount.x - 0.05 * down, 0.36 - 0.14 * down + rifleHeight(self.map) - 1.45, weaponMount.z + 0.15 * down),
      w,
    ),
  );
  rig.rifle.setLocalRotation(
    turn.slerp(rig.rifle.getLocalRotation(), lowered.setFromEulerAngles(-24 * down - lean, 10 * down, -28 * down), w),
  );
  if (swap && design) return poseSwap(self, rig, design, swap, t, p);
  const service = p.weapon === "serviceRifle",
    clip = loading.plan,
    work = reloadWork(loading, design?.reload);
  // Bowed over the open action, turned after his hand, his weight on the clip and his shoulder in the bolt.
  rig.body.rotateLocal(-4 * work.bow, 0, 0);
  rig.upper.rotateLocal(
    -7 * work.bow - 7 * work.fetch - 6 * work.push,
    -19 * work.fetch - 9 * work.draw + 5 * work.bow,
    -8 * work.fetch - 3 * work.draw,
  );
  const shoulder = rig.arms[1].shoulder.getLocalPosition();
  rig.arms[1].shoulder.setLocalPosition(
    shoulder.x,
    shoulder.y - 0.035 * work.fetch + 0.025 * work.push,
    shoulder.z + 0.04 * work.fetch + 0.03 * work.draw - 0.03 * work.push,
  );
  // The butt is tucked under his arm, and the gun gives to the hand that works it.
  const at = rig.rifle.getLocalPosition();
  rig.rifle.setLocalPosition(at.x, at.y + 0.03 * work.bow - 0.03 * work.push, at.z - 0.02 * work.bow + 0.035 * work.draw);
  rig.rifle.rotateLocal(7 * work.bow - 5 * work.push + 5 * work.fetch, 0, 7 * work.draw - 5 * work.fetch);
  const frame = rig.rifle.getLocalTransform(),
    onGun = (v: pc.Vec3, offset?: readonly number[]) =>
      frame.transformPoint(offset ? v.clone().add(spot.set(offset[0], offset[1], offset[2])) : v),
    trigger = onGun(new pc.Vec3(...(design?.trigger ?? ([0, -0.03, 0.14] as const)))),
    feed = design?.feed ? new pc.Vec3(...design.feed) : service ? new pc.Vec3(0.025, 0.16, 0.06) : new pc.Vec3(0.025, -0.23, 0.14);
  if (design?.feed && design.reload === "revolver") {
    const pivot = new pc.Vec3(...design.actionOrigin);
    feed.sub(pivot);
    new pc.Quat().setFromEulerAngles(webleyBreak * lower, 0, 0).transformVector(feed, feed);
    feed.add(pivot);
  }
  const well = onGun(feed),
    knob = knobAt(design, clip, t),
    bolt = onGun(knob);
  const keys = clip
    ? clip.keys.map((k) => ({
        t: k.t,
        contact: k.contact,
        p:
          k.at === "feed"
            ? onGun(feed, k.offset)
            : k.at === "bolt"
              ? onGun(knob, k.offset)
              : (k.at === "belt" ? pouch : trigger).clone().add(new pc.Vec3(...(k.offset ?? [0, 0, 0]))),
      }))
    : design?.reload === "shells"
      ? [
          { t: 0, p: pouch },
          { t: 0.52, p: well, contact: true },
          { t: 0.7, p: well.clone().add(new pc.Vec3(0, 0.03, -0.05)), contact: true },
          { t: 1, p: pouch },
        ]
      : service
        ? [
            { t: 0, p: trigger },
            { t: 0.14, p: bolt, contact: true },
            { t: 0.32, p: pouch },
            { t: 0.48, p: well, contact: true },
            { t: 0.65, p: well.clone().add(new pc.Vec3(0, -0.09, 0)), contact: true },
            { t: 0.84, p: bolt, contact: true },
            { t: 1, p: trigger },
          ]
        : [
            { t: 0, p: trigger },
            { t: 0.18, p: well },
            { t: 0.4, p: pouch },
            { t: 0.64, p: well, contact: true },
            { t: 0.79, p: bolt },
            { t: 1, p: trigger },
          ];
  const sampled = handlingPath(keys, t),
    hand = new pc.Vec3(sampled.x, sampled.y, sampled.z);
  // His hand stays on the knob for as long as the bolt moves.
  if (clip) hand.lerp(hand, bolt, clipBolt(clip, t).reach);
  if (work.stroke !== undefined) hand.lerp(pouch, well, work.stroke);
  self.poseArm(rig, 1, hand, armLengths.upper, armLengths.forearm);
}

/** A magazine changed: the old one off and down to the bag, a full one up and on, and the gun cocked. */
function poseSwap(self: Renderer, rig: SoldierRig, design: WeaponDesign, plan: ViewReloadPlan, t: number, p: Soldier) {
  const seat = (rig.magazineSeat ??= {
      at: rig.magazine.getLocalPosition().clone(),
      turn: rig.magazine.getLocalRotation().clone(),
      off: false,
    }),
    // The MP 18's drum and a pistol's box are the left hand's work, the rest the right's.
    left = plan.left.some((k) => k.on === "magazine"),
    side = left ? -1 : 1,
    work = coverAt([0.01, 0.13, 0.9, 1], t),
    // Down to the bag at his hip for the full one.
    away = coverAt([0.22, 0.36, 0.44, 0.58], t),
    cock = coverAt([0.8, 0.87, 0.9, 0.97], t),
    knock = knockAt(plan, t, weaponProfile(p).reloadTicks / 30);
  // Bowed over the gun, turned after his hand as it goes to the bag, and his shoulder put into the cocking.
  rig.body.rotateLocal(-5 * work, 0, 0);
  rig.upper.rotateLocal(-9 * work - 9 * away - 3 * knock, side * -20 * away - 14 * cock + 6 * work, side * -7 * away);
  const at = rig.rifle.getLocalPosition();
  rig.rifle.setLocalPosition(at.x - 0.03 * work, at.y + 0.05 * work - 0.018 * knock, at.z - 0.06 * work + 0.05 * cock);
  // Rolled over towards the hand that works.
  rig.rifle.rotateLocal(12 * work - 3 * knock, 0, left ? 10 * work + 8 * away : 42 * work - 14 * away);
  const pose = poseAt(plan.magazine!, t);
  rig.magazine.setLocalPosition(spot.set(...pose.at).add(seat.at));
  rig.magazine.setLocalRotation(turn.setFromEulerAngles(...pose.turn).mul(seat.turn));
  seat.off = true;
  const grip = new pc.Vec3(...(design.trigger ?? ([0, -0.03, 0.14] as const)));
  self.poseArm(rig, 1, swapHand(rig, design, plan, plan.right, t, 1, grip), armLengths.upper, armLengths.forearm);
  rig.leftReload = left ? swapHand(rig, design, plan, plan.left, t, 0, rig.supportHand.getLocalPosition()) : undefined;
}

/** Where one hand is in a change of magazine; what it carries stays in it where the arm ends. */
function swapHand(
  rig: SoldierRig,
  design: WeaponDesign,
  plan: ViewReloadPlan,
  keys: readonly HoldKey[],
  t: number,
  arm: 0 | 1,
  home: pc.Vec3,
) {
  const hold = holdAt(keys, t),
    parts = { design, plan, t, bolt: rig.bolt, magazineAt: rig.magazineSeat!.at },
    from = partHeld(hold.from, home, parts),
    wanted = from.lerp(from, partHeld(hold.to, home, parts), hold.u),
    frame = rig.rifle.getLocalTransform(),
    hand = frame.transformPoint(wanted),
    shoulder = rig.arms[arm].shoulder.getLocalPosition(),
    reach = armLengths.upper + armLengths.forearm - 0.01,
    far = hand.distance(shoulder);
  if (far > reach) {
    hand
      .sub(shoulder)
      .mulScalar(reach / far)
      .add(shoulder);
    if (hold.from.on === "magazine" && hold.to.on === "magazine") {
      const held = frame.clone().invert().transformPoint(hand).sub(wanted);
      rig.magazine.setLocalPosition(held.add(rig.magazine.getLocalPosition()));
    }
  }
  return hand;
}

/** After his left arm is back on the forend: on the magazine instead, where that hand changes it. */
export function poseLeftReload(self: Renderer, rig: SoldierRig) {
  if (rig.leftReload) self.poseArm(rig, 0, rig.leftReload, armLengths.upper, armLengths.forearm);
}
