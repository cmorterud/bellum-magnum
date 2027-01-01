import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

// Pages for the game's owner alone, all under /health (docs/OWNER_SIGN_IN.md).
// Cloudflare Access stands in front of them, signs people in, and adds a signed
// token to each request it lets through. The token is checked here too, so that
// the pages stay shut if Access is ever taken away. (Cloudflare's ctx.access
// would say the same, but a Worker with static assets isn't given it.)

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

let teamKeys: JWTVerifyGetKey | undefined;
const keysOf = ({ team }: SignIn) => (teamKeys ??= createRemoteJWKSet(new URL("/cdn-cgi/access/certs", team)));

/** Whether Access let this request through for these pages. */
export async function ownerAllowed(request: Request, by = ownerSignIn, keys: (by: SignIn) => JWTVerifyGetKey = keysOf): Promise<boolean> {
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) return false;
  try {
    await jwtVerify(token, keys(by), { issuer: by.team, audience: by.audience, algorithms: ["RS256"], requiredClaims: ["exp"] });
    return true;
  } catch {
    return false;
  }
}
