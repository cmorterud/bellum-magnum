// A processor too slow for Spring Offensive, told while the battlefield is
// built. The name of the graphics chip (src/graphics-chips.ts) says nothing of
// that: of the newcomers whose Spring Offensive ran under 45 frames a second,
// most had a good card beside an old processor, and ten of twelve had left
// within five minutes (2027-01-01). Building the battlefield is seconds of the
// same kind of work. So where the game itself chose that map for a newcomer and
// the work is slow, he goes to Railhead (src/light-battle.ts), as on a computer
// whose chip is known to be slow. It takes about a third of the page's work a
// frame; the smallest Spring Offensive saves only 15%, since the ground costs
// more than the men. A map he picked himself always stands.
//
// Kept tiny: the website asks it too.
import { lightBattle } from "./light-battle";
import { saveKeys, saveStore } from "./save-store";

/** In the address of a solo battle whose map nobody picked; `slow` once he was sent on. */
export const givenKey = "given";

/**
 * The page's own work on building the battlefield from which it is too slow,
 * ms. In real visits with Chrome and its like, those slow for their processor
 * took 3.5 s or more from first to last, all but one, and of the fast ones two
 * in twenty did. About three quarters of that is work (74% and 75% at two
 * speeds of one machine). Every visit's loading line now says its "build
 * work", to set this by.
 */
export const slowBuildMs: Readonly<Record<string, number>> = { "spring-offensive": 2700 };

/** Firefox takes long over it on fast computers too, so there its time says nothing. */
const inFirefox = (userAgent: string) => /firefox/i.test(userAgent);

/** Where to go instead once building took this long, or undefined to go on. */
export function lighterAddress(params: URLSearchParams, workMs: number, userAgent: string): URLSearchParams | undefined {
  if (params.get(givenKey) !== "1" || inFirefox(userAgent)) return;
  if (workMs < (slowBuildMs[params.get("map") ?? ""] ?? Infinity)) return;
  const next = new URLSearchParams(params);
  next.set("map", lightBattle.map);
  next.set(givenKey, "slow");
  next.delete("mode");
  next.delete("teamSize");
  return next;
}

type Store = Pick<typeof saveStore, "get" | "set">;

/**
 * He was sent on from a big map here. The battles offered next are light ones then, and a big one he picks says first
 * that it may run slowly, as on a basic computer (src/basic-computer.ts). Graphics and sizes stay his own.
 */
export const slowProcessor = (store: Store = saveStore) => store.get(saveKeys.processor) === "slow";
export const foundSlowProcessor = (store: Store = saveStore) => store.set(saveKeys.processor, "slow");

/** A big map he picked all the same was built fast enough: the first time was bad luck, such as another program at work. */
export function builtFast(map: string, workMs: number, userAgent: string, store: Store = saveStore) {
  if (slowProcessor(store) && !inFirefox(userAgent) && workMs < (slowBuildMs[map] ?? 0)) store.set(saveKeys.processor, "able");
}
