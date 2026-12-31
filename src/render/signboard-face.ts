// The painted face of a trench signboard: its name and the way it points.
import * as pc from "playcanvas";
import type { signboards } from "../trench-dressing";

export function signFace(device: pc.GraphicsDevice, sign: ReturnType<typeof signboards>[number]) {
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d");
  if (!ctx) return;
  canvas.width = 256;
  canvas.height = 96;
  ctx.fillStyle = "#6f5c40";
  ctx.fillRect(0, 0, 256, 96);
  for (let y = 6; y < 96; y += 11) {
    ctx.fillStyle = y % 2 ? "#64533a" : "#7a6747";
    ctx.fillRect(0, y, 256, 2);
  }
  ctx.fillStyle = "#1c1915";
  ctx.textAlign = "center";
  const [name, direction] = sign.text.split("\n");
  ctx.font = "bold 30px Georgia, serif";
  ctx.fillText(name, 128, 40, 236);
  ctx.font = "bold 34px Georgia, serif";
  ctx.fillText(direction, 128, 82);
  const texture = new pc.Texture(device, {
    width: 256,
    height: 96,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true,
    minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
    magFilter: pc.FILTER_LINEAR,
    addressU: pc.ADDRESS_CLAMP_TO_EDGE,
    addressV: pc.ADDRESS_CLAMP_TO_EDGE,
  });
  texture.setSource(canvas);
  texture.srgb = true;
  const material = new pc.StandardMaterial();
  material.diffuseMap = texture;
  material.gloss = 0.1;
  material.update();
  // A quad facing into the trench, wound counter-clockwise for its reader,
  // whose right hand points along (0, 0, -facing).
  const right = -sign.facing,
    quad = new pc.Mesh(device),
    corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
  quad.setPositions(corners.flatMap(([u, v]) => [sign.x + sign.facing * 0.01, sign.y + v * 0.19, sign.z + u * right * 0.5]));
  quad.setNormals(corners.flatMap(() => [sign.facing, 0, 0]));
  // The canvas uploads with its top row at v = 0.
  quad.setUvs(
    0,
    corners.flatMap(([u, v]) => [(u + 1) / 2, (1 - v) / 2]),
  );
  quad.setIndices([0, 1, 2, 0, 2, 3]);
  quad.update(pc.PRIMITIVE_TRIANGLES);
  return { quad, material };
}
