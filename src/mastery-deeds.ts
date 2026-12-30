// What earns each class choice (src/class-mastery.ts), read from the battle's
// events as the player's page hears them, alone and online alike. A deed
// counts for the class he has as he does it.
import type { MasteryId } from "./class-mastery";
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
      if (cls === "rifleman" && e.report?.kind === "grenade") return "bomber";
      return e.report?.kind === "bullet" && scoped(p) ? "lightScope" : undefined;
    }
    case "resupplied":
      return e.by === p.id && e.actor !== p.id ? "supplyMan" : undefined;
    case "revived":
      return cls === "medic" && e.rescuer === p.id && e.actor !== p.id ? "smokeBearer" : undefined;
    case "destruction":
      return cls === "sapper" && e.actor === p.id && e.change.kind === "grenade" && brokeWall(g, e.change) ? "bigCharge" : undefined;
    default:
      return undefined;
  }
}

/** Follows one player through a battle. Flags are told by his own count of them, which says he stood there. */
export class DeedWatch {
  private battle?: Battle;
  private captures = 0;
  event(g: Battle, e: Event, me: number): { id: MasteryId; count: number }[] {
    const p = g.players[me];
    if (!p) return [];
    if (g !== this.battle || p.captures < this.captures) {
      this.battle = g;
      this.captures = p.captures;
    }
    const taken = p.captures - this.captures,
      deed = deedIn(g, e, p);
    this.captures = p.captures;
    return [
      ...(taken && classOf(p) === "assault" ? [{ id: "smokeMan" as const, count: taken }] : []),
      ...(deed ? [{ id: deed, count: 1 }] : []),
    ];
  }
}
