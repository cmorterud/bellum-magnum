// The spent cases still in the chambers of bolt-action rifles and pump
// shotguns, thrown out where the gun is as each man draws his bolt back.
import * as pc from "playcanvas";
import type { Renderer } from "../rendering";
import { actionOpened } from "../spent-case";
import { firstPersonView } from "../player-view";
import type { RenderScene } from "./scene";

// The opening the case comes out of, in the gun's own space: right of the receiver, over the magazine.
const port = new pc.Vec3(0.03, 0.06, 0.03);
const at = new pc.Vec3();
// Further back than this a soldier's last shot is not the one whose case is waiting (ticks).
const sameShot = 12;

export function throwSpentCases(self: Renderer, g: RenderScene, tick: number) {
  const fx = self.weaponFx;
  if (!fx?.chambered.size) return;
  for (const [id, round] of fx.chambered) {
    const p = g.players[id];
    // He fell, or has another weapon in his hands: the case stays in the gun.
    if (!p || p.hp <= 0 || p.weapon !== round.weapon || p.weaponId !== round.weaponId) {
      fx.chambered.delete(id);
      continue;
    }
    // Online, the news of a shot and the soldier's own record of it can come a moment apart.
    round.seen ??= tick;
    if (!actionOpened(p, p.lastShotAt > round.seen - sameShot ? p.lastShotAt : round.seen, tick)) continue;
    fx.chambered.delete(id);
    const own = id === self.localPlayerId && firstPersonView(p, true) ? self.firstPersonRig : undefined,
      rig = own ?? self.soldiers[id];
    // A far soldier's stand-in works no bolt, and a case is too small to see out there.
    if (!rig || (!own && self.soldiers[id].standIn)) continue;
    rig.rifle.getWorldTransform().transformPoint(port, at);
    const f = rig.rifle.forward,
      flat = Math.hypot(f.x, f.z) || 1;
    fx.throwCase(round, { x: at.x, y: at.y, z: at.z }, { x: f.x, y: f.y, z: f.z }, { x: -f.z / flat, y: 0, z: f.x / flat });
  }
}
