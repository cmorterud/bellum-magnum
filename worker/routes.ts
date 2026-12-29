import type { Env } from "./coop";
import { cspReportRequest } from "./csp-reports";
import { fieldReportRequest } from "./field-reports";
import { leaderboardRequest } from "./leaderboard";
import { playingRequest } from "./playing-now";
import { roomRequest } from "./room-request";
import { keepFault } from "./server-faults";
import { lobbyRequest } from "./squad-lobby";
import { warOfficeRequest } from "./war-office";

/** Every address the Worker answers itself; the site's files never reach it. */
export async function answer(request: Request, env: Env): Promise<Response> {
  try {
    return (
      (await leaderboardRequest(request, env)) ??
      (await warOfficeRequest(request, env)) ??
      (await fieldReportRequest(request, env)) ??
      (await playingRequest(request, env)) ??
      (await cspReportRequest(request, env)) ??
      (await lobbyRequest(request, env)) ??
      (await roomRequest(request, env))
    );
  } catch (error) {
    // The first word of the address only: a co-op room's name is its key.
    keepFault(env, `request /${new URL(request.url).pathname.split("/")[1]}`, error);
    throw error;
  }
}
