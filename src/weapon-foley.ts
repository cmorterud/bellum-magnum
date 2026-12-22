// When each sound of working a weapon falls, matched to what the hands are
// seen doing (src/view-reload.ts): the mounted guns' belts, strips and pans,
// a field gun's breech, and the case a rifle throws out.
import { mountedReloads, type MountedFeed } from "./view-reload";
import type { WeaponKind } from "./weapons";
import { weaponProfile } from "./weapons";

type Cue = readonly [at: number, action: string];
const mounted: Record<MountedFeed, readonly Cue[]> = {
  belt: [
    [0.1, "coverOpen"],
    [0.22, "magazineOut"],
    [0.5, "belt"],
    [0.69, "coverClose"],
    ...mountedReloads.belt.crank.map(([from]): Cue => [from, "crank"]),
  ],
  strip: [
    [0.15, "magazineOut"],
    [0.55, "magazineIn"],
    [mountedReloads.strip.crank[0][0], "rack"],
  ],
  pan: [
    [0.13, "magazineOut"],
    [0.66, "magazineIn"],
    [mountedReloads.pan.crank[0][0], "rack"],
  ],
};
const field: readonly Cue[] = [
  [0.05, "breechOpen"],
  [0.16, "shellCase"],
  [0.6, "shellIn"],
  [0.79, "breechClose"],
];
/** What is heard of a crewed gun's reload between two moments of it, 0..1. */
export function gunReloadCues(gun: { weaponId: string; field?: unknown; mortar?: unknown }, from: number, to: number) {
  if (gun.mortar || to <= from) return [];
  const cues = gun.field
    ? field
    : mounted[gun.weaponId.startsWith("Hotchkiss") ? "strip" : gun.weaponId.startsWith("Lewis") ? "pan" : "belt"];
  return cues.filter(([at]) => at > from && at <= to).map(([, action]) => action);
}

/** Seconds after the shot that the spent case lands: a bolt gun holds on to it until the bolt comes back. */
export function brassDelay(p: { weapon?: WeaponKind; weaponId?: string }, round: number) {
  const scatter = (round % 5) * 0.045;
  if (p.weapon === "serviceRifle" || p.weapon === "shotgun")
    return (
      (weaponProfile({ weapon: p.weapon, weaponId: p.weaponId }).shotTicks / 30) * (p.weapon === "shotgun" ? 0.4 : 0.46) + 0.3 + scatter
    );
  return (p.weapon === "pistol" ? 0.24 : 0.32) + scatter;
}
