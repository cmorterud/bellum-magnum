import { saveKeys, saveStore } from "./save-store";

// The look the player chose, apart from the shaders that draw it
// (src/art-look.ts), so that the website can ask without fetching those.

export type ArtLook = "comic" | "poster";
export const artLooks: Record<ArtLook, string> = { comic: "Comic", poster: "Poster" };
/** What every battle is drawn in until the player chooses (Cody, 31 December 2026). src/program-list.json holds its shaders: `npm run programs` after a change here. */
export const startingLook: ArtLook = "poster";
export const chosenLook = (): ArtLook => {
  const saved = saveStore.get(saveKeys.look);
  return saved === "comic" || saved === "poster" ? saved : startingLook;
};
export const saveLook = (look: ArtLook) => saveStore.set(saveKeys.look, look);
