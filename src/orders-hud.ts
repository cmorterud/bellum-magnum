// Changing Orders on the HUD (src/orders.ts): the strip under the score, the
// clock, the banners as one order gives way to the next, what to do at the
// gun, and the line at the end. Strings only, so it reads game state without
// touching the DOM.
import { flagOccupant } from "./domination";
import type { MapDefinition } from "./map";
import { flagStatus } from "./offensive";
import { gunWork, type OrderKind, orderOn, ordersRules, ordersToWin } from "./orders";
import type { Event, Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";
import { enemyAhead, hue, hueState, ownThenEnemy, viewerOf } from "./team-colors";

const seconds = (ticks: number) => Math.max(0, Math.ceil(ticks / 30));
const clock = (ticks: number) => {
  const s = seconds(ticks);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
const short = (ticks: number) => clock(ticks).replace(/^0/, "");
const words = ["no", "one", "two", "three", "four", "five", "six", "seven"];
const word = (n: number) => words[n] ?? String(n);

const jobs = {
  hold: ["HOLD", "HOLD"],
  raid: ["BLOW UP", "DEFEND"],
  defend: ["TAKE", "DEFEND"],
} as const satisfies Record<OrderKind, readonly [attacking: string, defending: string]>;
// With the bomb set, they keep it safe or stop it.
const withBomb = ["GUARD", "SAVE"] as const;
export type OrdersVerb = (typeof jobs)[OrderKind][number] | (typeof withBomb)[number];
/** What a side has to do in the order being fought. */
export const ordersVerb = (g: Pick<Game, "orders">, viewer: Team): OrdersVerb => {
  const o = g.orders!;
  return (o.charge ? withBomb : jobs[o.kind])[o.attacker && o.attacker !== viewer ? 1 : 0];
};
const flagOf = (g: Pick<Game, "orders" | "sectors">) => g.sectors[g.orders!.flag];
const place = (g: Pick<Game, "orders" | "sectors">) => (flagOf(g).name ?? `Flag ${flagOf(g).id}`).toUpperCase();
const job = (g: Game) => `${ordersVerb(g, viewerOf(g))} ${flagOf(g).id} · ${place(g)}`;
const attacking = (g: Game) => viewerOf(g) === g.orders!.attacker;

/** Until the order starts, until the bomb goes off, or until the order ends. */
export const ordersClock = (g: Game) => {
  const o = g.orders!;
  return clock((!orderOn(g) ? o.opensAt : (o.charge?.at ?? o.deadline)) - g.tick);
};

function status(g: Game) {
  const o = g.orders!,
    [own, enemy] = ownThenEnemy(g);
  if (!orderOn(g)) return `STARTS IN ${short(o.opensAt - g.tick)}`;
  if (o.kind === "hold") return `YOU ${short(o.held[own])} · THEM ${short(o.held[enemy])} · FIRST TO ${short(ordersRules.holdTicks)}`;
  if (o.kind === "defend") return `${attacking(g) ? "BEFORE" : "UNTIL"} TIME RUNS OUT`;
  if (o.charge) return `BOMB GOES OFF IN ${short(o.charge.at - g.tick)}`;
  return attacking(g) ? "SET A BOMB ON THE GUN" : "KEEP THEM OFF THE GUN";
}

export function ordersStrip(g: Game): string {
  const o = g.orders!,
    s = flagOf(g),
    total = g.map.orders!.orders.length;
  const state = hueState(g, s.contested ? "contested" : (s.owner ?? ""));
  const pips = Array.from({ length: total }, (_, i) => {
    const won = o.won[i];
    return `<i class="${won ? hue(g, won) : i === o.index ? "now" : ""}"></i>`;
  }).join("");
  return (
    `<span class="mode-tag offensive-tag orders-tag"><b class="objective-order ${o.kind === "hold" || attacking(g) ? "attack" : "defend"}">${job(g)}</b><small>${status(g)}</small></span>` +
    `<span class="sector flag-sector ${state} open active">${s.id}<div class="bar"><i class="${enemyAhead(s.control, viewerOf(g)) ? "redbar" : ""}" style="width:${Math.abs(s.control) * 100}%"></i></div></span>` +
    `<span class="mode-tag orders-won">ORDER ${o.index + 1} OF ${total} · WIN ${g.scoreLimit}<small>${pips}</small></span>`
  );
}

/** What to do at the flag he stands on, or nothing to say. */
export function ordersFlagNote(g: Game, p: Soldier, flag: string): string | undefined {
  const o = g.orders;
  if (!o) return undefined;
  if (flagStatus(g, o.flag) !== "open" || flagOf(g).id !== flag) return `FLAG ${flag} · NOT IN THIS ORDER`;
  if (!orderOn(g)) return `STARTS IN ${seconds(o.opensAt - g.tick)}`;
  if (o.kind !== "raid") return undefined;
  if (p.team === o.attacker) return o.charge ? "BOMB SET · KEEP THEM AWAY" : "SET THE BOMB";
  return o.charge ? "STOP THE BOMB" : "KEEP THEM OFF THE GUN";
}
/** The prompt at the gun: hold the key, and how far he is. */
export function ordersPrompt(g: Game, p: Soldier, key: string): string {
  const o = g.orders;
  if (!o || p.hp <= 0 || p.downed || !flagOccupant(g, p, flagOf(g))) return "";
  const work = gunWork(g, p);
  if (!work) return "";
  const own = o.work?.by === p.id && g.tick - o.work.at <= ordersRules.graceTicks ? o.work.ticks : 0,
    share = Math.round((own / (work === "lay" ? ordersRules.layTicks : ordersRules.pullTicks)) * 100);
  return `<small><b>HOLD ${key} · ${work === "lay" ? "SET THE BOMB" : "STOP THE BOMB"}</b></small>${own ? `<div class="bar"><i style="width:${share}%"></i></div>` : ""}`;
}

export type OrdersNotice = { text: string; ms: number; urgent: boolean };
export function ordersNotice(g: Game, e: Event): OrdersNotice | undefined {
  const o = g.orders;
  if (!o || e.type !== "orders") return undefined;
  const ours = "team" in e && e.team === viewerOf(g);
  if (e.phase === "open") return { text: `GO! ${job(g)}`, ms: 4000, urgent: false };
  if (e.phase === "next") {
    const won = o.won.at(-1) === viewerOf(g);
    return { text: `ORDER ${won ? "WON" : "LOST"} · NOW ${job(g)}`, ms: 7000, urgent: !won };
  }
  if (e.phase === "laid") {
    const left = Math.round(ordersRules.fuseTicks / 30);
    return ours
      ? { text: `BOMB SET · KEEP THEM AWAY FOR ${left} SECONDS`, ms: 4500, urgent: false }
      : { text: `BOMB ON THE GUN · STOP IT IN ${left} SECONDS`, ms: 4500, urgent: true };
  }
  if (e.phase === "pulled")
    return ours
      ? { text: "BOMB STOPPED · KEEP THEM OFF THE GUN", ms: 4500, urgent: false }
      : { text: "THEY STOPPED THE BOMB · SET ANOTHER", ms: 4500, urgent: true };
  return undefined;
}
/** The seconds before an order starts, and its last ten. */
export function ordersCountdown(g: Game): string {
  const o = g.orders!;
  if (!orderOn(g)) {
    const s = seconds(o.opensAt - g.tick);
    return s > 0 && s <= 5 && g.tick >= g.standTo ? `STARTS IN ${s} · ${job(g)}` : "";
  }
  if (o.charge) return "";
  const s = seconds(o.deadline - g.tick);
  if (s > 0 && s <= 10) return `${s} ${s === 1 ? "SECOND" : "SECONDS"} LEFT · ${job(g)}`;
  return s === 0 ? "OVERTIME · TAKE THE FLAG" : "";
}

/** What your side has to do, in a sentence (the pause page). */
export function ordersLine(g: Game): string {
  const o = g.orders!,
    where = flagOf(g).name ?? `flag ${flagOf(g).id}`;
  const text = {
    hold: `hold ${where} longer than the enemy`,
    raid: attacking(g) ? `set a bomb on the gun at ${where}` : `keep the enemy off the gun at ${where}`,
    defend: attacking(g) ? `take ${where} before time runs out` : `hold ${where} until time runs out`,
  }[o.kind];
  return `Order ${o.index + 1} of ${g.map.orders!.orders.length}: ${text}. First to win ${g.scoreLimit} orders wins.`;
}

export function ordersSummary(g: Game): string {
  const [own, enemy] = ownThenEnemy(g);
  return `Orders won: you ${g.scores[own]}, enemy ${g.scores[enemy]}.`;
}

export const ordersRule = (map: MapDefinition) => `${word(map.orders!.orders.length)} orders, one after another`;
/** Briefing paragraph. */
export function ordersBrief(map: MapDefinition): string[] {
  const total = map.orders!.orders.length,
    first = map.orders!.orders[0],
    at = first.kind === "hold" ? map.sectors.find((s) => s.id === first.site.flag)?.name : undefined;
  return [
    `<b>Win</b> There are ${word(total)} orders, one after another. Win ${word(ordersToWin(map))} of them.`,
    `<b>First</b> ${at ? `Hold the glowing flag (${at}) longer than the enemy.` : "Go to the glowing flag."} Then the order changes: blow up a gun, or defend a flag.`,
    "<b>Lose</b> The enemy wins more orders than you.",
  ];
}
