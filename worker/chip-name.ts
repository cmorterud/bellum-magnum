// What is kept of a graphics chip: the name of its model. Browsers give more,
// such as "ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 (0x00002882) Direct3D11
// vs_5_0 ps_5_0, D3D11)". They give no serial number, but a driver and its
// version tell players with the same chip apart, and nothing here needs that
// (Cody, 2026-12-30). The browser itself still judges by the whole text
// (src/graphics-chips.ts).

/** Parts between commas, but not commas inside parentheses. */
const parts = (text: string) => text.match(/(?:\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)|[^,])+/g)?.map((part) => part.trim()) ?? [];

/**
 * The model's name. Its number, the same on every chip of the model, stays only
 * where the name says no model: "AMD Radeon (TM) Graphics (0x000015E7)" is slow,
 * and others called the same are not. A name already short comes back as it is.
 */
export function chipName(text: string): string {
  const number = /\(0x[0-9a-f]{1,8}\)/i.exec(text)?.[0];
  const angle = /^ANGLE \((.*)\)$/.exec(text.trim())?.[1];
  const inside = angle === undefined ? [text] : parts(angle);
  let name = inside[1] ?? inside[0] ?? "";
  name = name
    .replace(/^ANGLE Metal Renderer:\s*/, "")
    // "Vulkan 1.3.242 (NVIDIA NVIDIA GeForce RTX 3060 (0x00002504))" and "ANGLE ((Samsung Xclipse 950) on Vulkan 1.3.304)".
    .replace(/^Vulkan [\d.]+ \((.*)\)$/, "$1")
    .replace(/^ANGLE \(\((.*?)\) on .*$/, "$1")
    .replace(/\s*(\bDirect3D|\/PCIe|\/SSE2|\bOpenGL\b|, or similar).*$/, "")
    .replace(/^Mesa (DRI )?/, "")
    // Every bracket but (R), (TM) and (C): numbers, drivers, versions.
    .replace(/\s*\((?!(?:R|TM|C)\))(?:[^()]|\([^()]*\))*\)?/gi, "")
    .replace(/^(\S+) \1\b/, "$1")
    .trim()
    .slice(0, 80);
  return number && name && !/\d/.test(name) ? `${name} ${number}` : name;
}
