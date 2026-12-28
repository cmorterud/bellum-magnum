// One step of Basic training: what a beat holds, and the small helpers the
// parts of the script share (src/basic-beats.ts puts them in order).
import { sergeantId } from "./basic-rules";
import type { BasicTraining, Leg } from "./basic-training";
import type { Command } from "./command";
import type { ControlAction } from "./controls";
import type { Vec } from "./engine/vec";
import { dist } from "./map";
import type { Event } from "./sim-types";
import type { Game } from "./simulation";

/** A keycap on the prompt: a bound action, or the mouse itself. */
export interface BasicKey {
  key: ControlAction | "look" | "aim" | "fire";
  /** Held rather than tapped. */
  hold?: boolean;
}
/** Parts of the battle HUD that stay hidden until the course reaches them. */
export type BasicHudPart = "ammo" | "health" | "map" | "flags";
type Says<T> = T | ((b: BasicTraining, g: Game) => T);

export interface BasicBeat {
  id: string;
  act: number;
  line: Says<string>;
  label: Says<string>;
  keys: Says<readonly BasicKey[]>;
  hint: string;
  hud?: readonly BasicHudPart[];
  glasses?: boolean;
  /** Rounds fired in this step stay out of the report's accuracy: it grades the rifle. */
  unscored?: boolean;
  /** Ticks the finished step stands before the next opens. */
  rest?: number;
  /** Also runs again if the recruit falls and comes back during this step. */
  enter?(b: BasicTraining, g: Game): void;
  /** True once the recruit has done it. */
  tick(b: BasicTraining, g: Game, input: Command, events: readonly Event[]): boolean;
  progress?(b: BasicTraining, g: Game): number | undefined;
  count?(b: BasicTraining, g: Game): string | undefined;
  marker?(b: BasicTraining, g: Game): { at: Vec & { y?: number }; label: string; radius?: number; height?: number } | undefined;
  /** Leaves the field as if the step had been done. */
  skip?(b: BasicTraining, g: Game): void;
}

export const key = (k: BasicKey["key"], hold = false): BasicKey => ({ key: k, hold });
export const walkKeys = [key("forward"), key("left"), key("backward"), key("right")];
export const me = (g: Game) => g.players[0];
const bearing = (from: Vec, to: Vec) => Math.atan2(to.x - from.x, from.z - to.z);
export const turnTo = (from: Vec & { yaw: number }, to: Vec) => {
  const d = bearing(from, to) - from.yaw;
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
};
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const up = (g: Game) => me(g).crouched || me(g).prone;
export const standUp = (g: Game) => [key(me(g).prone ? "prone" : "crouch")];

/** A walk between two parts of the camp, the sergeant running ahead. */
export function jog(
  act: number,
  id: string,
  to: Vec,
  yaw: number,
  legs: Leg[],
  words: { line: string; place: string },
  more: Partial<BasicBeat> = {},
): BasicBeat {
  const reach = 3;
  return {
    id,
    act,
    line: words.line,
    label: (_, g) => (up(g) ? "Get up" : "Run with him"),
    keys: (_, g) => (up(g) ? standUp(g) : [key("sprint", true), key("forward", true)]),
    hint: "Follow the gold marker. Hold {sprint} and {forward} to run.",
    marker: () => ({ at: to, label: words.place, radius: 1.6 }),
    progress: (b, g) => clamp01(1 - (dist(me(g), to) - reach) / Math.max(1, b.count)),
    ...more,
    enter(b, g) {
      // How far he had to go when they set off.
      b.count = dist(me(g), to) - reach;
      b.march(
        g,
        sergeantId,
        legs.map((leg) => ({ run: true, ...leg })),
      );
      more.enter?.(b, g);
    },
    tick(b, g) {
      if (b.arrived()) b.beckon(g);
      if (dist(me(g), to) > reach) return false;
      b.setCheckpoint(to, yaw);
      return true;
    },
    skip(b, g) {
      b.put(g, me(g), to, yaw);
      b.setCheckpoint(to, yaw);
    },
  };
}
