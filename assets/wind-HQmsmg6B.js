import{Ot as e}from"./destruction-DZS17OwK.js";function t(t){let n=e[t.id]?.wind??{strength:.3,gust:.2,toward:90},r=n.toward*Math.PI/180;return t.fort?{dir:{x:Math.sin(r),z:Math.cos(r)},strength:0,gust:0}:{dir:{x:Math.sin(r),z:Math.cos(r)},strength:n.strength,gust:n.gust}}function n(e,t,n,r){let i=n*e.dir.x+r*e.dir.z,a=.78+.22*Math.sin(t*.53-i*.07),o=(.5+.5*Math.sin(t*.31-i*.045))**4,s=.6+.4*Math.sin(t*.13+1.7);return e.strength*a+e.gust*o*s}var r=e=>.15+2.2*e,i=(e,t,n)=>{let r=Math.sin(e*12.9898+t*78.233+n*37.719)*43758.5453;return(r-Math.floor(r))*Math.PI*2};function a(e,t){let n=new Float32Array(e.length/3*4);for(let r=0,a=0;r<e.length;r+=3,a+=4){let o=Math.max(0,Math.min(1,e[r+1]));n[a]=o*o,n[a+1]=t*o,n[a+2]=i(e[r],e[r+1],e[r+2])}return n}function o(e,t,n){let r=new Float32Array(e.length/3*4);for(let a=0,o=0;a<e.length;a+=3,o+=4){let s=Math.max(0,Math.min(1,e[a+1]+.5));r[o]=t+(1-t)*s*s,r[o+1]=n*s,r[o+2]=i(e[a],e[a+1],e[a+2])}return r}function s(e,t){let n=new Float32Array(e.length/3*4);for(let r=0,i=0;r<e.length;r+=3,i+=4){let a=Math.max(0,Math.min(1,e[r]/t));n[i]=a**1.3,n[i+1]=a,n[i+2]=a*7.5}return n}var c={tree:{bend:.34,flutter:.05,cloth:0},crown:{bend:.3,flutter:.07,cloth:0},scrub:{bend:.14,flutter:.04,cloth:0},grass:{bend:.16,flutter:.025,cloth:0},flag:{bend:.13,flutter:.05,cloth:1}},l=(e,t=34)=>e.strength<=0?t:Math.max(12,Math.min(60,58-62*e.strength)),u=`
#ifdef PIXELSNAP
uniform vec4 screen_size;
#endif
#ifdef SCREENSPACE
uniform float projectionFlipY;
#endif
attribute vec4 wind_sway;
uniform vec4 wind_state;
uniform vec4 wind_gust;
uniform vec3 wind_amp;

float windStrength(vec2 p) {
  float along = dot(p, wind_state.xy);
  float t = wind_state.z;
  float swell = 0.78 + 0.22 * sin(t * 0.53 - along * 0.07);
  float front = pow(0.5 + 0.5 * sin(t * 0.31 - along * 0.045), 4.0);
  float season = 0.6 + 0.4 * sin(t * 0.13 + 1.7);
  return wind_state.w * swell + wind_gust.x * front * season;
}
vec3 windOffset(vec3 posW, mat4 modelMatrix) {
  float s = windStrength(posW.xz);
  float t = wind_state.z;
  vec2 dir = wind_state.xy;
  // Sway about the lean: slower for big weights (a crown) than small (a tuft).
  float sway = sin(t * (1.9 - 0.6 * wind_sway.x) + wind_sway.z * 0.35 + dot(posW.xz, vec2(0.21, 0.17)));
  float flutter = sin(t * 7.3 + wind_sway.z) * wind_sway.y;
  if (wind_amp.z > 0.5) {
    // Cloth: a wave runs out toward the fly end across the cloth's face.
    vec3 face = normalize(modelMatrix[2].xyz);
    float wave = sin(t * (3.0 + 4.0 * s) - wind_sway.z + 0.4 * sway);
    return face * wind_sway.x * wind_amp.x * (0.35 + s) * wave + vec3(0.0, flutter * wind_amp.y * s, 0.0);
  }
  float bend = wind_sway.x * wind_amp.x * s * (0.75 + 0.35 * sway);
  vec3 offset = vec3(dir.x, 0.0, dir.y) * bend;
  // Leaves flick across the wind and a little up and down.
  offset += vec3(-dir.y, 0.6, dir.x) * flutter * wind_amp.y * (0.25 + s);
  // Bending drops the tip a touch, so a crown leans rather than stretches.
  offset.y -= bend * bend * 0.6 * wind_sway.x;
  return offset;
}
vec4 evalWorldPosition(vec3 vertexPosition, mat4 modelMatrix) {
  vec3 localPos = getLocalPosition(vertexPosition);
  #ifdef NINESLICED
    localPos.xz *= outerScale;
    vec2 positiveUnitOffset = clamp(vertexPosition.xz, vec2(0.0), vec2(1.0));
    vec2 negativeUnitOffset = clamp(-vertexPosition.xz, vec2(0.0), vec2(1.0));
    localPos.xz += (-positiveUnitOffset * innerOffset.xy + negativeUnitOffset * innerOffset.zw) * vertex_texCoord0.xy;
    vTiledUv = (localPos.xz - outerScale + innerOffset.xy) * -0.5 + 1.0;
    localPos.xz *= -0.5;
    localPos = localPos.xzy;
  #endif
  vec4 posW = modelMatrix * vec4(localPos, 1.0);
  posW.xyz += windOffset(posW.xyz, modelMatrix);
  #ifdef SCREENSPACE
    posW.zw = vec2(0.0, 1.0);
  #endif
  return posW;
}
vec4 getPosition() {
  dModelMatrix = getModelMatrix();
  vec4 posW = evalWorldPosition(vertex_position.xyz, dModelMatrix);
  dPositionW = posW.xyz;
  vec4 screenPos;
  #ifdef UV1LAYOUT
    screenPos = vec4(vertex_texCoord1.xy * 2.0 - 1.0, 0.5, 1);
  #else
    #ifdef SCREENSPACE
      screenPos = posW;
      screenPos.y *= projectionFlipY;
    #else
      screenPos = matrix_viewProjection * posW;
    #endif
    #ifdef PIXELSNAP
      screenPos.xy = (screenPos.xy * 0.5) + 0.5;
      screenPos.xy *= screen_size.xy;
      screenPos.xy = floor(screenPos.xy);
      screenPos.xy *= screen_size.zw;
      screenPos.xy = (screenPos.xy * 2.0) - 1.0;
    #endif
  #endif
  return screenPos;
}
vec3 getWorldPosition() {
  return dPositionW;
}
`;export{t as a,c,l as i,n as l,s as n,i as o,r,a as s,o as t,u};