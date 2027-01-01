// The killcam on the page (src/killcam.ts): when it may play, its line at the foot of the screen, the mark
// over the player himself, its one sound, and the click that ends it.
import { Killcam } from "../killcam";
import { clickName } from "../input-names";
import { eyeHeightOf } from "../crouch";
import { mapTraits } from "../map-traits";
import { offScreen } from "../objective-markers";
import { phoneVisit } from "../phone-visit";
import { stageKillcam } from "../render/killcam";
import { shownName } from "../soldier-names";
import type { Event } from "../sim-types";
import { game, renderer, settings, spectator } from "./battle-state";
import { calm } from "./controls";
import { training } from "./page-map";
import { columns, el } from "./page-shell";
import { params, renderReview } from "./params";
import { battlefield } from "./sounds";

const killcam = new Killcam();
const label = document.createElement("div"),
  name = document.createElement("b"),
  hint = document.createElement("small"),
  you = document.createElement("div");
label.className = "spectate-label killcam-label";
label.setAttribute("role", "status");
label.hidden = true;
label.append(name, hint);
you.className = "killer-pin killcam-you";
you.setAttribute("aria-hidden", "true");
you.hidden = true;
you.append(document.createElement("i"), Object.assign(document.createElement("span"), { textContent: "YOU" }));
// A phone has no room for that line: there it is under the flags.
(phoneVisit.on ? el("hud") : columns.foot).append(label);
el("hud").append(you);

// The stills of a render review are of the death view itself, unless they ask for this.
const offered = !renderReview || params.has("killcam");
/** Whether this battle has one at all. A mission is not a fight between two sides, and training has its own lessons. */
const plays = () =>
  offered && settings.killcam && !calm && !training && !game.mission && !mapTraits(game.map).practice && game.phase === "playing";

/** After a tick, or before a picture online, where no tick runs on the page. */
export function recordKillcam() {
  if (plays()) killcam.record(game);
}
export function hearKillcam(e: Event) {
  if (plays()) killcam.event(game, e);
}
export const killcamShown = () => killcam.show;
/** A click or a tap: back to where he lies. Says whether there was anything to end. */
export function skipKillcam() {
  if (!killcam.show) return false;
  killcam.skip();
  return true;
}

/** Before the picture of `tick` is drawn. */
export function playKillcam(tick: number) {
  recordKillcam();
  const show = killcam.update(game, tick, plays() && spectator.current === null);
  stageKillcam(renderer, show);
  const killer = show && game.players[show.killer],
    shot = show?.told.find((e) => e.type === "fire" && e.actor === show.killer);
  if (shot?.type === "fire") battlefield.replay(game, shot);
  if (label.hidden !== !show) {
    label.hidden = !show;
    el("hud").classList.toggle("killcam", !!show);
  }
  if (!killer) return;
  const title = `KILLCAM · ${shownName(game, killer).toUpperCase()}`,
    how = phoneVisit.on ? "TAP TO SKIP" : `${clickName()} TO SKIP`;
  if (name.textContent !== title) name.textContent = title;
  if (hint.textContent !== how) hint.textContent = how;
}
/** Once it is drawn: where the player himself is in it. */
export function markKillcam(shown: boolean) {
  const own = shown ? killcam.show?.men.get(killcam.show.victim) : undefined;
  const at = own && renderer.project({ x: own.x, y: own.y + (own.hp > 0 ? eyeHeightOf(own) + 0.35 : 0.9), z: own.z });
  you.hidden = !at || offScreen(at, innerWidth, innerHeight, { left: 0, right: 0, top: 0, bottom: 0 });
  if (at && !you.hidden) you.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
}
