import * as pc from "playcanvas";
import { deviceChunks } from "./shader-chunks";
import { smokeVeilGLSL } from "./smoke-veil";

// Screen-space ambient occlusion works from the depth of neighbouring pixels.
// Past a few dozen metres a pixel spans more than the occlusion radius
// (1.4 m), so the neighbours are a fence post, the ground 50 m behind it and
// the sky: the "occlusion" there is noise. It speckled and haloed every far
// post, wire picket, ruin and soldier, and crawled as the view moved: much of
// the grain on distant detail. Real contact shadow at that range is smaller
// than a pixel anyway.
//
// So the occlusion fades out with distance. Up close (trench walls, soldiers,
// dugouts) it is untouched; the shader gains one smoothstep.
//
// Smoke hides the shadows behind it as it hides the rest (smoke-veil.ts).
//
// Past the end of the fade the answer is always "no occlusion", so the shader
// stops before working it out: on an open field that is most of the screen.
// (The two blurs after it run everywhere: at an edge between near and far they
// carry a little of the near side across, and stopping them changed the picture.)
export const ssaoFade = { start: 30, end: 60 };

const target = "ao = pow(ao, uPower);",
  main = "void main()",
  costly = "vec3 normal = computeViewSpaceNormal(origin, uv);";

// The engine's occlusion shader with the distance fade, or undefined when the
// engine's source no longer has the line it hooks onto.
export function fadedSsaoSource(source: string, fade = ssaoFade) {
  if (!source.includes(target) || !source.includes("highp vec3 origin") || !source.includes(costly) || !source.includes(main))
    return undefined;
  const [start, end] = [fade.start.toFixed(1), fade.end.toFixed(1)];
  return source
    .replace(main, `${smokeVeilGLSL}\n${main}`)
    .replace(
      target,
      `${target}\n\t\tao = mix(ao, 1.0, smoothstep(${start}, ${end}, abs(origin.z)));\n\t\tao = mix(ao, 1.0, bmVeil(origin).x);`,
    )
    .replace(costly, `if (abs(origin.z) >= ${end}) {\n\t\t\tgl_FragColor = vec4(1.0);\n\t\t\treturn;\n\t\t}\n\t\t${costly}`);
}

type Utils = {
  addScreenDepthChunkDefines(params: unknown, defines: Map<string, string>): string;
  createShader(device: pc.GraphicsDevice, options: object): pc.Shader;
};

// Swaps the occlusion pass's shader for the faded one. Returns
// whether it did; anything unexpected leaves the engine's shader in place.
export function fadeSsaoPass(pass: { shader: pc.Shader } | null | undefined, device: pc.GraphicsDevice, camera: pc.CameraComponent) {
  const chunks = deviceChunks(device),
    utils = (pc as unknown as { ShaderUtils?: Utils }).ShaderUtils;
  if (!pass || !chunks || !utils) return false;
  const source = chunks.get("ssaoPS"),
    faded = source && fadedSsaoSource(source);
  if (!faded) return false;
  chunks.set("ssaoFadedPS", faded);
  const defines = new Map<string, string>();
  const depthKey = utils.addScreenDepthChunkDefines(camera.shaderParams, defines);
  pass.shader = utils.createShader(device, {
    uniqueName: `SsaoFadedShader${depthKey}`,
    attributes: { aPosition: pc.SEMANTIC_POSITION },
    vertexChunk: "quadVS",
    fragmentChunk: "ssaoFadedPS",
    fragmentDefines: defines,
  });
  return true;
}
