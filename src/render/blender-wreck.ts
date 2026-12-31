// A trial (`?blender`): a destroyed Mark IV burst open and off its track,
// modelled in Blender from our own tank (art/mark_iv_wreck.py). Today's is the
// whole tank painted black.
import { readGlb, type GlbPart } from "../glb-read";
import { publicAsset } from "../public-assets";

let parts: GlbPart[] | undefined, asked: Promise<GlbPart[] | undefined> | undefined;

export const blenderWreckAsked = (model: string) =>
  model === "mark-iv" && typeof location !== "undefined" && new URLSearchParams(location.search).has("blender");

/** Fetches it ahead, as the first Mark IV comes into the battle. */
export const fetchWreck = () =>
  (asked ??= fetch(publicAsset("models/mark_iv_wreck.glb"))
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(Error(String(r.status)))))
    .then((file) => (parts = readGlb(file)))
    .catch(() => undefined));

/** The wreck once it has come. Until then, and if it never does, the usual one stands. */
export const wreckPart = () => parts?.[0];
