import { changingStance } from "../crouch";
import { periscopeRaised } from "../periscope";
import { kickRecoil, recoverRecoil, weaponAim } from "../recoil";
import type { Event, Soldier } from "../sim-types";
import type { Command } from "../command";
import type { StepTicks } from "../engine/tick";
import { barrelReady, canOverheat } from "../weapon-heat";
import { switchPose } from "../weapon-handling";
import { automaticWeapon, weaponProfile } from "../weapons";
import type { Brace } from "../lmg-rules";

type Recoil = Pick<Soldier, "recoilPitch" | "recoilYaw" | "recoilShots">;

/**
 * The co-op player's own shots, shown when the trigger is pulled instead of
 * when the server's snapshot of the shot is drawn (a round trip plus the
 * playout delay later, a quarter of a second or more). The page fires a shot
 * only when the server is sure to: the trigger newly pulled (or a machine gun
 * held), a round in the gun, the last shot's cycle over, no reload, climb,
 * lunge, weapon change or stance change in the way. The round itself, its
 * flight and what it hits stay the server's.
 *
 * When the server's shot arrives it is matched to the page's and not shown
 * again; a server shot the page didn't foresee is shown as it lands; a page
 * shot the server didn't fire is forgotten (its round counts again).
 */
export class FirePrediction {
  // Input sequences of shots shown here that no snapshot has confirmed yet.
  private shots: number[] = [];
  private held = false;
  private lastSequence = -Infinity;
  private shotTicks = 1;
  /** Ticks an input stands for: the room's step (Snapshot.stepTicks). */
  stepTicks: StepTicks = 1;
  /** The view's climb as this page fired it (src/recoil.ts). */
  readonly recoil: Recoil = { recoilPitch: 0, recoilYaw: 0, recoilShots: 0 };
  /** The screen tick (CoopClient.viewTick) of the last shot shown, for the weapon's kick. */
  lastShotAt = -1e6;

  /** Shots shown here and not yet confirmed: rounds the HUD's count is ahead by. */
  get unconfirmed() {
    return this.shots.length;
  }

  reset() {
    this.shots.length = 0;
    this.held = false;
    this.lastSequence = -Infinity;
    this.recoil.recoilPitch = this.recoil.recoilYaw = this.recoil.recoilShots = 0;
    this.lastShotAt = -1e6;
  }

  /**
   * One input as it is sent. p: the newest shown copy of the player's soldier;
   * serverTick: the tick the server will take this input on; viewTick: the
   * tick on screen; brace: a light machine gun set down (src/lmg-handling.ts). Returns true when this input fires a shot to show now.
   */
  input(p: Soldier, command: Command, sequence: number, serverTick: number, viewTick: number, brace?: Brace) {
    const pressed = command.fire && (!this.held || automaticWeapon(p.weapon));
    this.held = command.fire;
    recoverRecoil(this.recoil as Soldier, this.stepTicks);
    if (p.hp <= 0) {
      this.reset();
      return false;
    }
    if (!pressed || !this.ready(p, command, sequence, serverTick)) return false;
    this.shots.push(sequence);
    this.lastSequence = sequence;
    this.shotTicks = weaponProfile(p).shotTicks;
    const kicked = { ...p, ...this.recoil, command } as Soldier;
    kickRecoil(kicked, viewTick, brace);
    this.recoil.recoilPitch = kicked.recoilPitch;
    this.recoil.recoilYaw = kicked.recoilYaw;
    this.recoil.recoilShots = kicked.recoilShots;
    this.lastShotAt = viewTick;
    return true;
  }

  private ready(p: Soldier, command: Command, sequence: number, serverTick: number) {
    if (
      p.downed ||
      p.melee ||
      p.mantle ||
      p.hop ||
      p.fall ||
      p.tending ||
      p.carrying ||
      p.mountedGun !== undefined ||
      p.tank !== undefined ||
      p.reloadAt ||
      p.weapon === "flamethrower" ||
      command.equip ||
      command.loadout ||
      command.melee ||
      command.mantle ||
      command.grenade ||
      command.smoke ||
      periscopeRaised(p)
    )
      return false;
    // In an aeroplane his gun answers on the whole tick only (Game.halfStep).
    if (p.aloft && !Number.isInteger(serverTick)) return false;
    if (serverTick < p.staggerUntil || serverTick < p.throwUntil || serverTick < p.nextShot) return false;
    if (changingStance(p, serverTick) || switchPose(p, serverTick).active) return false;
    if (canOverheat(p.weapon) && !barrelReady(p.barrel)) return false;
    if (p.ammo - this.shots.length <= 0) return false;
    return (sequence - this.lastSequence) * this.stepTicks >= Math.max(this.shotTicks, weaponProfile(p).shotTicks);
  }

  /**
   * A snapshot that has taken every input up to ack, carrying `fired` shots
   * of the player's own. Returns how many of them the page had already shown
   * (to leave unshown); the rest are shown as they come.
   */
  confirm(ack: number, fired: number, viewTick: number) {
    let matched = 0;
    while (matched < fired && this.shots.length && this.shots[0] <= ack) {
      this.shots.shift();
      matched++;
    }
    // The server took these inputs without firing: the page was wrong.
    while (this.shots.length && this.shots[0] <= ack) this.shots.shift();
    if (fired > matched) this.lastShotAt = viewTick;
    return matched;
  }
}

/**
 * The fire event a co-op page shows for its own predicted shot: the flash,
 * report and spent case. `drawn` is the soldier as this frame draws it.
 */
export function predictedFire(drawn: Soldier, eyeHeight: number, id: number, tick: number): Extract<Event, { type: "fire" }> {
  const { yaw, pitch } = weaponAim(drawn);
  const from = { x: drawn.x, y: drawn.y + eyeHeight, z: drawn.z };
  const dir = { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
  return {
    type: "fire",
    id,
    tick,
    weapon: drawn.weapon,
    weaponId: drawn.weaponId,
    actor: drawn.id,
    projectile: id,
    from,
    to: { x: from.x + dir.x * 400, y: from.y + dir.y * 400, z: from.z + dir.z * 400 },
    recoil: { pitch: drawn.recoilPitch, yaw: drawn.recoilYaw },
    heat: drawn.barrel?.heat,
  };
}
