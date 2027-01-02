// The shared front (src/shared-front.ts): GET /shared-front says where the
// line stands, and a POST tells of a battle won alone. Battles online tell of
// theirs from their room (worker/war-reports.ts). The War Office's object keeps
// it, so it needs no storage of its own.
import { frontPath, frontVersion, isFrontSide, type FrontReply, type FrontWin } from "../src/shared-front";
import { callerAddress } from "./limits";
import { originAllowed, requestOrigin } from "./origins";
import { localOrigins, type WarOfficeEnv } from "./war-office";

// As with the tally: visitors looking at the map rarely reach the object.
const cacheMs = 30_000,
  maxBytes = 256;
let cached: { at: number; reply: FrontReply } | undefined;

/** Forgets the copy, for tests. */
export const forgetFront = () => (cached = undefined);

/** Handles /shared-front; returns null for any other path. */
export async function frontRequest(request: Request, env: WarOfficeEnv): Promise<Response | null> {
  if (new URL(request.url).pathname !== frontPath) return null;
  const origin = requestOrigin(request) ?? "";
  if (!(env.COOP_ORIGIN ? originAllowed(env.COOP_ORIGIN, origin) : localOrigins.has(origin)))
    return new Response("Origin not allowed", { status: 403 });
  const headers = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  const say = (status: number, text: string) => new Response(text, { status, headers });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  const office = env.WAR_OFFICE.getByName("war"),
    now = Date.now();
  if (request.method === "GET") {
    if (!cached || now - cached.at > cacheMs) {
      try {
        cached = { at: now, reply: await office.front() };
      } catch {
        // The last copy, unless it is so old that the line has begun again since.
        if (!cached || now - cached.at > 60 * 60_000) return say(503, "The front is out of reach");
      }
    }
    return Response.json(cached.reply, { headers });
  }
  if (request.method !== "POST") return say(405, "Method not allowed");
  if (Number(request.headers.get("Content-Length") ?? 0) > maxBytes) return say(413, "Too large");
  const text = await request.text();
  if (text.length > maxBytes) return say(413, "Too large");
  let win: Partial<FrontWin> | null;
  try {
    win = JSON.parse(text);
  } catch {
    return say(400, "Not JSON");
  }
  if (win?.v !== frontVersion || typeof win.map !== "string" || !isFrontSide(win.side)) return say(422, "Not a win");
  let told: Awaited<ReturnType<typeof office.win>>;
  try {
    told = await office.win(win.map, win.side, callerAddress(request));
  } catch {
    return say(503, "The front is out of reach");
  }
  if (told === "no such part") return say(422, "Nothing of the front is fought there");
  if (told === "too many") return say(429, "Too many wins; try again later");
  const { won, ...reply } = told;
  cached = { at: now, reply };
  return Response.json({ ...reply, won }, { headers });
}
