// Draws the reloads of src/view-reload.ts on the first-person weapon: the
// magazine, loader and feed cover in the weapon's frame, and both hands on
// whichever part they are working.
import * as pc from "playcanvas";
import { presentToward } from "../blade-view";
import { reloadMotion } from "../soldier-presentation";
import type { Soldier } from "../sim-types";
import type { ViewHandPose } from "../view-hand";
import { coverAt, holdAt, knockAt, loaderShown, poseAt, type HoldKey, type ViewReloadPlan } from "../view-reload";
import { weaponDesign, type WeaponDesign } from "../weapon-design";
import { weaponProfile } from "../weapons";
import type { FirstPersonRig, SoldierRig } from "./shared";
import { viewCopy } from "./view-copy";

export interface ReloadView {
  plan?: ViewReloadPlan;
  magazineAt: pc.Vec3;
  magazineTurn: pc.Quat;
  // A copy of what the hand carries, in the weapon's own frame.
  loader?: pc.Entity;
  loaderScale: pc.Vec3;
  rounds?: pc.Entity;
  cover?: pc.Entity;
  // Shell by shell the gun stays up between rounds: how far up it is, and
  // where the hand last was, so it eases off the last shell.
  raised: number;
  hand: pc.Vec3;
}
/** This frame's reload, or the gun still coming down from one. */
export interface ReloadFrame {
  plan: ViewReloadPlan;
  t: number;
  weight: number;
  active: boolean;
  at: readonly [number, number, number];
  turn: readonly [number, number, number];
}

const turned = new pc.Quat(),
  tip = new pc.Vec3();

/** Before the clone's parts are merged: the loader copied off the figure's hand. */
export function reloadLoader(source: SoldierRig, rifle: pc.Entity, plan: ViewReloadPlan | undefined) {
  if (!plan?.loader) return undefined;
  const loader = viewCopy(source.reloadMagazine);
  loader.name = "view loader";
  rifle.addChild(loader);
  loader.setLocalScale(0, 0, 0);
  return loader;
}
export function reloadView(
  rig: FirstPersonRig,
  source: SoldierRig,
  loader: pc.Entity | undefined,
  plan: ViewReloadPlan | undefined,
): ReloadView {
  return {
    ...(plan && { plan }),
    magazineAt: rig.magazine.getLocalPosition().clone(),
    magazineTurn: rig.magazine.getLocalRotation().clone(),
    loader,
    loaderScale: source.reloadMagazineScale.clone(),
    rounds: (loader?.findByName("clip rounds") as pc.Entity | null) ?? undefined,
    cover: (rig.rifle.findByName("feed cover") as pc.Entity | null) ?? undefined,
    raised: 0,
    hand: new pc.Vec3(),
  };
}

/** Swings a feed cover up about its front edge. */
export function swingCover(rifle: pc.Entity, cover: NonNullable<WeaponDesign["cover"]>, amount: number, hinge?: pc.Entity) {
  const joint = hinge ?? (rifle.findByName("feed cover") as pc.Entity | null);
  joint?.setLocalEulerAngles(-cover.open * amount, 0, 0);
}

/** How the reload holds the gun this frame; call once a frame, before the gun is placed. */
export function reloadFrame(rig: FirstPersonRig, p: Soldier, tick: number, dt: number): ReloadFrame | undefined {
  const view = rig.reload,
    plan = view?.plan;
  if (!plan) return undefined;
  const loading = reloadMotion(p, tick),
    byShell = weaponDesign(p)?.reload === "shells";
  view.raised = presentToward(view.raised, loading && byShell ? 1 : 0, dt);
  if (!loading && view.raised < 0.004) return undefined;
  const t = loading?.progress ?? 0,
    weight = byShell ? view.raised : loading ? 1 : 0;
  if (!weight && !loading) return undefined;
  const { at, turn } = poseAt(plan.hold, t),
    knock = loading ? knockAt(plan, t, weaponProfile(p).reloadTicks / 30) : 0;
  return {
    plan,
    t,
    weight,
    active: !!loading,
    at: [at[0] * weight, at[1] * weight - knock * 0.008, at[2] * weight + knock * 0.004],
    turn: [turn[0] * weight + knock * 1.6, turn[1] * weight, turn[2] * weight + knock * 1.2],
  };
}

