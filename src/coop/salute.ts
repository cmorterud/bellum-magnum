import { periscopeLift } from "../periscope";
import type { Soldier } from "../sim-types";
import type { Command } from "../command";
import { switchPose } from "../weapon-handling";
import { weaponProfile } from "../weapons";
import { coopSeats, type RallyPoint, type Seat, type Snapshot } from "./protocol";

export const saluteDurationTicks = 21;
export const beckonDurationTicks = 20;
const voiceOnsetTicks = 3;
// A salute still being drawn gets its call, so a player 300 ms away still
// hears their own; an older one (a join or a long stall) stays silent.
const voiceLatestTicks = saluteDurationTicks;

export class CoopVoices {
  private seen: number[] = coopSeats.map(() => -1);

  reset(salutes: Snapshot["salutes"]) {
    this.seen = [...salutes];
  }

  step(tick: number, salutes: Snapshot["salutes"], play?: (seat: Seat) => void) {
    for (const seat of coopSeats) {
      const start = salutes[seat],
        age = tick - start;
      if (start === undefined || start < 0 || start <= this.seen[seat] || age < voiceOnsetTicks) continue;
      this.seen[seat] = start;
      if (age <= voiceLatestTicks) play?.(seat);
    }
  }
}

export function saluteActive(start: number | undefined, tick: number) {
  return start !== undefined && start >= 0 && tick >= start && tick < start + saluteDurationTicks;
}

export function saluteHandsFree(p: Soldier, tick: number) {
  const cycling = p.weapon === "serviceRifle" && tick - p.lastShotAt < weaponProfile(p).shotTicks;
  return (
    p.hp > 0 &&
    !p.unarmed &&
    !p.reloadAt &&
    !p.mantle &&
    !p.melee &&
    p.throwUntil <= tick &&
    p.mountedGun === undefined &&
    p.tank === undefined &&
    !cycling &&
    !switchPose(p, tick).active
  );
}

const ease = (value: number) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

export function salutePose(start: number | undefined, tick: number) {
  if (start === undefined || !saluteActive(start, tick)) return;
  const progress = (tick - start) / saluteDurationTicks;
  return {
    lift: ease(progress / 0.28) * (1 - ease((progress - 0.6) / 0.4)),
    punch: ease((progress - 0.18) / 0.15) * (1 - ease((progress - 0.37) / 0.25)),
  };
}

export function beckonHandsFree(p: Soldier, tick: number, command: Command = p.command) {
  return (
    saluteHandsFree(p, tick) &&
    tick - p.lastShotAt >= 5 &&
    !p.hop &&
    !p.fall &&
    periscopeLift(p) === 0 &&
    !(
      command.aim ||
      command.fire ||
      command.reload ||
      command.equip ||
      command.melee ||
      command.grenade ||
      command.smoke ||
      command.mantle ||
      command.interact ||
      command.redeploy
    )
  );
}

export function coopGesture(p: Soldier, tick: number, saluteAt: number | undefined, rally: RallyPoint | null | undefined) {
  const salute = salutePose(saluteAt, tick);
  if (salute && saluteHandsFree(p, tick)) return { ...salute, kind: "salute" } as const;
  if (!rally?.beckon || !beckonHandsFree(p, tick)) return;
  const progress = (tick - rally.tick) / beckonDurationTicks;
  if (progress < 0 || progress >= 1) return;
  return {
    kind: "beckon",
    lift: ease(progress / 0.24) * (1 - ease((progress - 0.69) / 0.31)),
    sweep: ease((progress - 0.24) / 0.39),
  } as const;
}

export type CoopGesture = NonNullable<ReturnType<typeof coopGesture>>;
