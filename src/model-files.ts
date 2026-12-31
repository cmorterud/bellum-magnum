// Models made in Blender (art/), fetched once each when something first needs
// them. While one is on its way, and if it never comes, the caller goes on
// showing the shape made in code. A trial: only with `?blender` in the address.
import { type GlbPart, readGlb } from "./glb-read";
import { publicAsset } from "./public-assets";

export const blenderAsked = () => typeof location !== "undefined" && new URLSearchParams(location.search).has("blender");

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
