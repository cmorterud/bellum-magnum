import { saveKeys, saveStore } from "./save-store";

// The look the player chose, apart from the shaders that draw it
// (src/art-look.ts), so that the website can ask without fetching those.

export type ArtLook = "comic" | "poster";
export const artLooks: Record<ArtLook, string> = { comic: "Comic", poster: "Poster" };
export const chosenLook = (): ArtLook => (saveStore.get(saveKeys.look) === "poster" ? "poster" : "comic");
export const saveLook = (look: ArtLook) => saveStore.set(saveKeys.look, look);
