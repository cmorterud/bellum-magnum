// Pages for the game's owner alone, opened with a private link: the address
// ends in ?key=, 24 random bytes that only the owner has. Only the key's
// SHA-256 is written here, and nobody can work back from it to a random key
// that long, so it may be public. To change the link, make a new key and
// replace this (docs/PLAYING_NOW.md).
export const ownerKeyHash = "d7eb80dae98cf9c333e263bf35c2cd50a854c2bb43abfc3cc219b59bfcdfae72";

/** Whether this request came with the owner's key. */
export async function ownerAllowed(request: Request, hash = ownerKeyHash): Promise<boolean> {
  const key = new URL(request.url).searchParams.get("key");
  if (!key || key.length > 100) return false;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("") === hash;
}
