import type { Box, MapDefinition } from "./map";
import { addDestructible, destructiblesNear, type DestructionChange, type ExplosionProfile } from "./destruction";
import { insideHole, type WallHole } from "./wall-hole-shape";
export { holeChord, holeReach, insideHole, type WallHole } from "./wall-hole-shape";

// Blasts break round, ragged holes through building walls instead of taking
// out whole rectangular panels (Cody, 2026-12-13: "just get away from the
// rectangles"). Kit walls are still 2.5 m bay panels with hit points; when a
// blast breaks one, the panel goes as before (supports, light, rubble), but
// the brick outside the blast's circle stays as a few remnant boxes, held up
// by the pieces it touches. Surviving panels the circle reaches are drawn
// bitten. The circle's edge wobbles (holeReach), the same shape on the server
// that decides which brick stays and in the renderer that draws it.

type Change = DestructionChange["objects"][number];
/** A blast's hole: where it is centred and how big, rounded so every co-op peer cuts the same one. */
export interface WallBreak {
  ids: string[];
  x: number;
  y: number;
  z: number;
  r: number;
  s: number;
  /** Brick bays break in the ways made ahead (src/wall-presets.ts, on trial). */
  presets?: true;
}

export const wallHoleRules = {
  // Remnant cells: collision is coarse, the drawing follows the true circle.
  cell: 0.42,
  // A broken panel with less than this share of brick left goes whole.
  keepShare: 0.25,
  // A surviving neighbour is bitten at most this deep (its collision stays whole).
  biteDepth: 0.45,
  // At most this many drawn holes per piece.
  maxHoles: 4,
  // Remnant boxes per broken panel.
  maxFragments: 8,
  // Remnant hit points: the next grenade nearby takes it.
  fragmentHp: { masonry: 60, concrete: 110, wood: 25 } as Partial<Record<Box["kind"], number>>,
};

const round2 = (n: number) => Math.round(n * 100) / 100;
/** The radius of the hole a blast breaks: a grenade's about 0.7 m, a shell's about 1.15 m. */
export function holeRadius(profile: Pick<ExplosionProfile, "structuralDamage">) {
  return round2(0.45 + 0.7 * Math.min(1.4, profile.structuralDamage / 260));
}
/** A wall a blast can hole: a plain upright panel (no gable slope, roof pitch or mansard slate). */
export function holeableWall(b: Box) {
  const a = b.architecture;
  return !!a && a.part === "wall" && !a.roofPitch && !a.gableSlope && !a.mansard && !a.fragment;
}
// A wall's own frame: along its length (u, world x or z) and up (v, world y).
function frame(b: Box) {
  const alongX = b.w > b.d,
    length = alongX ? b.w : b.d;
  return { alongX, length, u0: alongX ? b.x : b.z, plane: alongX ? b.z : b.x, thick: alongX ? b.d : b.w, base: b.baseY ?? 0 };
}
type Frame = ReturnType<typeof frame>;
const samePlane = (f: Frame, g: Frame) => f.alongX === g.alongX && Math.abs(f.plane - g.plane) < Math.min(f.thick, g.thick) / 2 + 0.02;
// Distance in the wall's plane from (u, v) to a piece's face.
const rectDistance = (f: Frame, h: number, u: number, v: number) =>
  Math.hypot(Math.max(0, Math.abs(u - f.u0) - f.length / 2), Math.max(0, v - (f.base + h), f.base - v));

/** The break a blast at `at` makes in the walls `ids` it broke (empty ids: none). */
export function wallBreakAt(
  map: MapDefinition,
  ids: string[],
  at: { x: number; y: number; z: number },
  profile: ExplosionProfile,
): WallBreak | null {
  const objects = map.destruction?.objects;
  if (!objects || profile.kind === "flame") return null;
  const walls = ids.filter((id) => objects[id] && holeableWall(objects[id].original));
  if (!walls.length) return null;
  const x = round2(at.x),
    y = round2(at.y),
    z = round2(at.z);
  return {
    ids: walls,
    x,
    y,
    z,
    r: holeRadius(profile),
    s: (Math.abs(Math.round(x * 37 + z * 53 + y * 11)) * 2654435761) >>> 0,
    ...(map.destruction!.presetWalls ? { presets: true } : {}),
  };
}

