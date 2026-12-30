// The safety copy of a player's progress (src/safe-copy.ts): POST /safe-copy
// answers with it in a cookie, and GET hands it back. Nothing is stored or
// logged here. The cookie is only ever sent to this one address, so it adds
// nothing to the game's other downloads, and no script can read it.
import { maxCopyBytes, safeCopyPath } from "../src/safe-copy-rules";
import { RateLimit } from "../src/war-tally";
import { callerAddress } from "./limits";
import { originAllowed, requestOrigin } from "./origins";

const name = "progress",
  // Browsers keep a cookie for 400 days at most.
  seconds = 400 * 24 * 60 * 60;
const perAddress = new RateLimit(60, 60_000);

const toCookie = (text: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const fromCookie = (value: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0)));
const isRecord = (text: string) => {
  try {
    const value: unknown = JSON.parse(text);
    return !!value && typeof value === "object" && !Array.isArray(value);
  } catch {
    return false;
  }
};

/** Handles /safe-copy; returns null for any other path. */
export async function safeCopyRequest(request: Request, env: { COOP_ORIGIN?: string }): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== safeCopyPath) return null;
  const headers = { "Cache-Control": "no-store" };
  const answer = (status: number, body: string | null = null, more = {}) =>
    new Response(body, { status, headers: { ...headers, ...more } });
  // The game's own page at this very address: the cookie is of no use to any other.
  const origin = requestOrigin(request);
  if (origin !== url.origin || (env.COOP_ORIGIN && !originAllowed(env.COOP_ORIGIN, origin))) return answer(403, "Origin not allowed");
  if (!perAddress.take(callerAddress(request), Date.now())) return answer(429, "Too many requests");
  if (request.method === "GET") {
    const value = new RegExp(`(?:^|; )${name}=([\\w-]+)`).exec(request.headers.get("Cookie") ?? "")?.[1];
    try {
      const text = value && fromCookie(value);
      if (text && isRecord(text)) return answer(200, text, { "Content-Type": "application/json" });
    } catch {
      /* damaged: as good as none */
    }
    return answer(204);
  }
  if (request.method !== "POST") return answer(405, "Method not allowed");
  if (Number(request.headers.get("Content-Length") ?? 0) > maxCopyBytes) return answer(413, "Too large");
  const text = await request.text();
  if (new TextEncoder().encode(text).length > maxCopyBytes) return answer(413, "Too large");
  if (!isRecord(text)) return answer(400, "Not a record");
  return answer(204, null, {
    "Set-Cookie": `${name}=${toCookie(text)}; Max-Age=${seconds}; Path=${safeCopyPath}; Secure; HttpOnly; SameSite=Strict`,
  });
}
