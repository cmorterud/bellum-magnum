// Moves and turns as twelve numbers (three rows of a matrix), for the horse's
// bones: worked out once while a battle loads, free of the renderer.
export type Rigid = readonly number[];
export type P3 = readonly [number, number, number];

export const still: Rigid = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
export const shift = (x: number, y: number, z: number): Rigid => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
/** About x: positive lifts the nose of something that faces -z. */
export function pitched(a: number): Rigid {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0];
}
/** About y: positive turns something that faces -z to its left. */
export function yawed(a: number): Rigid {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0];
}
/** About z: positive drops the left side of something that faces -z. */
export function rolled(a: number): Rigid {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0];
}
export function times(a: Rigid, b: Rigid): Rigid {
  const out = new Array<number>(12);
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 4; c++)
      out[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
  return out;
}
export const chain = (...all: Rigid[]) => all.reduce(times);
/** A turn about a point instead of the origin. */
export const about = (p: P3, turn: Rigid) => chain(shift(...p), turn, shift(-p[0], -p[1], -p[2]));
export function place(m: Rigid, p: P3): P3 {
  return [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
    m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
    m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
  ];
}
/** The move that undoes this one. */
export function undone(m: Rigid): Rigid {
  const t = (i: number) => -(m[i] * m[3] + m[4 + i] * m[7] + m[8 + i] * m[11]);
  return [m[0], m[4], m[8], t(0), m[1], m[5], m[9], t(1), m[2], m[6], m[10], t(2)];
}
