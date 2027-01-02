// Where the results say what the battle did to the shared front; the rest is
// fetched only where the front is shown (front-report.ts).
import { frontShown } from "../shared-front";
import { game } from "./battle-state";
import { map, training } from "./page-map";
import { coopEndpoint, coopMode, params } from "./params";
import { tallyReports, warOfficeBoard } from "./reports";

const shown = training ? undefined : frontShown(params.toString());
export const frontSlot = shown ? `<div id="front-report"></div>` : "";

/** Once the results are up. */
export function tellFront(won: boolean) {
  const slot = document.getElementById("front-report");
  if (!slot || !shown) return;
  const fought = { map, team: game.localPlayer.team, won, online: coopMode, counts: coopMode ? warOfficeBoard : tallyReports };
  import("./front-report").then((view) => view.frontReport(slot, shown, coopEndpoint, fought)).catch(() => slot.remove());
}
