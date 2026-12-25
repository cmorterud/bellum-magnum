import{n as e}from"./save-store--wbhPlNg.js";import{n as t}from"./map-traits-2aLoDIvS.js";import{r as n}from"./loadouts-aMcjwZu9.js";import{st as r}from"./emplacements-D4l7vo1-.js";import{E as i,g as a,h as o,n as s}from"./sliced-work-RTp1gTsS.js";import{Lt as c,Mn as l,Nn as u,Rt as d,an as f,g as p,h as m,l as h,m as g,s as _,u as v,x as y}from"./soldier-classes-C8RkFNPb.js";import{r as b,u as x}from"./hold-waves-B7vGoxe8.js";import{c as ee,i as te,l as ne,o as re}from"./sky-life-B94KTorE.js";import{v as ie}from"./weather-BjrZElot.js";import{S as ae,_ as oe,a as se,b as ce,d as S,f as le,g as ue,h as de,i as fe,l as pe,m as C,p as me,r as he,s as ge,v as _e,x as et,y as tt}from"./night-CQSMN8Cq.js";import{r as nt}from"./wind-CsCyOtmc.js";import{i as rt,o as it,s as at}from"./flares-CfT2oKyK.js";import{A as ot,E as st,N as ct,R as w,S as lt,a as ut,dt,ft,h as pt,l as mt,lt as ht,n as gt,r as _t,rt as en,t as tn,w as nn,x as rn,z as an}from"./playcanvas-Kz0UWCZx.js";import{t as T}from"./shader-chunks-BkwO3vUC.js";import{K as on,x as E}from"./zeppelin-light-CizrtW1G.js";import{a as sn}from"./raid-ground-BGPpj5Ii.js";var cn={near:14,seam:4};function ln(e,t){e.scope.resolve(`bmShadowNear`).setValue(t?cn.near:-1e3)}var un=`
float _bmShadowPCF3x3(SHADOWMAP_ACCEPT(shadowMap), vec3 shadowCoord, vec3 shadowParams) {
	float z = shadowCoord.z;
	vec2 uv = shadowCoord.xy * shadowParams.x;
	float shadowMapSizeInv = 1.0 / shadowParams.x;
	vec2 base_uv = floor(uv + 0.5);
	float s = (uv.x + 0.5 - base_uv.x);
	float t = (uv.y + 0.5 - base_uv.y);
	base_uv -= vec2(0.5);
	base_uv *= shadowMapSizeInv;
	float sum = 0.0;
	float uw0 = (3.0 - 2.0 * s);
	float uw1 = (1.0 + 2.0 * s);
	float u0 = (2.0 - s) / uw0 - 1.0;
	float u1 = s / uw1 + 1.0;
	float vw0 = (3.0 - 2.0 * t);
	float vw1 = (1.0 + 2.0 * t);
	float v0 = (2.0 - t) / vw0 - 1.0;
	float v1 = t / vw1 + 1.0;
	u0 = u0 * shadowMapSizeInv + base_uv.x;
	v0 = v0 * shadowMapSizeInv + base_uv.y;
	u1 = u1 * shadowMapSizeInv + base_uv.x;
	v1 = v1 * shadowMapSizeInv + base_uv.y;
	sum += uw0 * vw0 * textureShadow(shadowMap, vec3(u0, v0, z));
	sum += uw1 * vw0 * textureShadow(shadowMap, vec3(u1, v0, z));
	sum += uw0 * vw1 * textureShadow(shadowMap, vec3(u0, v1, z));
	sum += uw1 * vw1 * textureShadow(shadowMap, vec3(u1, v1, z));
	sum *= 1.0f / 16.0;
	return sum;
}
`;function dn(e,t=cn){let n=/float getShadowPCF5x5\(SHADOWMAP_ACCEPT\(shadowMap\), vec3 shadowCoord, vec4 shadowParams\) \{\s*return _getShadowPCF5x5\(SHADOWMAP_PASS\(shadowMap\), shadowCoord, shadowParams\.xyz\);\s*\}/;if(!n.test(e))return;let r=t.seam.toFixed(1);return`
uniform float bmShadowNear;
`+un+e.replace(n,`float getShadowPCF5x5(SHADOWMAP_ACCEPT(shadowMap), vec3 shadowCoord, vec4 shadowParams) {
	float bmDepth = 1.0 / gl_FragCoord.w;
	float bmDither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
	if (bmDepth > bmShadowNear + bmDither * ${r}) return _bmShadowPCF3x3(SHADOWMAP_PASS(shadowMap), shadowCoord, shadowParams.xyz);
	return _getShadowPCF5x5(SHADOWMAP_PASS(shadowMap), shadowCoord, shadowParams.xyz);
}`)}function fn(e){let t=T(e),n=t?.get(`shadowPCF5PS`),r=n&&dn(n);return r?(t.set(`shadowPCF5PS`,r),ln(e,!0),!0):!1}var pn={openSeconds:1.4,closeSeconds:.4,baseRiseSeconds:15,baseFallSeconds:90,strength:.55,deadZone:.5,min:.6,max:2.1,sampleCap:4},mn=()=>typeof location>`u`||new URLSearchParams(location.search).get(`adapt`)!==`0`,D=e=>e.toFixed(4),hn=(e=pn)=>`
uniform sampler2D sourceTexture;
uniform highp sampler2D bmEyeBefore;
uniform float bmEyeSeconds;
varying vec2 uv0;
float approach(float from, float to, float seconds) { return to + (from - to) * exp(-bmEyeSeconds / seconds); }
void main() {
  float sum = 0.0;
  float weight = 0.0;
  for (float x = 0.0; x < 8.0; ++x) {
    for (float y = 0.0; y < 8.0; ++y) {
      vec2 uv = (vec2(x, y) + 0.5) / 8.0;
      float w = 1.0 - 0.6 * length(uv - 0.5) * 1.4142;
      vec3 c = texture2DLod(sourceTexture, uv, 0.0).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // A broken pixel must not get into the memory, which would keep it.
      if (!(l >= 0.0)) continue;
      sum += log(clamp(l, 1e-5, ${D(e.sampleCap)})) * w;
      weight += w;
    }
  }
  vec4 before = texelFetch(bmEyeBefore, ivec2(0), 0);
  float lum = weight > 0.0 ? sum / weight : before.r;
  if (!(before.a > 0.5)) {
    gl_FragColor = vec4(lum, 1.0, 0.0, weight > 0.0 ? 1.0 : 0.0);
    return;
  }
  float base = approach(before.r, lum, lum > before.r ? ${D(e.baseRiseSeconds)} : ${D(e.baseFallSeconds)});
  float d = base - lum;
  float beyond = sign(d) * max(0.0, abs(d) - ${D(e.deadZone)});
  float target = clamp(exp(beyond * ${D(e.strength)}), ${D(e.min)}, ${D(e.max)});
  float exposure = approach(before.g, target, target > before.g ? ${D(e.openSeconds)} : ${D(e.closeSeconds)});
  gl_FragColor = vec4(base, exposure, 0.0, 1.0);
}
`,gn=(e,t)=>e.scope.resolve(`bmEyeState`).setValue(t),_n=new WeakMap;function er(e){let t=_n.get(e)??new w(e,{name:`EyeAtRest`,width:1,height:1,format:7,mipmaps:!1,minFilter:0,magFilter:0,levels:[new Uint8Array([255,255,255,255])]});_n.set(e,t),gn(e,t)}var tr=e=>e.isWebGL2&&!!e.textureFloatRenderable,nr=class extends pt{sceneTexture;elapsed=0;targets;source;previous;seconds;index=0;constructor(e,t){super(e),this.sceneTexture=t;let n=T(e),r=ot;n.set(`bmEyePS`,hn()),this.shader=r.createShader(e,{uniqueName:`BmEyeAdaptation`,attributes:{aPosition:en},vertexChunk:`quadVS`,fragmentChunk:`bmEyePS`}),this.targets=[0,1].map(t=>{let n=new w(e,{name:`Eye-${t}`,width:1,height:1,format:14,mipmaps:!1,minFilter:0,magFilter:0});return new ct({name:`Eye-${t}`,colorBuffer:n,depth:!1})}),this.init(this.targets[0]),this.source=e.scope.resolve(`sourceTexture`),this.previous=e.scope.resolve(`bmEyeBefore`),this.seconds=e.scope.resolve(`bmEyeSeconds`)}turn(){this.index=1-this.index,this.renderTarget=this.targets[this.index]}before(){let e=this.targets[1-this.index].colorBuffer;this.source.setValue(this.sceneTexture),this.previous.setValue(e),this.seconds.setValue(Math.min(this.elapsed,.25)),this.elapsed=0}after(){gn(this.device,this.targets[this.index].colorBuffer)}destroy(){super.destroy(),er(this.device);for(let e of this.targets)e.destroyTextureBuffers(),e.destroy()}},O={steps:5,grainPixels:2.2,grain:.16,lineFade:[45,120],line:.6,halo:.12,handDepth:1.15,tone:.6,chroma:.7,farFrom:.18,own:.45,lowLift:1.25,disc:3.4,ring:1.9},k=e=>e.toFixed(4),rr=`
uniform vec4 bmPrint; // x: 1 in the compose pass, 2 in each material (Low); y: shadow lift; zw: far ink starts and ends
uniform float bmPrintOwn; // how much of its own colour a pixel keeps
uniform float bmPrintStrength; // how much of the print shows over the scene's own picture
uniform vec3 bmInks[7]; // key, land, light, sky, warm, paper, disc
uniform vec4 bmPrintSun; // xy: on screen, 0..1; z: radius in heights; w: shown
const vec3 bmLumaWeights = vec3(0.299, 0.587, 0.114);
float bmPrintFar(float depth) { return smoothstep(bmPrint.z, bmPrint.w, depth); }
vec3 bmPrintInk(vec3 g, float far, float grain) {
  float luma = dot(g, bmLumaWeights);
  float hi = max(g.r, max(g.g, g.b)), lo = min(g.r, min(g.g, g.b));
  float sat = (hi - lo) / max(hi, 0.05);
  float near = 1.0 - smoothstep(0.9, 1.0, far);
  // Brick, tile and rust: red leads, and green sits by blue.
  float lead = (g.r - g.g) / max(g.r - g.b, 0.02) * step(g.b, g.r) * step(g.g, g.r);
  float warm = smoothstep(0.55, 0.75, lead) * smoothstep(0.18, 0.4, sat) * (1.0 - far);
  float l = pow(luma, bmPrint.y);
  float t = l * ${k(O.steps)} + grain * ${k(O.grain)};
  l = mix(l, (floor(t) + smoothstep(0.1, 0.9, fract(t))) / ${k(O.steps)}, 0.5);
  vec3 mid = mix(mix(bmInks[1], bmInks[4] * 0.82, warm), bmInks[3] * 0.74, far);
  vec3 light = mix(mix(bmInks[2], mix(bmInks[4], bmInks[2], 0.35), warm), bmInks[3], far);
  vec3 ink = mix(bmInks[0], mid, smoothstep(0.03, 0.30, l));
  ink = mix(ink, light, smoothstep(0.28, 0.62, l));
  ink = mix(ink, bmInks[5], smoothstep(0.64, 0.95, l));
  // Cool cloth keeps its colour: field grey and horizon blue are how a man is known.
  float cool = smoothstep(0.12, 0.4, sat) * step(g.r, g.b) * near;
  vec3 printed = ink + (g - luma) * mix(bmPrintOwn * near, max(bmPrintOwn, 0.95), cool);
  float inked = dot(printed, bmLumaWeights);
  printed = mix(inked, luma, ${k(O.tone)} * smoothstep(0.08, 0.3, luma)) + (printed - inked) * ${k(O.chroma)};
  float blue = smoothstep(0.62, 0.8, sat) * step(g.r, g.b) * smoothstep(0.52, 0.7, hi);
  // Fire over the sky is thin and paler, and no sky is that orange.
  float hot = smoothstep(mix(0.4, 0.7, near), mix(0.6, 0.85, near), sat) * step(g.b, g.r) * smoothstep(0.6, 0.8, hi);
  // Fire has no depth of its own: a tracer against the sky must not print as sky.
  return mix(printed, g, max(blue * near, hot));
}
vec3 bmPrintDisc(vec3 c, vec2 uv, float aspect, float grain) {
  float r = length((uv - bmPrintSun.xy) * vec2(aspect, 1.0)) / max(bmPrintSun.z, 1e-4) + grain * 0.03;
  c = mix(c, bmInks[6], 0.38 * (1.0 - smoothstep(${k(O.ring-.05)}, ${k(O.ring+.05)}, r)));
  return mix(c, bmInks[6], 1.0 - smoothstep(0.985, 1.015, r));
}
`,ir=`
uniform vec4 bmPrintLens; // near, far, tangent of half the view's height, 1 when temporal anti-aliasing carries the edges
float bmPrintDepth(ivec2 p, ivec2 size) {
  float d = texelFetch(uSceneDepthMap, clamp(p, ivec2(0), size - 1), 0).r;
  return bmPrintLens.x * bmPrintLens.y / (bmPrintLens.y - d * (bmPrintLens.y - bmPrintLens.x));
}
// \`broken\` says whether any of the five samples lies clear of another.
float bmPrintEdge(vec2 uv, out bool broken) {
  ivec2 size = textureSize(uSceneDepthMap, 0), p = ivec2(uv * vec2(size));
  int w = max(1, int(float(size.y) / 900.0 + 0.5));
  float depth = bmPrintDepth(p, size);
  // How far the surface falls away on each hand, as a share of its nearness.
  // On a flat surface the two hands cancel, however steeply it is seen.
  float l = bmPrintDepth(p - ivec2(w, 0), size), r = bmPrintDepth(p + ivec2(w, 0), size);
  float d = bmPrintDepth(p - ivec2(0, w), size), u = bmPrintDepth(p + ivec2(0, w), size);
  vec2 h = 1.0 - depth / vec2(l, r), v = 1.0 - depth / vec2(d, u);
  // A keyline is the rim of something broad: away on one hand, level on the
  // other. A grass blade or a wire falls away on both and gets none.
  vec2 rim = smoothstep(vec2(0.03), vec2(0.09), vec2(max(h.x, h.y), max(v.x, v.y)))
    * (1.0 - smoothstep(vec2(0.02), vec2(0.06), vec2(min(h.x, h.y), min(v.x, v.y))))
    * smoothstep(vec2(0.02), vec2(0.05), abs(vec2(h.x + h.y, v.x + v.y)));
  float line = max(rim.x, rim.y) * (1.0 - smoothstep(${k(O.lineFade[0])}, ${k(O.lineFade[1])}, depth));
  // The other side of that rim: a pale edge on what lies well behind.
  float front = min(min(l, r), min(d, u)), back = max(max(l, r), max(d, u));
  float behind = smoothstep(0.12, 0.4, 1.0 - front / depth) * step(${k(O.handDepth)}, front) * (1.0 - smoothstep(${k(O.lineFade[0])}, ${k(O.lineFade[1])}, front));
  broken = max(back, depth) > min(front, depth) * 1.03;
  return line - behind * (1.0 - line) * step(depth, bmPrintLens.y * 0.97);
}
`,ar=`
#ifndef BM_PRINT_COMPOSE
#define BM_PRINT_COMPOSE
uniform highp sampler2D uSceneDepthMap;
uniform highp sampler3D bmGrain;
${ir}
uniform vec3 bmPrintEye;
uniform vec3 bmPrintRight;
uniform vec3 bmPrintUp;
uniform vec3 bmPrintAhead;
// Crayon grain, -0.5 to 0.5, that lies on the world.
float bmPrintGrain(vec2 uv, float aspect, float depth) {
  vec2 lens = (uv * 2.0 - 1.0) * vec2(aspect, 1.0) * bmPrintLens.z;
  highp vec3 at = depth < ${k(O.handDepth)}
    ? vec3(lens, 1.0) * depth
    : bmPrintEye + (bmPrintAhead + bmPrintRight * lens.x + bmPrintUp * lens.y) * depth;
  // Metres a grain spans here, between two powers of two.
  float level = log2(depth * bmPrintLens.z * ${k(2*O.grainPixels/800)});
  float size = exp2(floor(level));
  float blend = fract(level);
  float n = mix(texture(bmGrain, at / (size * 64.0)).r, texture(bmGrain, at / (size * 128.0)).r, blend);
  // Two noises mixed are flatter than one: give the middle its bite back.
  return (n - 0.5) * inversesqrt(blend * blend + (1.0 - blend) * (1.0 - blend));
}
// \`edge\` is what temporal anti-aliasing has settled on, where it runs.
vec3 bmPrintPage(vec3 g, vec2 uv, float edge) {
  ivec2 size = textureSize(uSceneDepthMap, 0), p = ivec2(uv * vec2(size));
  float aspect = float(size.x) / float(size.y);
  float depth = bmPrintDepth(p, size);
  float grain = bmPrintGrain(uv, aspect, min(depth, bmPrintLens.y));
  bool open = depth > bmPrintLens.y * 0.97;
  vec3 c = bmPrintInk(g, open ? 1.0 : bmPrintFar(depth), grain);
  if (open && bmPrintSun.w > 0.5) c = bmPrintDisc(c, uv, aspect, grain);
  bool broken;
  // A settled line is spread over the pixels it wandered between: ink it full.
  if (bmPrintLens.w < 0.5) edge = bmPrintEdge(uv, broken);
  else edge = clamp(edge * 1.7, -1.0, 1.0);
  // A rim deep in the fog is not drawn: it stood on the haze like wire.
  edge *= 1.0 - bmPrintFar(depth);
  c = mix(c, bmInks[0], max(edge, 0.0) * ${k(O.line)});
  c = mix(c, mix(c, bmInks[5], 0.6), max(-edge, 0.0) * ${k(O.halo)});
  return mix(g, c, bmPrintStrength);
}
#endif
`,or=`
if (bmPrint.x > 0.5 && bmPrint.x < 1.5)
  result = pow(max(bmPrintPage(pow(clamp(result, 0.0, 1.0), vec3(1.0 / 2.2)), uv, scene.a), vec3(0.0)), vec3(2.2));
`;function sr(e=64){let t=49734321,n=()=>(((t=Math.imul(t^t>>>15,739982445)+0x9e3779b9|0)^t>>>13)>>>0)/4294967296,r=e/2,i=Float32Array.from({length:r**3},n),a=new Uint8Array(e**3),o=0;for(let t=0;t<e;t++)for(let s=0;s<e;s++)for(let c=0;c<e;c++,o++)a[o]=255*(i[(c>>1)+r*((s>>1)+r*(t>>1))]*.55+n()*.45);return a}var cr=new WeakMap;function lr(e){let t=cr.get(e);return t||(t=new w(e,{name:`print grain`,volume:!0,width:64,height:64,depth:64,format:52,mipmaps:!1,minFilter:1,magFilter:1,addressU:0,addressV:0,addressW:0,levels:[sr()]}),cr.set(e,t)),t}var ur=new Float32Array(21),dr=new dt,fr=e=>[e.x,e.y,e.z];function pr(e,t){let n=e.scope,r=t.inks;if(!r){n.resolve(`bmPrint`).setValue([0,1,0,1]),n.resolve(`bmGrain`).setValue(lr(e));return}n.resolve(`bmPrint`).setValue([t.compose?1:2,r.lift*(t.compose?1:O.lowLift),t.fog.start+(t.fog.end-t.fog.start)*O.farFrom,Math.max(t.fog.start+1,t.fog.end*.8)]),[r.key,r.land,r.light,r.sky,r.warm,r.paper,r.disc].forEach((e,t)=>ur.set(e,t*3)),n.resolve(`bmPrintOwn`).setValue(r.own??O.own),n.resolve(`bmPrintStrength`).setValue(t.strength),n.resolve(`bmInks[0]`).setValue(ur),n.resolve(`bmGrain`).setValue(lr(e));let i=t.camera,a=i.entity,o=Math.tan(i.fov*Math.PI/360);n.resolve(`bmPrintLens`).setValue([i.nearClip,i.farClip,o,+!!t.settled]),n.resolve(`bmPrintEye`).setValue(fr(a.getPosition())),n.resolve(`bmPrintRight`).setValue(fr(a.right)),n.resolve(`bmPrintUp`).setValue(fr(a.up)),n.resolve(`bmPrintAhead`).setValue(fr(a.forward));let s=t.sun?a.forward.dot(t.sun):0;if(!t.sun||s<=.05)return n.resolve(`bmPrintSun`).setValue([0,0,1,0]);dr.copy(t.sun).mulScalar(1/(s*o));let c=e.width/Math.max(1,e.height);n.resolve(`bmPrintSun`).setValue([.5+dr.dot(a.right)/c*.5,.5+dr.dot(a.up)*.5,Math.tan(O.disc*Math.PI/180)/(2*o),1])}var mr=()=>{let e=typeof location>`u`?null:new URLSearchParams(location.search).get(`tone`);return e===`neutral`?`neutral`:e===`filmic`?`filmic`:hr},hr=`neutral`,gr=`return mix(vec3(0.5), color, con);`,_r=`float light = dot(max(color, vec3(0.0)), vec3(0.3, 0.59, 0.11));
			return color * max((0.5 + (light - 0.5) * con) / max(light, 1e-4), 0.3);`,ei=e=>e.includes(gr)?e.replace(gr,_r):void 0,ti=`
uniform float bmGradeOn;
// Eye adaptation's exposure (eye-adaptation.ts). Only the compose shader sets
// it, from a one-pixel texture; no other shader reads that texture.
float bmAdapt = 1.0;
uniform highp sampler2D bmEyeState;
uniform float bmToneCurve;
uniform vec3 bmGrade;
uniform vec3 bmTint;
uniform vec4 bmVignette;
uniform vec2 bmViewport;
${rr}
vec3 bmNeutral(vec3 color) {
  float startCompression = 0.8 - 0.04;
  float desaturation = 0.15;
  float x = min(color.r, min(color.g, color.b));
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= offset;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < startCompression) return color;
  float d = 1. - startCompression;
  float newPeak = 1. - d * d / (peak + d - startCompression);
  color *= newPeak / peak;
  float g = 1. - 1. / (desaturation * (peak - newPeak) + 1.);
  return mix(color, newPeak * vec3(1, 1, 1), g);
}
// Filmic: the ACES fitted curve (Narkowicz) run on luminance, with the
// colour scaled to match, so hue and saturation hold through the shoulder
// instead of washing to grey; only colour pushed past white blends toward
// it. Scaled so mid grey lands where Neutral puts it, so each map's exposure
// keeps its meaning; highlights roll off instead of clipping.
float bmAces(float x) {
  x *= 0.6;
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
vec3 bmFilmic(vec3 color) {
  float l = dot(color, vec3(0.2126, 0.7152, 0.0722));
  vec3 c = color * (bmAces(l) / max(l, 1e-5));
  float peak = max(c.r, max(c.g, c.b));
  return peak > 1.0 ? mix(c / peak, vec3(1.0), clamp((peak - 1.0) * 0.5, 0.0, 1.0)) : c;
}
vec3 toneMap(vec3 color) {
  if (bmGradeOn > 0.5) {
    color *= bmTint;
    color *= bmGrade.x;
    float grey = dot(color, vec3(0.3, 0.59, 0.11));
    grey = grey / max(1.0, max(color.r, max(color.g, color.b)));
    color = mix(vec3(grey), color, bmGrade.z);
    // Contrast as a power curve about linear mid grey: Low has no occlusion or
    // mist, so its darks need less taken off than the compose pass's.
    color = 0.18 * pow(max(color, vec3(0.0)) / 0.18, vec3(bmGrade.y));
  }
  color *= getExposure() * bmAdapt;
  color = mix(bmNeutral(color), bmFilmic(color), bmToneCurve);
  if (bmGradeOn > 0.5 && bmVignette.x > 0.0) {
    vec2 uv = gl_FragCoord.xy / bmViewport * 2.0 - 1.0;
    float r = length(uv * mix(vec2(1.0), vec2(bmViewport.x / bmViewport.y, 1.0), bmVignette.w) * 0.70710678);
    color *= 1.0 - bmVignette.x * smoothstep(bmVignette.y, bmVignette.z, r);
  }

#if LIT_BLEND_TYPE != ADDITIVE && LIT_BLEND_TYPE != ADDITIVEALPHA && LIT_BLEND_TYPE != PREMULTIPLIED
  if (bmPrint.x > 1.5) {
    bool open = gl_FragCoord.z > 0.99999;
    vec3 plain = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));
    vec3 printed = bmPrintInk(plain, open ? 1.0 : bmPrintFar(1.0 / gl_FragCoord.w), 0.0);
    if (open && bmPrintSun.w > 0.5) printed = bmPrintDisc(printed, gl_FragCoord.xy / bmViewport, bmViewport.x / bmViewport.y, 0.0);
    color = pow(max(mix(plain, printed, bmPrintStrength), vec3(0.0)), vec3(2.2));
  }
#endif
  return color;
}
`,ni=`bmAdapt = texelFetch(bmEyeState, ivec2(0), 0).g;`;function ri(e){let t=T(e);return t?(t.set(`tonemappingNeutralPS`,ti),t.set(`composeMainStartPS`,ni),er(e),!0):!1}function ii(e,t){let n=e.scope;n.resolve(`bmGradeOn`).setValue(+!!t.gradeOn),n.resolve(`bmToneCurve`).setValue(+(t.curve===`filmic`)),n.resolve(`bmGrade`).setValue([1+t.grade.brightness,t.grade.contrast,t.grade.saturation]),n.resolve(`bmTint`).setValue(t.grade.tint),n.resolve(`bmVignette`).setValue([t.vignette,.55,1.35,.6]),n.resolve(`bmViewport`).setValue([Math.max(1,t.viewport[0]),Math.max(1,t.viewport[1])])}var ai=()=>typeof location>`u`?void 0:new URLSearchParams(location.search);function oi(e){let t=ai();return!t||t.get(`visuals`)!==`0`&&t.get(e)!==`0`}function si(e,t,n,r){let i=Number(ai()?.get(e));return Number.isInteger(i)&&i>=n&&i<=r?i:t}function A(e){return ai()?.get(e)!==`0`}function ci(e){return!!ai()?.has(e)}var j={from:.45,full:.8,near:.4,far:.85,side:[.9,3.4],widest:2.4,over:[24,44]},li=e=>Math.min(1,Math.max(0,e));function ui(e,t){let n=li((e/t-j.from)/(j.full-j.from));return n*n*(3-2*n)}function di(e,t,n,r,i){if(!i)return e;let a=Math.hypot(...r)||1,o=Math.max(0,(r[0]*n[0]+r[1]*n[1]+r[2]*n[2])/a)**6*i.glow,s=n=>(e[n]**2.2*(1-o)+t[n]*o)**(1/2.2);return[s(0),s(1),s(2)]}var fi=([e,t,n],r)=>[e*(1-r),t*(1-r*.95),n*(1-r*.86)];function pi(e,t,n){let r=t.x-e.x,i=t.z-e.z,a=Math.hypot(r,i)||1,o=Math.atan2(n,a),[s,c]=j.side;return[r/a,i/a,Math.cos(Math.min(j.widest,o*c)),Math.cos(o*s)]}var mi={falloff:.07,ref:0,glow:.45};function hi(e,t,n=gi()){if(!n||e.heightFog===null)return;let r={...mi,...e.heightFog??{}};return t&&(r.glow=0),r}var gi=()=>oi(`heightfog`),_i=e=>e.toFixed(3),ea=`
float dBlendModeFogFactor = 1.0;
#if (FOG != NONE)
	uniform vec3 fog_color;
	#if (FOG == LINEAR)
		uniform float fog_start;
		uniform float fog_end;
	#else
		uniform float fog_density;
	#endif
#endif
#ifdef VERTEXSHADER
	float getFogFactor(float depth) {
		float fogFactor = 0.0;
		#if (FOG == LINEAR)
			fogFactor = (fog_end - depth) / (fog_end - fog_start);
		#elif (FOG == EXP)
			fogFactor = exp(-depth * fog_density);
		#elif (FOG == EXP2)
			fogFactor = exp(-depth * depth * fog_density * fog_density);
		#endif
		return clamp(fogFactor, 0.0, 1.0);
	}
	vec3 addFog(vec3 color, float depth) {
		#if (FOG != NONE)
			return mix(fog_color * dBlendModeFogFactor, color, getFogFactor(depth));
		#endif
		return color;
	}
#else
	// x: on, y: falloff per metre, z: reference height, w: sun glow.
	uniform vec4 bmFog;
	uniform vec3 bmFogSun;
	uniform vec3 bmFogGlow;
	uniform vec3 bmFogEye;
	uniform vec2 bmFogViewport;
	uniform mat4 bmFogInvViewProj;
	// The skyline's colour and how far it shows (0: none), which way it lies
	// with the cosines of its reach, and the height it gives out over.
	uniform vec4 bmHaze;
	uniform vec4 bmHazeAt;
	uniform float bmHazeFoot;
	vec3 bmFogWorld() {
		vec4 ndc = vec4(gl_FragCoord.xy / bmFogViewport * 2.0 - 1.0, gl_FragCoord.z * 2.0 - 1.0, 1.0);
		vec4 w = bmFogInvViewProj * ndc;
		return w.xyz / w.w;
	}
	float getFogFactor() {
		float depth = gl_FragCoord.z / gl_FragCoord.w;
		float fogFactor = 0.0;
		#if (FOG == LINEAR)
			if (bmFog.x > 0.5) {
				vec3 p = bmFogWorld();
				// Mean height of the ray above the reference, clamped so
				// ground below it thickens the fog by at most 60%.
				float above = 0.5 * (p.y + bmFogEye.y) - bmFog.z;
				float thin = clamp(exp(-bmFog.y * above), 0.0, 1.6);
				depth *= mix(thin, 1.0, smoothstep(0.6 * fog_end, fog_end, depth));
			}
			fogFactor = (fog_end - depth) / (fog_end - fog_start);
		#elif (FOG == EXP)
			fogFactor = exp(-depth * fog_density);
		#elif (FOG == EXP2)
			fogFactor = exp(-depth * depth * fog_density * fog_density);
		#endif
		return clamp(fogFactor, 0.0, 1.0);
	}
	vec3 bmFogColor() {
		#if (FOG != NONE)
			if (bmFog.x > 0.5 && bmFog.w > 0.0) {
				vec3 at = bmFogWorld();
				vec3 view = normalize(at - bmFogEye);
				float sun = pow(max(dot(view, bmFogSun), 0.0), 6.0);
				vec3 haze = mix(fog_color, bmFogGlow, sun * bmFog.w);
				#if (FOG == LINEAR)
					if (bmHaze.w > 0.0) {
						float land = smoothstep(${_i(j.near)} * fog_end, ${_i(j.far)} * fog_end, gl_FragCoord.z / gl_FragCoord.w);
						land *= smoothstep(bmHazeAt.z, bmHazeAt.w, dot(view.xz, bmHazeAt.xy) / max(length(view.xz), 0.001));
						land *= 1.0 - smoothstep(${_i(j.over[0])}, ${_i(j.over[1])}, at.y - bmHazeFoot);
						haze = mix(haze, bmHaze.rgb, land);
					}
				#endif
				return haze;
			}
			return fog_color;
		#else
			return vec3(0.0);
		#endif
	}
	vec3 addFog(vec3 color) {
		#if (FOG != NONE)
			return mix(bmFogColor() * dBlendModeFogFactor, color, getFogFactor());
		#endif
		return color;
	}
#endif
`;function ta(e){let t=T(e);return t?(t.set(`fogPS`,ea),!0):!1}var na=new ht,ra=new ht;function ia(e,t,n,r,i){let a=e.scope;if(a.resolve(`bmFog`).setValue(n?[1,n.falloff,n.ref,n.glow]:[0,0,0,0]),!n)return;na.mul2(t.projectionMatrix,t.viewMatrix),ra.copy(na).invert(),a.resolve(`bmFogInvViewProj`).setValue(ra.data);let o=t.entity.getPosition();a.resolve(`bmFogEye`).setValue([o.x,o.y,o.z]),a.resolve(`bmFogSun`).setValue(r),a.resolve(`bmFogGlow`).setValue(i),a.resolve(`bmFogViewport`).setValue([Math.max(1,e.width),Math.max(1,e.height)])}function aa(e,t){let n=e.scope;n.resolve(`bmHaze`).setValue(t?[...t.color.map(e=>e**2.2),1]:[0,0,0,0]),n.resolve(`bmHazeAt`).setValue(t?.sector??[1,0,1,1]),n.resolve(`bmHazeFoot`).setValue(t?.foot??0)}var oa=[`stone`,`brick`,`slate`,`tiles`,`fabric`,`iron`,`limewash`,`fort-stone`,`fort-concrete`],M=e=>e-Math.floor(e),N=(e,t)=>M(Math.sin(e*127.1+t*311.7)*43758.5453),P=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},F=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n],sa=[[.96,.82,.73],[.9,.75,.67],[1,.87,.77],[.84,.71,.66],[.77,.65,.6],[.94,.79,.69]];function ca(e,t,n,r,i){let a=Math.floor(t*n),o=a%2?.5:0,s=Math.floor(e*r+o),c=M(e*r+o),l=M(t*n);return{row:a,unit:s,bx:c,by:l,edge:Math.min(Math.min(c,1-c)*(n/r)*1,Math.min(l,1-l))+(i-.5)*.04}}function la(e,t,n,r,i){let a=f(r*128,i*128,128),o=N(t*.37,n*.71),s=f(r*8,i*8,8),c=f(r*64,i*64,64);if(e===`brick`||e===`limewash`){let t=ca(r,i,20,7,c),n=sa[Math.floor(N(t.unit+3,t.row)*sa.length)%sa.length],l=P(.6,.85,f(r*40,i*40,40))*.05,u=P(.075+l,.03+l,t.edge),d=.9+N(t.unit,t.row+7)*.2+(a-.5)*.16+(o-.5)*.06,p=P(.64,.84,f(r*5,i*5,5))*(.6+a*.4),m=P(.62,.9,f(r*3+7,i*3,3))*.28,h=F(n.map(e=>e*.72*d),[.62,.6,.55],u*.9);h=F(h,[.85,.84,.8],p*.45),h=h.map(e=>e*(1-m));let g=.6-u*.5+(a-.5)*.1+o*.04,_=10+p*6;if(e===`limewash`){let e=f(r*22,i*22,22),t=f(r*9+4,i*9,9),n=Math.max(0,1-Math.abs(Math.sin(r*Math.PI*22+t*9+Math.sin(i*Math.PI*14)*1.3))/.04),a=Math.max(0,1-Math.abs(Math.sin(r*Math.PI*6+s*7+Math.sin(i*Math.PI*4)*1.6))/.02),c=+(o>.985),l=P(.88,.95,f(r*18+3,i*18+9,18))*u,d=f(r*3,i*3,3),p=[.86-d*.08,.85-d*.09,.8-d*.1],m=1-l;h=F(h.map(e=>e*.9),p.map(r=>r+(e-.5)*.06+(t-.5)*.05+(o-.5)*.025-n*.05-a*.12-c*.15),m),g=g*l+m*(.85+e*.05+t*.03)-a*.06-n*.02-c*.05,_=9}return{h:g,rgb:h,shine:_}}if(e===`stone`){let e=i*5+(f(r*6,i*6,6)-.5)*.18,t=Math.floor(e),n=M(e),c=3+Math.floor(N(t,3)*3),l=r*c+N(t,9)+(f(r*6,i*6,6)-.5)*.12,u=Math.floor(l),d=M(l),p=P(0,.12,Math.min(Math.min(d,1-d)*(5/c),Math.min(n,1-n))),m=N(u+17,t),h=P(.7,.9,f(r*90,i*90,90)),g=P(.74,.86,f(r*12+5,i*12,12))*P(.5,.7,s)*(.7+o*.3),_=.62+m*.22+(a-.5)*.14-h*.08-s*.06,v=[+_,_*.97,_*.92];return v=F([.42,.4,.36],v,p),v=F(v,[.66,.66,.48],g*.45),{h:p*(.65+(a-.5)*.15)-h*.05,rgb:v,shine:14}}if(e===`slate`||e===`tiles`){let t=ca(r,i,10,8,c),n=N(t.unit+1,t.row+5),l=P(.03,.012,t.edge),u=t.by,d=P(.66,.84,f(r*6,i*6,6))*(1-u)*P(.4,.6,s)*.8,p=+(N(t.unit+9,t.row+2)>.96);if(e===`slate`){let e=.55+n*.18+(a-.5)*.08+(o-.5)*.04,t=[e*.9,e*.95,+e];return t=F(t,[.2,.2,.22],l),p&&(t=t.map(e=>e*.72)),t=F(t,[.5,.58,.32],d*.7),{h:.4+u*.3-l*.3-p*.12+a*.04,rgb:t,shine:34-d*20}}let m=Math.sin(t.bx*Math.PI),h=.66+n*.2+(a-.5)*.1,g=[h*1.02,h*.82,h*.66];return g=g.map(e=>e*(.72+m*.32)),g=F(g,[.2,.16,.13],l),p&&(g=g.map(e=>e*.72)),g=F(g,[.55,.6,.35],d*.65),{h:.35+m*.3+u*.18-l*.3-p*.12,rgb:g,shine:24-d*14}}if(e===`iron`){let e=.5+.5*Math.cos(r*Math.PI*2*13),t=P(.02,0,Math.min(M(i*2),1-M(i*2))),n=Math.hypot((M(r*13+.5)-.5)/4,M(i*2+.03)-.04)<.012,o=P(.55,.85,f(r*26,0,26))*P(0,.5,1-M(i*2))*.45,s=P(.6,.9,f(r*5,i*5,5))*.6,c=Math.min(1,o+s*.8),l=.62+e*.16+(a-.5)*.12+(f(r*20,i*20,20)-.5)*.1,u=F([l,l*.99,l*.96],[.46,.3,.2],c);return(n||t>.5)&&(u=u.map(e=>e*.5)),{h:e*.9-t*.2,rgb:u,shine:70-c*50+e*20}}if(e===`fabric`){let e=(t%4<2?.5:0)+(n%4<2?.5:0),o=P(.55,.62,f(r*4,i*4,4))-P(.62,.7,f(r*4,i*4,4)),c=P(.75,.88,f(r*24,i*24,24))*P(.5,.7,s),l=.78+e*.06+(a-.5)*.12-s*.06-Math.max(0,o)*.12,u=[l,l*.98,l*.92];return u=F(u,[.35,.36,.3],c*.5),{h:.3+e*.1+a*.1,rgb:u,shine:5}}if(e===`fort-stone`){let e=i*5+(f(r*6,i*6,6)-.5)*.12,t=Math.floor(e),n=f(t,4,5),o=r*5+n+(f(r*6,i*6,6)-.5)*.1,c=e=>Math.abs(e-Math.round(e)),l=Math.min(1,Math.min(c(e),c(o))/.065),u=f(Math.floor(o),t,5),d=P(.72,.9,f(r*90,i*90,90)),p=.38+l*(.17+u*.15+a*.15-s*.12-d*.06);return{h:.24+l*(.25+a*.11+s*.14)-d*.04,rgb:[p,p*.976,p*.94],shine:12}}let l=f(r*24,i*6,24),u=f(r*4,i*4,4),d=Math.max(0,f(r*92,i*92,92)-.74)*3,p=P(.015,0,Math.min(M(i*3),1-M(i*3))),m=.81+a*.12-l*.12-u*.23-d*.15-p*.12+(o-.5)*.04;return{h:.51+a*.08+s*.09-d*.2-p*.1,rgb:[m,m*.976,m*.94],shine:12}}function ua(e,t=512){let n=new Uint8Array(t*t*4),r=new Uint8Array(n.length),i=new Uint8Array(n.length),a=new Float32Array(t*t),o=512/t;for(let r=0;r<t;r++)for(let s=0;s<t;s++){let c=la(e,s*o,r*o,s/t,r/t),l=(r*t+s)*4;n[l]=Math.max(0,Math.min(255,Math.round(c.rgb[0]*255))),n[l+1]=Math.max(0,Math.min(255,Math.round(c.rgb[1]*255))),n[l+2]=Math.max(0,Math.min(255,Math.round(c.rgb[2]*255))),n[l+3]=255,a[r*t+s]=c.h;let u=Math.max(0,Math.min(255,Math.round(c.shine)));i[l]=i[l+1]=i[l+2]=u,i[l+3]=255}let s=t/256*.8,c=(e,n)=>a[(n+t)%t*t+(e+t)%t];for(let e=0;e<t;e++)for(let n=0;n<t;n++){let i=(c(n-1,e)-c(n+1,e))*s,a=(c(n,e-1)-c(n,e+1))*s,o=Math.hypot(i,a,1);r.set([(i/o*.5+.5)*255,(a/o*.5+.5)*255,(1/o*.5+.5)*255,255],(e*t+n)*4)}return{diffuse:n,normal:r,gloss:i}}function da(e=128){let t=(t,n)=>f(t*12/e,n*12/e,12)*.65+f((t+n)*6/e,(n-t)*6/e,6)*.35,n=new Uint8Array(e*e*4);for(let r=0;r<e;r++)for(let i=0;i<e;i++){let a=t(i-1,r)-t(i+1,r),o=t(i,r-1)-t(i,r+1),s=Math.hypot(a,o,1);n.set([128+127*a/s,128+127*o/s,128+127/s,255],(r*e+i)*4)}return n}var fa=e=>e-Math.floor(e),I=(e,t,n)=>fa(Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453),pa=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},ma=1024;function*ha(e=ma){let t=new Uint8Array(e*e*4),n=new Uint8Array(t.length),r=new Float32Array(e*e),i=new Float32Array(e*e),a=Array.from({length:6},(e,t)=>({x:I(t,3,97),top:.45+I(t,5,97)*.55,length:.2+I(t,7,97)*.45,sway:.01+I(t,9,97)*.03,width:.004+I(t,11,97)*.004}));for(let n=0;n<e;n++){n%8==0&&(yield);for(let o=0;o<e;o++){let s=o/e,c=n/e,l=(c+((f(s*4,c*4,4)-.5)*.12+(f(s*16,c*16,16)-.5)*.03))*5,u=Math.floor(l),d=fa(l),p=(I((u%5+5)%5,1,5)-.5)*.24,m=pa(.08,0,d)+pa(.92,1,d)*.5,h=s*16,g=c*16,_=0,v=0;for(let e=-1;e<=1;e++)for(let t=-1;t<=1;t++){let n=Math.floor(h)+t,r=Math.floor(g)+e;if(I(n+7,r+13,16)<.8)continue;let i=.12+I(n+3,r+1,16)*.3,a=h-n-.2-I(n,r,16)*.6,o=(g-r-.2-I(n+39,r+17,16)*.6)*1.5,l=Math.hypot(a,o)/i*(.8+f(s*64,c*64,64)*.45);if(l<1){let e=Math.sqrt(1-l*l);e>_&&(_=e,v=I(n+5,r+9,16))}}let y=fa(s*14+c*1.4+(f(s*4+9,c*4,4)-.5)*.8),b=y*y*.5*pa(.25,.6,f(s*4+2,c*4+5,4)),x=0;for(let e of a){if(c>e.top||c<e.top-e.length)continue;let t=(e.top-c)/e.length,n=e.x+Math.sin(c*13+e.x*20)*e.sway+Math.sin(c*5+e.x*7)*e.sway*1.5,r=Math.abs(fa(s-n+.5)-.5),i=e.width*(1-t*.7);x=Math.max(x,pa(i,i*.3,r))}let ee=(f(s*256,c*256,256)+I(o*1.31,n*.73,4096))*.5,te=f(s*8,c*8,8),ne=Math.max(0,(f(s*64+11,c*64,64)-.7)/.3),re=.68+p+(te-.5)*.22+(ee-.5)*.16-m*.12+ne*.16-b*.18;re=Math.min(.98,re)*(1-x*.4);let ie=(n*e+o)*4;if(_>.05){let e=.56+v*.22+ee*.1+_*.12;t.set([e*236,e*230,e*220,255],ie)}else t.set([re*255,re*235,re*202,255],ie);r[n*e+o]=_*.9+ee*.12+ne*.25-m*.25+b+x*.3,i[n*e+o]=_>.05?40+_*30:14+(1-te)*20+x*30}}let o=(t,n)=>r[(n+e)%e*e+(t+e)%e];for(let t=0;t<e;t++)for(let r=0;r<e;r++){let a=(o(r-1,t)-o(r+1,t))*4,s=(o(r,t-1)-o(r,t+1))*4,c=Math.hypot(a,s,1);n.set([(a/c*.5+.5)*255,(s/c*.5+.5)*255,(1/c*.5+.5)*255,i[t*e+r]],(t*e+r)*4)}return{diffuse:t,normal:n}}var ga={most:4},_a=`
uniform float bmGlowCount;
uniform vec4 bmGlowAt[${ga.most}]; // as the camera sees it, and its reach
uniform vec4 bmGlowTint[${ga.most}]; // light on things, and in the air
uniform float bmGlowRise; // 1 in the picture a light goes up in
uniform vec2 bmGlowView; // half the view's width and height at 1 m
// What of it a colour takes: fire is its own light already, and would turn pink.
vec3 bmGlowOn(vec3 c, vec3 lit, vec3 air) {
  float hot = max(max(c.r, max(c.g, c.b)) - 0.7, 0.0);
  float fire = smoothstep(0.35, 0.85, 1.0 - c.b / max(c.r, 1e-4)) * smoothstep(0.08, 0.35, c.r);
  float takes = (1.0 - 0.9 * fire) / (1.0 + 12.0 * hot);
  return c * (1.0 + lit * takes) + air * takes;
}
void bmGlow(vec2 uv, float depth, out vec3 lit, out vec3 air) {
  lit = vec3(0.0);
  air = vec3(0.0);
  if (bmGlowCount < 0.5) return;
  vec3 ray = vec3((uv * 2.0 - 1.0) * bmGlowView, -1.0);
  vec3 at = ray * depth;
  vec3 facing = cross(dFdx(at), dFdy(at));
  facing /= max(length(facing), 1e-9);
  // Across the edge of a blade of grass there is no face to speak of.
  facing *= 1.0 - smoothstep(0.01, 0.05, fwidth(depth) / depth);
  float far = length(at);
  ray /= length(ray);
  for (int i = 0; i < ${ga.most}; i++) {
    if (float(i) >= bmGlowCount) break;
    vec4 light = bmGlowAt[i], tint = bmGlowTint[i];
    float share = 1.0 / (light.w * light.w);
    vec3 to = light.xyz - at;
    float away = dot(to, to) * share;
    float left = max(1.0 - away, 0.0);
    float turned = 0.5 + 0.5 * dot(facing, to / max(length(to), 1e-4));
    lit += tint.rgb * (left * left / (1.0 + 6.0 * away) * turned);
    // Nearest the line of sight comes to it, short of what it ends on.
    vec3 past = light.xyz - ray * clamp(dot(light.xyz, ray), 0.0, far);
    float haze = max(1.0 - 3.0 * dot(past, past) * share, 0.0);
    air += tint.rgb * (tint.a * haze * haze * haze);
  }
}
`,eo=[],to=class{lights=eo;at=new Float32Array(ga.most*4);tint=new Float32Array(ga.most*4);view=new Float32Array(2);last=0;ids;constructor(e){this.ids=[`bmGlowCount`,`bmGlowAt[0]`,`bmGlowTint[0]`,`bmGlowView`,`bmGlowRise`].map(t=>e.scope.resolve(t)),this.ids[0].setValue(0),this.ids[1].setValue(this.at),this.ids[2].setValue(this.tint),this.ids[3].setValue(this.view),this.ids[4].setValue(0)}set(e){this.lights=e}aim(e){let t=Math.min(this.lights.length,ga.most),n=0;for(let e=0;e<t;e++)n+=this.lights[e].r;if(this.ids[0].setValue(t),this.ids[4].setValue(+(n>this.last)),this.last=n,!t)return;let r=e.viewMatrix.data,i=e.projectionMatrix.data;this.view[0]=1/i[0],this.view[1]=1/i[5];for(let e=0;e<t;e++){let{x:t,y:n,z:i,reach:a,r:o,g:s,b:c,air:l}=this.lights[e];for(let a=0;a<3;a++)this.at[e*4+a]=r[a]*t+r[4+a]*n+r[8+a]*i+r[12+a];this.at[e*4+3]=a,this.tint.set([o,s,c,l],e*4)}this.ids[1].setValue(this.at),this.ids[2].setValue(this.tint),this.ids[3].setValue(this.view)}},no=new WeakMap;function ro(e){let t=no.get(e);return t||no.set(e,t=new to(e)),t}function io(e){return e===`chalk`?`chalk`:e===`mud`?`mud`:e===`sand`?`sand`:`soil`}var L={sprayReach:1.2,scorchDark:.3,sprayDark:{soil:.2,mud:.38,chalk:0,sand:0},sprayCover:{soil:.8,mud:.9,chalk:1,sand:.85},freshSlots:8,freshSeconds:60,minRadius:.8},ao=(e,t,n)=>{let r=Math.max(0,Math.min(1,(n-e)/(t-e)));return r*r*(3-2*r)},oo=64,so=new WeakMap;function co(e){let t=so.get(e);if(t)return t;let n=Math.max(L.minRadius,e.radius),r=e.shape,i=new Float32Array(oo),a=new Float32Array(oo),o=e.id*2.399%(Math.PI*2);for(let e=0;e<oo;e++){let t=e/oo*Math.PI*2-Math.PI;i[e]=r?1+r.roughness*(Math.sin(t*3+r.phase)+.6*Math.sin(t*5-r.phase*.7)):1,a[e]=Math.max(0,Math.min(1,.5+.32*Math.sin(t*7+o)+.22*Math.sin(t*11-o*1.7)+.12*Math.sin(t*3+o*.6)))}let s=lo(e);return t=r?{cos:Math.cos(r.rotation),sin:Math.sin(r.rotation),rx:r.radiusX,rz:r.radiusZ,ox:r.offsetX,oz:r.offsetZ,rim:i,streak:a,reach2:s*s}:{cos:1,sin:0,rx:n,rz:n,ox:0,oz:0,rim:i,streak:a,reach2:s*s},so.set(e,t),t}function lo(e){return Math.max(L.minRadius,e.shape?.reach??e.radius)*(1+L.sprayReach)+.5}function uo(e){let t=lo(e),n=[];for(let r=Math.floor((e.x-t)/8);r<=Math.floor((e.x+t)/8);r++)for(let i=Math.floor((e.z-t)/8);i<=Math.floor((e.z+t)/8);i++)n.push(`${r},${i}`);return n}var fo={spray:0,scorch:0};function po(e,t,n){let r=co(e),i=t-e.x,a=n-e.z;if(i*i+a*a>r.reach2)return fo;let o=i-r.ox,s=a-r.oz,c=(o*r.cos+s*r.sin)/r.rx,l=(-o*r.sin+s*r.cos)/r.rz,u=Math.min(63,Math.floor((Math.atan2(l,c)+Math.PI)/(Math.PI*2)*oo)),d=Math.hypot(c,l)/r.rim[u],f=1+L.sprayReach;if(d>=f)return fo;let p=r.streak[u],m=1.05+(f-1.05)*(.35+.65*p);return{spray:ao(.82,1,d)*(1-ao(1,m,d))*(.6+.4*p),scorch:1-ao(.75,1.12,d)}}var mo=class{byPatch=new Map;seen=new Set;add(e){if(this.seen.has(e.id))return[];this.seen.add(e.id);let t=uo(e);for(let n of t){let t=this.byPatch.get(n);t||this.byPatch.set(n,t=[]),t.push(e)}return t}near(e){return this.byPatch.get(e)}clear(){this.byPatch.clear(),this.seen.clear()}};function ho(e,t,n,r,i){if(!n?.length)return t;let a=Float32Array.from(t),o=L.sprayDark[r],s=L.sprayCover[r],c=e.length/3,l=n.map(e=>({c:e,reach:lo(e)})),u=new Map;for(let t=0;t<c;t++){let n=e[t*3],c=e[t*3+2],d=Math.round(n*64)*1048576+Math.round(c*64),f=u.get(d);if(f===void 0){let e=0,t=0;for(let{c:r,reach:i}of l){if(Math.abs(n-r.x)>i||Math.abs(c-r.z)>i)continue;let a=po(r,n,c);a.spray>e&&(e=a.spray),a.scorch>t&&(t=a.scorch)}f=Math.round(e*1e3)*1024+Math.round(t*1e3),u.set(d,f)}if(!f)continue;let p=Math.floor(f/1024)/1e3,m=f%1024/1e3;if(p<=.001&&m<=.001)continue;let h=t*4,g=(1-L.scorchDark*m)*(1-o*p);if(a[h]*=g,a[h+1]*=g,a[h+2]*=g,!i)continue;let _=a[h+3];r===`chalk`?a[h+3]=Math.max(_,Math.min(2,p*3*s)):a[h+3]=Math.max(_,Math.min(1,p*s))}return a}function go(e,t,n,r=new Float32Array(L.freshSlots*4)){return r.fill(0),e.map(e=>({...e,age:t-e.bornAt})).filter(e=>e.age>=0&&e.age<L.freshSeconds).sort((e,t)=>Math.hypot(e.crater.x-n.x,e.crater.z-n.z)-Math.hypot(t.crater.x-n.x,t.crater.z-n.z)).slice(0,L.freshSlots).forEach((e,t)=>{let n=e.age/L.freshSeconds;r[t*4]=e.crater.x,r[t*4+1]=e.crater.z,r[t*4+2]=Math.max(L.minRadius,e.crater.shape?.reach??e.crater.radius)*1.15,r[t*4+3]=1-n*n*(3-2*n)}),r}var _o=e=>e-Math.floor(e),es=(e,t,n)=>_o(Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453);function*ts(e=512,t=!1){let n=new Uint8Array(e*e*4),r=new Uint8Array(n.length),i=new Uint8Array(n.length),a=new Float32Array(e*e);for(let r=0;r<e;r++)for(let o=0;o<e;o++){o===0&&r%16==0&&(yield);let s=o/e,c=r/e,l=s*18+(f(s*8,c*8,8)-.5)*1.2,u=c*18+(f(s*8+3,c*8+7,8)-.5)*1.2,d=9,p=9;for(let e=-1;e<=1;e++)for(let t=-1;t<=1;t++){let n=Math.floor(l)+t,r=Math.floor(u)+e,i=Math.hypot(l-n-es(n,r,18),u-r-es(n+39,r+17,18));i<d?(p=d,d=i):p=Math.min(p,i)}let m=Math.max(0,1-(p-d)/.1)*Math.max(0,(f(s*8+3,c*8,8)-.35)/.65),h=f(s*128,c*128,128),g=f(s*8,c*8,8),_=Math.max(0,(f(s*64+11,c*64,64)-.72)/.28),v=Math.max(0,1-d/.68),y=Math.min(.98,.45+g*.3+v*v*.16+h*.16-m*.12+_*.2),b=(r*e+o)*4;if(t){let e=Math.abs(Math.sin(c*Math.PI*8+g*.8)),t=e<.1&&_>.1||_>.8,r=Math.min(1,.86+g*.06+h*.06-m*.06-(e<.05&&g>.45?.06:0));t?n.set([76.5,76.5,.32*255,255],b):n.set([r*255,r*250,r*236,255],b)}else n.set([y*255,y*235,y*202,255],b);a[r*e+o]=v*v*.55-m*.08+h*.14+_*.4;let x=15+(1-g)*24+m*28;i.set([x,x,x,255],b)}let o=(t,n)=>a[(n+e)%e*e+(t+e)%e];for(let t=0;t<e;t++)for(let n=0;n<e;n++){let a=(o(n-1,t)-o(n+1,t))*3,s=(o(n,t-1)-o(n,t+1))*3,c=Math.hypot(a,s,1);r.set([(a/c*.5+.5)*255,(s/c*.5+.5)*255,(1/c*.5+.5)*255,i[(t*e+n)*4]],(t*e+n)*4)}return{diffuse:n,normal:r,gloss:i}}var ns=`
uniform sampler2D earthDiffuse;
uniform vec2 earthDiffuseFar;
float earthFar() {
  return smoothstep(earthDiffuseFar.x, earthDiffuseFar.y, gl_FragCoord.z / gl_FragCoord.w);
}
vec3 earthWeights() {
  vec3 w = pow(abs(dVertexNormalW), vec3(4.0));
  return w / max(dot(w, vec3(1.0)), 0.0001);
}
// Side projections (walls, crater sides) read \`side\`: the cut-earth tile
// (src/cut-earth.ts) for soil, the chalk itself for chalk.
uniform sampler2D cutDiffuse;
// A side that counts for less than this is not read: flat ground, which is most
// of it, reads only the map from above. The step is under a shade of the screen.
#define EARTH_SIDE_SHARE 0.004
vec3 earthTriplanarSides(sampler2D map, sampler2D side, float sideScale, float far) {
  vec3 p = vPositionW * 0.625;
  vec3 top = texture2DBias(map, p.xz, -0.5 * (1.0 - far)).rgb;
  if (far >= 1.0) return top;
  vec3 w = earthWeights();
  vec3 q = vPositionW * sideScale;
  // The side tile's strata and stones are for faces close by: past ~7 m they
  // hand back to the clod tile so a long hillside shows no repeat.
  float handBack = smoothstep(7.0, 18.0, gl_FragCoord.z / gl_FragCoord.w);
  vec3 sx = top, sz = top;
  if (w.x > EARTH_SIDE_SHARE) {
    if (handBack < 1.0) sx = texture2DBias(side, q.zy, -0.5).rgb;
    if (handBack > 0.0) sx = mix(sx, texture2DBias(map, p.zy, -0.5).rgb, handBack);
  }
  if (w.z > EARTH_SIDE_SHARE) {
    if (handBack < 1.0) sz = texture2DBias(side, q.xy, -0.5).rgb;
    if (handBack > 0.0) sz = mix(sz, texture2DBias(map, p.xy, -0.5).rgb, handBack);
  }
  // Both the atlas and earth albedo use sRGB textures. Samples are already
  // linear here; blend them once without a second gamma conversion.
  vec3 near = sx * w.x + top * w.y + sz * w.z;
  return mix(near, top, far);
}
vec3 earthTriplanar(sampler2D map, float far) {
  return earthTriplanarSides(map, map, 0.625, far);
}
vec3 earthAlbedo(float far) {
  return earthTriplanarSides(earthDiffuse, cutDiffuse, ${(1/3).toFixed(4)}, far);
}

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
${d}
uniform vec3 material_diffuse;
uniform sampler2D chalkDiffuse;
uniform float chalkLine;
// Multiplies exposed soil on steep faces: Gallipoli's gully sides and trench
// walls are pale yellow clay and sandstone under the scrub. White elsewhere.
uniform vec3 cutTint;
uniform vec4 freshCraters[${L.freshSlots}];
void getAlbedo() {
  vec4 paintedRaw = texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_UV}, {STD_TEXTURE_BIAS});
  vec3 painted = {STD_DIFFUSE_TEXTURE_DECODE}(paintedRaw).rgb;
  float far = earthFar();
  vec3 soil = earthAlbedo(far);
  float clumps = texture2DBias(earthDiffuse, vPositionW.xz * 0.21, 0.0).r;
  float chalky = 1.0 - smoothstep(chalkLine - 0.15, chalkLine + 0.15, vPositionW.y + (clumps - 0.5) * 0.5);
  // Vertex alpha above 1 is chalk thrown out of a crater (src/crater-marks.ts),
  // broken into clods by the same noise.
  float spray = smoothstep(clumps * 0.6 + 0.2, clumps * 0.6 + 0.45, vVertexColor.a - 1.0);
  chalky = max(chalky, spray);
  if (chalky > 0.0) soil = mix(soil, earthTriplanar(chalkDiffuse, far), chalky);
  soil *= mix(vec3(1.0), cutTint, smoothstep(0.3, 0.75, 1.0 - abs(dVertexNormalW.y)) * (0.75 + clumps * 0.25));
  float depth = gl_FragCoord.z / gl_FragCoord.w;
  vec3 detail = mix(vec3(1.0), soil / vec3(0.50, 0.42, 0.30), 0.5);
  float cover = clamp(vVertexColor.a, 0.0, 1.0);
  // Thrown earth lies in clods at its fringe rather than as a smooth wash.
  cover = cover >= 0.999 ? 1.0 : smoothstep(clumps * 0.5, clumps * 0.5 + 0.5, cover);
  float exposed = max(cover, smoothstep(0.35, 0.8, 1.0 - abs(dVertexNormalW.y)));
  // A crater's first minute: a black scorch that fades into the darker
  // earth already painted in the vertex colours.
  float burn = 0.0;
  for (int i = 0; i < ${L.freshSlots}; i++) {
    vec4 c = freshCraters[i];
    if (c.w <= 0.0) continue;
    float d = length(vPositionW.xz - c.xy) / c.z + (clumps - 0.5) * 0.6;
    burn = max(burn, c.w * (1.0 - smoothstep(0.3, 1.25, d)));
  }
  painted *= detail;
  // Turf and setts lie over the soil (src/ground-layers.ts) with their own grain.
  if (groundLayers.x > 0.0) painted = layGround(painted, paintedRaw.a, exposed, far);
  dAlbedo = material_diffuse * vVertexColor.rgb * mix(painted, soil, exposed) * (1.0 - 0.85 * burn) * cloudShade();
  // Close to the eye a second, finer read of the earth (2.3x, offset) breaks
  // the soft texels of both layers into grit, so the floor holds up at 1 m.
  float close = 1.0 - smoothstep(3.0, 11.0, depth);
  if (close > 0.0) {
    // Level ground only: cut faces have the cut-earth tile's own grain.
    float grit = texture2DBias(earthDiffuse, vPositionW.xz * 1.44 + 0.37, 0.0).g / 0.42;
    dAlbedo *= mix(1.0, clamp(0.55 + grit * 0.45, 0.5, 1.4), close * 0.75 * earthWeights().y * (1.0 - groundLayerSlope.z));
  }
}
`,rs=`
uniform float material_gloss;
void getGlossiness() {
  float oldGloss = texture2DBias({STD_GLOSS_TEXTURE_NAME}, {STD_GLOSS_TEXTURE_UV}, {STD_TEXTURE_BIAS}).r;
  float exposed = max(clamp(vVertexColor.a, 0.0, 1.0), smoothstep(0.35, 0.8, 1.0 - abs(dVertexNormalW.y)));
  dGlossiness = material_gloss * mix(oldGloss, earthGlossiness, exposed) + 0.0000001;
}
`,is=`
uniform sampler2D earthNormal;
uniform sampler2D cutNormal;
uniform vec2 earthNormalFar;
float earthGlossiness;
uniform float material_bumpiness;
void getNormal() {
  vec3 broad = {STD_NORMAL_TEXTURE_DECODE}(texture2DBias({STD_NORMAL_TEXTURE_NAME}, {STD_NORMAL_TEXTURE_UV}, {STD_TEXTURE_BIAS}));
  vec3 n = normalize(dTBN * mix(vec3(0.0, 0.0, 1.0), broad, material_bumpiness * (1.0-clamp(vVertexColor.a, 0.0, 1.0))));
  vec3 p = vPositionW * 0.625;
  // Far ground (src/environment-surface.ts earthSampling): one top-down read
  // gives the gloss; the clod relief is below a pixel there and fades out.
  float far = smoothstep(earthNormalFar.x, earthNormalFar.y, gl_FragCoord.z / gl_FragCoord.w);
  vec4 ay = texture2DBias(earthNormal, p.xz, -0.5 * (1.0 - far));
  if (far >= 1.0) {
    earthGlossiness = ay.a;
    dNormalW = n;
    return;
  }
  vec3 w = pow(abs(dVertexNormalW), vec3(4.0));
  w /= max(dot(w, vec3(1.0)), 0.0001);
  vec3 q = vPositionW * ${(1/3).toFixed(4)};
  float handBack = smoothstep(7.0, 18.0, gl_FragCoord.z / gl_FragCoord.w);
  vec4 ax = vec4(0.5, 0.5, 1.0, ay.a), az = ax;
  if (w.x > EARTH_SIDE_SHARE) ax = handBack < 0.5 ? texture2DBias(cutNormal, q.zy, -0.5) : texture2DBias(earthNormal, p.zy, -0.5);
  if (w.z > EARTH_SIDE_SHARE) az = handBack < 0.5 ? texture2DBias(cutNormal, q.xy, -0.5) : texture2DBias(earthNormal, p.xy, -0.5);
  earthGlossiness = mix(ax.a*w.x + ay.a*w.y + az.a*w.z, ay.a, far);
  vec2 a = ax.rg * 2.0 - 1.0;
  vec2 b = mix(ay.rg * 2.0 - 1.0, groundLayerSlope.xy, groundLayerSlope.z);
  vec2 c = az.rg * 2.0 - 1.0;
  vec3 perturb = vec3(0.0,a.y,a.x)*w.x + vec3(b.x,0.0,b.y)*w.y + vec3(c.x,c.y,0.0)*w.z;
  dNormalW = normalize(n + (perturb - n*dot(n,perturb)) * 0.48 * (1.0 - far));
}
`,as=e=>e===`low`?[18,26]:[30,42],os=e=>e.graphicsDevice,ss={range:120,warning:90,length:54,width:5,speed:46,lead:16,height:20,ceiling:75,approach:150,rounds:4,damage:50,bulletSpeed:288},cs=Math.ceil(ss.length/ss.speed*30);function ls(e,t){let n={x:Math.sin(t),z:-Math.cos(t)},r=ss.length/2;return{from:{x:e.x-n.x*r,z:e.z-n.z*r},dir:n}}var us=(e,t)=>(t-e.start)/30*ss.speed;function ds(e,t){let n=ss;if(t<e.start-n.approach||t>e.end+n.approach)return null;let r=us(e,t)-n.lead,i=-n.lead-r,a=r-(n.length-n.lead),o=e=>{let t=Math.min(1,Math.max(0,e/130));return{y:(n.ceiling-n.height)*t*t*(3-2*t),slope:(n.ceiling-n.height)*6*t*(1-t)/130}},s=o(i),c=o(a),l=c.slope-s.slope;return{x:e.from.x+e.dir.x*r,y:e.y+n.height+s.y+c.y,z:e.from.z+e.dir.z*r,vx:e.dir.x*n.speed,vy:l*n.speed,vz:e.dir.z*n.speed,pitch:Math.atan(l)-(i<20&&a<0?.3:0)}}function fs(e,t,r,i=[]){i.length=0;for(let a of e){let e=ds(a,t);if(!e)continue;let o=n(r,a.team);i.push({...e,yaw:Math.atan2(a.dir.x,-a.dir.z),roll:Math.max(-1,Math.min(1,(t-(a.start+a.end)/2)/90))*.35,prop:t*4,type:o===`german`||o===`ottoman`?te.cross:o===`french`?te.cocarde:te.roundel,id:1e3+a.id})}return i}function ps(e,t,n=[]){for(let r of e??[]){let e=r.side===`wreck`?0:Math.max(-1,Math.min(6,t-r.at));n.push({x:r.x+r.vx*e,y:r.y+r.vy*e,z:r.z+r.vz*e,yaw:r.yaw+r.turn*e,roll:r.roll,pitch:r.pitch,vx:r.vx*30,vy:r.vy*30,vz:r.vz*30,prop:r.side===`wreck`?.6:t*4,type:r.side===`theirs`?te.cross:re,id:2e3+r.id})}return n}function ms(e,t){let n=0;for(let r of e)n=Math.max(n,1.4/(1+(Math.hypot(r.x-t.x,r.y-t.y,r.z-t.z)/55)**2));return n}var hs=[`auto`,`low`,`medium`,`high`],gs={low:{postProcessing:!1,ssao:!1,samples:1,cascades:1,shadowDistance:55,shadowResolution:1024},medium:{postProcessing:!0,ssao:{scale:.5,samples:8},samples:2,cascades:2,shadowDistance:90,shadowResolution:2048},high:{postProcessing:!0,ssao:{scale:.5,samples:8},samples:2,cascades:3,shadowDistance:120,shadowResolution:2048}},_s={...gs.medium,ssao:{scale:.25,samples:8},shadowDistance:gs.low.shadowDistance,shadowResolution:gs.low.shadowResolution,pixelRatio:.75},ec=(e,t=!1)=>t&&e===`medium`?_s:gs[e],tc=e.quality;function nc(e){return hs.includes(e??``)?e:void 0}var rc=class e{static settleMs=2500;static windowMs=4e3;static budgetMs=20;static hitchMs=25;static hitchShare=.08;static passes=6;quality=`high`;done=!1;frames=[];elapsed=0;passed=0;frame(t){if(this.done||!(t>0)||t>250||(this.elapsed+=t,this.elapsed<e.settleMs)||(this.frames.push(t),this.elapsed<e.settleMs+e.windowMs))return null;let n=[...this.frames].sort((e,t)=>e-t),r=n[Math.floor(n.length/2)],i=n.filter(t=>t>e.hitchMs).length/n.length;return this.frames=[],this.elapsed=0,this.quality===`low`?(this.done=!0,null):r<=e.budgetMs&&(this.quality!==`high`||i<=e.hitchShare)?(this.done=++this.passed>=e.passes,null):(this.passed=0,this.quality=this.quality===`high`?`medium`:`low`,this.quality)}},ic=e=>e*e*(3-2*e),R=(e,t,n)=>e+(t-e)*n,ac=(e,t)=>e.sunPath?ic(Math.min(1,Math.max(0,t/e.sunPath.seconds))):0;function oc(e,t,n,r=1){let i=n??e,a=ac(i,t),o=i.sunPath,s=l(i.sun.color),c=o?l(o.color):s,u={elevation:o?R(i.sun.elevation,o.elevation,a):i.sun.elevation,azimuth:o?R(i.sun.azimuth,o.azimuth,a):i.sun.azimuth,intensity:o?R(i.sun.intensity,o.intensity,a):i.sun.intensity,color:[0,1,2].map(e=>R(s[e],c[e],a)),shadowStrength:o?R(i.sun.shadowStrength,o.shadowStrength,a):i.sun.shadowStrength,fogStart:i.fog.start,fogEnd:i.fog.end};if(n){let t=Math.max(0,Math.min(1,1-r))*.4,i=l(e.sun.color);u.intensity=R(u.intensity,e.sun.intensity,t),u.shadowStrength=R(u.shadowStrength,e.sun.shadowStrength,t*.8),u.color=u.color.map((e,n)=>R(e,i[n],t)),u.fogStart=R(n.fog.start,e.fog.start,t),u.fogEnd=R(n.fog.end,e.fog.end,t);let a=Math.max(0,r-.9)*10;u.fogEnd*=1-.12*a}return u}var sc={from:3,full:16};function cc(e,t,n){let i=r(t,e.seconds);if(n===void 0)return i;let a=ic(Math.min(1,Math.max(0,(n-sc.from)/(sc.full-sc.from))));return Math.max(i,a)}function lc(e,t,n){let r=e===0?[1,-n,-t]:e===1?[-1,-n,t]:e===2?[t,1,n]:e===3?[t,-1,-n]:e===4?[t,-n,1]:[-t,-n,-1],i=Math.hypot(...r);return[r[0]/i,r[1]/i,r[2]/i]}var uc=(e,t)=>{let n=Math.imul(e,374761393)+Math.imul(t,668265263);return(((n=Math.imul(n^n>>>13,0x4bf19f61))^n>>>16)>>>0)/0xffffffff};function dc(e,t){let n=Math.floor(e),r=Math.floor(t),i=e-n,a=t-r,o=i*i*(3-2*i),s=a*a*(3-2*a),c=uc(n,r),l=uc(n+1,r),u=uc(n,r+1),d=uc(n+1,r+1);return c+(l-c)*o+(u-c)*s+(c-l-u+d)*o*s}var fc=(e,t)=>dc(e,t)*.5+dc(e*2.03+17,t*2.03+5)*.25+dc(e*4.1+3,t*4.1+29)*.15+dc(e*8.3+11,t*8.3+7)*.1,pc=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},z=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n];function mc(e,t,n){let r=l(e.sky.zenith),i=l(e.sky.horizon),a=l(e.sky.ground),o=t[1];if(o<0){let r=z(i,a,.6*pc(0,.3,-o)),s=e.cloudSea;if(!s)return r;let c=-o+.04,u=fc(t[0]/c*s.scale,t[2]/c*s.scale),d=Math.max(0,t[0]*n[0]+t[2]*n[2])/Math.max(.2,Math.hypot(n[0],n[2]));return z(i,z(l(s.shade),l(s.top),pc(.3,.72,u)*(.75+.25*d)),pc(.01,.22,-o))}let s=z(i,r,1-(1-o)**2.6),c=Math.max(0,t[0]*n[0]+t[1]*n[1]+t[2]*n[2]),u=o+.12,d=fc(t[0]/u*1.6,t[2]/u*1.6),f=e.sky.clouds,p=pc(1-f-.05,1-f+.35,d)*pc(.02,.25,o),m=z(z(l(e.sky.cloud),i,.35),l(e.sky.cloud),.6+.4*c);s=z(s,m,p*.9);let h=l(e.sky.glow),g=1-p*.85,_=c**6*.35*(.4+.6*g)+c**400*.9*g;return[0,1,2].map(e=>Math.min(1,s[e]+(h[e]-s[e]*.4)*_))}var hc=e=>e<=.04045?e/12.92:((e+.055)/1.055)**2.4,gc=e=>e<=.0031308?e*12.92:1.055*e**(1/2.4)-.055;function*_c(e,t,n=256,r=1,i=32){let a=[];for(let o=0;o<6;o++){let s=new Uint8Array(n*n*4);for(let a=0;a<n;a++){a%i===0&&(yield`sky`);for(let i=0;i<n;i++){let c=lc(o,(i+.5)/n*2-1,(a+.5)/n*2-1),l=mc(e,[-c[0],c[1],c[2]],t),u=(a*n+i)*4;for(let e=0;e<3;e++)s[u+e]=Math.round(Math.min(1,gc(hc(l[e])*r))*255);s[u+3]=255}}a.push(s)}return a}var el=class{capacity;positions;colors;uvs;indices;count=0;right=[1,0,0];up=[0,1,0];constructor(e){if(this.capacity=e,!Number.isInteger(e)||e<1||e*4>65535)throw Error(`Invalid billboard capacity`);this.positions=new Float32Array(e*12),this.colors=new Uint8Array(e*16).fill(255),this.uvs=new Float32Array(e*8),this.indices=new Uint16Array(e*6);for(let t=0;t<e;t++)this.uvs.set([0,0,1,0,1,1,0,1],t*8),this.indices.set([t*4,t*4+1,t*4+2,t*4,t*4+2,t*4+3],t*6)}begin(e,t){this.count=0,this.right=[e[0],e[1],e[2]],this.up=[t[0],t[1],t[2]]}add(e,t,n,r,i,a=0,o=1){if(this.count>=this.capacity||o<=0)return;let s=a*Math.PI/180,c=Math.cos(s),l=Math.sin(s),u=this.right,d=this.up,f=[(u[0]*c+d[0]*l)*r/2,(u[1]*c+d[1]*l)*r/2,(u[2]*c+d[2]*l)*r/2],p=[(d[0]*c-u[0]*l)*i/2,(d[1]*c-u[1]*l)*i/2,(d[2]*c-u[2]*l)*i/2],m=this.positions,h=this.count*12,g=[[-1,-1],[1,-1],[1,1],[-1,1]];for(let r=0;r<4;r++){let[i,a]=g[r];m[h+r*3]=e+f[0]*i+p[0]*a,m[h+r*3+1]=t+f[1]*i+p[1]*a,m[h+r*3+2]=n+f[2]*i+p[2]*a,this.colors[this.count*16+r*4+3]=Math.round(Math.min(1,o)*255)}this.count++}end(){return this.positions.fill(0,this.count*12),this.count}},tl={least:4},nl=`float stepCount = uFogScatterParams.y;`;function rl(e,t=tl.least){if(e.includes(nl)&&e.includes(`float rayLength = min(`))return e.replace(nl,`float stepCount = max(min(${t.toFixed(1)}, uFogScatterParams.y), ceil(uFogScatterParams.y * sqrt(rayLength / uFogParams.w)));`)}function il(e){let t=T(e),n=t?.get(`volumetricFogPS`),r=n&&rl(n);return!t||!r?!1:(t.set(`volumetricFogPS`,r),!0)}var al={stopUnder:32,widths:[2.2,4.9,9.5,24],smallest:64};function ol(e,t,n=al){let r=Math.min(e,t),i=0;if(r<n.smallest)return 0;do r=Math.floor(r/2),i++;while(r>=n.stopUnder);return i}var sl=e=>{let t=0;for(let n=0;n<e;n++)t+=4**-n;return Math.sqrt(t)},cl=e=>e.toFixed(5),ll=(e=al.widths)=>`
uniform sampler2D sourceTexture;
varying vec2 uv0;
void main() {
  ivec2 size = textureSize(sourceTexture, 0);
  ivec2 here = ivec2(gl_FragCoord.xy);
  const vec4 falloff = vec4(${e.map(e=>cl(-1/(2*e*e))).join(`, `)});
  mat4x3 sum = mat4x3(0.0);
  vec4 weight = vec4(0.0);
  for (int y = 0; y < size.y; y++) {
    for (int x = 0; x < size.x; x++) {
      vec2 d = vec2(x - here.x, y - here.y);
      vec4 w = exp(dot(d, d) * falloff);
      sum += outerProduct(texelFetch(sourceTexture, ivec2(x, y), 0).rgb, w);
      weight += w;
    }
  }
  gl_FragColor = vec4(texelFetch(sourceTexture, here, 0).rgb + sum * (1.0 / weight), 1.0);
}
`,ul=e=>`
${Array.from({length:e},(e,t)=>`uniform sampler2D bmGlow${t};`).join(`
`)}
varying vec2 uv0;
vec3 tent(sampler2D map, float width) {
  vec2 d = width / vec2(textureSize(map, 0));
  vec3 sum = texture2D(map, uv0).rgb * 0.25;
  sum += (texture2D(map, uv0 + vec2(d.x, 0.0)).rgb + texture2D(map, uv0 - vec2(d.x, 0.0)).rgb +
          texture2D(map, uv0 + vec2(0.0, d.y)).rgb + texture2D(map, uv0 - vec2(0.0, d.y)).rgb) * 0.125;
  sum += (texture2D(map, uv0 + d).rgb + texture2D(map, uv0 - d).rgb +
          texture2D(map, uv0 + vec2(d.x, -d.y)).rgb + texture2D(map, uv0 + vec2(-d.x, d.y)).rgb) * 0.0625;
  return sum;
}
void main() {
  gl_FragColor = vec4(${Array.from({length:e},(e,t)=>`tent(bmGlow${t}, ${cl(sl(t+1))})`).join(` + `)}, 1.0);
}
`,dl=class extends pt{textures;ids;constructor(e,t,n,r,i){super(e),this.textures=i,T(e).set(`${t}PS`,n),this.shader=ot.createShader(e,{uniqueName:t,attributes:{aPosition:en},vertexChunk:`quadVS`,fragmentChunk:`${t}PS`}),this.ids=r.map(t=>e.scope.resolve(t))}execute(){this.ids.forEach((e,t)=>e.setValue(this.textures[t])),super.execute()}};function fl(e,t){if(!e||!t.isWebGL2||!T(t)||!ot||[`frameUpdate`,`calcMipLevels`,`createRenderPasses`,`destroyRenderPasses`,`destroyRenderTargets`].some(t=>typeof e[t]!=`function`))return!1;let n=e.frameUpdate.bind(e),r=e.calcMipLevels.bind(e),i=e.createRenderPasses.bind(e),a=!1;return e.frameUpdate=()=>{let{width:t,height:r}=e._sourceTexture,i=ol(t,r)>0;i!==a&&(e.destroyRenderPasses(),e.destroyRenderTargets(1),a=i),n()},e.calcMipLevels=(e,t,n)=>a?ol(e,t)+1:r(e,t,n),e.createRenderPasses=n=>{if(!a)return i(n);let r=n-1,o=e.renderTargets,s=o[r-1].colorBuffer,c=o[r];i(r);for(let t of e.beforePasses.splice(r))t.destroy();let l=new dl(t,`BmGlowWide`,ll(),[`sourceTexture`],[s]);l.init(c,{resizeSource:s,scaleX:1,scaleY:1}),l.setClearColor(ft.BLACK);let u=[...o.slice(1,r-1),c].map(e=>e.colorBuffer),d=new dl(t,`BmGlowLayers${u.length}`,ul(u.length),u.map((e,t)=>`bmGlow${t}`),u);d.init(o[0]),d.blendState=an.ADDBLEND,e.beforePasses.push(l,d)},!0}var pl={start:30,end:60},ml=`ao = pow(ao, uPower);`,hl=`vec3 normal = computeViewSpaceNormal(origin, uv);`;function gl(e,t=pl){if(!e.includes(ml)||!e.includes(`highp vec3 origin`)||!e.includes(hl))return;let[n,r]=[t.start.toFixed(1),t.end.toFixed(1)];return e.replace(ml,`${ml}
		ao = mix(ao, 1.0, smoothstep(${n}, ${r}, abs(origin.z)));`).replace(hl,`if (abs(origin.z) >= ${r}) {
			gl_FragColor = vec4(1.0);
			return;
		}
		${hl}`)}function _l(e,t,n){let r=T(t),i=ot;if(!e||!r||!i)return!1;let a=r.get(`ssaoPS`),o=a&&gl(a);if(!o)return!1;r.set(`ssaoFadedPS`,o);let s=new Map,c=i.addScreenDepthChunkDefines(n.shaderParams,s);return e.shader=i.createShader(t,{uniqueName:`SsaoFadedShader${c}`,attributes:{aPosition:en},vertexChunk:`quadVS`,fragmentChunk:`ssaoFadedPS`,fragmentDefines:s}),!0}var eu={viewModelDepth:1.15,stillBlend:.09,movingBlend:.22,fastPixels:24,jumpPixels:48,edgeFade:.8,clipSigma:1.25,extraSharpness:.1,jitter:1},B=e=>e.toFixed(4);function tu(e=eu){return`
#include "sampleCatmullRomPS"
#include "screenDepthPS"
${ir}
${_a}
uniform sampler2D sourceTexture;
uniform sampler2D historyTexture;
uniform mat4 matrix_viewProjectionPrevious;
uniform mat4 matrix_viewProjectionInverse;
uniform vec4 jitters;
uniform vec2 textureSize;
uniform float taaFresh;
uniform vec4 bmPrint;
varying vec2 uv0;

vec2 reproject(vec2 uv, float depth) {
  vec4 ndc = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  ndc.xy -= jitters.xy;
  vec4 world = matrix_viewProjectionInverse * ndc;
  world /= world.w;
  vec4 previous = matrix_viewProjectionPrevious * world;
  return (previous.xy / previous.w) * 0.5 + 0.5;
}

vec3 toYCoCg(vec3 c) {
  return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25)));
}
vec3 fromYCoCg(vec3 c) {
  return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z);
}

// Pulls q toward the box centre until it lies inside the box (clipping keeps
// the hue of the history where clamping per channel would shift it).
vec3 clipToBox(vec3 lo, vec3 hi, vec3 q) {
  vec3 centre = 0.5 * (hi + lo);
  vec3 extent = 0.5 * (hi - lo) + 1e-5;
  vec3 offset = q - centre;
  vec3 units = abs(offset / extent);
  float far = max(units.x, max(units.y, units.z));
  return far > 1.0 ? centre + offset / far : q;
}

void main() {
  vec4 source = texture2D(sourceTexture, uv0);
  float linearDepth = getLinearScreenDepth(uv0);
  vec3 lit, air;
  bmGlow(uv0, linearDepth, lit, air);
  source.rgb = bmGlowOn(source.rgb, lit, air);
  vec3 current = toYCoCg(source.rgb);
  vec3 m1 = vec3(0.0);
  vec3 m2 = vec3(0.0);
  for (float x = -1.0; x <= 1.0; ++x) {
    for (float y = -1.0; y <= 1.0; ++y) {
      vec3 s = toYCoCg(bmGlowOn(texture2D(sourceTexture, uv0 + vec2(x, y) / textureSize).rgb, lit, air));
      m1 += s;
      m2 += s * s;
    }
  }
  vec3 mean = m1 / 9.0;
  vec3 sigma = sqrt(max(m2 / 9.0 - mean * mean, vec3(0.0)));

  bool viewModel = linearDepth < ${B(e.viewModelDepth)};
  vec2 historyUv = viewModel ? uv0 : reproject(uv0, delinearizeDepth(linearDepth));
  bool outside = historyUv.x < 0.0 || historyUv.x > 1.0 || historyUv.y < 0.0 || historyUv.y > 1.0;
  bool broken = false;
  float edge = bmPrint.x > 0.5 ? bmPrintEdge(uv0, broken) : 0.0;
  if (outside || taaFresh > 0.5) {
    gl_FragColor = vec4(source.rgb, edge);
    return;
  }

  vec4 before = SampleTextureCatmullRom(TEXTURE_PASS(historyTexture), historyUv, textureSize);
  vec3 history = toYCoCg(max(before.rgb, vec3(0.0)));
  history = clipToBox(mean - ${B(e.clipSigma)} * sigma, mean + ${B(e.clipSigma)} * sigma, history);

  float pixels = length((uv0 - historyUv) * textureSize);
  float blend = mix(${B(e.stillBlend)}, ${B(e.movingBlend)}, clamp(pixels / ${B(e.fastPixels)}, 0.0, 1.0));
  // What was there before a burst is too dark now: kept, it left dark specks in the grass.
  float fresh = max(blend, bmGlowRise * clamp(lit.r * 8.0, 0.0, 1.0));
  float wCurrent = fresh / (1.0 + current.x);
  float wHistory = (1.0 - fresh) / (1.0 + history.x);
  vec3 resolved = (current * wCurrent + history * wHistory) / (wCurrent + wHistory);
  // No clipping box holds the edges, so what they were must go at once where
  // nothing is broken now, and wherever the view has jumped.
  float renew = pixels > ${B(e.jumpPixels)} ? 1.0 : broken ? blend : ${B(e.edgeFade)};
  gl_FragColor = vec4(max(fromYCoCg(resolved), vec3(0.0)), clamp(mix(before.a, edge, renew), -1.0, 1.0));
}
`}function nu(e,t){e.historyTextures.forEach((n,r)=>{e.historyRenderTargets[r].destroy(),n.destroy();let i=e.historyTextures[r]=new w(t,{name:`TAA history with edges ${r}`,width:4,height:4,format:12,mipmaps:!1,minFilter:1,magFilter:1,addressU:1,addressV:1});e.historyRenderTargets[r]=new ct({colorBuffer:i,depth:!1})}),e.historyTexture=e.historyTextures[0],e.init(e.historyRenderTargets[0],{resizeSource:e.sourceTexture})}function ru(e,t,n){let r=T(t),i=ot;if(!e||!r||!i||typeof e.before!=`function`||!r.get(`sampleCatmullRomPS`)||!r.get(`screenDepthPS`))return!1;r.set(`bmTaaResolvePS`,tu());let a=new Map,o=i.addScreenDepthChunkDefines(n.shaderParams,a);e.shader=i.createShader(t,{uniqueName:`BmTaaResolveShader${o}`,attributes:{aPosition:en},vertexChunk:`quadVS`,fragmentChunk:`bmTaaResolvePS`,fragmentDefines:a}),e.historyTextures.length&&nu(e,t);let s=t.scope.resolve(`taaFresh`),c=e.before.bind(e),l=0,u=0;return e.before=()=>{c(),ro(t).aim(n.camera);let{width:r,height:i}=e.sourceTexture;s.setValue(+(r!==l||i!==u)),l=r,u=i},!0}var iu=typeof location<`u`&&new URLSearchParams(location.search).has(`depthPrepass`);function au(e){let t=gt?.prototype;return!iu&&e.isWebGL2&&!!t&&[`createRenderTarget`,`setupScenePrepass`,`setupScenePass`,`setupSsaoPass`,`sanitizeOptions`,`frameUpdate`,`reset`].every(e=>typeof t[e]==`function`)}var ou=class extends gt{get hooks(){return this}wantsResolvedDepth(){let e=this.hooks.options;return!!e&&e.prepassEnabled&&!e.stencil&&e.ssaoType!==`lighting`}sanitizeOptions(e){let t=super.sanitizeOptions(e);return t.sceneTextureDepth&&t.samples===1&&!t.stencil&&t.ssaoType!==`lighting`&&(t.sceneTextureDepth=!1,t.prepassEnabled=!0),t}createRenderTarget(e,t,n,r,i){if(e!==`SceneColor`||!t||!this.wantsResolvedDepth())return super.createRenderTarget(e,t,n,r,i);let a=this.app.graphicsDevice,o=super.createRenderTarget(e,!1,!1,r,i),s=[...o._colorBuffers];return o.destroy(),this.resolvedDepth=new w(a,{name:`SceneResolvedDepth`,width:4,height:4,format:16,mipmaps:!1,minFilter:0,magFilter:0,addressU:1,addressV:1}),new ct({name:e,colorBuffers:s,depthBuffer:this.resolvedDepth,samples:r})}setupScenePrepass(e){if(!this.resolvedDepth)return super.setupScenePrepass(e);let t=this.cameraComponent.shaderParams;t.sceneDepthMapLinear=!1,t.sceneDepthMapPacked=!1,t.sceneDepthMapReciprocal=!1}setupScenePass(e){let t=super.setupScenePass(e),n=this.hooks.scenePass;return this.resolvedDepth&&n&&(n.depthStencilOps.storeDepth=!0,n.depthStencilOps.resolveDepth=!0),t}setupSsaoPass(e){super.setupSsaoPass(e),_l(this.hooks.ssaoPass,this.app.graphicsDevice,this.cameraComponent)}setupBloomPass(e,t){super.setupBloomPass(e,t),A(`shortbloom`)&&fl(this.hooks.bloomPass,this.app.graphicsDevice)}setupVolumetricFogPass(e){this.resolvedDepth&&e.samples===1&&(this.hooks.rtSceneColor??=new ct({name:`SceneColorOnly`,colorBuffers:[this.hooks.sceneTexture],depth:!1})),super.setupVolumetricFogPass(e),A(`shaftsteps`)&&il(this.app.graphicsDevice)}setupTaaPass(e){let t=super.setupTaaPass(e),n=this.hooks.taaPass;return ru(n,this.app.graphicsDevice,this.cameraComponent),n?.historyTexture??t}frameUpdate(){if(super.frameUpdate(),this.eyePass?.turn(),!this.resolvedDepth)return;let e=this.hooks.scenePass,t=e.options.resizeSource??this.app.graphicsDevice.backBuffer;this.hooks.rtSceneColor?.resize(Math.floor(t.width*e.scaleX),Math.floor(t.height*e.scaleY));let n=this.app.graphicsDevice;n.scope.resolve(`uSceneDepthMap`).setValue(this.resolvedDepth),this.cameraComponent.camera.publishSceneDepthMap?.(this.resolvedDepth,n.renderVersion)}collectPasses(){let e=super.collectPasses(),t=this.hooks,n=this.app.graphicsDevice;if(!mn()||!tr(n)||!t.sceneTexture)return e;this.eyePass??=new nr(n,t.sceneTexture);let r=e.indexOf(t.composePass);return e.splice(r<0?e.length:r,0,this.eyePass),e}reset(){this.eyePass?.destroy(),this.eyePass=null,this.resolvedDepth=null,super.reset()}},su=class extends tn{createRenderPass(){let e=this;return au(e.app.graphicsDevice)?new ou(e.app,this,e.cameraComponent,e.options):super.createRenderPass()}get eyePass(){let e=this.renderPassCamera;return e instanceof ou?e.eyePass??void 0:void 0}get resolvedDepth(){let e=this.renderPassCamera;return e instanceof ou&&!!e.resolvedDepth&&!e.prePass}};function cu(e,t=!0){return t?{bloom:e?.5:.45,bloomThreshold:e?.65:.8,sharpness:.2,grain:e?.022:.014,dither:!0}:{bloom:0,bloomThreshold:0,sharpness:0,grain:0,dither:!1}}var lu=()=>{let e=typeof location>`u`?null:new URLSearchParams(location.search).get(`bloom`),[t,n]=(e??``).split(`,`).map(Number);return e===null||!Number.isFinite(t)?void 0:{intensity:Math.max(0,t),threshold:Number.isFinite(n)?Math.max(0,n):void 0}},uu=()=>typeof location>`u`||new URLSearchParams(location.search).get(`finish`)!==`0`;function du(e){if(e.grain<=0&&!e.dither)return{declarations:``,end:``};let t=[`{`,`  vec3 finishG = pow(max(result, vec3(0.0)), vec3(1.0 / 2.2));`,`  vec2 finishPx = gl_FragCoord.xy;`];return e.grain>0&&t.push(`  vec2 finishSeed = finishPx + fract(uFinishTime * vec2(7.31, 3.17)) * vec2(311.7, 173.3);`,`  float finishN = finishHash(finishSeed) + finishHash(finishSeed + 57.3) - 1.0;`,`  float finishL = dot(finishG, vec3(0.299, 0.587, 0.114));`,`  finishG += finishN * ${e.grain.toFixed(4)} * mix(1.0, 0.3, smoothstep(0.25, 0.9, finishL)) * (0.35 + 0.65 * smoothstep(0.0, 0.08, finishL));`),e.dither&&t.push(`  finishG += (finishHash(finishPx * 1.37 + 11.0) + finishHash(finishPx * 0.71 + 3.0) - 1.0) / 255.0;`),t.push(`  result = pow(max(finishG, vec3(0.0)), vec3(2.2));`,`}`),{declarations:`
uniform float uFinishTime;
float finishHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`,end:t.join(`
`)}}var fu=new WeakSet;function pu(e,t,n){let r=lu();t.bloom.intensity=r?.intensity??n.bloom,t.bloom.threshold=r?.threshold??n.bloomThreshold,t.rendering.sharpness=n.sharpness;let i=e.graphicsDevice,a=T(i);if(!a)return;let o=du(n);if(a.set(`composeDeclarationsPS`,ar+o.declarations),a.set(`composeMainEndPS`,or+o.end),n.grain>0&&!fu.has(e)){fu.add(e);let t=i.scope.resolve(`uFinishTime`),n=0;e.on(`update`,e=>{n=(n+e)%1e3,t.setValue(n)})}}var mu={pictures:16,patience:240},hu=class{device;timer;times=[];waiting=[];asked=!1;open=!1;seen=0;constructor(e,t){this.device=e,this.timer=t}ask(){return this.timer?(this.asked=!0,this.times.length>=mu.pictures?[...this.times].sort((e,t)=>e-t)[this.times.length>>1]:this.seen>mu.patience?null:void 0):null}rest(){this.asked=!1,this.times=[],this.seen=0}begin(){let{gl:e,gpuProfiler:t}=this.device;if(!e||!this.timer||t?.enabled||(this.collect(e,this.timer),!this.asked||this.times.length+this.waiting.length>=mu.pictures))return;let n=e.createQuery();n&&(e.beginQuery(this.timer.TIME_ELAPSED_EXT,n),this.waiting.push(n),this.open=!0)}end(){this.asked&&this.seen++;let{gl:e,gpuProfiler:t}=this.device;t?.enabled?this.asked&&t.frameTime&&this.times.push(t.frameTime):this.open&&e.endQuery(this.timer.TIME_ELAPSED_EXT),this.open=!1}collect(e,t){if(!this.waiting.length)return;let n=e.getParameter(t.GPU_DISJOINT_EXT);for(;this.waiting.length&&(n||e.getQueryParameter(this.waiting[0],e.QUERY_RESULT_AVAILABLE));){let t=this.waiting.shift();!n&&this.asked&&this.times.push(e.getQueryParameter(t,e.QUERY_RESULT)/1e6),e.deleteQuery(t)}}},gu=new WeakMap;function _u(e){let t=gu.get(e);if(!t){let n=e.graphicsDevice;t=new hu(n,n.gl?.getExtension(`EXT_disjoint_timer_query_webgl2`)??null),e.on(`prerender`,t.begin,t),e.on(`postrender`,t.end,t),gu.set(e,t)}return t}var ed={maxPixelRatio:2,targetFps:60,steps:4,window:45,missAt:1.12,pacedMissAt:1.06,bigMissAt:1.6,keepAt:1.04,keepWindows:2,barMs:8e3,maxBarMs:12e4,fits:1.1,fitsAgain:.8,askAgainMs:1e4},td=[240,165,144,120,100,90,75,60,50,30];function nd(e){let t=1e3/60;for(let n of td)Math.abs(1e3/n-e)<Math.abs(t-e)&&(t=1e3/n);return t}var rd=(e,t=ed)=>Math.max(1,Math.min(t.maxPixelRatio,e||1)),id=class{maxRatio;rules;gauge;floor;level=0;samples=[];refreshMs;kept=0;clock=0;barredUntil=new Map;barMs;dropped=new Set;constructor(e,t=ed,n){this.maxRatio=e,this.rules=t,this.gauge=n,this.maxRatio=Math.max(1,e),this.floor=1/this.maxRatio,this.barMs=t.barMs}get scale(){return this.scaleAt(this.level)}scaleAt(e){return this.floor>=1?1:this.floor+(1-this.floor)*e/this.rules.steps}fits(e,t){let n=this.gauge?this.gauge.ask():null;if(n===void 0)return;let r=(this.scaleAt(e)/this.scale)**2;return n===null||n*r<=t*(this.dropped.has(e)?this.rules.fitsAgain:this.rules.fits)}get pixelRatio(){return this.scale*this.maxRatio}get room(){return{less:this.level>0,more:this.floor<1&&this.level<this.rules.steps}}get refresh(){return this.refreshMs}frame(e,t,n,r=!1){if(!(e>0)||e>250||(this.clock+=e,this.samples.push(e),this.samples.length<this.rules.window))return;let i=[...this.samples].sort((e,t)=>e-t),a=this.samples.reduce((e,t)=>e+t,0)/this.samples.length;this.samples=[];let o=nd(i[Math.floor(i.length*.1)]);if(this.refreshMs=Math.min(this.refreshMs??o,o),!t||this.floor>=1){this.kept=0,this.gauge?.rest();return}let s=n??Math.max(this.refreshMs,1e3/this.rules.targetFps),c=n?this.rules.pacedMissAt:this.rules.missAt,l=this.level;if(a>s*c&&this.level>0){let e=a>s*this.rules.bigMissAt?2:1;this.barredUntil.set(this.level,this.clock+this.barMs),this.dropped.add(this.level),this.barMs=Math.min(this.rules.maxBarMs,this.barMs*2),this.level=Math.max(0,this.level-e),this.kept=0}else if(a<s*this.rules.keepAt&&!r){this.kept++;let e=this.level+1;if(this.kept>=this.rules.keepWindows&&e<=this.rules.steps&&(this.barredUntil.get(e)??0)<=this.clock){let t=this.fits(e,s);if(t===void 0)return;t?this.level=e:this.barredUntil.set(e,this.clock+this.rules.askAgainMs),this.kept=0}}else this.kept=0;return this.kept||this.gauge?.rest(),this.level===l?void 0:this.scale}},ad=()=>typeof location>`u`||new URLSearchParams(location.search).get(`dynres`)!==`0`,od={extinction:.5,ambientIntensity:.15},sd={trenches:{density:.006,heightFalloff:.09,anisotropy:.6,intensity:.9,maxDistance:140,steps:20,scale:.5},"spring-offensive":{density:.0055,heightFalloff:.08,anisotropy:.6,intensity:.9,maxDistance:150,steps:20,scale:.5},verdun:{density:.005,heightFalloff:.08,anisotropy:.55,intensity:.8,maxDistance:130,steps:20,scale:.5}},cd=e=>{let n=typeof location<`u`?new URLSearchParams(location.search).get(`shafts`):null;return n===`1`||n!==`0`&&!!e&&!!t(e).lightShafts};function ld(e,t){let n=e.patientShaders;e.patientShaders=!1;try{return t()}finally{e.patientShaders=n}}function ud(e){let t=lt.generateLightingSource(e),n=lt.generateAtlas(t);return t.destroy(),n}var dd=new WeakSet;function fd(e,t,n){if(!t.extParallelShaderCompile||!e.patientShaders||dd.has(t))return;dd.add(t);let r=n();ud(r).destroy(),r.destroy()}var V={height:160,tile:300,speed:4,shadow:.16,opacity:.55},pd=()=>oi(`clouds`),md=(e,t,n)=>t||n?0:Math.max(0,Math.min(1,e.sky.clouds));function hd(e=256,t=.6){let n=new Uint8Array(e*e*4),r=(e,t,n)=>{let r=Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453;return r-Math.floor(r)},i=(e,t,n)=>{let i=e*n,a=t*n,o=Math.floor(i),s=Math.floor(a),c=i-o,l=a-s,u=c*c*(3-2*c),d=l*l*(3-2*l),f=r(o,s,n),p=r(o+1,s,n),m=r(o,s+1,n),h=r(o+1,s+1,n);return f+(p-f)*u+(m-f)*d+(f-p-m+h)*u*d},a=1-t*.75;for(let t=0;t<e;t++)for(let r=0;r<e;r++){let o=r/e,s=t/e,c=i(o,s,4)*.5+i(o,s,8)*.25+i(o,s,16)*.15+i(o,s,32)*.1,l=Math.max(0,Math.min(1,(c-a)/.22));n.set([255,255,255,Math.round(l*255)],(t*e+r)*4)}return n}var gd=class{texture;entity;material;shadow=new Float32Array(4);sun=new Float32Array(3);height;radius;constructor(e,t,n,r,i){this.texture=r,this.height=Math.min(V.height,i*.5),this.radius=Math.sqrt(i*i-this.height*this.height)*.95;let a=e.graphicsDevice,o=this.material=new rn;o.useLighting=!1,o.useSkybox=!1,o.useFog=!1,o.diffuse=new ft(0,0,0),o.emissive=new ft().fromString(n.sky.cloud),o.emissiveIntensity=1.15,o.opacityMap=this.texture,o.opacityMapChannel=`a`,o.opacity=V.opacity,o.opacityVertexColor=!0,o.opacityVertexColorChannel=`a`,o.blendType=2,o.depthWrite=!1,o.cull=0,o.update();let s=this.radius,c=V.tile,l=[],u=[],d=[],f=[],p=[0,.35,.6,.8,1];l.push(0,0,0),u.push(0,0),d.push(1,1,1,1);for(let e=1;e<p.length;e++)for(let t=0;t<32;t++){let n=t/32*Math.PI*2,r=Math.cos(n)*p[e]*s,i=Math.sin(n)*p[e]*s;l.push(r,0,i),u.push(r/c,i/c),d.push(1,1,1,1-Math.max(0,Math.min(1,(p[e]-.5)/.5))**1.5)}for(let e=0;e<32;e++)f.push(0,1+e,1+(e+1)%32);for(let e=1;e<p.length-1;e++)for(let t=0;t<32;t++){let n=1+(e-1)*32+t,r=1+(e-1)*32+(t+1)%32;f.push(n,n+32,r+32,n,r+32,r)}let m=new st(a);m.setPositions(l),m.setNormals(l.map((e,t)=>t%3==1?-1:0)),m.setUvs(0,u),m.setColors(d),m.setIndices(f),m.update(4),this.entity=new mt(`cloud layer`);let h=new nn(m,o,this.entity);h.cull=!1,this.entity.addComponent(`render`,{meshInstances:[h],castShadows:!1,receiveShadows:!1}),t.addChild(this.entity)}update(e,t,n,r,i,a){let o=V.tile,s=t.x*V.speed*e%o,c=t.z*V.speed*e%o,l=Math.round((n.x-s)/o)*o+s,u=Math.round((n.z-c)/o)*o+c;this.entity.setPosition(l,this.height,u),this.shadow[0]=(-l/o%1+1)%1,this.shadow[1]=(-u/o%1+1)%1,this.shadow[2]=1/o,this.shadow[3]=i?V.shadow:0;let d=Math.max(.15,r.y);this.sun[0]=r.x/d,this.sun[1]=this.height,this.sun[2]=r.z/d,a.scope.resolve(`cloud_shadow`).setValue(this.shadow),a.scope.resolve(`cloud_sun`).setValue(this.sun)}},_d={color:`#a9bfe6`,intensity:1.2,range:19};function ef(e){let t=e.joint(`night lamps`,e.mapRoot),n=e.look.nightVision??(e.map.hold&&_d);if(n&&(e.nightVision=e.joint(`night vision`,e.app.root),e.nightVision.addComponent(`light`,{type:`omni`,color:E(n.color),intensity:e.map.night?n.intensity:0,range:n.range,castShadows:!1})),e.flareRigs=Array.from({length:3},()=>{let n=e.joint(`flare light`,t);n.addComponent(`light`,{type:`omni`,color:E(`#eaf4d6`),intensity:0,range:70,castShadows:!1});let r=(n,r)=>{let i=e.joint(n,t);return i.addComponent(`render`,{type:`plane`,material:e.dustMaterial(r,!0),castShadows:!1,receiveShadows:!1}),i},i={light:n,core:r(`flare`,`#ffffff`),halo:r(`flare halo`,`#dcefc6`)};return i.light.enabled=i.core.enabled=i.halo.enabled=!1,i}),e.burstLights=Array.from({length:3},()=>{let n=e.joint(`burst light`,t);return n.addComponent(`light`,{type:`omni`,color:E(`#ffd9a0`),intensity:0,range:40,castShadows:!1,mask:3}),n.enabled=!1,{light:n,bornAt:-1e9,radius:0}}),e.craterGlows=Array.from({length:6},()=>{let n=e.joint(`crater embers`,t);return n.addComponent(`render`,{type:`plane`,material:e.dustMaterial(`#ff6a20`,!0),castShadows:!1,receiveShadows:!1}),n.enabled=!1,n}),!e.map.night)return;let r={brazier:[`#ff8a3a`,2],lantern:[`#ffc878`,.9],flag:[`#ffdca8`,.8]};for(let n of fe(e.map)){let[i,a]=r[n.kind];e.joint(`${n.kind} light`,t,n.x,n.y+.25,n.z).addComponent(`light`,{type:`omni`,color:E(i),intensity:a,range:n.radius*1.35,castShadows:!1}),n.kind===`flag`&&(e.cube(`flag lamp`,n.x+.09,n.y,n.z,.1,.15,.1,`#000000`,!1,t).render.material=e.glowMaterial(`#ffd9a0`),e.cube(`flag lamp cap`,n.x+.09,n.y+.1,n.z,.13,.04,.13,`#2a2621`,!1,t))}let i=_([...ge(e.map),...e.map.mission?.id===`lights-out`?sn(e.map):[]]),a=new st(e.app.graphicsDevice);a.setPositions(i.positions),a.setNormals(i.normals),a.setColors(i.colors),a.setIndices(i.indices),a.update(4);let o=e.joint(`lane tape`,t),s=new nn(a,e.paintedMaterial(),o);s.castShadow=!1,o.addComponent(`render`,{meshInstances:[s],castShadows:!1})}function tf(e,t,n,r,i,a){let o=new el(r),s=new st(e.app.graphicsDevice),c=e.dustMaterial(i);c.opacity=a,c.opacityVertexColor=!0,c.opacityVertexColorChannel=`a`,c.update(),s.setPositions(o.positions),s.setUvs(0,o.uvs),s.setColors32(o.colors),s.setIndices(o.indices),s.update(4);let l=e.joint(t,n),u=new nn(s,c,l);return u.castShadow=!1,u.cull=!1,l.addComponent(`render`,{meshInstances:[u],castShadows:!1,receiveShadows:!1}),{buffer:o,mesh:s}}function nf(e,t){let n=e.camera.right,r=e.camera.up;return t.buffer.begin([n.x,n.y,n.z],[r.x,r.y,r.z]),t.buffer}function rf(e,t){t.buffer.end(),t.mesh.setPositions(t.buffer.positions),t.mesh.setColors32(t.buffer.colors),t.mesh.update(4,!1)}function af(e){let t=e.look.atmosphere,n=e.joint(`atmosphere`,e.mapRoot),r=ae(e.map,t.fieldWidth),i=tt(e.map),a=ce(et(e.map)),o=new st(e.app.graphicsDevice);o.setPositions(a.positions),o.setNormals(a.normals),o.setColors(a.colors),o.setIndices(a.indices),o.update(4);let s=e.joint(`cloth on wire`,n),c=new nn(o,e.paintedMaterial(),s);c.castShadow=!1,s.addComponent(`render`,{meshInstances:[c],castShadows:!1}),e.atmosphere={root:n,banks:r,sites:i,fieldMist:e.billboards(`field mist`,n,r.filter(e=>!e.trench).length||1,`#bcc1c3`,t.fieldMist),trenchMist:e.billboards(`trench mist`,n,r.filter(e=>e.trench).length||1,`#b4b9bb`,t.trenchMist),brazierSmoke:e.billboards(`brazier smoke`,n,Math.max(1,i.length*6),`#9c9d99`,.22),craterSmoke:e.billboards(`smouldering craters`,n,30,`#5e5a55`,.34),smoulders:Array.from({length:6},()=>({at:null,bornAt:-1e9})),cloth:a,clothMesh:o},n.enabled=e.quality!==`low`}function of(e,t,n){let r=e.atmosphere;if(!r?.root.enabled)return;let s=e.drawTick(t,n)+1,c=s/30,l=e.camera.getPosition(),u=i(e.map).depth+30,d=e.look.atmosphere.fieldWidth??64,f=e.wind,p=c*nt(f.strength)*.25,m=(e,t)=>((e+t/2)%t+t)%t-t/2,h=e.beginBillboards(r.fieldMist),g=e.beginBillboards(r.trenchMist);r.banks.forEach((t,n)=>{let r=t.x,i=t.z,o=t.y;if(t.trench){let e=Math.sin(c*.2+n)*1.2;r+=f.dir.x*e,i+=f.dir.z*e}else{let n=p*(t.drift/.4);r=m(t.x+f.dir.x*n,d),i=m(t.z+f.dir.z*n,u),o+=a(r,i,e.map)-a(t.x,t.z,e.map)}Math.hypot(r-l.x,o-l.y,i-l.z)>7&&(t.trench?g:h).add(r,o,i,t.w,t.h,n*23%9-4)}),e.endBillboards(r.fieldMist),e.endBillboards(r.trenchMist);let _=e.beginBillboards(r.brazierSmoke);r.sites.forEach((t,n)=>{let r=o(t.x,t.z,e.map)+.6;for(let e=0;e<6;e++){let i=(c*.09+e/6+n*.37)%1,a=.5+i*1.9,o=i*on(f,c,t.x,t.z)*1.6,s=Math.sin(c*.7+e)*.15;_.add(t.x+f.dir.x*o-f.dir.z*s,r+i*6.5,t.z+f.dir.z*o+f.dir.x*s+Math.sin(e*2.3+n)*.2,a,a*1.2,e*41+n*17)}}),e.endBillboards(r.brazierSmoke);let v=e.beginBillboards(r.craterSmoke);for(let e of r.smoulders){let t=Math.max(0,1-(s-e.bornAt)/30/25);if(!(!e.at||t<=0))for(let n=0;n<5;n++){let r=(c*.07+n/5)%1,i=.9+r*3.4,a=r*on(f,c,e.at.x,e.at.z)*2.4;v.add(e.at.x+f.dir.x*a,e.at.y+.3+r*7,e.at.z+f.dir.z*a+Math.sin(n*1.9)*.4,i,i*1.15,n*53,t)}}e.endBillboards(r.craterSmoke),r.cloth.update(c,f),r.clothMesh.setPositions(r.cloth.positions),r.clothMesh.setNormals(r.cloth.normals),r.clothMesh.update(4,!1)}function sf(e,t,n){let r=e.camera.getPosition(),i=e.drawTick(t,n)+1;e.nightVision?.setPosition(r.x,r.y+1.4,r.z);let a=t.flares.flares.map(e=>({at:it(e,i),strength:rt(e,i)})).filter(e=>!!e.at).sort((e,t)=>Math.hypot(e.at.x-r.x,e.at.z-r.z)-Math.hypot(t.at.x-r.x,t.at.z-r.z));e.flareRigs.forEach((t,n)=>{let r=a[n];if(t.light.enabled=t.core.enabled=t.halo.enabled=!!r,!r)return;let{at:i,strength:o}=r;t.light.setPosition(i.x,i.y,i.z),t.light.light.intensity=9*o*(e.map.hold?ff.flare:e.look.flare??1),t.light.light.range=Math.hypot(i.y,at.radius)+6;for(let[n,r,a]of[[t.core,2.2,1],[t.halo,15,.3]])n.setPosition(i.x,i.y,i.z),e.faceCamera(n),n.setLocalScale(r,1,r),n.render.meshInstances[0].setParameter(`material_opacity`,a*o)});for(let t of e.burstLights){let e=i-t.bornAt;t.light.enabled=e>=0&&e<se.burstTicks,t.light.enabled&&(t.light.light.intensity=16*(1-e/se.burstTicks)**2)}e.craterGlows.forEach((t,n)=>{let r=e.atmosphere?.smoulders[n],a=r?.at?(i-r.bornAt)/30:1/0;t.enabled=a<20,!r?.at||a>=20||(t.setPosition(r.at.x,r.at.y+.25,r.at.z),e.faceCamera(t),t.setLocalScale(2.4,1,1.2),t.render.meshInstances[0].setParameter(`material_opacity`,.55*(1-a/20)*(.85+.15*Math.sin(i*.4+n))))})}function cf(e,t,n){let r=e.backdrop;if(!r?.life.enabled)return;let i=e.drawTick(t,n)+1,a=i/30,{balloons:o,smoke:s}=v(e.map);r.balloons.forEach((e,t)=>{let n=o[t];e.setPosition(n.x,n.y+Math.sin(a*.31+t*2)*1.4,n.z),e.setEulerAngles(Math.sin(a*.23+t)*2,n.yaw*180/Math.PI+Math.sin(a*.07+t)*6,0)});let c=e.beginBillboards(r.smoke),l=.45+1.3*e.wind.strength;for(let t of s){let n=h(e.map,t.x,t.z);for(let r=0;r<12;r++){let i=(a*.035+r/12)%1,o=(4+i*16)*t.scale,s=i**1.4*16*t.scale*l;c.add(t.x+s*e.wind.dir.x,n+i*40*t.scale,t.z+s*e.wind.dir.z+Math.sin(r*2.1)*2,o,o*1.1,r*37)}}e.endBillboards(r.smoke);let u=m(e.map,t.tick-45,t.tick+1);r.flashes.forEach((t,n)=>{let r=u[u.length-1-n],a=r?(i-r.tick)/30:1/0;if(t.glow.enabled=a<.35,t.plume.enabled=a<1.5,!r)return;let o=Math.max(0,1-a/.35);t.glow.setPosition(r.x,r.y+2,r.z),e.faceCamera(t.glow),t.glow.setLocalScale(6+a*20,1,6+a*20),t.glow.render.meshInstances[0].setParameter(`material_opacity`,o),t.plume.setPosition(r.x,r.y+3+a*5,r.z),e.faceCamera(t.plume,n*50),t.plume.setLocalScale(5+a*9,1,6+a*10),t.plume.render.meshInstances[0].setParameter(`material_opacity`,.55*Math.max(0,1-a/1.5))});let d=g(t.tick-210,t.tick+1);r.flares.forEach((t,n)=>{let r=d[d.length-1-n],a=r&&p(r,i);if(t.glow.enabled=!!a?.burning,!a?.burning)return;t.glow.setPosition(a.x,a.y,a.z),e.faceCamera(t.glow);let o=.8+.2*Math.sin(i*1.7+n);t.glow.setLocalScale(2.6*o,1,2.6*o),t.glow.render.meshInstances[0].setParameter(`material_opacity`,o)})}function lf(e){s(e.applyLookSteps())}function*uf(e){let n=e.look,r=!t(e.map).testRange;e.app.scene.ambientLight=E(n.sky.horizon),e.app.scene.exposure=n.exposure,e.app.scene.fog.type=`linear`,e.app.scene.fog.color=E(n.sky.horizon),e.app.scene.fog.start=n.fog.start,e.app.scene.fog.end=n.fog.end;let i=e.camera.camera;i.clearColor=E(n.sky.horizon),i.farClip=n.farClip??(r?210:180);let a=e.sun.light;a.color=E(n.sun.color),a.intensity=n.sun.intensity,a.shadowIntensity=n.sun.shadowStrength,a.castShadows=n.sun.shadowStrength>0&&A(`shadows`),e.sun.setEulerAngles(90-n.sun.elevation,n.sun.azimuth,0);let o=e.app.scene.skybox,s=e.app.scene.envAtlas;e.skyBake?.return(void 0),e.skyBake=void 0,yield*e.buildSkySteps(),e.skyBakedSun={elevation:n.sun.elevation,azimuth:n.sun.azimuth},o&&o!==e.app.scene.skybox&&o.destroy(),s&&s!==e.app.scene.envAtlas&&s.destroy()}function df(e,t,n){let r=e.matchLightTime??(e.drawTick(t,n)+1)/30,i=e.look;if(!i.sunPath&&!e.raining&&!i.fogLift)return;let a=oc(u(e.map),r,e.raining?i:void 0,e.raining?ie(r):1),s=e.sun.light;(i.sunPath||e.raining)&&(e.sun.setEulerAngles(90-a.elevation,a.azimuth,0),s.intensity=a.intensity,s.color=e.sunColor.set(a.color[0],a.color[1],a.color[2]),s.shadowIntensity=a.shadowStrength);let c=i.fogLift,l=t.players[t.localPlayerId]?.aloft&&t.players[t.localPlayerId],d=e.filmCamera??(l||void 0),f=d&&!e.map.sky?d.y-o(d.x,d.z,e.map):void 0,p=!c||e.reviewCamera&&e.matchLightTime===void 0?1:cc(c,r,f);if(e.app.scene.fog.start=c?c.start+(a.fogStart-c.start)*p:a.fogStart,e.app.scene.fog.end=c?c.end+(a.fogEnd-c.end)*p:a.fogEnd,!i.sunPath)return;let m=e.skyBakedSun??={elevation:i.sun.elevation,azimuth:i.sun.azimuth};if(!e.skyBake&&Math.hypot(a.elevation-m.elevation,a.azimuth-m.azimuth)>=3){e.skyBakedSun={elevation:a.elevation,azimuth:a.azimuth};let t=e.sun.up;e.skyBake=e.rebakeSkyWork([t.x,t.y,t.z])}e.skyBake&&e.skyBake.next().done&&(e.skyBake=void 0)}var ff={sun:.05,sky:.09,fog:.07,flare:.36,moon:[.55,.68,1],settle:1.6};function pf(e,t,n,r){let i=t.hold?b(t,e.drawTick(t,n)):0;e.dusk=Math.abs(i-e.dusk)<.002?i:e.dusk+(i-e.dusk)*(1-Math.exp(-r/ff.settle));let a=e.dusk;if(!a&&!e.duskShown)return;e.duskShown=a>0;let o=e.look,s=e.app.scene,c=e.sun.light,l=!!o.sunPath||e.raining,u=(e,t)=>e+(e*t-e)*a;c.intensity=u(l?c.intensity:o.sun.intensity,ff.sun),l||(c.color=e.sunColor.copy(E(o.sun.color)));let d=c.color,[f,p,m]=ff.moon;c.color=e.sunColor.set(d.r+(f-d.r)*a,d.g+(p-d.g)*a,d.b+(m-d.b)*a),s.skyboxIntensity=u(hf,ff.sky);let h=E(o.sky.horizon),g=u(1,ff.fog);s.fog.color=e.fogColor.set(h.r*g*(1-.4*a),h.g*g*(1-.2*a),h.b*g),e.camera.camera.clearColor=e.fogColor,s.ambientLight=e.fogColor,e.nightVision&&(e.nightVision.light.intensity=_d.intensity*a)}function*mf(e,t){let n=y.begin(),r=e.app.scene.skybox,i=e.app.scene.envAtlas;yield*e.buildSkySteps(t,8),r&&r!==e.app.scene.skybox&&r.destroy(),i&&i!==e.app.scene.envAtlas&&i.destroy(),y.end(`skyRebake`,n)}var hf=1.6;function*gf(e,t,n=32){let r=e.sun.up,i=t??[r.x,r.y,r.z],a=e.app.graphicsDevice,o=(e,t,n)=>new w(a,{name:e,cubemap:!0,width:t,height:t,format:20,mipmaps:!0,addressU:1,addressV:1,levels:[n]});fd(e,a,()=>o(`blank sky lighting`,4,Array.from({length:6},()=>new Uint8Array(64)))),yield;let s=yield*_c(e.look,i,256,1/hf,n),c=yield*_c(e.look,i,64,e.look.ambient/hf,n);e.app.scene.skybox=o(`generated sky`,256,s),e.dusk||(e.app.scene.skyboxIntensity=hf);let l=o(`generated sky lighting`,64,c);e.app.scene.envAtlas=function(e,t){return ld(e,()=>ud(t))}(e,l),l.destroy()}function _f(e){let t=e.app.graphicsDevice,n=e.look;ii(t,{gradeOn:!e.frame,curve:e.toneCurve,grade:{brightness:n.grade.brightness,contrast:n.grade.contrast,saturation:n.grade.saturation,tint:l(n.grade.tint)},vignette:n.vignette,viewport:[t.width,t.height]});let r=e.app.scene.fog,i=ne.strength;t.scope.resolve(`wearPrint`).setValue(i),pr(t,{inks:i>0?ee(e.map):void 0,strength:i,compose:!!e.frame,settled:!!e.frame?.taa.enabled,fog:{start:r.start,end:r.end},camera:e.camera.camera,sun:e.map.fort?void 0:e.sun.up})}function ep(e){return pd()?md(e.look??u(e.map),he(e.map),!!e.map.sky):0}function tp(e){if(!e.cloudMap){let t=e.app.graphicsDevice;e.cloudMap=function(e,t){let n=new w(e,{name:`cloud layer`,width:256,height:256,format:7,mipmaps:!0,addressU:0,addressV:0,minFilter:5,magFilter:1});return n.lock().set(hd(256,t)),n.unlock(),n}(t,e.cloudCover()),t.scope.resolve(`cloud_shadow`).setValue(new Float32Array(4)),t.scope.resolve(`cloud_sun`).setValue(new Float32Array(3))}return e.cloudMap}function np(e){return e.cloudLayer||(e.cloudLayer=new gd(e.app,e.app.root,e.look,e.cloudTexture(),e.look.farClip??(t(e.map).testRange?180:210)),e.cloudLayer.entity.enabled=e.cloudCover()>0),e.cloudLayer}function rp(e){let t=e.clouds(),n=e.wind,r=e.camera?.getPosition();if(!r)return;let i=.5+n.strength;t.update(e.simSeconds*i,n.dir,r,e.sun.up,t.entity.enabled&&e.quality!==`low`,e.app.graphicsDevice)}function ip(e){let t=e.look;e.fogLook!==t&&(e.fogLook=t,e.fogSettings=hi(t,he(e.map)));let n=e.sun.up;ia(e.app.graphicsDevice,e.camera.camera,e.fogSettings,[n.x,n.y,n.z],l(t.sky.glow).map(t=>t**2.2*(1-.97*e.dusk)))}function ap(e,t){let n=as(e.quality);t.setParameter(`earthDiffuseFar`,n),t.setParameter(`earthNormalFar`,n);let r=c(e.look??{},e.quality);t.setParameter(`turfGreen`,r.green),t.setParameter(`turfStraw`,r.straw),t.setParameter(`settStone`,r.setts),t.setParameter(`groundLayers`,r.layers)}function op(e,t){e.quality=t;for(let[t,n]of e.materials)t.startsWith(`surface-mud-`)&&e.setEarthDetailRange(n);e.backdrop&&(e.backdrop.life.enabled=t!==`low`&&!e.eased),e.atmosphere&&(e.atmosphere.root.enabled=t!==`low`&&!e.eased),e.rainView?.setQuality(t),e.heatView?.setQuality(t);let n=ec(t,e.eased),r=e.sun.light,i=e.look;r.numCascades=si(`cascades`,n.cascades,1,3),A(`shadows`)||(r.castShadows=!1),r.cascadeDistribution=.6,r.shadowDistance=n.shadowDistance,r.shadowResolution=si(`shadowres`,n.shadowResolution,256,4096);let a=n.postProcessing&&A(`pcfnear`),o=si(`pcf`,t===`high`||a?5:3,1,5);a&&ln(e.app.graphicsDevice,t===`high`||ci(`pcf`)),r.shadowType=o>=5?4:o>=3?0:5;let s=t===`high`&&ad()&&typeof window<`u`?rd(window.devicePixelRatio):1,c=si(`pixels`,0,10,300);if(e.dynamicResolution=s>1&&!c?new id(s,void 0,_u(e.app)):void 0,e.setPixelRatio(c?c/100:e.dynamicResolution?.pixelRatio??n.pixelRatio??1),function(e,t){let n=Math.max(1,Math.min(t,e.maxSamples));e.samples!==n&&(e.samples=n,e._defaultFramebufferChanged=!0)}(os(e.app),n.postProcessing&&!ci(`canvasmsaa`)?1:4),!n.postProcessing){e.frame?.destroy(),e.frame=void 0,e.camera.camera.toneMapping=5;return}let l=e.frame??=new su(e.app,e.camera.camera);l.rendering.toneMapping=5,function(e){let t=T(e),n=ei(t?.get(`composeGradingPS`)??``);n&&t.set(`composeGradingPS`,n)}(e.app.graphicsDevice);let u=typeof location<`u`&&new URLSearchParams(location.search).get(`taa`)!==`0`&&!ci(`msaa`);l.taa.enabled=u,l.taa.jitter=eu.jitter,l.rendering.samples=u?1:si(`msaa`,n.samples,1,4),l.grading.enabled=!0,l.grading.brightness=1+i.grade.brightness,l.grading.contrast=i.grade.contrast,l.grading.saturation=i.grade.saturation,l.grading.tint=E(i.grade.tint),l.vignette.intensity=i.vignette,l.vignette.inner=.55,l.vignette.outer=1.35,l.vignette.curvature=.6;let d=n.ssao&&A(`ssao`);l.ssao.type=d?_t:ut,n.ssao&&d&&(l.ssao.intensity=.45,l.ssao.radius=1.4,l.ssao.power=4,l.ssao.samples=n.ssao.samples,l.ssao.scale=function(e){let t=ai(),n=Number(t?.get(`ssaoscale`));return n>0&&n<=1?n:t?.get(`visuals`)===`0`?1:e}(n.ssao.scale),l.ssao.blurEnabled=!0);let f=cu(he(e.map),uu());pu(e.app,l,f),u&&f.sharpness>0&&(l.rendering.sharpness=Math.min(1,f.sharpness+eu.extraSharpness));let p=t===`high`&&!e.raining?function(e,t){if(t&&!he(e))return sd[e.id]}(e.map,cd(e.map)):void 0;if(l.volumetricFog.enabled=!!p,p){let t=l.volumetricFog;t.light=e.sun.light,t.tint=E(i.sky.horizon),t.ambientColor=E(i.sky.horizon),t.ambientIntensity=od.ambientIntensity,t.extinction=od.extinction,t.heightBase=0,Object.assign(t,{density:p.density,heightFalloff:p.heightFalloff,anisotropy:p.anisotropy,intensity:p.intensity,maxDistance:p.maxDistance,steps:p.steps,scale:p.scale})}l.update()}function sp(e,t,n,r,i=!1){if(e.dynamicResolution?.frame(t,n,r,i)===void 0)return;let a=()=>e.dynamicResolution&&e.setPixelRatio(e.dynamicResolution.pixelRatio);e.quiet?e.quiet.later(a):a()}function cp(e,t,n){let r=e.frame?.eyePass;r&&n&&(r.elapsed+=Math.min(t,250)/1e3)}function lp(e,t){let n=e.app.graphicsDevice;n.maxPixelRatio!==t&&(n.maxPixelRatio=t,e.app.resizeCanvas())}function up(e,t,n,r,i){if(!e.app.graphicsDevice||!e.skyLifeOn)return;let a=y.begin(),o=e.skyLife();if(o.root.enabled=!i,!i){let i=e.skyLifeSoldiers;i.length=0;for(let e of t.players)e.hp>0&&i.push(e);let a=e.camera.getPosition(),s=e.drawTick(t,n)+1;o.draw(r,e.skyLifeTime??s/30,{x:a.x,y:a.y,z:a.z},i,ps(t.mission?.planes,s-1,fs(t.strafes,s,t.map,e.strafePlanes)))}y.end(`skyLife`,a),y.gauge(`skyLife`,o.stats.boxes)}var dp=e=>{let t=Math.sin(e*12.9898+2.333)*43758.5453;return t-Math.floor(t)},fp=e=>!!e.fort,pp=180,mp=240,hp=360,gp=40,_p=40,em=36,tm=30,nm=(e,t)=>{let n=dp(e)*Math.PI*2,r=8+dp(t)*26;return{x:Math.cos(n)*(ue.x1+r),z:Math.sin(n)*(ue.z1+r)}};function rm(e,t,n=0){let r=[],i=gp;for(let a=0;i<=Math.min(t,n-tm);a++)i>=e&&r.push({tick:i,...nm(a*4.3+.5,a*6.1+.5),strength:.5+dp(a*2.9+.5)*.5}),i+=_p+Math.floor(dp(a*3.7+.5)*em);let a=Math.max(0,n);i=pp;for(let n=0;i+a<=t;n++)i+a>=e&&r.push({tick:i+a,...nm(n*3.1,n*5.7),strength:.35+dp(n*7.3)*.65}),i+=mp+Math.floor(dp(n*1.9)*hp);return r}function im(e,t,n=0){let r=0;for(let i of rm(e-60,e,n)){let n=e-i.tick,a=1/(1+Math.hypot(i.x-t.x,i.z-t.z)/90);r=Math.max(r,i.strength*a*Math.exp(-n/9))}return r}var am=me.roof,om=am-1.7,H=.625,sm=4,cm=.95*C.rise/H,lm=[[10,-7.5,3.6],[15.5,5,3.1],[30.5,-4.5,3.4],[31.5,11.5,3.8],[20.5,15,3.2],[13,-19,3.5],[24.5,-24.5,3.4],[41,1,3.3],[40.5,-19,3.7],[44,18.5,3.4]].flatMap(([e,t,n])=>[{x:e,z:t,radius:n},{x:-e,z:t,radius:n}]);function um(e,t){let n=0;for(let r of lm){let i=r.radius-Math.hypot(e-r.x,t-r.z);i>0&&(n=Math.max(n,Math.min(sm*C.rise,i*cm)))}return n}var dm=(e,t)=>Math.round(um((e+.5)*H,(t+.5)*H)/C.rise),fm=(e,t)=>am-C.rise*dm(Math.floor(e/H),Math.floor(t/H)),U=e=>[e,{...e,id:`${e.id}-west`,x:-e.x}],W=(e,t,n,r,i,a,o,s={})=>({id:`fort-${e}`,x:t,z:n,w:r,d:i,h:a,baseY:am,kind:o,...s}),pm=[...U(W(`dome`,24.2,-2.6,3.4,3.4,1.1,`bunker`)),...U(W(`dome-cap`,24.2,-2.6,2.2,2.2,1.5,`bunker`)),...U(W(`post`,17.5,-1.6,.7,2.6,1,`sandbag`)),...U(W(`post-south`,24,6.2,2.6,.7,1,`sandbag`)),...U(W(`post-forward`,7.5,3.6,.7,3,1,`sandbag`)),...U(W(`block`,38.5,-9,1.6,2.4,1.35,`bunker`)),...U(W(`block-south`,37.5,6.5,2.2,1.4,1.2,`bunker`)),...U(W(`block-north`,6,-14.5,2.4,1.5,1.25,`bunker`)),...U(W(`block-far`,30,23,1.7,2.3,1.3,`bunker`)),...U(W(`post-far`,17,23.5,.7,3,1,`sandbag`)),...U(W(`post-north`,32,-20.5,.7,3,1,`sandbag`)),W(`block-middle`,0,-3,2.6,3.4,1.7,`bunker`),W(`post-middle`,0,7.5,3,.7,1,`sandbag`)],mm=Math.round(me.gallery/C.rise),hm=Math.round((me.roof-me.gallery)/C.rise),{cistern:G,gallery:K,roof:gm}=me,q=[{id:`rear`,name:`Rear entry`,x0:-57,x1:-42,z0:-7,z1:7,y:K},{id:`barracks`,name:`Barracks`,x0:-37,x1:-22,z0:-7,z1:7,y:K,vault:!0},{id:`west-stores`,name:`West stores`,x0:-35,x1:-24,z0:-22,z1:-12,y:K},{id:`central`,name:`Central casemate`,x0:-8,x1:8,z0:-7,z1:7,y:K,vault:!0},{id:`east-stores`,name:`East stores`,x0:24,x1:35,z0:-22,z1:-12,y:K},{id:`casemate`,name:`East casemate`,x0:22,x1:37,z0:-7,z1:7,y:K,vault:!0},{id:`breach`,name:`Breached entry`,x0:42,x1:57,z0:-7,z1:7,y:K}],J=[{id:`cistern`,name:`Cistern`,x0:-8,x1:8,z0:-7,z1:7,y:G,vault:!0},{id:`powder`,name:`Powder store`,x0:-7,x1:7,z0:16,z1:27,y:G}],Y={x0:-8,x1:8,z0:14,z1:25},X={z:19,width:3.5},_m={x:0,width:3.6},eh=[[-25,-19],[-18,-19],[-18,-16],[18,-16],[18,-19],[25,-19]],th={x0:-7.7,x1:6.35,z0:-6.7,z1:4.9},nh=(e,t,n,r,i,a,o,s)=>{let c=n+r*o*C.run,l=Math.min(n,c),u=Math.max(n,c);return{id:e,axis:t,dir:r,foot:n,base:a,steps:o,...t===`x`?{x0:l,x1:u,z0:i[0],z1:i[1]}:{x0:i[0],x1:i[1],z0:l,z1:u},...s?{rubble:s}:{}}},rh=(e,t,n,r)=>nh(e,`x`,t,n,r,G,mm),Z=(e,t,n,r,i,a)=>nh(e,t,n,r,i,K,hm,a),ih=[rh(`low-west`,-10.125,-1,[-4.4,-2.2]),rh(`low-east`,10.125,1,[2.2,4.4])],ah=[Z(`rear`,`x`,-55.2,1,[4.6,6.8]),Z(`breach`,`x`,55.2,-1,[4.6,6.8]),Z(`west-stores`,`x`,-25.5,-1,[-14.4,-12.2],!0),Z(`east-stores`,`x`,25.5,1,[-14.4,-12.2],!0),Z(`service`,`z`,-17.75,-1,[-1.1,1.1]),Z(`yard-west`,`x`,-1.1,-1,[22.6,24.8]),Z(`yard-east`,`x`,1.1,1,[22.6,24.8])],oh=[...ih,...ah],sh=[{x0:-19,x1:-17,z0:-4.4,z1:-2},{x0:17,x1:19,z0:2,z1:4.4}],ch=[{x0:-10.125,x1:-7.8,z0:-4.4,z1:-2.2},{x0:7.8,x1:10.125,z0:2.2,z1:4.4},{x0:-1.8,x1:1.8,z0:6.8,z1:16.2}],lh=[{points:[[-43,0],[-36,0]],width:4},{points:[[-23,0],[-17,0],[-17,3],[-7,3]],width:4},{points:[[7,-3],[17,-3],[17,0],[23,0]],width:4},{points:[[36,0],[43,0]],width:4},{points:[[-52,-6],[-52,-11],[-48,-11],[-48,-17],[-32,-17]],width:3.5},{points:[[52,-6],[52,-11],[48,-11],[48,-17],[32,-17]],width:3.5},{points:eh,width:3.5},{points:[[0,-16],[0,-6]],width:3.6},{points:[[_m.x,6],[_m.x,Y.z0+1]],width:_m.width},{points:[[-29,6],[-29,X.z],[Y.x0+1,X.z]],width:X.width},{points:[[29,6],[29,X.z],[Y.x1-1,X.z]],width:X.width}],uh=[...lh.flatMap(({points:e,width:t})=>e.slice(1).map(([n,r],i)=>{let[a,o]=e[i],s=t/2;return{x0:Math.min(n,a)-s,x1:Math.max(n,a)+s,z0:Math.min(r,o)-s,z1:Math.max(r,o)+s}})),...sh],dh=e=>({x:(e.x0+e.x1)/2,z:(e.z0+e.z1)/2}),Q={spring:2.85,crown:4.25,segments:12},fh=e=>Q.spring+(Q.crown-Q.spring)*Math.sin(e*Math.PI),ph=[...q,...J].filter(e=>e.vault).flatMap(e=>Array.from({length:Q.segments},(t,n)=>{let r=(e.z1-e.z0)/Q.segments,i=fh((n+.5)/Q.segments);return S(`fort-vault-${e.id}-${n}`,{...e,z0:e.z0+n*r,z1:e.z0+(n+1)*r},e.y+i,4.45-i)})),mh=[...q,...uh,...ih,...ah,Y],hh=[...J,...ch,...ih],gh=(e,t,n)=>(r,i)=>S(`${e}-${i}`,r,t,n-t),_h=q.filter(e=>e.vault),eg=ah.map(e=>({...e})),tg=[...oe([...uh,...ih,...q.filter(e=>!e.vault)],[..._h,Y,...eg]).map(gh(`fort-roof`,K+2.85,K+4.25)),...oe([...ch,...J.filter(e=>!e.vault)],J.filter(e=>e.vault)).map(gh(`fort-roof-low`,G+2.75,K-.2))],ng=e=>({...e,walkable:!0}),rg=oe([...q,...uh,Y,...ah],ih).map(gh(`fort-floor`,K-.2,K)).map(ng),ig=[..._e(mh,`fort-wall`,K,4.25),..._e(hh,`fort-low-wall`,G,K-.2)],ag=oh.flatMap(e=>Array.from({length:e.steps},(t,n)=>{let r=e.foot+e.dir*n*C.run,i=r+e.dir*C.run,a={[`${e.axis}0`]:Math.min(r,i),[`${e.axis}1`]:Math.max(r,i)};return ng(S(`fort-stair-${e.id}-${n}`,{...e,...a},e.base,C.rise*(n+1)))})),og=[S(`fort-walkway-south`,{x0:-8,x1:8,z0:th.z1,z1:7},G,.18),S(`fort-walkway-east`,{x0:th.x1,x1:8,z0:-7,z1:th.z1},G,.18)].map(ng),$=(e,t,n,r,i,a,o,s=K)=>({id:`fort-${e}`,x:t,z:n,w:r,d:i,h:a,baseY:s,kind:`wood`,maxHp:64,...o?{architecture:{building:`fort`,part:`detail`,level:0,feature:o}}:{farmProp:e.startsWith(`barrel`)?`barrels`:`crate`}}),sg=[...[-34,-31.5,-26,-23.8].flatMap((e,t)=>[-5.75,5.75].map((n,r)=>$(`bunk-${t}-${r}`,e,n,2,1.1,.85,`bed`))),$(`bench`,-28.5,-4.9,2.4,1,1,`workbench`),$(`barrel-stores-west`,-30,-20.65,1.55,.9,1),$(`crate-stores-east`,31,-20.65,1.6,1.2,1.03),$(`crate-casemate-north`,32,-5.6,2.4,1.25,1.15),$(`bench-casemate`,24,5.7,2,1.1,.95,`workbench`),$(`barrel-casemate`,34,4.8,1.65,1,.95),$(`crate-yard-west`,-5.8,20.2,2.4,1.4,1.15),$(`crate-yard-east`,4.7,16.2,2.1,1.15,.9),...[-5.6,5.6].flatMap((e,t)=>[-5.6,5.6].map((n,r)=>$(`cot-${t}-${r}`,e,n,2,1.1,.85,`bed`))),$(`table-central`,0,1.6,2.4,1,.95,`workbench`),$(`table-central-north`,0,-1.6,2.4,1,.95,`workbench`),$(`crate-powder-west`,-4.4,19,1.6,1.2,1.05,void 0,G),$(`crate-powder-east`,4.4,19,1.6,1.2,1.05,void 0,G),$(`barrel-powder`,-5.6,25.6,1.55,.9,1,void 0,G),{id:`fort-cistern-barricade`,x:-.8,z:1.45,w:2.8,d:.48,h:1.02,kind:`wood`,maxHp:76,architecture:{building:`fort`,part:`detail`,level:0,feature:`barricade`}},{id:`fort-cistern-barricade-east`,x:.8,z:-1.45,w:2.8,d:.48,h:1.02,kind:`wood`,maxHp:76,architecture:{building:`fort`,part:`detail`,level:0,feature:`barricade`}},$(`crate-cistern-south`,-2.6,-5.6,1.6,1,1.05,void 0,G),{...$(`crate-cistern-north`,2.6,5.6,1.6,1,1.05),baseY:.18}],cg=[{x:-5.6,z:-2.4},{x:5.6,z:2.4}].map(({x:e,z:t},n)=>{let r=J.find(e=>e.id===`cistern`),i=fh((t-r.z0)/(r.z1-r.z0));return S(`fort-pier-${n}`,{x0:e-.5,x1:e+.5,z0:t-.5,z1:t+.5},0,i+.1)}),lg=[{id:`A`,name:`Observation dome`,x:-20,z:1,y:gm},{id:`B`,name:`Gun turret`,x:20,z:1,y:gm},{id:`C`,name:`Barracks`,x:-29.5,z:0,y:K,home:`blue`},{id:`D`,name:`East casemate`,x:29.5,z:0,y:K,home:`red`},{id:`E`,name:`Cistern`,x:0,z:0,y:G,draw:25}],ug=(e,t,n=1.5,r=[])=>{let i=(e,t)=>{let r=Math.max(1,Math.floor((t-e-1.6)/n+1e-6)+1);return Array.from({length:r},(i,a)=>(e+t)/2+(a-(r-1)/2)*n)};return i(e.x0,e.x1).flatMap(n=>i(e.z0,e.z1).flatMap(e=>r.some(t=>n>t.x0-.5&&n<t.x1+.5&&e>t.z0-.5&&e<t.z1+.5)?[]:[{x:n,z:e,y:t}]))},dg=lh.flatMap(({points:e})=>e.slice(1).flatMap(([t,n],r)=>{let[i,a]=e[r],o=Math.max(1,Math.ceil(Math.hypot(t-i,n-a)/1.25));return Array.from({length:o+ +(r===e.length-2)},(e,r)=>({x:i+(t-i)*r/o,z:a+(n-a)*r/o,y:K}))})),fg=oh.flatMap(e=>{let t=e.axis===`x`?(e.z0+e.z1)/2:(e.x0+e.x1)/2,n=(n,r)=>e.axis===`x`?{x:n,z:t,y:r}:{x:t,z:n,y:r},r=[];for(let t=0;t<e.steps;t+=3)r.push(n(e.foot+e.dir*(t+.5)*C.run,e.base+C.rise*(t+1)));r.push(n(e.foot+e.dir*(e.steps-.5)*C.run,e.base+C.rise*e.steps));let i=e.foot+e.dir*e.steps*C.run;for(let t of[.6,1.5]){r.push(n(e.foot-e.dir*t,e.base));let a=n(i+e.dir*t,0);r.push({...a,y:e.base===G?K:fm(a.x,a.z)})}return r}),pg={id:`fort-vaux`,name:`Fort Vaux`,width:122,depth:64,navSpacing:2.5,defaultTeamSize:12,maxTeamSize:16,scoring:`domination`,artillery:!1,fort:{levels:me,rooms:q,passages:uh,lowRooms:J,lowPassages:ch,stairs:oh,yard:Y,yardPassage:X,yardLink:_m,water:th,waterHeight:.13,ceilings:tg,shellHoles:lm,lamps:pe,barricades:x,approach:{serviceEntry:{blue:{x:eh[0][0],z:eh[0][1]},red:{x:eh.at(-1)[0],z:eh.at(-1)[1]}},yard:{...dh(Y),y:K}}},spawn:{blue:{x:-49.5,z:-.6,y:K},red:{x:49.5,z:-.6,y:K}},offensive:{attacker:`red`,phases:[{flags:[`A`,`B`],spawn:{red:{x:50,z:-1,y:gm},blue:{x:0,z:18.2,y:K}}},{flags:[`C`,`D`],spawn:{red:{x:0,z:-10,y:gm},blue:{x:0,z:22,y:G}}},{flags:[`E`],spawn:{red:{x:49.5,z:-.6,y:K}}}],pool:{perSoldier:9,perPhase:6},clock:{start:330,perPhase:210}},sectors:lg,navigationPoints:[...dg,...fg,...q.flatMap(e=>ug(e,e.y,1.5,oh)),...sh.flatMap(e=>ug(e,K,1)),...[0,1.2,2.2].flatMap(e=>[{x:-17.9,z:-e,y:K},{x:17.9,z:e,y:K}]),...ug(Y,K,1.5,oh),...J.flatMap(e=>ug(e,e.y)),...ch.flatMap(e=>ug(e,G,1)),...function(e,t){let n=[],r=[...e,t];for(let e=-57.6;e<=57.6;e+=2.4)for(let t=-28.8;t<=28.8;t+=2.4)r.some(n=>e>n.x0-.9&&e<n.x1+.9&&t>n.z0-.9&&t<n.z1+.9)||n.push({x:e,z:t,y:fm(e,t)});return n}(oh,Y)],buildings:[...q,...J].map(e=>({id:e.id,name:e.name,...dh(e),w:e.x1-e.x0,d:e.z1-e.z0,baseY:e.y,stories:1,posts:[]})),boxes:[...ig,...rg,...tg,...ph,...ag,...og,...cg,...sg,...function(e,t){let n=lm.map(e=>({x0:Math.floor((e.x-e.radius)/H),x1:Math.ceil((e.x+e.radius)/H),z0:Math.floor((e.z-e.radius)/H),z1:Math.ceil((e.z+e.radius)/H)})),r=[...e,t],i=oe([ue],[...r,...n.map(e=>({x0:e.x0*H,x1:e.x1*H,z0:e.z0*H,z1:e.z1*H}))]).map(e=>({r:e,height:am}));for(let e of n)for(let t=e.z0;t<e.z1;t++){let n=e.x0;for(let r=e.x0+1;r<=e.x1;r++){let a=dm(n,t);r<e.x1&&dm(r,t)===a||(i.push({r:{x0:n*H,x1:r*H,z0:t*H,z1:(t+1)*H},height:am-a*C.rise}),n=r)}}let a=i.map(({r:e,height:t},n)=>({...S(`fort-top-${n}`,e,om,t-om),walkable:!0})),o=e.map(e=>({axis:e.axis,at:e.foot+e.dir*e.steps*C.run,s:e})),s=_e(r,`fort-parapet`,am,.85).filter(e=>!o.some(({axis:t,at:n,s:r})=>t===`x`?Math.abs(e.x-n)<.01&&e.d<3&&de({x:n,z:e.z},r):Math.abs(e.z-n)<.01&&e.w<3&&de({x:e.x,z:n},r)));return[...a,...s]}(ah,Y),...pm]};function mg(e,t){let n=Math.min(e.x-t.x0,t.x1-e.x,e.z-t.z0,t.z1-e.z),r=Math.max(0,Math.min(1,.5+n));return r*r*(3-2*r)}function hg(e,t){let n=le(t.y??0);if(n===`roof`)return{passage:0,cistern:0,yard:1};if(n===`cistern`)return{passage:0,cistern:Math.max(...[...e.lowRooms,...e.lowPassages].map(e=>mg(t,e))),yard:0};let r=mg(t,e.yard),i=e.rooms.find(e=>e.id===`central`),a=e.approach.serviceEntry.blue.x,o=e.approach.serviceEntry.red.x,s=0;for(let n of e.passages)n.x0<a-2||n.x1>o+2||n.z0>=i.z0||(s=Math.max(s,mg(t,n)));return{passage:s*(1-mg(t,i))*(1-r),cistern:0,yard:r}}export{ts as $,mf as A,ec as B,of as C,fn as Ct,up as D,sf as E,hf as F,us as G,ps as H,td as I,ss as J,ls as K,nd as L,ap as M,lp as N,rf as O,op as P,is as Q,rc as R,np as S,mr as St,rp as T,fs as U,tc as V,ms as W,ns as X,cs as Y,rs as Z,af as _,fi as _t,um as a,ro as at,ep as b,oi as bt,im as c,oa as ct,lf as d,aa as dt,mo as et,uf as f,gi as ft,tf as g,ui as gt,nf as h,di as ht,pg as i,ho as it,sp as j,cp as k,pf as l,ua as lt,_f as m,pi as mt,Q as n,io as nt,fp as o,ha as ot,df as p,ta as pt,ds as q,fh as r,go as rt,rm as s,ma as st,hg as t,L as tt,ip as u,da as ut,ef as v,ci as vt,cf as w,tp as x,ri as xt,gf as y,A as yt,nc as z};