import * as pc from "playcanvas";

// The game's shader chunks exist twice: GLSL for WebGL 2 and WGSL for WebGPU
// (src/engine/render/gpu-api.ts). Each technique keeps its two versions side
// by side, so a change to one is seen next to the other.

export interface ChunkPair {
  glsl: string;
  wgsl: string;
}
type ChunkMap = { get(name: string): string | undefined; set(name: string, code: string): void };

// The device's own chunks, in the language its shaders are built from.
export function deviceChunks(device: pc.GraphicsDevice): { map: ChunkMap; language: keyof ChunkPair } | undefined {
  const all = (pc as unknown as { ShaderChunks?: { get(device: pc.GraphicsDevice, language: string): ChunkMap } }).ShaderChunks;
  if (!all) return undefined;
  return device.isWebGPU
    ? { map: all.get(device, pc.SHADERLANGUAGE_WGSL), language: "wgsl" }
    : { map: all.get(device, pc.SHADERLANGUAGE_GLSL), language: "glsl" };
}

// Replaces one of a material's chunks in both languages: the engine builds a
// WebGPU shader from WGSL only when a material with GLSL chunks has WGSL ones too.
export function setMaterialChunk(material: pc.Material, name: string, chunk: ChunkPair) {
  material.getShaderChunks(pc.SHADERLANGUAGE_GLSL).set(name, chunk.glsl);
  material.getShaderChunks(pc.SHADERLANGUAGE_WGSL).set(name, chunk.wgsl);
}
