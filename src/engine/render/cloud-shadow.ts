// Ground shade: a diffuse-chunk snippet for the earth material, which
// multiplies the ground's albedo by it.
export const cloudShadowGLSL = `
uniform sampler2D cloud_map;
// xy: offset of the cloud sheet in tiles; z: 1 / tile size; w: strength.
uniform vec4 cloud_shadow;
// xz: horizontal shift per metre of height along the sun's ray; y: sheet height.
uniform vec3 cloud_sun;
float cloudShade() {
  if (cloud_shadow.w <= 0.0) return 1.0;
  vec2 at = vPositionW.xz + cloud_sun.xz * (cloud_sun.y - vPositionW.y);
  return 1.0 - cloud_shadow.w * texture2D(cloud_map, at * cloud_shadow.z + cloud_shadow.xy).a;
}
`;

export const cloudShadowWGSL = `
var cloud_map: texture_2d<f32>;
var cloud_mapSampler: sampler;
uniform cloud_shadow: vec4f;
uniform cloud_sun: vec3f;
@diagnostic(off, derivative_uniformity)
fn cloudShade() -> f32 {
  if (uniform.cloud_shadow.w <= 0.0) { return 1.0; }
  let at = vPositionW.xz + uniform.cloud_sun.xz * (uniform.cloud_sun.y - vPositionW.y);
  return 1.0 - uniform.cloud_shadow.w * textureSample(cloud_map, cloud_mapSampler, at * uniform.cloud_shadow.z + uniform.cloud_shadow.xy).a;
}
`;
