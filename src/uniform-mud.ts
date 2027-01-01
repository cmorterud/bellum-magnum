import type { MapDefinition } from "./map";

// Mud and dust gathering on a soldier's legs over his life (polish E8): it
// starts at the boots and climbs the puttees to the knee, then up the
// thigh, faster on the move and fastest wading. Presentation only. Each leg
// carries two patches (shin and thigh) that grow as bones of the actor
// batch, like the wound patches, so the batch stays one draw.

// Seconds of steady walking to be caked to mid-thigh, and the colour, per ground.
export const mudLooks: Partial<Record<MapDefinition["id"], { seconds: number; color: string }>> = {
  trenches: { seconds: 200, color: "#5e4b36" },
  "st-eloi": { seconds: 190, color: "#54432f" },
  "night-raid": { seconds: 200, color: "#54432f" },
  verdun: { seconds: 260, color: "#5b4a36" },
  souville: { seconds: 260, color: "#5b4a36" },
  // Chalk: grey-white paste.
  "spring-offensive": { seconds: 280, color: "#8a8474" },
  // Dust off the scrub.
  gallipoli: { seconds: 380, color: "#9a8764" },
  beersheba: { seconds: 300, color: "#a08a62" },
  village: { seconds: 420, color: "#64553f" },
  // Dry valley turf and sawdust; the stream wets boots and puttees.
  sawmill: { seconds: 440, color: "#5f553f" },
  training: { seconds: 360, color: "#665640" },
  // Plaster dust in the galleries.
  "fort-vaux": { seconds: 500, color: "#8a8577" },
};
export const mudLook = (map: Pick<MapDefinition, "id">) => mudLooks[map.id];

// One step of the climb: `level` 0..1, `motion` 0..1 (stride), `wade` 0..1.
// Standing still it creeps up at a quarter of the walking rate (dust,
// spatter from shells); in rain it comes on half as fast again.
export function gatherMud(level: number, dt: number, map: Pick<MapDefinition, "id">, motion: number, wade: number, rain = false) {
  const look = mudLook(map);
  if (!look) return 0;
  const rate = ((0.25 + 0.75 * Math.min(1, motion) + 1.5 * Math.min(1, wade)) * (rain ? 1.5 : 1)) / look.seconds;
  return Math.min(1, level + rate * Math.max(0, dt));
}

// How much of each patch shows at a level: the shin fills first (boot to
// knee, by 0.6), then the thigh's lower half.
export function mudCover(level: number) {
  return { shin: Math.min(1, level / 0.6), thigh: Math.max(0, Math.min(1, (level - 0.45) / 0.55)) };
}
