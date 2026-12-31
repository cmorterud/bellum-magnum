import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bombs, solidBomb, touches } from "../tools/gun-holds";
import { readGlb } from "./glb-read";
import { gunHold, packHold, unpackHold } from "./gun-holds";
import { blenderGuns } from "./render/blender-guns";
import { type Bone, skeleton } from "./view-hand";

type V = readonly [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  clamp = (n: number) => Math.max(0, Math.min(1, n));
const fromLine = (p: V, a: V, b: V) => {
  const d = sub(b, a),
    t = clamp(dot(sub(p, a), d) / (dot(d, d) || 1));
  return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t, p[2] - a[2] - d[2] * t);
};
/** How far a point is from a triangle. */
function away(p: V, [a, b, c]: readonly V[]) {
  const u = sub(b, a),
    v = sub(c, a),
    w = sub(p, a),
    n: V = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
    size = dot(n, n);
  if (size > 1e-16) {
    const cross = (q: V, r: V) => dot([q[1] * r[2] - q[2] * r[1], q[2] * r[0] - q[0] * r[2], q[0] * r[1] - q[1] * r[0]], n) / size,
      s = cross(w, v),
      t = cross(u, w);
    if (s >= 0 && t >= 0 && s + t <= 1) return Math.abs(dot(w, n)) / Math.sqrt(size);
  }
  return Math.min(fromLine(p, a, b), fromLine(p, b, c), fromLine(p, c, a));
}
/** The hand's bones on this gun, in the gun's own frame. */
function placed(file: string, side: "left" | "right") {
  const { bend, wrist, x, y, z } = gunHold(file, side)!,
    flip = side === "left" ? -1 : 1,
    at = (p: V): V => [0, 1, 2].map((k) => wrist[k] + x[k] * p[0] * flip + y[k] * p[1] + z[k] * p[2]) as unknown as V,
    lay = (bone: Bone) => ({ ...bone, a: at(bone.a), b: at(bone.b) }),
    { palm, digits } = skeleton(bend);
  return { palm: palm.slice(0, 9).map(lay), digits: digits.map((digit) => digit.map(lay)) };
}
const along = ({ a, b, ra, rb }: Bone, t: number) => ({
  at: [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t) as unknown as V,
  r: ra + (rb - ra) * t,
});

describe("the player's hands on each gun and bomb", () => {
  it.each(blenderGuns.map((gun) => gun.file))("close round the %s", async (file) => {
    const raw = readFileSync(`public/models/${file}.glb`),
      parts = await readGlb(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
    const triangles = parts
      .filter((part) => !["clip", "rounds", "loader", "cover"].includes(part.group))
      .flatMap(({ positions, indices }) =>
        Array.from({ length: indices.length / 3 }, (_, t) =>
          [0, 1, 2].map((k) => Array.from(positions.subarray(indices[t * 3 + k] * 3, indices[t * 3 + k] * 3 + 3)) as unknown as V),
        ),
      );
    const right = placed(file, "right");
    for (const side of ["right", "left"] as const) {
      const hand = side === "right" ? right : placed(file, "left");
      // A pistol's left hand lies over the right one.
      const other = side === "left" ? [...right.palm, ...right.digits.flat()] : [];
      /** Skin to the gun, in millimetres; less than nothing where it presses. */
      const gap = (bone: Bone) =>
        Math.min(
          ...[0, 0.5, 1].map((t) => {
            const { at, r } = along(bone, t),
              near = triangles.reduce((least, triangle) => Math.min(least, away(at, triangle)), Infinity);
            return Math.min(near, ...other.map((b) => fromLine(at, b.a, b.b) - Math.max(b.ra, b.rb))) - r;
          }),
        ) * 1000;
      expect(Math.min(...hand.palm.map(gap)), `${side} palm`).toBeLessThan(2);
      hand.digits.forEach((digit, i) => {
        const name = `${side} ${["first", "middle", "ring", "little", "thumb"][i]}`;
        expect(Math.min(...digit.map(gap)), name).toBeLessThan(5);
      });
    }
  });

  it.each(Object.entries(bombs))("close round the %s", async (shape, bomb) => {
    const { palm, digits } = touches(await solidBomb(shape, bomb), "right", gunHold(shape, "right")!);
    expect(palm).toBeGreaterThan(-2);
    for (const digit of digits) expect(Math.max(...digit)).toBeGreaterThan(-5);
  });

  it("are read back as they were written", () => {
    const hold = gunHold("smle", "left")!;
    expect(packHold(unpackHold(packHold(hold)))).toEqual(packHold(hold));
    expect(gunHold("no such gun", "left")).toBeUndefined();
  });
});
