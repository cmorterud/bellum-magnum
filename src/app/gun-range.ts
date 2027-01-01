// A firing range for checking how a shot feels, frame by frame: one man stood
// in front of the player, a weapon in the player's hands, and the page's clock
// stepped by parts of a tick. Render reviews only (tools/gun-film.mjs).
import type * as pc from "playcanvas";
import { foundWeapon } from "../close-quarters";
import { idle } from "../command";
import { armWith } from "../weapon-drops";
import { groundHeight } from "../map";
import type { FirstPersonRig } from "../render/shared";
import { weaponProfile } from "../weapons";
import { equipLoadout, type FactionId, type Loadout } from "../loadouts";
import type { FittingId } from "../gun-fittings";
import type { Game } from "../simulation";
import { buttons } from "./buttons";

export interface RangeTarget {
  distance: number;
  hp?: number;
  /** Where on him the sights lie, metres above his feet. */
  height?: number;
  side?: number;
  /** For stills: only the last few steps are drawn, which is most of the time a picture takes without a graphics card. */
  still?: boolean;
  /** What the player has fitted to his gun. */
  fitting?: FittingId;
}
export type Arms = (faction: FactionId, loadout: Loadout | "flame", slot: "primary" | "sidearm", aimed: boolean) => unknown;

/** The page the range is set up on (src/main.ts). */
export interface RangePage {
  readonly game: Game;
  yaw: number;
  pitch: number;
  stepSimulation: () => void;
  drawReview: (alpha: number, dt: number) => void;
  readonly renderer: { firstPersonRig?: FirstPersonRig | null; camera: pc.Entity; app: pc.AppBase };
}

