// Grey columns (Nimy, 23 August 1914): at the whistle the German infantry
// came on in close order, columns of men shoulder to shoulder down the roads
// to the canal, and the British regulars' rapid fire cut them down. For the
// first `seconds` after the whistle the attacking bots alive at zero hour
// march in columns: a file of twos behind each leader, upright, at the
// leader's walking pace. A column shakes out into open order (its men fight
// as usual again) once its leader nears an open flag or an enemy, or when the
// time is up. Set by MapDefinition.offensive.zeroHour.columns.
import { inTheWater } from "./swimming";
import { objectiveOpen } from "./offensive";
import { attackSign } from "./zero-hour";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import type { Command } from "./command";

export const columnRules = {
  // Men to a column, chosen along the start line so a column forms from neighbours.
  size: 8,
  // Distance between ranks, and between the two files.
  rankGap: 1.6,
  fileGap: 1.1,
  // Further than this behind its place, a man runs to catch up.
  catchUp: 2.4,
  // Further than this from its place (a wall between), a man takes his own route.
  stray: 10,
  // The column shakes out this close to an open flag, or to a living enemy:
  // in 1914 the columns marched on to the canal bank under fire.
  deployRange: 14,
  enemyRange: 14,
};

export interface ColumnState {
  until: number;
  // Each column's men, leader first; a fallen leader's place passes down.
  columns: number[][];
  released: boolean[];
  // Per tick: who leads which column, and each follower's leader and rank.
  tick: number;
  places: Map<number, { column: number; leader: number; index: number }>;
}

export function formColumns(g: Game, seconds: number): ColumnState | undefined {
  const o = g.offensive;
  if (!o) return undefined;
  const men = g.players
    .filter((p) => p.team === o.attacker && p.hp > 0 && p.tank === undefined && !g.humanPlayerIds.includes(p.id))
    .sort((a, b) => a.z - b.z);
  const columns: number[][] = [];
  for (let i = 0; i < men.length; i += columnRules.size) {
    // Leader: the man furthest forward of the group.
    const group = men.slice(i, i + columnRules.size).sort((a, b) => (b.x - a.x) * attackSign(o.attacker));
    columns.push(group.map((p) => p.id));
  }
  return { until: g.tick + Math.round(seconds * 30), columns, released: columns.map(() => false), tick: -1, places: new Map() };
}

function update(g: Game, s: ColumnState) {
  if (s.tick === g.tick) return;
  s.tick = g.tick;
  s.places.clear();
  if (g.tick >= s.until) {
    s.released.fill(true);
    return;
  }
  const o = g.offensive!;
  const open = g.sectors.filter((f, i) => objectiveOpen(g, i) && f.owner !== o.attacker);
  const enemies = g.players.filter((p) => p.team !== o.attacker && p.hp > 0);
  s.columns.forEach((ids, column) => {
    if (s.released[column]) return;
    const living = ids.filter((id) => {
      const p = g.players[id];
      // A man at his machine gun covers the others: a column behind him never moved off.
      return p.hp > 0 && !p.downed && p.assaultId == null && p.mountedGun === undefined;
    });
    const leader = g.players[living[0]];
    if (!leader || living.length < 3) {
      s.released[column] = true;
      return;
    }
    const near = (r: number, q: { x: number; z: number }) => Math.hypot(q.x - leader.x, q.z - leader.z) < r;
    if (open.some((f) => near(columnRules.deployRange, f)) || enemies.some((q) => near(columnRules.enemyRange, q))) {
      s.released[column] = true;
      return;
    }
    living.forEach((id, index) => s.places.set(id, { column, leader: leader.id, index }));
  });
}

// Applied after zero hour's own orders: a man in a column keeps his place.
export function columnBotCommand(g: Game, p: Soldier, c: Command): Command {
  const s = g.offensive?.zeroHour?.columns;
  if (!s || p.team !== g.offensive!.attacker) return c;
  update(g, s);
  const place = s.places.get(p.id);
  if (!place) return c;
  c.crouch = false;
  c.prone = false;
  if (place.index === 0) {
    // The leader marches on along his own route, at a walk.
    c.sprint = false;
    p.mode = "Advancing in column";
    return c;
  }
  const leader = g.players[place.leader];
  const d = attackSign(g.offensive!.attacker);
  const speed = Math.hypot(leader.vx, leader.vz);
  const hx = speed > 0.3 ? leader.vx / speed : d,
    hz = speed > 0.3 ? leader.vz / speed : 0;
  const rank = Math.ceil(place.index / 2),
    file = place.index % 2 ? -1 : 1;
  const tx = leader.x - hx * rank * columnRules.rankGap + (-hz * file * columnRules.fileGap) / 2;
  const tz = leader.z - hz * rank * columnRules.rankGap + (hx * file * columnRules.fileGap) / 2;
  // Nobody keeps his place behind a leader who is swimming: each goes over by his own way.
  if (inTheWater(g.map, { x: tx, z: tz })) return c;
  const dx = tx - p.x,
    dz = tz - p.z,
    gap = Math.hypot(dx, dz);
  if (gap > columnRules.stray) {
    c.sprint = gap > columnRules.stray * 1.5;
    return c;
  }
  if (gap < 0.35) {
    c.x = speed > 0.3 ? hx : 0;
    c.z = speed > 0.3 ? hz : 0;
  } else {
    c.x = dx / gap;
    c.z = dz / gap;
  }
  c.sprint = gap > columnRules.catchUp;
  p.mode = "Marching in column";
  return c;
}
