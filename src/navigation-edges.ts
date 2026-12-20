import { dist } from "./map";
import type { Vec } from "./engine/vec";
export type NavigationBounds = { minX: number; maxX: number; minZ: number; maxZ: number };
// A retained walk check is a small number, not an object: bit 1 = the walk
// passed; bit 2 = recount: the check's ground did not change, but the old,
// wider invalidation would have re-run it. It still counts as one check of
// the rebuild (see invalidate), without walking the segment again. Its box is
// worked out from its two ends when needed: a Spring Offensive round keeps
// some hundreds of thousands of checks, and as objects with four boxed
// numbers each they were a third of the server's heap (2026-12-09).
const passed = 1,
  recounted = 2;
// `indices` is `targets` as node indices in the build whose node keys were
// `indexKeys`; a later build whose keys agree up to every one of them uses
// it as it is (see slices).
// `dead` marks a row dropped from `rows` (its node went), so an index into an
// older pass's rows (`rowAt`) never hands it back.
type Row = { point: Vec; targets?: string[]; checks: Map<string, number>; indices?: number[]; indexKeys?: string[]; dead?: true };
// A node's key is its position, `${x},${z}` or `${x},${z},${y}` (the same
// numbers back: JavaScript prints a number so it reads back exactly), so a
// check whose far end is no longer a node still has a box.
function keyPoint(key: string): Vec {
  const a = key.indexOf(","),
    b = key.indexOf(",", a + 1);
  return { x: Number(key.slice(0, a)), z: Number(b < 0 ? key.slice(a + 1) : key.slice(a + 1, b)) };
}
// The box a walk from a to b looked at: both ends plus 0.61 m.
function checkOverlaps(a: Vec, b: Vec, box: NavigationBounds) {
  return (
    Math.min(a.x, b.x) - 0.61 <= box.maxX &&
    Math.max(a.x, b.x) + 0.61 >= box.minX &&
    Math.min(a.z, b.z) - 0.61 <= box.maxZ &&
    Math.max(a.z, b.z) + 0.61 >= box.minZ
  );
}
// Retain directed walk checks AND completed adjacency rows. A local blast only
// invalidates intersecting checks; adding/removing a node invalidates nearby
// neighbor lists. Input and bucket iteration order stay identical to a rebuild.
// How many leading keys two node key lists share.
function agreement(a: string[], b: string[]) {
  const most = Math.min(a.length, b.length);
  let n = 0;
  while (n < most && a[n] === b[n]) n++;
  return n;
}
const cellKey = (x: number, z: number) => (x + 32768) * 65536 + (z + 32768);
export class NavigationEdges {
  private points = new Map<string, Vec>();
  // The node keys of the last pass, in order (`points` holds the same keys).
  private order: string[] = [];
  private rows = new Map<string, Row>();
  // Rows by node index, as the pass with node keys `rowKeys` found them.
  private rowAt: (Row | undefined)[] = [];
  private rowKeys: string[] = [];
  // Rows by the 8 m cell of their point, for invalidate: a blast touches a few
  // cells, and scanning every row's checks for each shell was a third of its
  // cost. Rebuilt lazily after rows come or go. `reach` bounds how far any
  // check's box lies from its row's point.
  private rowCells?: Map<number, Row[]>;
  private reach = 0;
  // An independent copy: later invalidation of either leaves the other intact.
  clone() {
    const copy = new NavigationEdges();
    copy.points = new Map(this.points);
    copy.order = this.order;
    copy.reach = this.reach;
    for (const [key, row] of this.rows) copy.rows.set(key, { point: row.point, targets: row.targets, checks: new Map(row.checks) });
    return copy;
  }
  // Checks overlapping `bounds` walk again. Checks overlapping only `recount`
  // (a wider region around it) keep their result but are marked, and the next
  // rebuild yields once for each as if it walked it. Bots' route timing then
  // matches invalidating all of `recount`, while only `bounds` costs walks:
  // a graph published even a few ticks sooner changes seeded battles.
  invalidate(bounds?: NavigationBounds, recount?: NavigationBounds) {
    if (!bounds) {
      for (const row of this.rows.values()) {
        row.checks.clear();
        row.targets = undefined;
      }
      return;
    }
    for (const row of this.rowsNear(
      recount
        ? {
            minX: Math.min(bounds.minX, recount.minX),
            maxX: Math.max(bounds.maxX, recount.maxX),
            minZ: Math.min(bounds.minZ, recount.minZ),
            maxZ: Math.max(bounds.maxZ, recount.maxZ),
          }
        : bounds,
    )) {
      for (const [key, check] of row.checks) {
        const b = this.points.get(key) ?? keyPoint(key);
        if (checkOverlaps(row.point, b, bounds)) {
          row.checks.delete(key);
          row.targets = undefined;
        } else if (recount && !(check & recounted) && checkOverlaps(row.point, b, recount)) {
          row.checks.set(key, check | recounted);
          row.targets = undefined;
        }
      }
    }
  }
  // Every row whose checks could overlap `b` (and maybe a few more).
  private *rowsNear(b: NavigationBounds): Generator<Row> {
    const size = 8;
    if (!this.rowCells) {
      this.rowCells = new Map();
      for (const row of this.rows.values()) {
        const key = cellKey(Math.floor(row.point.x / size), Math.floor(row.point.z / size)),
          list = this.rowCells.get(key);
        if (list) list.push(row);
        else this.rowCells.set(key, [row]);
      }
    }
    const r = this.reach;
    for (let x = Math.floor((b.minX - r) / size); x <= Math.floor((b.maxX + r) / size); x++)
      for (let z = Math.floor((b.minZ - r) / size); z <= Math.floor((b.maxZ + r) / size); z++)
        for (const row of this.rowCells.get(cellKey(x, z)) ?? []) yield row;
  }
  // Every retained check, for tests that compare it with a fresh walk.
  *retained(): Generator<{ a: Vec; b: Vec; pass: boolean }> {
    for (const row of this.rows.values())
      for (const [key, check] of row.checks) {
        const b = this.points.get(key);
        if (b) yield { a: row.point, b, pass: !!(check & passed) };
      }
  }
  build(nodes: Vec[], keys: string[], step: number, walk: (a: Vec, b: Vec) => boolean) {
    const work = this.slices(nodes, keys, step, walk);
    let result = work.next();
    while (!result.done) result = work.next();
    return result.value;
  }
  // Yield true after each new physical walk check, and false every 128 rows
  // so a time-limited caller can pause during the bookkeeping too. Scheduling
  // order can prioritize occupied regions without changing adjacency order or
  // route tie-breaking.
  *slices(nodes: Vec[], keys: string[], step: number, walk: (a: Vec, b: Vec) => boolean, near: Vec[] = []): Generator<boolean, number[][]> {
    // A check's box: both ends within step*1.45 of each other, plus 0.61 m.
    this.reach = Math.max(this.reach, step * 1.45 + 0.62);
    yield false;
    // Node keys keep their order from pass to pass (the authored candidates
    // first, then craters' and breaches'), and a shell moves only the nodes
    // around it, so the two lists agree up to some first difference and only
    // what follows it needs looking up. Building maps of every key on every
    // restart (each shell) was most of a rebuild's bookkeeping.
    const old = this.order,
      same = agreement(old, keys);
    const oldOrder = new Map<string, number>();
    for (let i = same; i < old.length; i++) oldOrder.set(old[i], i);
    // Where each of the last pass's nodes went (-1: gone); the prefix stays put.
    const moved = new Int32Array(old.length).fill(-1);
    for (let i = 0; i < same; i++) moved[i] = i;
    let lastIndex = same - 1,
      reordered = false;
    for (let i = same; i < keys.length; i++) {
      const index = oldOrder.get(keys[i]);
      if (index === undefined) continue;
      moved[index] = i;
      if (index < lastIndex) reordered = true;
      lastIndex = index;
    }
    if (reordered) for (const row of this.rows.values()) row.targets = undefined;
    yield false;
    const changed: Vec[] = [],
      added: number[] = [],
      kept = new Set<string>();
    for (let i = same; i < keys.length; i++) {
      kept.add(keys[i]);
      if (!oldOrder.has(keys[i])) {
        changed.push(nodes[i]);
        added.push(i);
      }
    }
    const removed: string[] = [];
    for (let i = same; i < old.length; i++)
      if (!kept.has(old[i])) {
        const key = old[i];
        changed.push(this.points.get(key)!);
        removed.push(key);
        const row = this.rows.get(key);
        if (row) {
          row.dead = true;
          this.rows.delete(key);
          this.rowCells = undefined;
        }
      }
    // Rows near a changed node, found by grid cell: a crater moves hundreds of
    // nodes at once, and testing each against every row was most of a rebuild.
    yield false;
    if (changed.length) {
      const cells = new Map<number, Row[]>();
      for (const row of this.rows.values()) {
        const key = cellKey(Math.floor(row.point.x / step), Math.floor(row.point.z / step)),
          list = cells.get(key);
        if (list) list.push(row);
        else cells.set(key, [row]);
      }
      yield false;
      for (const p of changed) {
        const cx = Math.floor(p.x / step),
          cz = Math.floor(p.z / step);
        for (let x = cx - 2; x <= cx + 2; x++)
          for (let z = cz - 2; z <= cz + 2; z++)
            for (const row of cells.get(cellKey(x, z)) ?? []) if (dist(p, row.point) <= step * 1.45) row.targets = undefined;
      }
    }
    for (const key of removed) this.points.delete(key);
    for (const i of added) this.points.set(keys[i], nodes[i]);
    this.order = keys;
    yield false;
    // Node keys keep their order from build to build (the authored candidates
    // first, then craters' and breaches'), so a row's indices from an earlier
    // build hold while all of them point below where the two key lists first
    // differ. Mapping every row's targets through `indices` again on every
    // restart (each shell) was the largest part of a rebuild's bookkeeping.
    let indices: Map<string, number> | undefined;
    const agree = new Map<string[], number>();
    const agreeing = (earlier: string[]) => {
      let n = agree.get(earlier);
      if (n === undefined) agree.set(earlier, (n = agreement(earlier, keys)));
      return n;
    };
    // Construct buckets only if at least one row needs computing.
    let buckets: Map<number, number[]> | undefined;
    const getBuckets = () => {
      if (!buckets) {
        buckets = new Map();
        nodes.forEach((p, i) => {
          const key = cellKey(Math.floor(p.x / step), Math.floor(p.z / step));
          const list = buckets!.get(key);
          if (list) list.push(i);
          else buckets!.set(key, [i]);
        });
      }
      return buckets;
    };
    // Cells within two of an occupied cell, expanded once rather than per node.
    const close = new Set<number>();
    for (const p of near) {
      const cx = Math.floor(p.x / step),
        cz = Math.floor(p.z / step);
      for (let x = cx - 2; x <= cx + 2; x++) for (let z = cz - 2; z <= cz + 2; z++) close.add(cellKey(x, z));
    }
    yield false;
    const priority: number[] = [],
      rest: number[] = [];
    for (let i = 0; i < nodes.length; i++) {
      if (i % 512 === 511) yield false;
      (close.has(cellKey(Math.floor(nodes[i].x / step), Math.floor(nodes[i].z / step))) ? priority : rest).push(i);
    }
    const edges: number[][] = new Array(nodes.length);
    yield false;
    let rows = 0;
    // The rows by index, carried over from the pass that last filled them in:
    // a row is found again where its node moved to (or, after an abandoned
    // pass with other keys, only up to where those keys agree).
    const prior = this.rowAt,
      fromLast = this.rowKeys === old,
      priorSame = fromLast ? 0 : agreeing(this.rowKeys),
      rowAt: (Row | undefined)[] = new Array(nodes.length);
    if (fromLast) {
      for (let j = 0; j < prior.length; j++) if (moved[j] >= 0) rowAt[moved[j]] = prior[j];
    } else for (let i = 0; i < priorSame; i++) rowAt[i] = prior[i];
    this.rowAt = rowAt;
    this.rowKeys = keys;
    for (const i of [...priority, ...rest]) {
      if (++rows % 128 === 0) yield false;
      const a = nodes[i];
      let row = rowAt[i];
      if (!row || row.dead) row = this.rows.get(keys[i]);
      if (!row) {
        row = { point: a, checks: new Map() };
        this.rows.set(keys[i], row);
        this.rowCells = undefined;
      }
      rowAt[i] = row;
      if (row.targets) {
        if (row.indexKeys !== keys) {
          let found = row.indices;
          if (found && row.indexKeys === old) {
            // Last pass's indices, moved to where their nodes are now.
            if (found.some((j) => j >= same)) {
              found = found.map((j) => moved[j]);
              if (found.some((j) => j < 0)) found = undefined;
            }
          } else if (found && row.indexKeys) {
            const reach = agreeing(row.indexKeys);
            if (found.some((j) => j >= reach)) found = undefined;
          } else found = undefined;
          if (!found) {
            indices ??= new Map(keys.map((key, k) => [key, k]));
            found = row.targets.map((key) => indices!.get(key)!);
          }
          row.indices = found;
          row.indexKeys = keys;
        }
        edges[i] = row.indices!;
        continue;
      }
      const result: number[] = [],
        cx = Math.floor(a.x / step),
        cz = Math.floor(a.z / step);
      for (let x = cx - 1; x <= cx + 1; x++)
        for (let z = cz - 1; z <= cz + 1; z++)
          for (const j of getBuckets().get(cellKey(x, z)) ?? []) {
            const b = nodes[j];
            if (j === i || dist(a, b) > step * 1.45) continue;
            let check = row.checks.get(keys[j]);
            if (check !== undefined && check & recounted) {
              check &= passed;
              row.checks.set(keys[j], check);
              yield true;
            } else if (check === undefined) {
              check = walk(a, b) ? passed : 0;
              row.checks.set(keys[j], check);
              yield true;
            }
            if (check & passed) result.push(j);
          }
      row.targets = result.map((j) => keys[j]);
      row.indices = result;
      row.indexKeys = keys;
      edges[i] = result;
    }
    return edges;
  }
}
