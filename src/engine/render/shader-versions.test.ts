import * as pc from "playcanvas";
import { expect, it, vi } from "vitest";
import { installShaderVersions } from "./shader-versions";
import { multiDrawDevice } from "./still-casters.fixture";

function drawnLayer(install: boolean) {
  const device = multiDrawDevice(),
    scene = new pc.Scene(device),
    layer = new pc.Layer({ id: pc.LAYERID_WORLD }),
    mesh = pc.Mesh.fromGeometry(device, new pc.BoxGeometry()),
    material = new pc.StandardMaterial(),
    piece = () => new pc.MeshInstance(mesh, material, new pc.Entity()),
    dated = scene as unknown as { _shaderVersion: number },
    renderer = {
      updateShaders(drawn: pc.MeshInstance[], _onlyLit: boolean) {
        for (const { material: m } of drawn) (m as unknown as { clearVariants(): void }).clearVariants();
      },
    };
  mesh.incRefCount();
  if (install) installShaderVersions(renderer, scene);
  const first = piece();
  layer.addMeshInstances([first]);
  // What the engine's beginFrame does once the lighting changed.
  const relight = (onlyLit: boolean) => {
    renderer.updateShaders([first], onlyLit);
    dated._shaderVersion++;
    (layer as unknown as { _shaderVersion: number })._shaderVersion = dated._shaderVersion;
  };
  return { material, relight, join: () => layer.addMeshInstances([piece()]) };
}

it.each([true, false])("a piece that joins after the light changed renews its material's shaders: not when dated (%s)", (install) => {
  const { material, relight, join } = drawnLayer(install);
  relight(false);
  const renewed = vi.spyOn(material as unknown as { clearVariants(): void }, "clearVariants");
  join();
  expect(renewed).toHaveBeenCalledTimes(install ? 0 : 1);
});

it("leaves a material the engine passed over to be renewed when it is next used", () => {
  const { material, relight, join } = drawnLayer(true);
  material.useLighting = false;
  relight(true);
  const renewed = vi.spyOn(material as unknown as { clearVariants(): void }, "clearVariants");
  join();
  expect(renewed).toHaveBeenCalledTimes(1);
});
