import { describe, expect, it } from "vitest";
import { isBasicChip } from "../src/graphics-chips";
import { chipName } from "./chip-name";

const d3d = (vendor: string, name: string) => `ANGLE (${vendor}, ${name} Direct3D11 vs_5_0 ps_5_0, D3D11)`;
// What browsers give, and what is kept of it.
const chips: [string, string][] = [
  [d3d("NVIDIA", "NVIDIA GeForce RTX 4060 (0x00002882)"), "NVIDIA GeForce RTX 4060"],
  ["ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11-27.20.100.8681)", "Intel(R) UHD Graphics 620"],
  ["ANGLE (Intel(R) HD Graphics 530 Direct3D11 vs_5_0 ps_5_0)", "Intel(R) HD Graphics 530"],
  [d3d("AMD", "AMD Radeon (TM) Graphics (0x000015E7)"), "AMD Radeon (TM) Graphics (0x000015E7)"],
  [d3d("AMD", "AMD RadeonT 680M (0x00001681)"), "AMD RadeonT 680M"],
  [d3d("Intel", "Intel(R) Graphics (0x0000A7AB)"), "Intel(R) Graphics (0x0000A7AB)"],
  [d3d("Intel", "Intel(R) Iris(R) Xe Graphics (0x00009A49)"), "Intel(R) Iris(R) Xe Graphics (0x00009A49)"],
  ["ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)", "Apple M3"],
  ["ANGLE (Apple, Apple M3, OpenGL 4.1)", "Apple M3"],
  ["ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6 (Core Profile) Mesa 23.2.1)", "Intel(R) UHD Graphics 620"],
  ["ANGLE (NVIDIA Corporation, NVIDIA GeForce GTX 1080/PCIe/SSE2, OpenGL 4.5.0 NVIDIA 460.91.03)", "NVIDIA GeForce GTX 1080"],
  ["NVIDIA GeForce GTX 980, or similar", "NVIDIA GeForce GTX 980"],
  ["ANGLE (NVIDIA, Vulkan 1.3.242 (NVIDIA NVIDIA GeForce RTX 3060 (0x00002504)), NVIDIA-530.41.3.0)", "NVIDIA GeForce RTX 3060"],
  ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)", "SwiftShader Device (0x0000C0DE)"],
  ["ANGLE (Samsung Electronics Co. Ltd., ANGLE ((Samsung Xclipse 950) on Vulkan 1.3.304), OpenGL ES 3.2)", "Samsung Xclipse 950"],
  ["ANGLE (ARM, Mali-G615 MC6, OpenGL ES 3.2)", "Mali-G615 MC6"],
  ["ANGLE (Qualcomm, Adreno (TM) 650, OpenGL ES 3.2)", "Adreno (TM) 650"],
  ["AMD Radeon RX 580 (radeonsi, polaris10, LLVM 15.0.7, DRM 3.49, 6.2.0-39)", "AMD Radeon RX 580"],
  ["AMD Radeon Pro 5300M OpenGL Engine", "AMD Radeon Pro 5300M"],
  ["llvmpipe (LLVM 12.0.0, 256 bits)", "llvmpipe"],
  ["Apple GPU", "Apple GPU"],
  ["Brave", "Brave"],
  ["", ""],
];

describe("what is kept of a graphics chip", () => {
  it.each(chips)("%s", (whole, kept) => {
    expect(chipName(whole)).toBe(kept);
    // Rows are shortened when written and again when read.
    expect(chipName(kept)).toBe(kept);
    // And it can still be told whether it is a slow one.
    expect(isBasicChip(kept)).toBe(isBasicChip(whole));
  });
  it("copes with anything", () => {
    for (const text of ["(((", "ANGLE ()", "ANGLE (,,)", ")(", "x".repeat(160), "(".repeat(160), "ANGLE (" + "(a,".repeat(50) + ")"])
      expect(chipName(text).length).toBeLessThanOrEqual(80);
  });
});
