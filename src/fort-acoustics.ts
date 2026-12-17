import type { FortLayout, FortRect } from "./fort-vaux-map";
import type { Vec } from "./engine/vec";

export type FortAcoustics = { passage: number; cistern: number; yard: number };

function inside(at: Vec, r: FortRect) {
  // Fade across roughly one metre at each doorway, even when crossing at a run.
  const edge = Math.min(at.x - r.x0, r.x1 - at.x, at.z - r.z0, r.z1 - at.z);
  const mix = Math.max(0, Math.min(1, 0.5 + edge));
  return mix * mix * (3 - 2 * mix);
}

export function fortAcoustics(fort: FortLayout, at: Vec): FortAcoustics {
  const yard = inside(at, fort.yard);
  const cisternRoom = fort.rooms.find((room) => room.id === "cistern");
  if (!cisternRoom) return { passage: 0, cistern: 0, yard };
  const cistern = inside(at, cisternRoom) * (1 - yard);
  const west = fort.approach.serviceEntry.blue.x,
    east = fort.approach.serviceEntry.red.x;
  let passage = 0;
  for (const rect of fort.passages) {
    // Use the service run and its branch north of the Cistern. This excludes
    // the side routes joining the stores to the two rear entries.
    if (rect.x0 < west - 2 || rect.x1 > east + 2 || rect.z0 >= cisternRoom.z0) continue;
    passage = Math.max(passage, inside(at, rect));
  }
  return { passage: passage * (1 - cistern) * (1 - yard), cistern, yard };
}
