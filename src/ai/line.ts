// The hive's way with a line that has to be held (src/ai/commander.ts has its
// ways of taking and keeping flags): every stretch of it has its men, more
// of them go where the enemy is thickest, and as few as possible change places.
// It knows nothing of who is coming, so any battle where men stand along a
// trench can use it.
import type { Vec } from "../engine/vec";

export const lineRules = {
  // The line is watched in stretches this long.
  stretch: 9,
  // A stretch nobody comes at counts for this much beside one that bears the whole attack.
  quiet: 0.35,
  // Men are moved only when a stretch is this many short.
  short: 2,
  // Nobody is posted this near a place that is given up to a player: he would stand in front of his gun.
  room: 1.7,
};

/** One stretch of the line: its posts, by their place in the list. */
interface Stretch {
  posts: number[];
  z: number;
}
export function stretches(posts: readonly Vec[]): Stretch[] {
  const by = new Map<number, Stretch>();
  posts.forEach((p, i) => {
    const k = Math.floor(p.z / lineRules.stretch);
    let s = by.get(k);
    if (!s) by.set(k, (s = { posts: [], z: (k + 0.5) * lineRules.stretch }));
    s.posts.push(i);
  });
  return [...by.values()].sort((a, b) => a.z - b.z);
}

/**
 * Who stands at which post: `was` from before, changed in place. `threat` says
 * how hard the enemy comes at a place along the line, in any unit. `given`:
 * where players have taken their stand.
 */
export function manLine(
  men: readonly (Vec & { id: number })[],
  posts: readonly Vec[],
  threat: (z: number) => number,
  was: Map<number, number>,
  given: readonly Vec[] = [],
) {
  const kept = posts.map((p) => given.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < lineRules.room)),
    line = stretches(posts),
    alive = new Set(men.map((m) => m.id));
  for (const [id, post] of was) if (!alive.has(id) || post >= posts.length || kept[post]) was.delete(id);
  const threats = line.map((s) => threat(s.z)),
    most = Math.max(1e-6, ...threats),
    worth = threats.map((t) => lineRules.quiet + t / most),
    room = line.map((s) => s.posts.filter((p) => !kept[p]).length),
    want = line.map(() => 0);
  // Each man in turn to the stretch that has the fewest for what comes at it.
  for (let n = 0; n < men.length; n++) {
    let best = -1;
    for (let s = 0; s < line.length; s++)
      if (want[s] < room[s] && (best < 0 || worth[s] / (want[s] + 1) > worth[best] / (want[best] + 1))) best = s;
    // More men than posts: they double up where it is worst.
    want[best < 0 ? threats.indexOf(Math.max(...threats)) : best]++;
  }
  const at = new Map(line.flatMap((s, k) => s.posts.map((p) => [p, k] as const))),
    have = line.map(() => 0);
  for (const post of was.values()) have[at.get(post)!]++;
  // Those with no post yet, and those a stretch in need can have from one that has more than it wants.
  const free = men.filter((m) => !was.has(m.id));
  const need = line.some((_, s) => want[s] - have[s] >= lineRules.short);
  if (need)
    for (const m of men) {
      const post = was.get(m.id);
      if (post === undefined) continue;
      const s = at.get(post)!;
      if (have[s] <= want[s]) continue;
      have[s]--;
      was.delete(m.id);
      free.push(m);
    }
  const taken = new Set(was.values());
  for (const m of free) {
    let best = -1,
      least = Infinity;
    for (let i = 0; i < posts.length; i++) {
      if (kept[i]) continue;
      const s = at.get(i)!,
        over = Math.max(0, have[s] + 1 - want[s]),
        cost = Math.hypot(posts[i].x - m.x, posts[i].z - m.z) + over * 40 + (taken.has(i) ? 60 : 0);
      if (cost < least) {
        least = cost;
        best = i;
      }
    }
    if (best < 0) return;
    was.set(m.id, best);
    taken.add(best);
    have[at.get(best)!]++;
  }
}
