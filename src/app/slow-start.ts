// Builds the battlefield in short slices and times the work. Where that shows
// a processor too slow for the map the game chose for a newcomer, he goes to a
// lighter one instead (src/slow-build.ts).
import { ahead, tooSlowAhead } from "../ahead";
import { buildNote } from "../loading-steps";
import type { Renderer } from "../rendering";
import { builtFast, foundSlowProcessor, lighterAddress } from "../slow-build";
import { WorkCancelled } from "../engine/sliced-work";
import { coveredBuild, showPreparing } from "./loading";
import { map } from "./page-map";
import { params } from "./params";

/** `behindCover`: nothing on the page needs quick answers, so it is laid faster. */
export async function buildBattlefield(building: Renderer, behindCover: boolean) {
  // Scripted browsers draw in software, slowly, and count as able (src/basic-computer.ts).
  const timed = behindCover && !navigator.webdriver;
  let workMs = 0,
    lighter: URLSearchParams | undefined;
  try {
    await building.buildGradually({
      ...(behindCover ? coveredBuild(map.id, building.app.graphicsDevice) : {}),
      onSlice: (stage) => showPreparing(stage),
      onWorked(ms) {
        workMs += ms;
        lighter ??= timed ? lighterAddress(params, workMs, navigator.userAgent) : undefined;
      },
      cancelled: () => !!lighter,
      ...(params.has("loadTrace")
        ? { onSlowStep: (stage, ms) => console.info(`Slow battlefield step: ${stage} ${ms.toFixed(0)} ms`) }
        : {}),
    });
  } catch (error) {
    if (!lighter || !(error instanceof WorkCancelled)) throw error;
    foundSlowProcessor();
    // Behind the website, that picks the lighter map, and this page goes. Otherwise the whole page moves on.
    if (ahead.waiting) tooSlowAhead();
    else location.replace(`${import.meta.env.BASE_URL}?${lighter}`);
    await new Promise(() => {});
  }
  if (timed) builtFast(map.id, workMs, navigator.userAgent);
  buildNote.text = `build work ${(workMs / 1000).toFixed(1)}${params.get("given") === "slow" ? ", moved here" : ""}`;
}
