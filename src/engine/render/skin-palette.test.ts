import { it, expect } from "vitest";
import * as pc from "playcanvas";
import { updatePaletteChanged } from "./skin-palette";

// The engine's own copy: every bone, every time.
function fullCopy(bones: pc.GraphNode[]) {
  const mp = new Float32Array(bones.length * 12);
  bones.forEach((bone, i) => {
    const pe = bone.getWorldTransform().data;
    mp.set([pe[0], pe[4], pe[8], pe[12], pe[1], pe[5], pe[9], pe[13], pe[2], pe[6], pe[10], pe[14]], i * 12);
  });
  return mp;
}

it("keeps a skin palette equal to a full copy while copying only moved bones", () => {
  const root = new pc.GraphNode("root");
  const bones: pc.GraphNode[] = [];
  for (let i = 0; i < 6; i++) {
    const parent = i % 2 ? bones[i - 1] : root;
    const bone = new pc.GraphNode(`bone ${i}`);
    parent.addChild(bone);
    bone.setLocalPosition(i, 0.5 * i, -i);
    bones.push(bone);
  }
  let uploads = 0;
  const skin = {
    bones: bones as unknown as { _aabbVer: number; getWorldTransform(): pc.Mat4 }[],
    matrixPalette: new Float32Array(bones.length * 12),
    device: {} as pc.GraphicsDevice,
    uploadBones: () => uploads++,
  };
  updatePaletteChanged(skin);
  expect(skin.matrixPalette).toEqual(fullCopy(bones));
  expect(uploads).toBe(1);

  // Nothing moved: no copy needed and no upload.
  updatePaletteChanged(skin);
  expect(uploads).toBe(1);

  // A parent moves (its child follows), another bone turns, the root moves.
  const moves = [
    () => bones[0].setLocalPosition(3, 2, 1),
    () => bones[5].setLocalEulerAngles(10, 20, 30),
    () => root.setPosition(5, 0, -2),
    () => {
      bones[3].setLocalScale(0, 0, 0);
      bones[2].setLocalEulerAngles(0, 90, 0);
    },
  ];
  for (const move of moves) {
    move();
    updatePaletteChanged(skin);
    expect(skin.matrixPalette).toEqual(fullCopy(bones));
  }
  expect(uploads).toBe(1 + moves.length);
});
