import * as pc from "playcanvas";

type ChunkMap = { get(name: string): string | undefined; set(name: string, code: string): void };

// The device's own table of shader chunks. The engine fills it once the app
// exists: it is empty before.
export function deviceChunks(device: pc.GraphicsDevice): ChunkMap | undefined {
  const all = (pc as unknown as { ShaderChunks?: { get(device: pc.GraphicsDevice, language: string): ChunkMap } }).ShaderChunks;
  return all?.get(device, pc.SHADERLANGUAGE_GLSL);
}

// Replaces one of a material's chunks.
export function setMaterialChunk(material: pc.Material, name: string, chunk: string) {
  material.getShaderChunks(pc.SHADERLANGUAGE_GLSL).set(name, chunk);
}
