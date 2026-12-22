// How far out the boot is through a kick, 0 to 1 (presentation only).
import { kickRules } from "./kick";
import type { Kick } from "./sim-types";

const ease = (v: number) => {
  v = Math.max(0, Math.min(1, v));
  return v * v * (3 - 2 * v);
};
export function kickAmount(k: Kick, tick: number) {
  const age = tick - k.startTick;
  if (age < 0 || age >= kickRules.duration) return 0;
  return ease(age / kickRules.windup) * (1 - ease((age - kickRules.windup - 2) / (kickRules.duration - kickRules.windup - 2)));
}
