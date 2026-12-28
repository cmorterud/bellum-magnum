import * as pc from "playcanvas";
import { refillMesh } from "./used-upload";

// Weapon effects as quads written into one dynamic mesh per material, so a
// battle's worth of muzzle flashes, smoke and brass costs two draws, not an
// entity per shot. Each quad picks a cell of a texture atlas and carries its
// own colour and alpha, so nothing touches a material while effects play.
export class FxQuads {
  readonly positions: Float32Array;
  readonly colors: Uint8Array;
  readonly uvs: Float32Array;
  readonly indices: Uint16Array;
  count = 0;
  // The same memory as `colors`, a colour at a time.
  private readonly words: Int32Array;
  // Each atlas cell's four corners.
  private readonly cells: Float32Array;
  private written = 0;
  private right = [1, 0, 0];
  private up = [0, 1, 0];
  private eye = [0, 0, 0];
  private ahead = [0, 0, -1];
  // Half the view's width and height at one metre, and the slant of its sides; none known, all is in view.
  private view: { x: number; y: number; slantX: number; slantY: number } | undefined;
  constructor(
    readonly capacity: number,
    readonly columns = 4,
    readonly rows = 4,
  ) {
    if (!Number.isInteger(capacity) || capacity < 1 || capacity * 4 > 65535) throw Error("Invalid effect capacity");
    this.positions = new Float32Array(capacity * 12);
    this.colors = new Uint8Array(capacity * 16);
    this.uvs = new Float32Array(capacity * 8);
    this.indices = new Uint16Array(capacity * 6);
    this.words = new Int32Array(this.colors.buffer);
    this.cells = new Float32Array(columns * rows * 8);
    for (let frame = 0; frame < columns * rows; frame++) {
      const column = frame % columns,
        row = Math.floor(frame / columns);
      const u0 = column / columns,
        u1 = (column + 1) / columns;
      // Atlas rows count down from the top of the canvas, which uploads at
      // v = 0; a quad's lower edge (v0) takes the lower edge of its cell.
      const v0 = (row + 1) / rows,
        v1 = row / rows;
      this.cells.set([u0, v0, u1, v0, u1, v1, u0, v1], frame * 8);
    }
    for (let q = 0; q < capacity; q++) this.indices.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6);
  }
  // Start a frame with the camera's world position and right and up vectors.
  // `half` is half the width and height a perspective camera sees at one metre.
  begin(eye: ArrayLike<number>, right: ArrayLike<number>, up: ArrayLike<number>, half?: { x: number; y: number }) {
    this.count = 0;
    this.view = half && { ...half, slantX: Math.sqrt(1 + half.x * half.x), slantY: Math.sqrt(1 + half.y * half.y) };
    this.ahead[0] = up[1] * right[2] - up[2] * right[1];
    this.ahead[1] = up[2] * right[0] - up[0] * right[2];
    this.ahead[2] = up[0] * right[1] - up[1] * right[0];
    for (let i = 0; i < 3; i++) {
      this.eye[i] = eye[i];
      this.right[i] = right[i];
      this.up[i] = up[i];
    }
  }
  /** Whether any of a ball this wide can show: most of a battle's smoke is beside or behind the player. */
  inView(x: number, y: number, z: number, radius: number) {
    const v = this.view;
    if (!v) return true;
    const dx = x - this.eye[0],
      dy = y - this.eye[1],
      dz = z - this.eye[2],
      depth = dx * this.ahead[0] + dy * this.ahead[1] + dz * this.ahead[2];
    if (depth < -radius) return false;
    const across = Math.abs(dx * this.right[0] + dy * this.right[1] + dz * this.right[2]),
      up = Math.abs(dx * this.up[0] + dy * this.up[1] + dz * this.up[2]);
    return across <= depth * v.x + radius * v.slantX && up <= depth * v.y + radius * v.slantY;
  }
  // Every quad is written in place: thousands a frame, so no arrays are made
  // per quad (they fed long garbage-collection pauses).
  private corner(i: number, x: number, y: number, z: number) {
    const p = this.positions,
      o = (this.count * 4 + i) * 3;
    p[o] = x;
    p[o + 1] = y;
    p[o + 2] = z;
  }
  private quad(frame: number, r: number, g: number, b: number, a: number) {
    const q = this.count++;
    const c = this.cells,
      from = (frame % (this.columns * this.rows)) * 8,
      t = this.uvs,
      o = q * 8;
    t[o] = c[from];
    t[o + 1] = c[from + 1];
    t[o + 2] = c[from + 2];
    t[o + 3] = c[from + 3];
    t[o + 4] = c[from + 4];
    t[o + 5] = c[from + 5];
    t[o + 6] = c[from + 6];
    t[o + 7] = c[from + 7];
    // The four bytes of a colour as one number, red lowest.
    const w = this.words,
      k = q * 4,
      word = byte(r) | (byte(g) << 8) | (byte(b) << 16) | (byte(a) << 24);
    w[k] = word;
    w[k + 1] = word;
    w[k + 2] = word;
    w[k + 3] = word;
  }
  // A camera-facing quad of width w and height h, rolled about the view by
  // `roll` radians.
  sprite(x: number, y: number, z: number, w: number, h: number, roll: number, frame: number, r = 1, g = 1, b = 1, a = 1) {
    if (this.count >= this.capacity || a <= 0.002 || w <= 0 || h <= 0) return false;
    const c = Math.cos(roll),
      s = Math.sin(roll),
      R = this.right,
      U = this.up;
    const ax0 = ((R[0] * c + U[0] * s) * w) / 2,
      ax1 = ((R[1] * c + U[1] * s) * w) / 2,
      ax2 = ((R[2] * c + U[2] * s) * w) / 2;
    const ay0 = ((U[0] * c - R[0] * s) * h) / 2,
      ay1 = ((U[1] * c - R[1] * s) * h) / 2,
      ay2 = ((U[2] * c - R[2] * s) * h) / 2;
    this.corner(0, x - ax0 - ay0, y - ax1 - ay1, z - ax2 - ay2);
    this.corner(1, x + ax0 - ay0, y + ax1 - ay1, z + ax2 - ay2);
    this.corner(2, x + ax0 + ay0, y + ax1 + ay1, z + ax2 + ay2);
    this.corner(3, x - ax0 + ay0, y - ax1 + ay1, z - ax2 + ay2);
    this.quad(frame, r, g, b, a);
    return true;
  }
  // A quad that runs `length` from a point along a direction, turned about
  // that direction to face the camera: a flame jet, a tracer or a casing seen
  // side-on. Its atlas cell's u runs along the direction.
  axial(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    length: number,
    width: number,
    frame: number,
    r = 1,
    g = 1,
    b = 1,
    a = 1,
  ) {
    if (this.count >= this.capacity || a <= 0.002 || length <= 0 || width <= 0) return false;
    const n = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    dx /= n;
    dy /= n;
    dz /= n;
    const vx = x - this.eye[0],
      vy = y - this.eye[1],
      vz = z - this.eye[2];
    // Across the jet and across the view: the quad's width direction.
    let sx = dy * vz - dz * vy,
      sy = dz * vx - dx * vz,
      sz = dx * vy - dy * vx;
    let m = Math.sqrt(sx * sx + sy * sy + sz * sz);
    if (m < 1e-6) {
      sx = this.up[0];
      sy = this.up[1];
      sz = this.up[2];
      m = 1;
    }
    const hw = width / 2 / m;
    sx *= hw;
    sy *= hw;
    sz *= hw;
    const ex = x + dx * length,
      ey = y + dy * length,
      ez = z + dz * length;
    this.corner(0, x - sx, y - sy, z - sz);
    this.corner(1, ex - sx, ey - sy, ez - sz);
    this.corner(2, ex + sx, ey + sy, ez + sz);
    this.corner(3, x + sx, y + sy, z + sz);
    this.quad(frame, r, g, b, a);
    return true;
  }
  // A soft line from `tail` to `head`, turned to face the camera, whose width
  // and strength run from one end to the other: a trail that thins and fades
  // the farther back it goes. It takes its cross-section from the middle of
  // its atlas cell, so it stays smooth however long it is drawn.
  ribbon(tail: Point, head: Point, tailWidth: number, headWidth: number, frame: number, tint: Point, tailAlpha: number, headAlpha: number) {
    if (this.count >= this.capacity || Math.max(tailAlpha, headAlpha) <= 0.002) return false;
    const dx = head.x - tail.x,
      dy = head.y - tail.y,
      dz = head.z - tail.z,
      vx = tail.x - this.eye[0],
      vy = tail.y - this.eye[1],
      vz = tail.z - this.eye[2];
    // Across the line and across the view, which is the same all along a straight line.
    let sx = dy * vz - dz * vy,
      sy = dz * vx - dx * vz,
      sz = dx * vy - dy * vx;
    const m = Math.sqrt(sx * sx + sy * sy + sz * sz);
    if (m < 1e-6) return false;
    sx /= 2 * m;
    sy /= 2 * m;
    sz /= 2 * m;
    this.corner(0, tail.x - sx * tailWidth, tail.y - sy * tailWidth, tail.z - sz * tailWidth);
    this.corner(1, head.x - sx * headWidth, head.y - sy * headWidth, head.z - sz * headWidth);
    this.corner(2, head.x + sx * headWidth, head.y + sy * headWidth, head.z + sz * headWidth);
    this.corner(3, tail.x + sx * tailWidth, tail.y + sy * tailWidth, tail.z + sz * tailWidth);
    const q = this.count;
    this.quad(frame, tint.x, tint.y, tint.z, headAlpha);
    const middle = ((frame % this.columns) + 0.5) / this.columns,
      a = byte(tailAlpha);
    for (let i = 0; i < 4; i++) this.uvs[q * 8 + i * 2] = middle;
    this.colors[q * 16 + 3] = this.colors[q * 16 + 15] = a;
    return true;
  }
  /** A ribbon of light: what fades is its colour as well as how much it covers. */
  glowRibbon(tail: Point, head: Point, tailWidth: number, headWidth: number, frame: number, tint: Point, solid: number, tailGlow = 0) {
    if (!this.ribbon(tail, head, tailWidth, headWidth, frame, tint, solid * tailGlow, solid)) return false;
    const k = (this.count - 1) * 16;
    for (const i of [0, 12]) for (let c = 0; c < 3; c++) this.colors[k + i + c] = Math.round(this.colors[k + i + c] * tailGlow);
    return true;
  }
  // A quad fixed in the world: centre and two half-axes (a decal on a wall).
  oriented(
    x: number,
    y: number,
    z: number,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    frame: number,
    r = 1,
    g = 1,
    b = 1,
    a = 1,
  ) {
    if (this.count >= this.capacity || a <= 0.002) return false;
    this.corner(0, x - ax - bx, y - ay - by, z - az - bz);
    this.corner(1, x + ax - bx, y + ay - by, z + az - bz);
    this.corner(2, x + ax + bx, y + ay + by, z + az + bz);
    this.corner(3, x - ax + bx, y - ay + by, z - az + bz);
    this.quad(frame, r, g, b, a);
    return true;
  }
  // Folds up the quads the last frame drew and this one doesn't; returns how many are live.
  end() {
    if (this.count < this.written) this.positions.fill(0, this.count * 12, this.written * 12);
    this.written = this.count;
    return this.count;
  }
}
type Point = { x: number; y: number; z: number };
const byte = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 255);

/** Puts the frame's quads into the mesh made from them, and draws only those. */
export function drawQuads(mesh: pc.Mesh, quads: FxQuads) {
  // At least one, folded to nothing, keeps the draw valid for the shader warm-up.
  const drawn = Math.max(1, quads.count);
  refillMesh(
    mesh,
    { [pc.SEMANTIC_POSITION]: quads.positions, [pc.SEMANTIC_TEXCOORD0]: quads.uvs, [pc.SEMANTIC_COLOR]: quads.colors },
    drawn * 4,
  );
  mesh.primitive[0].count = drawn * 6;
}
