import{t as e}from"./shader-chunks-B7m1syAO.js";import{n as t}from"./look-choice-Gz0cNAGZ.js";var n={most:12,from:.3,drawn:.85},r=`
uniform float bmVeilCount;
uniform vec4 bmVeilAt[${n.most}]; // from the eye, and how thick it is
uniform vec4 bmVeilSize[${n.most}]; // 1 over its half width, half height and half width
uniform mat3 bmVeilView; // the eye's right, up and back
uniform float bmVeilOpaque;
// \`seen\` is where the pixel lies as the camera sees it, looking along -z.
// x: how hidden it is. y: the same, but easing in from the cloud's rim, for what would draw that rim as a line.
vec2 bmVeil(highp vec3 seen) {
  if (bmVeilCount < 0.5) return vec2(0.0);
  highp vec3 ray = bmVeilView * seen;
  float far = length(ray), thick = 0.0, deep = 0.0;
  for (int i = 0; i < ${n.most}; i++) {
    if (float(i) >= bmVeilCount) break;
    highp vec3 d = ray * bmVeilSize[i].xyz, o = bmVeilAt[i].xyz * bmVeilSize[i].xyz;
    highp float a = max(dot(d, d), 1e-9), b = dot(o, d), h = b * b - a * (dot(o, o) - 1.0);
    if (h <= 0.0) continue;
    deep = max(deep, smoothstep(0.0, 0.6, h / a) * min(bmVeilAt[i].w * 2.0, 1.0));
    h = sqrt(h);
    thick += (clamp((b + h) / a, 0.0, 1.0) - clamp((b - h) / a, 0.0, 1.0)) * far * bmVeilAt[i].w;
  }
  float veil = smoothstep(${n.from.toFixed(2)}, bmVeilOpaque, thick);
  return vec2(veil, veil * deep);
}
`;function i(e,t){if(e.length<=n.most)return e;let r=e=>Math.hypot(e.x-t.x,e.y-t.y,e.z-t.z)-e.radius;return[...e].sort((e,t)=>r(e)-r(t)).slice(0,n.most)}var a=class{at=new Float32Array(n.most*4);size=new Float32Array(n.most*4);view=new Float32Array(9);ids;constructor(e){this.ids=[`bmVeilCount`,`bmVeilAt[0]`,`bmVeilSize[0]`,`bmVeilView`,`bmVeilOpaque`].map(t=>e.scope.resolve(t)),this.send(0,1)}send(e,t){[e,this.at,this.size,this.view,t].forEach((e,t)=>{this.ids[t].setValue(e)})}set(e,t,r){if(!e.length)return this.ids[0].setValue(0);let a=t.getPosition(),o=i(e,a);o.forEach((e,t)=>{this.at.set([e.x-a.x,e.y-a.y,e.z-a.z,e.density],t*4);let r=1/(e.radius*n.drawn);this.size.set([r,1/(e.height*n.drawn),r,0],t*4)});let{right:s,up:c,forward:l}=t;this.view.set([s.x,s.y,s.z,c.x,c.y,c.z,-l.x,-l.y,-l.z]),this.send(o.length,r)}},o=new WeakMap;function s(e){let t=o.get(e);return t||o.set(e,t=new a(e)),t}var c={blur:1.5,patch:2,lineFade:[70,170],foldFade:[14,34],line:.92,thin:.08,own:[.7,.35],chroma:.62,steep:.72},l={on:!1},u=()=>typeof location>`u`?null:new URLSearchParams(location.search).get(`style`),d=()=>u()?u()===`comic`:l.on,f=e=>e.toFixed(4),p=`
float getLightDiffuse(vec3 worldNormal, vec3 viewDir, vec3 lightDirNorm) {
	float lit = max(dot(normalize(mix(dVertexNormalW, worldNormal, 0.25)), -lightDirNorm), 0.0);
	return smoothstep(0.10, 0.15, lit) * 0.55 + smoothstep(0.48, 0.53, lit) * 0.33;
}
`;function m(t){let n=e(t);if(!n)return;n.set(`lightDiffuseLambertPS`,p);let r=n.get(`lightFunctionLightPS`);r&&n.set(`lightFunctionLightPS`,r.replace(`dAtten *= shadow;`,`dAtten *= smoothstep(0.4, 0.6, shadow);`));let i=n.get(`combinePS`);i&&n.set(`combinePS`,i.replace(`ret += dSpecularLight;`,`ret += vec3(0.35) * smoothstep(0.5, 0.6, dot(dSpecularLight, vec3(0.333)));`).replace(`ret += dReflection.rgb * dReflection.a;`,`ret += dReflection.rgb * dReflection.a * 0.4;`));let a=n.get(`diffusePS`);a&&n.set(`diffusePS`,a.replaceAll(`{STD_TEXTURE_BIAS}`,f(c.blur)))}var h=`
#ifdef CAS
uniform float sharpness;
vec3 applyCas(vec3 color, vec2 uv, float sharpness) {
  vec2 step1 = sceneTextureInvRes * max(1.0, 1.0 / (sceneTextureInvRes.y * 900.0)) * ${f(c.patch/2)};
  vec3 best = color;
  float least = 1e9;
  for (int q = 0; q < 4; q++) {
    vec2 way = vec2(q == 0 || q == 3 ? 1.0 : -1.0, q < 2 ? 1.0 : -1.0) * step1;
    vec3 sum = vec3(0.0), squares = vec3(0.0);
    for (int i = 0; i < 9; i++) {
      vec3 c = min(texture2DLod(sceneTexture, uv + way * vec2(i % 3, i / 3), 0.0).rgb, vec3(8.0));
      sum += c;
      squares += c * c;
    }
    sum /= 9.0;
    vec3 spread = squares / 9.0 - sum * sum;
    float s = (spread.r + spread.g + spread.b) / (dot(sum, sum) + 1e-4);
    if (s < least) { least = s; best = sum; }
  }
  // A wire or a rifle against the sky is no texture: what stands out sharply stays.
  float was = dot(color, vec3(0.3, 0.59, 0.11)), now = dot(best, vec3(0.3, 0.59, 0.11));
  return mix(best, color, smoothstep(0.25, 0.45, abs(was - now) / max(max(was, now), 1e-3)));
}
#endif
`,g=`
uniform vec4 bmPrintLens;
uniform vec3 bmPrintRight;
uniform vec3 bmPrintUp;
uniform vec3 bmPrintAhead;
float bmPrintDepth(ivec2 p, ivec2 size) {
  float d = texelFetch(uSceneDepthMap, clamp(p, ivec2(0), size - 1), 0).r;
  return bmPrintLens.x * bmPrintLens.y / (bmPrintLens.y - d * (bmPrintLens.y - bmPrintLens.x));
}
float bmPrintEdge(vec2 uv, out bool broken) {
  ivec2 size = textureSize(uSceneDepthMap, 0), p = ivec2(uv * vec2(size));
  float depth = bmPrintDepth(p, size);
  // Lines thin out with distance, so far things aren't all ink.
  int w = max(1, int(float(size.y) / mix(480.0, 1000.0, smoothstep(6.0, 40.0, depth)) + 0.5));
  float l = bmPrintDepth(p - ivec2(w, 0), size), r = bmPrintDepth(p + ivec2(w, 0), size);
  float d = bmPrintDepth(p - ivec2(0, w), size), u = bmPrintDepth(p + ivec2(0, w), size);
  vec2 h = 1.0 - depth / vec2(l, r), v = 1.0 - depth / vec2(d, u);
  vec2 rim = smoothstep(vec2(0.02), vec2(0.05), vec2(max(h.x, h.y), max(v.x, v.y)))
    * (1.0 - smoothstep(vec2(0.02), vec2(0.06), vec2(min(h.x, h.y), min(v.x, v.y))))
    * smoothstep(vec2(0.015), vec2(0.04), abs(vec2(h.x + h.y, v.x + v.y)));
  // Nothing under a few centimetres across is outlined, or each blade of grass is a black tick:
  // that far in from the edge the shape must still be there.
  int reach = int(clamp(${f(c.thin)} * float(size.y) / (2.0 * bmPrintLens.z * depth), float(3 * w), 32.0));
  float left = bmPrintDepth(p - ivec2(reach, 0), size), right = bmPrintDepth(p + ivec2(reach, 0), size);
  float below = bmPrintDepth(p - ivec2(0, reach), size), above = bmPrintDepth(p + ivec2(0, reach), size);
  float inX = h.x > h.y ? right : left, inY = v.x > v.y ? above : below;
  // A blade's tip has the blade below it, but nothing on either hand.
  vec3 gone = smoothstep(vec3(0.03), vec3(0.07), 1.0 - depth / max(vec3(inX, inY, min(left, right)), vec3(depth)));
  rim *= (1.0 - gone.xy) * (1.0 - gone.z);
  // Ground seen edge-on falls away fast without a break, and goes on doing so: only a jump is an outline.
  vec2 off = vec2(h.x > h.y ? l : r, v.x > v.y ? d : u), on = vec2(h.x > h.y ? left : right, v.x > v.y ? below : above);
  vec2 slope = max(1.0 / off - 1.0 / on, vec2(1e-6)) * float(w) / float(reach - w);
  rim *= smoothstep(vec2(1.5), vec2(3.0), (1.0 / vec2(depth) - 1.0 / off) / slope);
  // And the shape must run on in one piece: a leaf lying just over the ground has the ground beside it, not itself.
  int half1 = max(reach / 2, w + 1);
  float midX = bmPrintDepth(p + ivec2(h.x > h.y ? half1 : -half1, 0), size), midY = bmPrintDepth(p + ivec2(0, v.x > v.y ? half1 : -half1), size);
  vec2 part = float(half1) / float(reach) * (depth / vec2(inX, inY) - 1.0);
  vec2 torn = abs(depth / vec2(midX, midY) - 1.0 - part) / max(1.0 - depth / off, vec2(1e-4));
  rim *= 1.0 - smoothstep(vec2(0.25), vec2(0.5), torn);
  float line = max(rim.x, rim.y) * (1.0 - smoothstep(${f(c.lineFade[0])}, ${f(c.lineFade[1])}, depth));
  // On a flat surface 1/depth is a straight line across the screen. Where it
  // bends, two faces meet: by how much, whatever the distance.
  float metre = 2.0 * bmPrintLens.z * float(w) / float(size.y);
  vec2 bend = abs(vec2(depth / l + depth / r, depth / d + depth / u) - 2.0) / metre;
  // The same must hold a few centimetres out, or it is only grass before the ground.
  vec2 wide = abs(vec2(depth / left + depth / right, depth / below + depth / above) - 2.0) / metre * float(w) / float(reach);
  // Each face must also run on as it began: a leaf on the ground bends the same way for one pixel only.
  vec4 near4 = depth / vec4(l, r, d, u) - 1.0, far4 = (depth / vec4(left, right, below, above) - 1.0) * float(w) / float(reach);
  vec4 stray = abs(near4 - far4);
  bend *= 1.0 - smoothstep(vec2(0.25), vec2(0.5), (stray.xz + stray.yw) / max(bend * metre, vec2(1e-5)));
  bend = min(bend, wide) * (1.0 - smoothstep(vec2(5.0), vec2(9.0), bend));
  float fold = smoothstep(0.7, 1.3, max(bend.x, bend.y)) * (1.0 - gone.z) * (1.0 - smoothstep(${f(c.foldFade[0])}, ${f(c.foldFade[1])}, depth));
  // Open ground folds everywhere and is not drawn so: one of the two faces must be steep.
  if (fold > 0.0) {
    vec2 a = 2.0 * bmPrintLens.z / vec2(size.y) * float(w), m = (uv * 2.0 - 1.0) * vec2(float(size.x) / float(size.y), 1.0) * bmPrintLens.z;
    vec3 here = vec3(m, 1.0) * depth, toR = vec3(m.x + a.x, m.y, 1.0) * r - here, toL = vec3(m.x - a.x, m.y, 1.0) * l - here;
    vec3 toU = vec3(m.x, m.y + a.y, 1.0) * u - here, toD = vec3(m.x, m.y - a.y, 1.0) * d - here;
    vec3 sky = vec3(bmPrintRight.y, bmPrintUp.y, bmPrintAhead.y);
    float up = min(min(abs(dot(normalize(cross(toR, toU)), sky)), abs(dot(normalize(cross(toL, toD)), sky))),
      min(abs(dot(normalize(cross(toR, toD)), sky)), abs(dot(normalize(cross(toL, toU)), sky))));
    fold *= 1.0 - smoothstep(${f(c.steep-.08)}, ${f(c.steep)}, up);
  }
  float front = min(min(l, r), min(d, u)), back = max(max(l, r), max(d, u));
  broken = max(back, depth) > min(front, depth) * 1.02;
  return max(line, fold * 0.6);
}
`,_=`
uniform highp sampler2D uSceneDepthMap;
${g}
${r}
vec3 bmComicPage(vec3 g, vec2 uv, float edge) {
  ivec2 size = textureSize(uSceneDepthMap, 0), p = ivec2(uv * vec2(size));
  float aspect = float(size.x) / float(size.y);
  float depth = bmPrintDepth(p, size);
  bool open = depth > bmPrintLens.y * 0.97;
  vec2 clear = 1.0 - bmVeil(vec3((uv * 2.0 - 1.0) * vec2(aspect, 1.0) * bmPrintLens.z, -1.0) * depth);
  float far = (open ? 1.0 : bmPrintFar(depth)) * clear.y;
  float luma = dot(g, bmLumaWeights);
  float hi = max(g.r, max(g.g, g.b)), lo = min(g.r, min(g.g, g.b));
  float sat = (hi - lo) / max(hi, 0.05);
  // Clouds in flat steps; elsewhere the light already comes in steps.
  float t = luma * 11.0;
  float l = open ? mix(luma, (floor(t) + smoothstep(0.35, 0.65, fract(t))) / 11.0, 0.85) : luma;
  l = pow(l, 0.88);
  float lead = (g.r - g.g) / max(g.r - g.b, 0.02) * step(g.b, g.r) * step(g.g, g.r);
  float warm = smoothstep(0.55, 0.75, lead) * smoothstep(0.18, 0.4, sat) * (1.0 - far);
  vec3 mid = mix(mix(bmInks[1], bmInks[4] * 0.85, warm), bmInks[3] * 0.72, far);
  vec3 light = mix(mix(bmInks[2], mix(bmInks[4], bmInks[2], 0.35), warm), bmInks[3], far);
  vec3 ink = mix(bmInks[0], mid, smoothstep(0.02, 0.34, l));
  ink = mix(ink, light, smoothstep(0.3, 0.66, l));
  ink = mix(ink, bmInks[5], smoothstep(0.66, 0.96, l));
  // The inks give the hue; how light a thing is stays its own.
  float inked = dot(ink, bmLumaWeights);
  vec3 c = mix(inked, l, 0.6) + (ink - inked) * ${f(c.chroma)} + (g - luma) * mix(${f(c.own[0])}, ${f(c.own[1])}, far);
  float blue = smoothstep(0.62, 0.8, sat) * step(g.r, g.b) * smoothstep(0.52, 0.7, hi) * (1.0 - far);
  float hot = smoothstep(0.5, 0.75, sat) * step(g.b, g.r) * smoothstep(0.55, 0.8, hi);
  c = mix(c, g, max(blue, hot));
  bool broken;
  if (bmPrintLens.w < 0.5) edge = bmPrintEdge(uv, broken);
  edge = smoothstep(0.2, 0.65, edge) * (1.0 - 0.9 * far) * clear.x;
  if (open && bmPrintSun.w > 0.5) c = mix(c, bmPrintDisc(c, uv, aspect, 0.0), clear.y);
  return mix(c, bmInks[0] * 0.7, edge * ${f(c.line)});
}
`,v=`
result = pow(max(bmComicPage(pow(clamp(result, 0.0, 1.0), vec3(1.0 / 2.2)), uv, scene.a), vec3(0.0)), vec3(2.2));
`;l.on=t()===`comic`;function y(e){let t=new URL(e);return t.searchParams.delete(`style`),t.href}export{d as a,r as c,g as i,s as l,v as n,h as o,_ as r,m as s,y as t};