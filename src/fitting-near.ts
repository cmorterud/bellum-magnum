// What the death card says of a gun fitting that is nearly earned (src/gun-fittings.ts).
import { masteryOffered } from "./class-mastery";
import { killsWith, nextFitting, readFittings } from "./fitting-record";
import { fittingNames, gunTypeWords } from "./fitting-words";
import { gunTypeNamed } from "./gun-kill";
import type { Soldier } from "./sim-types";

/** How near it must be to be spoken of, in kills. */
const near = 3;
/** On the death card, where nothing in the battle is nearer. */
export function fittingNear(map: Parameters<typeof masteryOffered>[0], p: Pick<Soldier, "inventory">, record = readFittings()): string {
  const type = gunTypeNamed(p.inventory?.primary.id),
    next = type && nextFitting(record, type);
  if (!type || !next || !masteryOffered(map)) return "";
  const left = next.need - killsWith(record, type);
  if (left > near) return "";
  const { name } = gunTypeWords[type];
  return `${left === 1 ? "One more kill" : `${left} more kills`} with a ${name.toLowerCase()} and you earn the ${fittingNames[next.id].toLowerCase()} for it.`;
}
