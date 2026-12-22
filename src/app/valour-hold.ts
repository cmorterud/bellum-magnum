// Valour's rewards and Hold the Line's works, placed and drawn.
import { valourTiers, valourReady, valourOf, type ValourOrder, valourReason } from "../valour";
import { mapTraits } from "../map-traits";
import { buttons } from "./buttons";
import { type WorkKind, workSite } from "../hold-works";
import { type HoldView, buildOrder } from "./hold-view";
import { setsUpKit } from "../emplacements";
import { nightfall } from "../hold-waves";
import { keyLabel } from "../controls";
import { glassesMark } from "../field-glasses";
import { strafeRules } from "../strafe-path";
import { holdView, valourView } from "./page-shell";
import { game, yaw, pitch, audio, renderer, paused, settings, setArtilleryNotice, setArtilleryNoticeUntil } from "./battle-state";
import { tacticalMap } from "./controls";
import { glasses, lowerGlasses } from "./glasses";

// Valour (src/valour.ts): its key takes the trench gun, or lays the line for a
// fighter once that is paid for; pressed again, it takes the plate if he can
// pay for that, or else the gun, instead.
const valourInstead = () =>
  valourTiers(game).find((t) => t.kind === (valourReady(game, game.localPlayer)?.kind === "iron" ? "iron" : "trenchGun"))!;
export function pressValour() {
  const p = game.localPlayer;
  if (p.hp <= 0 || p.downed || mapTraits(game.map).practice) return;
  const strafe = valourTiers(game).find((t) => t.kind === "strafe");
  if (!strafe || valourOf(p) < strafe.cost || buttons.markingStrafe) return spendValourOn({ kind: valourInstead().kind });
  buttons.fire = buttons.aim = buttons.placingGun = false;
  buttons.markingStrafe = true;
}
// Hold the Line: what he builds between waves (src/app/hold-view.ts).
export let lastBuilt: WorkKind = "sandbags",
  // The gun about to be set up, drawn where it would stand from the next frame.
  holdGhost: ReturnType<HoldView["draw"]>;
export const holdOwnGun = () => setsUpKit(game.localPlayer) && !game.localPlayer.emplacementLost;
export function openBuilding(open: boolean) {
  if (buttons.building) lastBuilt = buttons.building;
  buttons.building = open ? lastBuilt : undefined;
  if (!open) return;
  buttons.fire = buttons.aim = buttons.triggerDown = buttons.placingGun = buttons.markingStrafe = false;
  if (glasses) lowerGlasses();
}
export function placeWork() {
  const order = buildOrder(game.localPlayer, buttons.building!, yaw, pitch);
  if (!workSite(game, game.localPlayer, order).reason) buttons.pendingBuild = order;
  else audio?.fieldTelephone("ready", 0.02);
}
export function drawHold() {
  if (game.hold) nightfall(game);
  holdGhost = holdView.draw(renderer, game, !!game.hold && !paused && !tacticalMap.open && !glasses, buttons.building, yaw, pitch, {
    build: keyLabel(settings.bindings.emplace),
    ownGun: holdOwnGun(),
  });
}
export function strafeOrder(): ValourOrder {
  const at = glassesMark(game.map, (a, b) => game.collision.ray(a, b), game.localPlayer, yaw, pitch, strafeRules.range);
  return { kind: "strafe", ...(at ? { x: at.x, z: at.z } : {}), yaw };
}
export function spendValourOn(order: ValourOrder) {
  const reason = valourReason(game, game.localPlayer, order);
  if (!reason) {
    buttons.pendingValour = order;
    buttons.markingStrafe = false;
    buttons.fire = buttons.triggerDown = false;
    return;
  }
  audio?.fieldTelephone("ready", 0.02);
  setArtilleryNotice(reason.toUpperCase());
  setArtilleryNoticeUntil(performance.now() + 1800);
}
export function drawValour(now: number) {
  const marking = buttons.markingStrafe && !paused && !tacticalMap.open && !glasses;
  const order = marking ? strafeOrder() : undefined;
  valourView.draw(
    renderer,
    game,
    now,
    order && {
      at: order.x === undefined ? null : { x: order.x, z: order.z! },
      yaw,
      reason: valourReason(game, game.localPlayer, order),
      key: keyLabel(settings.bindings.valour),
      instead: valourInstead().name,
    },
  );
}
