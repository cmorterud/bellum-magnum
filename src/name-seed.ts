// The number behind the player's name (src/soldier-name.ts turns it into a
// name for each army). Kept free of imports: the service record loads it.

/** Seeds are whole numbers below this; anything else in a record is replaced. */
export const nameSeedLimit = 2 ** 31;
export const isNameSeed = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < nameSeedLimit;

/** A fresh seed: random, so it says nothing about the player. */
export function newNameSeed(random?: () => number): number {
  const c = globalThis.crypto;
  if (!random && c?.getRandomValues) return c.getRandomValues(new Uint32Array(1))[0] % nameSeedLimit;
  return Math.floor((random ?? Math.random)() * nameSeedLimit) % nameSeedLimit;
}
