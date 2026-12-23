// How crowded a bot match feels to one soldier in it, for tools/match-analytics.ts:
// how many men are packed round the flags being fought over, how many enemies
// have a clear line on a man at once, how long he lives, and whether he could
// have seen the shot that felled him. Sums are kept per side, and match-report
// or a script divides them, so matches of any length and size compare.
import { eyeHeightOf } from "../src/crouch";
import { dist } from "../src/map";
import type { Game } from "../src/simulation";
import type { Soldier, Team } from "../src/sim-types";

export const crowdRules = {
  // Round a flag being fought over.
  flagReach: 30,
  // Friends close enough to be in the way.
  elbow: 5,
  // Enemies within this range with a clear line count as able to shoot him.
  // Smoke, dark and which way they face are left out: it is the worst case.
  sight: 80,
  // Lines are traced this often, in seconds.
  sightEvery: 5,
  // Felled this soon after deploying, he barely got to play.
  shortLife: 10,
  // Half the angle a player sees, degrees: a killer outside it was never on screen.
  view: 45,
};
const side = () => ({
  // Man-seconds on his feet, and how many of them near an open flag.
  manSeconds: 0,
  nearFlag: 0,
  // Friends within `elbow`, summed over man-seconds near an open flag.
  elbowFriends: 0,
  // Man-samples traced near an open flag, enemies with a line on him, and samples with three or more.
  traced: 0,
  watchers: 0,
  crossfire: 0,
  deaths: 0,
  downs: 0,
  // Seconds from deploying to going down or dying, one a life.
  lives: [] as number[],
  shortLives: 0,
  // Felled by an enemy's bullet, and how many of those came from off screen.
  shot: 0,
  unseen: 0,
  // Felled by shells, grenades, gas and the like.
  blast: 0,
});
export type SideCrowd = ReturnType<typeof side>;

const standing = (p: Soldier) => p.hp > 0 && !p.downed && p.tank === undefined;

export function crowdMeter(g: Game) {
  const sides: Record<Team, SideCrowd> = { blue: side(), red: side() };
  const born = new Map<number, number>();
  // Men of both sides round each open flag, one entry a flag a second.
  const packed: number[] = [];
  let seconds = 0;
  const openFlags = () => (g.offensive ? (g.offensive.phases[g.offensive.phase] ?? []).map((i) => g.sectors[i]) : g.sectors);

  /** Call after every step, from the moment the battle opens; `yaws` is which way each man faced before it. */
  const events = (yaws: Map<number, { x: number; z: number; yaw: number }>) => {
    const blow = new Map<number, { kind?: string; source: number }>();
    for (const e of g.events) if (e.type === "damage") blow.set(e.actor, { kind: e.kind, source: e.source });
    const felled = (id: number) => {
      const start = born.get(id);
      if (start === undefined) return; // already down: his death is the same loss
      born.delete(id);
      const s = sides[g.players[id].team],
        life = (g.tick - start) / 30,
        hit = blow.get(id),
        killer = hit && g.players[hit.source],
        was = yaws.get(id);
      s.lives.push(+life.toFixed(1));
      if (life < crowdRules.shortLife) s.shortLives++;
      if (hit?.kind === "bullet") {
        const from = killer && killer.team !== g.players[id].team ? yaws.get(killer.id) : undefined;
        if (!from || !was) return;
        s.shot++;
        const dx = from.x - was.x,
          dz = from.z - was.z,
          ahead = (dx * Math.sin(was.yaw) - dz * Math.cos(was.yaw)) / (Math.hypot(dx, dz) || 1);
        if (ahead < Math.cos((crowdRules.view * Math.PI) / 180)) s.unseen++;
      } else if (hit?.kind !== "melee") s.blast++;
    };
    for (const e of g.events)
      if (e.type === "respawn") born.set(e.actor, g.tick);
      else if (e.type === "downed") {
        sides[g.players[e.actor].team].downs++;
        felled(e.actor);
      } else if (e.type === "death") {
        sides[g.players[e.actor].team].deaths++;
        felled(e.actor);
      }
    // First lives start with the battle; a bandaged man starts again.
    for (const p of g.players) if (standing(p) && !born.has(p.id)) born.set(p.id, g.tick);
  };

  /** Call once a second. */
  const sample = () => {
    seconds++;
    const flags = openFlags(),
      men = g.players.filter(standing);
    for (const f of flags) packed.push(men.filter((p) => dist(p, f) <= crowdRules.flagReach).length);
    const trace = seconds % crowdRules.sightEvery === 0;
    for (const p of men) {
      const s = sides[p.team];
      s.manSeconds++;
      if (!flags.some((f) => dist(p, f) <= crowdRules.flagReach)) continue;
      s.nearFlag++;
      const eye = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z };
      let watchers = 0;
      for (const q of men) {
        const d = dist(p, q);
        if (q.team === p.team) {
          if (q !== p && d <= crowdRules.elbow) s.elbowFriends++;
        } else if (trace && d <= crowdRules.sight && g.collision.ray({ x: q.x, y: q.y + eyeHeightOf(q), z: q.z }, eye) > 0.995) watchers++;
      }
      if (!trace) continue;
      s.traced++;
      s.watchers += watchers;
      if (watchers >= 3) s.crossfire++;
    }
  };
  return { events, sample, result: () => ({ rules: crowdRules, seconds, packed, sides }) };
}
