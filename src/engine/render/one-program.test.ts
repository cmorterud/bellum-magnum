import * as pc from "playcanvas";
import { expect, it } from "vitest";
import { installOneProgram, writeAlikeOnEveryCard } from "./one-program";

type Library = {
  register(name: string, generator: object): void;
  getProgram(name: string, options: object, processing: object): pc.Shader;
  clearCache(): void;
};

function library(install: boolean) {
  class Own extends pc.ProgramLibrary {}
  if (install) installOneProgram(Own.prototype);
  const device = new pc.NullGraphicsDevice(),
    own = new (Own as unknown as new (device: pc.GraphicsDevice, material: object) => Library)(device, {});
  own.register("test", {
    generateKey: (o: object) => JSON.stringify(o),
    createShaderDefinition: (_: unknown, o: { color: string; tangents?: boolean; uv?: boolean }) => ({
      vshader: "void main() {}",
      fshader: `${o.tangents ? "#define LIT_TANGENTS\n" : ""}void main() { color = ${o.color}; }`,
      attributes: o.uv ? { uv: pc.SEMANTIC_TEXCOORD0 } : {},
      shaderLanguage: pc.SHADERLANGUAGE_GLSL,
    }),
  });
  const ask = (o: object) => own.getProgram("test", o, { generateKey: () => "" });
  return { device: device as unknown as { shaders: pc.Shader[] }, own, ask };
}

it.each([true, false])("options that write the same program share it when installed (%s)", (install) => {
  const { device, ask } = library(install),
    red = ask({ color: "red" });
  expect(ask({ color: "red", note: 1 }) === red).toBe(install);
  expect(ask({ color: "red", tangents: true }) === red).toBe(install);
  expect(device.shaders).toHaveLength(install ? 1 : 3);
});

it("keeps programs that differ apart, and finds a shared one again", () => {
  const { device, ask } = library(true),
    red = ask({ color: "red" });
  expect(ask({ color: "blue" })).not.toBe(red);
  expect(ask({ color: "red", uv: true })).not.toBe(red);
  for (let i = 0; i < 2; i++) expect(ask({ color: "red", note: 1 })).toBe(red);
  expect(device.shaders).toHaveLength(3);
});

it("makes a program anew once the shared one is gone", () => {
  const { device, own, ask } = library(true),
    red = ask({ color: "red" });
  ask({ color: "red", note: 1 });
  own.clearCache();
  expect(device.shaders).toHaveLength(0);
  expect(ask({ color: "red", note: 1 })).not.toBe(red);
  expect(device.shaders).toHaveLength(1);
});

it("keeps the graphics card's name for what no program reads out of all of them", () => {
  const device = new pc.NullGraphicsDevice() as unknown as pc.GraphicsDevice & { capsDefines: Map<string, string> };
  for (const name of ["CAPS_TEXTURE_FLOAT_RENDERABLE", "CAPS_MULTI_DRAW", "CAPS_DUAL_SOURCE_BLENDING"]) device.capsDefines.set(name, "");
  writeAlikeOnEveryCard(device);
  expect(device.capsDefines.has("CAPS_TEXTURE_FLOAT_RENDERABLE")).toBe(true);
  expect(device.capsDefines.has("CAPS_MULTI_DRAW")).toBe(false);
  expect(device.capsDefines.has("CAPS_DUAL_SOURCE_BLENDING")).toBe(false);
});
