// A player online as the others read him: "Sgt. J. Hartley".
import { factionFor } from "./loadouts";
import type { MapDefinition } from "./map";
import { issuedRank } from "./personal-kit";
import { shortRank } from "./player-look";
import type { Soldier } from "./sim-types";

/** His rank as his army writes it, or undefined until the room has said it. */
export function rankOf(map: Pick<MapDefinition, "id">, p: Pick<Soldier, "id" | "team" | "faction">): string | undefined {
  const rank = issuedRank(p.id);
  return rank === undefined ? undefined : shortRank(rank, p.faction ?? factionFor(map, p.team));
}
/** Rank and name; the name alone until his rank is known, and undefined until his name is. */
export function rankedName(
  map: Pick<MapDefinition, "id">,
  p: Pick<Soldier, "id" | "team" | "faction" | "name"> | undefined,
): string | undefined {
  if (!p?.name) return undefined;
  const rank = rankOf(map, p);
  return rank ? `${rank} ${p.name}` : p.name;
}