export function gunRange(page: RangePage, arms: () => Arms) {
  let drawn = 1;
  // Level, open ground: nothing between the two men, and none of it a slope.
  const openGround = (distance: number) => {
    const { game } = page;
    const size = game.map.playArea ?? { width: game.map.width, depth: game.map.depth };
    for (let x = -size.width / 2 + 12; x < size.width / 2 - 12; x += 3)
      for (let z = -size.depth / 2 + 12; z < size.depth / 2 - 12; z += 3)
        for (let turn = 0; turn < 8; turn++) {
          const yaw = (turn * Math.PI) / 4,
            y = groundHeight(x, z, game.map),
            at = (d: number, side: number) => ({
              x: x + Math.sin(yaw) * d + Math.cos(yaw) * side,
              z: z - Math.cos(yaw) * d + Math.sin(yaw) * side,
            });
          const clear = [-0.7, 0, 0.7].every((side) => {
            const from = at(0, side),
              to = at(distance + 6, side);
            if (Math.abs(to.x) > size.width / 2 - 4 || Math.abs(to.z) > size.depth / 2 - 4) return false;
            for (let d = 0; d <= distance + 1; d += 1) {
              const p = at(d, side);
              if (Math.abs(groundHeight(p.x, p.z, game.map) - y) > 0.12 + d * 0.012) return false;
            }
            return [0.5, 1.65].every((h) => game.collision.ray({ ...from, y: y + h }, { ...to, y: y + h }) >= 0.99);
          });
          if (clear) return { x, z, y, yaw };
        }
    throw Error("No open ground on this map");
  };
  return {
    /** Arms the player and stands a man before him, everyone else out of the way. */
    stand(
      faction: FactionId,
      loadout: Loadout | "flame" | "shotgun" | "smg",
      slot: "primary" | "sidearm",
      aimed: boolean,
      target: RangeTarget,
    ) {
      const g = page.game,
        p = g.localPlayer,
        man = g.players.find((q) => q.team !== p.team)!;
      Object.assign(p, openGround(target.distance));
      for (const q of g.players)
        if (q !== p && q !== man)
          Object.assign(q, { x: p.x - Math.sin(p.yaw) * 60, z: p.z + Math.cos(p.yaw) * 60, protectedUntil: Infinity });
      const found = loadout === "shotgun" || loadout === "smg" ? foundWeapon(loadout) : undefined;
      arms()(faction, found ? "rifleman" : (loadout as Loadout | "flame"), slot, aimed);
      if (found) armWith(g, p, found);
      p.fitting = target.fitting;
      equipLoadout(man, "rifleman");
      const x = p.x + Math.sin(p.yaw) * target.distance,
        z = p.z - Math.cos(p.yaw) * target.distance;
      Object.assign(man, {
        ...{ x, z, y: groundHeight(x, z, g.map), vx: 0, vz: 0, hp: target.hp ?? 100, yaw: p.yaw + Math.PI, pitch: 0 },
        ...{ protectedUntil: 0, downed: null, downedThisLife: false, crouched: false, prone: false, woundMarks: [], lastHit: null },
        command: idle(),
      });
      const side = target.side ?? 0,
        yaw = p.yaw + Math.atan2(side, target.distance),
        pitch = Math.atan2(man.y + (target.height ?? 1.25) - (p.y + 1.65), target.distance);
      Object.assign(p, { yaw, pitch, nextShot: 0, ammo: Math.max(1, p.ammo) });
      page.yaw = yaw;
      page.pitch = pitch;
      buttons.fire = buttons.triggerDown = false;
      buttons.aim = aimed;
      g.commandOverride = (_, q) => ({ ...idle(), yaw: q.yaw });
      for (let i = 0; i < 24; i++) {
        page.stepSimulation();
        if (!target.still || i >= 20) page.drawReview(1, target.still ? 1 / 5 : 1 / 30);
      }
      drawn = 1;
      return { weapon: p.weaponId, man: man.id, tick: g.tick };
    },
    trigger(held: boolean) {
      buttons.fire = buttons.triggerDown = held;
    },
    /** Holds the player's reload at one moment, 0 to 1, from an empty magazine unless told what is left in it. */
    load(progress: number, left = 0) {
      const p = page.game.localPlayer;
      buttons.aim = false;
      p.ammo = left;
      p.reserve = Math.max(p.reserve, 20);
      p.reloadAt = page.game.tick + (1 - progress) * weaponProfile(p).reloadTicks;
      for (let i = 0; i < 2; i++) page.drawReview(1, 1 / 4);
    },
    /** Puts the world away and leaves the gun, the hands and the light: a picture then takes a second, not ten. */
    alone() {
      const { app, camera } = page.renderer;
      for (const node of app.root.children as pc.Entity[]) if (node !== camera && !node.findComponent("light")) node.enabled = false;
    },
    /** The gun and the hands as they are now, seen from round about: degrees the camera goes to the right of them and above them. */
    round(right: number, above: number, distance = 0.7, hand: 0 | 1 = 0) {
      const { camera, app, firstPersonRig: rig } = page.renderer;
      if (!rig) return;
      const { x, y, z } = rig.root.getLocalPosition(),
        turn = rig.root.getLocalRotation().clone();
      rig.root.rotateLocal(0, -right, 0);
      const pitch = turn.clone().setFromAxisAngle(camera.right.clone().set(1, 0, 0), above);
      rig.root.setLocalRotation(pitch.mul(rig.root.getLocalRotation()));
      const to = camera.getPosition().clone().add(camera.forward.clone().mulScalar(distance));
      rig.root.setPosition(
        rig.root
          .getPosition()
          .clone()
          .add(to.sub((rig.hands?.[hand].skin ?? rig.supportHand).getPosition())),
      );
      rig.root.enabled = true;
      app.render();
      rig.root.setLocalPosition(x, y, z);
      rig.root.setLocalRotation(turn);
    },
    /** What the gun in the player's hands costs to draw, his arms left out. */
    cost() {
      const rig = page.renderer.firstPersonRig,
        cost = { draws: 0, triangles: 0 };
      for (const r of (rig?.rifle.findComponents("render") ?? []) as pc.RenderComponent[]) {
        if (r.entity.path.includes("left hand grip")) continue;
        for (const m of r.meshInstances) {
          cost.draws++;
          cost.triangles += (m.mesh!.primitive[0].count ?? 0) / 3;
        }
      }
      return cost;
    },
    /** Moves the clock on by a share of a tick and draws it, as a fast display would. `turn`: radians to the right. */
    frame(share = 0.5, turn = 0) {
      page.yaw += turn;
      drawn += share;
      if (drawn > 1.0001) {
        drawn -= 1;
        page.stepSimulation();
      }
      page.drawReview(drawn, share / 30);
      const { game } = page,
        man = game.players.find((q) => q.team !== game.localPlayer.team)!;
      return { tick: game.tick - 1 + drawn, hp: man.hp, downed: !!man.downed };
    },
  };
}
