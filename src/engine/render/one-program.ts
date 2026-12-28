import * as pc from "playcanvas";

// The engine keeps a shader for every set of options a material can have. Two
// sets often write the same program: one of six on Spring Offensive (17 of
// 96). Each was compiled on its own, which a first visit waits for, and each
// change from one to its twin in the battle was a change of program.

type Definition = { vshader: string; fshader: string; attributes: object };
type Written = pc.Shader & { definition: Definition };
type Library = { _device: pc.GraphicsDevice; processedCache: Map<string, pc.Shader>; getProgram(...args: unknown[]): pc.Shader | null };
type Device = { shaders: pc.Shader[]; createShaderImpl(shader: pc.Shader): object };

// Set for a mesh with tangents, and by now read by nothing: the engine has
// worked its conditions out.
const unread = /^[ \t]*#define LIT_TANGENTS[ \t]*\n/m;

const same = (a: Definition, b: Definition) =>
  a.fshader === b.fshader && a.vshader === b.vshader && JSON.stringify(a.attributes) === JSON.stringify(b.attributes);

const installed = new WeakSet<object>();

/** Gives materials whose shaders come out the same one program between them. */
export function installOneProgram(library = pc.ProgramLibrary.prototype as object) {
  if (installed.has(library)) return;
  installed.add(library);
  const internals = library as Library,
    { getProgram } = internals,
    // Only the library's own: another's owner may destroy it.
    kept = new WeakSet<pc.Shader>();
  internals.getProgram = function (...args) {
    const device = this._device as unknown as Device,
      create = device.createShaderImpl;
    let twin: pc.Shader | undefined;
    device.createShaderImpl = function (shader) {
      const { definition } = shader as Written;
      definition.fshader = definition.fshader.replace(unread, "");
      twin = this.shaders.find((s) => kept.has(s) && same((s as Written).definition, definition));
      if (twin) return {};
      kept.add(shader);
      return create.call(this, shader);
    };
    try {
      const shader = getProgram.apply(this, args);
      if (!twin || !shader) return shader;
      device.shaders.splice(device.shaders.indexOf(shader), 1);
      for (const [key, held] of this.processedCache) if (held === shader) this.processedCache.set(key, twin);
      return twin;
    } finally {
      device.createShaderImpl = create;
    }
  };
}

/** What the engine writes at the head of every program and nothing reads. */
const unreadCaps = ["CAPS_MULTI_DRAW", "CAPS_DUAL_SOURCE_BLENDING"];

/** Leaves out what only names the graphics card, so a program made ahead (src/programs-ahead.ts) is the same on all of them. */
export function writeAlikeOnEveryCard(device: pc.GraphicsDevice) {
  const { capsDefines } = device as unknown as { capsDefines: Map<string, string> };
  for (const name of unreadCaps) capsDefines.delete(name);
}
