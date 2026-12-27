// What tools/play-through.mjs plays: every battlefield in every mode players
// are offered, read off the cards, so a new one is played without being listed.
import { build } from "esbuild";

const root = new URL("..", import.meta.url).pathname;

/** The cards' word for a mode, as ?mode= has it. */
const pageMode = (card, mode) => (mode === "attack" || (mode === card.modes[0] && mode !== "mission") ? "default" : mode);

/** Every battle on offer: { map, mode, seconds, rounds }. A battlefield's own battle runs its full length once. */
export function battlesOf(cards, offered) {
  return cards.flatMap((card) =>
    offered(card.modes).map((mode, i) => ({
      map: card.id,
      mode: pageMode(card, mode),
      // A mission ends by its own clock. The other modes are played twice in one page, short,
      // which is where memory that isn't given back shows.
      ...(i === 0 || mode === "mission" ? { seconds: 480, rounds: 1 } : { seconds: 150, rounds: 2 }),
    })),
  );
}

export async function everyBattle() {
  const { outputFiles } = await build({
    stdin: {
      contents: 'export { mapCards } from "./src/maps/cards"; export { offeredModes } from "./src/hold-offered";',
      resolveDir: root,
    },
    bundle: true,
    format: "esm",
    write: false,
  });
  const { mapCards, offeredModes } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString("base64")}`);
  return battlesOf(mapCards, offeredModes);
}

export const nameOf = (battle) => `${battle.map}:${battle.mode}`;

/** "sawmill:default,zeppelin" picks a battle, or every battle of a battlefield; "all" picks everything. */
export function pick(battles, wanted) {
  if (!wanted || wanted === "all") return battles;
  return wanted.split(",").flatMap((want) => {
    const found = battles.filter((b) => nameOf(b) === want.trim() || b.map === want.trim());
    if (!found.length) throw Error(`No battle called ${want.trim()}: ${battles.map(nameOf).join(", ")}`);
    return found;
  });
}

/** Deals the battles into `count` hands that take about as long as each other. */
export function deal(battles, count) {
  const hands = Array.from({ length: Math.min(count, battles.length) }, () => ({ seconds: 0, battles: [] }));
  const cost = (b) => 60 + b.seconds * b.rounds;
  for (const battle of [...battles].sort((a, b) => cost(b) - cost(a))) {
    const least = hands.reduce((a, b) => (b.seconds < a.seconds ? b : a));
    least.seconds += cost(battle);
    least.battles.push(battle);
  }
  return hands.map((hand) => hand.battles);
}

// node tools/play-list.mjs [battles] [hands]: the hands as JSON, for a workflow's matrix.
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  const hands = deal(pick(await everyBattle(), process.argv[2]), Number(process.argv[3] ?? 6));
  console.log(JSON.stringify(hands.map((hand) => hand.map(nameOf).join(","))));
}
