// Whether this is a basic computer, one that can't keep a full battle smooth:
// its graphics chip is known to be slow (src/graphics-chips.ts), or its first
// battle showed it. It then starts lighter: Low graphics from the first
// picture, each battlefield's smallest battle, and Railhead for somebody's
// first. All of it is only where he starts: whatever he picks himself stands.
// On a phone, which starts there anyway, it means the plainer ground and light.
//
// A phone whose chip is slow, or whose battle was far too slow for it, is
// weak as well: it is offered only the lighter battles (src/phone-visit.ts).
// That is kept apart from the plainer picture, which a good phone gets too
// once it is held to 30 frames a second, as an iPhone saving its battery is.
//
// The chip is looked up once in a browser, by a worker, and the answer kept.
// ?chip=basic or ?chip=able says it for a test; scripted browsers count as able.
//
// Kept tiny: boot.ts asks before anything else loads.
import { phoneVisit } from "./phone-visit";
import { saveKeys, saveStore } from "./save-store";

/** Longest a battle waits to be told, ms. */
const patienceMs = 1500;
const isAnswer = (text: string | null | undefined) => text === "basic" || text === "able";
// What is kept of an able one. Until 2027 it was "able", and an Intel Mac in Safari was taken for one: it is asked again.
const keptAble = "able-2027";

export const basicComputer = {
  on: false,
  /** A phone that is offered only the lighter battles. */
  weakPhone: false,
  /** Settles once `on` is final. */
  known: Promise.resolve(),
};

/** A battle here was slow all the same (AutoQuality.tooSlow, or a phone's in src/app/slow-battle.ts): from the next page on it is a basic one. */
export const foundTooSlow = (store: Pick<typeof saveStore, "set"> = saveStore) => store.set(saveKeys.chip, "basic");

/** A battle on this phone was far too slow (src/app/slow-battle.ts). */
export const foundWeakPhone = (store: Pick<typeof saveStore, "set"> = saveStore) => {
  basicComputer.weakPhone = true;
  store.set(saveKeys.phone, "weak");
};

export function findBasicComputer(
  params: URLSearchParams,
  scripted = navigator.webdriver === true,
  store: Pick<typeof saveStore, "get" | "set"> = saveStore,
  phone = phoneVisit.on,
) {
  const asked = params.get("chip"),
    answer = isAnswer(asked) ? asked : scripted ? keptAble : store.get(saveKeys.chip);
  basicComputer.on = answer === "basic";
  const phoneAnswer = isAnswer(asked) ? (asked === "basic" ? "weak" : "able") : scripted ? "able" : store.get(saveKeys.phone);
  basicComputer.weakPhone = phone && phoneAnswer === "weak";
  basicComputer.known = Promise.resolve();
  const chipKnown = answer === "basic" || isAnswer(asked) || answer === keptAble;
  if ((chipKnown && (!phone || phoneAnswer)) || typeof Worker === "undefined") return;
  basicComputer.known = new Promise((done) => {
    let waiting = true;
    const settle = (basic?: boolean) => {
      // An answer that comes too late for this visit is there for the next.
      if (basic !== undefined) {
        if (!chipKnown) store.set(saveKeys.chip, basic ? "basic" : keptAble);
        if (phone) store.set(saveKeys.phone, basic ? "weak" : "able");
      }
      if (waiting) {
        if (!chipKnown) basicComputer.on = !!basic;
        basicComputer.weakPhone = phone && !!basic;
      }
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
