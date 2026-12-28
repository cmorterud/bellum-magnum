import { factionFor, factions } from "./loadouts";
import { rankOf } from "./ranked-name";
import { soldierName } from "./soldier-names";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import { hue, ownThenEnemy } from "./team-colors";

const points = { capture: 300, kill: 100, assist: 75 };

/** A soldier's personal points, as the scoreboard's PTS column counts them. */
export function personalPoints(game: Pick<Game, "scoring">, p: Pick<Soldier, "kills" | "assists" | "captures">) {
  const capture = game.scoring !== "eliminations";
  return p.kills * points.kill + (p.assists ?? 0) * points.assist + (capture ? p.captures * points.capture : 0);
}
/**
 * A tag before a person's soldier, so players stand out from the bots'
 * generated names: his own rank (src/player-look.ts), or "Player 2" and so on
 * until the room has said it.
 */
export function humanTag(game: Pick<Game, "localPlayerId" | "humanPlayerIds" | "map">, p: Pick<Soldier, "id" | "team" | "faction">) {
  // Your own row already reads YOU (src/soldier-names.ts).
  if (p.id === game.localPlayerId || !game.humanPlayerIds.includes(p.id)) return "";
  return `<span class="player-tag">${rankOf(game.map, p) ?? `Player ${p.id + 1}`}</span>`;
}
export function scoreboardTable(game: Game) {
  const capture = game.scoring !== "eliminations";
  const score = (p: Soldier) => personalPoints(game, p);
  const key = `${capture ? `${points.capture} per capture · ` : ""}${points.kill} per kill · ${points.assist} per assist`;
  const header = `<thead><tr class="row"><th scope="col">Soldier</th><th scope="col" title="Kills">K</th><th scope="col" title="Assists">A</th><th scope="col" title="Deaths">D</th>${capture ? '<th scope="col" title="Captures">CAP</th>' : ""}<th scope="col" title="Kill-to-death ratio">K/D</th><th scope="col" class="personal-points" title="Personal points">PTS</th></tr></thead>`;
  const row = (p: Soldier, total: number) =>
    `<tr class="row ${hue(game, p.team)}${p.id === game.localPlayerId ? " local-soldier" : ""}${humanTag(game, p) ? " human-soldier" : ""}"><th scope="row">${humanTag(game, p)}${p.id === game.localPlayerId ? "YOU" : soldierName(p, game.map)}</th><td>${p.kills}</td><td>${p.assists ?? 0}</td><td>${p.deaths}</td>${capture ? `<td>${p.captures}</td>` : ""}<td>${(p.kills / Math.max(1, p.deaths)).toFixed(2)}</td><td class="personal-points">${total}</td></tr>`;
  // Your own side first, in blue.
  const rosters = ownThenEnemy(game)
    .map((team) => {
      const players = game.players.filter((p) => p.team === team && !(p.away && !p.deaths));
      if (!players.length) return "";
      const ranked = players.map((p) => ({ p, total: score(p) })).sort((a, b) => b.total - a.total || a.p.id - b.p.id);
      const title = factions[factionFor(game.map, team)].name;
      return `<table class="table"><caption class="${hue(game, team)}">${title} · ${players.length}</caption>${header}<tbody>${ranked.map(({ p, total }) => row(p, total)).join("")}</tbody></table>`;
    })
    .filter(Boolean);
  return `<div class="scoreboard-standings"><p class="score-key">${key}</p><div class="rosters${rosters.length === 1 ? " single-roster" : ""}">${rosters.join("")}</div></div>`;
}
