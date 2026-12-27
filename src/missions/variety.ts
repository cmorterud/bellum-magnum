// What differs from one go at a mission to the next. Everything is drawn from
// one number (MissionState.seed) and a name for what is asked, so the same go
// always draws the same, in whatever order a script asks, on every machine and
// again when the squad starts over from its last big step.
import type { MissionState } from "./types";

type Drawn = Pick<MissionState, "seed">;

/** A number from 0 up to 1 that belongs to this name in this go. */
export function lot(m: Drawn, name: string): number {
  let h = 2166136261 ^ m.seed;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  // Names that differ in one letter must not draw nearly the same.
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** One of these. */
export const pick = <T>(m: Drawn, name: string, from: readonly T[]): T => from[Math.floor(lot(m, name) * from.length)];
/** So many of these, each once, in the order they are drawn; all of them, shuffled, where no number is given. */
export function deal<T>(m: Drawn, name: string, from: readonly T[], n = from.length): T[] {
  return from
    .map((item, i) => ({ item, at: lot(m, `${name}#${i}`) }))
    .sort((a, b) => a.at - b.at)
    .slice(0, n)
    .map(({ item }) => item);
}
/** A number between these two. */
export const between = (m: Drawn, name: string, least: number, most: number) => least + (most - least) * lot(m, name);
