import * as pc from "playcanvas";

// Soldier rigs are drawn as dynamic batches: each batch's skin copies every
// part's world matrix into its bone palette and re-uploads it every frame
// it is drawn, the largest single page-thread cost after the scene graph
// (~2 ms a frame on Spring Offensive in a local profile). Most parts have not
// moved since the last copy: soldiers drawn as far stand-ins are left alone,
// and soldiers off screen or far off are posed one frame in two or four.
//
// A node's `_aabbVer` goes up every time its world transform is marked dirty,
// and a clean node only gets a new world transform by being marked dirty
// first. So a bone whose version is the one seen at the last copy has the
// same world matrix, and its palette entry is left as it is. A palette with
// no moved bone is not uploaded again. The palette is the same as before.
type Bone = { _aabbVer: number; getWorldTransform(): pc.Mat4 };
type Palette = {
  bones: Bone[];
  matrixPalette: Float32Array;
  device: pc.GraphicsDevice;
  uploadBones(device: pc.GraphicsDevice): void;
  seen?: Int32Array;
};

export function updatePaletteChanged(skin: Palette) {
  const mp = skin.matrixPalette,
    bones = skin.bones,
    count = bones.length;
  let seen = skin.seen;
  const first = !seen || seen.length !== count;
  if (first) seen = skin.seen = new Int32Array(count);
  let moved = first;
  for (let i = 0; i < count; i++) {
    const bone = bones[i];
    if (!first && seen![i] === bone._aabbVer) continue;
    // Reading the world transform syncs a dirty bone; the version is read
    // after it (syncing does not mark anything dirty).
    const pe = bone.getWorldTransform().data;
    seen![i] = bone._aabbVer;
    moved = true;
    const base = i * 12;
    mp[base] = pe[0];
    mp[base + 1] = pe[4];
    mp[base + 2] = pe[8];
    mp[base + 3] = pe[12];
    mp[base + 4] = pe[1];
    mp[base + 5] = pe[5];
    mp[base + 6] = pe[9];
    mp[base + 7] = pe[13];
    mp[base + 8] = pe[2];
    mp[base + 9] = pe[6];
    mp[base + 10] = pe[10];
    mp[base + 11] = pe[14];
  }
  if (moved) skin.uploadBones(skin.device);
}

let installed = false;
export function installChangedSkinPalette() {
  if (installed) return;
  installed = true;
  const proto = (pc as unknown as { SkinBatchInstance?: { prototype: { updateMatrixPalette(): void } } }).SkinBatchInstance?.prototype;
  if (!proto) return;
  proto.updateMatrixPalette = function updateMatrixPalette(this: Palette) {
    updatePaletteChanged(this);
  };
}
