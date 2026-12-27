// What is different from one run of Burn the Airship to the next, dealt from
// the match's seed as it begins: where her crew stand, which engine car goes,
// and which two of the lesser jobs there are and where (airship-tasks.ts).
import type { V3 } from "../engine/vec";
import { undersideLevel } from "../zeppelin-underside";
import { zeppelinLevels } from "../zeppelin-map";
import type { Post } from "./types";

const { keel, gallery, top } = zeppelinLevels;
const toStern = -Math.PI / 2,
  toBow = Math.PI / 2;

/** A run of numbers from 0 to 1 off one draw of the match's own: neighbouring seeds give quite different ones. */
export function luck(draw: number) {
  let s = Math.floor(draw * 4294967296) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Luck = ReturnType<typeof luck>;
export function shuffled<T>(list: readonly T[], next: Luck): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
export const pick = <T>(list: readonly T[], next: Luck): T => list[Math.floor(next() * list.length)];

/**
 * Where a man may stand, by the part of her. Each is clear of the bomb racks
 * and of where the way to the rest of her starts, or he could never leave it.
 */
export const posts: Record<"top" | "keelAft" | "gallery" | "keelFore", readonly Post[]> = {
  // Out on the walk, their backs to the men climbing over the stern.
  top: [
    { x: -20, y: top, z: 3, yaw: toBow },
    { x: -14, y: top, z: -1.4, yaw: toBow },
    { x: 14, y: top, z: -3, yaw: toStern },
    { x: -6, y: top, z: 4, yaw: toBow },
    { x: 21, y: top, z: 1.4, yaw: toStern },
  ],
  keelAft: [
    { x: -30, y: keel, z: 0.6, yaw: toBow },
    { x: -6, y: keel, z: -3, yaw: toStern },
    { x: -25.5, y: keel, z: 9, yaw: 0 },
    { x: -13.8, y: keel, z: 0.3, yaw: toStern },
    { x: -38, y: keel, z: -0.8, yaw: toBow },
  ],
  gallery: [
    { x: -12, y: gallery, z: 0, yaw: toStern },
    { x: 14, y: gallery, z: 0.6, yaw: toStern },
    { x: -36, y: gallery, z: 0, yaw: toStern },
    { x: -47, y: gallery, z: 0, yaw: toStern },
    { x: 39, y: gallery, z: 0, yaw: toStern },
  ],
  keelFore: [
    { x: 30, y: keel, z: -0.6, yaw: toStern },
    { x: 6, y: keel, z: 3, yaw: toBow },
    { x: 25.5, y: keel, z: -9, yaw: Math.PI },
    { x: 34.5, y: keel, z: 1.6, yaw: toStern },
    { x: 13.8, y: keel, z: -0.3, yaw: toStern },
  ],
};
/** So many men, spread over the whole of her: one place in each part in turn. */
export function dealPosts(count: number, next: Luck): Post[] {
  const parts = shuffled(Object.values(posts), next).map((part) => shuffled(part, next)),
    out: Post[] = [];
  for (let i = 0; out.length < count && i < parts.length * 5; i++) {
    const at = parts[i % parts.length][Math.floor(i / parts.length)];
    if (at) out.push(at);
  }
  return out;
}

/** Where men come from who are sent after the party, out of the line of the long passages. */
export const doors: readonly Post[] = [
  { x: -51, y: keel, z: -1.6, yaw: toBow },
  { x: 51, y: keel, z: 1.6, yaw: toStern },
  { x: -50.5, y: gallery, z: 3.4, yaw: toBow },
  { x: 50.5, y: gallery, z: -3.4, yaw: toStern },
  { x: -50, y: undersideLevel, z: 0.4, yaw: toBow },
];

export const taskIds = ["radio", "gas", "key", "fuel"] as const;
export type TaskId = (typeof taskIds)[number];
/** The places each lesser job may be: one of hers, and its twin at the other end. */
const both = (at: V3): V3[] => [at, { x: -at.x, y: at.y, z: -at.z }];
export const taskPlaces: Record<Exclude<TaskId, "key">, readonly V3[]> = {
  // The cabinet in the car under her stern: the control car's own is out of reach until she is theirs.
  radio: [{ x: -50.85, y: undersideLevel, z: -0.1 }],
  // The valve housings of the gallery.
  gas: [...both({ x: -43.5, y: gallery, z: 0.3 }), ...both({ x: -16.5, y: gallery, z: -0.3 })],
  // The drums in the keel.
  fuel: [...both({ x: -20.5, y: keel, z: -0.1 }), ...both({ x: -16, y: keel, z: 0.1 })],
};
export interface Deal {
  posts: Post[];
  /** Which of the two cars that can be torn off (airship-jobs.ts looseCars). */
  car: 0 | 1;
  tasks: { id: TaskId; at: V3 }[];
  /** The officer's round, where he has the key. */
  round: Post[];
}
export function deal(guards: number, tasks: number, next: Luck): Deal {
  const stood = dealPosts(guards, next),
    // Between places where nobody else stands.
    round = shuffled(
      [...posts.keelAft, ...posts.gallery, ...posts.keelFore].filter((at) => !stood.includes(at)),
      next,
    ).slice(0, 4);
  return {
    posts: stood,
    car: next() < 0.5 ? 0 : 1,
    tasks: shuffled(taskIds, next)
      .slice(0, tasks)
      .map((id) => ({ id, at: id === "key" ? round[0] : pick(taskPlaces[id], next) })),
    round,
  };
}
