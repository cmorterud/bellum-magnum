// Whether this is a basic computer, one that can't keep a full battle smooth:
// its graphics chip is known to be slow (src/graphics-chips.ts), or its first
// battle showed it. It then starts lighter: Low graphics from the first
// picture, each battlefield's smallest battle, and Railhead for somebody's
// first. All of it is only where he starts: whatever he picks himself stands.
// On a phone, which starts there anyway, it means the plainer ground and light.
//
// The chip is looked up once in a browser, by a worker, and the answer kept.
// ?chip=basic or ?chip=able says it for a test; scripted browsers count as able.
//
// Kept tiny: boot.ts asks before anything else loads.
import { saveKeys, saveStore } from "./save-store";

/** Longest a battle waits to be told, ms. */
const patienceMs = 1500;
const isAnswer = (text: string | null | undefined) => text === "basic" || text === "able";
// What is kept of an able one. Until 2027 it was "able", and an Intel Mac in Safari was taken for one: it is asked again.
const keptAble = "able-2027";

export const basicComputer = {
  on: false,
  /** Settles once `on` is final. */
  known: Promise.resolve(),
};

/** A battle here was slow all the same (AutoQuality.tooSlow, or a phone's in src/app/slow-battle.ts): from the next page on it is a basic one. */
export const foundTooSlow = (store: Pick<typeof saveStore, "set"> = saveStore) => store.set(saveKeys.chip, "basic");

export function findBasicComputer(
  params: URLSearchParams,
  scripted = navigator.webdriver === true,
  store: Pick<typeof saveStore, "get" | "set"> = saveStore,
) {
  const asked = params.get("chip"),
    answer = isAnswer(asked) ? asked : scripted ? keptAble : store.get(saveKeys.chip);
  basicComputer.on = answer === "basic";
  basicComputer.known = Promise.resolve();
  if (isAnswer(asked) || answer === "basic" || answer === keptAble || typeof Worker === "undefined") return;
  basicComputer.known = new Promise((done) => {
    let waiting = true;
    const settle = (basic?: boolean) => {
      // An answer that comes too late for this visit is there for the next.
      if (basic !== undefined) store.set(saveKeys.chip, basic ? "basic" : keptAble);
      if (waiting) basicComputer.on = !!basic;
      waiting = false;
      done();
    };
    setTimeout(settle, patienceMs);
    try {
      const worker = new Worker(new URL("./basic-computer.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }: MessageEvent<boolean | undefined>) => settle(data);
      worker.onerror = () => settle();
    } catch {
      settle();
    }
  });
}
