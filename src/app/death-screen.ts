// The player's own death on the page (src/death-sequence.ts): the edges closing in, the colour going, the
// fall and the heartbeat; and the dark the killcam comes out of and goes back to (src/killcam.ts).
import { viewFilter } from "../engine/render/view-filter";
import { deathScreen } from "../death-sequence";
import { audio, paused, renderer } from "./battle-state";
import { killcamShown } from "./killcam-view";
import { combatOverlay, deathVeil } from "./page-shell";

let veilStyle = "",
  nextHeartbeat = 0;
const killcamTone = (veil: number) => ({ saturate: 0.82, brightness: 1 - veil * 0.9 });

export function updateDeathScreen(now: number) {
  const replay = killcamShown(),
    frame = paused || replay ? null : renderer.deathFrame,
    screen = replay ? { tone: killcamTone(replay.veil), veil: replay.veil, red: 0 } : deathScreen(frame);
  viewFilter(renderer.app).set("death", screen.tone);
  const veil = [screen.veil, screen.red, frame ? frame.card : 1].map((v) => v.toFixed(3));
  if (veil.join() !== veilStyle) {
    veilStyle = veil.join();
    deathVeil.style.setProperty("--death-dark", veil[0]);
    deathVeil.style.setProperty("--death-red", veil[1]);
    combatOverlay.style.setProperty("--death-card", veil[2]);
  }
  if (!frame) {
    nextHeartbeat = 0;
    return;
  }
  if (frame.landed) audio?.bodyFall();
  if (frame.heart > 0 && now >= nextHeartbeat) {
    audio?.heartbeat(0.22 + 0.12 * (1 - frame.heart / 120));
    nextHeartbeat = now + 60000 / frame.heart;
  } else if (frame.heart === 0) nextHeartbeat = Infinity;
}
/** How dulled the battle sounds to him: less while he looks on from somewhere else. */
export const deathMuffle = () => (killcamShown() ? 0.35 : (renderer.deathFrame?.muffle ?? 0));
