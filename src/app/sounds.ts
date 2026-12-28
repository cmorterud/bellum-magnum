// What the battle sounds like on this page, and the sounds shown on screen.
import type { Aircraft } from "../sky-life";
import { SoundCues } from "../sound-cues";
import { BattlefieldFeedback } from "../battlefield";
import { MenVoices } from "../men-voices";
import { CoopVoices } from "../coop/salute";
import { MarkEar } from "../coop/squad-marks";
import { soundCueLayer } from "./page-shell";
import { renderReview } from "./params";
import { trainingPack } from "./page-map";
import { audio, game, paused, yaw } from "./battle-state";

export const skyPlanes: Aircraft[] = [];
// Sounds shown on screen (Controls, src/sound-cues.ts): shells landing near you come from the audio's own plan.
export const soundCues = new SoundCues();
let shownSoundCues = "";
export const battlefield = new BattlefieldFeedback(
  (cue) => {
    audio?.play(cue);
    const landing = cue.kind === "incoming" ? cue.path?.at(-1)?.at : undefined;
    if (landing && game) soundCues.hear("shell", landing, game.localPlayer, performance.now());
  },
  new MenVoices((call) => audio?.live && audio.men.say(call)),
);
export function updateSoundCues(now: number) {
  const p = game.localPlayer,
    markup = soundCues.enabled && !paused && p.hp > 0 ? soundCues.html(p, yaw, now) : "";
  if (markup !== shownSoundCues) soundCueLayer.innerHTML = shownSoundCues = markup;
}
export const coopSaluteVoices = new CoopVoices(),
  coopRallyVoices = new CoopVoices();
export const markEar = new MarkEar();
export function sound(freq: number, length = 0.08, volume = 0.04) {
  audio?.tone(freq, length, volume);
}
// The score plays in battles: not over the sergeant on the Training Grounds, nor in render reviews.
export const scored = () => !trainingPack && !renderReview;
