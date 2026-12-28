import type * as pc from "playcanvas";

// When the scene's lighting changes, the engine has every material in view work
// its shaders out again and counts the scene one version on, but does not note
// that version on the materials. So the first piece of scenery added later (a
// house a shell hit) made its material do it all once more. On Spring Offensive
// one material has 6,269 pieces, which took 16 ms of a frame in the battle.

type Dated = pc.Material & { _shaderVersion: number; useLighting?: boolean; emitter?: { lighting?: boolean } };
type Renderer = { updateShaders(drawn: pc.MeshInstance[], onlyLit: boolean): void };

/** Dates a material's shaders when the engine renews them. */
export function installShaderVersions(renderer: object, scene: pc.Scene) {
  const internals = renderer as Renderer,
    { updateShaders } = internals;
  internals.updateShaders = function (drawn, onlyLit) {
    updateShaders.call(this, drawn, onlyLit);
    // The version the scene is about to have.
    const version = (scene as unknown as { _shaderVersion: number })._shaderVersion + 1;
    for (const { material } of drawn as { material?: Dated | null }[]) {
      // The engine leaves these as they are when only lights changed.
      if (!material || (onlyLit && (!material.useLighting || (material.emitter && !material.emitter.lighting)))) continue;
      material._shaderVersion = version;
    }
  };
}
