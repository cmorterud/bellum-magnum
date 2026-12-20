// A fire plan's data (src/fire-plans.ts has its rules) and the shells the
// batteries fire for it. Kept apart from the rules so the batteries
// (src/artillery-battery.ts) read it without importing the simulation's
// artillery: every target is worked out at the call.
import type { Vec } from "./engine/vec";
import type { Team } from "./sim-types";

export type FirePlanKind = "sos" | "lift";

export interface FirePlan {
  // The mission id its shells carry.
  id: number;
  kind: FirePlanKind;
  team: Team;
  actor: number;
  calledAt: number;
  // First launch, and the tick after which no more shells launch.
  start: number;
  end: number;
  interval: number;
  seed: number;
  // Shells handed to the simulation so far: the index of the next.
  fired: number;
  // The band's frame: `origin` on the start line, `dir` toward the enemy
  // (unit), `half` metres either side across it, `depth` along it, and how
  // it lifts.
  origin: Vec;
  dir: Vec;
  half: number;
  depth: number;
  liftMetres: number;
  liftTicks: number;
  lifts: number;
  // Where each shell falls, or null for one that is not fired.
  targets: (Vec | null)[];
}

export const planShells = (plan: Pick<FirePlan, "start" | "end" | "interval">) =>
  Math.max(0, Math.ceil((plan.end - plan.start) / plan.interval));
export const planLaunchTick = (plan: Pick<FirePlan, "start" | "interval">, k: number) => plan.start + k * plan.interval;

// Shells the batteries should be firing now for launches up to `ahead` ticks off.
export function upcomingPlanShells(g: { tick: number; phase: string; artillery: { plans?: FirePlan[] } }, ahead: number) {
  const out: { key: string; team: Team; target: Vec; launch: number; index: number; calledAt: number }[] = [];
  if (g.phase !== "playing") return out;
  for (const plan of g.artillery.plans ?? []) {
    const count = planShells(plan);
    for (let k = plan.fired; k < count && planLaunchTick(plan, k) <= g.tick + ahead; k++) {
      const target = plan.targets[k];
      if (target)
        out.push({ key: `f${plan.id}.${k}`, team: plan.team, target, launch: planLaunchTick(plan, k), index: k, calledAt: plan.calledAt });
    }
  }
  return out;
}
