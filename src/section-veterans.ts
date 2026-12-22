// The men who live go on with their player to his next battle, by name and
// with their stripes (src/section.ts). His own browser remembers them, and
// the page sends them with his first commands, so every kind of battle takes
// them the same way. A name not on the armies' rolls is refused: other
// players read it.
import { isRollName, soldierName } from "./soldier-names";
import type { Veteran } from "./section-roster";
import type { Game } from "./simulation";

export const veteranRules = { most: 5, stripes: 3, battles: 999 };

const within = (v: unknown, most: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= most;
/** A list from storage or the network, or nothing if any of it is wrong. */
export function readVeterans(value: unknown): Veteran[] | undefined {
  if (!Array.isArray(value) || value.length > veteranRules.most) return undefined;
  const list: Veteran[] = [];
  for (const v of value as Partial<Veteran>[]) {
    if (!v || typeof v !== "object" || typeof v.name !== "string" || !isRollName(v.name) || list.some((o) => o.name === v.name))
      return undefined;
    if (!within(v.stripes, veteranRules.stripes) || !within(v.battles, veteranRules.battles)) return undefined;
    list.push({ name: v.name, stripes: v.stripes, battles: v.battles });
  }
  return list;
}

/** Who goes on from this battle with a player: his living men, then any he never had room for. */
export function survivors(g: Pick<Game, "sections" | "players" | "map">, leader: number): Veteran[] | undefined {
  const section = g.sections[leader];
  if (!section) return undefined;
  const men = section.men
    .filter((m) => g.players[m.id]?.hp > 0)
    .map((m) => ({
      name: soldierName(g.players[m.id], g.map),
      stripes: m.stripes,
      battles: Math.min(veteranRules.battles, (m.battles ?? 0) + 1),
    }));
  return [...men, ...(section.reserve ?? [])]
    .filter((v, i, all) => all.findIndex((o) => o.name === v.name) === i)
    .slice(0, veteranRules.most);
}
