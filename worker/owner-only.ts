import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

// Pages for the game's owner alone, all under /health (docs/OWNER_SIGN_IN.md).
// Two things open them: a sign-in through Cloudflare Access, which adds a
// signed token to each request it lets through, or the private link. Access
// stands in front of the Worker, so once it guards /health the link opens
// nothing by itself. The token is checked here too, so that the pages stay
// shut if Access is ever taken away. (Cloudflare's ctx.access would say the
// same, but a Worker with static assets isn't given it.)

/** The Access team's address and the application's audience tag. */
export interface SignIn {
  team: string;
  audience: string;
}

/**
 * Who signs the owner in. Neither part is a secret: anybody sent to the
 * sign-in page has both in its address.
 */
export const ownerSignIn: SignIn = {
  team: "https://dry-bush-403d.cloudflareaccess.com",
  audience: "20ffd25ae79509c7dfe958f66bf042cc21a483c9ef032a5f4681d219904410d4",
};

// The private link's address ends in ?key=, 24 random bytes that only the
// owner has. Only the key's SHA-256 is written here, and nobody can work back
// from it to a random key that long, so it may be public.
export const ownerKeyHash = "d7eb80dae98cf9c333e263bf35c2cd50a854c2bb43abfc3cc219b59bfcdfae72";

/** Whether this request came from the owner, signed in or with the private link. */
export const ownerAllowed = async (request: Request): Promise<boolean> => (await signedIn(request)) || (await hasKey(request));

/** Whether it came with the owner's key. */
export async function hasKey(request: Request, hash = ownerKeyHash): Promise<boolean> {
  const key = new URL(request.url).searchParams.get("key");
  if (!key || key.length > 100) return false;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("") === hash;
}

let teamKeys: JWTVerifyGetKey | undefined;
const keysOf = ({ team }: SignIn) => (teamKeys ??= createRemoteJWKSet(new URL("/cdn-cgi/access/certs", team)));

/** Whether Access let it through for this application. */
export async function signedIn(request: Request, by = ownerSignIn, keys: (by: SignIn) => JWTVerifyGetKey = keysOf): Promise<boolean> {
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) return false;
  try {
    await jwtVerify(token, keys(by), { issuer: by.team, audience: by.audience, algorithms: ["RS256"], requiredClaims: ["exp"] });
    return true;
  } catch {
    return false;
  }
}