/**
 * Leaves what a break spared of each broken wall as remnant pieces and bites
 * the surviving panels its circle reaches. Run after the change's cover rules,
 * on the server and again by a co-op client replaying the change, so both
 * make the same pieces. Pushes the remnants and bitten panels onto `changes`.
 */
export function breakWalls(map: MapDefinition, brk: WallBreak, changes: Change[]) {
  const state = map.destruction!,
    objects = state.objects;
  const alive = (id: string) => !!objects[id] && objects[id].stage !== 2;
  const near = destructiblesNear(state, brk, brk.r + 3.2).filter(
    (o) => o.original.architecture?.part === "wall" && !o.original.architecture.fragment,
  );
  const bitten = new Set<string>();
  const made: string[] = [];
  const planes = new Set<string>();
  // A hole through a ground-floor wall, once per wall face: a way in for bots.
  const breach = (b: Box, f: Frame, cu: number) => {
    const key = (f.alongX ? "x" : "z") + Math.round(f.plane * 10);
    if (b.architecture!.level !== 0 || planes.has(key)) return;
    planes.add(key);
    (state.breaches ??= []).push(f.alongX ? { x: cu, z: f.plane, nx: 0, nz: 1 } : { x: f.plane, z: cu, nx: 1, nz: 0 });
  };
  for (const id of brk.ids) {
    if (state.presets?.[id]) continue;
    const o = objects[id],
      b = o?.original;
    if (!b || o.stage !== 2 || !holeableWall(b) || objects[id + "~0"]) continue;
    const f = frame(b),
      cu = f.alongX ? brk.x : brk.z,
      cv = brk.y;
    breach(b, f, Math.max(f.u0 - f.length / 2, Math.min(f.u0 + f.length / 2, cu)));
    if (rectDistance(f, b.h, cu, cv) > brk.r * 0.9) continue;
    const hole: WallHole = { u: cu, v: cv, r: brk.r, s: brk.s };
    const rule = wallHoleRules,
      cols = Math.max(1, Math.round(f.length / rule.cell)),
      rows = Math.max(1, Math.round(b.h / rule.cell));
    const cw = f.length / cols,
      ch = b.h / rows,
      left = f.u0 - f.length / 2;
    const kept: boolean[] = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) kept.push(!insideHole(hole, left + (c + 0.5) * cw, f.base + (r + 0.5) * ch));
    if (kept.filter(Boolean).length < rule.keepShare * kept.length) continue;
    // What holds each edge up: the panel's own supports below, surviving
    // panels beside it in the same wall, and the panel above. Brick the
    // blast left with nothing standing around it goes with the panel.
    const others = near.filter((q) => q.id !== id && alive(q.id) && samePlane(f, frame(q.original)));
    const below = (b.supports ?? []).filter(alive);
    const anchorsOf = (c: number, r: number) => {
      const out: string[] = [];
      if (r === 0) out.push(...below);
      const v0 = f.base + r * ch,
        v1 = v0 + ch,
        u0 = left + c * cw,
        u1 = u0 + cw;
      for (const q of others) {
        const g = frame(q.original),
          qb = g.base,
          qt = g.base + q.original.h,
          ql = g.u0 - g.length / 2,
          qr = g.u0 + g.length / 2;
        const besideV = Math.min(v1, qt) - Math.max(v0, qb) > 0.05;
        if (c === 0 && besideV && Math.abs(qr - left) < 0.06) out.push(q.id);
        if (c === cols - 1 && besideV && Math.abs(ql - (left + f.length)) < 0.06) out.push(q.id);
        if (r === rows - 1 && Math.abs(qb - (f.base + b.h)) < 0.06 && Math.min(u1, qr) - Math.max(u0, ql) > 0.05) out.push(q.id);
      }
      return out;
    };
    // Brick joined to something that holds it stays; the rest falls with the panel.
    const component = new Array<number>(kept.length).fill(-1),
      anchors: Set<string>[] = [];
    for (let i = 0; i < kept.length; i++) {
      if (!kept[i] || component[i] >= 0) continue;
      const k = anchors.length,
        set = new Set<string>(),
        stack = [i];
      component[i] = k;
      while (stack.length) {
        const j = stack.pop()!,
          c = j % cols,
          r = Math.floor(j / cols);
        for (const a of anchorsOf(c, r)) set.add(a);
        for (const [dc, dr] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nc = c + dc,
            nr = r + dr,
            n = nr * cols + nc;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || !kept[n] || component[n] >= 0) continue;
          component[n] = k;
          stack.push(n);
        }
      }
      anchors.push(set);
    }
    // Runs along each row, then runs stacked with the same ends merged upward.
    const rects: { c0: number; c1: number; r0: number; r1: number; k: number }[] = [];
    let open: typeof rects = [];
    for (let r = 0; r < rows; r++) {
      const runs: typeof rects = [];
      for (let c = 0; c < cols; ) {
        const i = r * cols + c,
          k = component[i];
        if (!kept[i] || !anchors[k].size) {
          c++;
          continue;
        }
        let e = c + 1;
        while (e < cols && kept[r * cols + e] && component[r * cols + e] === k) e++;
        runs.push({ c0: c, c1: e, r0: r, r1: r + 1, k });
        c = e;
      }
      const next: typeof rects = [];
      for (const run of runs) {
        const up = open.find((q) => q.c0 === run.c0 && q.c1 === run.c1 && q.k === run.k);
        if (up) {
          up.r1 = r + 1;
          next.push(up);
        } else {
          rects.push(run);
          next.push(run);
        }
      }
      open = next;
    }
    rects.sort((p, q) => (q.c1 - q.c0) * (q.r1 - q.r0) - (p.c1 - p.c0) * (p.r1 - p.r0));
    const a = { ...b.architecture! };
    for (const key of ["opening", "sign", "signBothSides", "facade", "feature", "corner", "bearing", "openingWidth", "holes"] as const)
      delete a[key];
    rects.slice(0, rule.maxFragments).forEach((q, n) => {
      const fragId = id + "~" + n,
        length = (q.c1 - q.c0) * cw,
        u = left + ((q.c0 + q.c1) / 2) * cw;
      const baseY = f.base + q.r0 * ch,
        h = (q.r1 - q.r0) * ch,
        set = anchors[q.k];
      const { supports: _s, spanSupports: _p, maxHp: _m, startHp: _h, ...rest } = b;
      const piece: Box = {
        ...rest,
        id: fragId,
        baseY,
        h,
        x: f.alongX ? u : b.x,
        z: f.alongX ? b.z : u,
        w: f.alongX ? length : b.w,
        d: f.alongX ? b.d : length,
        // Held by the pieces it touches: it falls when the last of them goes.
        supports: [...set],
        architecture: { ...a, fragment: true, holes: [{ u: round2(cu - u), v: round2(cv - baseY), r: brk.r, s: brk.s }] },
      };
      const hp = rule.fragmentHp[b.kind] ?? 40;
      piece.maxHp = hp;
      addDestructible(state, { id: fragId, original: piece, hp, maxHp: hp, stage: 0, lining: false });
      map.boxes.push({ ...piece });
      (state.fragments ??= []).push(fragId);
      changes.push({ id: fragId, hp, stage: 0 });
      made.push(fragId);
    });
    // Surviving panels the circle reaches are drawn bitten, never deeper than
    // biteDepth, since their collision stays whole.
    for (const q of others) {
      if (bitten.has(q.id) || !holeableWall(q.original)) continue;
      const g = frame(q.original),
        qa = q.original.architecture!,
        d = rectDistance(g, q.original.h, cu, cv);
      if (d >= brk.r * 0.92 || (qa.holes?.length ?? 0) >= rule.maxHoles) continue;
      bitten.add(q.id);
      const bite: WallHole = { u: round2(cu - g.u0), v: round2(cv - g.base), r: Math.min(brk.r, round2(d + rule.biteDepth)), s: brk.s };
      const architecture = { ...qa, holes: [...(qa.holes ?? []), bite] };
      q.original.architecture = architecture;
      const box = map.boxes.find((x) => x.id === q.id);
      if (box) box.architecture = architecture;
      if (!changes.some((c) => c.id === q.id)) changes.push({ id: q.id, hp: q.hp, stage: q.stage });
    }
  }
  return made;
}

/** Remnants whose every holding piece has gone fall too. */
export function orphanFragments(map: MapDefinition): string[] {
  const state = map.destruction!,
    out: string[] = [];
  for (const id of state.fragments ?? []) {
    const o = state.objects[id];
    if (!o || o.stage === 2 || !o.original.supports) continue;
    if (!o.original.supports.some((s) => state.objects[s] && state.objects[s].stage !== 2)) out.push(id);
  }
  return out;
}
