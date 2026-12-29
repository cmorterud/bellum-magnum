// The end of a battle as the player sees and hears it (src/battle-close.ts):
// who won and why, over the field he still walks about, whistles down the
// line and the winners' cheer. The results come up when it is over; alone,
// Enter brings them at once, and online everybody comes to the lobby together.
import { battleEnding } from "../battle-endings";
import { battleReason, resultWord } from "../battle-reason";
import { closeTimes, closingNow, skipClose } from "../battle-close";
import { playWhistle } from "../charge-audio";
import { dist } from "../map";
import { introText } from "../match-intro";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { audio, game, paused, simWorker, simWorkerReady } from "./battle-state";
import { tacticalMap } from "./controls";
import { lowerGlasses } from "./glasses";
import { inputNames } from "../input-names";
import { el } from "./page-shell";
import { map } from "./page-map";
import { coopMode } from "./params";

let timers: number[] = [];
const later = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));

let shown: Game | undefined;
/** Every frame: up as soon as the battle is decided, for a player who has only just joined too, and gone with it. */
export function drawClose() {
  if (closingNow(game)) {
    if (shown !== game) showClose();
  } else if (shown) hideClose();
}
/** The battle is decided: say so, and let it be heard. */
function showClose() {
  hideClose();
  shown = game;
  tacticalMap.close();
  lowerGlasses();
  const result = resultWord(game);
  let root = document.getElementById("battle-close");
  if (!root) {
    root = document.createElement("div");
    root.id = "battle-close";
    el("intro").after(root);
  }
  root.className = `battle-close ${result.toLowerCase()}`;
  root.innerHTML =
    `<div class="battle-close-card" role="status"><strong>${result}</strong><span>${introText(battleReason(game))}</span></div>` +
    (coopMode ? "" : `<div class="battle-close-skip"><b>${inputNames.pad?.next ?? (inputNames.pad ? "↓" : "ENTER")}</b> Results</div>`);
  document.body.classList.add("battle-over");
  const ending = battleEnding(map, game.winner);
  if (ending?.call) later(2600, () => audio?.bugle(ending.call!));
  // The winners' officers whistle the stop, the nearest first, and the word goes down the line.
  const ear = game.localPlayer,
    nearest = (men: Soldier[]) => men.sort((a, b) => dist(a, ear) - dist(b, ear)),
    winners = nearest(game.players.filter((p) => p.hp > 0 && !p.downed && (game.winner === "draw" || p.team === game.winner)));
  [0, 5, 11].forEach((n, i) => {
    const man = winners[Math.min(n, winners.length - 1)];
    if (man && (i === 0 || n < winners.length))
      later(500 + i * 700, () => {
        if (audio) playWhistle(audio, { x: man.x, y: man.y + 1.6, z: man.z }, 0.13, i > 0);
      });
  });
  // A cheer is real men's or nothing (src/voice-bank.ts): silent until somebody has recorded one.
  const c = closingNow(game);
  if (game.winner === "draw" || !c) return;
  for (const man of winners.filter((p) => !game.humanPlayerIds.includes(p.id)).slice(0, 10))
    later(((closeTimes(man.id, c).acts - c.at) * 1000) / 30, () => {
      const at = { x: man.x, y: man.y + 1.5, z: man.z };
      audio?.men.say({ sound: "cheer", actor: man.id, at, volume: 0.4, distance: audio.far(at) });
    });
}
function hideClose() {
  shown = undefined;
  for (const t of timers) clearTimeout(t);
  timers = [];
  document.getElementById("battle-close")?.replaceChildren();
  document.body.classList.remove("battle-over");
}
/** Enter: a player on his own has seen enough. */
export function skipCloseShown() {
  if (coopMode || paused || !closingNow(game)) return false;
  if (simWorker && simWorkerReady) simWorker.send({ type: "skipClose" });
  else skipClose(game);
  return true;
}
