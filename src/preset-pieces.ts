// The ways made ahead that a wall breaks in, and the boxes that are left of it
// (the rules are in src/wall-presets.ts, and src/row-presets.ts for row houses).
import type { Box } from "./map";

/** What is open under and over a panel's hole, `c` closed and `o` open; `ww` is open both ways and wide. */
export type PresetForm = "cc" | "co" | "oc" | "oo" | "ww";
/** One of the pieces left of a panel. The first draws them all. */
export interface PresetPiece {
  /** Set where the wall runs along x: what is left of a thick one can be deeper than it is long. */
  alongX?: true;
  form: PresetForm;
  /** Of a bay with a window or a door: what stood beside it or under it. `plain`: whole wall over or under a hole. */
  part?: "pier" | "sill" | "plain";
  /** The hole leans to the lower end of the wall. */
  flip: boolean;
  /** From this piece's middle to the bay's, along the wall. */
  u: number;
  /** Where the wall ends either side of the bay's middle, the edge that leans in first; half a bay if not said. */
  ends?: [number, number];
  lead: boolean;
}
export const presetPlan = {
  bay: 2.5,
  thick: 0.44,
  timber: 0.16,
  /** The solid edges either side of a hole that leans to the right: where they end. */
  narrow: [-0.8, 0.92],
  wide: [-1.02, 1.07],
  /**
   * Brick left along the panel's head where the panel over it stands. The brick
   * along its foot is only drawn: a man climbs in over it.
   */
  head: 0.12,
  /** A hole in the lowest panel alone stops this high. */
  low: 0.8,
  /** From this hole radius up (a shell, not a grenade), a blast leaves only the edges of the bay it hits. */
  wideFrom: 1.1,
  /** Beside a window or a door: how long a pier is, and how much of it stays, at the bay's end. */
  pier: { length: 0.625, stays: 0.3, height: 2.25 },
  /** Under a window: how long the sill's wall is, and how high it stays, low enough to step over. */
  sill: { length: 1.25, stays: 0.15, height: 1 },
} as const;

export interface PresetState {
  flip: boolean;
  wide: boolean;
  /** What stands of it now; none once it has fallen. */
  form?: PresetForm;
  /** How many pieces were left of it, if not up to three. */
  pieces?: number;
  /** Where a row house's wall was hit: along it from its middle, and up from its foot. */
  hit?: [number, number];
}
/**
 * The boxes left of a panel: its two edges, and what runs along its head where
 * the hole stops short of it. One box of a pier or a sill. `ends` is how far the
 * wall reaches either side of the bay's middle, where that is not half a bay.
 */
export function piecesOf(
  b: Box,
  { flip, form }: Pick<PresetState, "flip" | "form">,
  part?: "pier" | "sill",
  ends?: [number, number],
): Box[] {
  const plan = presetPlan,
    alongX = b.w > b.d || undefined,
    row = b.architecture!.wallRow!,
    [near, far] = ends ?? [plan.bay / 2, plan.bay / 2],
    [l, r] = form === "ww" ? plan.wide : plan.narrow,
    head = form![1] === "c" ? (row ? b.h - plan.head : plan.low) : b.h;
  const spans: [n: number, u0: number, u1: number, y0: number, y1: number][] =
    part === "pier"
      ? [[0, -plan.pier.length / 2, plan.pier.stays - plan.pier.length / 2, 0, b.h]]
      : part === "sill"
        ? [[0, -plan.sill.length / 2, plan.sill.length / 2, 0, plan.sill.stays]]
        : [
            [0, -near, l, 0, b.h],
            [1, r, far, 0, b.h],
          ];
  if (!part && head < b.h) spans.push([2, l, r, head, b.h]);
  const { supports: _s, spanSupports: _p, ...rest } = b;
  const a = { ...b.architecture! };
  for (const key of ["opening", "sign", "signBothSides", "facade", "feature", "corner", "bearing", "openingWidth", "holes"] as const)
    delete a[key];
  return spans.map(([n, u0, u1, y0, y1]) => {
    const u = ((flip ? -1 : 1) * (u0 + u1)) / 2,
      piece: PresetPiece = {
        form: form!,
        ...(part ? { part } : {}),
        flip,
        u: -u,
        ...(alongX ? { alongX } : {}),
        ...(ends ? { ends } : {}),
        lead: n === 0,
      };
    return {
      ...rest,
      id: `${b.id}~${n}`,
      x: alongX ? b.x + u : b.x,
      z: alongX ? b.z : b.z + u,
      w: alongX ? u1 - u0 : b.w,
      d: alongX ? b.d : u1 - u0,
      baseY: (b.baseY ?? 0) + y0,
      h: y1 - y0,
      architecture: { ...a, brokenTop: n < 2 ? a.brokenTop : undefined, fragment: true, preset: piece },
    };
  });
}
