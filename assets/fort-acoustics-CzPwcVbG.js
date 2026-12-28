import{n as e}from"./save-store-vmAz03hy.js";import{n as t}from"./map-traits-Bo-9M0FA.js";import{r as n}from"./loadouts-DzezsXUi.js";import{Ai as r,Br as i,Cc as a,Rr as o,Sc as s,Tc as c,Zc as l,ct as u,gt as d,lt as f,mt as p,ot as m,pt as h,wc as g}from"./awareness-DYupXNmG.js";import{b as _,i as v,j as ee,x as y}from"./scenes-Cl2wVTje.js";import{A as b,D as te,E as ne,M as re,N as ie,_ as ae,a as oe,b as se,d as ce,g as x,h as S,i as le,j as ue,l as C,m as de,o as fe,p as w,v as pe,w as me,y as he}from"./night-BLMR1xfe.js";import{r as ge}from"./wind-BIV5TwK5.js";import{r as _e,u as et}from"./hold-waves-BvlvXk_u.js";import{c as tt,i as nt,l as rt,o as it}from"./sky-life-6lhDL2y_.js";import{v as at}from"./weather-CAg4SO26.js";import{B as ot,C as st,D as ct,P as lt,S as ut,T as dt,a as ft,ft as pt,h as mt,ht,it as gt,j as _t,l as en,mt as tn,n as nn,r as rn,t as an,z as T}from"./playcanvas-BM3C_cKS.js";import{t as E}from"./shader-chunks-BxH2eOCh.js";import{H as on,_ as D}from"./shared-DiS20AT-.js";import"./zeppelin-light-DZVTxeZh.js";var sn={near:14,seam:4};function cn(e,t){e.scope.resolve(`bmShadowNear`).setValue(t?sn.near:-1e3)}var ln=`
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
`;function un(e,t=sn){let n=/float getShadowPCF5x5\(SHADOWMAP_ACCEPT\(shadowMap\), vec3 shadowCoord, vec4 shadowParams\) \{\s*return _getShadowPCF5x5\(SHADOWMAP_PASS\(shadowMap\), shadowCoord, shadowParams\.xyz\);\s*\}/;if(!n.test(e))return;let r=t.seam.toFixed(1);return`
uniform float bmShadowNear;
`+ln+e.replace(n,`float getShadowPCF5x5(SHADOWMAP_ACCEPT(shadowMap), vec3 shadowCoord, vec4 shadowParams) {
	float bmDepth = 1.0 / gl_FragCoord.w;
	float bmDither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
	if (bmDepth > bmShadowNear + bmDither * ${r}) return _bmShadowPCF3x3(SHADOWMAP_PASS(shadowMap), shadowCoord, shadowParams.xyz);
	return _getShadowPCF5x5(SHADOWMAP_PASS(shadowMap), shadowCoord, shadowParams.xyz);
}`)}function dn(e){let t=E(e),n=t?.get(`shadowPCF5PS`),r=n&&un(n);return r?(t.set(`shadowPCF5PS`,r),cn(e,!0),!0):!1}var fn={openSeconds:1.4,closeSeconds:.4,baseRiseSeconds:15,baseFallSeconds:90,strength:.55,deadZone:.5,min:.6,max:2.1,sampleCap:4},pn=()=>typeof location>`u`||new URLSearchParams(location.search).get(`adapt`)!==`0`,O=e=>e.toFixed(4),mn=(e=fn)=>`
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
      sum += log(clamp(l, 1e-5, ${O(e.sampleCap)})) * w;
      weight += w;
    }
  }
  vec4 before = texelFetch(bmEyeBefore, ivec2(0), 0);
  float lum = weight > 0.0 ? sum / weight : before.r;
  if (!(before.a > 0.5)) {
    gl_FragColor = vec4(lum, 1.0, 0.0, weight > 0.0 ? 1.0 : 0.0);
    return;
  }
  float base = approach(before.r, lum, lum > before.r ? ${O(e.baseRiseSeconds)} : ${O(e.baseFallSeconds)});
  float d = base - lum;
  float beyond = sign(d) * max(0.0, abs(d) - ${O(e.deadZone)});
  float target = clamp(exp(beyond * ${O(e.strength)}), ${O(e.min)}, ${O(e.max)});
  float exposure = approach(before.g, target, target > before.g ? ${O(e.openSeconds)} : ${O(e.closeSeconds)});
  gl_FragColor = vec4(base, exposure, 0.0, 1.0);
}
`,hn=(e,t)=>e.scope.resolve(`bmEyeState`).setValue(t),gn=new WeakMap;function _n(e){let t=gn.get(e)??new T(e,{name:`EyeAtRest`,width:1,height:1,format:7,mipmaps:!1,minFilter:0,magFilter:0,levels:[new Uint8Array([255,255,255,255])]});gn.set(e,t),hn(e,t)}var er=e=>e.isWebGL2&&!!e.textureFloatRenderable,tr=class extends mt{sceneTexture;elapsed=0;targets;source;previous;seconds;index=0;constructor(e,t){super(e),this.sceneTexture=t;let n=E(e),r=_t;n.set(`bmEyePS`,mn()),this.shader=r.createShader(e,{uniqueName:`BmEyeAdaptation`,attributes:{aPosition:gt},vertexChunk:`quadVS`,fragmentChunk:`bmEyePS`}),this.targets=[0,1].map(t=>{let n=new T(e,{name:`Eye-${t}`,width:1,height:1,format:14,mipmaps:!1,minFilter:0,magFilter:0});return new lt({name:`Eye-${t}`,colorBuffer:n,depth:!1})}),this.init(this.targets[0]),this.source=e.scope.resolve(`sourceTexture`),this.previous=e.scope.resolve(`bmEyeBefore`),this.seconds=e.scope.resolve(`bmEyeSeconds`)}turn(){this.index=1-this.index,this.renderTarget=this.targets[this.index]}before(){let e=this.targets[1-this.index].colorBuffer;this.source.setValue(this.sceneTexture),this.previous.setValue(e),this.seconds.setValue(Math.min(this.elapsed,.25)),this.elapsed=0}after(){hn(this.device,this.targets[this.index].colorBuffer)}destroy(){super.destroy(),_n(this.device);for(let e of this.targets)e.destroyTextureBuffers(),e.destroy()}},k={most:12,from:.3,drawn:.85},nr=`
uniform float bmVeilCount;
uniform vec4 bmVeilAt[${k.most}]; // from the eye, and how thick it is
uniform vec4 bmVeilSize[${k.most}]; // 1 over its half width, half height and half width
uniform mat3 bmVeilView; // the eye's right, up and back
uniform float bmVeilOpaque;
// \`seen\` is where the pixel lies as the camera sees it, looking along -z.
// x: how hidden it is. y: the same, but easing in from the cloud's rim, for what would draw that rim as a line.
vec2 bmVeil(highp vec3 seen) {
  if (bmVeilCount < 0.5) return vec2(0.0);
  highp vec3 ray = bmVeilView * seen;
  float far = length(ray), thick = 0.0, deep = 0.0;
  for (int i = 0; i < ${k.most}; i++) {
    if (float(i) >= bmVeilCount) break;
    highp vec3 d = ray * bmVeilSize[i].xyz, o = bmVeilAt[i].xyz * bmVeilSize[i].xyz;
    highp float a = max(dot(d, d), 1e-9), b = dot(o, d), h = b * b - a * (dot(o, o) - 1.0);
    if (h <= 0.0) continue;
    deep = max(deep, smoothstep(0.0, 0.6, h / a) * min(bmVeilAt[i].w * 2.0, 1.0));
    h = sqrt(h);
    thick += (clamp((b + h) / a, 0.0, 1.0) - clamp((b - h) / a, 0.0, 1.0)) * far * bmVeilAt[i].w;
  }
  float veil = smoothstep(${k.from.toFixed(2)}, bmVeilOpaque, thick);
  return vec2(veil, veil * deep);
}
`;function rr(e,t){if(e.length<=k.most)return e;let n=e=>Math.hypot(e.x-t.x,e.y-t.y,e.z-t.z)-e.radius;return[...e].sort((e,t)=>n(e)-n(t)).slice(0,k.most)}var ir=class{at=new Float32Array(k.most*4);size=new Float32Array(k.most*4);view=new Float32Array(9);ids;constructor(e){this.ids=[`bmVeilCount`,`bmVeilAt[0]`,`bmVeilSize[0]`,`bmVeilView`,`bmVeilOpaque`].map(t=>e.scope.resolve(t)),this.send(0,1)}send(e,t){[e,this.at,this.size,this.view,t].forEach((e,t)=>{this.ids[t].setValue(e)})}set(e,t,n){if(!e.length)return this.ids[0].setValue(0);let r=t.getPosition(),i=rr(e,r);i.forEach((e,t)=>{this.at.set([e.x-r.x,e.y-r.y,e.z-r.z,e.density],t*4);let n=1/(e.radius*k.drawn);this.size.set([n,1/(e.height*k.drawn),n,0],t*4)});let{right:a,up:o,forward:s}=t;this.view.set([a.x,a.y,a.z,o.x,o.y,o.z,-s.x,-s.y,-s.z]),this.send(i.length,n)}},ar=new WeakMap;function or(e){let t=ar.get(e);return t||ar.set(e,t=new ir(e)),t}var A={steps:5,grainPixels:2.2,grain:.16,lineFade:[45,120],line:.6,halo:.12,handDepth:1.15,tone:.6,chroma:.7,farFrom:.18,own:.45,lowLift:1.25,disc:3.4,ring:1.9},j=e=>e.toFixed(4),sr=`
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
  float t = l * ${j(A.steps)} + grain * ${j(A.grain)};
  l = mix(l, (floor(t) + smoothstep(0.1, 0.9, fract(t))) / ${j(A.steps)}, 0.5);
  vec3 mid = mix(mix(bmInks[1], bmInks[4] * 0.82, warm), bmInks[3] * 0.74, far);
  vec3 light = mix(mix(bmInks[2], mix(bmInks[4], bmInks[2], 0.35), warm), bmInks[3], far);
  vec3 ink = mix(bmInks[0], mid, smoothstep(0.03, 0.30, l));
  ink = mix(ink, light, smoothstep(0.28, 0.62, l));
  ink = mix(ink, bmInks[5], smoothstep(0.64, 0.95, l));
  // Cool cloth keeps its colour: field grey and horizon blue are how a man is known.
  float cool = smoothstep(0.12, 0.4, sat) * step(g.r, g.b) * near;
  vec3 printed = ink + (g - luma) * mix(bmPrintOwn * near, max(bmPrintOwn, 0.95), cool);
  float inked = dot(printed, bmLumaWeights);
  printed = mix(inked, luma, ${j(A.tone)} * smoothstep(0.08, 0.3, luma)) + (printed - inked) * ${j(A.chroma)};
  float blue = smoothstep(0.62, 0.8, sat) * step(g.r, g.b) * smoothstep(0.52, 0.7, hi);
  // Fire over the sky is thin and paler, and no sky is that orange.
  float hot = smoothstep(mix(0.4, 0.7, near), mix(0.6, 0.85, near), sat) * step(g.b, g.r) * smoothstep(0.6, 0.8, hi);
  // Fire has no depth of its own: a tracer against the sky must not print as sky.
  return mix(printed, g, max(blue * near, hot));
}
vec3 bmPrintDisc(vec3 c, vec2 uv, float aspect, float grain) {
  float r = length((uv - bmPrintSun.xy) * vec2(aspect, 1.0)) / max(bmPrintSun.z, 1e-4) + grain * 0.03;
  c = mix(c, bmInks[6], 0.38 * (1.0 - smoothstep(${j(A.ring-.05)}, ${j(A.ring+.05)}, r)));
  return mix(c, bmInks[6], 1.0 - smoothstep(0.985, 1.015, r));
}
`,cr=`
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
  float line = max(rim.x, rim.y) * (1.0 - smoothstep(${j(A.lineFade[0])}, ${j(A.lineFade[1])}, depth));
  // The other side of that rim: a pale edge on what lies well behind.
  float front = min(min(l, r), min(d, u)), back = max(max(l, r), max(d, u));
  float behind = smoothstep(0.12, 0.4, 1.0 - front / depth) * step(${j(A.handDepth)}, front) * (1.0 - smoothstep(${j(A.lineFade[0])}, ${j(A.lineFade[1])}, front));
  broken = max(back, depth) > min(front, depth) * 1.03;
  return line - behind * (1.0 - line) * step(depth, bmPrintLens.y * 0.97);
}
`,lr=`
#ifndef BM_PRINT_COMPOSE
#define BM_PRINT_COMPOSE
uniform highp sampler2D uSceneDepthMap;
uniform highp sampler3D bmGrain;
${cr}
${nr}
uniform vec3 bmPrintEye;
uniform vec3 bmPrintRight;
uniform vec3 bmPrintUp;
uniform vec3 bmPrintAhead;
// Crayon grain, -0.5 to 0.5, that lies on the world.
float bmPrintGrain(vec2 uv, float aspect, float depth) {
  vec2 lens = (uv * 2.0 - 1.0) * vec2(aspect, 1.0) * bmPrintLens.z;
  highp vec3 at = depth < ${j(A.handDepth)}
    ? vec3(lens, 1.0) * depth
    : bmPrintEye + (bmPrintAhead + bmPrintRight * lens.x + bmPrintUp * lens.y) * depth;
  // Metres a grain spans here, between two powers of two.
  float level = log2(depth * bmPrintLens.z * ${j(2*A.grainPixels/800)});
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
  if (open && bmPrintSun.w > 0.5) c = mix(c, bmPrintDisc(c, uv, aspect, grain), clear.y);
  bool broken;
  // A settled line is spread over the pixels it wandered between: ink it full.
  if (bmPrintLens.w < 0.5) edge = bmPrintEdge(uv, broken);
  else edge = clamp(edge * 1.7, -1.0, 1.0);
  // A rim deep in the fog is not drawn: it stood on the haze like wire.
  edge *= 1.0 - bmPrintFar(depth);
  edge *= clear.x;
  c = mix(c, bmInks[0], max(edge, 0.0) * ${j(A.line)});
  c = mix(c, mix(c, bmInks[5], 0.6), max(-edge, 0.0) * ${j(A.halo)});
  return mix(g, c, bmPrintStrength);
}
#endif
`,ur=`
if (bmPrint.x > 0.5 && bmPrint.x < 1.5)
  result = pow(max(bmPrintPage(pow(clamp(result, 0.0, 1.0), vec3(1.0 / 2.2)), uv, scene.a), vec3(0.0)), vec3(2.2));
`;function dr(e=64){let t=49734321,n=()=>(((t=Math.imul(t^t>>>15,739982445)+0x9e3779b9|0)^t>>>13)>>>0)/4294967296,r=e/2,i=Float32Array.from({length:r**3},n),a=new Uint8Array(e**3),o=0;for(let t=0;t<e;t++)for(let s=0;s<e;s++)for(let c=0;c<e;c++,o++)a[o]=255*(i[(c>>1)+r*((s>>1)+r*(t>>1))]*.55+n()*.45);return a}var fr=new WeakMap;function pr(e){let t=fr.get(e);return t||(t=new T(e,{name:`print grain`,volume:!0,width:64,height:64,depth:64,format:52,mipmaps:!1,minFilter:1,magFilter:1,addressU:0,addressV:0,addressW:0,levels:[dr()]}),fr.set(e,t)),t}var mr=new Float32Array(21),hr=new tn,gr=e=>[e.x,e.y,e.z];function _r(e,t){let n=e.scope,r=t.inks;if(!r){n.resolve(`bmPrint`).setValue([0,1,0,1]),n.resolve(`bmGrain`).setValue(pr(e));return}n.resolve(`bmPrint`).setValue([t.compose?1:2,r.lift*(t.compose?1:A.lowLift),t.fog.start+(t.fog.end-t.fog.start)*A.farFrom,Math.max(t.fog.start+1,t.fog.end*.8)]),[r.key,r.land,r.light,r.sky,r.warm,r.paper,r.disc].forEach((e,t)=>mr.set(e,t*3)),n.resolve(`bmPrintOwn`).setValue(r.own??A.own),n.resolve(`bmPrintStrength`).setValue(t.strength),n.resolve(`bmInks[0]`).setValue(mr),n.resolve(`bmGrain`).setValue(pr(e));let i=t.camera,a=i.entity,o=Math.tan(i.fov*Math.PI/360);n.resolve(`bmPrintLens`).setValue([i.nearClip,i.farClip,o,+!!t.settled]),n.resolve(`bmPrintEye`).setValue(gr(a.getPosition())),n.resolve(`bmPrintRight`).setValue(gr(a.right)),n.resolve(`bmPrintUp`).setValue(gr(a.up)),n.resolve(`bmPrintAhead`).setValue(gr(a.forward));let s=t.sun?a.forward.dot(t.sun):0;if(!t.sun||s<=.05)return n.resolve(`bmPrintSun`).setValue([0,0,1,0]);hr.copy(t.sun).mulScalar(1/(s*o));let c=e.width/Math.max(1,e.height);n.resolve(`bmPrintSun`).setValue([.5+hr.dot(a.right)/c*.5,.5+hr.dot(a.up)*.5,Math.tan(A.disc*Math.PI/180)/(2*o),1])}var ei=()=>{let e=typeof location>`u`?null:new URLSearchParams(location.search).get(`tone`);return e===`neutral`?`neutral`:e===`filmic`?`filmic`:ti},ti=`neutral`,ni=`return mix(vec3(0.5), color, con);`,ri=`float light = dot(max(color, vec3(0.0)), vec3(0.3, 0.59, 0.11));
			return color * max((0.5 + (light - 0.5) * con) / max(light, 1e-4), 0.3);`,ii=e=>e.includes(ni)?e.replace(ni,ri):void 0,ai=`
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
${sr}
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
`,oi=`bmAdapt = texelFetch(bmEyeState, ivec2(0), 0).g;`;function si(e){let t=E(e);return t?(t.set(`tonemappingNeutralPS`,ai),t.set(`composeMainStartPS`,oi),_n(e),!0):!1}function ci(e,t){let n=e.scope;n.resolve(`bmGradeOn`).setValue(+!!t.gradeOn),n.resolve(`bmToneCurve`).setValue(+(t.curve===`filmic`)),n.resolve(`bmGrade`).setValue([1+t.grade.brightness,t.grade.contrast,t.grade.saturation]),n.resolve(`bmTint`).setValue(t.grade.tint),n.resolve(`bmVignette`).setValue([t.vignette,.55,1.35,.6]),n.resolve(`bmViewport`).setValue([Math.max(1,t.viewport[0]),Math.max(1,t.viewport[1])])}var li=()=>typeof location>`u`?void 0:new URLSearchParams(location.search);function ui(e){let t=li();return!t||t.get(`visuals`)!==`0`&&t.get(e)!==`0`}function di(e,t,n,r){let i=Number(li()?.get(e));return Number.isInteger(i)&&i>=n&&i<=r?i:t}function M(e){return li()?.get(e)!==`0`}function fi(e){return!!li()?.has(e)}var N={from:.45,full:.8,near:.4,far:.85,side:[.9,3.4],widest:2.4,over:[24,44]},pi=e=>Math.min(1,Math.max(0,e));function mi(e,t){let n=pi((e/t-N.from)/(N.full-N.from));return n*n*(3-2*n)}function hi(e,t,n,r,i){if(!i)return e;let a=Math.hypot(...r)||1,o=Math.max(0,(r[0]*n[0]+r[1]*n[1]+r[2]*n[2])/a)**6*i.glow,s=n=>(e[n]**2.2*(1-o)+t[n]*o)**(1/2.2);return[s(0),s(1),s(2)]}var gi=([e,t,n],r)=>[e*(1-r),t*(1-r*.95),n*(1-r*.86)];function _i(e,t,n){let r=t.x-e.x,i=t.z-e.z,a=Math.hypot(r,i)||1,o=Math.atan2(n,a),[s,c]=N.side;return[r/a,i/a,Math.cos(Math.min(N.widest,o*c)),Math.cos(o*s)]}var ea={falloff:.07,ref:0,glow:.45};function ta(e,t,n=na()){if(!n||e.heightFog===null)return;let r={...ea,...e.heightFog??{}};return t&&(r.glow=0),r}var na=()=>ui(`heightfog`),ra=e=>e.toFixed(3),ia=`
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
						float land = smoothstep(${ra(N.near)} * fog_end, ${ra(N.far)} * fog_end, gl_FragCoord.z / gl_FragCoord.w);
						land *= smoothstep(bmHazeAt.z, bmHazeAt.w, dot(view.xz, bmHazeAt.xy) / max(length(view.xz), 0.001));
						land *= 1.0 - smoothstep(${ra(N.over[0])}, ${ra(N.over[1])}, at.y - bmHazeFoot);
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
`;function aa(e){let t=E(e);return t?(t.set(`fogPS`,ia),!0):!1}var oa=new pt,sa=new pt;function ca(e,t,n,r,i){let a=e.scope;if(a.resolve(`bmFog`).setValue(n?[1,n.falloff,n.ref,n.glow]:[0,0,0,0]),!n)return;oa.mul2(t.projectionMatrix,t.viewMatrix),sa.copy(oa).invert(),a.resolve(`bmFogInvViewProj`).setValue(sa.data);let o=t.entity.getPosition();a.resolve(`bmFogEye`).setValue([o.x,o.y,o.z]),a.resolve(`bmFogSun`).setValue(r),a.resolve(`bmFogGlow`).setValue(i),a.resolve(`bmFogViewport`).setValue([Math.max(1,e.width),Math.max(1,e.height)])}function la(e,t){let n=e.scope;n.resolve(`bmHaze`).setValue(t?[...t.color.map(e=>e**2.2),1]:[0,0,0,0]),n.resolve(`bmHazeAt`).setValue(t?.sector??[1,0,1,1]),n.resolve(`bmHazeFoot`).setValue(t?.foot??0)}var ua=[`stone`,`brick`,`slate`,`tiles`,`fabric`,`iron`,`limewash`,`glass`,`fort-stone`,`fort-concrete`],P=e=>e-Math.floor(e),F=(e,t)=>P(Math.sin(e*127.1+t*311.7)*43758.5453),I=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},L=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n],da=[[.96,.82,.73],[.9,.75,.67],[1,.87,.77],[.84,.71,.66],[.77,.65,.6],[.94,.79,.69]];function fa(e,t,n,r,i){let a=Math.floor(t*n),o=a%2?.5:0,s=Math.floor(e*r+o),c=P(e*r+o),l=P(t*n);return{row:a,unit:s,bx:c,by:l,edge:Math.min(Math.min(c,1-c)*(n/r)*1,Math.min(l,1-l))+(i-.5)*.04}}function pa(e,t,n,r,i){let a=l(r*128,i*128,128),o=F(t*.37,n*.71),s=l(r*8,i*8,8),c=l(r*64,i*64,64);if(e===`brick`||e===`limewash`){let t=fa(r,i,20,7,c),n=da[Math.floor(F(t.unit+3,t.row)*da.length)%da.length],u=I(.6,.85,l(r*40,i*40,40))*.05,d=I(.075+u,.03+u,t.edge),f=.9+F(t.unit,t.row+7)*.2+(a-.5)*.16+(o-.5)*.06,p=I(.64,.84,l(r*5,i*5,5))*(.6+a*.4),m=I(.62,.9,l(r*3+7,i*3,3))*.07,h=L(n.map(e=>e*.72*f),[.62,.6,.55],d*.9);h=L(h,[.85,.84,.8],p*.2),h=h.map(e=>e*(1-m));let g=.6-d*.5+(a-.5)*.1+o*.04,_=10+p*6;if(e===`limewash`){let e=l(r*22,i*22,22),t=l(r*9+4,i*9,9),n=Math.max(0,1-Math.abs(Math.sin(r*Math.PI*22+t*9+Math.sin(i*Math.PI*14)*1.3))/.04),a=Math.max(0,1-Math.abs(Math.sin(r*Math.PI*6+s*7+Math.sin(i*Math.PI*4)*1.6))/.02),c=+(o>.985),u=I(.9,.97,l(r*18+3,i*18+9,18))*d,f=l(r*3,i*3,3),p=[.86-f*.08,.85-f*.09,.8-f*.1],m=1-u*.4;h=L(h.map(e=>e*.9),p.map(r=>r+(e-.5)*.06+(t-.5)*.05+(o-.5)*.025-n*.05-a*.12-c*.15),m),g=g*u+m*(.85+e*.05+t*.03)-a*.06-n*.02-c*.05,_=9}return{h:g,rgb:h,shine:_}}if(e===`stone`){let e=i*5+(l(r*6,i*6,6)-.5)*.18,t=Math.floor(e),n=P(e),c=3+Math.floor(F(t,3)*3),u=r*c+F(t,9)+(l(r*6,i*6,6)-.5)*.12,d=Math.floor(u),f=P(u),p=I(0,.12,Math.min(Math.min(f,1-f)*(5/c),Math.min(n,1-n))),m=F(d+17,t),h=I(.7,.9,l(r*90,i*90,90)),g=I(.74,.86,l(r*12+5,i*12,12))*I(.5,.7,s)*(.7+o*.3),_=.62+m*.22+(a-.5)*.14-h*.08-s*.06,v=[+_,_*.97,_*.92];return v=L([.42,.4,.36],v,p),v=L(v,[.66,.66,.48],g*.45),{h:p*(.65+(a-.5)*.15)-h*.05,rgb:v,shine:14}}if(e===`slate`||e===`tiles`){let t=fa(r,i,10,8,c),n=F(t.unit+1,t.row+5),u=I(.03,.012,t.edge),d=t.by,f=I(.66,.84,l(r*6,i*6,6))*(1-d)*I(.4,.6,s)*.8,p=+(F(t.unit+9,t.row+2)>.96);if(e===`slate`){let e=.55+n*.18+(a-.5)*.08+(o-.5)*.04,t=[e*.9,e*.95,+e];return t=L(t,[.2,.2,.22],u),p&&(t=t.map(e=>e*.72)),t=L(t,[.5,.58,.32],f*.7),{h:.4+d*.3-u*.3-p*.12+a*.04,rgb:t,shine:34-f*20}}let m=Math.sin(t.bx*Math.PI),h=.66+n*.2+(a-.5)*.1,g=[h*1.02,h*.82,h*.66];return g=g.map(e=>e*(.72+m*.32)),g=L(g,[.2,.16,.13],u),p&&(g=g.map(e=>e*.72)),g=L(g,[.55,.6,.35],f*.65),{h:.35+m*.3+d*.18-u*.3-p*.12,rgb:g,shine:24-f*14}}if(e===`iron`){let e=.5+.5*Math.cos(r*Math.PI*2*13),t=I(.02,0,Math.min(P(i*2),1-P(i*2))),n=Math.hypot((P(r*13+.5)-.5)/4,P(i*2+.03)-.04)<.012,o=I(.55,.85,l(r*26,0,26))*I(0,.5,1-P(i*2))*.45,s=I(.6,.9,l(r*5,i*5,5))*.6,c=Math.min(1,o+s*.8),u=.62+e*.16+(a-.5)*.12+(l(r*20,i*20,20)-.5)*.1,d=L([u,u*.99,u*.96],[.46,.3,.2],c);return(n||t>.5)&&(d=d.map(e=>e*.5)),{h:e*.9-t*.2,rgb:d,shine:70-c*50+e*20}}if(e===`glass`){let e=l(r*5,i*3,5),t=l(r*24,i*24,24),n=.84+(e-.5)*.16-I(.6,.95,t)*.04;return{h:e*.5,rgb:[n*.97,n,n],shine:230-t*12}}if(e===`fabric`){let e=(t%4<2?.5:0)+(n%4<2?.5:0),o=I(.55,.62,l(r*4,i*4,4))-I(.62,.7,l(r*4,i*4,4)),c=I(.75,.88,l(r*24,i*24,24))*I(.5,.7,s),u=.78+e*.06+(a-.5)*.12-s*.06-Math.max(0,o)*.12,d=[u,u*.98,u*.92];return d=L(d,[.35,.36,.3],c*.5),{h:.3+e*.1+a*.1,rgb:d,shine:5}}if(e===`fort-stone`){let e=i*5+(l(r*6,i*6,6)-.5)*.12,t=Math.floor(e),n=l(t,4,5),o=r*5+n+(l(r*6,i*6,6)-.5)*.1,c=e=>Math.abs(e-Math.round(e)),u=Math.min(1,Math.min(c(e),c(o))/.065),d=l(Math.floor(o),t,5),f=I(.72,.9,l(r*90,i*90,90)),p=.38+u*(.17+d*.15+a*.15-s*.12-f*.06);return{h:.24+u*(.25+a*.11+s*.14)-f*.04,rgb:[p,p*.976,p*.94],shine:12}}let u=l(r*24,i*6,24),d=l(r*4,i*4,4),f=Math.max(0,l(r*92,i*92,92)-.74)*3,p=I(.015,0,Math.min(P(i*3),1-P(i*3))),m=.81+a*.12-u*.12-d*.23-f*.15-p*.12+(o-.5)*.04;return{h:.51+a*.08+s*.09-f*.2-p*.1,rgb:[m,m*.976,m*.94],shine:12}}function ma(e,t=512){let n=new Uint8Array(t*t*4),r=new Uint8Array(n.length),i=new Uint8Array(n.length),a=new Float32Array(t*t),o=512/t;for(let r=0;r<t;r++)for(let s=0;s<t;s++){let c=pa(e,s*o,r*o,s/t,r/t),l=(r*t+s)*4;n[l]=Math.max(0,Math.min(255,Math.round(c.rgb[0]*255))),n[l+1]=Math.max(0,Math.min(255,Math.round(c.rgb[1]*255))),n[l+2]=Math.max(0,Math.min(255,Math.round(c.rgb[2]*255))),n[l+3]=255,a[r*t+s]=c.h;let u=Math.max(0,Math.min(255,Math.round(c.shine)));i[l]=i[l+1]=i[l+2]=u,i[l+3]=255}let s=t/256*.8,c=(e,n)=>a[(n+t)%t*t+(e+t)%t];for(let e=0;e<t;e++)for(let n=0;n<t;n++){let i=(c(n-1,e)-c(n+1,e))*s,a=(c(n,e-1)-c(n,e+1))*s,o=Math.hypot(i,a,1);r.set([(i/o*.5+.5)*255,(a/o*.5+.5)*255,(1/o*.5+.5)*255,255],(e*t+n)*4)}return{diffuse:n,normal:r,gloss:i}}function ha(e=128){let t=(t,n)=>l(t*12/e,n*12/e,12)*.65+l((t+n)*6/e,(n-t)*6/e,6)*.35,n=new Uint8Array(e*e*4);for(let r=0;r<e;r++)for(let i=0;i<e;i++){let a=t(i-1,r)-t(i+1,r),o=t(i,r-1)-t(i,r+1),s=Math.hypot(a,o,1);n.set([128+127*a/s,128+127*o/s,128+127/s,255],(r*e+i)*4)}return n}var ga=e=>e-Math.floor(e),R=(e,t,n)=>ga(Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453),z=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},_a=e=>{let t=Float32Array.from({length:e*e},(t,n)=>R(n%e,Math.floor(n/e),e));return(n,r)=>{let i=Math.floor(n),a=Math.floor(r),o=n-i,s=r-a,c=o*o*(3-2*o),l=s*s*(3-2*s),u=(i%e+e)%e,d=u+1===e?0:u+1,f=(a%e+e)%e*e,p=f+e===e*e?0:f+e;return(t[f+u]*(1-c)+t[f+d]*c)*(1-l)+(t[p+u]*(1-c)+t[p+d]*c)*l}},eo=e=>{let t=(t,n)=>Float32Array.from({length:e*e},(r,i)=>R(i%e+t,Math.floor(i/e)+n,e)),n=t(0,0),r=t(39,17),i=t(5,3).map(e=>1/(.7+e*.5));return(t,a,o)=>{let s=t*e+(o-.5)*.7,c=a*e+(o-.5)*.5,l=Math.floor(s),u=Math.floor(c),d=1;for(let t=u-1;t<=u+1;t++)for(let a=l-1;a<=l+1;a++){let o=(t%e+e)%e*e+(a%e+e)%e,l=s-a-n[o],u=c-t-r[o],f=(l*l+u*u)*i[o]*i[o];f<d&&(d=f)}return d<1?(1-Math.sqrt(d))**1.3:0}},to=1024;function no(e=to){return v(ro(e))}function*ro(e=to){let t=new Uint8Array(e*e*4),n=new Uint8Array(t.length),r=new Float32Array(e*e),i=new Float32Array(e*e),a=Array.from({length:9},(e,t)=>({x:R(t,3,97),top:.5+R(t,5,97)*.5,length:.1+R(t,7,97)*.26,sway:.008+R(t,9,97)*.02,width:.0014+R(t,11,97)*.0022,fork:R(t,13,97)<.5?(R(t,15,97)-.5)*.22:0})),o=_a(4),s=_a(8),c=_a(9),l=_a(24),u=_a(64),d=_a(256),f=Float32Array.from({length:8191},(e,t)=>R(t*1.31,t*.73,4096)),p=eo(26),m=eo(61),h=[{cells:12,share:.1,shift:0},{cells:30,share:.08,shift:50}].map(({cells:e,share:t,shift:n})=>({cells:e,stones:Array.from({length:e*e},(r,i)=>{let a=i%e,o=Math.floor(i/e),s=(R(a+1,o+5,e)-.5)*1.2;if(!(R(a+7+n,o+13,e)>t))return{r:.16+R(a+3,o+1+n,e)*.3,cos:Math.cos(s),sin:Math.sin(s),x:.25+R(a+n,o,e)*.5,y:.25+R(a+39,o+17,e)*.5,tone:R(a+5,o+9,e)}})}));for(let n=0;n<e;n++){n%8==0&&(yield);for(let g=0;g<e;g++){let _=g/e,v=n/e,ee=o(_*4,v*4),y=s(_*8,v*8),b=l(_*24+5,v*24),te=u(_*64+11,v*64),ne=(v+((ee-.5)*.12+(y-.5)*.05+(b-.5)*.02))*5,re=Math.floor(ne),ie=ga(ne),ae=e=>(R((e%5+5)%5,1,5)-.5)*.26,oe=ae(re)+(ae(re+1)-ae(re))*z(.72,1,ie),se=z(.1,0,Math.abs(ie-.9))*z(.45,.75,s(_*8+3,v*8+1)),ce=z(.38,.72,ee*.5+y*.5),x=p(_,v,b),S=m(_,v,te),le=(x*.6+S*.4)*(.3+ce*.7),ue=z(.3,.05,x)*ce,C=0,de=0,fe=0;for(let{cells:e,stones:t}of h){let n=_*e,r=v*e;for(let i=Math.floor(r)-1;i<=Math.floor(r)+1;i++)for(let a=Math.floor(n)-1;a<=Math.floor(n)+1;a++){let o=t[(i+e)%e*e+(a+e)%e];if(!o)continue;let s=n-a-o.x,c=r-i-o.y,l=Math.abs(s*o.cos+c*o.sin),u=(c*o.cos-s*o.sin)*1.7;if(l>o.r*1.6||Math.abs(u)>o.r*1.6)continue;let d=(l**2.6+Math.abs(u)**2.6)**(1/2.6)/o.r*(.86+te*.28);if(fe=Math.max(fe,z(1.3,1,d)),d<1){let e=Math.min(1,(1-d)*2.6)*.8+.2*Math.max(0,u/o.r);e>C&&(C=Math.max(.06,e),de=o.tone)}}}let w=v*9+(y-.5)*.9,pe=Math.floor(w),me=ga(_*9+R(pe,21,9)*9+(b-.5)*.45+ga(w)*.3),he=z(.5,.72,c(_*9+2,v*9+5)),ge=(me*.35+z(.12,0,me)*.35*z(.02,.2,ga(w)))*he,_e=z(.05,0,me)*he,et=0;for(let e of a){if(v>e.top||v<e.top-e.length)continue;let t=(e.top-v)/e.length;if(Math.abs(ga(_-e.x+.5)-.5)>.2)continue;let n=e.x+Math.sin(v*23+e.x*20)*e.sway+Math.sin(v*9+e.x*7)*e.sway*1.7;for(let r of e.fork&&t>.4?[n,n+(t-.4)*e.fork]:[n]){let n=Math.abs(ga(_-r+.5)-.5),i=e.width*(1-t*.75);et=Math.max(et,z(i,i*.35,n))}}let tt=(d(_*256,v*256)+f[(g*7+n*131)%f.length])*.5,nt=Math.max(0,(te-.7)/.3),rt=.7+oe+(y-.5)*.2+(b-.5)*.14+(tt-.5)*.18-se*.1+nt*.14-ue*.13+le*.1-_e*.14+ge*.08;rt=Math.min(.98,rt*(1-(C>.05?0:fe*.2)))*(1-et*.38);let it=(n*e+g)*4;if(C>.05){let e=.5+de*.2+(tt-.5)*.16+(te-.5)*.12+C*.1;t.set([e*240,e*230,e*214,255],it)}else t.set([rt*255,rt*235,rt*202,255],it);r[n*e+g]=C*1.1-(C>.05?0:fe*.3)+tt*.12+nt*.3-se*.3-ue*.2+le*1.5+b*.7+ge*1.1+et*.35,i[n*e+g]=C>.05?36+C*20:14+(1-y)*20+et*20}}let g=(t,n)=>r[(n+e)%e*e+(t+e)%e];for(let t=0;t<e;t++)for(let r=0;r<e;r++){let a=(g(r-1,t)-g(r+1,t))*4,o=(g(r,t-1)-g(r,t+1))*4,s=Math.hypot(a,o,1);n.set([(a/s*.5+.5)*255,(o/s*.5+.5)*255,(1/s*.5+.5)*255,i[t*e+r]],(t*e+r)*4)}return{diffuse:t,normal:n}}function io(e){return e===`chalk`?`chalk`:e===`mud`?`mud`:e===`sand`?`sand`:`soil`}var B={sprayReach:1.2,scorchDark:.3,sprayDark:{soil:.2,mud:.38,chalk:0,sand:0},sprayCover:{soil:.8,mud:.9,chalk:1,sand:.85},freshSlots:8,freshSeconds:60,minRadius:.8},ao=(e,t,n)=>{let r=Math.max(0,Math.min(1,(n-e)/(t-e)));return r*r*(3-2*r)},oo=64,so=new WeakMap;function co(e){let t=so.get(e);if(t)return t;let n=Math.max(B.minRadius,e.radius),r=e.shape,i=new Float32Array(oo),a=new Float32Array(oo),o=e.id*2.399%(Math.PI*2);for(let e=0;e<oo;e++){let t=e/oo*Math.PI*2-Math.PI;i[e]=r?1+r.roughness*(Math.sin(t*3+r.phase)+.6*Math.sin(t*5-r.phase*.7)):1,a[e]=Math.max(0,Math.min(1,.5+.32*Math.sin(t*7+o)+.22*Math.sin(t*11-o*1.7)+.12*Math.sin(t*3+o*.6)))}let s=lo(e);return t=r?{cos:Math.cos(r.rotation),sin:Math.sin(r.rotation),rx:r.radiusX,rz:r.radiusZ,ox:r.offsetX,oz:r.offsetZ,rim:i,streak:a,reach2:s*s}:{cos:1,sin:0,rx:n,rz:n,ox:0,oz:0,rim:i,streak:a,reach2:s*s},so.set(e,t),t}function lo(e){return Math.max(B.minRadius,e.shape?.reach??e.radius)*(1+B.sprayReach)+.5}function uo(e){let t=lo(e),n=[];for(let r=Math.floor((e.x-t)/8);r<=Math.floor((e.x+t)/8);r++)for(let i=Math.floor((e.z-t)/8);i<=Math.floor((e.z+t)/8);i++)n.push(`${r},${i}`);return n}var fo={spray:0,scorch:0};function po(e,t,n){let r=co(e),i=t-e.x,a=n-e.z;if(i*i+a*a>r.reach2)return fo;let o=i-r.ox,s=a-r.oz,c=(o*r.cos+s*r.sin)/r.rx,l=(-o*r.sin+s*r.cos)/r.rz,u=Math.min(63,Math.floor((Math.atan2(l,c)+Math.PI)/(Math.PI*2)*oo)),d=Math.hypot(c,l)/r.rim[u],f=1+B.sprayReach;if(d>=f)return fo;let p=r.streak[u],m=1.05+(f-1.05)*(.35+.65*p);return{spray:ao(.82,1,d)*(1-ao(1,m,d))*(.6+.4*p),scorch:1-ao(.75,1.12,d)}}var mo=class{byPatch=new Map;seen=new Set;add(e){if(this.seen.has(e.id))return[];this.seen.add(e.id);let t=uo(e);for(let n of t){let t=this.byPatch.get(n);t||this.byPatch.set(n,t=[]),t.push(e)}return t}near(e){return this.byPatch.get(e)}clear(){this.byPatch.clear(),this.seen.clear()}};function ho(e,t,n,r,i){if(!n?.length)return t;let a=Float32Array.from(t),o=B.sprayDark[r],s=B.sprayCover[r],c=e.length/3,l=n.map(e=>({c:e,reach:lo(e)})),u=new Map;for(let t=0;t<c;t++){let n=e[t*3],c=e[t*3+2],d=Math.round(n*64)*1048576+Math.round(c*64),f=u.get(d);if(f===void 0){let e=0,t=0;for(let{c:r,reach:i}of l){if(Math.abs(n-r.x)>i||Math.abs(c-r.z)>i)continue;let a=po(r,n,c);a.spray>e&&(e=a.spray),a.scorch>t&&(t=a.scorch)}f=Math.round(e*1e3)*1024+Math.round(t*1e3),u.set(d,f)}if(!f)continue;let p=Math.floor(f/1024)/1e3,m=f%1024/1e3;if(p<=.001&&m<=.001)continue;let h=t*4,g=(1-B.scorchDark*m)*(1-o*p);if(a[h]*=g,a[h+1]*=g,a[h+2]*=g,!i)continue;let _=a[h+3];r===`chalk`?a[h+3]=Math.max(_,Math.min(2,p*3*s)):a[h+3]=Math.max(_,Math.min(1,p*s))}return a}function go(e,t,n,r=new Float32Array(B.freshSlots*4)){return r.fill(0),e.map(e=>({...e,age:t-e.bornAt})).filter(e=>e.age>=0&&e.age<B.freshSeconds).sort((e,t)=>Math.hypot(e.crater.x-n.x,e.crater.z-n.z)-Math.hypot(t.crater.x-n.x,t.crater.z-n.z)).slice(0,B.freshSlots).forEach((e,t)=>{let n=e.age/B.freshSeconds;r[t*4]=e.crater.x,r[t*4+1]=e.crater.z,r[t*4+2]=Math.max(B.minRadius,e.crater.shape?.reach??e.crater.radius)*1.15,r[t*4+3]=1-n*n*(3-2*n)}),r}var _o=e=>e-Math.floor(e),es=(e,t,n)=>_o(Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453);function ts(e=512,t=!1){return v(ns(e,t))}function*ns(e=512,t=!1){let n=new Uint8Array(e*e*4),r=new Uint8Array(n.length),i=new Uint8Array(n.length),a=new Float32Array(e*e);for(let r=0;r<e;r++)for(let o=0;o<e;o++){o===0&&r%16==0&&(yield);let s=o/e,c=r/e,u=s*18+(l(s*8,c*8,8)-.5)*1.2,d=c*18+(l(s*8+3,c*8+7,8)-.5)*1.2,f=9,p=9;for(let e=-1;e<=1;e++)for(let t=-1;t<=1;t++){let n=Math.floor(u)+t,r=Math.floor(d)+e,i=Math.hypot(u-n-es(n,r,18),d-r-es(n+39,r+17,18));i<f?(p=f,f=i):p=Math.min(p,i)}let m=Math.max(0,1-(p-f)/.1)*Math.max(0,(l(s*8+3,c*8,8)-.35)/.65),h=l(s*128,c*128,128),g=l(s*8,c*8,8),_=Math.max(0,(l(s*64+11,c*64,64)-.72)/.28),v=Math.max(0,1-f/.68),ee=Math.min(.98,.45+g*.3+v*v*.16+h*.16-m*.12+_*.2),y=(r*e+o)*4;if(t){let e=Math.abs(Math.sin(c*Math.PI*8+g*.8)),t=e<.1&&_>.1||_>.8,r=Math.min(1,.86+g*.06+h*.06-m*.06-(e<.05&&g>.45?.06:0));t?n.set([76.5,76.5,.32*255,255],y):n.set([r*255,r*250,r*236,255],y)}else n.set([ee*255,ee*235,ee*202,255],y);a[r*e+o]=v*v*.55-m*.08+h*.14+_*.4;let b=15+(1-g)*24+m*28;i.set([b,b,b,255],y)}let o=(t,n)=>a[(n+e)%e*e+(t+e)%e];for(let t=0;t<e;t++)for(let n=0;n<e;n++){let a=(o(n-1,t)-o(n+1,t))*3,s=(o(n,t-1)-o(n,t+1))*3,c=Math.hypot(a,s,1);r.set([(a/c*.5+.5)*255,(s/c*.5+.5)*255,(1/c*.5+.5)*255,i[(t*e+n)*4]],(t*e+n)*4)}return{diffuse:n,normal:r,gloss:i}}var rs=`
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
${a}
uniform vec3 material_diffuse;
uniform sampler2D chalkDiffuse;
uniform float chalkLine;
// Multiplies exposed soil on steep faces: Gallipoli's gully sides and trench
// walls are pale yellow clay and sandstone under the scrub. White elsewhere.
uniform vec3 cutTint;
uniform vec4 freshCraters[${B.freshSlots}];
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
  for (int i = 0; i < ${B.freshSlots}; i++) {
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
`,is=`
uniform float material_gloss;
void getGlossiness() {
  float oldGloss = texture2DBias({STD_GLOSS_TEXTURE_NAME}, {STD_GLOSS_TEXTURE_UV}, {STD_TEXTURE_BIAS}).r;
  float exposed = max(clamp(vVertexColor.a, 0.0, 1.0), smoothstep(0.35, 0.8, 1.0 - abs(dVertexNormalW.y)));
  dGlossiness = material_gloss * mix(oldGloss, earthGlossiness, exposed) + 0.0000001;
}
`,as=`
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
`,os=e=>e===`low`?[18,26]:[30,42],ss={most:4},cs=`
uniform float bmGlowCount;
uniform vec4 bmGlowAt[${ss.most}]; // as the camera sees it, and its reach
uniform vec4 bmGlowTint[${ss.most}]; // light on things, and in the air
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
  for (int i = 0; i < ${ss.most}; i++) {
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
`,ls=[],us=class{lights=ls;at=new Float32Array(ss.most*4);tint=new Float32Array(ss.most*4);view=new Float32Array(2);last=0;ids;constructor(e){this.ids=[`bmGlowCount`,`bmGlowAt[0]`,`bmGlowTint[0]`,`bmGlowView`,`bmGlowRise`].map(t=>e.scope.resolve(t)),this.ids[0].setValue(0),this.ids[1].setValue(this.at),this.ids[2].setValue(this.tint),this.ids[3].setValue(this.view),this.ids[4].setValue(0)}set(e){this.lights=e}aim(e){let t=Math.min(this.lights.length,ss.most),n=0;for(let e=0;e<t;e++)n+=this.lights[e].r;if(this.ids[0].setValue(t),this.ids[4].setValue(+(n>this.last)),this.last=n,!t)return;let r=e.viewMatrix.data,i=e.projectionMatrix.data;this.view[0]=1/i[0],this.view[1]=1/i[5];for(let e=0;e<t;e++){let{x:t,y:n,z:i,reach:a,r:o,g:s,b:c,air:l}=this.lights[e];for(let a=0;a<3;a++)this.at[e*4+a]=r[a]*t+r[4+a]*n+r[8+a]*i+r[12+a];this.at[e*4+3]=a,this.tint.set([o,s,c,l],e*4)}this.ids[1].setValue(this.at),this.ids[2].setValue(this.tint),this.ids[3].setValue(this.view)}},ds=new WeakMap;function fs(e){let t=ds.get(e);return t||ds.set(e,t=new us(e)),t}function ps(e){e.diffuse=D(`#0b0f12`),e.emissive=D(`#000000`),e.specular=D(`#a9b4bd`),e.gloss=.88}function ms(e){let t=e.texture(`lamp haze`,64,64,()=>{let e=new Uint8Array(16384);for(let t=0;t<4096;t++){let n=Math.hypot(t%64+.5-32,Math.floor(t/64)+.5-32)/32,r=Math.max(0,1-n)**2.4;e.fill(Math.round(r*255),t*4,t*4+4)}return e},!1),n=new ut;return n.diffuse=D(`#000000`),n.emissive=D(`#ffa552`),n.useLighting=!1,n.useSkybox=!1,n.opacityMap=t,n.opacityMapChannel=`a`,n.blendType=6,n.depthWrite=!1,n.cull=0,n.update(),n}var hs=e=>e.graphicsDevice,gs={range:120,warning:90,length:54,width:5,speed:46,lead:16,height:20,ceiling:75,approach:150,rounds:4,damage:50,bulletSpeed:288},_s=Math.ceil(gs.length/gs.speed*30);function ec(e,t){let n={x:Math.sin(t),z:-Math.cos(t)},r=gs.length/2;return{from:{x:e.x-n.x*r,z:e.z-n.z*r},dir:n}}var tc=(e,t)=>(t-e.start)/30*gs.speed;function nc(e,t){let n=gs;if(t<e.start-n.approach||t>e.end+n.approach)return null;let r=tc(e,t)-n.lead,i=-n.lead-r,a=r-(n.length-n.lead),o=e=>{let t=Math.min(1,Math.max(0,e/130));return{y:(n.ceiling-n.height)*t*t*(3-2*t),slope:(n.ceiling-n.height)*6*t*(1-t)/130}},s=o(i),c=o(a),l=c.slope-s.slope;return{x:e.from.x+e.dir.x*r,y:e.y+n.height+s.y+c.y,z:e.from.z+e.dir.z*r,vx:e.dir.x*n.speed,vy:l*n.speed,vz:e.dir.z*n.speed,pitch:Math.atan(l)-(i<20&&a<0?.3:0)}}function rc(e,t,r,i=[]){i.length=0;for(let a of e){let e=nc(a,t);if(!e)continue;let o=n(r,a.team);i.push({...e,yaw:Math.atan2(a.dir.x,-a.dir.z),roll:Math.max(-1,Math.min(1,(t-(a.start+a.end)/2)/90))*.35,prop:t*4,type:o===`german`||o===`ottoman`?nt.cross:o===`french`?nt.cocarde:nt.roundel,id:1e3+a.id})}return i}function ic(e,t,n=[]){for(let r of e??[]){let e=r.side===`wreck`?0:Math.max(-1,Math.min(6,t-r.at));n.push({x:r.x+r.vx*e,y:r.y+r.vy*e,z:r.z+r.vz*e,yaw:r.yaw+r.turn*e,roll:r.roll,pitch:r.pitch,vx:r.vx*30,vy:r.vy*30,vz:r.vz*30,prop:r.side===`wreck`?.6:t*4,type:r.side===`theirs`?nt.cross:it,id:2e3+r.id})}return n}function ac(e,t){let n=0;for(let r of e)n=Math.max(n,1.4/(1+(Math.hypot(r.x-t.x,r.y-t.y,r.z-t.z)/55)**2));return n}var oc=[`auto`,`low`,`medium`,`high`],sc={low:{postProcessing:!1,ssao:!1,samples:1,cascades:1,shadowDistance:55,shadowResolution:1024},medium:{postProcessing:!0,ssao:{scale:.5,samples:8},samples:2,cascades:2,shadowDistance:90,shadowResolution:2048},high:{postProcessing:!0,ssao:{scale:.5,samples:8},samples:2,cascades:3,shadowDistance:120,shadowResolution:2048}},cc={...sc.medium,ssao:{scale:.25,samples:8},shadowDistance:sc.low.shadowDistance,shadowResolution:sc.low.shadowResolution,pixelRatio:.75},lc=(e,t=!1)=>t&&e===`medium`?cc:sc[e],uc=e.quality;function dc(e){return oc.includes(e??``)?e:void 0}var fc=class e{static settleMs=2500;static windowMs=4e3;static budgetMs=20;static hitchMs=25;static hitchShare=.08;static passes=6;quality=`high`;done=!1;frames=[];elapsed=0;passed=0;frame(t){if(this.done||!(t>0)||t>250||(this.elapsed+=t,this.elapsed<e.settleMs)||(this.frames.push(t),this.elapsed<e.settleMs+e.windowMs))return null;let n=[...this.frames].sort((e,t)=>e-t),r=n[Math.floor(n.length/2)],i=n.filter(t=>t>e.hitchMs).length/n.length;return this.frames=[],this.elapsed=0,this.quality===`low`?(this.done=!0,null):r<=e.budgetMs&&(this.quality!==`high`||i<=e.hitchShare)?(this.done=++this.passed>=e.passes,null):(this.passed=0,this.quality=this.quality===`high`?`medium`:`low`,this.quality)}},pc=e=>e*e*(3-2*e),V=(e,t,n)=>e+(t-e)*n,mc=(e,t)=>e.sunPath?pc(Math.min(1,Math.max(0,t/e.sunPath.seconds))):0;function hc(e,t,n,r=1){let i=n??e,a=mc(i,t),o=i.sunPath,s=g(i.sun.color),c=o?g(o.color):s,l={elevation:o?V(i.sun.elevation,o.elevation,a):i.sun.elevation,azimuth:o?V(i.sun.azimuth,o.azimuth,a):i.sun.azimuth,intensity:o?V(i.sun.intensity,o.intensity,a):i.sun.intensity,color:[0,1,2].map(e=>V(s[e],c[e],a)),shadowStrength:o?V(i.sun.shadowStrength,o.shadowStrength,a):i.sun.shadowStrength,fogStart:i.fog.start,fogEnd:i.fog.end};if(n){let t=Math.max(0,Math.min(1,1-r))*.4,i=g(e.sun.color);l.intensity=V(l.intensity,e.sun.intensity,t),l.shadowStrength=V(l.shadowStrength,e.sun.shadowStrength,t*.8),l.color=l.color.map((e,n)=>V(e,i[n],t)),l.fogStart=V(n.fog.start,e.fog.start,t),l.fogEnd=V(n.fog.end,e.fog.end,t);let a=Math.max(0,r-.9)*10;l.fogEnd*=1-.12*a}return l}var gc={from:3,full:16};function _c(e,t,n){let r=o(t,e.seconds);if(n===void 0)return r;let i=pc(Math.min(1,Math.max(0,(n-gc.from)/(gc.full-gc.from))));return Math.max(r,i)}var el=new Map;function H(e){let t=el.get(e);return t||el.set(e,t=g(e)),t}function tl(e,t,n){let r=e===0?[1,-n,-t]:e===1?[-1,-n,t]:e===2?[t,1,n]:e===3?[t,-1,-n]:e===4?[t,-n,1]:[-t,-n,-1],i=Math.hypot(r[0],r[1],r[2]);return[r[0]/i,r[1]/i,r[2]/i]}var nl=(e,t)=>{let n=Math.imul(e,374761393)+Math.imul(t,668265263);return(((n=Math.imul(n^n>>>13,0x4bf19f61))^n>>>16)>>>0)/0xffffffff};function rl(e,t){let n=Math.floor(e),r=Math.floor(t),i=e-n,a=t-r,o=i*i*(3-2*i),s=a*a*(3-2*a),c=nl(n,r),l=nl(n+1,r),u=nl(n,r+1),d=nl(n+1,r+1);return c+(l-c)*o+(u-c)*s+(c-l-u+d)*o*s}var il=(e,t)=>rl(e,t)*.5+rl(e*2.03+17,t*2.03+5)*.25+rl(e*4.1+3,t*4.1+29)*.15+rl(e*8.3+11,t*8.3+7)*.1,al=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},U=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n];function ol(e,t,n){let r=H(e.sky.zenith),i=H(e.sky.horizon),a=H(e.sky.ground),o=t[1];if(o<0){let r=U(i,a,.6*al(0,.3,-o)),s=e.cloudSea;if(!s)return r;let c=-o+.04,l=il(t[0]/c*s.scale,t[2]/c*s.scale),u=Math.max(0,t[0]*n[0]+t[2]*n[2])/Math.max(.2,Math.hypot(n[0],n[2]));return U(i,U(H(s.shade),H(s.top),al(.3,.72,l)*(.75+.25*u)),al(.01,.22,-o))}let s=U(i,r,1-(1-o)**2.6),c=Math.max(0,t[0]*n[0]+t[1]*n[1]+t[2]*n[2]),l=o+.12,u=il(t[0]/l*1.6,t[2]/l*1.6),d=e.sky.clouds,f=al(1-d-.05,1-d+.35,u)*al(.02,.25,o),p=U(U(H(e.sky.cloud),i,.35),H(e.sky.cloud),.6+.4*c);if(s=U(s,p,f*.9),e.moonlit){let n=1-f,r=nl(Math.floor(t[0]*150)+Math.floor(t[1]*150)*977,Math.floor(t[2]*150));r<.004*e.moonlit.stars&&(s=U(s,[.72,.8,.94],n**3*al(.06,.3,o)*(.12+.8*(r/(.004*e.moonlit.stars))**3)*(1-c**8)));let i=f*(1-f)*4;s=U(s,H(e.moonlit.rim),Math.min(1,i*(.1+.75*c**5)+f*.18*c**3))}let m=H(e.sky.glow),h=1-f*.85,g=c**6*.35*(.4+.6*h)+c**400*.9*h,_=e=>Math.min(1,s[e]+(m[e]-s[e]*.4)*g);return[_(0),_(1),_(2)]}var sl=e=>e<=.04045?e/12.92:((e+.055)/1.055)**2.4,cl=e=>e<=.0031308?e*12.92:1.055*e**(1/2.4)-.055;function*ll(e,t,n=256,r=1,i=32){let a=[];for(let o=0;o<6;o++){let s=new Uint8Array(n*n*4);for(let a=0;a<n;a++){a%i===0&&(yield`sky`);for(let i=0;i<n;i++){let c=tl(o,(i+.5)/n*2-1,(a+.5)/n*2-1),l=ol(e,[-c[0],c[1],c[2]],t),u=(a*n+i)*4;for(let e=0;e<3;e++)s[u+e]=Math.round(Math.min(1,cl(sl(l[e])*r))*255);s[u+3]=255}}a.push(s)}return a}var ul=class{capacity;positions;colors;uvs;indices;count=0;right=[1,0,0];up=[0,1,0];constructor(e){if(this.capacity=e,!Number.isInteger(e)||e<1||e*4>65535)throw Error(`Invalid billboard capacity`);this.positions=new Float32Array(e*12),this.colors=new Uint8Array(e*16).fill(255),this.uvs=new Float32Array(e*8),this.indices=new Uint16Array(e*6);for(let t=0;t<e;t++)this.uvs.set([0,0,1,0,1,1,0,1],t*8),this.indices.set([t*4,t*4+1,t*4+2,t*4,t*4+2,t*4+3],t*6)}begin(e,t){this.count=0,this.right=[e[0],e[1],e[2]],this.up=[t[0],t[1],t[2]]}add(e,t,n,r,i,a=0,o=1){if(this.count>=this.capacity||o<=0)return;let s=a*Math.PI/180,c=Math.cos(s),l=Math.sin(s),u=this.right,d=this.up,f=[(u[0]*c+d[0]*l)*r/2,(u[1]*c+d[1]*l)*r/2,(u[2]*c+d[2]*l)*r/2],p=[(d[0]*c-u[0]*l)*i/2,(d[1]*c-u[1]*l)*i/2,(d[2]*c-u[2]*l)*i/2],m=this.positions,h=this.count*12,g=[[-1,-1],[1,-1],[1,1],[-1,1]];for(let r=0;r<4;r++){let[i,a]=g[r];m[h+r*3]=e+f[0]*i+p[0]*a,m[h+r*3+1]=t+f[1]*i+p[1]*a,m[h+r*3+2]=n+f[2]*i+p[2]*a,this.colors[this.count*16+r*4+3]=Math.round(Math.min(1,o)*255)}this.count++}end(){return this.positions.fill(0,this.count*12),this.count}},dl={least:4},fl=`float stepCount = uFogScatterParams.y;`;function pl(e,t=dl.least){if(e.includes(fl)&&e.includes(`float rayLength = min(`))return e.replace(fl,`float stepCount = max(min(${t.toFixed(1)}, uFogScatterParams.y), ceil(uFogScatterParams.y * sqrt(rayLength / uFogParams.w)));`)}function ml(e){let t=E(e),n=t?.get(`volumetricFogPS`),r=n&&pl(n);return!t||!r?!1:(t.set(`volumetricFogPS`,r),!0)}var hl={stopUnder:32,widths:[2.2,4.9,9.5,24],smallest:64};function gl(e,t,n=hl){let r=Math.min(e,t),i=0;if(r<n.smallest)return 0;do r=Math.floor(r/2),i++;while(r>=n.stopUnder);return i}var _l=e=>{let t=0;for(let n=0;n<e;n++)t+=4**-n;return Math.sqrt(t)},eu=e=>e.toFixed(5),tu=(e=hl.widths)=>`
uniform sampler2D sourceTexture;
varying vec2 uv0;
void main() {
  ivec2 size = textureSize(sourceTexture, 0);
  ivec2 here = ivec2(gl_FragCoord.xy);
  const vec4 falloff = vec4(${e.map(e=>eu(-1/(2*e*e))).join(`, `)});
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
`,nu=e=>`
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
  gl_FragColor = vec4(${Array.from({length:e},(e,t)=>`tent(bmGlow${t}, ${eu(_l(t+1))})`).join(` + `)}, 1.0);
}
`,ru=class extends mt{textures;ids;constructor(e,t,n,r,i){super(e),this.textures=i,E(e).set(`${t}PS`,n),this.shader=_t.createShader(e,{uniqueName:t,attributes:{aPosition:gt},vertexChunk:`quadVS`,fragmentChunk:`${t}PS`}),this.ids=r.map(t=>e.scope.resolve(t))}execute(){this.ids.forEach((e,t)=>e.setValue(this.textures[t])),super.execute()}};function iu(e,t){if(!e||!t.isWebGL2||!E(t)||!_t||[`frameUpdate`,`calcMipLevels`,`createRenderPasses`,`destroyRenderPasses`,`destroyRenderTargets`].some(t=>typeof e[t]!=`function`))return!1;let n=e.frameUpdate.bind(e),r=e.calcMipLevels.bind(e),i=e.createRenderPasses.bind(e),a=!1;return e.frameUpdate=()=>{let{width:t,height:r}=e._sourceTexture,i=gl(t,r)>0;i!==a&&(e.destroyRenderPasses(),e.destroyRenderTargets(1),a=i),n()},e.calcMipLevels=(e,t,n)=>a?gl(e,t)+1:r(e,t,n),e.createRenderPasses=n=>{if(!a)return i(n);let r=n-1,o=e.renderTargets,s=o[r-1].colorBuffer,c=o[r];i(r);for(let t of e.beforePasses.splice(r))t.destroy();let l=new ru(t,`BmGlowWide`,tu(),[`sourceTexture`],[s]);l.init(c,{resizeSource:s,scaleX:1,scaleY:1}),l.setClearColor(ht.BLACK);let u=[...o.slice(1,r-1),c].map(e=>e.colorBuffer),d=new ru(t,`BmGlowLayers${u.length}`,nu(u.length),u.map((e,t)=>`bmGlow${t}`),u);d.init(o[0]),d.blendState=ot.ADDBLEND,e.beforePasses.push(l,d)},!0}var au={start:30,end:60},ou=`ao = pow(ao, uPower);`,su=`void main()`,cu=`vec3 normal = computeViewSpaceNormal(origin, uv);`;function lu(e,t=au){if(!e.includes(ou)||!e.includes(`highp vec3 origin`)||!e.includes(cu)||!e.includes(su))return;let[n,r]=[t.start.toFixed(1),t.end.toFixed(1)];return e.replace(su,`${nr}
${su}`).replace(ou,`${ou}
		ao = mix(ao, 1.0, smoothstep(${n}, ${r}, abs(origin.z)));
		ao = mix(ao, 1.0, bmVeil(origin).x);`).replace(cu,`if (abs(origin.z) >= ${r}) {
			gl_FragColor = vec4(1.0);
			return;
		}
		${cu}`)}function uu(e,t,n){let r=E(t),i=_t;if(!e||!r||!i)return!1;let a=r.get(`ssaoPS`),o=a&&lu(a);if(!o)return!1;r.set(`ssaoFadedPS`,o);let s=new Map,c=i.addScreenDepthChunkDefines(n.shaderParams,s);return e.shader=i.createShader(t,{uniqueName:`SsaoFadedShader${c}`,attributes:{aPosition:gt},vertexChunk:`quadVS`,fragmentChunk:`ssaoFadedPS`,fragmentDefines:s}),!0}var du={viewModelDepth:1.15,stillBlend:.09,movingBlend:.22,fastPixels:24,jumpPixels:48,edgeFade:.8,clipSigma:1.25,extraSharpness:.1,jitter:1},W=e=>e.toFixed(4);function fu(e=du){return`
#include "sampleCatmullRomPS"
#include "screenDepthPS"
${cr}
${cs}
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

  // An edge belongs to what stands in front: it moves with the nearest thing
  // about it, or a turn takes half of each edge pixel's history from behind.
  float nearest = linearDepth;
  vec2 around = 1.0 / textureSize;
  nearest = min(nearest, getLinearScreenDepth(uv0 + around));
  nearest = min(nearest, getLinearScreenDepth(uv0 - around));
  nearest = min(nearest, getLinearScreenDepth(uv0 + vec2(around.x, -around.y)));
  nearest = min(nearest, getLinearScreenDepth(uv0 + vec2(-around.x, around.y)));
  bool viewModel = nearest < ${W(e.viewModelDepth)};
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
  history = clipToBox(mean - ${W(e.clipSigma)} * sigma, mean + ${W(e.clipSigma)} * sigma, history);

  float pixels = length((uv0 - historyUv) * textureSize);
  float blend = mix(${W(e.stillBlend)}, ${W(e.movingBlend)}, clamp(pixels / ${W(e.fastPixels)}, 0.0, 1.0));
  // What was there before a burst is too dark now: kept, it left dark specks in the grass.
  float fresh = max(blend, bmGlowRise * clamp(lit.r * 8.0, 0.0, 1.0));
  float wCurrent = fresh / (1.0 + current.x);
  float wHistory = (1.0 - fresh) / (1.0 + history.x);
  vec3 resolved = (current * wCurrent + history * wHistory) / (wCurrent + wHistory);
  // No clipping box holds the edges, so what they were must go at once where
  // nothing is broken now, and wherever the view has jumped.
  float renew = pixels > ${W(e.jumpPixels)} ? 1.0 : broken ? blend : ${W(e.edgeFade)};
  gl_FragColor = vec4(max(fromYCoCg(resolved), vec3(0.0)), clamp(mix(before.a, edge, renew), -1.0, 1.0));
}
`}function pu(e,t){e.historyTextures.forEach((n,r)=>{e.historyRenderTargets[r].destroy(),n.destroy();let i=e.historyTextures[r]=new T(t,{name:`TAA history with edges ${r}`,width:4,height:4,format:12,mipmaps:!1,minFilter:1,magFilter:1,addressU:1,addressV:1});e.historyRenderTargets[r]=new lt({colorBuffer:i,depth:!1})}),e.historyTexture=e.historyTextures[0],e.init(e.historyRenderTargets[0],{resizeSource:e.sourceTexture})}function mu(e,t,n){let r=E(t),i=_t;if(!e||!r||!i||typeof e.before!=`function`||!r.get(`sampleCatmullRomPS`)||!r.get(`screenDepthPS`))return!1;r.set(`bmTaaResolvePS`,fu());let a=new Map,o=i.addScreenDepthChunkDefines(n.shaderParams,a);e.shader=i.createShader(t,{uniqueName:`BmTaaResolveShader${o}`,attributes:{aPosition:gt},vertexChunk:`quadVS`,fragmentChunk:`bmTaaResolvePS`,fragmentDefines:a}),e.historyTextures.length&&pu(e,t);let s=t.scope.resolve(`taaFresh`),c=e.before.bind(e),l=0,u=0;return e.before=()=>{c(),fs(t).aim(n.camera);let{width:r,height:i}=e.sourceTexture;s.setValue(+(r!==l||i!==u)),l=r,u=i},!0}var hu=typeof location<`u`&&new URLSearchParams(location.search).has(`depthPrepass`);function gu(e){let t=nn?.prototype;return!hu&&e.isWebGL2&&!!t&&[`createRenderTarget`,`setupScenePrepass`,`setupScenePass`,`setupSsaoPass`,`sanitizeOptions`,`frameUpdate`,`reset`].every(e=>typeof t[e]==`function`)}var _u=class extends nn{get hooks(){return this}wantsResolvedDepth(){let e=this.hooks.options;return!!e&&e.prepassEnabled&&!e.stencil&&e.ssaoType!==`lighting`}sanitizeOptions(e){let t=super.sanitizeOptions(e);return t.sceneTextureDepth&&t.samples===1&&!t.stencil&&t.ssaoType!==`lighting`&&(t.sceneTextureDepth=!1,t.prepassEnabled=!0),t}createRenderTarget(e,t,n,r,i){if(e!==`SceneColor`||!t||!this.wantsResolvedDepth())return super.createRenderTarget(e,t,n,r,i);let a=this.app.graphicsDevice,o=super.createRenderTarget(e,!1,!1,r,i),s=[...o._colorBuffers];return o.destroy(),this.resolvedDepth=new T(a,{name:`SceneResolvedDepth`,width:4,height:4,format:16,mipmaps:!1,minFilter:0,magFilter:0,addressU:1,addressV:1}),new lt({name:e,colorBuffers:s,depthBuffer:this.resolvedDepth,samples:r})}setupScenePrepass(e){if(!this.resolvedDepth)return super.setupScenePrepass(e);let t=this.cameraComponent.shaderParams;t.sceneDepthMapLinear=!1,t.sceneDepthMapPacked=!1,t.sceneDepthMapReciprocal=!1}setupScenePass(e){let t=super.setupScenePass(e),n=this.hooks.scenePass;return this.resolvedDepth&&n&&(n.depthStencilOps.storeDepth=!0,n.depthStencilOps.resolveDepth=!0),t}setupSsaoPass(e){super.setupSsaoPass(e),uu(this.hooks.ssaoPass,this.app.graphicsDevice,this.cameraComponent)}setupBloomPass(e,t){super.setupBloomPass(e,t),M(`shortbloom`)&&iu(this.hooks.bloomPass,this.app.graphicsDevice)}setupVolumetricFogPass(e){this.resolvedDepth&&e.samples===1&&(this.hooks.rtSceneColor??=new lt({name:`SceneColorOnly`,colorBuffers:[this.hooks.sceneTexture],depth:!1})),super.setupVolumetricFogPass(e),M(`shaftsteps`)&&ml(this.app.graphicsDevice)}setupTaaPass(e){let t=super.setupTaaPass(e),n=this.hooks.taaPass;return mu(n,this.app.graphicsDevice,this.cameraComponent),n?.historyTexture??t}frameUpdate(){if(super.frameUpdate(),this.eyePass?.turn(),!this.resolvedDepth)return;let e=this.hooks.scenePass,t=e.options.resizeSource??this.app.graphicsDevice.backBuffer;this.hooks.rtSceneColor?.resize(Math.floor(t.width*e.scaleX),Math.floor(t.height*e.scaleY));let n=this.app.graphicsDevice;n.scope.resolve(`uSceneDepthMap`).setValue(this.resolvedDepth),this.cameraComponent.camera.publishSceneDepthMap?.(this.resolvedDepth,n.renderVersion)}collectPasses(){let e=super.collectPasses(),t=this.hooks,n=this.app.graphicsDevice;if(!pn()||!er(n)||!t.sceneTexture)return e;this.eyePass??=new tr(n,t.sceneTexture);let r=e.indexOf(t.composePass);return e.splice(r<0?e.length:r,0,this.eyePass),e}reset(){this.eyePass?.destroy(),this.eyePass=null,this.resolvedDepth=null,super.reset()}},ed=class extends an{createRenderPass(){let e=this;return gu(e.app.graphicsDevice)?new _u(e.app,this,e.cameraComponent,e.options):super.createRenderPass()}get eyePass(){let e=this.renderPassCamera;return e instanceof _u?e.eyePass??void 0:void 0}get sceneTarget(){let e=this.renderPassCamera;return e?.sceneTexture&&{format:e.sceneTexture.format,samples:e.options?.samples??1}}get resolvedDepth(){let e=this.renderPassCamera;return e instanceof _u&&!!e.resolvedDepth&&!e.prePass}};function td(e,t=!0){return t?{bloom:e?.5:.45,bloomThreshold:e?.65:.8,sharpness:.2,grain:e?.022:.014,dither:!0}:{bloom:0,bloomThreshold:0,sharpness:0,grain:0,dither:!1}}var nd=()=>{let e=typeof location>`u`?null:new URLSearchParams(location.search).get(`bloom`),[t,n]=(e??``).split(`,`).map(Number);return e===null||!Number.isFinite(t)?void 0:{intensity:Math.max(0,t),threshold:Number.isFinite(n)?Math.max(0,n):void 0}},rd=()=>typeof location>`u`||new URLSearchParams(location.search).get(`finish`)!==`0`;function id(e){if(e.grain<=0&&!e.dither)return{declarations:``,end:``};let t=[`{`,`  vec3 finishG = pow(max(result, vec3(0.0)), vec3(1.0 / 2.2));`,`  vec2 finishPx = gl_FragCoord.xy;`];return e.grain>0&&t.push(`  vec2 finishSeed = finishPx + fract(uFinishTime * vec2(7.31, 3.17)) * vec2(311.7, 173.3);`,`  float finishN = finishHash(finishSeed) + finishHash(finishSeed + 57.3) - 1.0;`,`  float finishL = dot(finishG, vec3(0.299, 0.587, 0.114));`,`  finishG += finishN * ${e.grain.toFixed(4)} * mix(1.0, 0.3, smoothstep(0.25, 0.9, finishL)) * (0.35 + 0.65 * smoothstep(0.0, 0.08, finishL));`),e.dither&&t.push(`  finishG += (finishHash(finishPx * 1.37 + 11.0) + finishHash(finishPx * 0.71 + 3.0) - 1.0) / 255.0;`),t.push(`  result = pow(max(finishG, vec3(0.0)), vec3(2.2));`,`}`),{declarations:`
uniform float uFinishTime;
float finishHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`,end:t.join(`
`)}}var ad=new WeakSet;function od(e,t,n){let r=nd();t.bloom.intensity=r?.intensity??n.bloom,t.bloom.threshold=r?.threshold??n.bloomThreshold,t.rendering.sharpness=n.sharpness;let i=e.graphicsDevice,a=E(i);if(!a)return;let o=id(n);if(a.set(`composeDeclarationsPS`,lr+o.declarations),a.set(`composeMainEndPS`,ur+o.end),n.grain>0&&!ad.has(e)){ad.add(e);let t=i.scope.resolve(`uFinishTime`),n=0;e.on(`update`,e=>{n=(n+e)%1e3,t.setValue(n)})}}var sd={pictures:16,patience:240},cd=class{device;timer;times=[];waiting=[];asked=!1;open=!1;seen=0;constructor(e,t){this.device=e,this.timer=t}ask(){return this.timer?(this.asked=!0,this.times.length>=sd.pictures?[...this.times].sort((e,t)=>e-t)[this.times.length>>1]:this.seen>sd.patience?null:void 0):null}rest(){this.asked=!1,this.times=[],this.seen=0}begin(){let{gl:e,gpuProfiler:t}=this.device;if(!e||!this.timer||t?.enabled||(this.collect(e,this.timer),!this.asked||this.times.length+this.waiting.length>=sd.pictures))return;let n=e.createQuery();n&&(e.beginQuery(this.timer.TIME_ELAPSED_EXT,n),this.waiting.push(n),this.open=!0)}end(){this.asked&&this.seen++;let{gl:e,gpuProfiler:t}=this.device;t?.enabled?this.asked&&t.frameTime&&this.times.push(t.frameTime):this.open&&e.endQuery(this.timer.TIME_ELAPSED_EXT),this.open=!1}collect(e,t){if(!this.waiting.length)return;let n=e.getParameter(t.GPU_DISJOINT_EXT);for(;this.waiting.length&&(n||e.getQueryParameter(this.waiting[0],e.QUERY_RESULT_AVAILABLE));){let t=this.waiting.shift();!n&&this.asked&&this.times.push(e.getQueryParameter(t,e.QUERY_RESULT)/1e6),e.deleteQuery(t)}}},ld=new WeakMap;function ud(e){let t=ld.get(e);if(!t){let n=e.graphicsDevice;t=new cd(n,n.gl?.getExtension(`EXT_disjoint_timer_query_webgl2`)??null),e.on(`prerender`,t.begin,t),e.on(`postrender`,t.end,t),ld.set(e,t)}return t}var dd={maxPixelRatio:2,targetFps:60,steps:4,window:45,missAt:1.12,pacedMissAt:1.06,bigMissAt:1.6,keepAt:1.04,keepWindows:2,barMs:8e3,maxBarMs:12e4,fits:1.1,fitsAgain:.8,askAgainMs:1e4},fd=[240,165,144,120,100,90,75,60,50,30];function pd(e){let t=1e3/60;for(let n of fd)Math.abs(1e3/n-e)<Math.abs(t-e)&&(t=1e3/n);return t}var md=(e,t=dd)=>Math.max(1,Math.min(t.maxPixelRatio,e||1)),hd=class{maxRatio;rules;gauge;floor;level=0;samples=[];refreshMs;kept=0;clock=0;barredUntil=new Map;barMs;dropped=new Set;constructor(e,t=dd,n){this.maxRatio=e,this.rules=t,this.gauge=n,this.maxRatio=Math.max(1,e),this.floor=1/this.maxRatio,this.barMs=t.barMs}get scale(){return this.scaleAt(this.level)}scaleAt(e){return this.floor>=1?1:this.floor+(1-this.floor)*e/this.rules.steps}fits(e,t){let n=this.gauge?this.gauge.ask():null;if(n===void 0)return;let r=(this.scaleAt(e)/this.scale)**2;return n===null||n*r<=t*(this.dropped.has(e)?this.rules.fitsAgain:this.rules.fits)}get pixelRatio(){return this.scale*this.maxRatio}get room(){return{less:this.level>0,more:this.floor<1&&this.level<this.rules.steps}}get refresh(){return this.refreshMs}frame(e,t,n,r=!1){if(!(e>0)||e>250||(this.clock+=e,this.samples.push(e),this.samples.length<this.rules.window))return;let i=[...this.samples].sort((e,t)=>e-t),a=this.samples.reduce((e,t)=>e+t,0)/this.samples.length;this.samples=[];let o=pd(i[Math.floor(i.length*.1)]);if(this.refreshMs=Math.min(this.refreshMs??o,o),!t||this.floor>=1){this.kept=0,this.gauge?.rest();return}let s=n??Math.max(this.refreshMs,1e3/this.rules.targetFps),c=n?this.rules.pacedMissAt:this.rules.missAt,l=this.level;if(a>s*c&&this.level>0){let e=a>s*this.rules.bigMissAt?2:1;this.barredUntil.set(this.level,this.clock+this.barMs),this.dropped.add(this.level),this.barMs=Math.min(this.rules.maxBarMs,this.barMs*2),this.level=Math.max(0,this.level-e),this.kept=0}else if(a<s*this.rules.keepAt&&!r){this.kept++;let e=this.level+1;if(this.kept>=this.rules.keepWindows&&e<=this.rules.steps&&(this.barredUntil.get(e)??0)<=this.clock){let t=this.fits(e,s);if(t===void 0)return;t?this.level=e:this.barredUntil.set(e,this.clock+this.rules.askAgainMs),this.kept=0}}else this.kept=0;return this.kept||this.gauge?.rest(),this.level===l?void 0:this.scale}},gd=()=>typeof location>`u`||new URLSearchParams(location.search).get(`dynres`)!==`0`,_d={extinction:.5,ambientIntensity:.15},ef={trenches:{density:.006,heightFalloff:.09,anisotropy:.6,intensity:.9,maxDistance:140,steps:20,scale:.5},"spring-offensive":{density:.0055,heightFalloff:.08,anisotropy:.6,intensity:.9,maxDistance:150,steps:20,scale:.5},verdun:{density:.005,heightFalloff:.08,anisotropy:.55,intensity:.8,maxDistance:130,steps:20,scale:.5}},tf=e=>{let n=typeof location<`u`?new URLSearchParams(location.search).get(`shafts`):null;return n===`1`||n!==`0`&&!!e&&!!t(e).lightShafts};function nf(e,t){let n=e.patientShaders;e.patientShaders=!1;try{return t()}finally{e.patientShaders=n}}function rf(e){let t=st.generateLightingSource(e),n=st.generateAtlas(t);return t.destroy(),n}var af=new WeakSet;function of(e,t,n){if(!t.extParallelShaderCompile||!e.patientShaders||af.has(t))return;af.add(t);let r=n();rf(r).destroy(),r.destroy()}var sf={height:160,tile:300,speed:4,shadow:.16,opacity:.55},cf=()=>ui(`clouds`),lf=(e,t,n)=>t||n?0:Math.max(0,Math.min(1,e.sky.clouds));function uf(e=256,t=.6){let n=new Uint8Array(e*e*4),r=(e,t,n)=>{let r=Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453;return r-Math.floor(r)},i=(e,t,n)=>{let i=e*n,a=t*n,o=Math.floor(i),s=Math.floor(a),c=i-o,l=a-s,u=c*c*(3-2*c),d=l*l*(3-2*l),f=r(o,s,n),p=r(o+1,s,n),m=r(o,s+1,n),h=r(o+1,s+1,n);return f+(p-f)*u+(m-f)*d+(f-p-m+h)*u*d},a=1-t*.75;for(let t=0;t<e;t++)for(let r=0;r<e;r++){let o=r/e,s=t/e,c=i(o,s,4)*.5+i(o,s,8)*.25+i(o,s,16)*.15+i(o,s,32)*.1,l=Math.max(0,Math.min(1,(c-a)/.22));n.set([255,255,255,Math.round(l*255)],(t*e+r)*4)}return n}var df=class{texture;entity;material;shadow=new Float32Array(4);sun=new Float32Array(3);height;radius;constructor(e,t,n,r,i){this.texture=r,this.height=Math.min(sf.height,i*.5),this.radius=Math.sqrt(i*i-this.height*this.height)*.95;let a=e.graphicsDevice,o=this.material=new ut;o.useLighting=!1,o.useSkybox=!1,o.useFog=!1,o.diffuse=new ht(0,0,0),o.emissive=new ht().fromString(n.sky.cloud),o.emissiveIntensity=1.15,o.opacityMap=this.texture,o.opacityMapChannel=`a`,o.opacity=sf.opacity,o.opacityVertexColor=!0,o.opacityVertexColorChannel=`a`,o.blendType=2,o.depthWrite=!1,o.cull=0,o.update();let s=this.radius,c=sf.tile,l=[],u=[],d=[],f=[],p=[0,.35,.6,.8,1];l.push(0,0,0),u.push(0,0),d.push(1,1,1,1);for(let e=1;e<p.length;e++)for(let t=0;t<32;t++){let n=t/32*Math.PI*2,r=Math.cos(n)*p[e]*s,i=Math.sin(n)*p[e]*s;l.push(r,0,i),u.push(r/c,i/c),d.push(1,1,1,1-Math.max(0,Math.min(1,(p[e]-.5)/.5))**1.5)}for(let e=0;e<32;e++)f.push(0,1+e,1+(e+1)%32);for(let e=1;e<p.length-1;e++)for(let t=0;t<32;t++){let n=1+(e-1)*32+t,r=1+(e-1)*32+(t+1)%32;f.push(n,n+32,r+32,n,r+32,r)}let m=new ct(a);m.setPositions(l),m.setNormals(l.map((e,t)=>t%3==1?-1:0)),m.setUvs(0,u),m.setColors(d),m.setIndices(f),m.update(4),this.entity=new en(`cloud layer`);let h=new dt(m,o,this.entity);h.cull=!1,this.entity.addComponent(`render`,{meshInstances:[h],castShadows:!1,receiveShadows:!1}),t.addChild(this.entity)}update(e,t,n,r,i,a){let o=sf.tile,s=t.x*sf.speed*e%o,c=t.z*sf.speed*e%o,l=Math.round((n.x-s)/o)*o+s,u=Math.round((n.z-c)/o)*o+c;this.entity.setPosition(l,this.height,u),this.shadow[0]=(-l/o%1+1)%1,this.shadow[1]=(-u/o%1+1)%1,this.shadow[2]=1/o,this.shadow[3]=i?sf.shadow:0;let d=Math.max(.15,r.y);this.sun[0]=r.x/d,this.sun[1]=this.height,this.sun[2]=r.z/d,a.scope.resolve(`cloud_shadow`).setValue(this.shadow),a.scope.resolve(`cloud_sun`).setValue(this.sun)}},ff={color:`#a9bfe6`,intensity:1.2,range:19};function pf(e){let t=e.joint(`night lamps`,e.mapRoot);e.lampHaze=void 0;let n=e.look.nightVision??(e.map.hold&&ff);if(n&&(e.nightVision=e.joint(`night vision`,e.app.root),e.nightVision.addComponent(`light`,{type:`omni`,color:D(n.color),intensity:e.map.night?n.intensity:0,range:n.range,castShadows:!1})),e.flareRigs=Array.from({length:3},()=>{let n=e.joint(`flare light`,t);n.addComponent(`light`,{type:`omni`,color:D(`#eaf4d6`),intensity:0,range:70,castShadows:!1});let r=(n,r)=>{let i=e.joint(n,t);return i.addComponent(`render`,{type:`plane`,material:e.dustMaterial(r,!0),castShadows:!1,receiveShadows:!1}),i},i={light:n,core:r(`flare`,`#ffffff`),halo:r(`flare halo`,`#dcefc6`)};return i.light.enabled=i.core.enabled=i.halo.enabled=!1,i}),e.burstLights=Array.from({length:3},()=>{let n=e.joint(`burst light`,t);return n.addComponent(`light`,{type:`omni`,color:D(`#ffd9a0`),intensity:0,range:40,castShadows:!1,mask:3}),n.enabled=!1,{light:n,bornAt:-1e9,radius:0}}),e.craterGlows=Array.from({length:6},()=>{let n=e.joint(`crater embers`,t);return n.addComponent(`render`,{type:`plane`,material:e.dustMaterial(`#ff6a20`,!0),castShadows:!1,receiveShadows:!1}),n.enabled=!1,n}),!e.map.night)return;let r={brazier:[`#ff8a3a`,2],lantern:[`#ffc878`,.9],flag:[`#ffdca8`,.8]};for(let n of oe(e.map)){if(n.kind===`electric`)continue;let[i,a]=r[n.kind];e.joint(`${n.kind} light`,t,n.x,n.y+.25,n.z).addComponent(`light`,{type:`omni`,color:D(i),intensity:a,range:n.radius*1.35,castShadows:!1}),n.kind===`flag`&&(e.cube(`flag lamp`,n.x+.09,n.y,n.z,.1,.15,.1,`#000000`,!1,t).render.material=e.glowMaterial(`#ffd9a0`),e.cube(`flag lamp cap`,n.x+.09,n.y+.1,n.z,.13,.04,.13,`#2a2621`,!1,t))}let i=oe(e.map).filter(e=>e.kind!==`electric`);i.length&&(e.lampHaze={...e.billboards(`lamp haze`,t,i.length,`#ffae62`,.5,ms(e)),lamps:i});let a=m(C(e.map)),o=new ct(e.app.graphicsDevice);o.setPositions(a.positions),o.setNormals(a.normals),o.setColors(a.colors),o.setIndices(a.indices),o.update(4);let s=e.joint(`lane tape`,t),c=new dt(o,e.paintedMaterial(),s);c.castShadow=!1,s.addComponent(`render`,{meshInstances:[c],castShadows:!1})}function mf(e,t,n,r,i,a,o){let s=new ul(r),c=new ct(e.app.graphicsDevice),l=o??e.dustMaterial(i);l.opacity=a,l.opacityVertexColor=!0,l.opacityVertexColorChannel=`a`,l.update(),c.setPositions(s.positions),c.setUvs(0,s.uvs),c.setColors32(s.colors),c.setIndices(s.indices),c.update(4);let u=e.joint(t,n),d=new dt(c,l,u);return d.castShadow=!1,d.cull=!1,u.addComponent(`render`,{meshInstances:[d],castShadows:!1,receiveShadows:!1}),{buffer:s,mesh:c}}function hf(e,t){let n=e.camera.right,r=e.camera.up;return t.buffer.begin([n.x,n.y,n.z],[r.x,r.y,r.z]),t.buffer}function gf(e,t){t.buffer.end(),t.mesh.setPositions(t.buffer.positions),t.mesh.setColors32(t.buffer.colors),t.mesh.update(4,!1)}function _f(e){let t=e.look.atmosphere,n=e.joint(`atmosphere`,e.mapRoot),r=ie(e.map,t.fieldWidth),i=b(e.map),a=ue(re(e.map)),o=new ct(e.app.graphicsDevice);o.setPositions(a.positions),o.setNormals(a.normals),o.setColors(a.colors),o.setIndices(a.indices),o.update(4);let s=e.joint(`cloth on wire`,n),c=new dt(o,e.paintedMaterial(),s);c.castShadow=!1,s.addComponent(`render`,{meshInstances:[c],castShadows:!1}),e.atmosphere={root:n,banks:r,sites:i,fieldMist:e.billboards(`field mist`,n,r.filter(e=>!e.trench).length||1,`#bcc1c3`,t.fieldMist),trenchMist:e.billboards(`trench mist`,n,r.filter(e=>e.trench).length||1,`#b4b9bb`,t.trenchMist),brazierSmoke:e.billboards(`brazier smoke`,n,Math.max(1,i.length*6),`#9c9d99`,.22),craterSmoke:e.billboards(`smouldering craters`,n,30,`#5e5a55`,.34),smoulders:Array.from({length:6},()=>({at:null,bornAt:-1e9})),cloth:a,clothMesh:o},n.enabled=e.quality!==`low`}function ep(e,t,n){let r=e.atmosphere;if(!r?.root.enabled)return;let i=e.drawTick(t,n)+1,a=i/30,o=e.camera.getPosition(),s=ee(e.map).depth+30,c=e.look.atmosphere.fieldWidth??64,l=e.wind,u=a*ge(l.strength)*.25,d=(e,t)=>((e+t/2)%t+t)%t-t/2,f=e.beginBillboards(r.fieldMist),p=e.beginBillboards(r.trenchMist);r.banks.forEach((t,n)=>{let r=t.x,i=t.z,m=t.y;if(t.trench){let e=Math.sin(a*.2+n)*1.2;r+=l.dir.x*e,i+=l.dir.z*e}else{let n=u*(t.drift/.4);r=d(t.x+l.dir.x*n,c),i=d(t.z+l.dir.z*n,s),m+=y(r,i,e.map)-y(t.x,t.z,e.map)}Math.hypot(r-o.x,m-o.y,i-o.z)>7&&(t.trench?p:f).add(r,m,i,t.w,t.h,n*23%9-4)}),e.endBillboards(r.fieldMist),e.endBillboards(r.trenchMist);let m=e.beginBillboards(r.brazierSmoke);r.sites.forEach((t,n)=>{let r=_(t.x,t.z,e.map)+.6;for(let e=0;e<6;e++){let i=(a*.09+e/6+n*.37)%1,o=.5+i*1.9,s=i*on(l,a,t.x,t.z)*1.6,c=Math.sin(a*.7+e)*.15;m.add(t.x+l.dir.x*s-l.dir.z*c,r+i*6.5,t.z+l.dir.z*s+l.dir.x*c+Math.sin(e*2.3+n)*.2,o,o*1.2,e*41+n*17)}}),e.endBillboards(r.brazierSmoke);let h=e.beginBillboards(r.craterSmoke);for(let e of r.smoulders){let t=Math.max(0,1-(i-e.bornAt)/30/25);if(!(!e.at||t<=0))for(let n=0;n<5;n++){let r=(a*.07+n/5)%1,i=.9+r*3.4,o=r*on(l,a,e.at.x,e.at.z)*2.4;h.add(e.at.x+l.dir.x*o,e.at.y+.3+r*7,e.at.z+l.dir.z*o+Math.sin(n*1.9)*.4,i,i*1.15,n*53,t)}}e.endBillboards(r.craterSmoke),r.cloth.update(a,l),r.clothMesh.setPositions(r.cloth.positions),r.clothMesh.setNormals(r.cloth.normals),r.clothMesh.update(4,!1)}function tp(e,t,n){let r=e.camera.getPosition(),i=e.drawTick(t,n)+1;e.nightVision?.setPosition(r.x,r.y+1.4,r.z);let a=t.flares.flares.map(e=>({at:ne(e,i),strength:me(e,i)})).filter(e=>!!e.at).sort((e,t)=>Math.hypot(e.at.x-r.x,e.at.z-r.z)-Math.hypot(t.at.x-r.x,t.at.z-r.z));if(e.flareRigs.forEach((t,n)=>{let r=a[n];if(t.light.enabled=t.core.enabled=t.halo.enabled=!!r,!r)return;let{at:i,strength:o}=r;t.light.setPosition(i.x,i.y,i.z),t.light.light.intensity=9*o*(e.map.hold?cp.flare:e.look.flare??1),t.light.light.range=Math.hypot(i.y,te.radius)+6;for(let[n,r,a]of[[t.core,2.2,1],[t.halo,15,.3]])n.setPosition(i.x,i.y,i.z),e.faceCamera(n),n.setLocalScale(r,1,r),n.render.meshInstances[0].setParameter(`material_opacity`,a*o)}),e.lampHaze){let t=e.beginBillboards(e.lampHaze);for(let[n,r]of e.lampHaze.lamps.entries()){let e=r.kind===`brazier`,a=1+(Math.sin(i*.31+n*2.1)+Math.sin(i*.13+n))*(e?.09:.02),o=(e?3.4:1.5)*a;t.add(r.x,r.y+(e?.35:0),r.z,o,o,0,e?.75:.6)}e.endBillboards(e.lampHaze)}for(let t of e.burstLights){let e=i-t.bornAt;t.light.enabled=e>=0&&e<fe.burstTicks,t.light.enabled&&(t.light.light.intensity=16*(1-e/fe.burstTicks)**2)}e.craterGlows.forEach((t,n)=>{let r=e.atmosphere?.smoulders[n],a=r?.at?(i-r.bornAt)/30:1/0;t.enabled=a<20,!r?.at||a>=20||(t.setPosition(r.at.x,r.at.y+.25,r.at.z),e.faceCamera(t),t.setLocalScale(2.4,1,1.2),t.render.meshInstances[0].setParameter(`material_opacity`,.55*(1-a/20)*(.85+.15*Math.sin(i*.4+n))))})}function np(e,t,n){let r=e.backdrop;if(!r?.life.enabled)return;let i=e.drawTick(t,n)+1,a=i/30,{balloons:o,smoke:s}=f(e.map);r.balloons.forEach((e,t)=>{let n=o[t];e.setPosition(n.x,n.y+Math.sin(a*.31+t*2)*1.4,n.z),e.setEulerAngles(Math.sin(a*.23+t)*2,n.yaw*180/Math.PI+Math.sin(a*.07+t)*6,0)});let c=e.beginBillboards(r.smoke),l=.45+1.3*e.wind.strength;for(let t of s){let n=u(e.map,t.x,t.z);for(let r=0;r<12;r++){let i=(a*.035+r/12)%1,o=(4+i*16)*t.scale,s=i**1.4*16*t.scale*l;c.add(t.x+s*e.wind.dir.x,n+i*40*t.scale,t.z+s*e.wind.dir.z+Math.sin(r*2.1)*2,o,o*1.1,r*37)}}e.endBillboards(r.smoke);let m=p(e.map,t.tick-45,t.tick+1);r.flashes.forEach((t,n)=>{let r=m[m.length-1-n],a=r?(i-r.tick)/30:1/0;if(t.glow.enabled=a<.35,t.plume.enabled=a<1.5,!r)return;let o=Math.max(0,1-a/.35);t.glow.setPosition(r.x,r.y+2,r.z),e.faceCamera(t.glow),t.glow.setLocalScale(6+a*20,1,6+a*20),t.glow.render.meshInstances[0].setParameter(`material_opacity`,o),t.plume.setPosition(r.x,r.y+3+a*5,r.z),e.faceCamera(t.plume,n*50),t.plume.setLocalScale(5+a*9,1,6+a*10),t.plume.render.meshInstances[0].setParameter(`material_opacity`,.55*Math.max(0,1-a/1.5))});let g=h(t.tick-210,t.tick+1);r.flares.forEach((t,n)=>{let r=g[g.length-1-n],a=r&&d(r,i);if(t.glow.enabled=!!a?.burning,!a?.burning)return;t.glow.setPosition(a.x,a.y,a.z),e.faceCamera(t.glow);let o=.8+.2*Math.sin(i*1.7+n);t.glow.setLocalScale(2.6*o,1,2.6*o),t.glow.render.meshInstances[0].setParameter(`material_opacity`,o)})}function rp(e){v(e.applyLookSteps())}function*ip(e){ap(e),yield*op(e)}function ap(e){let n=e.look,r=!t(e.map).testRange;e.app.scene.ambientLight=D(n.sky.horizon),e.app.scene.exposure=n.exposure,e.app.scene.fog.type=`linear`,e.app.scene.fog.color=D(n.sky.horizon),e.app.scene.fog.start=n.fog.start,e.app.scene.fog.end=n.fog.end;let i=e.camera.camera;i.clearColor=D(n.sky.horizon),i.farClip=n.farClip??(r?210:180);let a=e.sun.light;a.color=D(n.sun.color),a.intensity=n.sun.intensity,a.shadowIntensity=n.sun.shadowStrength,a.castShadows=n.sun.shadowStrength>0&&M(`shadows`),e.sun.setEulerAngles(90-n.sun.elevation,n.sun.azimuth,0)}function*op(e,t){let n=e.look,r=e.app.scene.skybox,i=e.app.scene.envAtlas;e.skyBake?.return(void 0),e.skyBake=void 0,yield*e.buildSkySteps(void 0,32,t),e.skyBakedSun={elevation:n.sun.elevation,azimuth:n.sun.azimuth},r&&r!==e.app.scene.skybox&&r.destroy(),i&&i!==e.app.scene.envAtlas&&i.destroy()}function sp(e,t,n){let r=e.matchLightTime??(e.drawTick(t,n)+1)/30,a=e.look;if(!a.sunPath&&!e.raining&&!a.fogLift)return;let o=hc(c(e.map),r,e.raining?a:void 0,e.raining?at(r):1),s=e.sun.light;(a.sunPath||e.raining)&&(e.sun.setEulerAngles(90-o.elevation,o.azimuth,0),s.intensity=o.intensity,s.color=e.sunColor.set(o.color[0],o.color[1],o.color[2]),s.shadowIntensity=o.shadowStrength);let l=a.fogLift,u=t.mission?.fog,d=t.players[t.localPlayerId]?.aloft&&t.players[t.localPlayerId],f=e.filmCamera??(d||void 0),p=f&&!e.map.sky?f.y-_(f.x,f.z,e.map):void 0,m=!l||e.reviewCamera&&e.matchLightTime===void 0?1:_c(l,u?i(u,e.drawTick(t,n),l.seconds):r,p);if(e.app.scene.fog.start=l?l.start+(o.fogStart-l.start)*m:o.fogStart,e.app.scene.fog.end=l?l.end+(o.fogEnd-l.end)*m:o.fogEnd,!a.sunPath)return;let h=e.skyBakedSun??={elevation:a.sun.elevation,azimuth:a.sun.azimuth};if(!e.skyBake&&Math.hypot(o.elevation-h.elevation,o.azimuth-h.azimuth)>=3){e.skyBakedSun={elevation:o.elevation,azimuth:o.azimuth};let t=e.sun.up;e.skyBake=e.rebakeSkyWork([t.x,t.y,t.z])}e.skyBake&&e.skyBake.next().done&&(e.skyBake=void 0)}var cp={sun:.05,sky:.09,fog:.07,flare:.36,moon:[.55,.68,1],settle:1.6};function lp(e,t,n,r){let i=t.hold?_e(t,e.drawTick(t,n)):0;e.dusk=Math.abs(i-e.dusk)<.002?i:e.dusk+(i-e.dusk)*(1-Math.exp(-r/cp.settle));let a=e.dusk;if(!a&&!e.duskShown)return;e.duskShown=a>0;let o=e.look,s=e.app.scene,c=e.sun.light,l=!!o.sunPath||e.raining,u=(e,t)=>e+(e*t-e)*a;c.intensity=u(l?c.intensity:o.sun.intensity,cp.sun),l||(c.color=e.sunColor.copy(D(o.sun.color)));let d=c.color,[f,p,m]=cp.moon;c.color=e.sunColor.set(d.r+(f-d.r)*a,d.g+(p-d.g)*a,d.b+(m-d.b)*a),s.skyboxIntensity=u(dp,cp.sky);let h=D(o.sky.horizon),g=u(1,cp.fog);s.fog.color=e.fogColor.set(h.r*g*(1-.4*a),h.g*g*(1-.2*a),h.b*g),e.camera.camera.clearColor=e.fogColor,s.ambientLight=e.fogColor,e.nightVision&&(e.nightVision.light.intensity=ff.intensity*a)}function*up(e,t){let n=r.begin(),i=e.app.scene.skybox,a=e.app.scene.envAtlas;yield*e.buildSkySteps(t,8),i&&i!==e.app.scene.skybox&&i.destroy(),a&&a!==e.app.scene.envAtlas&&a.destroy(),r.end(`skyRebake`,n)}var dp=1.6,fp=e=>[{size:256,scale:1/dp},{size:64,scale:e.ambient/dp}];function pp(e,t){let{x:n,y:r,z:i}=e.sun.up;return t.make({type:`sky`,look:e.look,sun:[n,r,i],scales:fp(e.look)})}function*mp(e,t,n=32,r){let i=e.sun.up,a=t??[i.x,i.y,i.z],o=e.app.graphicsDevice,s=(e,t,n)=>new T(o,{name:e,cubemap:!0,width:t,height:t,format:20,mipmaps:!0,addressU:1,addressV:1,levels:[n]});of(e,o,()=>s(`blank sky lighting`,4,Array.from({length:6},()=>new Uint8Array(64)))),yield;let c;r&&(yield r.then(e=>c=e)),c??=[];for(let{size:t,scale:r}of fp(e.look).slice(c.length))c.push(yield*ll(e.look,a,t,r,n));let[l,u]=c;e.app.scene.skybox=s(`generated sky`,256,l),e.dusk||(e.app.scene.skyboxIntensity=dp);let d=s(`generated sky lighting`,64,u);e.app.scene.envAtlas=function(e,t){return nf(e,()=>rf(t))}(e,d),d.destroy()}function hp(e){let t=e.app.graphicsDevice,n=e.look;ci(t,{gradeOn:!e.frame,curve:e.toneCurve,grade:{brightness:n.grade.brightness,contrast:n.grade.contrast,saturation:n.grade.saturation,tint:g(n.grade.tint)},vignette:n.vignette,viewport:[t.width,t.height]});let r=e.app.scene.fog,i=rt.strength;t.scope.resolve(`wearPrint`).setValue(i),_r(t,{inks:i>0?tt(e.map):void 0,strength:i,compose:!!e.frame,settled:!!e.frame?.taa.enabled,fog:{start:r.start,end:r.end},camera:e.camera.camera,sun:e.map.fort?void 0:e.sun.up})}function gp(e){return cf()?lf(e.look??c(e.map),le(e.map),!!e.map.sky):0}function _p(e){if(!e.cloudMap){let t=e.app.graphicsDevice;e.cloudMap=function(e,t){let n=new T(e,{name:`cloud layer`,width:256,height:256,format:7,mipmaps:!0,addressU:0,addressV:0,minFilter:5,magFilter:1});return n.lock().set(uf(256,t)),n.unlock(),n}(t,e.cloudCover()),t.scope.resolve(`cloud_shadow`).setValue(new Float32Array(4)),t.scope.resolve(`cloud_sun`).setValue(new Float32Array(3))}return e.cloudMap}function em(e){return e.cloudLayer||(e.cloudLayer=new df(e.app,e.app.root,e.look,e.cloudTexture(),e.look.farClip??(t(e.map).testRange?180:210)),e.cloudLayer.entity.enabled=e.cloudCover()>0),e.cloudLayer}function tm(e){let t=e.clouds(),n=e.wind,r=e.camera?.getPosition();if(!r)return;let i=.5+n.strength;t.update(e.simSeconds*i,n.dir,r,e.sun.up,t.entity.enabled&&e.quality!==`low`,e.app.graphicsDevice)}function nm(e){let t=e.look;e.fogLook!==t&&(e.fogLook=t,e.fogSettings=ta(t,le(e.map)));let n=e.sun.up;ca(e.app.graphicsDevice,e.camera.camera,e.fogSettings,[n.x,n.y,n.z],g(t.sky.glow).map(t=>t**2.2*(1-.97*e.dusk)))}function rm(e,t){let n=os(e.quality);t.setParameter(`earthDiffuseFar`,n),t.setParameter(`earthNormalFar`,n);let r=s(e.look??{},e.quality);t.setParameter(`turfGreen`,r.green),t.setParameter(`turfStraw`,r.straw),t.setParameter(`settStone`,r.setts),t.setParameter(`groundLayers`,r.layers)}function im(e,t){e.quality=t;for(let[t,n]of e.materials)t.startsWith(`surface-mud-`)&&e.setEarthDetailRange(n);e.backdrop&&(e.backdrop.life.enabled=t!==`low`&&!e.eased),e.atmosphere&&(e.atmosphere.root.enabled=t!==`low`&&!e.eased),e.rainView?.setQuality(t),e.heatView?.setQuality(t);let n=lc(t,e.eased),r=e.sun.light,i=e.look;r.numCascades=di(`cascades`,n.cascades,1,3),M(`shadows`)||(r.castShadows=!1),r.cascadeDistribution=.6,r.shadowDistance=n.shadowDistance,r.shadowResolution=di(`shadowres`,n.shadowResolution,256,4096);let a=n.postProcessing&&M(`pcfnear`),o=di(`pcf`,t===`high`||a?5:3,1,5);a&&cn(e.app.graphicsDevice,t===`high`||fi(`pcf`)),r.shadowType=o>=5?4:o>=3?0:5;let s=t===`high`&&gd()&&typeof window<`u`?md(window.devicePixelRatio):1,c=di(`pixels`,0,10,300);if(e.dynamicResolution=s>1&&!c?new hd(s,void 0,ud(e.app)):void 0,e.setPixelRatio(c?c/100:e.dynamicResolution?.pixelRatio??n.pixelRatio??1),function(e,t){let n=Math.max(1,Math.min(t,e.maxSamples));e.samples!==n&&(e.samples=n,e._defaultFramebufferChanged=!0)}(hs(e.app),n.postProcessing&&!fi(`canvasmsaa`)?1:4),!n.postProcessing){e.frame?.destroy(),e.frame=void 0,e.camera.camera.toneMapping=5;return}let l=e.frame??=new ed(e.app,e.camera.camera);l.rendering.toneMapping=5,function(e){let t=E(e),n=ii(t?.get(`composeGradingPS`)??``);n&&t.set(`composeGradingPS`,n)}(e.app.graphicsDevice);let u=typeof location<`u`&&new URLSearchParams(location.search).get(`taa`)!==`0`&&!fi(`msaa`);l.taa.enabled=u,l.taa.jitter=du.jitter,l.rendering.samples=u?1:di(`msaa`,n.samples,1,4),l.grading.enabled=!0,l.grading.brightness=1+i.grade.brightness,l.grading.contrast=i.grade.contrast,l.grading.saturation=i.grade.saturation,l.grading.tint=D(i.grade.tint),l.vignette.intensity=i.vignette,l.vignette.inner=.55,l.vignette.outer=1.35,l.vignette.curvature=.6;let d=n.ssao&&M(`ssao`);l.ssao.type=d?rn:ft,n.ssao&&d&&(l.ssao.intensity=.45,l.ssao.radius=1.4,l.ssao.power=4,l.ssao.samples=n.ssao.samples,l.ssao.scale=function(e){let t=li(),n=Number(t?.get(`ssaoscale`));return n>0&&n<=1?n:t?.get(`visuals`)===`0`?1:e}(n.ssao.scale),l.ssao.blurEnabled=!0);let f=td(le(e.map),rd());od(e.app,l,f),u&&f.sharpness>0&&(l.rendering.sharpness=Math.min(1,f.sharpness+du.extraSharpness));let p=t===`high`&&!e.raining?function(e,t){if(t&&!le(e))return ef[e.id]}(e.map,tf(e.map)):void 0;if(l.volumetricFog.enabled=!!p,p){let t=l.volumetricFog;t.light=e.sun.light,t.tint=D(i.sky.horizon),t.ambientColor=D(i.sky.horizon),t.ambientIntensity=_d.ambientIntensity,t.extinction=_d.extinction,t.heightBase=0,Object.assign(t,{density:p.density,heightFalloff:p.heightFalloff,anisotropy:p.anisotropy,intensity:p.intensity,maxDistance:p.maxDistance,steps:p.steps,scale:p.scale})}l.update()}function am(e,t,n,r,i=!1){if(e.dynamicResolution?.frame(t,n,r,i)===void 0)return;let a=()=>e.dynamicResolution&&e.setPixelRatio(e.dynamicResolution.pixelRatio);e.quiet?e.quiet.later(a):a()}function om(e,t,n){let r=e.frame?.eyePass;r&&n&&(r.elapsed+=Math.min(t,250)/1e3)}function sm(e,t){let n=e.app.graphicsDevice;n.maxPixelRatio!==t&&(n.maxPixelRatio=t,e.app.resizeCanvas())}function cm(e,t,n,i,a){if(!e.app.graphicsDevice||!e.skyLifeOn)return;let o=r.begin(),s=e.skyLife();if(s.root.enabled=!a,!a){let r=e.skyLifeSoldiers;r.length=0;for(let e of t.players)e.hp>0&&r.push(e);let a=e.camera.getPosition(),o=e.drawTick(t,n)+1;s.draw(i,e.skyLifeTime??o/30,{x:a.x,y:a.y,z:a.z},r,ic(e.eyePlane?void 0:t.mission?.planes,o-1,rc(t.strafes,o,t.map,e.strafePlanes)))}r.end(`skyLife`,o),r.gauge(`skyLife`,s.stats.boxes)}var lm=e=>{let t=Math.sin(e*12.9898+2.333)*43758.5453;return t-Math.floor(t)},um=e=>!!e.fort,dm=180,fm=240,pm=360,mm=40,hm=40,gm=36,_m=30,eh=(e,t)=>{let n=lm(e)*Math.PI*2,r=8+lm(t)*26;return{x:Math.cos(n)*(pe.x1+r),z:Math.sin(n)*(pe.z1+r)}};function th(e,t,n=0){let r=[],i=mm;for(let a=0;i<=Math.min(t,n-_m);a++)i>=e&&r.push({tick:i,...eh(a*4.3+.5,a*6.1+.5),strength:.5+lm(a*2.9+.5)*.5}),i+=hm+Math.floor(lm(a*3.7+.5)*gm);let a=Math.max(0,n);i=dm;for(let n=0;i+a<=t;n++)i+a>=e&&r.push({tick:i+a,...eh(n*3.1,n*5.7),strength:.35+lm(n*7.3)*.65}),i+=fm+Math.floor(lm(n*1.9)*pm);return r}function nh(e,t,n=0){let r=0;for(let i of th(e-60,e,n)){let n=e-i.tick,a=1/(1+Math.hypot(i.x-t.x,i.z-t.z)/90);r=Math.max(r,i.strength*a*Math.exp(-n/9))}return r}var rh=S.roof,ih=rh-1.7,G=.625,ah=4,oh=.95*x.rise/G,sh=[[10,-7.5,3.6],[15.5,5,3.1],[30.5,-4.5,3.4],[31.5,11.5,3.8],[20.5,15,3.2],[13,-19,3.5],[24.5,-24.5,3.4],[41,1,3.3],[40.5,-19,3.7],[44,18.5,3.4]].flatMap(([e,t,n])=>[{x:e,z:t,radius:n},{x:-e,z:t,radius:n}]);function ch(e,t){let n=0;for(let r of sh){let i=r.radius-Math.hypot(e-r.x,t-r.z);i>0&&(n=Math.max(n,Math.min(ah*x.rise,i*oh)))}return n}var lh=(e,t)=>Math.round(ch((e+.5)*G,(t+.5)*G)/x.rise),uh=(e,t)=>rh-x.rise*lh(Math.floor(e/G),Math.floor(t/G)),K=e=>[e,{...e,id:`${e.id}-west`,x:-e.x}],q=(e,t,n,r,i,a,o,s={})=>({id:`fort-${e}`,x:t,z:n,w:r,d:i,h:a,baseY:rh,kind:o,...s}),dh=[...K(q(`dome`,24.2,-2.6,3.4,3.4,1.1,`bunker`)),...K(q(`dome-cap`,24.2,-2.6,2.2,2.2,1.5,`bunker`)),...K(q(`post`,17.5,-1.6,.7,2.6,1,`sandbag`)),...K(q(`post-south`,24,6.2,2.6,.7,1,`sandbag`)),...K(q(`post-forward`,7.5,3.6,.7,3,1,`sandbag`)),...K(q(`block`,38.5,-9,1.6,2.4,1.35,`bunker`)),...K(q(`block-south`,37.5,6.5,2.2,1.4,1.2,`bunker`)),...K(q(`block-north`,6,-14.5,2.4,1.5,1.25,`bunker`)),...K(q(`block-far`,30,23,1.7,2.3,1.3,`bunker`)),...K(q(`post-far`,17,23.5,.7,3,1,`sandbag`)),...K(q(`post-north`,32,-20.5,.7,3,1,`sandbag`)),q(`block-middle`,0,-3,2.6,3.4,1.7,`bunker`),q(`post-middle`,0,7.5,3,.7,1,`sandbag`)],fh=Math.round(S.gallery/x.rise),ph=Math.round((S.roof-S.gallery)/x.rise),{cistern:J,gallery:Y,roof:mh}=S,X=[{id:`rear`,name:`Rear entry`,x0:-57,x1:-42,z0:-7,z1:7,y:Y},{id:`barracks`,name:`Barracks`,x0:-37,x1:-22,z0:-7,z1:7,y:Y,vault:!0},{id:`west-stores`,name:`West stores`,x0:-35,x1:-24,z0:-22,z1:-12,y:Y},{id:`central`,name:`Central casemate`,x0:-8,x1:8,z0:-7,z1:7,y:Y,vault:!0},{id:`east-stores`,name:`East stores`,x0:24,x1:35,z0:-22,z1:-12,y:Y},{id:`casemate`,name:`East casemate`,x0:22,x1:37,z0:-7,z1:7,y:Y,vault:!0},{id:`breach`,name:`Breached entry`,x0:42,x1:57,z0:-7,z1:7,y:Y}],Z=[{id:`cistern`,name:`Cistern`,x0:-8,x1:8,z0:-7,z1:7,y:J,vault:!0},{id:`powder`,name:`Powder store`,x0:-7,x1:7,z0:16,z1:27,y:J}],Q={x0:-8,x1:8,z0:14,z1:25},hh={z:19,width:3.5},gh={x:0,width:3.6},_h=[[-25,-19],[-18,-19],[-18,-16],[18,-16],[18,-19],[25,-19]],eg={x0:-7.7,x1:6.35,z0:-6.7,z1:4.9},tg=(e,t,n,r,i,a,o,s)=>{let c=n+r*o*x.run,l=Math.min(n,c),u=Math.max(n,c);return{id:e,axis:t,dir:r,foot:n,base:a,steps:o,...t===`x`?{x0:l,x1:u,z0:i[0],z1:i[1]}:{x0:i[0],x1:i[1],z0:l,z1:u},...s?{rubble:s}:{}}},ng=(e,t,n,r)=>tg(e,`x`,t,n,r,J,fh),rg=(e,t,n,r,i,a)=>tg(e,t,n,r,i,Y,ph,a),ig=[ng(`low-west`,-10.125,-1,[-4.4,-2.2]),ng(`low-east`,10.125,1,[2.2,4.4])],ag=[rg(`rear`,`x`,-55.2,1,[4.6,6.8]),rg(`breach`,`x`,55.2,-1,[4.6,6.8]),rg(`west-stores`,`x`,-25.5,-1,[-14.4,-12.2],!0),rg(`east-stores`,`x`,25.5,1,[-14.4,-12.2],!0),rg(`service`,`z`,-17.75,-1,[-1.1,1.1]),rg(`yard-west`,`x`,-1.1,-1,[22.6,24.8]),rg(`yard-east`,`x`,1.1,1,[22.6,24.8])],og=[...ig,...ag],sg=[{x0:-19,x1:-17,z0:-4.4,z1:-2},{x0:17,x1:19,z0:2,z1:4.4}],cg=[{x0:-10.125,x1:-7.8,z0:-4.4,z1:-2.2},{x0:7.8,x1:10.125,z0:2.2,z1:4.4},{x0:-1.8,x1:1.8,z0:6.8,z1:16.2}],lg=[{points:[[-43,0],[-36,0]],width:4},{points:[[-23,0],[-17,0],[-17,3],[-7,3]],width:4},{points:[[7,-3],[17,-3],[17,0],[23,0]],width:4},{points:[[36,0],[43,0]],width:4},{points:[[-52,-6],[-52,-11],[-48,-11],[-48,-17],[-32,-17]],width:3.5},{points:[[52,-6],[52,-11],[48,-11],[48,-17],[32,-17]],width:3.5},{points:_h,width:3.5},{points:[[0,-16],[0,-6]],width:3.6},{points:[[gh.x,6],[gh.x,Q.z0+1]],width:gh.width},{points:[[-29,6],[-29,hh.z],[Q.x0+1,hh.z]],width:hh.width},{points:[[29,6],[29,hh.z],[Q.x1-1,hh.z]],width:hh.width}],ug=[...lg.flatMap(({points:e,width:t})=>e.slice(1).map(([n,r],i)=>{let[a,o]=e[i],s=t/2;return{x0:Math.min(n,a)-s,x1:Math.max(n,a)+s,z0:Math.min(r,o)-s,z1:Math.max(r,o)+s}})),...sg],dg=e=>({x:(e.x0+e.x1)/2,z:(e.z0+e.z1)/2}),fg={spring:2.85,crown:4.25,segments:12},pg=e=>fg.spring+(fg.crown-fg.spring)*Math.sin(e*Math.PI),mg=[...X,...Z].filter(e=>e.vault).flatMap(e=>Array.from({length:fg.segments},(t,n)=>{let r=(e.z1-e.z0)/fg.segments,i=pg((n+.5)/fg.segments);return w(`fort-vault-${e.id}-${n}`,{...e,z0:e.z0+n*r,z1:e.z0+(n+1)*r},e.y+i,4.45-i)})),hg=[...X,...ug,...ig,...ag,Q],gg=[...Z,...cg,...ig],_g=(e,t,n)=>(r,i)=>w(`${e}-${i}`,r,t,n-t),e_=X.filter(e=>e.vault),t_=ag.map(e=>({...e})),n_=[...he([...ug,...ig,...X.filter(e=>!e.vault)],[...e_,Q,...t_]).map(_g(`fort-roof`,Y+2.85,Y+4.25)),...he([...cg,...Z.filter(e=>!e.vault)],Z.filter(e=>e.vault)).map(_g(`fort-roof-low`,J+2.75,Y-.2))],r_=e=>({...e,walkable:!0}),i_=he([...X,...ug,Q,...ag],ig).map(_g(`fort-floor`,Y-.2,Y)).map(r_),a_=[...se(hg,`fort-wall`,Y,4.25),...se(gg,`fort-low-wall`,J,Y-.2)],o_=og.flatMap(e=>Array.from({length:e.steps},(t,n)=>{let r=e.foot+e.dir*n*x.run,i=r+e.dir*x.run,a={[`${e.axis}0`]:Math.min(r,i),[`${e.axis}1`]:Math.max(r,i)};return r_(w(`fort-stair-${e.id}-${n}`,{...e,...a},e.base,x.rise*(n+1)))})),s_=[w(`fort-walkway-south`,{x0:-8,x1:8,z0:eg.z1,z1:7},J,.18),w(`fort-walkway-east`,{x0:eg.x1,x1:8,z0:-7,z1:eg.z1},J,.18)].map(r_),$=(e,t,n,r,i,a,o,s=Y)=>({id:`fort-${e}`,x:t,z:n,w:r,d:i,h:a,baseY:s,kind:`wood`,maxHp:64,...o?{architecture:{building:`fort`,part:`detail`,level:0,feature:o}}:{farmProp:e.startsWith(`barrel`)?`barrels`:`crate`}}),c_=[...[-34,-31.5,-26,-23.8].flatMap((e,t)=>[-5.75,5.75].map((n,r)=>$(`bunk-${t}-${r}`,e,n,2,1.1,.85,`bed`))),$(`bench`,-28.5,-4.9,2.4,1,1,`workbench`),$(`barrel-stores-west`,-30,-20.65,1.55,.9,1),$(`crate-stores-east`,31,-20.65,1.6,1.2,1.03),$(`crate-casemate-north`,32,-5.6,2.4,1.25,1.15),$(`bench-casemate`,24,5.7,2,1.1,.95,`workbench`),$(`barrel-casemate`,34,4.8,1.65,1,.95),$(`crate-yard-west`,-5.8,20.2,2.4,1.4,1.15),$(`crate-yard-east`,4.7,16.2,2.1,1.15,.9),...[-5.6,5.6].flatMap((e,t)=>[-5.6,5.6].map((n,r)=>$(`cot-${t}-${r}`,e,n,2,1.1,.85,`bed`))),$(`table-central`,0,1.6,2.4,1,.95,`workbench`),$(`table-central-north`,0,-1.6,2.4,1,.95,`workbench`),$(`crate-powder-west`,-4.4,19,1.6,1.2,1.05,void 0,J),$(`crate-powder-east`,4.4,19,1.6,1.2,1.05,void 0,J),$(`barrel-powder`,-5.6,25.6,1.55,.9,1,void 0,J),{id:`fort-cistern-barricade`,x:-.8,z:1.45,w:2.8,d:.48,h:1.02,kind:`wood`,maxHp:76,architecture:{building:`fort`,part:`detail`,level:0,feature:`barricade`}},{id:`fort-cistern-barricade-east`,x:.8,z:-1.45,w:2.8,d:.48,h:1.02,kind:`wood`,maxHp:76,architecture:{building:`fort`,part:`detail`,level:0,feature:`barricade`}},$(`crate-cistern-south`,-2.6,-5.6,1.6,1,1.05,void 0,J),{...$(`crate-cistern-north`,2.6,5.6,1.6,1,1.05),baseY:.18}],l_=[{x:-5.6,z:-2.4},{x:5.6,z:2.4}].map(({x:e,z:t},n)=>{let r=Z.find(e=>e.id===`cistern`),i=pg((t-r.z0)/(r.z1-r.z0));return w(`fort-pier-${n}`,{x0:e-.5,x1:e+.5,z0:t-.5,z1:t+.5},0,i+.1)}),u_=[{id:`A`,name:`Observation dome`,x:-20,z:1,y:mh},{id:`B`,name:`Gun turret`,x:20,z:1,y:mh},{id:`C`,name:`Barracks`,x:-29.5,z:0,y:Y,home:`blue`},{id:`D`,name:`East casemate`,x:29.5,z:0,y:Y,home:`red`},{id:`E`,name:`Cistern`,x:0,z:0,y:J,draw:25}],d_=(e,t,n=1.5,r=[])=>{let i=(e,t)=>{let r=Math.max(1,Math.floor((t-e-1.6)/n+1e-6)+1);return Array.from({length:r},(i,a)=>(e+t)/2+(a-(r-1)/2)*n)};return i(e.x0,e.x1).flatMap(n=>i(e.z0,e.z1).flatMap(e=>r.some(t=>n>t.x0-.5&&n<t.x1+.5&&e>t.z0-.5&&e<t.z1+.5)?[]:[{x:n,z:e,y:t}]))},f_=lg.flatMap(({points:e})=>e.slice(1).flatMap(([t,n],r)=>{let[i,a]=e[r],o=Math.max(1,Math.ceil(Math.hypot(t-i,n-a)/1.25));return Array.from({length:o+ +(r===e.length-2)},(e,r)=>({x:i+(t-i)*r/o,z:a+(n-a)*r/o,y:Y}))})),p_=og.flatMap(e=>{let t=e.axis===`x`?(e.z0+e.z1)/2:(e.x0+e.x1)/2,n=(n,r)=>e.axis===`x`?{x:n,z:t,y:r}:{x:t,z:n,y:r},r=[];for(let t=0;t<e.steps;t+=3)r.push(n(e.foot+e.dir*(t+.5)*x.run,e.base+x.rise*(t+1)));r.push(n(e.foot+e.dir*(e.steps-.5)*x.run,e.base+x.rise*e.steps));let i=e.foot+e.dir*e.steps*x.run;for(let t of[.6,1.5]){r.push(n(e.foot-e.dir*t,e.base));let a=n(i+e.dir*t,0);r.push({...a,y:e.base===J?Y:uh(a.x,a.z)})}return r}),m_={id:`fort-vaux`,name:`Fort Vaux`,width:122,depth:64,navSpacing:2.5,defaultTeamSize:12,maxTeamSize:16,scoring:`domination`,artillery:!1,fort:{levels:S,rooms:X,passages:ug,lowRooms:Z,lowPassages:cg,stairs:og,yard:Q,yardPassage:hh,yardLink:gh,water:eg,waterHeight:.13,ceilings:n_,shellHoles:sh,lamps:ce,barricades:et,approach:{serviceEntry:{blue:{x:_h[0][0],z:_h[0][1]},red:{x:_h.at(-1)[0],z:_h.at(-1)[1]}},yard:{...dg(Q),y:Y}}},spawn:{blue:{x:-49.5,z:-.6,y:Y},red:{x:49.5,z:-.6,y:Y}},offensive:{attacker:`red`,phases:[{flags:[`A`,`B`],spawn:{red:{x:50,z:-1,y:mh},blue:{x:0,z:18.2,y:Y}}},{flags:[`C`,`D`],spawn:{red:{x:0,z:-10,y:mh},blue:{x:0,z:22,y:J}}},{flags:[`E`],spawn:{red:{x:49.5,z:-.6,y:Y}}}],pool:{perSoldier:9,perPhase:6},clock:{start:330,perPhase:210}},sectors:u_,navigationPoints:[...f_,...p_,...X.flatMap(e=>d_(e,e.y,1.5,og)),...sg.flatMap(e=>d_(e,Y,1)),...[0,1.2,2.2].flatMap(e=>[{x:-17.9,z:-e,y:Y},{x:17.9,z:e,y:Y}]),...d_(Q,Y,1.5,og),...Z.flatMap(e=>d_(e,e.y)),...cg.flatMap(e=>d_(e,J,1)),...function(e,t){let n=[],r=[...e,t];for(let e=-57.6;e<=57.6;e+=2.4)for(let t=-28.8;t<=28.8;t+=2.4)r.some(n=>e>n.x0-.9&&e<n.x1+.9&&t>n.z0-.9&&t<n.z1+.9)||n.push({x:e,z:t,y:uh(e,t)});return n}(og,Q)],buildings:[...X,...Z].map(e=>({id:e.id,name:e.name,...dg(e),w:e.x1-e.x0,d:e.z1-e.z0,baseY:e.y,stories:1,posts:[]})),boxes:[...a_,...i_,...n_,...mg,...o_,...s_,...l_,...c_,...function(e,t){let n=sh.map(e=>({x0:Math.floor((e.x-e.radius)/G),x1:Math.ceil((e.x+e.radius)/G),z0:Math.floor((e.z-e.radius)/G),z1:Math.ceil((e.z+e.radius)/G)})),r=[...e,t],i=he([pe],[...r,...n.map(e=>({x0:e.x0*G,x1:e.x1*G,z0:e.z0*G,z1:e.z1*G}))]).map(e=>({r:e,height:rh}));for(let e of n)for(let t=e.z0;t<e.z1;t++){let n=e.x0;for(let r=e.x0+1;r<=e.x1;r++){let a=lh(n,t);r<e.x1&&lh(r,t)===a||(i.push({r:{x0:n*G,x1:r*G,z0:t*G,z1:(t+1)*G},height:rh-a*x.rise}),n=r)}}let a=i.map(({r:e,height:t},n)=>({...w(`fort-top-${n}`,e,ih,t-ih),walkable:!0})),o=e.map(e=>({axis:e.axis,at:e.foot+e.dir*e.steps*x.run,s:e})),s=se(r,`fort-parapet`,rh,.85).filter(e=>!o.some(({axis:t,at:n,s:r})=>t===`x`?Math.abs(e.x-n)<.01&&e.d<3&&ae({x:n,z:e.z},r):Math.abs(e.z-n)<.01&&e.w<3&&ae({x:e.x,z:n},r)));return[...a,...s]}(ag,Q),...dh]};function h_(e,t){let n=Math.min(e.x-t.x0,t.x1-e.x,e.z-t.z0,t.z1-e.z),r=Math.max(0,Math.min(1,.5+n));return r*r*(3-2*r)}function g_(e,t){let n=de(t.y??0);if(n===`roof`)return{passage:0,cistern:0,yard:1};if(n===`cistern`)return{passage:0,cistern:Math.max(...[...e.lowRooms,...e.lowPassages].map(e=>h_(t,e))),yard:0};let r=h_(t,e.yard),i=e.rooms.find(e=>e.id===`central`),a=e.approach.serviceEntry.blue.x,o=e.approach.serviceEntry.red.x,s=0;for(let n of e.passages)n.x0<a-2||n.x1>o+2||n.z0>=i.z0||(s=Math.max(s,h_(t,n)));return{passage:s*(1-h_(t,i))*(1-r),cistern:0,yard:r}}export{ps as $,gf as A,dn as At,pd as B,_p as C,gi as Ct,tm as D,si as Dt,np as E,ui as Et,rm as F,ic as G,dc as H,sm as I,tc as J,rc as K,im as L,op as M,up as N,tp as O,ei as Ot,am as P,_s as Q,dp as R,gp as S,mi as St,ep as T,M as Tt,lc as U,fc as V,uc as W,nc as X,ec as Y,gs as Z,hf as _,la as _t,ch as a,ns as at,pf as b,_i as bt,nh as c,io as ct,rp as d,no as dt,fs as et,ap as f,ro as ft,pp as g,ha as gt,hp as h,ma as ht,m_ as i,ts as it,om as j,cm as k,or as kt,lp as l,go as lt,sp as m,ua as mt,fg as n,is as nt,um as o,mo as ot,ip as p,to as pt,ac as q,pg as r,as as rt,th as s,B as st,g_ as t,rs as tt,nm as u,ho as ut,mf as v,na as vt,em as w,fi as wt,mp as x,hi as xt,_f as y,aa as yt,fd as z};