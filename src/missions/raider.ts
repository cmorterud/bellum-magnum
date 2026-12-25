// A raider's hands (MissionPlan.raid): the club in his fist and the rifle on
// his back, empty tins to throw where he wants a guard to look, and the bodies
// of the enemy to drag out of sight. No whistle and no flares of his own.
import type { Command } from "../command";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { beginWeaponChange, switchRules } from "../weapon-handling";

export const raiderRules = {
  // How near a body must be to take hold of it, and how long it has to have lain.
  reach: 1.5,
  lain: 15,
  // A tin: thrown this fast, and heard this long after it first strikes.
  tinSpeed: 14.5,
  clatter: 10,
};

/** What this man carries on a raid, on top of his kit. */
export function kitRaider(g: Pick<Game, "map">, p: Soldier) {
  const raid = g.map.mission?.raid;
  if (!raid || p.team !== g.map.mission!.team) return;
  p.club = p.slung = true;
  p.smokes = raid.tins;
}

/** With the rifle on his back the trigger swings the club; the rifle's key takes it off, and puts it back. */
export function raiderCommand(g: Pick<Game, "map" | "tick">, p: Soldier, c: Command) {
  if (!g.map.mission?.raid || p.team !== g.map.mission.team) return;
  c.whistle = false;
  c.flare = c.artillery = c.gasStrike = undefined;
  if (c.equip && !p.downed && !p.melee && !p.mantle && g.tick >= p.throwUntil && p.hp > 0) {
    if (p.slung) {
      p.slung = undefined;
      if (c.equip === "primary" && p.equippedSlot !== "sidearm") {
        // Off his back and into his hands, as long as any change of weapon takes.
        beginWeaponChange(p, g.tick);
        p.nextShot = Math.max(p.nextShot, g.tick + switchRules.readyTicks);
        c.equip = undefined;
      }
    } else if (c.equip === "primary" && p.equippedSlot !== "sidearm" && p.club && !p.reloadAt) {
      p.slung = true;
      c.equip = undefined;
    }
  }
  if (p.slung) clubInHand(c);
}
export function clubInHand(c: Command) {
  if (c.fire) c.melee = true;
  c.fire = c.aim = c.reload = false;
}
