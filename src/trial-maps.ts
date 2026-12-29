import type { MapDefinition } from "./map";

// New layouts of battlefields players already have, on trial by a private link
// (src/app/page-map.ts). A solo page and its battle worker load them; a room
// never asks for one.
const trials: Record<string, () => Promise<MapDefinition>> = {
  trenches: async () => (await import("./ypres-bend-map")).ypresBendMap,
};
export const loadTrial = (id: string): Promise<MapDefinition> | undefined => (Object.hasOwn(trials, id) ? trials[id]() : undefined);
