import * as pc from "playcanvas";
import type { BackdropBox } from "./backdrop";

// Lasting casualties (polish A6). When a ragdoll body has lain its full
// lifetime, or is pushed out by a newer one, it no longer vanishes: it is
// frozen where it lies into a "settled" body drawn with its kit's stand-in
// pieces (src/soldier-standins.ts), so it adds instances to draws that exist
// anyway rather than draws of its own, and costs no physics. Some bodies
// leave their helmet on the ground beside them, and a body that cannot
// settle leaves one in its place (the rifle itself falls as a real dropped
// weapon, src/weapon-drops.ts), so fought-over ground keeps its history.
// No gore: bodies and kit only.
export const settledRules = {
  // Settled bodies per map; the oldest goes when a new one arrives.
  max: 64,
  // Dropped helmets per map, in one merged mesh.
  kit: 48,
  // Share of settled bodies that also leave a piece of kit beside them.
  kitShare: 0.35,
};

export type BonePose = { position: pc.Vec3; rotation: pc.Quat };
// World matrices for a kit's three stand-in pieces, laid face down where the
// ragdoll came to rest, head the way its spine points. The stand-in's torso
// piece carries the rifle and arms as held at the bake, so a body on its
// back would point the rifle at the sky: face down, the rifle and arms lie
// under it. The torso piece's origin is the body joint at the hips, and each
// leg piece hangs from its hip joint down its -y; here the legs trail behind,
// a little apart. `ground` is the terrain height under the pelvis.
export function settledPieces(pelvis: BonePose, torso: BonePose, ground: number, splay = 0.12) {
  const spine = torso.rotation.transformVector(pc.Vec3.UP, new pc.Vec3());
  spine.y = 0;
  if (spine.lengthSq() < 1e-4) torso.rotation.transformVector(pc.Vec3.FORWARD, spine).y = 0;
  if (spine.lengthSq() < 1e-4) spine.set(0, 0, -1);
  spine.normalize();
  // Columns: x across the back, y along the spine, z up (the chest faces down).
  const basis = (y: pc.Vec3, at: pc.Vec3) => {
    const z = pc.Vec3.UP,
      x = new pc.Vec3().cross(y, z).normalize();
    const m = new pc.Mat4();
    const d = m.data;
    d[0] = x.x;
    d[1] = x.y;
    d[2] = x.z;
    d[4] = y.x;
    d[5] = y.y;
    d[6] = y.z;
    d[8] = z.x;
    d[9] = z.y;
    d[10] = z.z;
    d[12] = at.x;
    d[13] = at.y;
    d[14] = at.z;
    return m;
  };
  const origin = new pc.Vec3(pelvis.position.x, ground + 0.13, pelvis.position.z);
  const torsoMatrix = basis(spine, origin);
  const across = new pc.Vec3().cross(spine, pc.Vec3.UP).normalize();
  const legs = [-1, 1].map((side) => {
    // The leg hangs down its -y: point that back along the body, splayed out.
    const back = spine
      .clone()
      .mulScalar(-1)
      .add(across.clone().mulScalar(side * splay))
      .normalize();
    return basis(back.mulScalar(-1), origin.clone().add(across.clone().mulScalar(side * 0.1)));
  }) as [pc.Mat4, pc.Mat4];
  return { torso: torsoMatrix, left: legs[0], right: legs[1] };
}

export type DroppedKit = { kind: "helmet"; x: number; y: number; z: number; yaw: number; tint: string };
const hash = (n: number) => {
  const s = Math.sin(n * 91.345 + 4.17) * 43758.5453;
  return s - Math.floor(s);
};
// Whether a body (by a seed such as its soldier id and death tick) leaves
// its helmet beside it, and where: rolled off 0.5-1 m from the body.
export function droppedKitFor(seed: number, at: { x: number; y: number; z: number }, helmet: string, always = false): DroppedKit | null {
  if (!always && hash(seed) >= settledRules.kitShare) return null;
  const angle = hash(seed + 1) * Math.PI * 2,
    reach = 0.5 + hash(seed + 2) * 0.5;
  return {
    kind: "helmet",
    x: at.x + Math.sin(angle) * reach,
    y: at.y,
    z: at.z - Math.cos(angle) * reach,
    yaw: hash(seed + 4) * Math.PI * 2,
    tint: helmet,
  };
}

// Boxes for the dropped kit's merged mesh. `ground` gives the terrain height.
export function droppedKitBoxes(items: DroppedKit[], ground: (x: number, z: number) => number): BackdropBox[] {
  const boxes: BackdropBox[] = [];
  for (const item of items) {
    const y = ground(item.x, item.z);
    // Upturned or on its side: a squat dome with a brim.
    boxes.push({ x: item.x, y: y + 0.01, z: item.z, w: 0.3, h: 0.13, d: 0.32, yaw: item.yaw, color: item.tint, shape: "crown" });
    boxes.push({ x: item.x, y: y + 0.005, z: item.z, w: 0.36, h: 0.02, d: 0.38, yaw: item.yaw, color: item.tint });
  }
  return boxes;
}
