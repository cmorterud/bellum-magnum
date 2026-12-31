// When a bot calls the guns, and onto what. A side's commander decides what
// the strike is for (src/ai/guns.ts); in this order:
//
//  1. the flag its squads are about to attack, with shells or smoke;
//  2. a bunch of five or more enemies, with gas where no friend is near;
//  3. an enemy tank, or an enemy observer at work on his post;
//  4. otherwise it waits.
//
// Bots call under the player's own rules (src/artillery.ts): the same circle,
// delay, warning shell and minute, and only onto ground the caller can see.
import { gunOrder, gunsHeld } from "./ai/guns";
import { stormFireMission } from "./ai/storm";
import { waveFireMission } from "./ai/wave";
import { artilleryReach, artilleryRules, artilleryTargetReason, botsMayCall, observerPost } from "./artillery";
import type { Command } from "./command";
import { calledShellProfile } from "./destruction";
import type { Vec } from "./engine/vec";
import { gasMap, gasStrikeReason, gasStrikeRules } from "./gas";
import { dist } from "./map";
import { sightLimit } from "./night";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import type { Squad } from "./squads";

export const botGunRules = {
  // A bunch worth the strike: this many enemies on their feet within `within`.
  // Up from 10 m since men keep room between them (src/bot-elbow-room.ts): at 10
  // the guns were called in 4 Ypres battles of 16, at 11 in 14, and in 12 before.
  bunch: 5,
  within: 11,
  // Nearer than this a caller is fighting, not spotting.
  minRange: 35,
};

// Called shells spare a caller's side, but a player should not find his own
// guns coming down on him.
const ontoPlayer = (g: Game, p: Soldier, at: Vec) => {
  const clear = artilleryRules.scatterRadius + calledShellProfile.radius;
  return g.players.some((q) => q.team === p.team && q.hp > 0 && g.humanPlayerIds.includes(q.id) && dist(q, at) < clear);
};

// The bunch, tank or observer a bot spotter would call shells onto now.
export function botArtilleryTarget(g: Game, p: Soldier): Vec | null {
  if (!g.artillery.enabled || g.tick < g.artillery.readyAt[p.team] || g.tick % 30 !== p.id % 30 || !botsMayCall(g, p.team)) return null;
  const reach = artilleryReach(g, p, {});
  // At night a spotter must be able to see what he calls fire onto: lit by a
  // flare or a fire, or close (src/night.ts).
  const marks = (q: Vec) =>
    dist(p, q) >= botGunRules.minRange &&
    dist(p, q) <= reach &&
    dist(p, q) < sightLimit(g, q) &&
    !ontoPlayer(g, p, q) &&
    !artilleryTargetReason(g, p, q);
  const foes = g.players.filter(
    (q) => q.hp > 0 && !q.aloft && !q.coat && q.tank === undefined && q.team !== p.team && g.tick >= q.protectedUntil,
  );
  // From that far off he can't pick out men lying flat.
  const up = foes.filter((q) => !q.prone);
  const bunches = up
    .filter((q) => dist(p, q) >= botGunRules.minRange && dist(p, q) <= reach)
    .map((q) => ({ q, n: up.filter((o) => dist(o, q) < botGunRules.within).length }))
    .filter((b) => b.n >= botGunRules.bunch)
    .sort((a, b) => b.n - a.n || dist(p, a.q) - dist(p, b.q));
  const bunch = bunches.find((b) => marks(b.q));
  if (bunch) return { x: bunch.q.x, z: bunch.q.z };
  const tank = g.tanks?.list.find((t) => t.team !== p.team && t.state !== "wreck" && marks(t));
  if (tank) return { x: tank.x, z: tank.z };
  // An enemy observer at work on a post is seen by his glinting glasses, even lying flat.
  const observer = foes.find((q) => q.command.observing && observerPost(g, q) && marks(q));
  return observer ? { x: observer.x, z: observer.z } : null;
}

// A bot team's caller picks gas over high explosive only for a tight knot of
// enemies 30 to 70 m away, clear of its own soldiers; otherwise it leaves the
// battery to the ordinary fire mission.
export function botGasTarget(g: Game, p: Soldier): Vec | null {
  if (
    !g.artillery.enabled ||
    !gasMap(g.map) ||
    g.tick < (g.offensive?.zeroHour?.at ?? g.standTo) + g.noBotGasTicks ||
    g.tick < g.artillery.readyAt[p.team] ||
    g.tick % 30 !== p.id % 30 ||
    !botsMayCall(g, p.team)
  )
    return null;
  let best: Vec | null = null,
    most = gasStrikeRules.botCluster - 1;
  for (const q of g.players) {
    if (q.hp <= 0 || q.aloft || q.coat || q.team === p.team || g.tick < q.protectedUntil || dist(p, q) < 30 || dist(p, q) > 70) continue;
    if (dist(p, q) >= sightLimit(g, q)) continue;
    let enemies = 0,
      friends = 0;
    // The shells scatter as far as a fire mission's: keep the whole circle clear of friends.
    for (const o of g.players)
      if (o.hp > 0 && o.team === p.team ? dist(o, q) < gasStrikeRules.shellScatter + gasStrikeRules.radius : dist(o, q) < 8)
        o.team === p.team ? friends++ : enemies++;
    if (friends || enemies <= most || gasStrikeReason(g, p, q)) continue;
    most = enemies;
    best = { x: q.x, z: q.z };
  }
  return best;
}

// Writes a bot's call for the guns into his command, if he makes one.
export function botGuns(g: Game, p: Soldier, squad: Squad | undefined, c: Command) {
  if (!g.artillery.enabled || g.tick < g.artillery.readyAt[p.team] || !botsMayCall(g, p.team)) return;
  // Men about to go in together call the guns onto the line in front of the flag first (src/ai/storm.ts, wave.ts).
  const storm = stormFireMission(g, p, squad) ?? waveFireMission(g, p);
  if (storm && !ontoPlayer(g, p, storm)) {
    c.artillery = storm;
    return;
  }
  if (g.tick % 30 !== p.id % 30) return;
  const order = gunOrder(g, p, squad);
  if (order && !ontoPlayer(g, p, order.at)) {
    c.artillery = { ...order.at, ...(order.kind === "smoke" ? { shell: "smoke" as const } : {}) };
    return;
  }
  if (gunsHeld(g, p.team)) return;
  c.gasStrike = botGasTarget(g, p) ?? undefined;
  if (!c.gasStrike) c.artillery = botArtilleryTarget(g, p) ?? undefined;
}
