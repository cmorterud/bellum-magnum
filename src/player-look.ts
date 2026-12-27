// How a player looks to the others online: his rank, the earned kit he wears
// and his ribbons, with his name for the lobby. His page sends it as he joins;
// numbers and flags only, so it is small and nothing in it is free text.
import { frontRibbon, fronts, maxRank, rankFor, ribbons, type ServiceRecord } from "./career";
import { kitUnlocks, wornKit } from "./kit-unlocks";
import type { FactionId } from "./loadouts";
import { isNameSeed } from "./name-seed";
import { nameOnly, playerName, sameNameStep } from "./soldier-name";

export interface PlayerLook {
  /** The part of his name's seed that names him, never his regimental number. */
  name: number;
  rank: number;
  /** One bit for each of kitUnlocks he wears, and for each ribbon (allRibbons). */
  worn: number;
  ribbons: number;
}

const allRibbons: readonly { id: string; stripes: readonly string[] }[] = [
  ...ribbons,
  ...fronts.map((f) => ({ id: frontRibbon(f.map), stripes: f.stripes })),
];
const flags = (list: readonly { id: string }[], held: readonly string[]) =>
  list.reduce((sum, { id }, i) => (held.includes(id) ? sum + 2 ** i : sum), 0);
const flagged = <T>(list: readonly T[], held: number) => list.filter((_, i) => Math.floor(held / 2 ** i) % 2 === 1);

export function lookOf(record: ServiceRecord): PlayerLook {
  const worn = wornKit(record);
  return {
    name: nameOnly(record.name),
    rank: rankFor(record.merit),
    worn: flags(kitUnlocks, worn),
    // Sent only where they show.
    ribbons: worn.includes("ribbon-bar") ? flags(allRibbons, record.ribbons) : 0,
  };
}
export const wornOf = (look: PlayerLook) =>
  flagged(kitUnlocks, look.worn)
    .filter((u) => u.rank <= look.rank)
    .map((u) => u.id);
export const ribbonsOf = (look: PlayerLook) => flagged(allRibbons, look.ribbons).map((r) => r.stripes);

const below = (value: unknown, limit: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < limit;
/** A look a page sent, or undefined when it isn't one. */
export function readLook(value: unknown): PlayerLook | undefined {
  if (typeof value !== "object" || !value) return undefined;
  const { name, rank, worn, ribbons: held } = value as Partial<Record<keyof PlayerLook, unknown>>;
  if (!isNameSeed(name) || !below(rank, maxRank + 1) || !below(worn, 2 ** kitUnlocks.length) || !below(held, 2 ** allRibbons.length))
    return undefined;
  return { name: nameOnly(name), rank, worn, ribbons: held };
}

type Short = readonly [string, string, string, string, string, string, string, string, string, string];
const british: Short = ["Pte.", "L/Cpl.", "Cpl.", "Sgt.", "C/Sgt.", "CSM", "2nd Lt.", "Lt.", "Capt.", "Maj."],
  german: Short = ["Musk.", "Gefr.", "Uffz.", "Sgt.", "Vzfw.", "Fw.", "Lt.", "Oblt.", "Hptm.", "Maj."];
// Each army's ranks (src/career.ts rankTitles) as it wrote them before a name.
const shortRanks: Record<FactionId, Short> = {
  british,
  anzac: british,
  trainingBlue: british,
  german,
  trainingRed: german,
  french: ["Sdt.", "1re cl.", "Cpl.", "Sgt.", "Sgt-maj.", "Adj.", "S-lt.", "Lt.", "Cne.", "Cdt."],
  ottoman: ["Nefer", "Onb.", "Çvş.", "Başçvş.", "Bl. Em.", "Zb. Vk.", "Mlz. S.", "Mlz. E.", "Yzb.", "Bnb."],
};
export const shortRank = (rank: number, faction: FactionId) => shortRanks[faction][Math.max(0, Math.min(maxRank, rank))];

/**
 * Each seat's player as his army writes him, "Sgt. J. Hartley", before a
 * battle has soldiers to name (src/soldier-name.ts takeName keeps two of one
 * name apart in the same way).
 */
export function rankedNames(looks: readonly (PlayerLook | null | undefined)[], army: (seat: number) => FactionId): (string | undefined)[] {
  const taken = new Set<string>();
  return looks.map((look, seat) => {
    if (!look) return undefined;
    let { name } = playerName(look.name, army(seat));
    for (let i = 1; i < 8 && taken.has(name); i++) name = playerName(look.name + i * sameNameStep, army(seat)).name;
    taken.add(name);
    return `${shortRank(look.rank, army(seat))} ${name}`;
  });
}
