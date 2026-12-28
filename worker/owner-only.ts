import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

// Pages for the game's owner alone. Cloudflare Access signs people in at the
// edge and adds a signed token to each request it lets through; this checks
// the token too, since Access only guards the address it was set up for and
// the Worker answers on its workers.dev address as well. (Cloudflare's
// ctx.access would say the same without a token, but a Worker with static
// assets isn't given it.) Without both settings nobody gets in.
export interface OwnerEnv {
  // The Access team's name ("my-team") or its address, and the Access
  // application's audience tag. Stored on the Worker as secrets
  // (docs/PLAYING_NOW.md): neither is a password, but neither needs showing.
  ACCESS_TEAM?: string;
  ACCESS_AUD?: string;
}

/** The team's address from its name, its host or its whole address; undefined for anything else. */
export function teamAddress(team: string | undefined): string | undefined {
  const name = team
    ?.trim()
    .toLowerCase()
    .replace(/^https:\/\//, "")
    .replace(/\/$/, "")
    .replace(/\.cloudflareaccess\.com$/, "");
  return name && /^[a-z0-9-]+$/.test(name) ? `https://${name}.cloudflareaccess.com` : undefined;
}

let keys: { team: string; get: JWTVerifyGetKey } | undefined;
function teamKeys(team: string): JWTVerifyGetKey {
  if (keys?.team !== team) keys = { team, get: createRemoteJWKSet(new URL(`${team}/cdn-cgi/access/certs`)) };
  return keys.get;
}

/** Whether Access let this request through for this application. */
export async function ownerAllowed(
  request: Request,
  env: OwnerEnv,
  keysOf: (team: string) => JWTVerifyGetKey = teamKeys,
): Promise<boolean> {
  const team = teamAddress(env.ACCESS_TEAM),
    audience = env.ACCESS_AUD?.trim(),
    token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!team || !audience || !token) return false;
  try {
    await jwtVerify(token, keysOf(team), { issuer: team, audience, algorithms: ["RS256"], requiredClaims: ["exp"] });
    return true;
  } catch {
    return false;
  }
}
