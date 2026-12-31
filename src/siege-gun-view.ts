// The great guns drawn and fired (src/siege-guns.ts). Presentation only: a
// still carriage and one moving barrel each, and a shot on the timetable.
import * as pc from "playcanvas";
import type { ArchitectureMesh } from "./architecture-geometry";
import type { BattleFx } from "./battle-fx";
import { fieldGunMuzzle } from "./muzzle-blast";
import type { RenderScene } from "./render/scene";
import { siegeGunMeshes } from "./siege-gun-shapes";
import { gunsBlown, siegeGunBase, siegeGunRules, siegeMuzzle, siegeShotAt, type SiegeGun } from "./siege-guns";
import type { WeaponFx } from "./weapon-fx";

/** What the view borrows from the renderer to build with. */
export interface SiegeGunKit {
  root: pc.Entity;
  mesh(key: string, data: ArchitectureMesh): pc.Mesh;
  material(surface: ArchitectureMesh["surface"]): pc.Material;
  fx(): WeaponFx;
  battle(): BattleFx;
}

export class SiegeGunView {
  private guns: { gun: SiegeGun; base: number; barrel: pc.Entity; rest: pc.Vec3; fired?: number }[];
  constructor(
    private kit: SiegeGunKit,
    map: RenderScene["map"],
  ) {
    this.guns = (map.siegeGuns ?? []).map((gun, n) => {
      const rules = siegeGunRules[gun.model],
        base = siegeGunBase(gun, map),
        parts = siegeGunMeshes(gun.model);
      const root = new pc.Entity(`siege gun ${n}`);
      root.setLocalPosition(gun.x, base, gun.z);
      root.setLocalEulerAngles(0, gun.facing > 0 ? 0 : 180, 0);
      kit.root.addChild(root);
      const draw = (e: pc.Entity, name: string, sheets: ArchitectureMesh[]) =>
        e.addComponent("render", {
          meshInstances: sheets.map(
            (d) => new pc.MeshInstance(kit.mesh(`siege-${gun.model}-${name}-${d.surface}`, d), kit.material(d.surface), e),
          ),
          castShadows: true,
          receiveShadows: true,
        });
      draw(root, "carriage", parts.carriage);
      const barrel = new pc.Entity("siege barrel"),
        rest = new pc.Vec3(rules.trunnion.x, rules.trunnion.y, 0);
      barrel.setLocalPosition(rest);
      barrel.setLocalEulerAngles(0, 0, rules.elevation - 90);
      root.addChild(barrel);
      draw(barrel, "barrel", parts.barrel);
      return { gun, base, barrel, rest };
    });
  }

  draw(g: RenderScene, tick: number, eye: pc.Vec3) {
    const blown = gunsBlown(g);
    for (const [n, v] of this.guns.entries()) {
      // Blown up in Changing Orders, for a flag or by a co-op squad: the barrel lies where it dropped, and it never fires again.
      const wreck = blown.find((b) => b.gun === n);
      if (wreck) {
        const fall = Math.min(1, Math.max(0, tick - wreck.at) / 14) ** 2;
        v.barrel.setLocalPosition(v.rest.x, v.rest.y - 0.5 * fall, 0.35 * fall);
        v.barrel.setLocalEulerAngles(9 * fall, 0, siegeGunRules[v.gun.model].elevation * (1 - fall) - 6 * fall - 90);
        continue;
      }
      const rules = siegeGunRules[v.gun.model],
        fired = g.phase === "playing" && g.artillery.enabled ? siegeShotAt(v.gun, tick) : undefined;
      const since = fired === undefined ? Infinity : tick - fired;
      // Back fast, and slowly home again.
      const back = since < 3 ? since / 3 : since < rules.recoilTicks ? (1 - (since - 3) / (rules.recoilTicks - 3)) ** 2 : 0,
        e = (rules.elevation * Math.PI) / 180;
      v.barrel.setLocalPosition(v.rest.x - Math.cos(e) * back * rules.recoil, v.rest.y - Math.sin(e) * back * rules.recoil, 0);
      // A shot already long gone when the page came to it makes no flash.
      if (fired !== undefined && fired !== v.fired && since < 4) this.fire(v, fired, eye);
      v.fired = fired;
    }
  }

  private fire({ gun, base }: (typeof this.guns)[number], tick: number, eye: pc.Vec3) {
    const { at, dir } = siegeMuzzle(gun, base),
      core = this.kit.battle().core,
      seed = tick * 7.31 + gun.x;
    this.kit
      .fx()
      .shot({ at, dir, right: { x: 0, y: 0, z: gun.facing }, weaponId: fieldGunMuzzle, mounted: true, heat: 0, seed, near: false });
    core.gunBlast(at, dir, seed, 2.2);
    const away = Math.hypot(eye.x - gun.x, eye.z - gun.z);
    if (away < 90) core.shake(eye, 0.5 * (1 - away / 90) ** 1.5);
  }
}
