import{n as e}from"./save-store-oaA2fG_v.js";import{n as t}from"./map-traits-D1BUHMKa.js";import{o as n,t as r}from"./basic-computer-Btfnnw8g.js";import{r as i}from"./loadouts-BuOrMyU1.js";import{S as a,d as o,f as s}from"./map-Zxutlfno.js";import{Ar as c,Ci as l,Mr as u,ct as d,et as f,nt as p,rt as m,st as h,ut as g}from"./awareness-vfsSt-A5.js";import{At as _,Ot as v,jt as y,kt as b}from"./siege-guns-ce9XYNXw.js";import{p as x,u as S}from"./fleet-CHrZ6Cgy.js";import{n as C}from"./sliced-work-Gp5ztkLP.js";import{S as w,a as ee,b as te,g as ne,h as re,i as ie,l as ae,o as oe,p as se,x as ce,y as le}from"./night-Dvo1cy6W.js";import{r as ue}from"./wind-By9cwYkt.js";import{o as T,u as de}from"./fort-lamps-s6bYuuBU.js";import{a as E,c as et,i as tt,l as nt,n as rt,o as it,r as at,s as D,u as ot}from"./art-look-sE3qBNz6.js";import{C as st,D as O,H as k,I as ct,N as lt,T as ut,V as A,_t as dt,a as en,bt as tn,dt as nn,g as rn,gt as an,k as on,l as sn,n as cn,ot as ln,r as un,t as dn,ut as er,w as tr,yt as nr}from"./playcanvas-CSCqBy9e.js";import{n as rr,t as j}from"./shader-chunks-B7m1syAO.js";import{r as ir}from"./hold-waves-BFWA2lPK.js";import{n as ar,r as or}from"./print-inks-DZ_-rXJd.js";import{v as sr}from"./weather-CNh-zf6I.js";import{c as cr,i as lr,s as ur}from"./sky-life-2M9OC5pA.js";import{U as dr,_ as M}from"./shared-D7CNE-AB.js";import"./zeppelin-light-DZVTxeZh.js";var ei={near:14,seam:4};function ti(e,t){e.scope.resolve(`bmShadowNear`).setValue(t?ei.near:-1e3)}var ni=`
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
`;function ri(e,t=ei){let n=/float getShadowPCF5x5\(SHADOWMAP_ACCEPT\(shadowMap\), vec3 shadowCoord, vec4 shadowParams\) \{\s*return _getShadowPCF5x5\(SHADOWMAP_PASS\(shadowMap\), shadowCoord, shadowParams\.xyz\);\s*\}/;if(!n.test(e))return;let r=t.seam.toFixed(1);return`
uniform float bmShadowNear;
`+ni+e.replace(n,`float getShadowPCF5x5(SHADOWMAP_ACCEPT(shadowMap), vec3 shadowCoord, vec4 shadowParams) {
	float bmDepth = 1.0 / gl_FragCoord.w;
	float bmDither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
	if (bmDepth > bmShadowNear + bmDither * ${r}) return _bmShadowPCF3x3(SHADOWMAP_PASS(shadowMap), shadowCoord, shadowParams.xyz);
	return _getShadowPCF5x5(SHADOWMAP_PASS(shadowMap), shadowCoord, shadowParams.xyz);
}`)}function ii(e){let t=j(e),n=t?.get(`shadowPCF5PS`),r=n&&ri(n);return r?(t.set(`shadowPCF5PS`,r),ti(e,!0),!0):!1}var ai={openSeconds:1.4,closeSeconds:.4,baseRiseSeconds:15,baseFallSeconds:90,strength:.55,deadZone:.5,min:.6,max:2.1,sampleCap:4},oi=()=>typeof location>`u`||new URLSearchParams(location.search).get(`adapt`)!==`0`,N=e=>e.toFixed(4),si=(e=ai)=>`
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
      sum += log(clamp(l, 1e-5, ${N(e.sampleCap)})) * w;
      weight += w;
    }
  }
  vec4 before = texelFetch(bmEyeBefore, ivec2(0), 0);
  float lum = weight > 0.0 ? sum / weight : before.r;
  if (!(before.a > 0.5)) {
    gl_FragColor = vec4(lum, 1.0, 0.0, weight > 0.0 ? 1.0 : 0.0);
    return;
  }
  float base = approach(before.r, lum, lum > before.r ? ${N(e.baseRiseSeconds)} : ${N(e.baseFallSeconds)});
  float d = base - lum;
  float beyond = sign(d) * max(0.0, abs(d) - ${N(e.deadZone)});
  float target = clamp(exp(beyond * ${N(e.strength)}), ${N(e.min)}, ${N(e.max)});
  float exposure = approach(before.g, target, target > before.g ? ${N(e.openSeconds)} : ${N(e.closeSeconds)});
  gl_FragColor = vec4(base, exposure, 0.0, 1.0);
}
`,ci=(e,t)=>e.scope.resolve(`bmEyeState`).setValue(t),li=new WeakMap;function ui(e){let t=li.get(e)??new A(e,{name:`EyeAtRest`,width:1,height:1,format:7,mipmaps:!1,minFilter:0,magFilter:0,levels:[new Uint8Array([255,255,255,255])]});li.set(e,t),ci(e,t)}var di=e=>e.isWebGL2&&!!e.textureFloatRenderable,ea=class extends rn{sceneTexture;elapsed=0;targets;source;previous;seconds;index=0;constructor(e,t){super(e),this.sceneTexture=t;let n=j(e),r=lt;n.set(`bmEyePS`,si()),this.shader=r.createShader(e,{uniqueName:`BmEyeAdaptation`,attributes:{aPosition:ln},vertexChunk:`quadVS`,fragmentChunk:`bmEyePS`}),this.targets=[0,1].map(t=>{let n=new A(e,{name:`Eye-${t}`,width:1,height:1,format:14,mipmaps:!1,minFilter:0,magFilter:0});return new ct({name:`Eye-${t}`,colorBuffer:n,depth:!1})}),this.init(this.targets[0]),this.source=e.scope.resolve(`sourceTexture`),this.previous=e.scope.resolve(`bmEyeBefore`),this.seconds=e.scope.resolve(`bmEyeSeconds`)}turn(){this.index=1-this.index,this.renderTarget=this.targets[this.index]}before(){let e=this.targets[1-this.index].colorBuffer;this.source.setValue(this.sceneTexture),this.previous.setValue(e),this.seconds.setValue(Math.min(this.elapsed,.25)),this.elapsed=0}after(){ci(this.device,this.targets[this.index].colorBuffer)}destroy(){super.destroy(),ui(this.device);for(let e of this.targets)e.destroyTextureBuffers(),e.destroy()}},P={steps:5,grainPixels:2.2,grain:.16,lineFade:[45,120],line:.6,halo:.12,handDepth:1.15,tone:.6,chroma:.7,farFrom:.18,own:.45,lowLift:1.25,disc:3.4,ring:1.9},F=e=>e.toFixed(4),ta=`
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
  float t = l * ${F(P.steps)} + grain * ${F(P.grain)};
  l = mix(l, (floor(t) + smoothstep(0.1, 0.9, fract(t))) / ${F(P.steps)}, 0.5);
  vec3 mid = mix(mix(bmInks[1], bmInks[4] * 0.82, warm), bmInks[3] * 0.74, far);
  vec3 light = mix(mix(bmInks[2], mix(bmInks[4], bmInks[2], 0.35), warm), bmInks[3], far);
  vec3 ink = mix(bmInks[0], mid, smoothstep(0.03, 0.30, l));
  ink = mix(ink, light, smoothstep(0.28, 0.62, l));
  ink = mix(ink, bmInks[5], smoothstep(0.64, 0.95, l));
  // Cool cloth keeps its colour: field grey and horizon blue are how a man is known.
  float cool = smoothstep(0.12, 0.4, sat) * step(g.r, g.b) * near;
  vec3 printed = ink + (g - luma) * mix(bmPrintOwn * near, max(bmPrintOwn, 0.95), cool);
  float inked = dot(printed, bmLumaWeights);
  printed = mix(inked, luma, ${F(P.tone)} * smoothstep(0.08, 0.3, luma)) + (printed - inked) * ${F(P.chroma)};
  float blue = smoothstep(0.62, 0.8, sat) * step(g.r, g.b) * smoothstep(0.52, 0.7, hi);
  // Fire over the sky is thin and paler, and no sky is that orange.
  float hot = smoothstep(mix(0.4, 0.7, near), mix(0.6, 0.85, near), sat) * step(g.b, g.r) * smoothstep(0.6, 0.8, hi);
  // Fire has no depth of its own: a tracer against the sky must not print as sky.
  return mix(printed, g, max(blue * near, hot));
}
vec3 bmPrintDisc(vec3 c, vec2 uv, float aspect, float grain) {
  float r = length((uv - bmPrintSun.xy) * vec2(aspect, 1.0)) / max(bmPrintSun.z, 1e-4) + grain * 0.03;
  c = mix(c, bmInks[6], 0.38 * (1.0 - smoothstep(${F(P.ring-.05)}, ${F(P.ring+.05)}, r)));
  return mix(c, bmInks[6], 1.0 - smoothstep(0.985, 1.015, r));
}
`,na=`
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
  float line = max(rim.x, rim.y) * (1.0 - smoothstep(${F(P.lineFade[0])}, ${F(P.lineFade[1])}, depth));
  // The other side of that rim: a pale edge on what lies well behind.
  float front = min(min(l, r), min(d, u)), back = max(max(l, r), max(d, u));
  float behind = smoothstep(0.12, 0.4, 1.0 - front / depth) * step(${F(P.handDepth)}, front) * (1.0 - smoothstep(${F(P.lineFade[0])}, ${F(P.lineFade[1])}, front));
  broken = max(back, depth) > min(front, depth) * 1.03;
  return line - behind * (1.0 - line) * step(depth, bmPrintLens.y * 0.97);
}
`,ra=`
#ifndef BM_PRINT_COMPOSE
#define BM_PRINT_COMPOSE
uniform highp sampler2D uSceneDepthMap;
uniform highp sampler3D bmGrain;
${na}
${ot}
uniform vec3 bmPrintEye;
uniform vec3 bmPrintRight;
uniform vec3 bmPrintUp;
uniform vec3 bmPrintAhead;
${nt}
// Crayon grain, -0.5 to 0.5, that lies on the world.
float bmPrintGrain(vec2 uv, float aspect, float depth) {
  vec2 lens = (uv * 2.0 - 1.0) * vec2(aspect, 1.0) * bmPrintLens.z;
  highp vec3 at = depth < ${F(P.handDepth)}
    ? vec3(lens, 1.0) * depth
    : bmPrintEye + (bmPrintAhead + bmPrintRight * lens.x + bmPrintUp * lens.y) * depth;
  // Metres a grain spans here, between two powers of two.
  float level = log2(depth * bmPrintLens.z * ${F(2*P.grainPixels/800)});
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
  // Smoke has no depth: what stands behind it must not be drawn on it, nor choose its ink.
  vec2 clear = 1.0 - bmVeil(vec3((uv * 2.0 - 1.0) * vec2(aspect, 1.0) * bmPrintLens.z, -1.0) * depth);
  grain *= clear.y;
  vec3 c = bmPrintInk(g, (open ? 1.0 : bmPrintFar(depth)) * clear.y, grain);
  if (open && bmPrintSun.w > 0.5) c = mix(c, bmPrintDisc(c, uv, aspect, grain), clear.y * (1.0 - bmSunHidden(uv, (uv * 2.0 - 1.0) * vec2(aspect, 1.0) * bmPrintLens.z)));
  bool broken;
  // A settled line is spread over the pixels it wandered between: ink it full.
  if (bmPrintLens.w < 0.5) edge = bmPrintEdge(uv, broken);
  else edge = clamp(edge * 1.7, -1.0, 1.0);
  // A rim deep in the fog is not drawn: it stood on the haze like wire.
  edge *= 1.0 - bmPrintFar(depth);
  edge *= clear.x;
  c = mix(c, bmInks[0], max(edge, 0.0) * ${F(P.line)});
  c = mix(c, mix(c, bmInks[5], 0.6), max(-edge, 0.0) * ${F(P.halo)});
  return mix(g, c, bmPrintStrength);
}
#endif
`,ia=`
if (bmPrint.x > 0.5 && bmPrint.x < 1.5)
  result = pow(max(bmPrintPage(pow(clamp(result, 0.0, 1.0), vec3(1.0 / 2.2)), uv, scene.a), vec3(0.0)), vec3(2.2));
`;function aa(e=64){let t=49734321,n=()=>(((t=Math.imul(t^t>>>15,739982445)+0x9e3779b9|0)^t>>>13)>>>0)/4294967296,r=e/2,i=Float32Array.from({length:r**3},n),a=new Uint8Array(e**3),o=0;for(let t=0;t<e;t++)for(let s=0;s<e;s++)for(let c=0;c<e;c++,o++)a[o]=255*(i[(c>>1)+r*((s>>1)+r*(t>>1))]*.55+n()*.45);return a}var oa=new WeakMap;function sa(e){let t=oa.get(e);return t||(t=new A(e,{name:`print grain`,volume:!0,width:64,height:64,depth:64,format:52,mipmaps:!1,minFilter:1,magFilter:1,addressU:0,addressV:0,addressW:0,levels:[aa()]}),oa.set(e,t)),t}var ca=new Float32Array(21),la=new nr,ua=e=>[e.x,e.y,e.z];function da(e,t){let n=e.scope,r=t.inks;if(n.resolve(`bmSky`).setValue(et(e,t.sky)),!r){n.resolve(`bmPrint`).setValue([0,1,0,1]),n.resolve(`bmGrain`).setValue(sa(e));return}n.resolve(`bmPrint`).setValue([t.compose?1:2,r.lift*(t.compose?1:P.lowLift),t.fog.start+(t.fog.end-t.fog.start)*P.farFrom,Math.max(t.fog.start+1,t.fog.end*.8)]),[r.key,r.land,r.light,r.sky,r.warm,r.paper,r.disc].forEach((e,t)=>ca.set(e,t*3)),n.resolve(`bmPrintOwn`).setValue(r.own??P.own),n.resolve(`bmPrintStrength`).setValue(t.strength),n.resolve(`bmInks[0]`).setValue(ca),n.resolve(`bmGrain`).setValue(sa(e));let i=t.camera,a=i.entity,o=Math.tan(i.fov*Math.PI/360);n.resolve(`bmPrintLens`).setValue([i.nearClip,i.farClip,o,+!!t.settled]),n.resolve(`bmPrintEye`).setValue(ua(a.getPosition())),n.resolve(`bmPrintRight`).setValue(ua(a.right)),n.resolve(`bmPrintUp`).setValue(ua(a.up)),n.resolve(`bmPrintAhead`).setValue(ua(a.forward));let s=t.sun?a.forward.dot(t.sun):0;if(!t.sun||s<=.05)return n.resolve(`bmPrintSun`).setValue([0,0,1,0]);la.copy(t.sun).mulScalar(1/(s*o));let c=e.width/Math.max(1,e.height);n.resolve(`bmPrintSun`).setValue([.5+la.dot(a.right)/c*.5,.5+la.dot(a.up)*.5,Math.tan(P.disc*Math.PI/180)/(2*o),1])}var eo=()=>{let e=typeof location>`u`?null:new URLSearchParams(location.search).get(`tone`);return e===`neutral`?`neutral`:e===`filmic`?`filmic`:to},to=`neutral`,no=`return mix(vec3(0.5), color, con);`,ro=`float light = dot(max(color, vec3(0.0)), vec3(0.3, 0.59, 0.11));
			return color * max((0.5 + (light - 0.5) * con) / max(light, 1e-4), 0.3);`,io=e=>e.includes(no)?e.replace(no,ro):void 0,ao=`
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
${ta}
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
`,oo=`bmAdapt = texelFetch(bmEyeState, ivec2(0), 0).g;`;function so(e){let t=j(e);return t?(t.set(`tonemappingNeutralPS`,ao),t.set(`composeMainStartPS`,oo),E()&&D(e),ui(e),!0):!1}function co(e,t){let n=e.scope;n.resolve(`bmGradeOn`).setValue(+!!t.gradeOn),n.resolve(`bmToneCurve`).setValue(+(t.curve===`filmic`)),n.resolve(`bmGrade`).setValue([1+t.grade.brightness,t.grade.contrast,t.grade.saturation]),n.resolve(`bmTint`).setValue(t.grade.tint),n.resolve(`bmVignette`).setValue([t.vignette,.55,1.35,.6]),n.resolve(`bmViewport`).setValue([Math.max(1,t.viewport[0]),Math.max(1,t.viewport[1])])}var lo=()=>typeof location>`u`?void 0:new URLSearchParams(location.search);function uo(e){let t=lo();return!t||t.get(`visuals`)!==`0`&&t.get(e)!==`0`}function es(e,t,n,r){let i=Number(lo()?.get(e));return Number.isInteger(i)&&i>=n&&i<=r?i:t}function I(e){return lo()?.get(e)!==`0`}function ts(e){return!!lo()?.has(e)}var L={from:.45,full:.8,near:.4,far:.85,side:[.9,3.4],widest:2.4,over:[24,44]},ns=e=>Math.min(1,Math.max(0,e));function rs(e,t){let n=ns((e/t-L.from)/(L.full-L.from));return n*n*(3-2*n)}function is(e,t,n,r,i){if(!i)return e;let a=Math.hypot(...r)||1,o=Math.max(0,(r[0]*n[0]+r[1]*n[1]+r[2]*n[2])/a)**6*i.glow,s=n=>(e[n]**2.2*(1-o)+t[n]*o)**(1/2.2);return[s(0),s(1),s(2)]}var as=([e,t,n],r)=>[e*(1-r),t*(1-r*.95),n*(1-r*.86)];function os(e,t,n){let r=t.x-e.x,i=t.z-e.z,a=Math.hypot(r,i)||1,o=Math.atan2(n,a),[s,c]=L.side;return[r/a,i/a,Math.cos(Math.min(L.widest,o*c)),Math.cos(o*s)]}var ss={falloff:.07,ref:0,glow:.45};function cs(e,t,n=ls()){if(!n||e.heightFog===null)return;let r={...ss,...e.heightFog??{}};return t&&(r.glow=0),r}var ls=()=>uo(`heightfog`),us=e=>e.toFixed(3),ds=`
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
						float land = smoothstep(${us(L.near)} * fog_end, ${us(L.far)} * fog_end, gl_FragCoord.z / gl_FragCoord.w);
						land *= smoothstep(bmHazeAt.z, bmHazeAt.w, dot(view.xz, bmHazeAt.xy) / max(length(view.xz), 0.001));
						land *= 1.0 - smoothstep(${us(L.over[0])}, ${us(L.over[1])}, at.y - bmHazeFoot);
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
`;function ec(e){let t=j(e);return t?(t.set(`fogPS`,ds),!0):!1}var tc=new an,nc=new an;function rc(e,t,n,r,i){let a=e.scope;if(a.resolve(`bmFog`).setValue(n?[1,n.falloff,n.ref,n.glow]:[0,0,0,0]),!n)return;tc.mul2(t.projectionMatrix,t.viewMatrix),nc.copy(tc).invert(),a.resolve(`bmFogInvViewProj`).setValue(nc.data);let o=t.entity.getPosition();a.resolve(`bmFogEye`).setValue([o.x,o.y,o.z]),a.resolve(`bmFogSun`).setValue(r),a.resolve(`bmFogGlow`).setValue(i),a.resolve(`bmFogViewport`).setValue([Math.max(1,e.width),Math.max(1,e.height)])}function ic(e,t){let n=e.scope;n.resolve(`bmHaze`).setValue(t?[...t.color.map(e=>e**2.2),1]:[0,0,0,0]),n.resolve(`bmHazeAt`).setValue(t?.sector??[1,0,1,1]),n.resolve(`bmHazeFoot`).setValue(t?.foot??0)}var ac=[`stone`,`brick`,`slate`,`tiles`,`fabric`,`iron`,`limewash`,`glass`,`fort-stone`,`fort-concrete`],R=e=>e-Math.floor(e),z=(e,t)=>R(Math.sin(e*127.1+t*311.7)*43758.5453),B=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},V=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n],oc=[[.96,.82,.73],[.9,.75,.67],[1,.87,.77],[.84,.71,.66],[.77,.65,.6],[.94,.79,.69]];function sc(e,t,n,r,i){let a=Math.floor(t*n),o=a%2?.5:0,s=Math.floor(e*r+o),c=R(e*r+o),l=R(t*n);return{row:a,unit:s,bx:c,by:l,edge:Math.min(Math.min(c,1-c)*(n/r)*1,Math.min(l,1-l))+(i-.5)*.04}}function cc(e,t,n,r,i){let a=S(r*128,i*128,128),o=z(t*.37,n*.71),s=S(r*8,i*8,8),c=S(r*64,i*64,64);if(e===`brick`||e===`limewash`){let t=sc(r,i,20,7,c),n=oc[Math.floor(z(t.unit+3,t.row)*oc.length)%oc.length],l=B(.6,.85,S(r*40,i*40,40))*.05,u=B(.075+l,.03+l,t.edge),d=.9+z(t.unit,t.row+7)*.2+(a-.5)*.16+(o-.5)*.06,f=B(.64,.84,S(r*5,i*5,5))*(.6+a*.4),p=B(.62,.9,S(r*3+7,i*3,3))*.07,m=V(n.map(e=>e*.72*d),[.62,.6,.55],u*.9);m=V(m,[.85,.84,.8],f*.2),m=m.map(e=>e*(1-p));let h=.6-u*.5+(a-.5)*.1+o*.04,g=10+f*6;if(e===`limewash`){let e=S(r*22,i*22,22),t=S(r*9+4,i*9,9),n=Math.max(0,1-Math.abs(Math.sin(r*Math.PI*22+t*9+Math.sin(i*Math.PI*14)*1.3))/.04),a=Math.max(0,1-Math.abs(Math.sin(r*Math.PI*6+s*7+Math.sin(i*Math.PI*4)*1.6))/.02),c=+(o>.985),l=B(.9,.97,S(r*18+3,i*18+9,18))*u,d=S(r*3,i*3,3),f=[.86-d*.08,.85-d*.09,.8-d*.1],p=1-l*.4;m=V(m.map(e=>e*.9),f.map(r=>r+(e-.5)*.06+(t-.5)*.05+(o-.5)*.025-n*.05-a*.12-c*.15),p),h=h*l+p*(.85+e*.05+t*.03)-a*.06-n*.02-c*.05,g=9}return{h,rgb:m,shine:g}}if(e===`stone`){let e=i*5+(S(r*6,i*6,6)-.5)*.18,t=Math.floor(e),n=R(e),c=3+Math.floor(z(t,3)*3),l=r*c+z(t,9)+(S(r*6,i*6,6)-.5)*.12,u=Math.floor(l),d=R(l),f=B(0,.12,Math.min(Math.min(d,1-d)*(5/c),Math.min(n,1-n))),p=z(u+17,t),m=B(.7,.9,S(r*90,i*90,90)),h=B(.74,.86,S(r*12+5,i*12,12))*B(.5,.7,s)*(.7+o*.3),g=.62+p*.22+(a-.5)*.14-m*.08-s*.06,_=[+g,g*.97,g*.92];return _=V([.42,.4,.36],_,f),_=V(_,[.66,.66,.48],h*.45),{h:f*(.65+(a-.5)*.15)-m*.05,rgb:_,shine:14}}if(e===`slate`||e===`tiles`){let t=sc(r,i,10,8,c),n=z(t.unit+1,t.row+5),l=B(.03,.012,t.edge),u=t.by,d=B(.66,.84,S(r*6,i*6,6))*(1-u)*B(.4,.6,s)*.8,f=+(z(t.unit+9,t.row+2)>.96);if(e===`slate`){let e=.55+n*.18+(a-.5)*.08+(o-.5)*.04,t=[e*.9,e*.95,+e];return t=V(t,[.2,.2,.22],l),f&&(t=t.map(e=>e*.72)),t=V(t,[.5,.58,.32],d*.7),{h:.4+u*.3-l*.3-f*.12+a*.04,rgb:t,shine:34-d*20}}let p=Math.sin(t.bx*Math.PI),m=.66+n*.2+(a-.5)*.1,h=[m*1.02,m*.82,m*.66];return h=h.map(e=>e*(.72+p*.32)),h=V(h,[.2,.16,.13],l),f&&(h=h.map(e=>e*.72)),h=V(h,[.55,.6,.35],d*.65),{h:.35+p*.3+u*.18-l*.3-f*.12,rgb:h,shine:24-d*14}}if(e===`iron`){let e=.5+.5*Math.cos(r*Math.PI*2*13),t=B(.02,0,Math.min(R(i*2),1-R(i*2))),n=Math.hypot((R(r*13+.5)-.5)/4,R(i*2+.03)-.04)<.012,o=B(.55,.85,S(r*26,0,26))*B(0,.5,1-R(i*2))*.45,s=B(.6,.9,S(r*5,i*5,5))*.6,c=Math.min(1,o+s*.8),l=.62+e*.16+(a-.5)*.12+(S(r*20,i*20,20)-.5)*.1,u=V([l,l*.99,l*.96],[.46,.3,.2],c);return(n||t>.5)&&(u=u.map(e=>e*.5)),{h:e*.9-t*.2,rgb:u,shine:70-c*50+e*20}}if(e===`glass`){let e=S(r*5,i*3,5),t=S(r*24,i*24,24),n=.84+(e-.5)*.16-B(.6,.95,t)*.04;return{h:e*.5,rgb:[n*.97,n,n],shine:230-t*12}}if(e===`fabric`){let e=(t%4<2?.5:0)+(n%4<2?.5:0),o=B(.55,.62,S(r*4,i*4,4))-B(.62,.7,S(r*4,i*4,4)),c=B(.75,.88,S(r*24,i*24,24))*B(.5,.7,s),l=.78+e*.06+(a-.5)*.12-s*.06-Math.max(0,o)*.12,u=[l,l*.98,l*.92];return u=V(u,[.35,.36,.3],c*.5),{h:.3+e*.1+a*.1,rgb:u,shine:5}}if(e===`fort-stone`){let e=i*5+(S(r*6,i*6,6)-.5)*.12,t=Math.floor(e),n=S(t,4,5),o=r*5+n+(S(r*6,i*6,6)-.5)*.1,c=e=>Math.abs(e-Math.round(e)),l=Math.min(1,Math.min(c(e),c(o))/.065),u=S(Math.floor(o),t,5),d=B(.72,.9,S(r*90,i*90,90)),f=.38+l*(.17+u*.15+a*.15-s*.12-d*.06);return{h:.24+l*(.25+a*.11+s*.14)-d*.04,rgb:[f,f*.976,f*.94],shine:12}}let l=S(r*24,i*6,24),u=S(r*4,i*4,4),d=Math.max(0,S(r*92,i*92,92)-.74)*3,f=B(.015,0,Math.min(R(i*3),1-R(i*3))),p=.81+a*.12-l*.12-u*.23-d*.15-f*.12+(o-.5)*.04;return{h:.51+a*.08+s*.09-d*.2-f*.1,rgb:[p,p*.976,p*.94],shine:12}}function lc(e,t=512){let n=new Uint8Array(t*t*4),r=new Uint8Array(n.length),i=new Float32Array(t*t),a=512/t;for(let o=0;o<t;o++)for(let s=0;s<t;s++){let c=cc(e,s*a,o*a,s/t,o/t),l=(o*t+s)*4;n[l]=Math.max(0,Math.min(255,Math.round(c.rgb[0]*255))),n[l+1]=Math.max(0,Math.min(255,Math.round(c.rgb[1]*255))),n[l+2]=Math.max(0,Math.min(255,Math.round(c.rgb[2]*255))),n[l+3]=255,i[o*t+s]=c.h;let u=Math.max(0,Math.min(255,Math.round(c.shine)));r[l]=r[l+1]=r[l+2]=u,r[l+3]=255}return{diffuse:n,normal:x(i,t,t/256*.8),gloss:r}}function uc(e=128){let t=(t,n)=>S(t*12/e,n*12/e,12)*.65+S((t+n)*6/e,(n-t)*6/e,6)*.35,n=new Uint8Array(e*e*4);for(let r=0;r<e;r++)for(let i=0;i<e;i++){let a=t(i-1,r)-t(i+1,r),o=t(i,r-1)-t(i,r+1),s=Math.hypot(a,o,1);n.set([128+127*a/s,128+127*o/s,128+127/s,255],(r*e+i)*4)}return n}var H=e=>e-Math.floor(e),U=(e,t,n)=>H(Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453),W=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},G=e=>{let t=Float32Array.from({length:e*e},(t,n)=>U(n%e,Math.floor(n/e),e));return(n,r)=>{let i=Math.floor(n),a=Math.floor(r),o=n-i,s=r-a,c=o*o*(3-2*o),l=s*s*(3-2*s),u=(i%e+e)%e,d=u+1===e?0:u+1,f=(a%e+e)%e*e,p=f+e===e*e?0:f+e;return(t[f+u]*(1-c)+t[f+d]*c)*(1-l)+(t[p+u]*(1-c)+t[p+d]*c)*l}},dc=e=>{let t=(t,n)=>Float32Array.from({length:e*e},(r,i)=>U(i%e+t,Math.floor(i/e)+n,e)),n=t(0,0),r=t(39,17),i=t(5,3).map(e=>1/(.7+e*.5));return(t,a,o)=>{let s=t*e+(o-.5)*.7,c=a*e+(o-.5)*.5,l=Math.floor(s),u=Math.floor(c),d=1,f=((l-1)%e+e)%e,p=((u-1)%e+e)%e;for(let t=u-1;t<=u+1;t++){let a=f;for(let o=l-1;o<=l+1;o++){let l=p*e+a,u=s-o-n[l],f=c-t-r[l],m=(u*u+f*f)*i[l]*i[l];m<d&&(d=m),++a===e&&(a=0)}++p===e&&(p=0)}return d<1?(1-Math.sqrt(d))**1.3:0}},el=1024;function tl(e=el){return C(nl(e))}function*nl(e=el){let t=new Uint8Array(e*e*4),n=new Float32Array(e*e),r=new Uint8Array(e*e),i=Array.from({length:9},(e,t)=>({x:U(t,3,97),top:.5+U(t,5,97)*.5,length:.1+U(t,7,97)*.26,sway:.008+U(t,9,97)*.02,width:.0014+U(t,11,97)*.0022,fork:U(t,13,97)<.5?(U(t,15,97)-.5)*.22:0})),a=G(4),o=G(8),s=G(9),c=G(24),l=G(64),u=G(256),d=Float32Array.from({length:8191},(e,t)=>U(t*1.31,t*.73,4096)),f=dc(26),p=dc(61),m=[{cells:12,share:.1,shift:0},{cells:30,share:.08,shift:50}].map(({cells:e,share:t,shift:n})=>{let r=Array.from({length:e*e},(r,i)=>{let a=i%e,o=Math.floor(i/e),s=(U(a+1,o+5,e)-.5)*1.2;if(!(U(a+7+n,o+13,e)>t))return{r:.16+U(a+3,o+1+n,e)*.3,cos:Math.cos(s),sin:Math.sin(s),x:.25+U(a+n,o,e)*.5,y:.25+U(a+39,o+17,e)*.5,tone:U(a+5,o+9,e)}});return{cells:e,stones:r,near:r.map((t,n)=>[-1,0,1].some(t=>[-1,0,1].some(i=>r[(Math.floor(n/e)+t+e)%e*e+(n%e+i+e)%e])))}}),h=Float64Array.from({length:9},(e,t)=>U(t,21,9)),g=Float64Array.from({length:5},(e,t)=>(U(t,1,5)-.5)*.26);for(let _=0;_<e;_++){_%8==0&&(yield);for(let v=0;v<e;v++){let y=v/e,b=_/e,x=a(y*4,b*4),S=o(y*8,b*8),C=c(y*24+5,b*24),w=l(y*64+11,b*64),ee=(b+((x-.5)*.12+(S-.5)*.05+(C-.5)*.02))*5,te=Math.floor(ee),ne=H(ee),re=g[(te%5+5)%5],ie=re+(g[((te+1)%5+5)%5]-re)*W(.72,1,ne),ae=W(.1,0,Math.abs(ne-.9))*W(.45,.75,o(y*8+3,b*8+1)),oe=W(.38,.72,x*.5+S*.5),se=f(y,b,C),ce=p(y,b,w),le=(se*.6+ce*.4)*(.3+oe*.7),ue=W(.3,.05,se)*oe,T=0,de=0,E=0;for(let{cells:e,stones:t,near:n}of m){let r=y*e,i=b*e;if(n[Math.floor(i)*e+Math.floor(r)])for(let n=Math.floor(i)-1;n<=Math.floor(i)+1;n++)for(let a=Math.floor(r)-1;a<=Math.floor(r)+1;a++){let o=t[(n+e)%e*e+(a+e)%e];if(!o)continue;let s=r-a-o.x,c=i-n-o.y,l=Math.abs(s*o.cos+c*o.sin),u=(c*o.cos-s*o.sin)*1.7;if(l>o.r*1.6||Math.abs(u)>o.r*1.6)continue;let d=(l**2.6+Math.abs(u)**2.6)**(1/2.6)/o.r*(.86+w*.28);if(E=Math.max(E,W(1.3,1,d)),d<1){let e=Math.min(1,(1-d)*2.6)*.8+.2*Math.max(0,u/o.r);e>T&&(T=Math.max(.06,e),de=o.tone)}}}let et=b*9+(S-.5)*.9,tt=Math.floor(et),nt=H(y*9+h[(tt%9+9)%9]*9+(C-.5)*.45+H(et)*.3),rt=W(.5,.72,s(y*9+2,b*9+5)),it=(nt*.35+W(.12,0,nt)*.35*W(.02,.2,H(et)))*rt,at=W(.05,0,nt)*rt,D=0;for(let e of i){if(b>e.top||b<e.top-e.length)continue;let t=(e.top-b)/e.length;if(Math.abs(H(y-e.x+.5)-.5)>.2)continue;let n=e.x+Math.sin(b*23+e.x*20)*e.sway+Math.sin(b*9+e.x*7)*e.sway*1.7;for(let r of e.fork&&t>.4?[n,n+(t-.4)*e.fork]:[n]){let n=Math.abs(H(y-r+.5)-.5),i=e.width*(1-t*.75);D=Math.max(D,W(i,i*.35,n))}}let ot=(u(y*256,b*256)+d[(v*7+_*131)%d.length])*.5,st=Math.max(0,(w-.7)/.3),O=.7+ie+(S-.5)*.2+(C-.5)*.14+(ot-.5)*.18-ae*.1+st*.14-ue*.13+le*.1-at*.14+it*.08;O=Math.min(.98,O*(1-(T>.05?0:E*.2)))*(1-D*.38);let k=(_*e+v)*4;if(T>.05){let e=.5+de*.2+(ot-.5)*.16+(w-.5)*.12+T*.1;t[k]=e*240,t[k+1]=e*230,t[k+2]=e*214}else t[k]=O*255,t[k+1]=O*235,t[k+2]=O*202;t[k+3]=255,n[_*e+v]=T*1.1-(T>.05?0:E*.3)+ot*.12+st*.3-ae*.3-ue*.2+le*1.5+C*.7+it*1.1+D*.35,r[_*e+v]=T>.05?36+T*20:14+(1-S)*20+D*20}}return{diffuse:t,normal:x(n,e,4,r)}}function rl(e){return e===`chalk`?`chalk`:e===`mud`?`mud`:e===`sand`?`sand`:`soil`}var K={sprayReach:1.2,scorchDark:.3,sprayDark:{soil:.2,mud:.38,chalk:0,sand:0},sprayCover:{soil:.8,mud:.9,chalk:1,sand:.85},freshSlots:8,freshSeconds:60,minRadius:.8},il=(e,t,n)=>{let r=Math.max(0,Math.min(1,(n-e)/(t-e)));return r*r*(3-2*r)},al=64,ol=new WeakMap;function sl(e){let t=ol.get(e);if(t)return t;let n=Math.max(K.minRadius,e.radius),r=e.shape,i=new Float32Array(al),a=new Float32Array(al),o=e.id*2.399%(Math.PI*2);for(let e=0;e<al;e++){let t=e/al*Math.PI*2-Math.PI;i[e]=r?1+r.roughness*(Math.sin(t*3+r.phase)+.6*Math.sin(t*5-r.phase*.7)):1,a[e]=Math.max(0,Math.min(1,.5+.32*Math.sin(t*7+o)+.22*Math.sin(t*11-o*1.7)+.12*Math.sin(t*3+o*.6)))}let s=cl(e);return t=r?{cos:Math.cos(r.rotation),sin:Math.sin(r.rotation),rx:r.radiusX,rz:r.radiusZ,ox:r.offsetX,oz:r.offsetZ,rim:i,streak:a,reach2:s*s}:{cos:1,sin:0,rx:n,rz:n,ox:0,oz:0,rim:i,streak:a,reach2:s*s},ol.set(e,t),t}function cl(e){return Math.max(K.minRadius,e.shape?.reach??e.radius)*(1+K.sprayReach)+.5}function ll(e){let t=cl(e),n=[];for(let r=Math.floor((e.x-t)/8);r<=Math.floor((e.x+t)/8);r++)for(let i=Math.floor((e.z-t)/8);i<=Math.floor((e.z+t)/8);i++)n.push(`${r},${i}`);return n}var ul={spray:0,scorch:0};function dl(e,t,n){let r=sl(e),i=t-e.x,a=n-e.z;if(i*i+a*a>r.reach2)return ul;let o=i-r.ox,s=a-r.oz,c=(o*r.cos+s*r.sin)/r.rx,l=(-o*r.sin+s*r.cos)/r.rz,u=Math.min(63,Math.floor((Math.atan2(l,c)+Math.PI)/(Math.PI*2)*al)),d=Math.hypot(c,l)/r.rim[u],f=1+K.sprayReach;if(d>=f)return ul;let p=r.streak[u],m=1.05+(f-1.05)*(.35+.65*p);return{spray:il(.82,1,d)*(1-il(1,m,d))*(.6+.4*p),scorch:1-il(.75,1.12,d)}}var eu=class{byPatch=new Map;seen=new Set;add(e){if(this.seen.has(e.id))return[];this.seen.add(e.id);let t=ll(e);for(let n of t){let t=this.byPatch.get(n);t||this.byPatch.set(n,t=[]),t.push(e)}return t}near(e){return this.byPatch.get(e)}clear(){this.byPatch.clear(),this.seen.clear()}};function tu(e,t,n,r,i){if(!n?.length)return t;let a=Float32Array.from(t),o=K.sprayDark[r],s=K.sprayCover[r],c=e.length/3,l=n.map(e=>({c:e,reach:cl(e)})),u=new Map;for(let t=0;t<c;t++){let n=e[t*3],c=e[t*3+2],d=Math.round(n*64)*1048576+Math.round(c*64),f=u.get(d);if(f===void 0){let e=0,t=0;for(let{c:r,reach:i}of l){if(Math.abs(n-r.x)>i||Math.abs(c-r.z)>i)continue;let a=dl(r,n,c);a.spray>e&&(e=a.spray),a.scorch>t&&(t=a.scorch)}f=Math.round(e*1e3)*1024+Math.round(t*1e3),u.set(d,f)}if(!f)continue;let p=Math.floor(f/1024)/1e3,m=f%1024/1e3;if(p<=.001&&m<=.001)continue;let h=t*4,g=(1-K.scorchDark*m)*(1-o*p);if(a[h]*=g,a[h+1]*=g,a[h+2]*=g,!i)continue;let _=a[h+3];r===`chalk`?a[h+3]=Math.max(_,Math.min(2,p*3*s)):a[h+3]=Math.max(_,Math.min(1,p*s))}return a}function nu(e,t,n,r=new Float32Array(K.freshSlots*4)){return r.fill(0),e.map(e=>({...e,age:t-e.bornAt})).filter(e=>e.age>=0&&e.age<K.freshSeconds).sort((e,t)=>Math.hypot(e.crater.x-n.x,e.crater.z-n.z)-Math.hypot(t.crater.x-n.x,t.crater.z-n.z)).slice(0,K.freshSlots).forEach((e,t)=>{let n=e.age/K.freshSeconds;r[t*4]=e.crater.x,r[t*4+1]=e.crater.z,r[t*4+2]=Math.max(K.minRadius,e.crater.shape?.reach??e.crater.radius)*1.15,r[t*4+3]=1-n*n*(3-2*n)}),r}var ru=`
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
`,iu=e=>e-Math.floor(e),au=(e,t,n)=>iu(Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453);function ou(e=512,t=!1){return C(su(e,t))}function*su(e=512,t=!1){let n=new Uint8Array(e*e*4),r=new Uint8Array(n.length),i=new Uint8Array(e*e),a=Float64Array.from({length:324},(e,t)=>au(t%18,Math.floor(t/18),18)),o=Float64Array.from({length:324},(e,t)=>au(t%18+39,Math.floor(t/18)+17,18)),s=new Float32Array(e*e);for(let c=0;c<e;c++)for(let l=0;l<e;l++){l===0&&c%16==0&&(yield);let u=l/e,d=c/e,f=u*18+(S(u*8,d*8,8)-.5)*1.2,p=d*18+(S(u*8+3,d*8+7,8)-.5)*1.2,m=9,h=9;for(let e=-1;e<=1;e++)for(let t=-1;t<=1;t++){let n=Math.floor(f)+t,r=Math.floor(p)+e,i=(r+18)%18*18+(n+18)%18,s=f-n-a[i],c=p-r-o[i],l=Math.sqrt(s*s+c*c);l<m?(h=m,m=l):h=Math.min(h,l)}let g=Math.max(0,1-(h-m)/.1)*Math.max(0,(S(u*8+3,d*8,8)-.35)/.65),_=S(u*128,d*128,128),v=S(u*8,d*8,8),y=Math.max(0,(S(u*64+11,d*64,64)-.72)/.28),b=Math.max(0,1-m/.68),x=Math.min(.98,.45+v*.3+b*b*.16+_*.16-g*.12+y*.2),C=(c*e+l)*4;if(t){let e=Math.abs(Math.sin(d*Math.PI*8+v*.8)),t=e<.1&&y>.1||y>.8,r=Math.min(1,.86+v*.06+_*.06-g*.06-(e<.05&&v>.45?.06:0));n[C]=(t?.3:r)*255,n[C+1]=t?76.5:r*250,n[C+2]=t?.32*255:r*236}else n[C]=x*255,n[C+1]=x*235,n[C+2]=x*202;n[C+3]=255,s[c*e+l]=b*b*.55-g*.08+_*.14+y*.4;let w=15+(1-v)*24+g*28;r[C]=r[C+1]=r[C+2]=i[c*e+l]=w,r[C+3]=255}return{diffuse:n,normal:x(s,e,3,i),gloss:r}}var cu=`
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
${ru}${b}
uniform vec3 material_diffuse;
uniform sampler2D chalkDiffuse;
uniform float chalkLine;
// Multiplies exposed soil on steep faces: Gallipoli's gully sides and trench
// walls are pale yellow clay and sandstone under the scrub. White elsewhere.
uniform vec3 cutTint;
uniform vec4 freshCraters[${K.freshSlots}];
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
  for (int i = 0; i < ${K.freshSlots}; i++) {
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
`,lu=`
uniform float material_gloss;
void getGlossiness() {
  float oldGloss = texture2DBias({STD_GLOSS_TEXTURE_NAME}, {STD_GLOSS_TEXTURE_UV}, {STD_TEXTURE_BIAS}).r;
  float exposed = max(clamp(vVertexColor.a, 0.0, 1.0), smoothstep(0.35, 0.8, 1.0 - abs(dVertexNormalW.y)));
  dGlossiness = material_gloss * mix(oldGloss, earthGlossiness, exposed) + 0.0000001;
}
`,uu=`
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
`,du=e=>e===`low`?[18,26]:[30,42],q={most:4},ed=`
uniform float bmGlowCount;
uniform vec4 bmGlowAt[${q.most}]; // as the camera sees it, and its reach
uniform vec4 bmGlowTint[${q.most}]; // light on things, and in the air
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
  for (int i = 0; i < ${q.most}; i++) {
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
`,td=[],nd=class{lights=td;at=new Float32Array(q.most*4);tint=new Float32Array(q.most*4);view=new Float32Array(2);last=0;ids;constructor(e){this.ids=[`bmGlowCount`,`bmGlowAt[0]`,`bmGlowTint[0]`,`bmGlowView`,`bmGlowRise`].map(t=>e.scope.resolve(t)),this.ids[0].setValue(0),this.ids[1].setValue(this.at),this.ids[2].setValue(this.tint),this.ids[3].setValue(this.view),this.ids[4].setValue(0)}set(e){this.lights=e}aim(e){let t=Math.min(this.lights.length,q.most),n=0;for(let e=0;e<t;e++)n+=this.lights[e].r;if(this.ids[0].setValue(t),this.ids[4].setValue(+(n>this.last)),this.last=n,!t)return;let r=e.viewMatrix.data,i=e.projectionMatrix.data;this.view[0]=1/i[0],this.view[1]=1/i[5];for(let e=0;e<t;e++){let{x:t,y:n,z:i,reach:a,r:o,g:s,b:c,air:l}=this.lights[e];for(let a=0;a<3;a++)this.at[e*4+a]=r[a]*t+r[4+a]*n+r[8+a]*i+r[12+a];this.at[e*4+3]=a,this.tint.set([o,s,c,l],e*4)}this.ids[1].setValue(this.at),this.ids[2].setValue(this.tint),this.ids[3].setValue(this.view)}},rd=new WeakMap;function id(e){let t=rd.get(e);return t||rd.set(e,t=new nd(e)),t}function ad(e){e.diffuse=M(`#0b0f12`),e.emissive=M(`#000000`),e.specular=M(`#a9b4bd`),e.gloss=.88}function od(e){let t=e.texture(`lamp haze`,64,64,()=>{let e=new Uint8Array(16384);for(let t=0;t<4096;t++){let n=Math.hypot(t%64+.5-32,Math.floor(t/64)+.5-32)/32,r=Math.max(0,1-n)**2.4;e.fill(Math.round(r*255),t*4,t*4+4)}return e},!1),n=new st;return n.diffuse=M(`#000000`),n.emissive=M(`#ffa552`),n.useLighting=!1,n.useSkybox=!1,n.opacityMap=t,n.opacityMapChannel=`a`,n.blendType=6,n.depthWrite=!1,n.cull=0,n.update(),n}var sd={on:!1},cd=[`reflectionEnvHQPS`,`reflectionEnvPS`],ld=/(vec3 calcReflection\(vec3 reflDir, float gloss\) \{)[\s\S]*?\n\}/,ud=e=>ld.test(e)?e.replace(ld,`$1
	vec3 dir = cubeMapProject(reflDir) * vec3(-1.0, 1.0, 1.0);
	float level = floor(saturate(1.0 - gloss) * 5.0 + 0.5);
	return processEnvironment({reflectionDecode}(texture2D({LIT_ENV_ATLAS}, mapRoughnessUv(toSphericalUv(dir), level))));
}`):void 0,dd=e=>e.replace(ld,`$1
	return vec3(0.0);
}`),ef=/  if \(bmPrint\.x > 1\.5\) \{([\s\S]*?)    vec3 plain = pow\(([^;]*)\);([\s\S]*?)    color = pow\((max\(mix\([^;]*?vec3\(0\.0\)\)), vec3\(2\.2\)\);\n  \}/,tf=`return pow(color + 0.0000001, vec3(1.0 / 2.2));`;function nf(e){sd.on=!0;let t=j(e);for(let e of cd){let n=ud(t?.get(e)??``);n&&t.set(e,n)}let n=function(e,t){if(ef.test(e)&&t.includes(tf))return{toneMap:e.replace(ef,`  #if (GAMMA == SRGB)
  vec3 plain = pow($2);
  color = plain;
  if (bmPrint.x > 1.5) {$1$3    color = $4;
  }
  bmOnScreen = true;
  #endif`),gamma:`bool bmOnScreen = false;
${t.replace(tf,`if (bmOnScreen) return color;
		${tf}`)}`}}(t?.get(`tonemappingNeutralPS`)??``,t?.get(`gammaPS`)??``);n&&(t.set(`tonemappingNeutralPS`,n.toneMap),t.set(`gammaPS`,n.gamma))}function rf(e,t){let n=j(e);for(let e of cd){let r=n?.get(e);r&&rr(t,e,dd(r))}}var af=[`auto`,`low`,`medium`,`high`],of={low:{postProcessing:!1,ssao:!1,samples:1,cascades:1,shadowDistance:55,shadowResolution:1024},medium:{postProcessing:!0,ssao:{scale:.5,samples:8},samples:2,cascades:2,shadowDistance:90,shadowResolution:2048},high:{postProcessing:!0,ssao:{scale:.5,samples:8},samples:2,cascades:3,shadowDistance:120,shadowResolution:2048}},sf={...of.medium,ssao:{scale:.25,samples:8},shadowDistance:of.low.shadowDistance,shadowResolution:of.low.shadowResolution,pixelRatio:.75},cf={...of.low,shadowDistance:40,shadowEvery:2,canvasSamples:2,leastPixels:.7,lastPixels:.5},lf=(e,t=!1,n=!1)=>t&&e===`medium`?sf:n&&e===`low`?cf:of[e],uf=e.quality;function df(e){return af.includes(e??``)?e:void 0}var ep=class e{static settleMs=2500;static windowMs=4e3;static budgetMs=20;static hitchMs=25;static hitchShare=.08;static passes=6;static tooSlowMs=28;tooSlow=!1;quality=`high`;done=!1;frames=[];elapsed=0;passed=0;frame(t){if(this.done||!(t>0)||t>250||(this.elapsed+=t,this.elapsed<e.settleMs)||(this.frames.push(t),this.elapsed<e.settleMs+e.windowMs))return null;let n=[...this.frames].sort((e,t)=>e-t),r=n[Math.floor(n.length/2)],i=n.filter(t=>t>e.hitchMs).length/n.length;return this.frames=[],this.elapsed=0,this.quality===`low`?(this.tooSlow=r>e.tooSlowMs,this.done=!0,null):r<=e.budgetMs&&(this.quality!==`high`||i<=e.hitchShare)?(this.done=++this.passed>=e.passes,null):(this.passed=0,this.quality=this.quality===`high`?`medium`:`low`,this.quality)}};function tp(e,t){let n=Math.max(1,Math.min(t,e.maxSamples));e.samples!==n&&(e.samples=n,e.backBufferSize.set(0,0))}var np=e=>e.graphicsDevice,rp=(e,t)=>e.side===`wreck`?0:Math.max(-1,Math.min(6,t-e.at)),ip=(e,t,n,r)=>{let i=rp(e,t);return{x:e.x+e.vx*i,y:e.y+e.vy*i,z:e.z+e.vz*i,yaw:e.yaw+e.turn*i,roll:e.roll,pitch:e.pitch,vx:e.vx*30,vy:e.vy*30,vz:e.vz*30,prop:e.side===`wreck`?.6:t*4,type:n,id:r}};function ap(e,t,n,r=[]){r.length=0;for(let a of e.gunners){if(a.actor===n)continue;let o=i(e.map,a.team);r.push(ip(a.plane,t,o===`german`||o===`ottoman`?cr.cross:cr.roundel,1e3+a.id))}return r}function op(e,t,n=[]){for(let r of e??[])n.push(ip(r,t,r.side===`theirs`?lr.cross:ur,2e3+r.id));return n}function sp(e,t){let n=0;for(let r of e)n=Math.max(n,1.4/(1+(Math.hypot(r.x-t.x,r.y-t.y,r.z-t.z)/55)**2));return n}var cp=e=>e*e*(3-2*e),J=(e,t,n)=>e+(t-e)*n,lp=(e,t)=>e.sunPath?cp(Math.min(1,Math.max(0,t/e.sunPath.seconds))):0;function up(e,t,n,r=1){let i=n??e,a=lp(i,t),o=i.sunPath,s=_(i.sun.color),c=o?_(o.color):s,l={elevation:o?J(i.sun.elevation,o.elevation,a):i.sun.elevation,azimuth:o?J(i.sun.azimuth,o.azimuth,a):i.sun.azimuth,intensity:o?J(i.sun.intensity,o.intensity,a):i.sun.intensity,color:[0,1,2].map(e=>J(s[e],c[e],a)),shadowStrength:o?J(i.sun.shadowStrength,o.shadowStrength,a):i.sun.shadowStrength,fogStart:i.fog.start,fogEnd:i.fog.end};if(n){let t=Math.max(0,Math.min(1,1-r))*.4,i=_(e.sun.color);l.intensity=J(l.intensity,e.sun.intensity,t),l.shadowStrength=J(l.shadowStrength,e.sun.shadowStrength,t*.8),l.color=l.color.map((e,n)=>J(e,i[n],t)),l.fogStart=J(n.fog.start,e.fog.start,t),l.fogEnd=J(n.fog.end,e.fog.end,t);let a=Math.max(0,r-.9)*10;l.fogEnd*=1-.12*a}return l}var dp={from:3,full:16};function em(e,t,n){let r=c(t,e.seconds);if(n===void 0)return r;let i=cp(Math.min(1,Math.max(0,(n-dp.from)/(dp.full-dp.from))));return Math.max(r,i)}var tm=new Map;function Y(e){let t=tm.get(e);return t||tm.set(e,t=_(e)),t}function nm(e,t,n){let r=e===0?[1,-n,-t]:e===1?[-1,-n,t]:e===2?[t,1,n]:e===3?[t,-1,-n]:e===4?[t,-n,1]:[-t,-n,-1],i=Math.hypot(r[0],r[1],r[2]);return[r[0]/i,r[1]/i,r[2]/i]}var rm=(e,t)=>{let n=Math.imul(e,374761393)+Math.imul(t,668265263);return(((n=Math.imul(n^n>>>13,0x4bf19f61))^n>>>16)>>>0)/0xffffffff};function im(e,t){let n=Math.floor(e),r=Math.floor(t),i=e-n,a=t-r,o=i*i*(3-2*i),s=a*a*(3-2*a),c=rm(n,r),l=rm(n+1,r),u=rm(n,r+1),d=rm(n+1,r+1);return c+(l-c)*o+(u-c)*s+(c-l-u+d)*o*s}var am=(e,t)=>im(e,t)*.5+im(e*2.03+17,t*2.03+5)*.25+im(e*4.1+3,t*4.1+29)*.15+im(e*8.3+11,t*8.3+7)*.1,om=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},X=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n];function sm(e,t,n,r=1){let i=Y(e.sky.zenith),a=Y(e.sky.horizon),o=Y(e.sky.ground),s=t[1];if(s<0){let r=X(a,o,.6*om(0,.3,-s)),i=e.cloudSea;if(!i)return r;let c=-s+.04,l=am(t[0]/c*i.scale,t[2]/c*i.scale),u=Math.max(0,t[0]*n[0]+t[2]*n[2])/Math.max(.2,Math.hypot(n[0],n[2]));return X(a,X(Y(i.shade),Y(i.top),om(.3,.72,l)*(.75+.25*u)),om(.01,.22,-s))}let c=X(a,i,1-(1-s)**2.6),l=Math.max(0,t[0]*n[0]+t[1]*n[1]+t[2]*n[2]),u=s+.12,d=am(t[0]/u*1.6,t[2]/u*1.6),f=e.sky.clouds,p=om(1-f-.05,1-f+.35,d)*om(.02,.25,s),m=X(X(Y(e.sky.cloud),a,.35),Y(e.sky.cloud),.6+.4*l);if(c=X(c,m,p*.9),e.moonlit){let n=1-p,r=rm(Math.floor(t[0]*150)+Math.floor(t[1]*150)*977,Math.floor(t[2]*150));r<.004*e.moonlit.stars&&(c=X(c,[.72,.8,.94],n**3*om(.06,.3,s)*(.12+.8*(r/(.004*e.moonlit.stars))**3)*(1-l**8)));let i=p*(1-p)*4;c=X(c,Y(e.moonlit.rim),Math.min(1,i*(.1+.75*l**5)+p*.18*l**3))}let h=Y(e.sky.glow),g=1-p*.85,_=r*l**400*.9+(1-r)*l**45*.3,v=l**6*.35*(.4+.6*g)+_*g,y=e=>Math.min(1,c[e]+(h[e]-c[e]*.4)*v);return[y(0),y(1),y(2)]}var cm=e=>e<=.04045?e/12.92:((e+.055)/1.055)**2.4,lm=e=>e<=.0031308?e*12.92:1.055*e**(1/2.4)-.055;function*um(e,t,n=256,r=1,i=32,a=1){let o=[];for(let s=0;s<6;s++){let c=new Uint8Array(n*n*4);for(let o=0;o<n;o++){o%i===0&&(yield`sky`);for(let i=0;i<n;i++){let l=nm(s,(i+.5)/n*2-1,(o+.5)/n*2-1),u=sm(e,[-l[0],l[1],l[2]],t,a),d=(o*n+i)*4;for(let e=0;e<3;e++)c[d+e]=Math.round(Math.min(1,lm(cm(u[e])*r))*255);c[d+3]=255}}o.push(c)}return o}var dm=class{capacity;positions;colors;uvs;indices;count=0;right=[1,0,0];up=[0,1,0];constructor(e){if(this.capacity=e,!Number.isInteger(e)||e<1||e*4>65535)throw Error(`Invalid billboard capacity`);this.positions=new Float32Array(e*12),this.colors=new Uint8Array(e*16).fill(255),this.uvs=new Float32Array(e*8),this.indices=new Uint16Array(e*6);for(let t=0;t<e;t++)this.uvs.set([0,0,1,0,1,1,0,1],t*8),this.indices.set([t*4,t*4+1,t*4+2,t*4,t*4+2,t*4+3],t*6)}begin(e,t){this.count=0,this.right=[e[0],e[1],e[2]],this.up=[t[0],t[1],t[2]]}add(e,t,n,r,i,a=0,o=1){if(this.count>=this.capacity||o<=0)return;let s=a*Math.PI/180,c=Math.cos(s),l=Math.sin(s),u=this.right,d=this.up,f=[(u[0]*c+d[0]*l)*r/2,(u[1]*c+d[1]*l)*r/2,(u[2]*c+d[2]*l)*r/2],p=[(d[0]*c-u[0]*l)*i/2,(d[1]*c-u[1]*l)*i/2,(d[2]*c-u[2]*l)*i/2],m=this.positions,h=this.count*12,g=[[-1,-1],[1,-1],[1,1],[-1,1]];for(let r=0;r<4;r++){let[i,a]=g[r];m[h+r*3]=e+f[0]*i+p[0]*a,m[h+r*3+1]=t+f[1]*i+p[1]*a,m[h+r*3+2]=n+f[2]*i+p[2]*a,this.colors[this.count*16+r*4+3]=Math.round(Math.min(1,o)*255)}this.count++}end(){return this.positions.fill(0,this.count*12),this.count}},eh={least:4},th=`float stepCount = uFogScatterParams.y;`;function nh(e,t=eh.least){if(e.includes(th)&&e.includes(`float rayLength = min(`))return e.replace(th,`float stepCount = max(min(${t.toFixed(1)}, uFogScatterParams.y), ceil(uFogScatterParams.y * sqrt(rayLength / uFogParams.w)));`)}function rh(e){let t=j(e),n=t?.get(`volumetricFogPS`),r=n&&nh(n);return!t||!r?!1:(t.set(`volumetricFogPS`,r),!0)}var ih={stopUnder:32,widths:[2.2,4.9,9.5,24],smallest:64};function ah(e,t,n=ih){let r=Math.min(e,t),i=0;if(r<n.smallest)return 0;do r=Math.floor(r/2),i++;while(r>=n.stopUnder);return i}var oh=e=>{let t=0;for(let n=0;n<e;n++)t+=4**-n;return Math.sqrt(t)},sh=e=>e.toFixed(5),ch=(e=ih.widths)=>`
uniform sampler2D sourceTexture;
varying vec2 uv0;
void main() {
  ivec2 size = textureSize(sourceTexture, 0);
  ivec2 here = ivec2(gl_FragCoord.xy);
  const vec4 falloff = vec4(${e.map(e=>sh(-1/(2*e*e))).join(`, `)});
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
`,lh=e=>`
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
  gl_FragColor = vec4(${Array.from({length:e},(e,t)=>`tent(bmGlow${t}, ${sh(oh(t+1))})`).join(` + `)}, 1.0);
}
`,uh=class extends rn{textures;ids;constructor(e,t,n,r,i){super(e),this.textures=i,j(e).set(`${t}PS`,n),this.shader=lt.createShader(e,{uniqueName:t,attributes:{aPosition:ln},vertexChunk:`quadVS`,fragmentChunk:`${t}PS`}),this.ids=r.map(t=>e.scope.resolve(t))}execute(){this.ids.forEach((e,t)=>e.setValue(this.textures[t])),super.execute()}};function dh(e,t){if(!e||!t.isWebGL2||!j(t)||!lt||[`frameUpdate`,`calcMipLevels`,`createRenderPasses`,`destroyRenderPasses`,`destroyRenderTargets`].some(t=>typeof e[t]!=`function`))return!1;let n=e.frameUpdate.bind(e),r=e.calcMipLevels.bind(e),i=e.createRenderPasses.bind(e),a=!1;return e.frameUpdate=()=>{let{width:t,height:r}=e._sourceTexture,i=ah(t,r)>0;i!==a&&(e.destroyRenderPasses(),e.destroyRenderTargets(1),a=i),n()},e.calcMipLevels=(e,t,n)=>a?ah(e,t)+1:r(e,t,n),e.createRenderPasses=n=>{if(!a)return i(n);let r=n-1,o=e.renderTargets,s=o[r-1].colorBuffer,c=o[r];i(r);for(let t of e.beforePasses.splice(r))t.destroy();let l=new uh(t,`BmGlowWide`,ch(),[`sourceTexture`],[s]);l.init(c,{resizeSource:s,scaleX:1,scaleY:1}),l.setClearColor(tn.BLACK);let u=[...o.slice(1,r-1),c].map(e=>e.colorBuffer),d=new uh(t,`BmGlowLayers${u.length}`,lh(u.length),u.map((e,t)=>`bmGlow${t}`),u);d.init(o[0]),d.blendState=k.ADDBLEND,e.beforePasses.push(l,d)},!0}var eg={start:30,end:60},tg=`ao = pow(ao, uPower);`,ng=`void main()`,rg=`vec3 normal = computeViewSpaceNormal(origin, uv);`;function ig(e,t=eg){if(!e.includes(tg)||!e.includes(`highp vec3 origin`)||!e.includes(rg)||!e.includes(ng))return;let[n,r]=[t.start.toFixed(1),t.end.toFixed(1)];return e.replace(ng,`${ot}
${ng}`).replace(tg,`${tg}
		ao = mix(ao, 1.0, smoothstep(${n}, ${r}, abs(origin.z)));
		ao = mix(ao, 1.0, bmVeil(origin).x);`).replace(rg,`if (abs(origin.z) >= ${r}) {
			gl_FragColor = vec4(1.0);
			return;
		}
		${rg}`)}function ag(e,t,n){let r=j(t),i=lt;if(!e||!r||!i)return!1;let a=r.get(`ssaoPS`),o=a&&ig(a);if(!o)return!1;r.set(`ssaoFadedPS`,o);let s=new Map,c=i.addScreenDepthChunkDefines(n.shaderParams,s);return e.shader=i.createShader(t,{uniqueName:`SsaoFadedShader${c}`,attributes:{aPosition:ln},vertexChunk:`quadVS`,fragmentChunk:`ssaoFadedPS`,fragmentDefines:s}),!0}var og={viewModelDepth:1.15,stillBlend:.09,movingBlend:.22,fastPixels:24,jumpPixels:48,edgeFade:.8,hot:[.6,.95],clipSigma:1.25,extraSharpness:.1,jitter:1},Z=e=>e.toFixed(4);function sg(e=og){return`
#include "sampleCatmullRomPS"
#include "screenDepthPS"
${E()?tt:na}
${ed}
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
  float hot = 0.0;
  for (float x = -1.0; x <= 1.0; ++x) {
    for (float y = -1.0; y <= 1.0; ++y) {
      vec3 raw = texture2D(sourceTexture, uv0 + vec2(x, y) / textureSize).rgb;
      hot = max(hot, raw.r - raw.b);
      vec3 s = toYCoCg(bmGlowOn(raw, lit, air));
      m1 += s;
      m2 += s * s;
    }
  }
  vec3 mean = m1 / 9.0;
  vec3 sigma = sqrt(max(m2 / 9.0 - mean * mean, vec3(0.0)));

  // An edge belongs to what stands in front: it moves with the nearest thing
  // about it, or a turn takes half of each edge pixel's history from behind.
  float nearest = linearDepth;
  vec2 around = 1.0 / textureSize;
  nearest = min(nearest, getLinearScreenDepth(uv0 + around));
  nearest = min(nearest, getLinearScreenDepth(uv0 - around));
  nearest = min(nearest, getLinearScreenDepth(uv0 + vec2(around.x, -around.y)));
  nearest = min(nearest, getLinearScreenDepth(uv0 + vec2(-around.x, around.y)));
  bool viewModel = nearest < ${Z(e.viewModelDepth)};
  vec2 historyUv = viewModel ? uv0 : reproject(uv0, delinearizeDepth(nearest));
  bool outside = historyUv.x < 0.0 || historyUv.x > 1.0 || historyUv.y < 0.0 || historyUv.y > 1.0;
  bool broken = false;
  float edge = bmPrint.x > 0.5 ? bmPrintEdge(uv0, broken) : 0.0;
  if (outside || taaFresh > 0.5) {
    gl_FragColor = vec4(source.rgb, edge);
    return;
  }

  vec4 before = SampleTextureCatmullRom(TEXTURE_PASS(historyTexture), historyUv, textureSize);
  vec3 history = toYCoCg(max(before.rgb, vec3(0.0)));
  history = clipToBox(mean - ${Z(e.clipSigma)} * sigma, mean + ${Z(e.clipSigma)} * sigma, history);

  float pixels = length((uv0 - historyUv) * textureSize);
  float blend = mix(${Z(e.stillBlend)}, ${Z(e.movingBlend)}, clamp(pixels / ${Z(e.fastPixels)}, 0.0, 1.0));
  // What was there before a burst is too dark now: kept, it left dark specks in the grass.
  float fresh = max(blend, bmGlowRise * clamp(lit.r * 8.0, 0.0, 1.0));
  fresh = max(fresh, smoothstep(${Z(e.hot[0])}, ${Z(e.hot[1])}, hot));
  float wCurrent = fresh / (1.0 + current.x);
  float wHistory = (1.0 - fresh) / (1.0 + history.x);
  vec3 resolved = (current * wCurrent + history * wHistory) / (wCurrent + wHistory);
  // No clipping box holds the edges, so what they were must go at once where
  // nothing is broken now, and wherever the view has jumped.
  float renew = pixels > ${Z(e.jumpPixels)} ? 1.0 : broken ? blend : ${Z(e.edgeFade)};
  gl_FragColor = vec4(max(fromYCoCg(resolved), vec3(0.0)), clamp(mix(before.a, edge, renew), -1.0, 1.0));
}
`}function cg(e,t){e.historyTextures.forEach((n,r)=>{e.historyRenderTargets[r].destroy(),n.destroy();let i=e.historyTextures[r]=new A(t,{name:`TAA history with edges ${r}`,width:4,height:4,format:12,mipmaps:!1,minFilter:1,magFilter:1,addressU:1,addressV:1});e.historyRenderTargets[r]=new ct({colorBuffer:i,depth:!1})}),e.historyTexture=e.historyTextures[0],e.init(e.historyRenderTargets[0],{resizeSource:e.sourceTexture})}function lg(e,t,n){let r=j(t),i=lt;if(!e||!r||!i||typeof e.before!=`function`||!r.get(`sampleCatmullRomPS`)||!r.get(`screenDepthPS`))return!1;r.set(`bmTaaResolvePS`,sg());let a=new Map,o=i.addScreenDepthChunkDefines(n.shaderParams,a);e.shader=i.createShader(t,{uniqueName:`BmTaaResolveShader${o}`,attributes:{aPosition:ln},vertexChunk:`quadVS`,fragmentChunk:`bmTaaResolvePS`,fragmentDefines:a}),e.historyTextures.length&&cg(e,t);let s=t.scope.resolve(`taaFresh`),c=e.before.bind(e),l=0,u=0;return e.before=()=>{c(),id(t).aim(n.camera);let{width:r,height:i}=e.sourceTexture;s.setValue(+(r!==l||i!==u)),l=r,u=i},!0}var ug=typeof location<`u`&&new URLSearchParams(location.search).has(`depthPrepass`);function dg(e){let t=cn?.prototype;return!ug&&e.isWebGL2&&!!t&&[`createRenderTarget`,`setupScenePrepass`,`setupScenePass`,`setupSsaoPass`,`sanitizeOptions`,`frameUpdate`,`reset`].every(e=>typeof t[e]==`function`)}var e_=class extends cn{get hooks(){return this}wantsResolvedDepth(){let e=this.hooks.options;return!!e&&e.prepassEnabled&&!e.stencil&&e.ssaoType!==`lighting`}sanitizeOptions(e){let t=super.sanitizeOptions(e);return t.sceneTextureDepth&&t.samples===1&&!t.stencil&&t.ssaoType!==`lighting`&&(t.sceneTextureDepth=!1,t.prepassEnabled=!0),t}createRenderTarget(e,t,n,r,i){if(e!==`SceneColor`||!t||!this.wantsResolvedDepth())return super.createRenderTarget(e,t,n,r,i);let a=this.app.graphicsDevice,o=super.createRenderTarget(e,!1,!1,r,i),s=[...o._colorBuffers];return o.destroy(),this.resolvedDepth=new A(a,{name:`SceneResolvedDepth`,width:4,height:4,format:16,mipmaps:!1,minFilter:0,magFilter:0,addressU:1,addressV:1}),new ct({name:e,colorBuffers:s,depthBuffer:this.resolvedDepth,samples:r})}setupScenePrepass(e){if(!this.resolvedDepth)return super.setupScenePrepass(e);let t=this.cameraComponent.shaderParams;t.sceneDepthMapLinear=!1,t.sceneDepthMapPacked=!1,t.sceneDepthMapReciprocal=!1}setupScenePass(e){let t=super.setupScenePass(e),n=this.hooks.scenePass;return this.resolvedDepth&&n&&(n.depthStencilOps.storeDepth=!0,n.depthStencilOps.resolveDepth=!0),t}setupSsaoPass(e){super.setupSsaoPass(e),ag(this.hooks.ssaoPass,this.app.graphicsDevice,this.cameraComponent)}setupBloomPass(e,t){super.setupBloomPass(e,t),I(`shortbloom`)&&dh(this.hooks.bloomPass,this.app.graphicsDevice)}setupVolumetricFogPass(e){this.resolvedDepth&&e.samples===1&&(this.hooks.rtSceneColor??=new ct({name:`SceneColorOnly`,colorBuffers:[this.hooks.sceneTexture],depth:!1})),super.setupVolumetricFogPass(e),I(`shaftsteps`)&&rh(this.app.graphicsDevice)}setupTaaPass(e){let t=super.setupTaaPass(e),n=this.hooks.taaPass;return lg(n,this.app.graphicsDevice,this.cameraComponent),n?.historyTexture??t}frameUpdate(){if(super.frameUpdate(),this.eyePass?.turn(),!this.resolvedDepth)return;let e=this.hooks.scenePass,t=e.options.resizeSource??this.app.graphicsDevice.backBuffer;this.hooks.rtSceneColor?.resize(Math.floor(t.width*e.scaleX),Math.floor(t.height*e.scaleY));let n=this.app.graphicsDevice;n.scope.resolve(`uSceneDepthMap`).setValue(this.resolvedDepth),this.cameraComponent.camera.publishSceneDepthMap?.(this.resolvedDepth,n.renderVersion)}collectPasses(){let e=super.collectPasses(),t=this.hooks,n=this.app.graphicsDevice;if(!oi()||!di(n)||!t.sceneTexture)return e;this.eyePass??=new ea(n,t.sceneTexture);let r=e.indexOf(t.composePass);return e.splice(r<0?e.length:r,0,this.eyePass),e}reset(){this.eyePass?.destroy(),this.eyePass=null,this.resolvedDepth=null,super.reset()}},t_=class extends dn{createRenderPass(){let e=this;return dg(e.app.graphicsDevice)?new e_(e.app,this,e.cameraComponent,e.options):super.createRenderPass()}get eyePass(){let e=this.renderPassCamera;return e instanceof e_?e.eyePass??void 0:void 0}get sceneTarget(){let e=this.renderPassCamera;return e?.sceneTexture&&{format:e.sceneTexture.format,samples:e.options?.samples??1}}get resolvedDepth(){let e=this.renderPassCamera;return e instanceof e_&&!!e.resolvedDepth&&!e.prePass}};function n_(e,t=!0){return t?{bloom:e?.5:.45,bloomThreshold:e?.65:.8,sharpness:.2,grain:e?.022:.014,dither:!0}:{bloom:0,bloomThreshold:0,sharpness:0,grain:0,dither:!1}}var r_=()=>{let e=typeof location>`u`?null:new URLSearchParams(location.search).get(`bloom`),[t,n]=(e??``).split(`,`).map(Number);return e===null||!Number.isFinite(t)?void 0:{intensity:Math.max(0,t),threshold:Number.isFinite(n)?Math.max(0,n):void 0}},i_=()=>typeof location>`u`||new URLSearchParams(location.search).get(`finish`)!==`0`;function a_(e){if(e.grain<=0&&!e.dither)return{declarations:``,end:``};let t=[`{`,`  vec3 finishG = pow(max(result, vec3(0.0)), vec3(1.0 / 2.2));`,`  vec2 finishPx = gl_FragCoord.xy;`];return e.grain>0&&t.push(`  vec2 finishSeed = finishPx + fract(uFinishTime * vec2(7.31, 3.17)) * vec2(311.7, 173.3);`,`  float finishN = finishHash(finishSeed) + finishHash(finishSeed + 57.3) - 1.0;`,`  float finishL = dot(finishG, vec3(0.299, 0.587, 0.114));`,`  finishG += finishN * ${e.grain.toFixed(4)} * mix(1.0, 0.3, smoothstep(0.25, 0.9, finishL)) * (0.35 + 0.65 * smoothstep(0.0, 0.08, finishL));`),e.dither&&t.push(`  finishG += (finishHash(finishPx * 1.37 + 11.0) + finishHash(finishPx * 0.71 + 3.0) - 1.0) / 255.0;`),t.push(`  result = pow(max(finishG, vec3(0.0)), vec3(2.2));`,`}`),{declarations:`
uniform float uFinishTime;
float finishHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`,end:t.join(`
`)}}var o_=new WeakSet;function s_(e,t,n){let r=r_();t.bloom.intensity=r?.intensity??n.bloom,t.bloom.threshold=r?.threshold??n.bloomThreshold,t.rendering.sharpness=n.sharpness;let i=e.graphicsDevice,a=j(i);if(!a)return;let o=a_(n),s=E();if(s&&a.set(`composeCasPS`,it),a.set(`composeDeclarationsPS`,(s?at:ra)+o.declarations),a.set(`composeMainEndPS`,(s?rt:ia)+o.end),n.grain>0&&!o_.has(e)){o_.add(e);let t=i.scope.resolve(`uFinishTime`),n=0;e.on(`update`,e=>{n=(n+e)%1e3,t.setValue(n)})}}var c_={pictures:16,patience:240},l_=class{device;timer;times=[];waiting=[];asked=!1;open=!1;seen=0;glances=0;glanced=[];constructor(e,t){this.device=e,this.timer=t}ask(){return this.timer?(this.asked=!0,this.times.length>=c_.pictures?[...this.times].sort((e,t)=>e-t)[this.times.length>>1]:this.seen>c_.patience?null:void 0):null}rest(){this.asked=!1,this.times=[],this.seen=0}glance(){let e=this.glanced.sort((e,t)=>e-t),t=e[e.length>>1];return this.glanced=[],this.glances=this.timer?c_.pictures:0,t}get wanted(){return this.asked&&this.times.length+this.waiting.length<c_.pictures}keep(e){this.asked&&this.times.push(e),this.glanced.length<c_.pictures&&this.glanced.push(e)}begin(){let{gl:e,gpuProfiler:t}=this.device;if(!e||!this.timer||t?.enabled||(this.collect(e,this.timer),!this.wanted&&!this.glances))return;let n=e.createQuery();n&&(this.glances&&this.glances--,e.beginQuery(this.timer.TIME_ELAPSED_EXT,n),this.waiting.push(n),this.open=!0)}end(){this.asked&&this.seen++;let{gl:e,gpuProfiler:t}=this.device;t?.enabled?this.asked&&t.frameTime&&this.times.push(t.frameTime):this.open&&e.endQuery(this.timer.TIME_ELAPSED_EXT),this.open=!1}collect(e,t){if(!this.waiting.length)return;let n=e.getParameter(t.GPU_DISJOINT_EXT);for(;this.waiting.length&&(n||e.getQueryParameter(this.waiting[0],e.QUERY_RESULT_AVAILABLE));){let t=this.waiting.shift();n||this.keep(e.getQueryParameter(t,e.QUERY_RESULT)/1e6),e.deleteQuery(t)}}},u_=new WeakMap;function d_(e){let t=u_.get(e);if(!t){let n=e.graphicsDevice;t=new l_(n,n.gl?.getExtension(`EXT_disjoint_timer_query_webgl2`)??null),e.on(`prerender`,t.begin,t),e.on(`postrender`,t.end,t),u_.set(e,t)}return t}var e1={maxPixelRatio:2,targetFps:60,steps:4,window:45,missAt:1.12,pacedMissAt:1.06,bigMissAt:1.6,keepAt:1.04,keepWindows:2,barMs:8e3,maxBarMs:12e4,fits:1.1,fitsAgain:.8,askAgainMs:1e4,crawlMs:50,crawlSpellMs:4e3,crawlSpells:2,crawlMostMs:500,walkMs:22},t1=[240,165,144,120,100,90,75,60,50,30];function n1(e){let t=1e3/60;for(let n of t1)Math.abs(1e3/n-e)<Math.abs(t-e)&&(t=1e3/n);return t}var r1=(e,t=e1)=>Math.max(1,Math.min(t.maxPixelRatio,e||1)),i1=class{maxRatio;rules;gauge;least;lastRatio;floor;level=0;samples=[];refreshMs;kept=0;clock=0;barredUntil=new Map;barMs;crawling=!1;crawls=0;spellMs=0;spellFrames=0;dropped=new Set;constructor(e,t=e1,n,r=1,i=r){this.maxRatio=e,this.rules=t,this.gauge=n,this.least=r,this.lastRatio=i,this.maxRatio=Math.max(1,e),this.floor=Math.min(1,r)/this.maxRatio,this.barMs=t.barMs}get scale(){return this.crawling?this.lastRatio/this.maxRatio:this.scaleAt(this.level)}scaleAt(e){return this.floor>=1?1:this.floor+(1-this.floor)*e/this.rules.steps}fits(e,t){let n=this.gauge?this.gauge.ask():null;if(n===void 0)return;let r=(this.scaleAt(e)/this.scale)**2;return n===null||n*r<=t*(this.dropped.has(e)?this.rules.fitsAgain:this.rules.fits)}get pixelRatio(){return this.scale*this.maxRatio}get last(){return this.crawling}get room(){return{less:this.level>0,more:this.floor<1&&this.level<this.rules.steps}}get refresh(){return this.refreshMs}crawl(e,t){if(this.lastRatio>=this.least||this.level>0||!t||!(e>0))return this.crawls=this.spellMs=this.spellFrames=0,!1;if(this.spellMs+=Math.min(e,this.rules.crawlMostMs),this.spellFrames++,this.spellMs<this.rules.crawlSpellMs)return!1;let n=this.spellMs/this.spellFrames;return this.spellMs=this.spellFrames=0,this.crawls=(this.crawling?n<this.rules.walkMs:n>this.rules.crawlMs)?this.crawls+1:0,this.crawls<this.rules.crawlSpells?!1:(this.crawling=!this.crawling,this.crawls=0,!0)}frame(e,t,n,r=!1){if(this.crawl(e,t))return this.scale;if(!(e>0)||e>250||(this.clock+=e,this.samples.push(e),this.samples.length<this.rules.window))return;let i=[...this.samples].sort((e,t)=>e-t),a=this.samples.reduce((e,t)=>e+t,0)/this.samples.length;this.samples=[];let o=n1(i[Math.floor(i.length*.1)]);if(this.refreshMs=Math.min(this.refreshMs??o,o),!t||this.floor>=1){this.kept=0,this.gauge?.rest();return}let s=n??Math.max(this.refreshMs,1e3/this.rules.targetFps),c=n?this.rules.pacedMissAt:this.rules.missAt,l=this.level;if(!this.crawling){if(a>s*c&&this.level>0){let e=a>s*this.rules.bigMissAt?2:1;this.barredUntil.set(this.level,this.clock+this.barMs),this.dropped.add(this.level),this.barMs=Math.min(this.rules.maxBarMs,this.barMs*2),this.level=Math.max(0,this.level-e),this.kept=0}else if(a<s*this.rules.keepAt&&!r){this.kept++;let e=this.level+1;if(this.kept>=this.rules.keepWindows&&e<=this.rules.steps&&(this.barredUntil.get(e)??0)<=this.clock){let t=this.fits(e,s);if(t===void 0)return;t?this.level=e:this.barredUntil.set(e,this.clock+this.rules.askAgainMs),this.kept=0}}else this.kept=0;return this.kept||this.gauge?.rest(),this.level===l?void 0:this.scale}}},a1=()=>typeof location>`u`||new URLSearchParams(location.search).get(`dynres`)!==`0`,o1={extinction:.5,ambientIntensity:.15},s1={trenches:{density:.006,heightFalloff:.09,anisotropy:.6,intensity:.9,maxDistance:140,steps:20,scale:.5},"spring-offensive":{density:.0055,heightFalloff:.08,anisotropy:.6,intensity:.9,maxDistance:150,steps:20,scale:.5},verdun:{density:.005,heightFalloff:.08,anisotropy:.55,intensity:.8,maxDistance:130,steps:20,scale:.5}},c1=e=>{let n=typeof location<`u`?new URLSearchParams(location.search).get(`shafts`):null;return n===`1`||n!==`0`&&!!e&&!!t(e).lightShafts};function l1(e,t){let n=e.patientShaders;e.patientShaders=!1;try{return t()}finally{e.patientShaders=n}}function*u1(e,t){let n=l1(e,()=>tr.generateLightingSource(t)),r,i=!1;try{yield;let a=r=new A(t.device,{name:`envAtlas`,width:512,height:512,format:7,type:nn,projection:er,addressU:1,addressV:1,mipmaps:!1});for(let t of d1())l1(e,()=>ut(n,a,t)),yield;return i=!0,a}finally{n.destroy(),i||r?.destroy()}}function d1(){let e=(e,t,n,r)=>({rect:new dt(e,t,n,r),seamPixels:1}),t=[];for(let n=0,r=0;n<6;n++)t.push({numSamples:1,...e(r,r,512>>n,256>>n)}),r+=256>>n;for(let n=1,r=256;n<7;n++){let i=256>>n;t.push({numSamples:1024,distribution:`ggx`,specularPower:Math.max(1,2048>>n*2),...e(0,r,512>>n,i)}),r+=i}return t.push({numSamples:2048,distribution:`lambert`,...e(128,384,64,32)}),t}var e0=new WeakSet;function t0(e,t,n){if(!t.extParallelShaderCompile||!e.patientShaders||e0.has(t))return;e0.add(t);let r=n();(function(e){let t=tr.generateLightingSource(e),n=tr.generateAtlas(t);return t.destroy(),n})(r).destroy(),r.destroy()}function n0(e){let{scene:t,graphicsDevice:n}=e;if(t.skybox||t.envAtlas)return()=>{};let r=e=>new A(n,{name:`sky to come`,width:4,height:4,mipmaps:!1,cubemap:e,...e?{format:20}:{format:7,type:nn}}),i=t.skybox=r(!0),a=t.envAtlas=r(!1);return()=>{t.skybox===i&&(t.skybox=null),t.envAtlas===a&&(t.envAtlas=null),i.destroy(),a.destroy()}}var Q={height:160,tile:300,speed:4,shadow:.16,opacity:.55},r0=()=>uo(`clouds`),i0=(e,t,n)=>t||n?0:Math.max(0,Math.min(1,e.sky.clouds));function a0(e=256,t=.6){let n=new Uint8Array(e*e*4),r=(e,t,n)=>{let r=Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453;return r-Math.floor(r)},i=(e,t,n)=>{let i=e*n,a=t*n,o=Math.floor(i),s=Math.floor(a),c=i-o,l=a-s,u=c*c*(3-2*c),d=l*l*(3-2*l),f=r(o,s,n),p=r(o+1,s,n),m=r(o,s+1,n),h=r(o+1,s+1,n);return f+(p-f)*u+(m-f)*d+(f-p-m+h)*u*d},a=1-t*.75;for(let t=0;t<e;t++)for(let r=0;r<e;r++){let o=r/e,s=t/e,c=i(o,s,4)*.5+i(o,s,8)*.25+i(o,s,16)*.15+i(o,s,32)*.1,l=Math.max(0,Math.min(1,(c-a)/.22));n.set([255,255,255,Math.round(l*255)],(t*e+r)*4)}return n}var o0=class{texture;entity;material;shadow=new Float32Array(4);sun=new Float32Array(3);height;radius;constructor(e,t,n,r,i){this.texture=r,this.height=Math.min(Q.height,i*.5),this.radius=Math.sqrt(i*i-this.height*this.height)*.95;let a=e.graphicsDevice,o=this.material=new st;o.useLighting=!1,o.useSkybox=!1,o.useFog=!1,o.diffuse=new tn(0,0,0),o.emissive=new tn().fromString(n.sky.cloud),o.emissiveIntensity=1.15,o.opacityMap=this.texture,o.opacityMapChannel=`a`,o.opacity=Q.opacity,o.opacityVertexColor=!0,o.opacityVertexColorChannel=`a`,o.blendType=2,o.depthWrite=!1,o.cull=0,o.update();let s=this.radius,c=Q.tile,l=[],u=[],d=[],f=[],p=[0,.35,.6,.8,1];l.push(0,0,0),u.push(0,0),d.push(1,1,1,1);for(let e=1;e<p.length;e++)for(let t=0;t<32;t++){let n=t/32*Math.PI*2,r=Math.cos(n)*p[e]*s,i=Math.sin(n)*p[e]*s;l.push(r,0,i),u.push(r/c,i/c),d.push(1,1,1,1-Math.max(0,Math.min(1,(p[e]-.5)/.5))**1.5)}for(let e=0;e<32;e++)f.push(0,1+e,1+(e+1)%32);for(let e=1;e<p.length-1;e++)for(let t=0;t<32;t++){let n=1+(e-1)*32+t,r=1+(e-1)*32+(t+1)%32;f.push(n,n+32,r+32,n,r+32,r)}let m=new on(a);m.setPositions(l),m.setNormals(l.map((e,t)=>t%3==1?-1:0)),m.setUvs(0,u),m.setColors(d),m.setIndices(f),m.update(4),this.entity=new sn(`cloud layer`);let h=new O(m,o,this.entity);h.cull=!1,this.entity.addComponent(`render`,{meshInstances:[h],castShadows:!1,receiveShadows:!1}),t.addChild(this.entity)}update(e,t,n,r,i,a){let o=Q.tile,s=t.x*Q.speed*e%o,c=t.z*Q.speed*e%o,l=Math.round((n.x-s)/o)*o+s,u=Math.round((n.z-c)/o)*o+c;this.entity.setPosition(l,this.height,u),this.shadow[0]=(-l/o%1+1)%1,this.shadow[1]=(-u/o%1+1)%1,this.shadow[2]=1/o,this.shadow[3]=i?Q.shadow:0;let d=Math.max(.15,r.y);this.sun[0]=r.x/d,this.sun[1]=this.height,this.sun[2]=r.z/d,a.scope.resolve(`cloud_shadow`).setValue(this.shadow),a.scope.resolve(`cloud_sun`).setValue(this.sun)}},s0={color:`#a9bfe6`,intensity:1.2,range:19};function c0(e){let t=e.joint(`night lamps`,e.mapRoot);e.lampHaze=void 0;let n=e.look.nightVision??(e.map.hold&&s0);if(n&&(e.nightVision=e.joint(`night vision`,e.app.root),e.nightVision.addComponent(`light`,{type:`omni`,color:M(n.color),intensity:e.map.night?n.intensity:0,range:n.range,castShadows:!1})),e.flareRigs=Array.from({length:3},()=>{let n=e.joint(`flare light`,t);n.addComponent(`light`,{type:`omni`,color:M(`#eaf4d6`),intensity:0,range:70,castShadows:!1});let r=(n,r)=>{let i=e.joint(n,t);return i.addComponent(`render`,{type:`plane`,material:e.dustMaterial(r,!0),castShadows:!1,receiveShadows:!1}),i},i={light:n,core:r(`flare`,`#ffffff`),halo:r(`flare halo`,`#dcefc6`)};return i.light.enabled=i.core.enabled=i.halo.enabled=!1,i}),e.burstLights=Array.from({length:3},()=>{let n=e.joint(`burst light`,t);return n.addComponent(`light`,{type:`omni`,color:M(`#ffd9a0`),intensity:0,range:40,castShadows:!1,mask:3}),n.enabled=!1,{light:n,bornAt:-1e9,radius:0}}),e.craterGlows=Array.from({length:6},()=>{let n=e.joint(`crater embers`,t);return n.addComponent(`render`,{type:`plane`,material:e.dustMaterial(`#ff6a20`,!0),castShadows:!1,receiveShadows:!1}),n.enabled=!1,n}),!e.map.night)return;let r={brazier:[`#ff8a3a`,2],lantern:[`#ffc878`,.9],flag:[`#ffdca8`,.8]};for(let n of ee(e.map)){if(n.kind===`electric`)continue;let[i,a]=r[n.kind];e.joint(`${n.kind} light`,t,n.x,n.y+.25,n.z).addComponent(`light`,{type:`omni`,color:M(i),intensity:a,range:n.radius*1.35,castShadows:!1}),n.kind===`flag`&&(e.cube(`flag lamp`,n.x+.09,n.y,n.z,.1,.15,.1,`#000000`,!1,t).render.material=e.glowMaterial(`#ffd9a0`),e.cube(`flag lamp cap`,n.x+.09,n.y+.1,n.z,.13,.04,.13,`#2a2621`,!1,t))}let i=ee(e.map).filter(e=>e.kind!==`electric`);i.length&&(e.lampHaze={...e.billboards(`lamp haze`,t,i.length,`#ffae62`,.5,od(e)),lamps:i});let a=f(ae(e.map)),o=new on(e.app.graphicsDevice);o.setPositions(a.positions),o.setNormals(a.normals),o.setColors(a.colors),o.setIndices(a.indices),o.update(4);let s=e.joint(`lane tape`,t),c=new O(o,e.paintedMaterial(),s);c.castShadow=!1,s.addComponent(`render`,{meshInstances:[c],castShadows:!1})}function l0(e,t,n,r,i,a,o){let s=new dm(r),c=new on(e.app.graphicsDevice),l=o??e.dustMaterial(i);l.opacity=a,l.opacityVertexColor=!0,l.opacityVertexColorChannel=`a`,l.update(),c.setPositions(s.positions),c.setUvs(0,s.uvs),c.setColors32(s.colors),c.setIndices(s.indices),c.update(4);let u=e.joint(t,n),d=new O(c,l,u);return d.castShadow=!1,d.cull=!1,u.addComponent(`render`,{meshInstances:[d],castShadows:!1,receiveShadows:!1}),{buffer:s,mesh:c}}function u0(e,t){let n=e.camera.right,r=e.camera.up;return t.buffer.begin([n.x,n.y,n.z],[r.x,r.y,r.z]),t.buffer}function d0(e,t){t.buffer.end(),t.mesh.setPositions(t.buffer.positions),t.mesh.setColors32(t.buffer.colors),t.mesh.update(4,!1)}function ev(e){let t=e.look.atmosphere,n=e.joint(`atmosphere`,e.mapRoot),r=w(e.map,t.fieldWidth),i=le(e.map),a=te(ce(e.map)),o=new on(e.app.graphicsDevice);o.setPositions(a.positions),o.setNormals(a.normals),o.setColors(a.colors),o.setIndices(a.indices),o.update(4);let s=e.joint(`cloth on wire`,n),c=new O(o,e.paintedMaterial(),s);c.castShadow=!1,s.addComponent(`render`,{meshInstances:[c],castShadows:!1}),e.atmosphere={root:n,banks:r,sites:i,fieldMist:e.billboards(`field mist`,n,r.filter(e=>!e.trench).length||1,`#bcc1c3`,t.fieldMist),trenchMist:e.billboards(`trench mist`,n,r.filter(e=>e.trench).length||1,`#b4b9bb`,t.trenchMist),brazierSmoke:e.billboards(`brazier smoke`,n,Math.max(1,i.length*6),`#9c9d99`,.22),craterSmoke:e.billboards(`smouldering craters`,n,30,`#5e5a55`,.34),smoulders:Array.from({length:6},()=>({at:null,bornAt:-1e9})),cloth:a,clothMesh:o},n.enabled=e.quality!==`low`}function tv(e,t,n){let r=e.atmosphere;if(!r?.root.enabled)return;let i=e.drawTick(t,n)+1,c=i/30,l=e.camera.getPosition(),u=a(e.map).depth+30,d=e.look.atmosphere.fieldWidth??64,f=e.wind,p=c*ue(f.strength)*.25,m=(e,t)=>((e+t/2)%t+t)%t-t/2,h=e.beginBillboards(r.fieldMist),g=e.beginBillboards(r.trenchMist);r.banks.forEach((t,n)=>{let r=t.x,i=t.z,a=t.y;if(t.trench){let e=Math.sin(c*.2+n)*1.2;r+=f.dir.x*e,i+=f.dir.z*e}else{let n=p*(t.drift/.4);r=m(t.x+f.dir.x*n,d),i=m(t.z+f.dir.z*n,u),a+=s(r,i,e.map)-s(t.x,t.z,e.map)}Math.hypot(r-l.x,a-l.y,i-l.z)>7&&(t.trench?g:h).add(r,a,i,t.w,t.h,n*23%9-4)}),e.endBillboards(r.fieldMist),e.endBillboards(r.trenchMist);let _=e.beginBillboards(r.brazierSmoke);r.sites.forEach((t,n)=>{let r=o(t.x,t.z,e.map)+.6;for(let e=0;e<6;e++){let i=(c*.09+e/6+n*.37)%1,a=.5+i*1.9,o=i*dr(f,c,t.x,t.z)*1.6,s=Math.sin(c*.7+e)*.15;_.add(t.x+f.dir.x*o-f.dir.z*s,r+i*6.5,t.z+f.dir.z*o+f.dir.x*s+Math.sin(e*2.3+n)*.2,a,a*1.2,e*41+n*17)}}),e.endBillboards(r.brazierSmoke);let v=e.beginBillboards(r.craterSmoke);for(let e of r.smoulders){let t=Math.max(0,1-(i-e.bornAt)/30/25);if(!(!e.at||t<=0))for(let n=0;n<5;n++){let r=(c*.07+n/5)%1,i=.9+r*3.4,a=r*dr(f,c,e.at.x,e.at.z)*2.4;v.add(e.at.x+f.dir.x*a,e.at.y+.3+r*7,e.at.z+f.dir.z*a+Math.sin(n*1.9)*.4,i,i*1.15,n*53,t)}}e.endBillboards(r.craterSmoke),r.cloth.update(c,f),r.clothMesh.setPositions(r.cloth.positions),r.clothMesh.setNormals(r.cloth.normals),r.clothMesh.update(4,!1)}function nv(e,t,n){let r=e.camera.getPosition(),i=e.drawTick(t,n)+1;e.nightVision?.setPosition(r.x,r.y+1.4,r.z);let a=t.flares.flares.map(e=>({at:re(e,i),strength:se(e,i)})).filter(e=>!!e.at).sort((e,t)=>Math.hypot(e.at.x-r.x,e.at.z-r.z)-Math.hypot(t.at.x-r.x,t.at.z-r.z));if(e.flareRigs.forEach((t,n)=>{let r=a[n];if(t.light.enabled=t.core.enabled=t.halo.enabled=!!r,!r)return;let{at:i,strength:o}=r;t.light.setPosition(i.x,i.y,i.z),t.light.light.intensity=9*o*(e.map.hold?lv.flare:e.look.flare??1),t.light.light.range=Math.hypot(i.y,ne.radius)+6;for(let[n,r,a]of[[t.core,2.2,1],[t.halo,15,.3]])n.setPosition(i.x,i.y,i.z),e.faceCamera(n),n.setLocalScale(r,1,r),n.render.meshInstances[0].setParameter(`material_opacity`,a*o)}),e.lampHaze){let t=e.beginBillboards(e.lampHaze);for(let[n,r]of e.lampHaze.lamps.entries()){let e=r.kind===`brazier`,a=1+(Math.sin(i*.31+n*2.1)+Math.sin(i*.13+n))*(e?.09:.02),o=(e?3.4:1.5)*a;t.add(r.x,r.y+(e?.35:0),r.z,o,o,0,e?.75:.6)}e.endBillboards(e.lampHaze)}for(let t of e.burstLights){let e=i-t.bornAt;t.light.enabled=e>=0&&e<oe.burstTicks,t.light.enabled&&(t.light.light.intensity=16*(1-e/oe.burstTicks)**2)}e.craterGlows.forEach((t,n)=>{let r=e.atmosphere?.smoulders[n],a=r?.at?(i-r.bornAt)/30:1/0;t.enabled=a<20,!r?.at||a>=20||(t.setPosition(r.at.x,r.at.y+.25,r.at.z),e.faceCamera(t),t.setLocalScale(2.4,1,1.2),t.render.meshInstances[0].setParameter(`material_opacity`,.55*(1-a/20)*(.85+.15*Math.sin(i*.4+n))))})}function rv(e,t,n){let r=e.backdrop;if(!r?.life.enabled)return;let i=e.drawTick(t,n)+1,a=i/30,{balloons:o,smoke:s}=m(e.map);r.balloons.forEach((e,t)=>{let n=o[t];e.setPosition(n.x,n.y+Math.sin(a*.31+t*2)*1.4,n.z),e.setEulerAngles(Math.sin(a*.23+t)*2,n.yaw*180/Math.PI+Math.sin(a*.07+t)*6,0)});let c=e.beginBillboards(r.smoke),l=.45+1.3*e.wind.strength;for(let t of s){let n=t.y!==void 0,r=t.y??p(e.map,t.x,t.z);for(let i=0;i<12;i++){let o=(a*.035+i/12)%1,s=(4+o*16)*t.scale,u=o**1.4*(n?46:16)*t.scale*l;c.add(t.x+u*e.wind.dir.x,r+o*(n?22:40)*t.scale,t.z+u*e.wind.dir.z+Math.sin(i*2.1)*2*(n?o:1),s,s*1.1,i*37,n?Math.min(1,(1-o)*1.6):1)}}e.endBillboards(r.smoke);let u=d(e.map,t.tick-45,t.tick+1);r.flashes.forEach((t,n)=>{let r=u[u.length-1-n],a=r?(i-r.tick)/30:1/0;if(t.glow.enabled=a<.35,t.plume.enabled=a<1.5,!r)return;let o=Math.max(0,1-a/.35);t.glow.setPosition(r.x,r.y+2,r.z),e.faceCamera(t.glow),t.glow.setLocalScale(6+a*20,1,6+a*20),t.glow.render.meshInstances[0].setParameter(`material_opacity`,o),t.plume.setPosition(r.x,r.y+3+a*5,r.z),e.faceCamera(t.plume,n*50),t.plume.setLocalScale(5+a*9,1,6+a*10),t.plume.render.meshInstances[0].setParameter(`material_opacity`,.55*Math.max(0,1-a/1.5))});let f=h(t.tick-210,t.tick+1);r.flares.forEach((t,n)=>{let r=f[f.length-1-n],a=r&&g(r,i);if(t.glow.enabled=!!a?.burning,!a?.burning)return;t.glow.setPosition(a.x,a.y,a.z),e.faceCamera(t.glow);let o=.8+.2*Math.sin(i*1.7+n);t.glow.setLocalScale(2.6*o,1,2.6*o),t.glow.render.meshInstances[0].setParameter(`material_opacity`,o)})}function iv(e){C(e.applyLookSteps())}function*av(e){ov(e),yield*sv(e)}function ov(e){let n=e.look,r=!t(e.map).testRange;e.app.scene.ambientLight=M(n.sky.horizon),e.app.scene.exposure=n.exposure,e.app.scene.fog.type=`linear`,e.app.scene.fog.color=M(n.sky.horizon),e.app.scene.fog.start=n.fog.start,e.app.scene.fog.end=n.fog.end;let i=e.camera.camera;i.clearColor=M(n.sky.horizon),i.farClip=n.farClip??(r?210:180);let a=e.sun.light;a.color=M(n.sun.color),a.intensity=n.sun.intensity,a.shadowIntensity=n.sun.shadowStrength,a.castShadows=n.sun.shadowStrength>0&&I(`shadows`),e.sun.setEulerAngles(90-n.sun.elevation,n.sun.azimuth,0)}function*sv(e,t){let n=e.look,r=e.app.scene.skybox,i=e.app.scene.envAtlas;e.skyBake?.return(void 0),e.skyBake=void 0,yield*e.buildSkySteps(void 0,32,t),e.skyBakedSun={elevation:n.sun.elevation,azimuth:n.sun.azimuth},r&&r!==e.app.scene.skybox&&r.destroy(),i&&i!==e.app.scene.envAtlas&&i.destroy()}function cv(e,t,n){let r=e.matchLightTime??(e.drawTick(t,n)+1)/30,i=e.look;if(!i.sunPath&&!e.raining&&!i.fogLift)return;let a=up(y(e.map),r,e.raining?i:void 0,e.raining?sr(r):1),s=e.sun.light;(i.sunPath||e.raining)&&(e.sun.setEulerAngles(90-a.elevation,a.azimuth,0),s.intensity=a.intensity,s.color=e.sunColor.set(a.color[0],a.color[1],a.color[2]),s.shadowIntensity=a.shadowStrength);let c=i.fogLift,l=t.mission?.fog,d=t.players[t.localPlayerId]?.aloft&&t.players[t.localPlayerId],f=e.filmCamera??(d||void 0),p=f&&!e.map.sky?f.y-o(f.x,f.z,e.map):void 0,m=!c||e.reviewCamera&&e.matchLightTime===void 0?1:em(c,l?u(l,e.drawTick(t,n),c.seconds):r,p);if(e.app.scene.fog.start=c?c.start+(a.fogStart-c.start)*m:a.fogStart,e.app.scene.fog.end=c?c.end+(a.fogEnd-c.end)*m:a.fogEnd,!i.sunPath)return;let h=e.skyBakedSun??={elevation:i.sun.elevation,azimuth:i.sun.azimuth};if(!e.skyBake&&Math.hypot(a.elevation-h.elevation,a.azimuth-h.azimuth)>=3){e.skyBakedSun={elevation:a.elevation,azimuth:a.azimuth};let t=e.sun.up;e.skyBake=e.rebakeSkyWork([t.x,t.y,t.z])}e.skyBake&&e.skyBake.next().done&&(e.skyBake=void 0)}var lv={sun:.05,sky:.09,fog:.07,flare:.36,moon:[.55,.68,1],settle:1.6};function uv(e,t,n,r){let i=t.hold?ir(t,e.drawTick(t,n)):0;e.dusk=Math.abs(i-e.dusk)<.002?i:e.dusk+(i-e.dusk)*(1-Math.exp(-r/lv.settle));let a=e.dusk;if(!a&&!e.duskShown)return;e.duskShown=a>0;let o=e.look,s=e.app.scene,c=e.sun.light,l=!!o.sunPath||e.raining,u=(e,t)=>e+(e*t-e)*a;c.intensity=u(l?c.intensity:o.sun.intensity,lv.sun),l||(c.color=e.sunColor.copy(M(o.sun.color)));let d=c.color,[f,p,m]=lv.moon;c.color=e.sunColor.set(d.r+(f-d.r)*a,d.g+(p-d.g)*a,d.b+(m-d.b)*a),s.skyboxIntensity=u(ey,lv.sky);let h=M(o.sky.horizon),g=u(1,lv.fog);s.fog.color=e.fogColor.set(h.r*g*(1-.4*a),h.g*g*(1-.2*a),h.b*g),e.camera.camera.clearColor=e.fogColor,s.ambientLight=e.fogColor,e.nightVision&&(e.nightVision.light.intensity=s0.intensity*a)}function*dv(e,t){let n=l.begin(),r=e.app.scene.skybox,i=e.app.scene.envAtlas;yield*e.buildSkySteps(t,4),r&&r!==e.app.scene.skybox&&r.destroy(),i&&i!==e.app.scene.envAtlas&&i.destroy(),l.end(`skyRebake`,n)}var ey=1.6,ty=e=>[{size:256,scale:1/ey,core:or.strength>0?0:1},{size:64,scale:e.ambient/ey,core:1}];function ny(e,t){let{x:n,y:r,z:i}=e.sun.up;return t.make({type:`sky`,look:e.look,sun:[n,r,i],scales:ty(e.look)})}function*ry(e,t,n=32,r){let i=e.sun.up,a=t??[i.x,i.y,i.z],o=e.app.graphicsDevice,s=(e,t,n)=>new A(o,{name:e,cubemap:!0,width:t,height:t,format:20,mipmaps:!0,addressU:1,addressV:1,levels:[n]});t0(e,o,()=>s(`blank sky lighting`,4,Array.from({length:6},()=>new Uint8Array(64)))),yield;let c;r&&(yield r.then(e=>c=e)),c??=[];for(let{size:t,scale:r,core:i}of ty(e.look).slice(c.length))c.push(yield*um(e.look,a,t,r,n,i));let[l,u]=c,d=s(`generated sky lighting`,64,u),f;try{f=yield*u1(e,d)}finally{d.destroy()}e.app.scene.skybox=s(`generated sky`,256,l),e.dusk||(e.app.scene.skyboxIntensity=ey),e.app.scene.envAtlas=f}function iy(e){let t=e.app.graphicsDevice,n=e.look;co(t,{gradeOn:!e.frame,curve:e.toneCurve,grade:{brightness:n.grade.brightness,contrast:n.grade.contrast,saturation:n.grade.saturation,tint:_(n.grade.tint)},vignette:n.vignette,viewport:[t.width,t.height]});let r=e.app.scene.fog,i=or.strength;t.scope.resolve(`wearPrint`).setValue(i),da(t,{inks:i>0?ar(e.map):void 0,strength:i,compose:!!e.frame,settled:!!e.frame?.taa.enabled,fog:{start:r.start,end:r.end},camera:e.camera.camera,sun:e.map.fort?void 0:e.sun.up,sky:e.app.scene.skybox})}function ay(e){return r0()?i0(e.look??y(e.map),ie(e.map),!!e.map.sky):0}function oy(e){if(!e.cloudMap){let t=e.app.graphicsDevice;e.cloudMap=function(e,t){let n=new A(e,{name:`cloud layer`,width:256,height:256,format:7,mipmaps:!0,addressU:0,addressV:0,minFilter:5,magFilter:1});return n.lock().set(a0(256,t)),n.unlock(),n}(t,e.cloudCover()),t.scope.resolve(`cloud_shadow`).setValue(new Float32Array(4)),t.scope.resolve(`cloud_sun`).setValue(new Float32Array(3))}return e.cloudMap}function sy(e){return e.cloudLayer||(e.cloudLayer=new o0(e.app,e.app.root,e.look,e.cloudTexture(),e.look.farClip??(t(e.map).testRange?180:210)),e.cloudLayer.entity.enabled=e.cloudCover()>0),e.cloudLayer}function cy(e){let t=e.clouds(),n=e.wind,r=e.camera?.getPosition();if(!r)return;let i=.5+n.strength;t.update(e.simSeconds*i,n.dir,r,e.sun.up,t.entity.enabled&&e.quality!==`low`,e.app.graphicsDevice)}function ly(e){let t=e.look;e.fogLook!==t&&(e.fogLook=t,e.fogSettings=cs(t,ie(e.map)));let n=e.sun.up;rc(e.app.graphicsDevice,e.camera.camera,e.fogSettings,[n.x,n.y,n.z],_(t.sky.glow).map(t=>t**2.2*(1-.97*e.dusk)))}function uy(e,t){let n=du(e.quality);t.setParameter(`earthDiffuseFar`,n),t.setParameter(`earthNormalFar`,n);let r=v(e.look??{},e.quality);t.setParameter(`turfGreen`,r.green),t.setParameter(`turfStraw`,r.straw),t.setParameter(`settStone`,r.setts),t.setParameter(`groundLayers`,r.layers)}function dy(e,t){r.on&&t===`low`&&I(`plain`)&&nf(e)}function e2(e,t){e.quality=t;for(let[t,n]of e.materials)t.startsWith(`surface-mud-`)&&e.setEarthDetailRange(n);e.backdrop&&(e.backdrop.life.enabled=t!==`low`&&!e.eased),e.atmosphere&&(e.atmosphere.root.enabled=t!==`low`&&!e.eased),e.rainView?.setQuality(t),e.heatView?.setQuality(t);let i=lf(t,e.eased,r.on),a=e.sun.light,o=e.look;a.numCascades=es(`cascades`,i.cascades,1,3),I(`shadows`)||(a.castShadows=!1),a.cascadeDistribution=.6,a.shadowDistance=i.shadowDistance,a.shadowResolution=es(`shadowres`,i.shadowResolution,256,4096);let s=i.postProcessing&&I(`pcfnear`),c=es(`pcf`,t===`high`||s?5:3,1,5);s&&ti(e.app.graphicsDevice,t===`high`||ts(`pcf`)),a.shadowType=c>=5?4:c>=3?0:5;let l=(t===`high`||n.on)&&a1()&&typeof window<`u`?r1(window.devicePixelRatio):1,u=a1()?i.leastPixels??1:1,d=es(`pixels`,0,10,300);if(e.dynamicResolution=(l>1||u<1)&&!d?new i1(l,void 0,d_(e.app),u,i.lastPixels):void 0,e.setPixelRatio(d?d/100:e.dynamicResolution?.pixelRatio??i.pixelRatio??1),tp(np(e.app),i.postProcessing&&!ts(`canvasmsaa`)?1:i.canvasSamples??4),!i.postProcessing){e.frame?.destroy(),e.frame=void 0,e.camera.camera.toneMapping=5;return}let f=e.frame??=new t_(e.app,e.camera.camera);f.rendering.toneMapping=5,function(e){let t=j(e),n=io(t?.get(`composeGradingPS`)??``);n&&t.set(`composeGradingPS`,n)}(e.app.graphicsDevice);let p=typeof location<`u`&&new URLSearchParams(location.search).get(`taa`)!==`0`&&!ts(`msaa`);f.taa.enabled=p,f.taa.jitter=og.jitter,f.rendering.samples=p?1:es(`msaa`,i.samples,1,4),f.grading.enabled=!0,f.grading.brightness=1+o.grade.brightness,f.grading.contrast=o.grade.contrast,f.grading.saturation=o.grade.saturation,f.grading.tint=M(o.grade.tint),f.vignette.intensity=o.vignette,f.vignette.inner=.55,f.vignette.outer=1.35,f.vignette.curvature=.6;let m=i.ssao&&I(`ssao`);f.ssao.type=m?un:en,i.ssao&&m&&(f.ssao.intensity=.45,f.ssao.radius=1.4,f.ssao.power=4,f.ssao.samples=i.ssao.samples,f.ssao.scale=function(e){let t=lo(),n=Number(t?.get(`ssaoscale`));return n>0&&n<=1?n:t?.get(`visuals`)===`0`?1:e}(i.ssao.scale),f.ssao.blurEnabled=!0);let h=n_(ie(e.map),i_());s_(e.app,f,h),p&&h.sharpness>0&&(f.rendering.sharpness=Math.min(1,h.sharpness+og.extraSharpness));let g=t===`high`&&!e.raining?function(e,t){if(t&&!ie(e))return s1[e.id]}(e.map,c1(e.map)):void 0;if(f.volumetricFog.enabled=!!g,g){let t=f.volumetricFog;t.light=e.sun.light,t.tint=M(o.sky.horizon),t.ambientColor=M(o.sky.horizon),t.ambientIntensity=o1.ambientIntensity,t.extinction=o1.extinction,t.heightBase=0,Object.assign(t,{density:g.density,heightFalloff:g.heightFalloff,anisotropy:g.anisotropy,intensity:g.intensity,maxDistance:g.maxDistance,steps:g.steps,scale:g.scale})}f.update()}function t2(e,t,n,i,a=!1){if(e.dynamicResolution?.frame(t,n,i,a)===void 0)return;let o=()=>{let t=e.dynamicResolution;t&&(r.on&&!e.frame&&tp(np(e.app),t.last?1:lf(e.quality,e.eased,!0).canvasSamples??4),e.setPixelRatio(t.pixelRatio))};e.quiet?e.quiet.later(o):o()}function n2(e,t,n){let r=e.frame?.eyePass;r&&n&&(r.elapsed+=Math.min(t,250)/1e3)}function r2(e,t){let n=e.app.graphicsDevice;n.maxPixelRatio!==t&&(n.maxPixelRatio=t,e.app.resizeCanvas())}function i2(e,t,n,r,i){if(!e.app.graphicsDevice||!e.skyLifeOn)return;let a=l.begin(),o=e.skyLife();if(o.root.enabled=!i,!i){let i=e.skyLifeSoldiers;i.length=0;for(let e of t.players)e.hp>0&&i.push(e);let a=e.camera.getPosition(),s=e.drawTick(t,n)+1;o.draw(r,e.skyLifeTime??s/30,{x:a.x,y:a.y,z:a.z},i,op(e.eyePlane?void 0:t.mission?.planes,s-1,ap(t,s-1,e.eyePlane?.built?e.localPlayerId:void 0,e.battlePlanes)))}l.end(`skyLife`,a),l.gauge(`skyLife`,o.stats.boxes)}var $=e=>{let t=Math.sin(e*12.9898+2.333)*43758.5453;return t-Math.floor(t)},a2=e=>!!e.fort,o2=180,s2=240,c2=360,l2=40,u2=40,d2=36,e4=30,t4=(e,t)=>{let n=$(e)*Math.PI*2,r=8+$(t)*26;return{x:Math.cos(n)*(de.x1+r),z:Math.sin(n)*(de.z1+r)}};function n4(e,t,n=0){let r=[],i=l2;for(let a=0;i<=Math.min(t,n-e4);a++)i>=e&&r.push({tick:i,...t4(a*4.3+.5,a*6.1+.5),strength:.5+$(a*2.9+.5)*.5}),i+=u2+Math.floor($(a*3.7+.5)*d2);let a=Math.max(0,n);i=o2;for(let n=0;i+a<=t;n++)i+a>=e&&r.push({tick:i+a,...t4(n*3.1,n*5.7),strength:.35+$(n*7.3)*.65}),i+=s2+Math.floor($(n*1.9)*c2);return r}function r4(e,t,n=0){let r=0;for(let i of n4(e-60,e,n)){let n=e-i.tick,a=1/(1+Math.hypot(i.x-t.x,i.z-t.z)/90);r=Math.max(r,i.strength*a*Math.exp(-n/9))}return r}function i4(e,t){let n=Math.min(e.x-t.x0,t.x1-e.x,e.z-t.z0,t.z1-e.z),r=Math.max(0,Math.min(1,.5+n));return r*r*(3-2*r)}function a4(e,t){let n=T(t.y??0);if(n===`roof`)return{passage:0,cistern:0,yard:1};if(n===`cistern`)return{passage:0,cistern:Math.max(...[...e.lowRooms,...e.lowPassages].map(e=>i4(t,e))),yard:0};let r=i4(t,e.yard),i=e.rooms.find(e=>e.id===`central`),a=e.approach.serviceEntry.blue.x,o=e.approach.serviceEntry.red.x,s=0;for(let n of e.passages)n.x0<a-2||n.x1>o+2||n.z0>=i.z0||(s=Math.max(s,i4(t,n)));return{passage:s*(1-i4(t,i))*(1-r),cistern:0,yard:r}}export{uu as $,dv as A,ap as B,cy as C,uo as Ct,n2 as D,d0 as E,ii as Et,ey as F,lf as G,sp as H,n0 as I,sd as J,uf as K,t1 as L,uy as M,r2 as N,sv as O,e2 as P,lu as Q,n1 as R,rv as S,I as St,i2 as T,eo as Tt,ep as U,op as V,df as W,id as X,ad as Y,cu as Z,ry as _,os as _t,uv as a,rl as at,sy as b,as as bt,ov as c,tl as ct,iy as d,ac as dt,ou as et,ny as f,lc as ft,c0 as g,ec as gt,ev as h,ls as ht,r4 as i,K as it,t2 as j,dy as k,av as l,nl as lt,l0 as m,ic as mt,a2 as n,ru as nt,ly as o,nu as ot,u0 as p,uc as pt,rf as q,n4 as r,eu as rt,iv as s,tu as st,a4 as t,su as tt,cv as u,el as ut,ay as v,is as vt,nv as w,so as wt,tv as x,ts as xt,oy as y,rs as yt,d_ as z};