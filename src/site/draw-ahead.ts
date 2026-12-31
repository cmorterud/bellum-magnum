// While a visitor reads, workers draw the textures every battlefield needs, then
// shape the ground of the one picked, and put it all in the browser's store
// (src/kept-pictures.ts), so the battle that follows only reads it. The page
// itself only lays out that battlefield, in short slices.
import { basicComputer } from "../basic-computer";
import { chosenLook, startingLook } from "../look-choice";
import { makeProgramsAhead } from "../programs-ahead";
import { saveKeys, saveStore } from "../save-store";
import { coopMode } from "./catalogue";
import type { Changed, ChoiceStore } from "./choices";
import { whenIdle } from "./dom";

/** Milliseconds a new pick stands before its ground is begun. */
const settleMs = 1500;
let workers: Worker[] = [];
let opening = false;
let programs: Worker | undefined;
/** Still drawing, for the battlefield picked now; undefined before the first is begun. The driver's programs are not
 * waited for: they take longest, and go on beside the battle being built. */
let atWork: Set<Worker> | undefined;
let heard: (() => void) | undefined;
/** What no battle begins without is drawn, for the battlefield picked: the battle itself may be gone on to. It draws the other pictures once it stands. */
export const drawnAhead = () => atWork?.size === 0;
/** Calls this each time that comes true. */
export function onDrawnAhead(hear: () => void) {
  heard = hear;
}
const hire = (worker: Worker) => {
  worker.onerror = () => worker.terminate();
  workers.push(worker);
  return worker;
};

/** Begins, on up to half of the machine and never on a connection or a machine that is short of room. */
export async function drawAhead(choices: ChoiceStore) {
  const { deviceMemory, connection } = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if ((navigator.hardwareConcurrency ?? 2) < 2 || (deviceMemory ?? 8) < 4 || connection?.saveData || typeof caches === "undefined") return;
  // Not known yet, a basic computer would be given the higher levels' programs, which only keep its driver from the battle's own.
  await basicComputer.known;
  if (opening) return;
  draw(choices);
  let settling = 0;
  choices.listen((changed) => {
    if (!(["field", "mode"] satisfies Changed[]).some((key) => changed.has(key))) return;
    atWork = undefined;
    clearTimeout(settling);
    // Not once a battle is opening: its own workers are at it.
    settling = window.setTimeout(() => !opening && draw(choices), settleMs);
  });
}

function draw({ now: { field, mode } }: ChoiceStore) {
  letGo();
  const drawing = (atWork = new Set<Worker>());
  const of = Math.min(3, navigator.hardwareConcurrency >> 1),
    chosen = saveStore.get(saveKeys.quality) ?? "auto",
    low = chosen === "auto" ? basicComputer.on : /^(auto:)?low$/.test(chosen),
    fine = !low && !/^(auto:)?medium$/.test(chosen);
  try {
    // The list holds what the look everyone starts with is drawn with: for the other, nothing would use them.
    if (chosenLook() === startingLook) programs = hire(makeProgramsAhead(field.id, low ? "low" : "", true));
    const artists = Array.from({ length: of }, (_, share) => {
      const artist = hire(new Worker(new URL("../surface-bake.worker.ts", import.meta.url), { type: "module" }));
      drawing.add(artist);
      artist.addEventListener("message", ({ data }) => {
        if (data === "drawn" && drawing.delete(artist) && !drawing.size && drawing === atWork) heard?.();
      });
      artist.postMessage({ type: "ahead", fine, share, of });
      return artist;
    });
    // The worker that will run the battle lays the battlefield out, and says what its ground is made from.
    const surveyor = hire(new Worker(new URL("../sim-worker/sim.worker.ts", import.meta.url), { type: "module" }));
    surveyor.onmessage = ({ data: { type, field, patches } }) => {
      surveyor.terminate();
      if (type === "surveyed")
        for (const [share, artist] of artists.entries()) artist.postMessage({ type: "field-ahead", field, patches, share, of });
    };
    surveyor.postMessage({ type: "survey", map: field.id, mode: coopMode(mode) });
  } catch {
    /* the battle draws them itself */
  }
  const mine = workers;
  import("./lay-out").then(
    ({ layOut }) =>
      layOut(
        field.id,
        () => workers !== mine,
        () => new Promise((done) => whenIdle(done, 200)),
      ),
    () => {
      /* the battle fetches and lays it out itself */
    },
  );
}

/** The battle is being built behind the website, with hands of its own for the pictures still to be drawn. */
export function leavePictures() {
  for (const worker of workers) if (worker !== programs) worker.terminate();
  workers = programs ? [programs] : [];
}

/** The battle built behind the website is opening: whatever programs are still to be made, it waits for. */
export function hurryPrograms() {
  opening = true;
  programs?.postMessage("hurry");
}

/** A battle is opening: its own workers take over. */
export function stopDrawing() {
  opening = true;
  letGo();
}
function letGo() {
  for (const worker of workers) worker.terminate();
  workers = [];
  programs = undefined;
}
