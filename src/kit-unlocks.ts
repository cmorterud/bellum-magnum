// Period kit earned with rank. Every item is something soldiers of that army
// really wore or carried in 1914-18, and every one is presentation only: no
// item changes a weapon, a hit, a speed or a rule, so a Major and a Private
// fight on the same terms. Items are earned once, kept for good, and worn
// unless the soldier takes them off (ServiceRecord.stowed).
//
// Each step up the ladder earns one item. Most are the same thing in every
// army; a few have each army's own form (a British battle patch is a French
// fourragère). Where an army had nothing like it, the item leaves it out
// rather than invent one. src/personal-kit.ts draws them.
import { rankFor, type ServiceRecord } from "./career";
import type { FactionId } from "./loadouts";

type Army = "british" | "anzac" | "french" | "german" | "ottoman";
export interface KitUnlock {
  id: string;
  // The rank that earns it (an index into rankNames).
  rank: number;
  // Where it is worn. Two helmet items cannot both be worn: the later one shows.
  slot: "helmet" | "sleeve" | "chest" | "belt" | "hip" | "breast";
  name: string;
  how: string;
  // Each army's own name for it, where it differs; an army missing from
  // `armies` does not get the item.
  names?: Partial<Record<Army, string>>;
  armies?: readonly Army[];
  helmetOnly?: boolean;
}

export const kitUnlocks: readonly KitUnlock[] = [
  {
    id: "unit-patch",
    rank: 1,
    slot: "sleeve",
    name: "Unit colours",
    how: "Cloth marks of your battalion. Battle patches and colour patches came in from 1915-16 so men could find their own unit in the chaos of an attack.",
    names: {
      british: "Battle patch",
      anzac: "Colour patch",
      french: "Fourragère",
      german: "Collar Litzen",
      ottoman: "Collar patches",
    },
  },
  {
    id: "sandbag-cover",
    rank: 2,
    slot: "helmet",
    name: "Sandbag helmet cover",
    how: "Hessian cut from a sandbag and tied over the steel helmet, so its shine and outline do not give you away.",
    helmetOnly: true,
  },
  {
    id: "whistle",
    rank: 3,
    slot: "chest",
    name: "Trench whistle",
    how: "The whistle on its lanyard that sent the line over the top. Carried by NCOs and officers.",
  },
  {
    id: "painted-helmet",
    rank: 4,
    slot: "helmet",
    name: "Painted helmet",
    how: "A helmet painted dull by hand. The Germans issued patterned camouflage paint in 1918. Shown over the sandbag cover when both are worn.",
    names: { german: "Buntfarbenanstrich" },
    helmetOnly: true,
  },
  {
    id: "field-glasses",
    rank: 5,
    slot: "chest",
    name: "Field glasses",
    how: "Binoculars in a leather case on the chest, for the senior NCO who watches the ground ahead.",
  },
  {
    id: "cross-strap",
    rank: 6,
    slot: "belt",
    name: "Officer's belt and cross strap",
    how: "The brown leather belt with a strap over the right shoulder that every army's officers wore.",
    names: { british: "Sam Browne belt", anzac: "Sam Browne belt", french: "Ceinturon et baudrier", german: "Koppel mit Schulterriemen" },
  },
  {
    id: "map-case",
    rank: 7,
    slot: "hip",
    name: "Map case",
    how: "A leather case of trench maps and orders worn at the hip.",
  },
  {
    id: "gallantry-ribbon",
    rank: 8,
    slot: "breast",
    name: "Gallantry ribbon",
    how: "The ribbon of your army's gallantry award, worn on the left breast.",
    names: {
      british: "Military Cross ribbon",
      anzac: "Military Cross ribbon",
      french: "Croix de guerre ribbon",
      german: "Iron Cross ribbon",
      ottoman: "War Medal ribbon",
    },
  },
  {
    id: "ribbon-bar",
    rank: 9,
    slot: "breast",
    name: "Ribbons on the tunic",
    how: "Your service record's ribbons worn as a bar on the left breast, beside the gallantry ribbon.",
  },
];

const armyOf = (faction: FactionId): Army =>
  faction === "trainingBlue" ? "british" : faction === "trainingRed" ? "german" : (faction as Army);

/** What this army calls the item. */
export const kitName = (u: KitUnlock, faction: FactionId) => u.names?.[armyOf(faction)] ?? u.name;
/** Whether this army has the item at all. */
export const kitFor = (u: KitUnlock, faction: FactionId) => !u.armies || u.armies.includes(armyOf(faction));
/** Items the record has earned, in ladder order. */
export const earnedKit = (record: Pick<ServiceRecord, "merit">) => kitUnlocks.filter((u) => u.rank <= rankFor(record.merit));
/** Items earned by a step from one rank to another (the debrief's "new kit"). */
export const kitBetween = (fromRank: number, toRank: number) => kitUnlocks.filter((u) => u.rank > fromRank && u.rank <= toRank);
/** The kit the soldier wears now: earned, not taken off. */
export function wornKit(record: Pick<ServiceRecord, "merit" | "stowed">): string[] {
  return earnedKit(record)
    .filter((u) => !record.stowed.includes(u.id))
    .map((u) => u.id);
}
/** Takes an earned item off, or puts it back on. Pure: the caller saves. */
export function toggleKit<R extends Pick<ServiceRecord, "merit" | "stowed">>(record: R, id: string): R {
  if (!earnedKit(record).some((u) => u.id === id)) return record;
  const stowed = record.stowed.includes(id) ? record.stowed.filter((s) => s !== id) : [...record.stowed, id];
  return { ...record, stowed };
}
