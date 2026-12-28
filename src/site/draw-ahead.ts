// While a visitor reads, workers draw the textures every battlefield needs and
// put them in the browser's store (src/kept-pictures.ts), so the battle that
// follows only reads them. The page itself does none of it.
import { saveKeys, saveStore } from "../save-store";

let artists: Worker[] = [];

/** Begins, on up to half of the machine and never on a connection or a machine that is short of room. */
export function drawAhead() {
  const threads = navigator.hardwareConcurrency ?? 2,
    count = Math.min(3, threads >> 1),
    { deviceMemory, connection } = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (artists.length || count < 1 || (deviceMemory ?? 8) < 4 || connection?.saveData || typeof caches === "undefined") return;
  const fine = !["low", "medium"].includes(saveStore.get(saveKeys.quality) ?? "");
  try {
    for (let share = 0; share < count; share++) {
      const artist = new Worker(new URL("../surface-bake.worker.ts", import.meta.url), { type: "module" });
      artist.onerror = () => artist.terminate();
      artist.postMessage({ type: "ahead", fine, share, of: count });
      artists.push(artist);
    }
  } catch {
    /* the battle draws them itself */
  }
}

/** A battle is opening: its own workers take over. */
export function stopDrawing() {
  for (const artist of artists) artist.terminate();
  artists = [];
}
