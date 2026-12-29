import{n as e}from"./save-store-B633uRXy.js";import{n as t}from"./map-traits-Bo-9M0FA.js";import{r as n}from"./phone-visit-KU56zuJ-.js";import{r}from"./loadouts-DgUAsMgt.js";import{S as i,d as a,f as o}from"./map-DEtQFZgJ.js";import{Ar as s,Or as c,Si as l,ct as u,et as d,nt as f,rt as p,st as m,ut as h}from"./awareness-CkOPbI5G.js";import{Ct as g,St as _,Tt as v,wt as y}from"./destruction-D88U3Lym.js";import{o as b,r as x}from"./battlefield-look-6x_cELOp.js";import{n as S}from"./sliced-work-Gp5ztkLP.js";import{S as C,a as w,b as ee,g as te,h as ne,i as re,l as ie,o as ae,p as oe,x as se,y as ce}from"./night-CcT4qlwr.js";import{r as le}from"./wind-By9cwYkt.js";import{o as ue,u as T}from"./fort-lamps-s6bYuuBU.js";import{c as de,r as et}from"./strafe-path-_b7uKHIY.js";import{c as tt,i as nt,l as rt,o as it}from"./sky-life-B4pvHTnd.js";import{v as at}from"./weather-BWCz1BI-.js";import{C as ot,D as E,H as st,I as D,N as O,T as k,V as A,_t as ct,a as lt,bt as ut,dt,g as en,gt as tn,k as nn,l as rn,n as an,ot as on,r as sn,t as cn,ut as ln,w as un,yt as dn}from"./playcanvas-CSCqBy9e.js";import{t as j}from"./shader-chunks-B7m1syAO.js";import{U as er,_ as M}from"./shared-0sR5muiG.js";import"./zeppelin-light-DZVTxeZh.js";var tr={near:14,seam:4};function nr(e,t){e.scope.resolve(`bmShadowNear`).setValue(t?tr.near:-1e3)}var rr=`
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
`;function ir(e,t=tr){let n=/float getShadowPCF5x5\(SHADOWMAP_ACCEPT\(shadowMap\), vec3 shadowCoord, vec4 shadowParams\) \{\s*return _getShadowPCF5x5\(SHADOWMAP_PASS\(shadowMap\), shadowCoord, shadowParams\.xyz\);\s*\}/;if(!n.test(e))return;let r=t.seam.toFixed(1);return`
uniform float bmShadowNear;
`+rr+e.replace(n,`float getShadowPCF5x5(SHADOWMAP_ACCEPT(shadowMap), vec3 shadowCoord, vec4 shadowParams) {
	float bmDepth = 1.0 / gl_FragCoord.w;
	float bmDither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
	if (bmDepth > bmShadowNear + bmDither * ${r}) return _bmShadowPCF3x3(SHADOWMAP_PASS(shadowMap), shadowCoord, shadowParams.xyz);
	return _getShadowPCF5x5(SHADOWMAP_PASS(shadowMap), shadowCoord, shadowParams.xyz);
}`)}function ar(e){let t=j(e),n=t?.get(`shadowPCF5PS`),r=n&&ir(n);return r?(t.set(`shadowPCF5PS`,r),nr(e,!0),!0):!1}var or={openSeconds:1.4,closeSeconds:.4,baseRiseSeconds:15,baseFallSeconds:90,strength:.55,deadZone:.5,min:.6,max:2.1,sampleCap:4},sr=()=>typeof location>`u`||new URLSearchParams(location.search).get(`adapt`)!==`0`,N=e=>e.toFixed(4),cr=(e=or)=>`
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
`,lr=(e,t)=>e.scope.resolve(`bmEyeState`).setValue(t),ur=new WeakMap;function dr(e){let t=ur.get(e)??new A(e,{name:`EyeAtRest`,width:1,height:1,format:7,mipmaps:!1,minFilter:0,magFilter:0,levels:[new Uint8Array([255,255,255,255])]});ur.set(e,t),lr(e,t)}var ei=e=>e.isWebGL2&&!!e.textureFloatRenderable,ti=class extends en{sceneTexture;elapsed=0;targets;source;previous;seconds;index=0;constructor(e,t){super(e),this.sceneTexture=t;let n=j(e),r=O;n.set(`bmEyePS`,cr()),this.shader=r.createShader(e,{uniqueName:`BmEyeAdaptation`,attributes:{aPosition:on},vertexChunk:`quadVS`,fragmentChunk:`bmEyePS`}),this.targets=[0,1].map(t=>{let n=new A(e,{name:`Eye-${t}`,width:1,height:1,format:14,mipmaps:!1,minFilter:0,magFilter:0});return new D({name:`Eye-${t}`,colorBuffer:n,depth:!1})}),this.init(this.targets[0]),this.source=e.scope.resolve(`sourceTexture`),this.previous=e.scope.resolve(`bmEyeBefore`),this.seconds=e.scope.resolve(`bmEyeSeconds`)}turn(){this.index=1-this.index,this.renderTarget=this.targets[this.index]}before(){let e=this.targets[1-this.index].colorBuffer;this.source.setValue(this.sceneTexture),this.previous.setValue(e),this.seconds.setValue(Math.min(this.elapsed,.25)),this.elapsed=0}after(){lr(this.device,this.targets[this.index].colorBuffer)}destroy(){super.destroy(),dr(this.device);for(let e of this.targets)e.destroyTextureBuffers(),e.destroy()}},P={most:12,from:.3,drawn:.85},ni=`
uniform float bmVeilCount;
uniform vec4 bmVeilAt[${P.most}]; // from the eye, and how thick it is
uniform vec4 bmVeilSize[${P.most}]; // 1 over its half width, half height and half width
uniform mat3 bmVeilView; // the eye's right, up and back
uniform float bmVeilOpaque;
// \`seen\` is where the pixel lies as the camera sees it, looking along -z.
// x: how hidden it is. y: the same, but easing in from the cloud's rim, for what would draw that rim as a line.
vec2 bmVeil(highp vec3 seen) {
  if (bmVeilCount < 0.5) return vec2(0.0);
  highp vec3 ray = bmVeilView * seen;
  float far = length(ray), thick = 0.0, deep = 0.0;
  for (int i = 0; i < ${P.most}; i++) {
    if (float(i) >= bmVeilCount) break;
    highp vec3 d = ray * bmVeilSize[i].xyz, o = bmVeilAt[i].xyz * bmVeilSize[i].xyz;
    highp float a = max(dot(d, d), 1e-9), b = dot(o, d), h = b * b - a * (dot(o, o) - 1.0);
    if (h <= 0.0) continue;
    deep = max(deep, smoothstep(0.0, 0.6, h / a) * min(bmVeilAt[i].w * 2.0, 1.0));
    h = sqrt(h);
    thick += (clamp((b + h) / a, 0.0, 1.0) - clamp((b - h) / a, 0.0, 1.0)) * far * bmVeilAt[i].w;
  }
  float veil = smoothstep(${P.from.toFixed(2)}, bmVeilOpaque, thick);
  return vec2(veil, veil * deep);
}
`;function ri(e,t){if(e.length<=P.most)return e;let n=e=>Math.hypot(e.x-t.x,e.y-t.y,e.z-t.z)-e.radius;return[...e].sort((e,t)=>n(e)-n(t)).slice(0,P.most)}var ii=class{at=new Float32Array(P.most*4);size=new Float32Array(P.most*4);view=new Float32Array(9);ids;constructor(e){this.ids=[`bmVeilCount`,`bmVeilAt[0]`,`bmVeilSize[0]`,`bmVeilView`,`bmVeilOpaque`].map(t=>e.scope.resolve(t)),this.send(0,1)}send(e,t){[e,this.at,this.size,this.view,t].forEach((e,t)=>{this.ids[t].setValue(e)})}set(e,t,n){if(!e.length)return this.ids[0].setValue(0);let r=t.getPosition(),i=ri(e,r);i.forEach((e,t)=>{this.at.set([e.x-r.x,e.y-r.y,e.z-r.z,e.density],t*4);let n=1/(e.radius*P.drawn);this.size.set([n,1/(e.height*P.drawn),n,0],t*4)});let{right:a,up:o,forward:s}=t;this.view.set([a.x,a.y,a.z,o.x,o.y,o.z,-s.x,-s.y,-s.z]),this.send(i.length,n)}},ai=new WeakMap;function oi(e){let t=ai.get(e);return t||ai.set(e,t=new ii(e)),t}var F={steps:5,grainPixels:2.2,grain:.16,lineFade:[45,120],line:.6,halo:.12,handDepth:1.15,tone:.6,chroma:.7,farFrom:.18,own:.45,lowLift:1.25,disc:3.4,ring:1.9},I=e=>e.toFixed(4),si=`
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
  float t = l * ${I(F.steps)} + grain * ${I(F.grain)};
  l = mix(l, (floor(t) + smoothstep(0.1, 0.9, fract(t))) / ${I(F.steps)}, 0.5);
  vec3 mid = mix(mix(bmInks[1], bmInks[4] * 0.82, warm), bmInks[3] * 0.74, far);
  vec3 light = mix(mix(bmInks[2], mix(bmInks[4], bmInks[2], 0.35), warm), bmInks[3], far);
  vec3 ink = mix(bmInks[0], mid, smoothstep(0.03, 0.30, l));
  ink = mix(ink, light, smoothstep(0.28, 0.62, l));
  ink = mix(ink, bmInks[5], smoothstep(0.64, 0.95, l));
  // Cool cloth keeps its colour: field grey and horizon blue are how a man is known.
  float cool = smoothstep(0.12, 0.4, sat) * step(g.r, g.b) * near;
  vec3 printed = ink + (g - luma) * mix(bmPrintOwn * near, max(bmPrintOwn, 0.95), cool);
  float inked = dot(printed, bmLumaWeights);
  printed = mix(inked, luma, ${I(F.tone)} * smoothstep(0.08, 0.3, luma)) + (printed - inked) * ${I(F.chroma)};
  float blue = smoothstep(0.62, 0.8, sat) * step(g.r, g.b) * smoothstep(0.52, 0.7, hi);
  // Fire over the sky is thin and paler, and no sky is that orange.
  float hot = smoothstep(mix(0.4, 0.7, near), mix(0.6, 0.85, near), sat) * step(g.b, g.r) * smoothstep(0.6, 0.8, hi);
  // Fire has no depth of its own: a tracer against the sky must not print as sky.
  return mix(printed, g, max(blue * near, hot));
}
vec3 bmPrintDisc(vec3 c, vec2 uv, float aspect, float grain) {
  float r = length((uv - bmPrintSun.xy) * vec2(aspect, 1.0)) / max(bmPrintSun.z, 1e-4) + grain * 0.03;
  c = mix(c, bmInks[6], 0.38 * (1.0 - smoothstep(${I(F.ring-.05)}, ${I(F.ring+.05)}, r)));
  return mix(c, bmInks[6], 1.0 - smoothstep(0.985, 1.015, r));
}
`,ci=`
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
  float line = max(rim.x, rim.y) * (1.0 - smoothstep(${I(F.lineFade[0])}, ${I(F.lineFade[1])}, depth));
  // The other side of that rim: a pale edge on what lies well behind.
  float front = min(min(l, r), min(d, u)), back = max(max(l, r), max(d, u));
  float behind = smoothstep(0.12, 0.4, 1.0 - front / depth) * step(${I(F.handDepth)}, front) * (1.0 - smoothstep(${I(F.lineFade[0])}, ${I(F.lineFade[1])}, front));
  broken = max(back, depth) > min(front, depth) * 1.03;
  return line - behind * (1.0 - line) * step(depth, bmPrintLens.y * 0.97);
}
`,li=`
#ifndef BM_PRINT_COMPOSE
#define BM_PRINT_COMPOSE
uniform highp sampler2D uSceneDepthMap;
uniform highp sampler3D bmGrain;
${ci}
${ni}
uniform vec3 bmPrintEye;
uniform vec3 bmPrintRight;
uniform vec3 bmPrintUp;
uniform vec3 bmPrintAhead;
// Crayon grain, -0.5 to 0.5, that lies on the world.
float bmPrintGrain(vec2 uv, float aspect, float depth) {
  vec2 lens = (uv * 2.0 - 1.0) * vec2(aspect, 1.0) * bmPrintLens.z;
  highp vec3 at = depth < ${I(F.handDepth)}
    ? vec3(lens, 1.0) * depth
    : bmPrintEye + (bmPrintAhead + bmPrintRight * lens.x + bmPrintUp * lens.y) * depth;
  // Metres a grain spans here, between two powers of two.
  float level = log2(depth * bmPrintLens.z * ${I(2*F.grainPixels/800)});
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
  c = mix(c, bmInks[0], max(edge, 0.0) * ${I(F.line)});
  c = mix(c, mix(c, bmInks[5], 0.6), max(-edge, 0.0) * ${I(F.halo)});
  return mix(g, c, bmPrintStrength);
}
#endif
`,ui=`
if (bmPrint.x > 0.5 && bmPrint.x < 1.5)
  result = pow(max(bmPrintPage(pow(clamp(result, 0.0, 1.0), vec3(1.0 / 2.2)), uv, scene.a), vec3(0.0)), vec3(2.2));
`;function di(e=64){let t=49734321,n=()=>(((t=Math.imul(t^t>>>15,739982445)+0x9e3779b9|0)^t>>>13)>>>0)/4294967296,r=e/2,i=Float32Array.from({length:r**3},n),a=new Uint8Array(e**3),o=0;for(let t=0;t<e;t++)for(let s=0;s<e;s++)for(let c=0;c<e;c++,o++)a[o]=255*(i[(c>>1)+r*((s>>1)+r*(t>>1))]*.55+n()*.45);return a}var ea=new WeakMap;function ta(e){let t=ea.get(e);return t||(t=new A(e,{name:`print grain`,volume:!0,width:64,height:64,depth:64,format:52,mipmaps:!1,minFilter:1,magFilter:1,addressU:0,addressV:0,addressW:0,levels:[di()]}),ea.set(e,t)),t}var na=new Float32Array(21),ra=new dn,ia=e=>[e.x,e.y,e.z];function aa(e,t){let n=e.scope,r=t.inks;if(!r){n.resolve(`bmPrint`).setValue([0,1,0,1]),n.resolve(`bmGrain`).setValue(ta(e));return}n.resolve(`bmPrint`).setValue([t.compose?1:2,r.lift*(t.compose?1:F.lowLift),t.fog.start+(t.fog.end-t.fog.start)*F.farFrom,Math.max(t.fog.start+1,t.fog.end*.8)]),[r.key,r.land,r.light,r.sky,r.warm,r.paper,r.disc].forEach((e,t)=>na.set(e,t*3)),n.resolve(`bmPrintOwn`).setValue(r.own??F.own),n.resolve(`bmPrintStrength`).setValue(t.strength),n.resolve(`bmInks[0]`).setValue(na),n.resolve(`bmGrain`).setValue(ta(e));let i=t.camera,a=i.entity,o=Math.tan(i.fov*Math.PI/360);n.resolve(`bmPrintLens`).setValue([i.nearClip,i.farClip,o,+!!t.settled]),n.resolve(`bmPrintEye`).setValue(ia(a.getPosition())),n.resolve(`bmPrintRight`).setValue(ia(a.right)),n.resolve(`bmPrintUp`).setValue(ia(a.up)),n.resolve(`bmPrintAhead`).setValue(ia(a.forward));let s=t.sun?a.forward.dot(t.sun):0;if(!t.sun||s<=.05)return n.resolve(`bmPrintSun`).setValue([0,0,1,0]);ra.copy(t.sun).mulScalar(1/(s*o));let c=e.width/Math.max(1,e.height);n.resolve(`bmPrintSun`).setValue([.5+ra.dot(a.right)/c*.5,.5+ra.dot(a.up)*.5,Math.tan(F.disc*Math.PI/180)/(2*o),1])}var oa=()=>{let e=typeof location>`u`?null:new URLSearchParams(location.search).get(`tone`);return e===`neutral`?`neutral`:e===`filmic`?`filmic`:sa},sa=`neutral`,ca=`return mix(vec3(0.5), color, con);`,la=`float light = dot(max(color, vec3(0.0)), vec3(0.3, 0.59, 0.11));
			return color * max((0.5 + (light - 0.5) * con) / max(light, 1e-4), 0.3);`,ua=e=>e.includes(ca)?e.replace(ca,la):void 0,da=`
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
${si}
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
`,eo=`bmAdapt = texelFetch(bmEyeState, ivec2(0), 0).g;`;function to(e){let t=j(e);return t?(t.set(`tonemappingNeutralPS`,da),t.set(`composeMainStartPS`,eo),dr(e),!0):!1}function no(e,t){let n=e.scope;n.resolve(`bmGradeOn`).setValue(+!!t.gradeOn),n.resolve(`bmToneCurve`).setValue(+(t.curve===`filmic`)),n.resolve(`bmGrade`).setValue([1+t.grade.brightness,t.grade.contrast,t.grade.saturation]),n.resolve(`bmTint`).setValue(t.grade.tint),n.resolve(`bmVignette`).setValue([t.vignette,.55,1.35,.6]),n.resolve(`bmViewport`).setValue([Math.max(1,t.viewport[0]),Math.max(1,t.viewport[1])])}var ro=()=>typeof location>`u`?void 0:new URLSearchParams(location.search);function io(e){let t=ro();return!t||t.get(`visuals`)!==`0`&&t.get(e)!==`0`}function ao(e,t,n,r){let i=Number(ro()?.get(e));return Number.isInteger(i)&&i>=n&&i<=r?i:t}function L(e){return ro()?.get(e)!==`0`}function oo(e){return!!ro()?.has(e)}var R={from:.45,full:.8,near:.4,far:.85,side:[.9,3.4],widest:2.4,over:[24,44]},so=e=>Math.min(1,Math.max(0,e));function co(e,t){let n=so((e/t-R.from)/(R.full-R.from));return n*n*(3-2*n)}function lo(e,t,n,r,i){if(!i)return e;let a=Math.hypot(...r)||1,o=Math.max(0,(r[0]*n[0]+r[1]*n[1]+r[2]*n[2])/a)**6*i.glow,s=n=>(e[n]**2.2*(1-o)+t[n]*o)**(1/2.2);return[s(0),s(1),s(2)]}var uo=([e,t,n],r)=>[e*(1-r),t*(1-r*.95),n*(1-r*.86)];function es(e,t,n){let r=t.x-e.x,i=t.z-e.z,a=Math.hypot(r,i)||1,o=Math.atan2(n,a),[s,c]=R.side;return[r/a,i/a,Math.cos(Math.min(R.widest,o*c)),Math.cos(o*s)]}var ts={falloff:.07,ref:0,glow:.45};function ns(e,t,n=rs()){if(!n||e.heightFog===null)return;let r={...ts,...e.heightFog??{}};return t&&(r.glow=0),r}var rs=()=>io(`heightfog`),is=e=>e.toFixed(3),as=`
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
						float land = smoothstep(${is(R.near)} * fog_end, ${is(R.far)} * fog_end, gl_FragCoord.z / gl_FragCoord.w);
						land *= smoothstep(bmHazeAt.z, bmHazeAt.w, dot(view.xz, bmHazeAt.xy) / max(length(view.xz), 0.001));
						land *= 1.0 - smoothstep(${is(R.over[0])}, ${is(R.over[1])}, at.y - bmHazeFoot);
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
`;function os(e){let t=j(e);return t?(t.set(`fogPS`,as),!0):!1}var ss=new tn,cs=new tn;function ls(e,t,n,r,i){let a=e.scope;if(a.resolve(`bmFog`).setValue(n?[1,n.falloff,n.ref,n.glow]:[0,0,0,0]),!n)return;ss.mul2(t.projectionMatrix,t.viewMatrix),cs.copy(ss).invert(),a.resolve(`bmFogInvViewProj`).setValue(cs.data);let o=t.entity.getPosition();a.resolve(`bmFogEye`).setValue([o.x,o.y,o.z]),a.resolve(`bmFogSun`).setValue(r),a.resolve(`bmFogGlow`).setValue(i),a.resolve(`bmFogViewport`).setValue([Math.max(1,e.width),Math.max(1,e.height)])}function us(e,t){let n=e.scope;n.resolve(`bmHaze`).setValue(t?[...t.color.map(e=>e**2.2),1]:[0,0,0,0]),n.resolve(`bmHazeAt`).setValue(t?.sector??[1,0,1,1]),n.resolve(`bmHazeFoot`).setValue(t?.foot??0)}var ds=[`stone`,`brick`,`slate`,`tiles`,`fabric`,`iron`,`limewash`,`glass`,`fort-stone`,`fort-concrete`],z=e=>e-Math.floor(e),B=(e,t)=>z(Math.sin(e*127.1+t*311.7)*43758.5453),V=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},H=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n],ec=[[.96,.82,.73],[.9,.75,.67],[1,.87,.77],[.84,.71,.66],[.77,.65,.6],[.94,.79,.69]];function tc(e,t,n,r,i){let a=Math.floor(t*n),o=a%2?.5:0,s=Math.floor(e*r+o),c=z(e*r+o),l=z(t*n);return{row:a,unit:s,bx:c,by:l,edge:Math.min(Math.min(c,1-c)*(n/r)*1,Math.min(l,1-l))+(i-.5)*.04}}function nc(e,t,n,r,i){let a=x(r*128,i*128,128),o=B(t*.37,n*.71),s=x(r*8,i*8,8),c=x(r*64,i*64,64);if(e===`brick`||e===`limewash`){let t=tc(r,i,20,7,c),n=ec[Math.floor(B(t.unit+3,t.row)*ec.length)%ec.length],l=V(.6,.85,x(r*40,i*40,40))*.05,u=V(.075+l,.03+l,t.edge),d=.9+B(t.unit,t.row+7)*.2+(a-.5)*.16+(o-.5)*.06,f=V(.64,.84,x(r*5,i*5,5))*(.6+a*.4),p=V(.62,.9,x(r*3+7,i*3,3))*.07,m=H(n.map(e=>e*.72*d),[.62,.6,.55],u*.9);m=H(m,[.85,.84,.8],f*.2),m=m.map(e=>e*(1-p));let h=.6-u*.5+(a-.5)*.1+o*.04,g=10+f*6;if(e===`limewash`){let e=x(r*22,i*22,22),t=x(r*9+4,i*9,9),n=Math.max(0,1-Math.abs(Math.sin(r*Math.PI*22+t*9+Math.sin(i*Math.PI*14)*1.3))/.04),a=Math.max(0,1-Math.abs(Math.sin(r*Math.PI*6+s*7+Math.sin(i*Math.PI*4)*1.6))/.02),c=+(o>.985),l=V(.9,.97,x(r*18+3,i*18+9,18))*u,d=x(r*3,i*3,3),f=[.86-d*.08,.85-d*.09,.8-d*.1],p=1-l*.4;m=H(m.map(e=>e*.9),f.map(r=>r+(e-.5)*.06+(t-.5)*.05+(o-.5)*.025-n*.05-a*.12-c*.15),p),h=h*l+p*(.85+e*.05+t*.03)-a*.06-n*.02-c*.05,g=9}return{h,rgb:m,shine:g}}if(e===`stone`){let e=i*5+(x(r*6,i*6,6)-.5)*.18,t=Math.floor(e),n=z(e),c=3+Math.floor(B(t,3)*3),l=r*c+B(t,9)+(x(r*6,i*6,6)-.5)*.12,u=Math.floor(l),d=z(l),f=V(0,.12,Math.min(Math.min(d,1-d)*(5/c),Math.min(n,1-n))),p=B(u+17,t),m=V(.7,.9,x(r*90,i*90,90)),h=V(.74,.86,x(r*12+5,i*12,12))*V(.5,.7,s)*(.7+o*.3),g=.62+p*.22+(a-.5)*.14-m*.08-s*.06,_=[+g,g*.97,g*.92];return _=H([.42,.4,.36],_,f),_=H(_,[.66,.66,.48],h*.45),{h:f*(.65+(a-.5)*.15)-m*.05,rgb:_,shine:14}}if(e===`slate`||e===`tiles`){let t=tc(r,i,10,8,c),n=B(t.unit+1,t.row+5),l=V(.03,.012,t.edge),u=t.by,d=V(.66,.84,x(r*6,i*6,6))*(1-u)*V(.4,.6,s)*.8,f=+(B(t.unit+9,t.row+2)>.96);if(e===`slate`){let e=.55+n*.18+(a-.5)*.08+(o-.5)*.04,t=[e*.9,e*.95,+e];return t=H(t,[.2,.2,.22],l),f&&(t=t.map(e=>e*.72)),t=H(t,[.5,.58,.32],d*.7),{h:.4+u*.3-l*.3-f*.12+a*.04,rgb:t,shine:34-d*20}}let p=Math.sin(t.bx*Math.PI),m=.66+n*.2+(a-.5)*.1,h=[m*1.02,m*.82,m*.66];return h=h.map(e=>e*(.72+p*.32)),h=H(h,[.2,.16,.13],l),f&&(h=h.map(e=>e*.72)),h=H(h,[.55,.6,.35],d*.65),{h:.35+p*.3+u*.18-l*.3-f*.12,rgb:h,shine:24-d*14}}if(e===`iron`){let e=.5+.5*Math.cos(r*Math.PI*2*13),t=V(.02,0,Math.min(z(i*2),1-z(i*2))),n=Math.hypot((z(r*13+.5)-.5)/4,z(i*2+.03)-.04)<.012,o=V(.55,.85,x(r*26,0,26))*V(0,.5,1-z(i*2))*.45,s=V(.6,.9,x(r*5,i*5,5))*.6,c=Math.min(1,o+s*.8),l=.62+e*.16+(a-.5)*.12+(x(r*20,i*20,20)-.5)*.1,u=H([l,l*.99,l*.96],[.46,.3,.2],c);return(n||t>.5)&&(u=u.map(e=>e*.5)),{h:e*.9-t*.2,rgb:u,shine:70-c*50+e*20}}if(e===`glass`){let e=x(r*5,i*3,5),t=x(r*24,i*24,24),n=.84+(e-.5)*.16-V(.6,.95,t)*.04;return{h:e*.5,rgb:[n*.97,n,n],shine:230-t*12}}if(e===`fabric`){let e=(t%4<2?.5:0)+(n%4<2?.5:0),o=V(.55,.62,x(r*4,i*4,4))-V(.62,.7,x(r*4,i*4,4)),c=V(.75,.88,x(r*24,i*24,24))*V(.5,.7,s),l=.78+e*.06+(a-.5)*.12-s*.06-Math.max(0,o)*.12,u=[l,l*.98,l*.92];return u=H(u,[.35,.36,.3],c*.5),{h:.3+e*.1+a*.1,rgb:u,shine:5}}if(e===`fort-stone`){let e=i*5+(x(r*6,i*6,6)-.5)*.12,t=Math.floor(e),n=x(t,4,5),o=r*5+n+(x(r*6,i*6,6)-.5)*.1,c=e=>Math.abs(e-Math.round(e)),l=Math.min(1,Math.min(c(e),c(o))/.065),u=x(Math.floor(o),t,5),d=V(.72,.9,x(r*90,i*90,90)),f=.38+l*(.17+u*.15+a*.15-s*.12-d*.06);return{h:.24+l*(.25+a*.11+s*.14)-d*.04,rgb:[f,f*.976,f*.94],shine:12}}let l=x(r*24,i*6,24),u=x(r*4,i*4,4),d=Math.max(0,x(r*92,i*92,92)-.74)*3,f=V(.015,0,Math.min(z(i*3),1-z(i*3))),p=.81+a*.12-l*.12-u*.23-d*.15-f*.12+(o-.5)*.04;return{h:.51+a*.08+s*.09-d*.2-f*.1,rgb:[p,p*.976,p*.94],shine:12}}function rc(e,t=512){let n=new Uint8Array(t*t*4),r=new Uint8Array(n.length),i=new Float32Array(t*t),a=512/t;for(let o=0;o<t;o++)for(let s=0;s<t;s++){let c=nc(e,s*a,o*a,s/t,o/t),l=(o*t+s)*4;n[l]=Math.max(0,Math.min(255,Math.round(c.rgb[0]*255))),n[l+1]=Math.max(0,Math.min(255,Math.round(c.rgb[1]*255))),n[l+2]=Math.max(0,Math.min(255,Math.round(c.rgb[2]*255))),n[l+3]=255,i[o*t+s]=c.h;let u=Math.max(0,Math.min(255,Math.round(c.shine)));r[l]=r[l+1]=r[l+2]=u,r[l+3]=255}return{diffuse:n,normal:b(i,t,t/256*.8),gloss:r}}function ic(e=128){let t=(t,n)=>x(t*12/e,n*12/e,12)*.65+x((t+n)*6/e,(n-t)*6/e,6)*.35,n=new Uint8Array(e*e*4);for(let r=0;r<e;r++)for(let i=0;i<e;i++){let a=t(i-1,r)-t(i+1,r),o=t(i,r-1)-t(i,r+1),s=Math.hypot(a,o,1);n.set([128+127*a/s,128+127*o/s,128+127/s,255],(r*e+i)*4)}return n}var U=e=>e-Math.floor(e),W=(e,t,n)=>U(Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453),G=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},K=e=>{let t=Float32Array.from({length:e*e},(t,n)=>W(n%e,Math.floor(n/e),e));return(n,r)=>{let i=Math.floor(n),a=Math.floor(r),o=n-i,s=r-a,c=o*o*(3-2*o),l=s*s*(3-2*s),u=(i%e+e)%e,d=u+1===e?0:u+1,f=(a%e+e)%e*e,p=f+e===e*e?0:f+e;return(t[f+u]*(1-c)+t[f+d]*c)*(1-l)+(t[p+u]*(1-c)+t[p+d]*c)*l}},ac=e=>{let t=(t,n)=>Float32Array.from({length:e*e},(r,i)=>W(i%e+t,Math.floor(i/e)+n,e)),n=t(0,0),r=t(39,17),i=t(5,3).map(e=>1/(.7+e*.5));return(t,a,o)=>{let s=t*e+(o-.5)*.7,c=a*e+(o-.5)*.5,l=Math.floor(s),u=Math.floor(c),d=1,f=((l-1)%e+e)%e,p=((u-1)%e+e)%e;for(let t=u-1;t<=u+1;t++){let a=f;for(let o=l-1;o<=l+1;o++){let l=p*e+a,u=s-o-n[l],f=c-t-r[l],m=(u*u+f*f)*i[l]*i[l];m<d&&(d=m),++a===e&&(a=0)}++p===e&&(p=0)}return d<1?(1-Math.sqrt(d))**1.3:0}},oc=1024;function sc(e=oc){return S(cc(e))}function*cc(e=oc){let t=new Uint8Array(e*e*4),n=new Float32Array(e*e),r=new Uint8Array(e*e),i=Array.from({length:9},(e,t)=>({x:W(t,3,97),top:.5+W(t,5,97)*.5,length:.1+W(t,7,97)*.26,sway:.008+W(t,9,97)*.02,width:.0014+W(t,11,97)*.0022,fork:W(t,13,97)<.5?(W(t,15,97)-.5)*.22:0})),a=K(4),o=K(8),s=K(9),c=K(24),l=K(64),u=K(256),d=Float32Array.from({length:8191},(e,t)=>W(t*1.31,t*.73,4096)),f=ac(26),p=ac(61),m=[{cells:12,share:.1,shift:0},{cells:30,share:.08,shift:50}].map(({cells:e,share:t,shift:n})=>{let r=Array.from({length:e*e},(r,i)=>{let a=i%e,o=Math.floor(i/e),s=(W(a+1,o+5,e)-.5)*1.2;if(!(W(a+7+n,o+13,e)>t))return{r:.16+W(a+3,o+1+n,e)*.3,cos:Math.cos(s),sin:Math.sin(s),x:.25+W(a+n,o,e)*.5,y:.25+W(a+39,o+17,e)*.5,tone:W(a+5,o+9,e)}});return{cells:e,stones:r,near:r.map((t,n)=>[-1,0,1].some(t=>[-1,0,1].some(i=>r[(Math.floor(n/e)+t+e)%e*e+(n%e+i+e)%e])))}}),h=Float64Array.from({length:9},(e,t)=>W(t,21,9)),g=Float64Array.from({length:5},(e,t)=>(W(t,1,5)-.5)*.26);for(let _=0;_<e;_++){_%8==0&&(yield);for(let v=0;v<e;v++){let y=v/e,b=_/e,x=a(y*4,b*4),S=o(y*8,b*8),C=c(y*24+5,b*24),w=l(y*64+11,b*64),ee=(b+((x-.5)*.12+(S-.5)*.05+(C-.5)*.02))*5,te=Math.floor(ee),ne=U(ee),re=g[(te%5+5)%5],ie=re+(g[((te+1)%5+5)%5]-re)*G(.72,1,ne),ae=G(.1,0,Math.abs(ne-.9))*G(.45,.75,o(y*8+3,b*8+1)),oe=G(.38,.72,x*.5+S*.5),se=f(y,b,C),ce=p(y,b,w),le=(se*.6+ce*.4)*(.3+oe*.7),ue=G(.3,.05,se)*oe,T=0,de=0,et=0;for(let{cells:e,stones:t,near:n}of m){let r=y*e,i=b*e;if(n[Math.floor(i)*e+Math.floor(r)])for(let n=Math.floor(i)-1;n<=Math.floor(i)+1;n++)for(let a=Math.floor(r)-1;a<=Math.floor(r)+1;a++){let o=t[(n+e)%e*e+(a+e)%e];if(!o)continue;let s=r-a-o.x,c=i-n-o.y,l=Math.abs(s*o.cos+c*o.sin),u=(c*o.cos-s*o.sin)*1.7;if(l>o.r*1.6||Math.abs(u)>o.r*1.6)continue;let d=(l**2.6+Math.abs(u)**2.6)**(1/2.6)/o.r*(.86+w*.28);if(et=Math.max(et,G(1.3,1,d)),d<1){let e=Math.min(1,(1-d)*2.6)*.8+.2*Math.max(0,u/o.r);e>T&&(T=Math.max(.06,e),de=o.tone)}}}let tt=b*9+(S-.5)*.9,nt=Math.floor(tt),rt=U(y*9+h[(nt%9+9)%9]*9+(C-.5)*.45+U(tt)*.3),it=G(.5,.72,s(y*9+2,b*9+5)),at=(rt*.35+G(.12,0,rt)*.35*G(.02,.2,U(tt)))*it,ot=G(.05,0,rt)*it,E=0;for(let e of i){if(b>e.top||b<e.top-e.length)continue;let t=(e.top-b)/e.length;if(Math.abs(U(y-e.x+.5)-.5)>.2)continue;let n=e.x+Math.sin(b*23+e.x*20)*e.sway+Math.sin(b*9+e.x*7)*e.sway*1.7;for(let r of e.fork&&t>.4?[n,n+(t-.4)*e.fork]:[n]){let n=Math.abs(U(y-r+.5)-.5),i=e.width*(1-t*.75);E=Math.max(E,G(i,i*.35,n))}}let st=(u(y*256,b*256)+d[(v*7+_*131)%d.length])*.5,D=Math.max(0,(w-.7)/.3),O=.7+ie+(S-.5)*.2+(C-.5)*.14+(st-.5)*.18-ae*.1+D*.14-ue*.13+le*.1-ot*.14+at*.08;O=Math.min(.98,O*(1-(T>.05?0:et*.2)))*(1-E*.38);let k=(_*e+v)*4;if(T>.05){let e=.5+de*.2+(st-.5)*.16+(w-.5)*.12+T*.1;t[k]=e*240,t[k+1]=e*230,t[k+2]=e*214}else t[k]=O*255,t[k+1]=O*235,t[k+2]=O*202;t[k+3]=255,n[_*e+v]=T*1.1-(T>.05?0:et*.3)+st*.12+D*.3-ae*.3-ue*.2+le*1.5+C*.7+at*1.1+E*.35,r[_*e+v]=T>.05?36+T*20:14+(1-S)*20+E*20}}return{diffuse:t,normal:b(n,e,4,r)}}function lc(e){return e===`chalk`?`chalk`:e===`mud`?`mud`:e===`sand`?`sand`:`soil`}var q={sprayReach:1.2,scorchDark:.3,sprayDark:{soil:.2,mud:.38,chalk:0,sand:0},sprayCover:{soil:.8,mud:.9,chalk:1,sand:.85},freshSlots:8,freshSeconds:60,minRadius:.8},uc=(e,t,n)=>{let r=Math.max(0,Math.min(1,(n-e)/(t-e)));return r*r*(3-2*r)},dc=64,el=new WeakMap;function tl(e){let t=el.get(e);if(t)return t;let n=Math.max(q.minRadius,e.radius),r=e.shape,i=new Float32Array(dc),a=new Float32Array(dc),o=e.id*2.399%(Math.PI*2);for(let e=0;e<dc;e++){let t=e/dc*Math.PI*2-Math.PI;i[e]=r?1+r.roughness*(Math.sin(t*3+r.phase)+.6*Math.sin(t*5-r.phase*.7)):1,a[e]=Math.max(0,Math.min(1,.5+.32*Math.sin(t*7+o)+.22*Math.sin(t*11-o*1.7)+.12*Math.sin(t*3+o*.6)))}let s=nl(e);return t=r?{cos:Math.cos(r.rotation),sin:Math.sin(r.rotation),rx:r.radiusX,rz:r.radiusZ,ox:r.offsetX,oz:r.offsetZ,rim:i,streak:a,reach2:s*s}:{cos:1,sin:0,rx:n,rz:n,ox:0,oz:0,rim:i,streak:a,reach2:s*s},el.set(e,t),t}function nl(e){return Math.max(q.minRadius,e.shape?.reach??e.radius)*(1+q.sprayReach)+.5}function rl(e){let t=nl(e),n=[];for(let r=Math.floor((e.x-t)/8);r<=Math.floor((e.x+t)/8);r++)for(let i=Math.floor((e.z-t)/8);i<=Math.floor((e.z+t)/8);i++)n.push(`${r},${i}`);return n}var il={spray:0,scorch:0};function al(e,t,n){let r=tl(e),i=t-e.x,a=n-e.z;if(i*i+a*a>r.reach2)return il;let o=i-r.ox,s=a-r.oz,c=(o*r.cos+s*r.sin)/r.rx,l=(-o*r.sin+s*r.cos)/r.rz,u=Math.min(63,Math.floor((Math.atan2(l,c)+Math.PI)/(Math.PI*2)*dc)),d=Math.hypot(c,l)/r.rim[u],f=1+q.sprayReach;if(d>=f)return il;let p=r.streak[u],m=1.05+(f-1.05)*(.35+.65*p);return{spray:uc(.82,1,d)*(1-uc(1,m,d))*(.6+.4*p),scorch:1-uc(.75,1.12,d)}}var ol=class{byPatch=new Map;seen=new Set;add(e){if(this.seen.has(e.id))return[];this.seen.add(e.id);let t=rl(e);for(let n of t){let t=this.byPatch.get(n);t||this.byPatch.set(n,t=[]),t.push(e)}return t}near(e){return this.byPatch.get(e)}clear(){this.byPatch.clear(),this.seen.clear()}};function sl(e,t,n,r,i){if(!n?.length)return t;let a=Float32Array.from(t),o=q.sprayDark[r],s=q.sprayCover[r],c=e.length/3,l=n.map(e=>({c:e,reach:nl(e)})),u=new Map;for(let t=0;t<c;t++){let n=e[t*3],c=e[t*3+2],d=Math.round(n*64)*1048576+Math.round(c*64),f=u.get(d);if(f===void 0){let e=0,t=0;for(let{c:r,reach:i}of l){if(Math.abs(n-r.x)>i||Math.abs(c-r.z)>i)continue;let a=al(r,n,c);a.spray>e&&(e=a.spray),a.scorch>t&&(t=a.scorch)}f=Math.round(e*1e3)*1024+Math.round(t*1e3),u.set(d,f)}if(!f)continue;let p=Math.floor(f/1024)/1e3,m=f%1024/1e3;if(p<=.001&&m<=.001)continue;let h=t*4,g=(1-q.scorchDark*m)*(1-o*p);if(a[h]*=g,a[h+1]*=g,a[h+2]*=g,!i)continue;let _=a[h+3];r===`chalk`?a[h+3]=Math.max(_,Math.min(2,p*3*s)):a[h+3]=Math.max(_,Math.min(1,p*s))}return a}function cl(e,t,n,r=new Float32Array(q.freshSlots*4)){return r.fill(0),e.map(e=>({...e,age:t-e.bornAt})).filter(e=>e.age>=0&&e.age<q.freshSeconds).sort((e,t)=>Math.hypot(e.crater.x-n.x,e.crater.z-n.z)-Math.hypot(t.crater.x-n.x,t.crater.z-n.z)).slice(0,q.freshSlots).forEach((e,t)=>{let n=e.age/q.freshSeconds;r[t*4]=e.crater.x,r[t*4+1]=e.crater.z,r[t*4+2]=Math.max(q.minRadius,e.crater.shape?.reach??e.crater.radius)*1.15,r[t*4+3]=1-n*n*(3-2*n)}),r}var ll=e=>e-Math.floor(e),ul=(e,t,n)=>ll(Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453);function dl(e=512,t=!1){return S(eu(e,t))}function*eu(e=512,t=!1){let n=new Uint8Array(e*e*4),r=new Uint8Array(n.length),i=new Uint8Array(e*e),a=Float64Array.from({length:324},(e,t)=>ul(t%18,Math.floor(t/18),18)),o=Float64Array.from({length:324},(e,t)=>ul(t%18+39,Math.floor(t/18)+17,18)),s=new Float32Array(e*e);for(let c=0;c<e;c++)for(let l=0;l<e;l++){l===0&&c%16==0&&(yield);let u=l/e,d=c/e,f=u*18+(x(u*8,d*8,8)-.5)*1.2,p=d*18+(x(u*8+3,d*8+7,8)-.5)*1.2,m=9,h=9;for(let e=-1;e<=1;e++)for(let t=-1;t<=1;t++){let n=Math.floor(f)+t,r=Math.floor(p)+e,i=(r+18)%18*18+(n+18)%18,s=f-n-a[i],c=p-r-o[i],l=Math.sqrt(s*s+c*c);l<m?(h=m,m=l):h=Math.min(h,l)}let g=Math.max(0,1-(h-m)/.1)*Math.max(0,(x(u*8+3,d*8,8)-.35)/.65),_=x(u*128,d*128,128),v=x(u*8,d*8,8),y=Math.max(0,(x(u*64+11,d*64,64)-.72)/.28),b=Math.max(0,1-m/.68),S=Math.min(.98,.45+v*.3+b*b*.16+_*.16-g*.12+y*.2),C=(c*e+l)*4;if(t){let e=Math.abs(Math.sin(d*Math.PI*8+v*.8)),t=e<.1&&y>.1||y>.8,r=Math.min(1,.86+v*.06+_*.06-g*.06-(e<.05&&v>.45?.06:0));n[C]=(t?.3:r)*255,n[C+1]=t?76.5:r*250,n[C+2]=t?.32*255:r*236}else n[C]=S*255,n[C+1]=S*235,n[C+2]=S*202;n[C+3]=255,s[c*e+l]=b*b*.55-g*.08+_*.14+y*.4;let w=15+(1-v)*24+g*28;r[C]=r[C+1]=r[C+2]=i[c*e+l]=w,r[C+3]=255}return{diffuse:n,normal:b(s,e,3,i),gloss:r}}var tu=`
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
${g}
uniform vec3 material_diffuse;
uniform sampler2D chalkDiffuse;
uniform float chalkLine;
// Multiplies exposed soil on steep faces: Gallipoli's gully sides and trench
// walls are pale yellow clay and sandstone under the scrub. White elsewhere.
uniform vec3 cutTint;
uniform vec4 freshCraters[${q.freshSlots}];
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
  for (int i = 0; i < ${q.freshSlots}; i++) {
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
`,nu=`
uniform float material_gloss;
void getGlossiness() {
  float oldGloss = texture2DBias({STD_GLOSS_TEXTURE_NAME}, {STD_GLOSS_TEXTURE_UV}, {STD_TEXTURE_BIAS}).r;
  float exposed = max(clamp(vVertexColor.a, 0.0, 1.0), smoothstep(0.35, 0.8, 1.0 - abs(dVertexNormalW.y)));
  dGlossiness = material_gloss * mix(oldGloss, earthGlossiness, exposed) + 0.0000001;
}
`,ru=`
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
`,iu=e=>e===`low`?[18,26]:[30,42],J={most:4},au=`
uniform float bmGlowCount;
uniform vec4 bmGlowAt[${J.most}]; // as the camera sees it, and its reach
uniform vec4 bmGlowTint[${J.most}]; // light on things, and in the air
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
  for (int i = 0; i < ${J.most}; i++) {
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
`,ou=[],su=class{lights=ou;at=new Float32Array(J.most*4);tint=new Float32Array(J.most*4);view=new Float32Array(2);last=0;ids;constructor(e){this.ids=[`bmGlowCount`,`bmGlowAt[0]`,`bmGlowTint[0]`,`bmGlowView`,`bmGlowRise`].map(t=>e.scope.resolve(t)),this.ids[0].setValue(0),this.ids[1].setValue(this.at),this.ids[2].setValue(this.tint),this.ids[3].setValue(this.view),this.ids[4].setValue(0)}set(e){this.lights=e}aim(e){let t=Math.min(this.lights.length,J.most),n=0;for(let e=0;e<t;e++)n+=this.lights[e].r;if(this.ids[0].setValue(t),this.ids[4].setValue(+(n>this.last)),this.last=n,!t)return;let r=e.viewMatrix.data,i=e.projectionMatrix.data;this.view[0]=1/i[0],this.view[1]=1/i[5];for(let e=0;e<t;e++){let{x:t,y:n,z:i,reach:a,r:o,g:s,b:c,air:l}=this.lights[e];for(let a=0;a<3;a++)this.at[e*4+a]=r[a]*t+r[4+a]*n+r[8+a]*i+r[12+a];this.at[e*4+3]=a,this.tint.set([o,s,c,l],e*4)}this.ids[1].setValue(this.at),this.ids[2].setValue(this.tint),this.ids[3].setValue(this.view)}},cu=new WeakMap;function lu(e){let t=cu.get(e);return t||cu.set(e,t=new su(e)),t}function uu(e){e.diffuse=M(`#0b0f12`),e.emissive=M(`#000000`),e.specular=M(`#a9b4bd`),e.gloss=.88}function du(e){let t=e.texture(`lamp haze`,64,64,()=>{let e=new Uint8Array(16384);for(let t=0;t<4096;t++){let n=Math.hypot(t%64+.5-32,Math.floor(t/64)+.5-32)/32,r=Math.max(0,1-n)**2.4;e.fill(Math.round(r*255),t*4,t*4+4)}return e},!1),n=new ot;return n.diffuse=M(`#000000`),n.emissive=M(`#ffa552`),n.useLighting=!1,n.useSkybox=!1,n.opacityMap=t,n.opacityMapChannel=`a`,n.blendType=6,n.depthWrite=!1,n.cull=0,n.update(),n}var ed=e=>e.graphicsDevice;function td(e,t,n,i=[]){i.length=0;for(let a of e){let e=et(a,t);if(!e)continue;let o=r(n,a.team);i.push({...e,yaw:Math.atan2(a.dir.x,-a.dir.z),roll:Math.max(-1,Math.min(1,(t-(a.start+a.end)/2)/90))*.35,prop:t*4,type:o===`german`||o===`ottoman`?nt.cross:o===`french`?nt.cocarde:nt.roundel,id:1e3+a.id})}return i}function nd(e,t,n=[]){for(let r of e??[]){let e=r.side===`wreck`?0:Math.max(-1,Math.min(6,t-r.at));n.push({x:r.x+r.vx*e,y:r.y+r.vy*e,z:r.z+r.vz*e,yaw:r.yaw+r.turn*e,roll:r.roll,pitch:r.pitch,vx:r.vx*30,vy:r.vy*30,vz:r.vz*30,prop:r.side===`wreck`?.6:t*4,type:r.side===`theirs`?nt.cross:it,id:2e3+r.id})}return n}function rd(e,t){let n=0;for(let r of e)n=Math.max(n,1.4/(1+(Math.hypot(r.x-t.x,r.y-t.y,r.z-t.z)/55)**2));return n}var id=[`auto`,`low`,`medium`,`high`],ad={low:{postProcessing:!1,ssao:!1,samples:1,cascades:1,shadowDistance:55,shadowResolution:1024},medium:{postProcessing:!0,ssao:{scale:.5,samples:8},samples:2,cascades:2,shadowDistance:90,shadowResolution:2048},high:{postProcessing:!0,ssao:{scale:.5,samples:8},samples:2,cascades:3,shadowDistance:120,shadowResolution:2048}},od={...ad.medium,ssao:{scale:.25,samples:8},shadowDistance:ad.low.shadowDistance,shadowResolution:ad.low.shadowResolution,pixelRatio:.75},sd=(e,t=!1)=>t&&e===`medium`?od:ad[e],cd=e.quality;function ld(e){return id.includes(e??``)?e:void 0}var ud=class e{static settleMs=2500;static windowMs=4e3;static budgetMs=20;static hitchMs=25;static hitchShare=.08;static passes=6;static tooSlowMs=28;tooSlow=!1;quality=`high`;done=!1;frames=[];elapsed=0;passed=0;frame(t){if(this.done||!(t>0)||t>250||(this.elapsed+=t,this.elapsed<e.settleMs)||(this.frames.push(t),this.elapsed<e.settleMs+e.windowMs))return null;let n=[...this.frames].sort((e,t)=>e-t),r=n[Math.floor(n.length/2)],i=n.filter(t=>t>e.hitchMs).length/n.length;return this.frames=[],this.elapsed=0,this.quality===`low`?(this.tooSlow=r>e.tooSlowMs,this.done=!0,null):r<=e.budgetMs&&(this.quality!==`high`||i<=e.hitchShare)?(this.done=++this.passed>=e.passes,null):(this.passed=0,this.quality=this.quality===`high`?`medium`:`low`,this.quality)}},dd=e=>e*e*(3-2*e),Y=(e,t,n)=>e+(t-e)*n,ef=(e,t)=>e.sunPath?dd(Math.min(1,Math.max(0,t/e.sunPath.seconds))):0;function tf(e,t,n,r=1){let i=n??e,a=ef(i,t),o=i.sunPath,s=y(i.sun.color),c=o?y(o.color):s,l={elevation:o?Y(i.sun.elevation,o.elevation,a):i.sun.elevation,azimuth:o?Y(i.sun.azimuth,o.azimuth,a):i.sun.azimuth,intensity:o?Y(i.sun.intensity,o.intensity,a):i.sun.intensity,color:[0,1,2].map(e=>Y(s[e],c[e],a)),shadowStrength:o?Y(i.sun.shadowStrength,o.shadowStrength,a):i.sun.shadowStrength,fogStart:i.fog.start,fogEnd:i.fog.end};if(n){let t=Math.max(0,Math.min(1,1-r))*.4,i=y(e.sun.color);l.intensity=Y(l.intensity,e.sun.intensity,t),l.shadowStrength=Y(l.shadowStrength,e.sun.shadowStrength,t*.8),l.color=l.color.map((e,n)=>Y(e,i[n],t)),l.fogStart=Y(n.fog.start,e.fog.start,t),l.fogEnd=Y(n.fog.end,e.fog.end,t);let a=Math.max(0,r-.9)*10;l.fogEnd*=1-.12*a}return l}var nf={from:3,full:16};function rf(e,t,n){let r=c(t,e.seconds);if(n===void 0)return r;let i=dd(Math.min(1,Math.max(0,(n-nf.from)/(nf.full-nf.from))));return Math.max(r,i)}var af=new Map;function X(e){let t=af.get(e);return t||af.set(e,t=y(e)),t}function of(e,t,n){let r=e===0?[1,-n,-t]:e===1?[-1,-n,t]:e===2?[t,1,n]:e===3?[t,-1,-n]:e===4?[t,-n,1]:[-t,-n,-1],i=Math.hypot(r[0],r[1],r[2]);return[r[0]/i,r[1]/i,r[2]/i]}var sf=(e,t)=>{let n=Math.imul(e,374761393)+Math.imul(t,668265263);return(((n=Math.imul(n^n>>>13,0x4bf19f61))^n>>>16)>>>0)/0xffffffff};function cf(e,t){let n=Math.floor(e),r=Math.floor(t),i=e-n,a=t-r,o=i*i*(3-2*i),s=a*a*(3-2*a),c=sf(n,r),l=sf(n+1,r),u=sf(n,r+1),d=sf(n+1,r+1);return c+(l-c)*o+(u-c)*s+(c-l-u+d)*o*s}var lf=(e,t)=>cf(e,t)*.5+cf(e*2.03+17,t*2.03+5)*.25+cf(e*4.1+3,t*4.1+29)*.15+cf(e*8.3+11,t*8.3+7)*.1,uf=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},Z=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n];function df(e,t,n){let r=X(e.sky.zenith),i=X(e.sky.horizon),a=X(e.sky.ground),o=t[1];if(o<0){let r=Z(i,a,.6*uf(0,.3,-o)),s=e.cloudSea;if(!s)return r;let c=-o+.04,l=lf(t[0]/c*s.scale,t[2]/c*s.scale),u=Math.max(0,t[0]*n[0]+t[2]*n[2])/Math.max(.2,Math.hypot(n[0],n[2]));return Z(i,Z(X(s.shade),X(s.top),uf(.3,.72,l)*(.75+.25*u)),uf(.01,.22,-o))}let s=Z(i,r,1-(1-o)**2.6),c=Math.max(0,t[0]*n[0]+t[1]*n[1]+t[2]*n[2]),l=o+.12,u=lf(t[0]/l*1.6,t[2]/l*1.6),d=e.sky.clouds,f=uf(1-d-.05,1-d+.35,u)*uf(.02,.25,o),p=Z(Z(X(e.sky.cloud),i,.35),X(e.sky.cloud),.6+.4*c);if(s=Z(s,p,f*.9),e.moonlit){let n=1-f,r=sf(Math.floor(t[0]*150)+Math.floor(t[1]*150)*977,Math.floor(t[2]*150));r<.004*e.moonlit.stars&&(s=Z(s,[.72,.8,.94],n**3*uf(.06,.3,o)*(.12+.8*(r/(.004*e.moonlit.stars))**3)*(1-c**8)));let i=f*(1-f)*4;s=Z(s,X(e.moonlit.rim),Math.min(1,i*(.1+.75*c**5)+f*.18*c**3))}let m=X(e.sky.glow),h=1-f*.85,g=c**6*.35*(.4+.6*h)+c**400*.9*h,_=e=>Math.min(1,s[e]+(m[e]-s[e]*.4)*g);return[_(0),_(1),_(2)]}var ep=e=>e<=.04045?e/12.92:((e+.055)/1.055)**2.4,tp=e=>e<=.0031308?e*12.92:1.055*e**(1/2.4)-.055;function*np(e,t,n=256,r=1,i=32){let a=[];for(let o=0;o<6;o++){let s=new Uint8Array(n*n*4);for(let a=0;a<n;a++){a%i===0&&(yield`sky`);for(let i=0;i<n;i++){let c=of(o,(i+.5)/n*2-1,(a+.5)/n*2-1),l=df(e,[-c[0],c[1],c[2]],t),u=(a*n+i)*4;for(let e=0;e<3;e++)s[u+e]=Math.round(Math.min(1,tp(ep(l[e])*r))*255);s[u+3]=255}}a.push(s)}return a}var rp=class{capacity;positions;colors;uvs;indices;count=0;right=[1,0,0];up=[0,1,0];constructor(e){if(this.capacity=e,!Number.isInteger(e)||e<1||e*4>65535)throw Error(`Invalid billboard capacity`);this.positions=new Float32Array(e*12),this.colors=new Uint8Array(e*16).fill(255),this.uvs=new Float32Array(e*8),this.indices=new Uint16Array(e*6);for(let t=0;t<e;t++)this.uvs.set([0,0,1,0,1,1,0,1],t*8),this.indices.set([t*4,t*4+1,t*4+2,t*4,t*4+2,t*4+3],t*6)}begin(e,t){this.count=0,this.right=[e[0],e[1],e[2]],this.up=[t[0],t[1],t[2]]}add(e,t,n,r,i,a=0,o=1){if(this.count>=this.capacity||o<=0)return;let s=a*Math.PI/180,c=Math.cos(s),l=Math.sin(s),u=this.right,d=this.up,f=[(u[0]*c+d[0]*l)*r/2,(u[1]*c+d[1]*l)*r/2,(u[2]*c+d[2]*l)*r/2],p=[(d[0]*c-u[0]*l)*i/2,(d[1]*c-u[1]*l)*i/2,(d[2]*c-u[2]*l)*i/2],m=this.positions,h=this.count*12,g=[[-1,-1],[1,-1],[1,1],[-1,1]];for(let r=0;r<4;r++){let[i,a]=g[r];m[h+r*3]=e+f[0]*i+p[0]*a,m[h+r*3+1]=t+f[1]*i+p[1]*a,m[h+r*3+2]=n+f[2]*i+p[2]*a,this.colors[this.count*16+r*4+3]=Math.round(Math.min(1,o)*255)}this.count++}end(){return this.positions.fill(0,this.count*12),this.count}},ip={least:4},ap=`float stepCount = uFogScatterParams.y;`;function op(e,t=ip.least){if(e.includes(ap)&&e.includes(`float rayLength = min(`))return e.replace(ap,`float stepCount = max(min(${t.toFixed(1)}, uFogScatterParams.y), ceil(uFogScatterParams.y * sqrt(rayLength / uFogParams.w)));`)}function sp(e){let t=j(e),n=t?.get(`volumetricFogPS`),r=n&&op(n);return!t||!r?!1:(t.set(`volumetricFogPS`,r),!0)}var cp={stopUnder:32,widths:[2.2,4.9,9.5,24],smallest:64};function lp(e,t,n=cp){let r=Math.min(e,t),i=0;if(r<n.smallest)return 0;do r=Math.floor(r/2),i++;while(r>=n.stopUnder);return i}var up=e=>{let t=0;for(let n=0;n<e;n++)t+=4**-n;return Math.sqrt(t)},dp=e=>e.toFixed(5),em=(e=cp.widths)=>`
uniform sampler2D sourceTexture;
varying vec2 uv0;
void main() {
  ivec2 size = textureSize(sourceTexture, 0);
  ivec2 here = ivec2(gl_FragCoord.xy);
  const vec4 falloff = vec4(${e.map(e=>dp(-1/(2*e*e))).join(`, `)});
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
`,tm=e=>`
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
  gl_FragColor = vec4(${Array.from({length:e},(e,t)=>`tent(bmGlow${t}, ${dp(up(t+1))})`).join(` + `)}, 1.0);
}
`,nm=class extends en{textures;ids;constructor(e,t,n,r,i){super(e),this.textures=i,j(e).set(`${t}PS`,n),this.shader=O.createShader(e,{uniqueName:t,attributes:{aPosition:on},vertexChunk:`quadVS`,fragmentChunk:`${t}PS`}),this.ids=r.map(t=>e.scope.resolve(t))}execute(){this.ids.forEach((e,t)=>e.setValue(this.textures[t])),super.execute()}};function rm(e,t){if(!e||!t.isWebGL2||!j(t)||!O||[`frameUpdate`,`calcMipLevels`,`createRenderPasses`,`destroyRenderPasses`,`destroyRenderTargets`].some(t=>typeof e[t]!=`function`))return!1;let n=e.frameUpdate.bind(e),r=e.calcMipLevels.bind(e),i=e.createRenderPasses.bind(e),a=!1;return e.frameUpdate=()=>{let{width:t,height:r}=e._sourceTexture,i=lp(t,r)>0;i!==a&&(e.destroyRenderPasses(),e.destroyRenderTargets(1),a=i),n()},e.calcMipLevels=(e,t,n)=>a?lp(e,t)+1:r(e,t,n),e.createRenderPasses=n=>{if(!a)return i(n);let r=n-1,o=e.renderTargets,s=o[r-1].colorBuffer,c=o[r];i(r);for(let t of e.beforePasses.splice(r))t.destroy();let l=new nm(t,`BmGlowWide`,em(),[`sourceTexture`],[s]);l.init(c,{resizeSource:s,scaleX:1,scaleY:1}),l.setClearColor(ut.BLACK);let u=[...o.slice(1,r-1),c].map(e=>e.colorBuffer),d=new nm(t,`BmGlowLayers${u.length}`,tm(u.length),u.map((e,t)=>`bmGlow${t}`),u);d.init(o[0]),d.blendState=st.ADDBLEND,e.beforePasses.push(l,d)},!0}var im={start:30,end:60},am=`ao = pow(ao, uPower);`,om=`void main()`,sm=`vec3 normal = computeViewSpaceNormal(origin, uv);`;function cm(e,t=im){if(!e.includes(am)||!e.includes(`highp vec3 origin`)||!e.includes(sm)||!e.includes(om))return;let[n,r]=[t.start.toFixed(1),t.end.toFixed(1)];return e.replace(om,`${ni}
${om}`).replace(am,`${am}
		ao = mix(ao, 1.0, smoothstep(${n}, ${r}, abs(origin.z)));
		ao = mix(ao, 1.0, bmVeil(origin).x);`).replace(sm,`if (abs(origin.z) >= ${r}) {
			gl_FragColor = vec4(1.0);
			return;
		}
		${sm}`)}function lm(e,t,n){let r=j(t),i=O;if(!e||!r||!i)return!1;let a=r.get(`ssaoPS`),o=a&&cm(a);if(!o)return!1;r.set(`ssaoFadedPS`,o);let s=new Map,c=i.addScreenDepthChunkDefines(n.shaderParams,s);return e.shader=i.createShader(t,{uniqueName:`SsaoFadedShader${c}`,attributes:{aPosition:on},vertexChunk:`quadVS`,fragmentChunk:`ssaoFadedPS`,fragmentDefines:s}),!0}var um={viewModelDepth:1.15,stillBlend:.09,movingBlend:.22,fastPixels:24,jumpPixels:48,edgeFade:.8,clipSigma:1.25,extraSharpness:.1,jitter:1},Q=e=>e.toFixed(4);function dm(e=um){return`
#include "sampleCatmullRomPS"
#include "screenDepthPS"
${ci}
${au}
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
  bool viewModel = nearest < ${Q(e.viewModelDepth)};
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
  history = clipToBox(mean - ${Q(e.clipSigma)} * sigma, mean + ${Q(e.clipSigma)} * sigma, history);

  float pixels = length((uv0 - historyUv) * textureSize);
  float blend = mix(${Q(e.stillBlend)}, ${Q(e.movingBlend)}, clamp(pixels / ${Q(e.fastPixels)}, 0.0, 1.0));
  // What was there before a burst is too dark now: kept, it left dark specks in the grass.
  float fresh = max(blend, bmGlowRise * clamp(lit.r * 8.0, 0.0, 1.0));
  float wCurrent = fresh / (1.0 + current.x);
  float wHistory = (1.0 - fresh) / (1.0 + history.x);
  vec3 resolved = (current * wCurrent + history * wHistory) / (wCurrent + wHistory);
  // No clipping box holds the edges, so what they were must go at once where
  // nothing is broken now, and wherever the view has jumped.
  float renew = pixels > ${Q(e.jumpPixels)} ? 1.0 : broken ? blend : ${Q(e.edgeFade)};
  gl_FragColor = vec4(max(fromYCoCg(resolved), vec3(0.0)), clamp(mix(before.a, edge, renew), -1.0, 1.0));
}
`}function eh(e,t){e.historyTextures.forEach((n,r)=>{e.historyRenderTargets[r].destroy(),n.destroy();let i=e.historyTextures[r]=new A(t,{name:`TAA history with edges ${r}`,width:4,height:4,format:12,mipmaps:!1,minFilter:1,magFilter:1,addressU:1,addressV:1});e.historyRenderTargets[r]=new D({colorBuffer:i,depth:!1})}),e.historyTexture=e.historyTextures[0],e.init(e.historyRenderTargets[0],{resizeSource:e.sourceTexture})}function th(e,t,n){let r=j(t),i=O;if(!e||!r||!i||typeof e.before!=`function`||!r.get(`sampleCatmullRomPS`)||!r.get(`screenDepthPS`))return!1;r.set(`bmTaaResolvePS`,dm());let a=new Map,o=i.addScreenDepthChunkDefines(n.shaderParams,a);e.shader=i.createShader(t,{uniqueName:`BmTaaResolveShader${o}`,attributes:{aPosition:on},vertexChunk:`quadVS`,fragmentChunk:`bmTaaResolvePS`,fragmentDefines:a}),e.historyTextures.length&&eh(e,t);let s=t.scope.resolve(`taaFresh`),c=e.before.bind(e),l=0,u=0;return e.before=()=>{c(),lu(t).aim(n.camera);let{width:r,height:i}=e.sourceTexture;s.setValue(+(r!==l||i!==u)),l=r,u=i},!0}var nh=typeof location<`u`&&new URLSearchParams(location.search).has(`depthPrepass`);function rh(e){let t=an?.prototype;return!nh&&e.isWebGL2&&!!t&&[`createRenderTarget`,`setupScenePrepass`,`setupScenePass`,`setupSsaoPass`,`sanitizeOptions`,`frameUpdate`,`reset`].every(e=>typeof t[e]==`function`)}var ih=class extends an{get hooks(){return this}wantsResolvedDepth(){let e=this.hooks.options;return!!e&&e.prepassEnabled&&!e.stencil&&e.ssaoType!==`lighting`}sanitizeOptions(e){let t=super.sanitizeOptions(e);return t.sceneTextureDepth&&t.samples===1&&!t.stencil&&t.ssaoType!==`lighting`&&(t.sceneTextureDepth=!1,t.prepassEnabled=!0),t}createRenderTarget(e,t,n,r,i){if(e!==`SceneColor`||!t||!this.wantsResolvedDepth())return super.createRenderTarget(e,t,n,r,i);let a=this.app.graphicsDevice,o=super.createRenderTarget(e,!1,!1,r,i),s=[...o._colorBuffers];return o.destroy(),this.resolvedDepth=new A(a,{name:`SceneResolvedDepth`,width:4,height:4,format:16,mipmaps:!1,minFilter:0,magFilter:0,addressU:1,addressV:1}),new D({name:e,colorBuffers:s,depthBuffer:this.resolvedDepth,samples:r})}setupScenePrepass(e){if(!this.resolvedDepth)return super.setupScenePrepass(e);let t=this.cameraComponent.shaderParams;t.sceneDepthMapLinear=!1,t.sceneDepthMapPacked=!1,t.sceneDepthMapReciprocal=!1}setupScenePass(e){let t=super.setupScenePass(e),n=this.hooks.scenePass;return this.resolvedDepth&&n&&(n.depthStencilOps.storeDepth=!0,n.depthStencilOps.resolveDepth=!0),t}setupSsaoPass(e){super.setupSsaoPass(e),lm(this.hooks.ssaoPass,this.app.graphicsDevice,this.cameraComponent)}setupBloomPass(e,t){super.setupBloomPass(e,t),L(`shortbloom`)&&rm(this.hooks.bloomPass,this.app.graphicsDevice)}setupVolumetricFogPass(e){this.resolvedDepth&&e.samples===1&&(this.hooks.rtSceneColor??=new D({name:`SceneColorOnly`,colorBuffers:[this.hooks.sceneTexture],depth:!1})),super.setupVolumetricFogPass(e),L(`shaftsteps`)&&sp(this.app.graphicsDevice)}setupTaaPass(e){let t=super.setupTaaPass(e),n=this.hooks.taaPass;return th(n,this.app.graphicsDevice,this.cameraComponent),n?.historyTexture??t}frameUpdate(){if(super.frameUpdate(),this.eyePass?.turn(),!this.resolvedDepth)return;let e=this.hooks.scenePass,t=e.options.resizeSource??this.app.graphicsDevice.backBuffer;this.hooks.rtSceneColor?.resize(Math.floor(t.width*e.scaleX),Math.floor(t.height*e.scaleY));let n=this.app.graphicsDevice;n.scope.resolve(`uSceneDepthMap`).setValue(this.resolvedDepth),this.cameraComponent.camera.publishSceneDepthMap?.(this.resolvedDepth,n.renderVersion)}collectPasses(){let e=super.collectPasses(),t=this.hooks,n=this.app.graphicsDevice;if(!sr()||!ei(n)||!t.sceneTexture)return e;this.eyePass??=new ti(n,t.sceneTexture);let r=e.indexOf(t.composePass);return e.splice(r<0?e.length:r,0,this.eyePass),e}reset(){this.eyePass?.destroy(),this.eyePass=null,this.resolvedDepth=null,super.reset()}},ah=class extends cn{createRenderPass(){let e=this;return rh(e.app.graphicsDevice)?new ih(e.app,this,e.cameraComponent,e.options):super.createRenderPass()}get eyePass(){let e=this.renderPassCamera;return e instanceof ih?e.eyePass??void 0:void 0}get sceneTarget(){let e=this.renderPassCamera;return e?.sceneTexture&&{format:e.sceneTexture.format,samples:e.options?.samples??1}}get resolvedDepth(){let e=this.renderPassCamera;return e instanceof ih&&!!e.resolvedDepth&&!e.prePass}};function oh(e,t=!0){return t?{bloom:e?.5:.45,bloomThreshold:e?.65:.8,sharpness:.2,grain:e?.022:.014,dither:!0}:{bloom:0,bloomThreshold:0,sharpness:0,grain:0,dither:!1}}var sh=()=>{let e=typeof location>`u`?null:new URLSearchParams(location.search).get(`bloom`),[t,n]=(e??``).split(`,`).map(Number);return e===null||!Number.isFinite(t)?void 0:{intensity:Math.max(0,t),threshold:Number.isFinite(n)?Math.max(0,n):void 0}},ch=()=>typeof location>`u`||new URLSearchParams(location.search).get(`finish`)!==`0`;function lh(e){if(e.grain<=0&&!e.dither)return{declarations:``,end:``};let t=[`{`,`  vec3 finishG = pow(max(result, vec3(0.0)), vec3(1.0 / 2.2));`,`  vec2 finishPx = gl_FragCoord.xy;`];return e.grain>0&&t.push(`  vec2 finishSeed = finishPx + fract(uFinishTime * vec2(7.31, 3.17)) * vec2(311.7, 173.3);`,`  float finishN = finishHash(finishSeed) + finishHash(finishSeed + 57.3) - 1.0;`,`  float finishL = dot(finishG, vec3(0.299, 0.587, 0.114));`,`  finishG += finishN * ${e.grain.toFixed(4)} * mix(1.0, 0.3, smoothstep(0.25, 0.9, finishL)) * (0.35 + 0.65 * smoothstep(0.0, 0.08, finishL));`),e.dither&&t.push(`  finishG += (finishHash(finishPx * 1.37 + 11.0) + finishHash(finishPx * 0.71 + 3.0) - 1.0) / 255.0;`),t.push(`  result = pow(max(finishG, vec3(0.0)), vec3(2.2));`,`}`),{declarations:`
uniform float uFinishTime;
float finishHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`,end:t.join(`
`)}}var uh=new WeakSet;function dh(e,t,n){let r=sh();t.bloom.intensity=r?.intensity??n.bloom,t.bloom.threshold=r?.threshold??n.bloomThreshold,t.rendering.sharpness=n.sharpness;let i=e.graphicsDevice,a=j(i);if(!a)return;let o=lh(n);if(a.set(`composeDeclarationsPS`,li+o.declarations),a.set(`composeMainEndPS`,ui+o.end),n.grain>0&&!uh.has(e)){uh.add(e);let t=i.scope.resolve(`uFinishTime`),n=0;e.on(`update`,e=>{n=(n+e)%1e3,t.setValue(n)})}}var eg={pictures:16,patience:240},tg=class{device;timer;times=[];waiting=[];asked=!1;open=!1;seen=0;constructor(e,t){this.device=e,this.timer=t}ask(){return this.timer?(this.asked=!0,this.times.length>=eg.pictures?[...this.times].sort((e,t)=>e-t)[this.times.length>>1]:this.seen>eg.patience?null:void 0):null}rest(){this.asked=!1,this.times=[],this.seen=0}begin(){let{gl:e,gpuProfiler:t}=this.device;if(!e||!this.timer||t?.enabled||(this.collect(e,this.timer),!this.asked||this.times.length+this.waiting.length>=eg.pictures))return;let n=e.createQuery();n&&(e.beginQuery(this.timer.TIME_ELAPSED_EXT,n),this.waiting.push(n),this.open=!0)}end(){this.asked&&this.seen++;let{gl:e,gpuProfiler:t}=this.device;t?.enabled?this.asked&&t.frameTime&&this.times.push(t.frameTime):this.open&&e.endQuery(this.timer.TIME_ELAPSED_EXT),this.open=!1}collect(e,t){if(!this.waiting.length)return;let n=e.getParameter(t.GPU_DISJOINT_EXT);for(;this.waiting.length&&(n||e.getQueryParameter(this.waiting[0],e.QUERY_RESULT_AVAILABLE));){let t=this.waiting.shift();!n&&this.asked&&this.times.push(e.getQueryParameter(t,e.QUERY_RESULT)/1e6),e.deleteQuery(t)}}},ng=new WeakMap;function rg(e){let t=ng.get(e);if(!t){let n=e.graphicsDevice;t=new tg(n,n.gl?.getExtension(`EXT_disjoint_timer_query_webgl2`)??null),e.on(`prerender`,t.begin,t),e.on(`postrender`,t.end,t),ng.set(e,t)}return t}var ig={maxPixelRatio:2,targetFps:60,steps:4,window:45,missAt:1.12,pacedMissAt:1.06,bigMissAt:1.6,keepAt:1.04,keepWindows:2,barMs:8e3,maxBarMs:12e4,fits:1.1,fitsAgain:.8,askAgainMs:1e4},ag=[240,165,144,120,100,90,75,60,50,30];function og(e){let t=1e3/60;for(let n of ag)Math.abs(1e3/n-e)<Math.abs(t-e)&&(t=1e3/n);return t}var sg=(e,t=ig)=>Math.max(1,Math.min(t.maxPixelRatio,e||1)),cg=class{maxRatio;rules;gauge;floor;level=0;samples=[];refreshMs;kept=0;clock=0;barredUntil=new Map;barMs;dropped=new Set;constructor(e,t=ig,n){this.maxRatio=e,this.rules=t,this.gauge=n,this.maxRatio=Math.max(1,e),this.floor=1/this.maxRatio,this.barMs=t.barMs}get scale(){return this.scaleAt(this.level)}scaleAt(e){return this.floor>=1?1:this.floor+(1-this.floor)*e/this.rules.steps}fits(e,t){let n=this.gauge?this.gauge.ask():null;if(n===void 0)return;let r=(this.scaleAt(e)/this.scale)**2;return n===null||n*r<=t*(this.dropped.has(e)?this.rules.fitsAgain:this.rules.fits)}get pixelRatio(){return this.scale*this.maxRatio}get room(){return{less:this.level>0,more:this.floor<1&&this.level<this.rules.steps}}get refresh(){return this.refreshMs}frame(e,t,n,r=!1){if(!(e>0)||e>250||(this.clock+=e,this.samples.push(e),this.samples.length<this.rules.window))return;let i=[...this.samples].sort((e,t)=>e-t),a=this.samples.reduce((e,t)=>e+t,0)/this.samples.length;this.samples=[];let o=og(i[Math.floor(i.length*.1)]);if(this.refreshMs=Math.min(this.refreshMs??o,o),!t||this.floor>=1){this.kept=0,this.gauge?.rest();return}let s=n??Math.max(this.refreshMs,1e3/this.rules.targetFps),c=n?this.rules.pacedMissAt:this.rules.missAt,l=this.level;if(a>s*c&&this.level>0){let e=a>s*this.rules.bigMissAt?2:1;this.barredUntil.set(this.level,this.clock+this.barMs),this.dropped.add(this.level),this.barMs=Math.min(this.rules.maxBarMs,this.barMs*2),this.level=Math.max(0,this.level-e),this.kept=0}else if(a<s*this.rules.keepAt&&!r){this.kept++;let e=this.level+1;if(this.kept>=this.rules.keepWindows&&e<=this.rules.steps&&(this.barredUntil.get(e)??0)<=this.clock){let t=this.fits(e,s);if(t===void 0)return;t?this.level=e:this.barredUntil.set(e,this.clock+this.rules.askAgainMs),this.kept=0}}else this.kept=0;return this.kept||this.gauge?.rest(),this.level===l?void 0:this.scale}},lg=()=>typeof location>`u`||new URLSearchParams(location.search).get(`dynres`)!==`0`,ug={extinction:.5,ambientIntensity:.15},dg={trenches:{density:.006,heightFalloff:.09,anisotropy:.6,intensity:.9,maxDistance:140,steps:20,scale:.5},"spring-offensive":{density:.0055,heightFalloff:.08,anisotropy:.6,intensity:.9,maxDistance:150,steps:20,scale:.5},verdun:{density:.005,heightFalloff:.08,anisotropy:.55,intensity:.8,maxDistance:130,steps:20,scale:.5}},e_=e=>{let n=typeof location<`u`?new URLSearchParams(location.search).get(`shafts`):null;return n===`1`||n!==`0`&&!!e&&!!t(e).lightShafts};function t_(e,t){let n=e.patientShaders;e.patientShaders=!1;try{return t()}finally{e.patientShaders=n}}function*n_(e,t){let n=t_(e,()=>un.generateLightingSource(t)),r,i=!1;try{yield;let a=r=new A(t.device,{name:`envAtlas`,width:512,height:512,format:7,type:dt,projection:ln,addressU:1,addressV:1,mipmaps:!1});for(let t of r_())t_(e,()=>k(n,a,t)),yield;return i=!0,a}finally{n.destroy(),i||r?.destroy()}}function r_(){let e=(e,t,n,r)=>({rect:new ct(e,t,n,r),seamPixels:1}),t=[];for(let n=0,r=0;n<6;n++)t.push({numSamples:1,...e(r,r,512>>n,256>>n)}),r+=256>>n;for(let n=1,r=256;n<7;n++){let i=256>>n;t.push({numSamples:1024,distribution:`ggx`,specularPower:Math.max(1,2048>>n*2),...e(0,r,512>>n,i)}),r+=i}return t.push({numSamples:2048,distribution:`lambert`,...e(128,384,64,32)}),t}var i_=new WeakSet;function a_(e,t,n){if(!t.extParallelShaderCompile||!e.patientShaders||i_.has(t))return;i_.add(t);let r=n();(function(e){let t=un.generateLightingSource(e),n=un.generateAtlas(t);return t.destroy(),n})(r).destroy(),r.destroy()}function o_(e){let{scene:t,graphicsDevice:n}=e;if(t.skybox||t.envAtlas)return()=>{};let r=e=>new A(n,{name:`sky to come`,width:4,height:4,mipmaps:!1,cubemap:e,...e?{format:20}:{format:7,type:dt}}),i=t.skybox=r(!0),a=t.envAtlas=r(!1);return()=>{t.skybox===i&&(t.skybox=null),t.envAtlas===a&&(t.envAtlas=null),i.destroy(),a.destroy()}}var $={height:160,tile:300,speed:4,shadow:.16,opacity:.55},s_=()=>io(`clouds`),c_=(e,t,n)=>t||n?0:Math.max(0,Math.min(1,e.sky.clouds));function l_(e=256,t=.6){let n=new Uint8Array(e*e*4),r=(e,t,n)=>{let r=Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453;return r-Math.floor(r)},i=(e,t,n)=>{let i=e*n,a=t*n,o=Math.floor(i),s=Math.floor(a),c=i-o,l=a-s,u=c*c*(3-2*c),d=l*l*(3-2*l),f=r(o,s,n),p=r(o+1,s,n),m=r(o,s+1,n),h=r(o+1,s+1,n);return f+(p-f)*u+(m-f)*d+(f-p-m+h)*u*d},a=1-t*.75;for(let t=0;t<e;t++)for(let r=0;r<e;r++){let o=r/e,s=t/e,c=i(o,s,4)*.5+i(o,s,8)*.25+i(o,s,16)*.15+i(o,s,32)*.1,l=Math.max(0,Math.min(1,(c-a)/.22));n.set([255,255,255,Math.round(l*255)],(t*e+r)*4)}return n}var u_=class{texture;entity;material;shadow=new Float32Array(4);sun=new Float32Array(3);height;radius;constructor(e,t,n,r,i){this.texture=r,this.height=Math.min($.height,i*.5),this.radius=Math.sqrt(i*i-this.height*this.height)*.95;let a=e.graphicsDevice,o=this.material=new ot;o.useLighting=!1,o.useSkybox=!1,o.useFog=!1,o.diffuse=new ut(0,0,0),o.emissive=new ut().fromString(n.sky.cloud),o.emissiveIntensity=1.15,o.opacityMap=this.texture,o.opacityMapChannel=`a`,o.opacity=$.opacity,o.opacityVertexColor=!0,o.opacityVertexColorChannel=`a`,o.blendType=2,o.depthWrite=!1,o.cull=0,o.update();let s=this.radius,c=$.tile,l=[],u=[],d=[],f=[],p=[0,.35,.6,.8,1];l.push(0,0,0),u.push(0,0),d.push(1,1,1,1);for(let e=1;e<p.length;e++)for(let t=0;t<32;t++){let n=t/32*Math.PI*2,r=Math.cos(n)*p[e]*s,i=Math.sin(n)*p[e]*s;l.push(r,0,i),u.push(r/c,i/c),d.push(1,1,1,1-Math.max(0,Math.min(1,(p[e]-.5)/.5))**1.5)}for(let e=0;e<32;e++)f.push(0,1+e,1+(e+1)%32);for(let e=1;e<p.length-1;e++)for(let t=0;t<32;t++){let n=1+(e-1)*32+t,r=1+(e-1)*32+(t+1)%32;f.push(n,n+32,r+32,n,r+32,r)}let m=new nn(a);m.setPositions(l),m.setNormals(l.map((e,t)=>t%3==1?-1:0)),m.setUvs(0,u),m.setColors(d),m.setIndices(f),m.update(4),this.entity=new rn(`cloud layer`);let h=new E(m,o,this.entity);h.cull=!1,this.entity.addComponent(`render`,{meshInstances:[h],castShadows:!1,receiveShadows:!1}),t.addChild(this.entity)}update(e,t,n,r,i,a){let o=$.tile,s=t.x*$.speed*e%o,c=t.z*$.speed*e%o,l=Math.round((n.x-s)/o)*o+s,u=Math.round((n.z-c)/o)*o+c;this.entity.setPosition(l,this.height,u),this.shadow[0]=(-l/o%1+1)%1,this.shadow[1]=(-u/o%1+1)%1,this.shadow[2]=1/o,this.shadow[3]=i?$.shadow:0;let d=Math.max(.15,r.y);this.sun[0]=r.x/d,this.sun[1]=this.height,this.sun[2]=r.z/d,a.scope.resolve(`cloud_shadow`).setValue(this.shadow),a.scope.resolve(`cloud_sun`).setValue(this.sun)}},d_={color:`#a9bfe6`,intensity:1.2,range:19};function e1(e){let t=e.joint(`night lamps`,e.mapRoot);e.lampHaze=void 0;let n=e.look.nightVision??(e.map.hold&&d_);if(n&&(e.nightVision=e.joint(`night vision`,e.app.root),e.nightVision.addComponent(`light`,{type:`omni`,color:M(n.color),intensity:e.map.night?n.intensity:0,range:n.range,castShadows:!1})),e.flareRigs=Array.from({length:3},()=>{let n=e.joint(`flare light`,t);n.addComponent(`light`,{type:`omni`,color:M(`#eaf4d6`),intensity:0,range:70,castShadows:!1});let r=(n,r)=>{let i=e.joint(n,t);return i.addComponent(`render`,{type:`plane`,material:e.dustMaterial(r,!0),castShadows:!1,receiveShadows:!1}),i},i={light:n,core:r(`flare`,`#ffffff`),halo:r(`flare halo`,`#dcefc6`)};return i.light.enabled=i.core.enabled=i.halo.enabled=!1,i}),e.burstLights=Array.from({length:3},()=>{let n=e.joint(`burst light`,t);return n.addComponent(`light`,{type:`omni`,color:M(`#ffd9a0`),intensity:0,range:40,castShadows:!1,mask:3}),n.enabled=!1,{light:n,bornAt:-1e9,radius:0}}),e.craterGlows=Array.from({length:6},()=>{let n=e.joint(`crater embers`,t);return n.addComponent(`render`,{type:`plane`,material:e.dustMaterial(`#ff6a20`,!0),castShadows:!1,receiveShadows:!1}),n.enabled=!1,n}),!e.map.night)return;let r={brazier:[`#ff8a3a`,2],lantern:[`#ffc878`,.9],flag:[`#ffdca8`,.8]};for(let n of w(e.map)){if(n.kind===`electric`)continue;let[i,a]=r[n.kind];e.joint(`${n.kind} light`,t,n.x,n.y+.25,n.z).addComponent(`light`,{type:`omni`,color:M(i),intensity:a,range:n.radius*1.35,castShadows:!1}),n.kind===`flag`&&(e.cube(`flag lamp`,n.x+.09,n.y,n.z,.1,.15,.1,`#000000`,!1,t).render.material=e.glowMaterial(`#ffd9a0`),e.cube(`flag lamp cap`,n.x+.09,n.y+.1,n.z,.13,.04,.13,`#2a2621`,!1,t))}let i=w(e.map).filter(e=>e.kind!==`electric`);i.length&&(e.lampHaze={...e.billboards(`lamp haze`,t,i.length,`#ffae62`,.5,du(e)),lamps:i});let a=d(ie(e.map)),o=new nn(e.app.graphicsDevice);o.setPositions(a.positions),o.setNormals(a.normals),o.setColors(a.colors),o.setIndices(a.indices),o.update(4);let s=e.joint(`lane tape`,t),c=new E(o,e.paintedMaterial(),s);c.castShadow=!1,s.addComponent(`render`,{meshInstances:[c],castShadows:!1})}function t1(e,t,n,r,i,a,o){let s=new rp(r),c=new nn(e.app.graphicsDevice),l=o??e.dustMaterial(i);l.opacity=a,l.opacityVertexColor=!0,l.opacityVertexColorChannel=`a`,l.update(),c.setPositions(s.positions),c.setUvs(0,s.uvs),c.setColors32(s.colors),c.setIndices(s.indices),c.update(4);let u=e.joint(t,n),d=new E(c,l,u);return d.castShadow=!1,d.cull=!1,u.addComponent(`render`,{meshInstances:[d],castShadows:!1,receiveShadows:!1}),{buffer:s,mesh:c}}function n1(e,t){let n=e.camera.right,r=e.camera.up;return t.buffer.begin([n.x,n.y,n.z],[r.x,r.y,r.z]),t.buffer}function r1(e,t){t.buffer.end(),t.mesh.setPositions(t.buffer.positions),t.mesh.setColors32(t.buffer.colors),t.mesh.update(4,!1)}function i1(e){let t=e.look.atmosphere,n=e.joint(`atmosphere`,e.mapRoot),r=C(e.map,t.fieldWidth),i=ce(e.map),a=ee(se(e.map)),o=new nn(e.app.graphicsDevice);o.setPositions(a.positions),o.setNormals(a.normals),o.setColors(a.colors),o.setIndices(a.indices),o.update(4);let s=e.joint(`cloth on wire`,n),c=new E(o,e.paintedMaterial(),s);c.castShadow=!1,s.addComponent(`render`,{meshInstances:[c],castShadows:!1}),e.atmosphere={root:n,banks:r,sites:i,fieldMist:e.billboards(`field mist`,n,r.filter(e=>!e.trench).length||1,`#bcc1c3`,t.fieldMist),trenchMist:e.billboards(`trench mist`,n,r.filter(e=>e.trench).length||1,`#b4b9bb`,t.trenchMist),brazierSmoke:e.billboards(`brazier smoke`,n,Math.max(1,i.length*6),`#9c9d99`,.22),craterSmoke:e.billboards(`smouldering craters`,n,30,`#5e5a55`,.34),smoulders:Array.from({length:6},()=>({at:null,bornAt:-1e9})),cloth:a,clothMesh:o},n.enabled=e.quality!==`low`}function a1(e,t,n){let r=e.atmosphere;if(!r?.root.enabled)return;let s=e.drawTick(t,n)+1,c=s/30,l=e.camera.getPosition(),u=i(e.map).depth+30,d=e.look.atmosphere.fieldWidth??64,f=e.wind,p=c*le(f.strength)*.25,m=(e,t)=>((e+t/2)%t+t)%t-t/2,h=e.beginBillboards(r.fieldMist),g=e.beginBillboards(r.trenchMist);r.banks.forEach((t,n)=>{let r=t.x,i=t.z,a=t.y;if(t.trench){let e=Math.sin(c*.2+n)*1.2;r+=f.dir.x*e,i+=f.dir.z*e}else{let n=p*(t.drift/.4);r=m(t.x+f.dir.x*n,d),i=m(t.z+f.dir.z*n,u),a+=o(r,i,e.map)-o(t.x,t.z,e.map)}Math.hypot(r-l.x,a-l.y,i-l.z)>7&&(t.trench?g:h).add(r,a,i,t.w,t.h,n*23%9-4)}),e.endBillboards(r.fieldMist),e.endBillboards(r.trenchMist);let _=e.beginBillboards(r.brazierSmoke);r.sites.forEach((t,n)=>{let r=a(t.x,t.z,e.map)+.6;for(let e=0;e<6;e++){let i=(c*.09+e/6+n*.37)%1,a=.5+i*1.9,o=i*er(f,c,t.x,t.z)*1.6,s=Math.sin(c*.7+e)*.15;_.add(t.x+f.dir.x*o-f.dir.z*s,r+i*6.5,t.z+f.dir.z*o+f.dir.x*s+Math.sin(e*2.3+n)*.2,a,a*1.2,e*41+n*17)}}),e.endBillboards(r.brazierSmoke);let v=e.beginBillboards(r.craterSmoke);for(let e of r.smoulders){let t=Math.max(0,1-(s-e.bornAt)/30/25);if(!(!e.at||t<=0))for(let n=0;n<5;n++){let r=(c*.07+n/5)%1,i=.9+r*3.4,a=r*er(f,c,e.at.x,e.at.z)*2.4;v.add(e.at.x+f.dir.x*a,e.at.y+.3+r*7,e.at.z+f.dir.z*a+Math.sin(n*1.9)*.4,i,i*1.15,n*53,t)}}e.endBillboards(r.craterSmoke),r.cloth.update(c,f),r.clothMesh.setPositions(r.cloth.positions),r.clothMesh.setNormals(r.cloth.normals),r.clothMesh.update(4,!1)}function o1(e,t,n){let r=e.camera.getPosition(),i=e.drawTick(t,n)+1;e.nightVision?.setPosition(r.x,r.y+1.4,r.z);let a=t.flares.flares.map(e=>({at:ne(e,i),strength:oe(e,i)})).filter(e=>!!e.at).sort((e,t)=>Math.hypot(e.at.x-r.x,e.at.z-r.z)-Math.hypot(t.at.x-r.x,t.at.z-r.z));if(e.flareRigs.forEach((t,n)=>{let r=a[n];if(t.light.enabled=t.core.enabled=t.halo.enabled=!!r,!r)return;let{at:i,strength:o}=r;t.light.setPosition(i.x,i.y,i.z),t.light.light.intensity=9*o*(e.map.hold?t0.flare:e.look.flare??1),t.light.light.range=Math.hypot(i.y,te.radius)+6;for(let[n,r,a]of[[t.core,2.2,1],[t.halo,15,.3]])n.setPosition(i.x,i.y,i.z),e.faceCamera(n),n.setLocalScale(r,1,r),n.render.meshInstances[0].setParameter(`material_opacity`,a*o)}),e.lampHaze){let t=e.beginBillboards(e.lampHaze);for(let[n,r]of e.lampHaze.lamps.entries()){let e=r.kind===`brazier`,a=1+(Math.sin(i*.31+n*2.1)+Math.sin(i*.13+n))*(e?.09:.02),o=(e?3.4:1.5)*a;t.add(r.x,r.y+(e?.35:0),r.z,o,o,0,e?.75:.6)}e.endBillboards(e.lampHaze)}for(let t of e.burstLights){let e=i-t.bornAt;t.light.enabled=e>=0&&e<ae.burstTicks,t.light.enabled&&(t.light.light.intensity=16*(1-e/ae.burstTicks)**2)}e.craterGlows.forEach((t,n)=>{let r=e.atmosphere?.smoulders[n],a=r?.at?(i-r.bornAt)/30:1/0;t.enabled=a<20,!r?.at||a>=20||(t.setPosition(r.at.x,r.at.y+.25,r.at.z),e.faceCamera(t),t.setLocalScale(2.4,1,1.2),t.render.meshInstances[0].setParameter(`material_opacity`,.55*(1-a/20)*(.85+.15*Math.sin(i*.4+n))))})}function s1(e,t,n){let r=e.backdrop;if(!r?.life.enabled)return;let i=e.drawTick(t,n)+1,a=i/30,{balloons:o,smoke:s}=p(e.map);r.balloons.forEach((e,t)=>{let n=o[t];e.setPosition(n.x,n.y+Math.sin(a*.31+t*2)*1.4,n.z),e.setEulerAngles(Math.sin(a*.23+t)*2,n.yaw*180/Math.PI+Math.sin(a*.07+t)*6,0)});let c=e.beginBillboards(r.smoke),l=.45+1.3*e.wind.strength;for(let t of s){let n=t.y!==void 0,r=t.y??f(e.map,t.x,t.z);for(let i=0;i<12;i++){let o=(a*.035+i/12)%1,s=(4+o*16)*t.scale,u=o**1.4*(n?46:16)*t.scale*l;c.add(t.x+u*e.wind.dir.x,r+o*(n?22:40)*t.scale,t.z+u*e.wind.dir.z+Math.sin(i*2.1)*2*(n?o:1),s,s*1.1,i*37,n?Math.min(1,(1-o)*1.6):1)}}e.endBillboards(r.smoke);let d=u(e.map,t.tick-45,t.tick+1);r.flashes.forEach((t,n)=>{let r=d[d.length-1-n],a=r?(i-r.tick)/30:1/0;if(t.glow.enabled=a<.35,t.plume.enabled=a<1.5,!r)return;let o=Math.max(0,1-a/.35);t.glow.setPosition(r.x,r.y+2,r.z),e.faceCamera(t.glow),t.glow.setLocalScale(6+a*20,1,6+a*20),t.glow.render.meshInstances[0].setParameter(`material_opacity`,o),t.plume.setPosition(r.x,r.y+3+a*5,r.z),e.faceCamera(t.plume,n*50),t.plume.setLocalScale(5+a*9,1,6+a*10),t.plume.render.meshInstances[0].setParameter(`material_opacity`,.55*Math.max(0,1-a/1.5))});let g=m(t.tick-210,t.tick+1);r.flares.forEach((t,n)=>{let r=g[g.length-1-n],a=r&&h(r,i);if(t.glow.enabled=!!a?.burning,!a?.burning)return;t.glow.setPosition(a.x,a.y,a.z),e.faceCamera(t.glow);let o=.8+.2*Math.sin(i*1.7+n);t.glow.setLocalScale(2.6*o,1,2.6*o),t.glow.render.meshInstances[0].setParameter(`material_opacity`,o)})}function c1(e){S(e.applyLookSteps())}function*l1(e){u1(e),yield*d1(e)}function u1(e){let n=e.look,r=!t(e.map).testRange;e.app.scene.ambientLight=M(n.sky.horizon),e.app.scene.exposure=n.exposure,e.app.scene.fog.type=`linear`,e.app.scene.fog.color=M(n.sky.horizon),e.app.scene.fog.start=n.fog.start,e.app.scene.fog.end=n.fog.end;let i=e.camera.camera;i.clearColor=M(n.sky.horizon),i.farClip=n.farClip??(r?210:180);let a=e.sun.light;a.color=M(n.sun.color),a.intensity=n.sun.intensity,a.shadowIntensity=n.sun.shadowStrength,a.castShadows=n.sun.shadowStrength>0&&L(`shadows`),e.sun.setEulerAngles(90-n.sun.elevation,n.sun.azimuth,0)}function*d1(e,t){let n=e.look,r=e.app.scene.skybox,i=e.app.scene.envAtlas;e.skyBake?.return(void 0),e.skyBake=void 0,yield*e.buildSkySteps(void 0,32,t),e.skyBakedSun={elevation:n.sun.elevation,azimuth:n.sun.azimuth},r&&r!==e.app.scene.skybox&&r.destroy(),i&&i!==e.app.scene.envAtlas&&i.destroy()}function e0(e,t,n){let r=e.matchLightTime??(e.drawTick(t,n)+1)/30,i=e.look;if(!i.sunPath&&!e.raining&&!i.fogLift)return;let o=tf(v(e.map),r,e.raining?i:void 0,e.raining?at(r):1),c=e.sun.light;(i.sunPath||e.raining)&&(e.sun.setEulerAngles(90-o.elevation,o.azimuth,0),c.intensity=o.intensity,c.color=e.sunColor.set(o.color[0],o.color[1],o.color[2]),c.shadowIntensity=o.shadowStrength);let l=i.fogLift,u=t.mission?.fog,d=t.players[t.localPlayerId]?.aloft&&t.players[t.localPlayerId],f=e.filmCamera??(d||void 0),p=f&&!e.map.sky?f.y-a(f.x,f.z,e.map):void 0,m=!l||e.reviewCamera&&e.matchLightTime===void 0?1:rf(l,u?s(u,e.drawTick(t,n),l.seconds):r,p);if(e.app.scene.fog.start=l?l.start+(o.fogStart-l.start)*m:o.fogStart,e.app.scene.fog.end=l?l.end+(o.fogEnd-l.end)*m:o.fogEnd,!i.sunPath)return;let h=e.skyBakedSun??={elevation:i.sun.elevation,azimuth:i.sun.azimuth};if(!e.skyBake&&Math.hypot(o.elevation-h.elevation,o.azimuth-h.azimuth)>=3){e.skyBakedSun={elevation:o.elevation,azimuth:o.azimuth};let t=e.sun.up;e.skyBake=e.rebakeSkyWork([t.x,t.y,t.z])}e.skyBake&&e.skyBake.next().done&&(e.skyBake=void 0)}var t0={sun:.05,sky:.09,fog:.07,flare:.36,moon:[.55,.68,1],settle:1.6};function n0(e,t,n,r){let i=t.hold?de(t,e.drawTick(t,n)):0;e.dusk=Math.abs(i-e.dusk)<.002?i:e.dusk+(i-e.dusk)*(1-Math.exp(-r/t0.settle));let a=e.dusk;if(!a&&!e.duskShown)return;e.duskShown=a>0;let o=e.look,s=e.app.scene,c=e.sun.light,l=!!o.sunPath||e.raining,u=(e,t)=>e+(e*t-e)*a;c.intensity=u(l?c.intensity:o.sun.intensity,t0.sun),l||(c.color=e.sunColor.copy(M(o.sun.color)));let d=c.color,[f,p,m]=t0.moon;c.color=e.sunColor.set(d.r+(f-d.r)*a,d.g+(p-d.g)*a,d.b+(m-d.b)*a),s.skyboxIntensity=u(i0,t0.sky);let h=M(o.sky.horizon),g=u(1,t0.fog);s.fog.color=e.fogColor.set(h.r*g*(1-.4*a),h.g*g*(1-.2*a),h.b*g),e.camera.camera.clearColor=e.fogColor,s.ambientLight=e.fogColor,e.nightVision&&(e.nightVision.light.intensity=d_.intensity*a)}function*r0(e,t){let n=l.begin(),r=e.app.scene.skybox,i=e.app.scene.envAtlas;yield*e.buildSkySteps(t,4),r&&r!==e.app.scene.skybox&&r.destroy(),i&&i!==e.app.scene.envAtlas&&i.destroy(),l.end(`skyRebake`,n)}var i0=1.6,a0=e=>[{size:256,scale:1/i0},{size:64,scale:e.ambient/i0}];function o0(e,t){let{x:n,y:r,z:i}=e.sun.up;return t.make({type:`sky`,look:e.look,sun:[n,r,i],scales:a0(e.look)})}function*s0(e,t,n=32,r){let i=e.sun.up,a=t??[i.x,i.y,i.z],o=e.app.graphicsDevice,s=(e,t,n)=>new A(o,{name:e,cubemap:!0,width:t,height:t,format:20,mipmaps:!0,addressU:1,addressV:1,levels:[n]});a_(e,o,()=>s(`blank sky lighting`,4,Array.from({length:6},()=>new Uint8Array(64)))),yield;let c;r&&(yield r.then(e=>c=e)),c??=[];for(let{size:t,scale:r}of a0(e.look).slice(c.length))c.push(yield*np(e.look,a,t,r,n));let[l,u]=c,d=s(`generated sky lighting`,64,u),f;try{f=yield*n_(e,d)}finally{d.destroy()}e.app.scene.skybox=s(`generated sky`,256,l),e.dusk||(e.app.scene.skyboxIntensity=i0),e.app.scene.envAtlas=f}function c0(e){let t=e.app.graphicsDevice,n=e.look;no(t,{gradeOn:!e.frame,curve:e.toneCurve,grade:{brightness:n.grade.brightness,contrast:n.grade.contrast,saturation:n.grade.saturation,tint:y(n.grade.tint)},vignette:n.vignette,viewport:[t.width,t.height]});let r=e.app.scene.fog,i=rt.strength;t.scope.resolve(`wearPrint`).setValue(i),aa(t,{inks:i>0?tt(e.map):void 0,strength:i,compose:!!e.frame,settled:!!e.frame?.taa.enabled,fog:{start:r.start,end:r.end},camera:e.camera.camera,sun:e.map.fort?void 0:e.sun.up})}function l0(e){return s_()?c_(e.look??v(e.map),re(e.map),!!e.map.sky):0}function u0(e){if(!e.cloudMap){let t=e.app.graphicsDevice;e.cloudMap=function(e,t){let n=new A(e,{name:`cloud layer`,width:256,height:256,format:7,mipmaps:!0,addressU:0,addressV:0,minFilter:5,magFilter:1});return n.lock().set(l_(256,t)),n.unlock(),n}(t,e.cloudCover()),t.scope.resolve(`cloud_shadow`).setValue(new Float32Array(4)),t.scope.resolve(`cloud_sun`).setValue(new Float32Array(3))}return e.cloudMap}function d0(e){return e.cloudLayer||(e.cloudLayer=new u_(e.app,e.app.root,e.look,e.cloudTexture(),e.look.farClip??(t(e.map).testRange?180:210)),e.cloudLayer.entity.enabled=e.cloudCover()>0),e.cloudLayer}function ev(e){let t=e.clouds(),n=e.wind,r=e.camera?.getPosition();if(!r)return;let i=.5+n.strength;t.update(e.simSeconds*i,n.dir,r,e.sun.up,t.entity.enabled&&e.quality!==`low`,e.app.graphicsDevice)}function tv(e){let t=e.look;e.fogLook!==t&&(e.fogLook=t,e.fogSettings=ns(t,re(e.map)));let n=e.sun.up;ls(e.app.graphicsDevice,e.camera.camera,e.fogSettings,[n.x,n.y,n.z],y(t.sky.glow).map(t=>t**2.2*(1-.97*e.dusk)))}function nv(e,t){let n=iu(e.quality);t.setParameter(`earthDiffuseFar`,n),t.setParameter(`earthNormalFar`,n);let r=_(e.look??{},e.quality);t.setParameter(`turfGreen`,r.green),t.setParameter(`turfStraw`,r.straw),t.setParameter(`settStone`,r.setts),t.setParameter(`groundLayers`,r.layers)}function rv(e,t){e.quality=t;for(let[t,n]of e.materials)t.startsWith(`surface-mud-`)&&e.setEarthDetailRange(n);e.backdrop&&(e.backdrop.life.enabled=t!==`low`&&!e.eased),e.atmosphere&&(e.atmosphere.root.enabled=t!==`low`&&!e.eased),e.rainView?.setQuality(t),e.heatView?.setQuality(t);let r=sd(t,e.eased),i=e.sun.light,a=e.look;i.numCascades=ao(`cascades`,r.cascades,1,3),L(`shadows`)||(i.castShadows=!1),i.cascadeDistribution=.6,i.shadowDistance=r.shadowDistance,i.shadowResolution=ao(`shadowres`,r.shadowResolution,256,4096);let o=r.postProcessing&&L(`pcfnear`),s=ao(`pcf`,t===`high`||o?5:3,1,5);o&&nr(e.app.graphicsDevice,t===`high`||oo(`pcf`)),i.shadowType=s>=5?4:s>=3?0:5;let c=(t===`high`||n.on)&&lg()&&typeof window<`u`?sg(window.devicePixelRatio):1,l=ao(`pixels`,0,10,300);if(e.dynamicResolution=c>1&&!l?new cg(c,void 0,rg(e.app)):void 0,e.setPixelRatio(l?l/100:e.dynamicResolution?.pixelRatio??r.pixelRatio??1),function(e,t){let n=Math.max(1,Math.min(t,e.maxSamples));e.samples!==n&&(e.samples=n,e.backBufferSize.set(0,0))}(ed(e.app),r.postProcessing&&!oo(`canvasmsaa`)?1:4),!r.postProcessing){e.frame?.destroy(),e.frame=void 0,e.camera.camera.toneMapping=5;return}let u=e.frame??=new ah(e.app,e.camera.camera);u.rendering.toneMapping=5,function(e){let t=j(e),n=ua(t?.get(`composeGradingPS`)??``);n&&t.set(`composeGradingPS`,n)}(e.app.graphicsDevice);let d=typeof location<`u`&&new URLSearchParams(location.search).get(`taa`)!==`0`&&!oo(`msaa`);u.taa.enabled=d,u.taa.jitter=um.jitter,u.rendering.samples=d?1:ao(`msaa`,r.samples,1,4),u.grading.enabled=!0,u.grading.brightness=1+a.grade.brightness,u.grading.contrast=a.grade.contrast,u.grading.saturation=a.grade.saturation,u.grading.tint=M(a.grade.tint),u.vignette.intensity=a.vignette,u.vignette.inner=.55,u.vignette.outer=1.35,u.vignette.curvature=.6;let f=r.ssao&&L(`ssao`);u.ssao.type=f?sn:lt,r.ssao&&f&&(u.ssao.intensity=.45,u.ssao.radius=1.4,u.ssao.power=4,u.ssao.samples=r.ssao.samples,u.ssao.scale=function(e){let t=ro(),n=Number(t?.get(`ssaoscale`));return n>0&&n<=1?n:t?.get(`visuals`)===`0`?1:e}(r.ssao.scale),u.ssao.blurEnabled=!0);let p=oh(re(e.map),ch());dh(e.app,u,p),d&&p.sharpness>0&&(u.rendering.sharpness=Math.min(1,p.sharpness+um.extraSharpness));let m=t===`high`&&!e.raining?function(e,t){if(t&&!re(e))return dg[e.id]}(e.map,e_(e.map)):void 0;if(u.volumetricFog.enabled=!!m,m){let t=u.volumetricFog;t.light=e.sun.light,t.tint=M(a.sky.horizon),t.ambientColor=M(a.sky.horizon),t.ambientIntensity=ug.ambientIntensity,t.extinction=ug.extinction,t.heightBase=0,Object.assign(t,{density:m.density,heightFalloff:m.heightFalloff,anisotropy:m.anisotropy,intensity:m.intensity,maxDistance:m.maxDistance,steps:m.steps,scale:m.scale})}u.update()}function iv(e,t,n,r,i=!1){if(e.dynamicResolution?.frame(t,n,r,i)===void 0)return;let a=()=>e.dynamicResolution&&e.setPixelRatio(e.dynamicResolution.pixelRatio);e.quiet?e.quiet.later(a):a()}function av(e,t,n){let r=e.frame?.eyePass;r&&n&&(r.elapsed+=Math.min(t,250)/1e3)}function ov(e,t){let n=e.app.graphicsDevice;n.maxPixelRatio!==t&&(n.maxPixelRatio=t,e.app.resizeCanvas())}function sv(e,t,n,r,i){if(!e.app.graphicsDevice||!e.skyLifeOn)return;let a=l.begin(),o=e.skyLife();if(o.root.enabled=!i,!i){let i=e.skyLifeSoldiers;i.length=0;for(let e of t.players)e.hp>0&&i.push(e);let a=e.camera.getPosition(),s=e.drawTick(t,n)+1;o.draw(r,e.skyLifeTime??s/30,{x:a.x,y:a.y,z:a.z},i,nd(e.eyePlane?void 0:t.mission?.planes,s-1,td(t.strafes,s,t.map,e.strafePlanes)))}l.end(`skyLife`,a),l.gauge(`skyLife`,o.stats.boxes)}var cv=e=>{let t=Math.sin(e*12.9898+2.333)*43758.5453;return t-Math.floor(t)},lv=e=>!!e.fort,uv=180,dv=240,ey=360,ty=40,ny=40,ry=36,iy=30,ay=(e,t)=>{let n=cv(e)*Math.PI*2,r=8+cv(t)*26;return{x:Math.cos(n)*(T.x1+r),z:Math.sin(n)*(T.z1+r)}};function oy(e,t,n=0){let r=[],i=ty;for(let a=0;i<=Math.min(t,n-iy);a++)i>=e&&r.push({tick:i,...ay(a*4.3+.5,a*6.1+.5),strength:.5+cv(a*2.9+.5)*.5}),i+=ny+Math.floor(cv(a*3.7+.5)*ry);let a=Math.max(0,n);i=uv;for(let n=0;i+a<=t;n++)i+a>=e&&r.push({tick:i+a,...ay(n*3.1,n*5.7),strength:.35+cv(n*7.3)*.65}),i+=dv+Math.floor(cv(n*1.9)*ey);return r}function sy(e,t,n=0){let r=0;for(let i of oy(e-60,e,n)){let n=e-i.tick,a=1/(1+Math.hypot(i.x-t.x,i.z-t.z)/90);r=Math.max(r,i.strength*a*Math.exp(-n/9))}return r}function cy(e,t){let n=Math.min(e.x-t.x0,t.x1-e.x,e.z-t.z0,t.z1-e.z),r=Math.max(0,Math.min(1,.5+n));return r*r*(3-2*r)}function ly(e,t){let n=ue(t.y??0);if(n===`roof`)return{passage:0,cistern:0,yard:1};if(n===`cistern`)return{passage:0,cistern:Math.max(...[...e.lowRooms,...e.lowPassages].map(e=>cy(t,e))),yard:0};let r=cy(t,e.yard),i=e.rooms.find(e=>e.id===`central`),a=e.approach.serviceEntry.blue.x,o=e.approach.serviceEntry.red.x,s=0;for(let n of e.passages)n.x0<a-2||n.x1>o+2||n.z0>=i.z0||(s=Math.max(s,cy(t,n)));return{passage:s*(1-cy(t,i))*(1-r),cistern:0,yard:r}}export{q as $,iv as A,sd as B,ev as C,av as D,r1 as E,o_ as F,uu as G,nd as H,ag as I,nu as J,lu as K,og as L,ov as M,rv as N,d1 as O,i0 as P,ol as Q,ud as R,s1 as S,ar as St,sv as T,td as U,cd as V,rd as W,dl as X,ru as Y,eu as Z,s0 as _,L as _t,n0 as a,oc as at,d0 as b,oa as bt,u1 as c,ic as ct,c0 as d,os as dt,lc as et,o0 as f,es as ft,e1 as g,oo as gt,i1 as h,uo as ht,sy as i,cc as it,nv as j,r0 as k,l1 as l,us as lt,t1 as m,co as mt,lv as n,sl as nt,tv as o,ds as ot,n1 as p,lo as pt,tu as q,oy as r,sc as rt,c1 as s,rc as st,ly as t,cl as tt,e0 as u,rs as ut,l0 as v,io as vt,o1 as w,a1 as x,oi as xt,u0 as y,to as yt,ld as z};