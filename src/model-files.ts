// Models made in Blender (art/), fetched once each when something first needs
// them. While one is on its way, and if it never comes, the caller goes on
// showing the shape made in code. They go to players a group at a time (Cody,
// 2026-12-31): the rest is a trial, seen only with `?blender` in the address.
import { type GlbPart, readGlb } from "./glb-read";
import { publicAsset } from "./public-assets";

/** What the player holds, with his own hands; soldiers' clothes; vehicles, field guns and aeroplanes; trenches, props and trees; brick walls that break in ways made ahead; what stands past the edge of the battlefield. */
export type BlenderGroup = "held" | "clothes" | "vehicles" | "ground" | "walls" | "beyond";
/** Those that everybody has. */
export const forEverybody: readonly BlenderGroup[] = ["held", "vehicles", "ground", "clothes", "beyond"];
/** Whether to show a group: `?blender` shows all of them, `?blender=ground,held` only those, `?blender=0` none, to compare. */
export function blenderShown(group: BlenderGroup, address = typeof location === "undefined" ? undefined : location.search) {
  // Safari before 16.4 can't unzip them.
  if (address === undefined || typeof DecompressionStream === "undefined") return false;
  const asked = new URLSearchParams(address).get("blender");
  return asked === null ? forEverybody.includes(group) : asked === "" || asked === "1" || asked.split(",").includes(group);
}

const here = new Map<string, GlbPart[]>(),
  asked = new Map<string, Promise<GlbPart[] | undefined>>();

/** Fetches `public/models/<name>.glb`. Undefined if it can't be had: nothing breaks, and it isn't asked for again. */
export function askForModel(name: string): Promise<GlbPart[] | undefined> {
  let asking = asked.get(name);
  if (!asking) {
    asking = fetch(publicAsset(`models/${name}.glb`))
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(Error(String(r.status)))))
      .then(async (file) => {
        const parts = await readGlb(file);
        here.set(name, parts);
        return parts;
      })
      .catch(() => undefined);
    asked.set(name, asking);
  }
  return asking;
}
/** The model if it has come. */
export const modelHere = (name: string) => here.get(name);
