// The key that spends valour, and Hold the Line's works, placed and drawn.
import { gunnerOffered } from "../gunner-turn";
import { valourReason } from "../valour";
import { buttons } from "./buttons";
import type { WorkKind } from "../hold-works";
import { type HoldView, buildChoices, buildOrder, siteOf } from "./hold-view";
import { setsUpKit } from "../emplacements";
import { nightfall } from "../hold-waves";
import { keyLabel } from "../controls";
import { holdView } from "./page-shell";
import { game, yaw, pitch, audio, renderer, paused, settings, setArtilleryNotice, setArtilleryNoticeUntil } from "./battle-state";
import { tacticalMap } from "./controls";
import { glasses, lowerGlasses } from "./glasses";

// Valour (src/valour.ts): its key takes him up to the aeroplane's gun, or says why not.
export function pressValour() {
  const p = game.localPlayer;
  if (p.hp <= 0 || p.downed || p.aloft || !gunnerOffered(game.map)) return;
  const reason = valourReason(game, p);
  if (!reason) {
    buttons.pendingValour = true;
    buttons.fire = buttons.aim = buttons.triggerDown = buttons.placingGun = false;
    return;
  }
  audio?.fieldTelephone("ready", 0.02);
  setArtilleryNotice(reason.toUpperCase());
  setArtilleryNoticeUntil(performance.now() + 1800);
}
// What he builds between waves in Hold the Line, or as an engineer (src/app/hold-view.ts).
export let lastBuilt: WorkKind = "sandbags",
  // The gun about to be set up, drawn where it would stand from the next frame.
  holdGhost: ReturnType<HoldView["draw"]>;
export const holdOwnGun = () => setsUpKit(game.localPlayer) && !game.localPlayer.emplacementLost;
export function openBuilding(open: boolean) {
  if (buttons.building) lastBuilt = buttons.building;
  if (!buildChoices(game).includes(lastBuilt)) lastBuilt = "sandbags";
  buttons.building = open ? lastBuilt : undefined;
  if (!open) return;
  buttons.fire = buttons.aim = buttons.triggerDown = buttons.placingGun = false;
  if (glasses) lowerGlasses();
}
export function placeWork() {
  const order = buildOrder(game.localPlayer, buttons.building!, yaw, pitch);
  if (!siteOf(game, game.localPlayer, order).reason) buttons.pendingBuild = order;
  else audio?.fieldTelephone("ready", 0.02);
}
export function drawHold() {
  if (game.hold) nightfall(game);
  holdGhost = holdView.draw(renderer, game, !paused && !tacticalMap.open && !glasses, buttons.building, yaw, pitch, {
    build: keyLabel(settings.bindings.emplace),
    ownGun: holdOwnGun(),
  });
}
