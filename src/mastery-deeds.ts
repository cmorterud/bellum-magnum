// What earns each class choice (src/class-mastery.ts), read from the battle's
// events as the player's page hears them, alone and online alike. A deed
// counts for the class he has as he does it.
import { closeKill, type MasteryId } from "./class-mastery";
import { scoped } from "./loadouts";
import type { Event, Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { classOf } from "./soldier-classes";

type Battle = Pick<Game, "players" | "map">;

const wallKinds = new Set(["wood", "building", "bunker", "barrier", "container", "sandbag"]);
const brokeWall = (g: Battle, change: Extract<Event, { type: "destruction" }>["change"]) =>
  !!change.breaks ||
  change.objects.some(({ id, stage }) => stage === 2 && wallKinds.has(g.map.destruction?.objects[id]?.original.kind ?? ""));

function deedIn(g: Battle, e: Event, p: Soldier): MasteryId | undefined {
  const cls = classOf(p);
  switch (e.type) {
    case "death": {
      if (e.killer !== p.id || p.tank !== undefined || p.aloft) return undefined;
      if (e.report?.kind !== "bullet") return undefined;
      if (cls === "assault") return (e.report.distance ?? Infinity) <= closeKill ? "trenchGun" : undefined;
      return scoped(p) ? "lightScope" : undefined;
    }
    case "resupplied":
      return e.by === p.id && e.actor !== p.id ? "supplyMan" : undefined;
    case "dressed":
      return cls === "medic" && e.by === p.id && e.actor !== p.id ? "bandageBag" : undefined;
    case "destruction":
      return cls === "sapper" && e.actor === p.id && e.change.kind === "grenade" && brokeWall(g, e.change) ? "bigCharge" : undefined;
    default:
      return undefined;
  }
}

/** The deed this player did in an event, if it was one. */
export function deedOf(g: Battle, e: Event, me: number): MasteryId | undefined {
  const p = g.players[me];
  return p && deedIn(g, e, p);
}
