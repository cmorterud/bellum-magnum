import * as pc from "playcanvas";
import { deviceChunks } from "./shader-chunks";

// Which graphics API draws the game. WebGL 2 is the default; `?gpu=webgpu`
// asks for WebGPU, which costs the page less per draw (tools/graphics-api: on
// an M3, about 0.6 ms a frame less script and 20-40% more frames at the game's
// draw counts, 2026-12-22). Where the browser has no WebGPU the engine falls
// back to WebGL 2 by itself.
export const webGpuWanted = () => typeof location !== "undefined" && new URLSearchParams(location.search).get("gpu") === "webgpu";

// A WebGPU device is only ever made asynchronously, before the renderer.
export async function createWebGpuDevice(canvas: HTMLCanvasElement): Promise<pc.GraphicsDevice> {
  const device = await pc.createGraphicsDevice(canvas, { deviceTypes: [pc.DEVICETYPE_WEBGPU, pc.DEVICETYPE_WEBGL2], antialias: true });
  if (device.isWebGPU) fillMissingNormals();
  return device;
}

// The engine's WebGPU read of the scene's depth, held inside the picture. WebGL
// samples it, clamped to the edge; WebGPU loads it, and a load from outside may
// give zero: something right at the lens. Occlusion looks past the edge, so
// walls near the camera went dark along the top of the screen.
// The quarter texel settles a tie: a half-size pass reads between two rows,
// where WebGL takes the upper one, and WebGPU's rows run the other way.
export function clampedDepthWGSL(engineChunk: string) {
  const line = "let texel: vec2i = vec2i(uv * vec2f(textureSize));";
  if (!engineChunk.includes(line)) return undefined;
  return engineChunk.replace(
    line,
    "let texel: vec2i = clamp(vec2i(uv * vec2f(textureSize) - vec2f(0.0, 0.25)), vec2i(0), vec2i(textureSize) - vec2i(1));",
  );
}

// Once the app has filled the engine's chunk table (it is empty before).
export function installClampedDepth(device: pc.GraphicsDevice) {
  const chunks = device.isWebGPU ? deviceChunks(device)?.map : undefined,
    chunk = clampedDepthWGSL(chunks?.get("screenDepthPS") ?? "");
  if (chunk) chunks!.set("screenDepthPS", chunk);
  return !!chunk;
}

type Streams = {
  vertexCount: number;
  maxVertices: number;
  recreate: boolean;
  vertexStreamsUpdated: boolean;
  vertexStreamDictionary: Record<string, unknown>;
};

// Every lit shader reads a normal. WebGL hands zeros to a mesh without one (an
// effect's quads, a strand of wire); WebGPU refuses to draw it. So such a mesh
// gets the zeros whenever its vertex buffer is made. A mesh that only moves its
// points (rising water, a flag) keeps its buffer, and the normals in it.
let filling = false;
export function fillMissingNormals() {
  if (filling) return;
  filling = true;
  const update = pc.Mesh.prototype.update;
  pc.Mesh.prototype.update = function (this: pc.Mesh, ...args: Parameters<typeof update>) {
    const data = (this as unknown as { _geometryData?: Streams })._geometryData,
      streams = data?.vertexStreamDictionary;
    if (data?.vertexStreamsUpdated && streams?.[pc.SEMANTIC_POSITION] && !streams[pc.SEMANTIC_NORMAL]) {
      const made = !this.vertexBuffer || data.recreate || data.vertexCount > data.maxVertices;
      if (made) this.setNormals(new Float32Array(data.vertexCount * 3));
    }
    return update.apply(this, args);
  };
}
