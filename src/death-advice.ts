// One line on the death card for someone in his first battles: what to do
// about it next time. It goes by how he died, never by what he can't have
// known. Shown while FirstBattle.learning (src/first-battle.ts).
import type { DeathReport } from "./combat-history";
import { wagonDeath } from "./rolling-stock";
import { weaponStats } from "./weapon-stats";

export interface AdviceKeys {
  crouch: string;
  prone: string;
  mask: string;
  melee: string;
  smoke: string;
}

export const adviceRules = {
  /** Shot from farther off than this, he never had a fair look at the man (metres). */
  far: 45,
  near: 15,
};

export function deathAdvice(r: Pick<DeathReport, "kind" | "weapon" | "distance">, keys: AdviceKeys): string {
  switch (r.kind) {
    case "redeploy":
      return "";
    case "gas":
      return `Yellow or green smoke is gas. Press ${keys.mask} for your mask.`;
    case "artillery":
      return `Shells land in groups. After the first, press ${keys.prone} to lie flat.`;
    case "grenade":
      return r.weapon === "Tank gun"
        ? "Tanks are slow. Get behind a wall and let it pass."
        : "A grenade takes a moment to go off. Run from it.";
    case "claw":
      return "They can climb. Keep some ground behind you, and stay near your friends.";
    case "melee":
      return `He was right beside you. Press ${keys.melee} to strike first.`;
    case "flame":
    case "burn":
      return "Fire only reaches a few steps. Back away and shoot.";
    case "collapse":
      if (r.weapon === wagonDeath) return "Wagons roll after an engine whistles. Stay off the rails.";
      return "Shelled buildings fall down. Don't stay inside one.";
    case "fall":
      return "Long drops kill. Look for a ladder or a slope.";
    case "bullet": {
      const role = weaponStats.find((w) => w.name === r.weapon)?.role;
      if (role === "machineGun" || role === "emplaced") return `That was a machine gun. Throw smoke with ${keys.smoke}, or go round.`;
      const metres = r.distance ?? 0;
      if (metres > adviceRules.far) return `He was far away. Press ${keys.crouch} to crouch behind cover.`;
      if (metres > adviceRules.near) return "Don't stop in the open. Run from cover to cover.";
      return "He was close. Stay with your side, and aim before you turn a corner.";
    }
  }
}
