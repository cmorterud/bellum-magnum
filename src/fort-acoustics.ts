import type { FortLayout, FortRect } from "./fort-vaux-map";
import type { Vec } from "./engine/vec";
import { fortLevel } from "./fort-plan";

export type FortAcoustics = { passage: number; cistern: number; yard: number };

function inside(at: Vec, r: FortRect) {
  // Fade across roughly one metre at each doorway, even when crossing at a run.
  const edge = Math.min(at.x - r.x0, r.x1 - at.x, at.z - r.z0, r.z1 - at.z);
  const mix = Math.max(0, Math.min(1, 0.5 + edge));
  return mix * mix * (3 - 2 * mix);
}

/** `open`: the turrets' holes let the day and its noise in (src/fort-breach.ts). */
export function fortAcoustics(fort: FortLayout, at: Vec, open = false): FortAcoustics {
  const level = fortLevel(at.y ?? 0);
  // The open roof sounds like the yard; the whole of the lowest level like the Cistern.
  if (level === "roof") return { passage: 0, cistern: 0, yard: 1 };
  if (level === "cistern")
    return { passage: 0, cistern: Math.max(...[...fort.lowRooms, ...fort.lowPassages].map((r) => inside(at, r))), yard: 0 };
  const yard = Math.max(inside(at, fort.yard), ...(open ? fort.breaches.map((b) => inside(at, b)) : []));
  const central = fort.rooms.find((room) => room.id === "central")!;
  const west = fort.approach.serviceEntry.blue.x,
    east = fort.approach.serviceEntry.red.x;
  let passage = 0;
  for (const rect of fort.passages) {
    // Use the service run and its branch north of the central casemate. This excludes
    // the side routes joining the stores to the two rear entries.
    if (rect.x0 < west - 2 || rect.x1 > east + 2 || rect.z0 >= central.z0) continue;
    passage = Math.max(passage, inside(at, rect));
  }
  return { passage: passage * (1 - inside(at, central)) * (1 - yard), cistern: 0, yard };
}