/** Where a hand on one part of a weapon being reloaded is, in the weapon's frame. */
export function partHeld(
  key: HoldKey,
  home: pc.Vec3,
  w: {
    design?: WeaponDesign;
    plan: ViewReloadPlan;
    t: number;
    bolt: pc.Entity;
    magazineAt: pc.Vec3;
    own?: readonly [number, number, number];
  },
  active = true,
) {
  const offset = new pc.Vec3(...(key.at ?? (key.on === "bolt" ? (w.design?.boltGrip ?? ([0.06, 0, 0] as const)) : ([0, 0, 0] as const))));
  if (w.own) offset.add(tip.set(...w.own));
  if (key.on === "home") return home.clone();
  if (key.on === "point") return offset;
  if (key.on === "bolt") return w.bolt.getLocalTransform().transformPoint(offset);
  if (key.on === "cover") {
    const { hinge, size, open } = w.design!.cover!;
    turned.setFromEulerAngles(-open * (active ? coverAt(w.plan.cover, w.t) : 0), 0, 0);
    return turned.transformVector(offset.add(new pc.Vec3(0.01, 0.018, size[2] - 0.01))).add(new pc.Vec3(...hinge));
  }
  if (key.on === "magazine") {
    const pose = poseAt(w.plan.magazine!, w.t);
    turned.setFromEulerAngles(...pose.turn).transformVector(offset, offset);
    return offset.add(w.magazineAt).add(new pc.Vec3(...pose.at));
  }
  // The loader's track runs on where it is not drawn, and the hand with it.
  const pose = poseAt(w.plan.loader!.keys, w.t),
    spot = offset.add(new pc.Vec3(...pose.at));
  return w.plan.loader!.on === "barrel" ? w.bolt.getLocalTransform().transformPoint(spot) : spot;
}

/** Places the moving parts, and says where both hands are (in the weapon's frame). */
export function drawReload(rig: FirstPersonRig, source: SoldierRig, frame: ReloadFrame | undefined, p: Soldier, tick: number) {
  const view = rig.reload,
    design = source.design;
  if (!view?.plan) return undefined;
  const plan = frame?.active ? frame.plan : undefined,
    t = frame?.t ?? 0;
  rig.reloadMagazine.setLocalScale(0, 0, 0);
  if (plan?.magazine) {
    const { at, turn } = poseAt(plan.magazine, t);
    rig.magazine.setLocalScale(source.magazineScale);
    rig.magazine.setLocalPosition(tip.set(...at).add(view.magazineAt));
    rig.magazine.setLocalRotation(turned.setFromEulerAngles(...turn).mul(view.magazineTurn));
  } else if (!frame && view.plan.magazine) {
    rig.magazine.setLocalPosition(view.magazineAt);
    rig.magazine.setLocalRotation(view.magazineTurn);
  }
  // The Lewis turns its pan by a rib for every round.
  if (!frame?.active && design?.reload === "pan") {
    const turn = Math.min(1, (tick - p.lastShotAt) / 2.5);
    rig.magazine.setLocalRotation(turned.setFromEulerAngles(0, turn * 18, 0).mul(view.magazineTurn));
  }
  if (design?.cover) swingCover(rig.rifle, design.cover, coverAt(plan?.cover, t), view.cover);
  if (view.loader) {
    const loader = plan?.loader;
    if (loader && loaderShown(loader, t)) {
      const { at, turn } = poseAt(loader.keys, t);
      view.loader.setLocalScale(view.loaderScale);
      view.loader.setLocalPosition(...at);
      view.loader.setLocalEulerAngles(...turn);
      if (loader.on === "barrel") {
        view.loader.setLocalPosition(rig.bolt.getLocalTransform().transformPoint(view.loader.getLocalPosition()));
        view.loader.setLocalRotation(turned.copy(rig.bolt.getLocalRotation()).mul(view.loader.getLocalRotation()));
      }
      view.rounds?.setLocalScale(loader.empty !== undefined && t >= loader.empty ? pc.Vec3.ZERO : pc.Vec3.ONE);
    } else view.loader.setLocalScale(0, 0, 0);
  }
  if (!frame) return undefined;
  const trigger = new pc.Vec3(...(rig.own?.trigger ?? design?.trigger ?? ([0, -0.03, 0.14] as const))),
    grip = rig.supportHand.getLocalPosition().clone();
  const at = (key: HoldKey, home: pc.Vec3) =>
    partHeld(
      key,
      home,
      { design, plan: frame.plan, t, bolt: rig.bolt, magazineAt: view.magazineAt, own: rig.own?.holds?.[key.on] },
      !!plan,
    );
  const reach = (keys: readonly HoldKey[], home: pc.Vec3): { at: pc.Vec3; pose?: ViewHandPose; away: boolean } => {
    const hold = holdAt(keys, t),
      from = at(hold.from, home);
    return {
      at: from.lerp(from, at(hold.to, home), hold.u),
      pose: hold.pose,
      away: hold.from.on !== "home" || hold.to.on !== "home",
    };
  };
  const right = reach(frame.plan.right, trigger),
    left = reach(frame.plan.left, grip);
  if (frame.active) view.hand.copy(right.at);
  else right.at.copy(view.hand);
  if (frame.weight < 1) right.at.lerp(trigger, right.at, frame.weight);
  return { right, left };
}
