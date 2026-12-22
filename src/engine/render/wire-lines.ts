// Barbed wire, telephone cable and boundary strands are drawn as GL lines,
// which the GPU always rasterises one pixel wide and without anti-aliasing,
// at any distance. A real strand a few millimetres thick covers a fraction of
// a pixel past a few metres, so far belts turned into a dense web of hard
// black pixels that crawled as the view moved: the grain along the horizon.
//
// The strand material now works out how much of its pixel a strand covers
// (apparent thickness in pixels at that distance) and hands it to the GPU as
// alpha-to-coverage. With multisampling (Medium and High) that lights only
// that share of the pixel's samples, so a far strand resolves to a faint
// line instead of a speckle, and nothing is sorted or blended. On Low, which
// has no multisampling, the strands stay as they were.

export const wireRules = {
  // Apparent thickness of a strand with its barbs and twists, metres. Wider
  // than the wire itself so the coils still read as an obstacle at range.
  thickness: 0.03,
  // Share of the pixel a strand never drops below, so a belt never vanishes.
  // A quarter is one sample of four on High.
  floor: 0.25,
};

// Pixels per metre at one metre's distance for a camera with this vertical
// field of view (degrees) drawing into a target this many pixels high.
export function pixelsPerMetre(fovDegrees: number, heightPx: number) {
  return heightPx / (2 * Math.tan((fovDegrees * Math.PI) / 360));
}

// The share of its pixel a strand covers at `distance` metres.
export function wireCoverage(distance: number, fovDegrees: number, heightPx: number, rules = wireRules) {
  const pixels = (rules.thickness * pixelsPerMetre(fovDegrees, heightPx)) / Math.max(distance, 1e-3);
  return Math.min(1, Math.max(rules.floor, pixels));
}

// Fragment chunk replacing the standard opacity: the same sum as wireCoverage.
// wire_view = (eye x, y, z, thickness in pixels at one metre).
export const wireOpacityPS = {
  glsl: `
uniform float material_opacity;
uniform vec4 wire_view;
void getOpacity() {
  float pixels = wire_view.w / max(distance(vPositionW, wire_view.xyz), 0.001);
  dAlpha = material_opacity * clamp(pixels, ${wireRules.floor.toFixed(3)}, 1.0);
}
`,
  wgsl: `
uniform material_opacity: f32;
uniform wire_view: vec4f;
fn getOpacity() {
  let pixels = uniform.wire_view.w / max(distance(vPositionW, uniform.wire_view.xyz), 0.001);
  dAlpha = uniform.material_opacity * clamp(pixels, ${wireRules.floor.toFixed(3)}, 1.0);
}
`,
};
