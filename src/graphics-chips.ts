// Which graphics chips are too basic for a full battle: the ones built into
// ordinary laptops, and a browser with no graphics chip to draw with at all.
// The names are what browsers give, such as "ANGLE (Intel, Intel(R) UHD
// Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)". What real
// battles ran at (field reports to 2026-12-28, Spring Offensive, 40 a side):
// UHD 620 20 FPS, Raptor Lake laptops (0xA7AB) 28, Ryzen 5000 (0x164C) 30;
// but UHD 770 in desktops 47, Ryzen 7040 (0x15BF) 50.
//
// Only names known to be slow count. Anything new, unheard of or hidden is
// left to be measured in its first battle (src/graphics-quality.ts).

const basic = [
  // Intel before Arc, but not the desktop chips of UHD 710 to 770, nor the Iris Xe MAX cards.
  /Intel.*\b(HD Graphics|UHD Graphics(?! P?7\d\d)|GMA\b|Iris\b(?!.*\bMAX\b))/i,
  // Raptor Lake laptops and Alder Lake-N, which say only "Intel(R) Graphics", as faster and newer chips do.
  /Intel.*\(0x0000(A7A[0-9A-F]|46D[0-9A-F])\)/i,
  // AMD's built-in ones up to Vega, by name, and those that say only "AMD Radeon(TM) Graphics", by number.
  /Radeon(\(TM\))? (R[2-7] Graphics|(RX )?Vega (3|6|7|8|9|10|11)\b)/i,
  /AMD.*\(0x0000(15D8|15DD|15E7|1636|1638|164C|1506|164E)\)/i,
  // Chromebooks, small tablets and phones, but the dearer phones of 2022 and later.
  // The full picture at Low was too much for those of cheaper phones.
  /\bMali-(?!G7[12]\d)|\bPowerVR\b|\bAdreno(\s*\(TM\))? ([1-6]\d\d|7[0-2]\d)\b/i,
  // No chip: the processor draws every pixel.
  /SwiftShader|llvmpipe|softpipe|Microsoft Basic Render/i,
];

// Safari calls the chip of every Mac "Apple GPU", also where it is an Intel one
// that High is far too much for. Only Apple's own chips read pictures packed as ASTC, and every one of them does, the
// iPhone's too. The youngest Intel Mac is from 2020, and nearly all are laptops.
const applesOwn = "WEBGL_compressed_texture_astc";
const hiddenIntel = (name: string, extensions: readonly string[]) =>
  name === "Apple GPU" && extensions.length > 0 && !extensions.includes(applesOwn);

/** `extensions`: what its WebGL offers. */
export const isBasicChip = (name: string, extensions: readonly string[] = []) =>
  basic.some((pattern) => pattern.test(name)) || hiddenIntel(name, extensions);
