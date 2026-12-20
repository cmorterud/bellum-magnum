// The number behind the player's name (src/soldier-name.ts turns it into a
// name for each army). Kept free of imports: the service record loads it.

/** Seeds are whole numbers below this; anything else in a record is replaced. */
export const nameSeedLimit = 2 ** 31;
export const isNameSeed = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < nameSeedLimit;

/**
 * A fresh seed. A name is not a secret and only needs to look varied, so an
 * ordinary random number does: nothing here is security-sensitive.
 */
export function newNameSeed(random: () => number = Math.random): number {
  return Math.min(nameSeedLimit - 1, Math.floor(random() * nameSeedLimit));
}
