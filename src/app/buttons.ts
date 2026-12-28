// The player's buttons as the page last read them, and the one-shot presses
// waiting for the next command (src/app/input.ts reads and writes these; the next
// tick's Command is built from them). One object instead of module variables
// in main.ts, so the page's parts can share it without a host passing each.
import type { Command } from "../command";
import type { Vec } from "../engine/vec";
import type { WorkKind } from "../hold-works";
import type { WeaponSlot } from "../loadouts";

export const buttons = {
  triggerDown: false,
  // Front line HUD: pressing reload shows the ammo card briefly, even on a full magazine.
  ammoPeekUntil: 0,
  // Held this frame.
  fire: false,
  aim: false,
  reload: false,
  mantle: false,
  grenade: false,
  smoke: false,
  melee: false,
  whistle: false,
  order: false,
  kick: false,
  // Pressed, waiting for the next command.
  pendingEquip: undefined as WeaponSlot | undefined,
  placingGun: false,
  // Hold the Line: what he is about to build (src/app/hold-view.ts), and
  // the order and the call for the wave on their way.
  building: undefined as WorkKind | undefined,
  pendingBuild: undefined as Command["build"],
  pendingCallWave: false,
  // Laying the line for a strafing run (src/app/valour-view.ts).
  markingStrafe: false,
  pendingValour: undefined as Command["valour"],
  kitCommand: undefined as "deploy" | "pack" | undefined,
  // Co-op: inputs still to carry a kit change to the room (chooseKit).
  coopKitSends: 0,
  pendingInteract: false,
  pendingRedeploy: false,
  pendingSalute: false,
  pendingRally: false,
  pendingSpot: false,
  // With the map open: the place on it he pointed at (src/spotting.ts).
  pendingPoint: undefined as Vec | undefined,
  pendingArtillery: undefined as Command["artillery"],
  pendingFlare: undefined as Command["flare"],
  pendingGas: undefined as Command["gasStrike"],
  pendingMask: false,
};
