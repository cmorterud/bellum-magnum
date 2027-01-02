import { trainingCourseRevision } from "../src/training-leaderboard";
import type { Env } from "./coop";
import { cspReportRequest } from "./csp-reports";
import { fieldReportRequest } from "./field-reports";
import { frontRequest } from "./front";
import { healthRequest } from "./health";
import { leaderboardRequest } from "./leaderboard";
import { oldCodesRequest } from "./old-codes";
import { playingRequest } from "./playing-now";
import { roomRequest } from "./room-request";
import { safeCopyRequest } from "./safe-copy";
import { keepFault } from "./server-faults";
import { lobbyRequest } from "./squad-lobby";
import { surveyRequest } from "./survey";
import { visitRequest } from "./visits";
import { warOfficeRequest } from "./war-office";

/** Every address the Worker answers itself; the site's files never reach it. */
export async function answer(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
  const later = (work: Promise<unknown>) => ctx?.waitUntil(work);
  try {
    return (
      (await leaderboardRequest(request, env)) ??
      (await warOfficeRequest(request, env)) ??
      (await frontRequest(request, env)) ??
      (await fieldReportRequest(request, env, later)) ??
      (await playingRequest(request, env)) ??
      (await visitRequest(request, env, later)) ??
      (await surveyRequest(request, env)) ??
      (await safeCopyRequest(request, env)) ??
      (await healthRequest(request, env)) ??
      (await cspReportRequest(request, env)) ??
      (await oldCodesRequest(request, env, trainingCourseRevision)) ??
      (await lobbyRequest(request, env)) ??
      (await roomRequest(request, env, later))
    );
  } catch (error) {
    // The first word of the address only: a co-op room's name is its key.
    keepFault(env, `request /${new URL(request.url).pathname.split("/")[1]}`, error, {}, later);
    throw error;
  }
}
