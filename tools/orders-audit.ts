// Offline all-bot matches of Changing Orders (src/orders.ts). Bundle with esbuild for Node:
//   npx esbuild tools/orders-audit.ts --bundle --platform=node --format=esm --outfile=<out>.mjs
//   node <out>.mjs <map> <first seed> <matches> [teamSize|-] [order] [winner before it] [first raider]
// With an order (from 0) only that one is played, from the spawns, by the side its last winner makes the attacker.
// Prints each match's orders: who won it, how long it took, and what happened at the gun.
import { battlefields } from "../src/battlefields";
import { battleModes } from "../src/battle-modes";
import { botCommand } from "../src/bot-brain";
import { WorldCollision } from "../src/collision-world";
import { idle } from "../src/command";
import { prepareNavigation } from "../src/navigation";
import { Game } from "../src/simulation";
import type { Team } from "../src/sim-types";
import { openOrder, ordersRules } from "../src/orders";
import { supportsTanks } from "../src/tanks";

const [id = "spring-offensive", first = "1", matches = "1", sizeText = "-", only, last = "blue", raider] = process.argv.slice(2);
const field = battlefields.find((m) => m.id === id),
  whole = field && battleModes(field).find((m) => m.id === "orders")?.map;
if (!whole) throw Error(`${id} has no orders`);
const map = only ? { ...whole, orders: { ...whole.orders!, orders: [whole.orders!.orders[Number(only)]] } } : whole;
for (let seed = Number(first); seed < Number(first) + Number(matches); seed++) {
  const g = new Game(
    new WorldCollision(map),
    true,
    0,
    seed,
    { difficulty: "regular" },
    { map, humanPlayerIds: [], tanks: supportsTanks(map), ...(sizeText !== "-" ? { teamSize: Number(sizeText) } : {}) },
  );
  if (only) {
    g.orders = openOrder(g, 0, ordersRules.pauseTicks, { ...g.orders!, raider: raider as Team | undefined, won: [last as Team] });
    for (const p of g.players) g.respawn(p);
  }
  prepareNavigation(g.map);
  const deaths = { blue: 0, red: 0 },
    told: string[] = [];
  let gun = "";
  while (g.phase === "playing") {
    const before = g.orders!;
    g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
    const time = Math.round((g.tick - before.opensAt) / 30);
    for (const e of g.events) {
      if (e.type === "death") deaths[g.players[e.actor].team]++;
      if (e.type !== "orders") continue;
      if (e.phase === "laid" || e.phase === "pulled" || e.phase === "blown") gun += ` ${e.phase} ${time}s`;
      if (e.phase !== "won") continue;
      const how =
        e.kind === "hold"
          ? ` held ${Math.round(before.held.blue / 30)}:${Math.round(before.held.red / 30)}`
          : ` ${before.attacker} attacks`;
      told.push(`${e.kind} ${e.flag}${how}${gun} -> ${e.team} ${time}s, dead ${deaths.blue}:${deaths.red}`);
      gun = "";
      deaths.blue = deaths.red = 0;
    }
  }
  console.log(`seed ${seed}: ${g.winner} ${g.scores.blue}-${g.scores.red} in ${Math.round(g.tick / 30)}s\n  ${told.join("\n  ")}`);
}
