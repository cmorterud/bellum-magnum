import{r as ut}from"./sliced-work-DGZcRSlO.js";import{r as e}from"./save-store-i5SwXN2f.js";import{n as k}from"./map-traits-BS5pSYG6.js";import{p as C,t as i}from"./basic-computer-bdQum5kl.js";import{i as a}from"./loadouts-CkIEhoLR.js";import{C as o,f as s,p as c}from"./map-DWTpWaps.js";import{Ii as l,Pi as u,yt as d}from"./awareness-CZ_nMEsq.js";import{Dt as f,Et as p,wt as m}from"./destruction-bxRzXgMf.js";import{a as h,f as g,i as _,l as v,n as M,u as ee}from"./backdrop-DWUJpDx1.js";import{I as te,L as ne,P as re,_ as ie,d as ae,f as oe,g as se,h as ce,u as b,v as le,y as ue}from"./mine-DZ_PvPm4.js";import{S as de}from"./moments-xQrnuJvK.js";import{a as et,i as tt,n as x,r as S,t as nt}from"./visual-switches-BJsBP9Xq.js";import{d as rt,s as it}from"./fort-lamps-7d-7Dieu.js";import{r as at}from"./wind-BwUJ-8l2.js";import{v as ot}from"./weather-ByxH3heX.js";import{a as st,c as ct,i as lt,l as t,n as dn,o as en,r as tn,s as nn,u as rn}from"./art-look-B_yK5aM3.js";import{A,C as an,E as on,H,L,O,P,St as sn,T as cn,U as ln,a as un,dt,ft as er,g as tr,l as nr,n as rr,r as ir,st as E,t as ar,vt as n,xt as r,yt as or}from"./playcanvas-BG2V_w9l.js";import{n as sr,t as j}from"./shader-chunks-1ToAzYa3.js";import{n as cr,r as lr}from"./print-inks-DmFP1C-D.js";import{c as ur,i as dr,s as ei}from"./sky-life-BI5B-Lrm.js";import{t as ti}from"./environment-surface-9214fa7W.js";import"./zeppelin-light-D0KR72tG.js";import{G as ni,y}from"./shared-dwK2OnDf.js";function ri(e,t){let n=Math.max(1,Math.min(t,e.maxSamples));e.samples!==n&&(e.samples=n,e.backBufferSize.set(0,0))}var ii=e=>e.graphicsDevice,ai={on:!1},oi=[`reflectionEnvHQPS`,`reflectionEnvPS`],si=/(vec3 calcReflection\(vec3 reflDir, float gloss\) \{)[\s\S]*?\n\}/,ci=e=>si.test(e)?e.replace(si,`$1
	vec3 dir = cubeMapProject(reflDir) * vec3(-1.0, 1.0, 1.0);
	float level = floor(saturate(1.0 - gloss) * 5.0 + 0.5);
	return processEnvironment({reflectionDecode}(texture2D({LIT_ENV_ATLAS}, mapRoughnessUv(toSphericalUv(dir), level))));
}`):void 0,li=e=>e.replace(si,`$1
	return vec3(0.0);
}`),ui=/  if \(bmPrint\.x > 1\.5\) \{([\s\S]*?)    vec3 plain = pow\(([^;]*)\);([\s\S]*?)    color = pow\((max\(mix\([^;]*?vec3\(0\.0\)\)), vec3\(2\.2\)\);\n  \}/,di=`return pow(color + 0.0000001, vec3(1.0 / 2.2));`;function ea(e,t){let n=j(e);for(let e of oi){let r=n?.get(e);r&&sr(t,e,li(r))}}var ta=(e,t,n,r)=>{let i=e.side===`wreck`?0:Math.max(-1,Math.min(6,t-e.at));return{x:e.x+e.vx*i,y:e.y+e.vy*i,z:e.z+e.vz*i,yaw:e.yaw+e.turn*i,roll:e.roll,pitch:e.pitch,vx:e.vx*30,vy:e.vy*30,vz:e.vz*30,prop:e.side===`wreck`?.6:t*4,type:n,id:r}};function na(e,t,n,r=[]){r.length=0;for(let i of e.gunners){if(i.actor===n)continue;let o=a(e.map,i.team);r.push(ta(i.plane,t,o===`german`||o===`ottoman`?ur.cross:ur.roundel,1e3+i.id))}return r}function ra(e,t,n=[]){for(let r of e??[])n.push(ta(r,t,r.side===`theirs`?dr.cross:ei,2e3+r.id));return n}function ia(e,t){let n=0;for(let r of e)n=Math.max(n,1.4/(1+(Math.hypot(r.x-t.x,r.y-t.y,r.z-t.z)/55)**2));return n}var aa={near:14,seam:4};function oa(e,t){e.scope.resolve(`bmShadowNear`).setValue(t?aa.near:-1e3)}var sa=`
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
`;function ca(e,t=aa){let n=/float getShadowPCF5x5\(SHADOWMAP_ACCEPT\(shadowMap\), vec3 shadowCoord, vec4 shadowParams\) \{\s*return _getShadowPCF5x5\(SHADOWMAP_PASS\(shadowMap\), shadowCoord, shadowParams\.xyz\);\s*\}/;if(!n.test(e))return;let r=t.seam.toFixed(1);return`
uniform float bmShadowNear;
`+sa+e.replace(n,`float getShadowPCF5x5(SHADOWMAP_ACCEPT(shadowMap), vec3 shadowCoord, vec4 shadowParams) {
	float bmDepth = 1.0 / gl_FragCoord.w;
	float bmDither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
	if (bmDepth > bmShadowNear + bmDither * ${r}) return _bmShadowPCF3x3(SHADOWMAP_PASS(shadowMap), shadowCoord, shadowParams.xyz);
	return _getShadowPCF5x5(SHADOWMAP_PASS(shadowMap), shadowCoord, shadowParams.xyz);
}`)}function la(e){let t=j(e),n=t?.get(`shadowPCF5PS`),r=n&&ca(n);return r?(t.set(`shadowPCF5PS`,r),oa(e,!0),!0):!1}var ua=[`auto`,`low`,`medium`,`high`],N={low:{postProcessing:!1,ssao:!1,samples:1,cascades:1,shadowDistance:55,shadowResolution:1024},medium:{postProcessing:!0,ssao:{scale:.5,samples:8},samples:2,cascades:2,shadowDistance:90,shadowResolution:2048},high:{postProcessing:!0,ssao:{scale:.5,samples:8},samples:2,cascades:3,shadowDistance:120,shadowResolution:2048}},da={...N.medium,ssao:{scale:.25,samples:8},shadowDistance:N.low.shadowDistance,shadowResolution:N.low.shadowResolution,pixelRatio:.75},eo={...N.low,shadowDistance:40,shadowEvery:2,canvasSamples:2,leastPixels:.7,lastPixels:.5},to={shadowEvery:2,leastPixels:1,lastPixels:.7,crawlMs:40},no={...N.low,...to},ro={...eo,...to};function io(e,t=!1,n=!1,r=!1){return t&&e===`medium`?da:e===`low`?r?n?ro:no:n?eo:N.low:N[e]}var ao=e.quality;function oo(e){return ua.includes(e??``)?e:void 0}var so=class e{static settleMs=2500;static windowMs=4e3;static budgetMs=20;static hitchMs=25;static hitchShare=.08;static passes=6;static tooSlowMs=28;static freezeMs=250;static asideMs=1500;static crawl=3;long=0;tooSlow=!1;quality=`high`;done=!1;frames=[];elapsed=0;passed=0;frame(t){if(this.done||!(t>0)||t>e.asideMs||(this.long=t>e.freezeMs?this.long+1:0,this.long&&this.long<e.crawl)||(this.elapsed+=t,this.elapsed<e.settleMs)||(this.frames.push(t),this.elapsed<e.settleMs+e.windowMs))return null;let n=[...this.frames].sort((e,t)=>e-t),r=n[Math.floor(n.length/2)],i=n.filter(t=>t>e.hitchMs).length/n.length;return this.frames=[],this.elapsed=0,this.quality===`low`?(this.tooSlow=r>e.tooSlowMs,this.done=!0,null):r<=e.budgetMs&&(this.quality!==`high`||i<=e.hitchShare)?(this.done=++this.passed>=e.passes,null):(this.passed=0,this.quality=this.quality===`high`?`medium`:`low`,this.quality)}},co=e=>e*e*(3-2*e),D=(e,t,n)=>e+(t-e)*n,lo=(e,t)=>e.sunPath?co(Math.min(1,Math.max(0,t/e.sunPath.seconds))):0;function uo(e,t,n,r=1){let i=n??e,a=lo(i,t),o=i.sunPath,s=p(i.sun.color),c=o?p(o.color):s,l={elevation:o?D(i.sun.elevation,o.elevation,a):i.sun.elevation,azimuth:o?D(i.sun.azimuth,o.azimuth,a):i.sun.azimuth,intensity:o?D(i.sun.intensity,o.intensity,a):i.sun.intensity,color:[0,1,2].map(e=>D(s[e],c[e],a)),shadowStrength:o?D(i.sun.shadowStrength,o.shadowStrength,a):i.sun.shadowStrength,fogStart:i.fog.start,fogEnd:i.fog.end};if(n){let t=Math.max(0,Math.min(1,1-r))*.4,i=p(e.sun.color);l.intensity=D(l.intensity,e.sun.intensity,t),l.shadowStrength=D(l.shadowStrength,e.sun.shadowStrength,t*.8),l.color=l.color.map((e,n)=>D(e,i[n],t)),l.fogStart=D(n.fog.start,e.fog.start,t),l.fogEnd=D(n.fog.end,e.fog.end,t);let a=Math.max(0,r-.9)*10;l.fogEnd*=1-.12*a}return l}var es={from:3,full:16},ts=new Map;function F(e){let t=ts.get(e);return t||ts.set(e,t=p(e)),t}function ns(e,t,n){let r=e===0?[1,-n,-t]:e===1?[-1,-n,t]:e===2?[t,1,n]:e===3?[t,-1,-n]:e===4?[t,-n,1]:[-t,-n,-1],i=Math.hypot(r[0],r[1],r[2]);return[r[0]/i,r[1]/i,r[2]/i]}var I=(e,t)=>{let n=Math.imul(e,374761393)+Math.imul(t,668265263);return(((n=Math.imul(n^n>>>13,0x4bf19f61))^n>>>16)>>>0)/0xffffffff};function T(e,t){let n=Math.floor(e),r=Math.floor(t),i=e-n,a=t-r,o=i*i*(3-2*i),s=a*a*(3-2*a),c=I(n,r),l=I(n+1,r),u=I(n,r+1),d=I(n+1,r+1);return c+(l-c)*o+(u-c)*s+(c-l-u+d)*o*s}var rs=(e,t)=>T(e,t)*.5+T(e*2.03+17,t*2.03+5)*.25+T(e*4.1+3,t*4.1+29)*.15+T(e*8.3+11,t*8.3+7)*.1,R=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},z=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n];function is(e,t,n,r=1){let i=F(e.sky.zenith),a=F(e.sky.horizon),o=F(e.sky.ground),s=t[1];if(s<0){let r=z(a,o,.6*R(0,.3,-s)),i=e.cloudSea;if(!i)return r;let c=-s+.04,l=rs(t[0]/c*i.scale,t[2]/c*i.scale),u=Math.max(0,t[0]*n[0]+t[2]*n[2])/Math.max(.2,Math.hypot(n[0],n[2]));return z(a,z(F(i.shade),F(i.top),R(.3,.72,l)*(.75+.25*u)),R(.01,.22,-s))}let c=z(a,i,1-(1-s)**2.6),l=Math.max(0,t[0]*n[0]+t[1]*n[1]+t[2]*n[2]),u=s+.12,d=rs(t[0]/u*1.6,t[2]/u*1.6),f=e.sky.clouds,p=R(1-f-.05,1-f+.35,d)*R(.02,.25,s),m=z(z(F(e.sky.cloud),a,.35),F(e.sky.cloud),.6+.4*l);if(c=z(c,m,p*.9),e.moonlit){let n=1-p,r=I(Math.floor(t[0]*150)+Math.floor(t[1]*150)*977,Math.floor(t[2]*150));r<.004*e.moonlit.stars&&(c=z(c,[.72,.8,.94],n**3*R(.06,.3,s)*(.12+.8*(r/(.004*e.moonlit.stars))**3)*(1-l**8)));let i=p*(1-p)*4;c=z(c,F(e.moonlit.rim),Math.min(1,i*(.1+.75*l**5)+p*.18*l**3))}let h=F(e.sky.glow),g=1-p*.85,_=r*l**400*.9+(1-r)*l**45*.3,v=l**6*.35*(.4+.6*g)+_*g,M=e=>Math.min(1,c[e]+(h[e]-c[e]*.4)*v);return[M(0),M(1),M(2)]}var as=e=>e<=.04045?e/12.92:((e+.055)/1.055)**2.4,os=e=>e<=.0031308?e*12.92:1.055*e**(1/2.4)-.055;function*ss(e,t,n=256,r=1,i=32,a=1){let o=[];for(let s=0;s<6;s++){let c=new Uint8Array(n*n*4);for(let o=0;o<n;o++){o%i===0&&(yield`sky`);for(let i=0;i<n;i++){let l=ns(s,(i+.5)/n*2-1,(o+.5)/n*2-1),u=is(e,[-l[0],l[1],l[2]],t,a),d=(o*n+i)*4;for(let e=0;e<3;e++)c[d+e]=Math.round(Math.min(1,os(as(u[e])*r))*255);c[d+3]=255}}o.push(c)}return o}var cs=class{capacity;positions;colors;uvs;indices;count=0;right=[1,0,0];up=[0,1,0];constructor(e){if(this.capacity=e,!Number.isInteger(e)||e<1||e*4>65535)throw Error(`Invalid billboard capacity`);this.positions=new Float32Array(e*12),this.colors=new Uint8Array(e*16).fill(255),this.uvs=new Float32Array(e*8),this.indices=new Uint16Array(e*6);for(let t=0;t<e;t++)this.uvs.set([0,0,1,0,1,1,0,1],t*8),this.indices.set([t*4,t*4+1,t*4+2,t*4,t*4+2,t*4+3],t*6)}begin(e,t){this.count=0,this.right=[e[0],e[1],e[2]],this.up=[t[0],t[1],t[2]]}add(e,t,n,r,i,a=0,o=1){if(this.count>=this.capacity||o<=0)return;let s=a*Math.PI/180,c=Math.cos(s),l=Math.sin(s),u=this.right,d=this.up,f=[(u[0]*c+d[0]*l)*r/2,(u[1]*c+d[1]*l)*r/2,(u[2]*c+d[2]*l)*r/2],p=[(d[0]*c-u[0]*l)*i/2,(d[1]*c-u[1]*l)*i/2,(d[2]*c-u[2]*l)*i/2],m=this.positions,h=this.count*12,g=[[-1,-1],[1,-1],[1,1],[-1,1]];for(let r=0;r<4;r++){let[i,a]=g[r];m[h+r*3]=e+f[0]*i+p[0]*a,m[h+r*3+1]=t+f[1]*i+p[1]*a,m[h+r*3+2]=n+f[2]*i+p[2]*a,this.colors[this.count*16+r*4+3]=Math.round(Math.min(1,o)*255)}this.count++}end(){return this.positions.fill(0,this.count*12),this.count}},ls={openSeconds:1.4,closeSeconds:.4,baseRiseSeconds:15,baseFallSeconds:90,strength:.55,deadZone:.5,min:.6,max:2.1,sampleCap:4},B=e=>e.toFixed(4),us=(e=ls)=>`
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
      sum += log(clamp(l, 1e-5, ${B(e.sampleCap)})) * w;
      weight += w;
    }
  }
  vec4 before = texelFetch(bmEyeBefore, ivec2(0), 0);
  float lum = weight > 0.0 ? sum / weight : before.r;
  if (!(before.a > 0.5)) {
    gl_FragColor = vec4(lum, 1.0, 0.0, weight > 0.0 ? 1.0 : 0.0);
    return;
  }
  float base = approach(before.r, lum, lum > before.r ? ${B(e.baseRiseSeconds)} : ${B(e.baseFallSeconds)});
  float d = base - lum;
  float beyond = sign(d) * max(0.0, abs(d) - ${B(e.deadZone)});
  float target = clamp(exp(beyond * ${B(e.strength)}), ${B(e.min)}, ${B(e.max)});
  float exposure = approach(before.g, target, target > before.g ? ${B(e.openSeconds)} : ${B(e.closeSeconds)});
  gl_FragColor = vec4(base, exposure, 0.0, 1.0);
}
`,ds=(e,t)=>e.scope.resolve(`bmEyeState`).setValue(t),ec=new WeakMap;function tc(e){let t=ec.get(e)??new H(e,{name:`EyeAtRest`,width:1,height:1,format:7,mipmaps:!1,minFilter:0,magFilter:0,levels:[new Uint8Array([255,255,255,255])]});ec.set(e,t),ds(e,t)}var nc=class extends tr{sceneTexture;elapsed=0;targets;source;previous;seconds;index=0;constructor(e,t){super(e),this.sceneTexture=t;let n=j(e),r=P;n.set(`bmEyePS`,us()),this.shader=r.createShader(e,{uniqueName:`BmEyeAdaptation`,attributes:{aPosition:E},vertexChunk:`quadVS`,fragmentChunk:`bmEyePS`}),this.targets=[0,1].map(t=>{let n=new H(e,{name:`Eye-${t}`,width:1,height:1,format:14,mipmaps:!1,minFilter:0,magFilter:0});return new L({name:`Eye-${t}`,colorBuffer:n,depth:!1})}),this.init(this.targets[0]),this.source=e.scope.resolve(`sourceTexture`),this.previous=e.scope.resolve(`bmEyeBefore`),this.seconds=e.scope.resolve(`bmEyeSeconds`)}turn(){this.index=1-this.index,this.renderTarget=this.targets[this.index]}before(){let e=this.targets[1-this.index].colorBuffer;this.source.setValue(this.sceneTexture),this.previous.setValue(e),this.seconds.setValue(Math.min(this.elapsed,.25)),this.elapsed=0}after(){ds(this.device,this.targets[this.index].colorBuffer)}destroy(){super.destroy(),tc(this.device);for(let e of this.targets)e.destroyTextureBuffers(),e.destroy()}},rc={least:4},ic=`float stepCount = uFogScatterParams.y;`;function ac(e,t=rc.least){if(e.includes(ic)&&e.includes(`float rayLength = min(`))return e.replace(ic,`float stepCount = max(min(${t.toFixed(1)}, uFogScatterParams.y), ceil(uFogScatterParams.y * sqrt(rayLength / uFogParams.w)));`)}var oc={stopUnder:32,widths:[2.2,4.9,9.5,24],smallest:64};function sc(e,t,n=oc){let r=Math.min(e,t),i=0;if(r<n.smallest)return 0;do r=Math.floor(r/2),i++;while(r>=n.stopUnder);return i}var cc=e=>{let t=0;for(let n=0;n<e;n++)t+=4**-n;return Math.sqrt(t)},lc=e=>e.toFixed(5),uc=(e=oc.widths)=>`
uniform sampler2D sourceTexture;
varying vec2 uv0;
void main() {
  ivec2 size = textureSize(sourceTexture, 0);
  ivec2 here = ivec2(gl_FragCoord.xy);
  const vec4 falloff = vec4(${e.map(e=>lc(-1/(2*e*e))).join(`, `)});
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
`,dc=class extends tr{textures;ids;constructor(e,t,n,r,i){super(e),this.textures=i,j(e).set(`${t}PS`,n),this.shader=P.createShader(e,{uniqueName:t,attributes:{aPosition:E},vertexChunk:`quadVS`,fragmentChunk:`${t}PS`}),this.ids=r.map(t=>e.scope.resolve(t))}execute(){this.ids.forEach((e,t)=>e.setValue(this.textures[t])),super.execute()}},el={start:30,end:60},tl=`ao = pow(ao, uPower);`,nl=`void main()`,rl=`vec3 normal = computeViewSpaceNormal(origin, uv);`;function il(e,t=el){if(!e.includes(tl)||!e.includes(`highp vec3 origin`)||!e.includes(rl)||!e.includes(nl))return;let[n,r]=[t.start.toFixed(1),t.end.toFixed(1)];return e.replace(nl,`${rn}
${nl}`).replace(tl,`${tl}
		ao = mix(ao, 1.0, smoothstep(${n}, ${r}, abs(origin.z)));
		ao = mix(ao, 1.0, bmVeil(origin).x);`).replace(rl,`if (abs(origin.z) >= ${r}) {
			gl_FragColor = vec4(1.0);
			return;
		}
		${rl}`)}var V={steps:5,grainPixels:2.2,grain:.16,lineFade:[45,120],line:.6,halo:.12,handDepth:1.15,tone:.6,chroma:.7,farFrom:.18,own:.45,lowLift:1.25,disc:3.4,ring:1.9},w=e=>e.toFixed(4),al=`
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
  float t = l * ${w(V.steps)} + grain * ${w(V.grain)};
  l = mix(l, (floor(t) + smoothstep(0.1, 0.9, fract(t))) / ${w(V.steps)}, 0.5);
  vec3 mid = mix(mix(bmInks[1], bmInks[4] * 0.82, warm), bmInks[3] * 0.74, far);
  vec3 light = mix(mix(bmInks[2], mix(bmInks[4], bmInks[2], 0.35), warm), bmInks[3], far);
  vec3 ink = mix(bmInks[0], mid, smoothstep(0.03, 0.30, l));
  ink = mix(ink, light, smoothstep(0.28, 0.62, l));
  ink = mix(ink, bmInks[5], smoothstep(0.64, 0.95, l));
  // Cool cloth keeps its colour: field grey and horizon blue are how a man is known.
  float cool = smoothstep(0.12, 0.4, sat) * step(g.r, g.b) * near;
  vec3 printed = ink + (g - luma) * mix(bmPrintOwn * near, max(bmPrintOwn, 0.95), cool);
  float inked = dot(printed, bmLumaWeights);
  printed = mix(inked, luma, ${w(V.tone)} * smoothstep(0.08, 0.3, luma)) + (printed - inked) * ${w(V.chroma)};
  float blue = smoothstep(0.62, 0.8, sat) * step(g.r, g.b) * smoothstep(0.52, 0.7, hi);
  // Fire over the sky is thin and paler, and no sky is that orange.
  float hot = smoothstep(mix(0.4, 0.7, near), mix(0.6, 0.85, near), sat) * step(g.b, g.r) * smoothstep(0.6, 0.8, hi);
  // Fire has no depth of its own: a tracer against the sky must not print as sky.
  return mix(printed, g, max(blue * near, hot));
}
vec3 bmPrintDisc(vec3 c, vec2 uv, float aspect, float grain) {
  float r = length((uv - bmPrintSun.xy) * vec2(aspect, 1.0)) / max(bmPrintSun.z, 1e-4) + grain * 0.03;
  c = mix(c, bmInks[6], 0.38 * (1.0 - smoothstep(${w(V.ring-.05)}, ${w(V.ring+.05)}, r)));
  return mix(c, bmInks[6], 1.0 - smoothstep(0.985, 1.015, r));
}
`,ol=`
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
  float line = max(rim.x, rim.y) * (1.0 - smoothstep(${w(V.lineFade[0])}, ${w(V.lineFade[1])}, depth));
  // The other side of that rim: a pale edge on what lies well behind.
  float front = min(min(l, r), min(d, u)), back = max(max(l, r), max(d, u));
  float behind = smoothstep(0.12, 0.4, 1.0 - front / depth) * step(${w(V.handDepth)}, front) * (1.0 - smoothstep(${w(V.lineFade[0])}, ${w(V.lineFade[1])}, front));
  broken = max(back, depth) > min(front, depth) * 1.03;
  return line - behind * (1.0 - line) * step(depth, bmPrintLens.y * 0.97);
}
`,sl=`
#ifndef BM_PRINT_COMPOSE
#define BM_PRINT_COMPOSE
uniform highp sampler2D uSceneDepthMap;
uniform highp sampler3D bmGrain;
${ol}
${rn}
uniform vec3 bmPrintEye;
uniform vec3 bmPrintRight;
uniform vec3 bmPrintUp;
uniform vec3 bmPrintAhead;
${t}
// Crayon grain, -0.5 to 0.5, that lies on the world.
float bmPrintGrain(vec2 uv, float aspect, float depth) {
  vec2 lens = (uv * 2.0 - 1.0) * vec2(aspect, 1.0) * bmPrintLens.z;
  highp vec3 at = depth < ${w(V.handDepth)}
    ? vec3(lens, 1.0) * depth
    : bmPrintEye + (bmPrintAhead + bmPrintRight * lens.x + bmPrintUp * lens.y) * depth;
  // Metres a grain spans here, between two powers of two.
  float level = log2(depth * bmPrintLens.z * ${w(2*V.grainPixels/800)});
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
  c = mix(c, bmInks[0], max(edge, 0.0) * ${w(V.line)});
  c = mix(c, mix(c, bmInks[5], 0.6), max(-edge, 0.0) * ${w(V.halo)});
  return mix(g, c, bmPrintStrength);
}
#endif
`,cl=`
if (bmPrint.x > 0.5 && bmPrint.x < 1.5)
  result = pow(max(bmPrintPage(pow(clamp(result, 0.0, 1.0), vec3(1.0 / 2.2)), uv, scene.a), vec3(0.0)), vec3(2.2));
`;function ll(e=64){let t=49734321,n=()=>(((t=Math.imul(t^t>>>15,739982445)+0x9e3779b9|0)^t>>>13)>>>0)/4294967296,r=e/2,i=Float32Array.from({length:r**3},n),a=new Uint8Array(e**3),o=0;for(let t=0;t<e;t++)for(let s=0;s<e;s++)for(let c=0;c<e;c++,o++)a[o]=255*(i[(c>>1)+r*((s>>1)+r*(t>>1))]*.55+n()*.45);return a}var ul=new WeakMap;function dl(e){let t=ul.get(e);return t||(t=new H(e,{name:`print grain`,volume:!0,width:64,height:64,depth:64,format:52,mipmaps:!1,minFilter:1,magFilter:1,addressU:0,addressV:0,addressW:0,levels:[ll()]}),ul.set(e,t)),t}var eu=new Float32Array(21),tu=new r,U=e=>[e.x,e.y,e.z],W={most:4},nu=`
uniform float bmGlowCount;
uniform vec4 bmGlowAt[${W.most}]; // as the camera sees it, and its reach
uniform vec4 bmGlowTint[${W.most}]; // light on things, and in the air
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
  for (int i = 0; i < ${W.most}; i++) {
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
`,ru=[],iu=class{lights=ru;at=new Float32Array(W.most*4);tint=new Float32Array(W.most*4);view=new Float32Array(2);last=0;ids;constructor(e){this.ids=[`bmGlowCount`,`bmGlowAt[0]`,`bmGlowTint[0]`,`bmGlowView`,`bmGlowRise`].map(t=>e.scope.resolve(t)),this.ids[0].setValue(0),this.ids[1].setValue(this.at),this.ids[2].setValue(this.tint),this.ids[3].setValue(this.view),this.ids[4].setValue(0)}set(e){this.lights=e}aim(e){let t=Math.min(this.lights.length,W.most),n=0;for(let e=0;e<t;e++)n+=this.lights[e].r;if(this.ids[0].setValue(t),this.ids[4].setValue(+(n>this.last)),this.last=n,!t)return;let r=e.viewMatrix.data,i=e.projectionMatrix.data;this.view[0]=1/i[0],this.view[1]=1/i[5];for(let e=0;e<t;e++){let{x:t,y:n,z:i,reach:a,r:o,g:s,b:c,air:l}=this.lights[e];for(let a=0;a<3;a++)this.at[e*4+a]=r[a]*t+r[4+a]*n+r[8+a]*i+r[12+a];this.at[e*4+3]=a,this.tint.set([o,s,c,l],e*4)}this.ids[1].setValue(this.at),this.ids[2].setValue(this.tint),this.ids[3].setValue(this.view)}},au=new WeakMap;function ou(e){let t=au.get(e);return t||au.set(e,t=new iu(e)),t}var su={viewModelDepth:1.15,stillBlend:.09,movingBlend:.22,fastPixels:24,jumpPixels:48,edgeFade:.8,hot:[.6,.95],clipSigma:1.25,extraSharpness:.1,jitter:1},G=e=>e.toFixed(4);function cu(e=su){return`
#include "sampleCatmullRomPS"
#include "screenDepthPS"
${st()?lt:ol}
${nu}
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
  bool viewModel = nearest < ${G(e.viewModelDepth)};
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
  history = clipToBox(mean - ${G(e.clipSigma)} * sigma, mean + ${G(e.clipSigma)} * sigma, history);

  float pixels = length((uv0 - historyUv) * textureSize);
  float blend = mix(${G(e.stillBlend)}, ${G(e.movingBlend)}, clamp(pixels / ${G(e.fastPixels)}, 0.0, 1.0));
  // What was there before a burst is too dark now: kept, it left dark specks in the grass.
  float fresh = max(blend, bmGlowRise * clamp(lit.r * 8.0, 0.0, 1.0));
  fresh = max(fresh, smoothstep(${G(e.hot[0])}, ${G(e.hot[1])}, hot));
  float wCurrent = fresh / (1.0 + current.x);
  float wHistory = (1.0 - fresh) / (1.0 + history.x);
  vec3 resolved = (current * wCurrent + history * wHistory) / (wCurrent + wHistory);
  // No clipping box holds the edges, so what they were must go at once where
  // nothing is broken now, and wherever the view has jumped.
  float renew = pixels > ${G(e.jumpPixels)} ? 1.0 : broken ? blend : ${G(e.edgeFade)};
  gl_FragColor = vec4(max(fromYCoCg(resolved), vec3(0.0)), clamp(mix(before.a, edge, renew), -1.0, 1.0));
}
`}var lu=typeof location<`u`&&new URLSearchParams(location.search).has(`depthPrepass`),uu=class extends rr{get hooks(){return this}wantsResolvedDepth(){let e=this.hooks.options;return!!e&&e.prepassEnabled&&!e.stencil&&e.ssaoType!==`lighting`}sanitizeOptions(e){let t=super.sanitizeOptions(e);return t.sceneTextureDepth&&t.samples===1&&!t.stencil&&t.ssaoType!==`lighting`&&(t.sceneTextureDepth=!1,t.prepassEnabled=!0),t}createRenderTarget(e,t,n,r,i){if(e!==`SceneColor`||!t||!this.wantsResolvedDepth())return super.createRenderTarget(e,t,n,r,i);let a=this.app.graphicsDevice,o=super.createRenderTarget(e,!1,!1,r,i),s=[...o._colorBuffers];return o.destroy(),this.resolvedDepth=new H(a,{name:`SceneResolvedDepth`,width:4,height:4,format:16,mipmaps:!1,minFilter:0,magFilter:0,addressU:1,addressV:1}),new L({name:e,colorBuffers:s,depthBuffer:this.resolvedDepth,samples:r})}setupScenePrepass(e){if(!this.resolvedDepth)return super.setupScenePrepass(e);let t=this.cameraComponent.shaderParams;t.sceneDepthMapLinear=!1,t.sceneDepthMapPacked=!1,t.sceneDepthMapReciprocal=!1}setupScenePass(e){let t=super.setupScenePass(e),n=this.hooks.scenePass;return this.resolvedDepth&&n&&(n.depthStencilOps.storeDepth=!0,n.depthStencilOps.resolveDepth=!0),t}setupSsaoPass(e){super.setupSsaoPass(e),function(e,t,n){let r=j(t),i=P;if(!e||!r||!i)return!1;let a=r.get(`ssaoPS`),o=a&&il(a);if(!o)return!1;r.set(`ssaoFadedPS`,o);let s=new Map,c=i.addScreenDepthChunkDefines(n.shaderParams,s);return e.shader=i.createShader(t,{uniqueName:`SsaoFadedShader${c}`,attributes:{aPosition:E},vertexChunk:`quadVS`,fragmentChunk:`ssaoFadedPS`,fragmentDefines:s}),!0}(this.hooks.ssaoPass,this.app.graphicsDevice,this.cameraComponent)}setupBloomPass(e,t){super.setupBloomPass(e,t),S(`shortbloom`)&&function(e,t){if(!e||!t.isWebGL2||!j(t)||!P||[`frameUpdate`,`calcMipLevels`,`createRenderPasses`,`destroyRenderPasses`,`destroyRenderTargets`].some(t=>typeof e[t]!=`function`))return!1;let n=e.frameUpdate.bind(e),r=e.calcMipLevels.bind(e),i=e.createRenderPasses.bind(e),a=!1;return e.frameUpdate=()=>{let{width:t,height:r}=e._sourceTexture,i=sc(t,r)>0;i!==a&&(e.destroyRenderPasses(),e.destroyRenderTargets(1),a=i),n()},e.calcMipLevels=(e,t,n)=>a?sc(e,t)+1:r(e,t,n),e.createRenderPasses=n=>{if(!a)return i(n);let r=n-1,o=e.renderTargets,s=o[r-1].colorBuffer,c=o[r];i(r);for(let t of e.beforePasses.splice(r))t.destroy();let l=new dc(t,`BmGlowWide`,uc(),[`sourceTexture`],[s]);l.init(c,{resizeSource:s,scaleX:1,scaleY:1}),l.setClearColor(sn.BLACK);let u=[...o.slice(1,r-1),c].map(e=>e.colorBuffer),d=new dc(t,`BmGlowLayers${u.length}`,(e=>`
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
  gl_FragColor = vec4(${Array.from({length:e},(e,t)=>`tent(bmGlow${t}, ${lc(cc(t+1))})`).join(` + `)}, 1.0);
}
`)(u.length),u.map((e,t)=>`bmGlow${t}`),u);d.init(o[0]),d.blendState=ln.ADDBLEND,e.beforePasses.push(l,d)},!0}(this.hooks.bloomPass,this.app.graphicsDevice)}setupVolumetricFogPass(e){this.resolvedDepth&&e.samples===1&&(this.hooks.rtSceneColor??=new L({name:`SceneColorOnly`,colorBuffers:[this.hooks.sceneTexture],depth:!1})),super.setupVolumetricFogPass(e),S(`shaftsteps`)&&function(e){let t=j(e),n=t?.get(`volumetricFogPS`),r=n&&ac(n);return!t||!r?!1:(t.set(`volumetricFogPS`,r),!0)}(this.app.graphicsDevice)}setupTaaPass(e){let t=super.setupTaaPass(e),n=this.hooks.taaPass;return function(e,t,n){let r=j(t),i=P;if(!e||!r||!i||typeof e.before!=`function`||!r.get(`sampleCatmullRomPS`)||!r.get(`screenDepthPS`))return!1;r.set(`bmTaaResolvePS`,cu());let a=new Map,o=i.addScreenDepthChunkDefines(n.shaderParams,a);e.shader=i.createShader(t,{uniqueName:`BmTaaResolveShader${o}`,attributes:{aPosition:E},vertexChunk:`quadVS`,fragmentChunk:`bmTaaResolvePS`,fragmentDefines:a}),e.historyTextures.length&&function(e,t){e.historyTextures.forEach((n,r)=>{e.historyRenderTargets[r].destroy(),n.destroy();let i=e.historyTextures[r]=new H(t,{name:`TAA history with edges ${r}`,width:4,height:4,format:12,mipmaps:!1,minFilter:1,magFilter:1,addressU:1,addressV:1});e.historyRenderTargets[r]=new L({colorBuffer:i,depth:!1})}),e.historyTexture=e.historyTextures[0],e.init(e.historyRenderTargets[0],{resizeSource:e.sourceTexture})}(e,t);let s=t.scope.resolve(`taaFresh`),c=e.before.bind(e),l=0,u=0;return e.before=()=>{c(),ou(t).aim(n.camera);let{width:r,height:i}=e.sourceTexture;s.setValue(+(r!==l||i!==u)),l=r,u=i},!0}(n,this.app.graphicsDevice,this.cameraComponent),n?.historyTexture??t}frameUpdate(){if(super.frameUpdate(),this.eyePass?.turn(),!this.resolvedDepth)return;let e=this.hooks.scenePass,t=e.options.resizeSource??this.app.graphicsDevice.backBuffer;this.hooks.rtSceneColor?.resize(Math.floor(t.width*e.scaleX),Math.floor(t.height*e.scaleY));let n=this.app.graphicsDevice;n.scope.resolve(`uSceneDepthMap`).setValue(this.resolvedDepth),this.cameraComponent.camera.publishSceneDepthMap?.(this.resolvedDepth,n.renderVersion)}collectPasses(){let e=super.collectPasses(),t=this.hooks,n=this.app.graphicsDevice;if(typeof location<`u`&&new URLSearchParams(location.search).get(`adapt`)===`0`||!(n.isWebGL2&&n.textureFloatRenderable)||!t.sceneTexture)return e;this.eyePass??=new nc(n,t.sceneTexture);let r=e.indexOf(t.composePass);return e.splice(r<0?e.length:r,0,this.eyePass),e}reset(){this.eyePass?.destroy(),this.eyePass=null,this.resolvedDepth=null,super.reset()}},du=class extends ar{createRenderPass(){let e=this;return function(e){let t=rr?.prototype;return!lu&&e.isWebGL2&&!!t&&[`createRenderTarget`,`setupScenePrepass`,`setupScenePass`,`setupSsaoPass`,`sanitizeOptions`,`frameUpdate`,`reset`].every(e=>typeof t[e]==`function`)}(e.app.graphicsDevice)?new uu(e.app,this,e.cameraComponent,e.options):super.createRenderPass()}get eyePass(){let e=this.renderPassCamera;return e instanceof uu?e.eyePass??void 0:void 0}get sceneTarget(){let e=this.renderPassCamera;return e?.sceneTexture&&{format:e.sceneTexture.format,samples:e.options?.samples??1}}get resolvedDepth(){let e=this.renderPassCamera;return e instanceof uu&&!!e.resolvedDepth&&!e.prePass}};function ed(e,t=!0){return t?{bloom:e?.5:.45,bloomThreshold:e?.65:.8,sharpness:.2,grain:e?.022:.014,dither:!0}:{bloom:0,bloomThreshold:0,sharpness:0,grain:0,dither:!1}}var td=()=>{let e=typeof location>`u`?null:new URLSearchParams(location.search).get(`bloom`),[t,n]=(e??``).split(`,`).map(Number);return e===null||!Number.isFinite(t)?void 0:{intensity:Math.max(0,t),threshold:Number.isFinite(n)?Math.max(0,n):void 0}},nd=()=>typeof location>`u`||new URLSearchParams(location.search).get(`finish`)!==`0`,rd=new WeakSet,K={pictures:16,patience:240},id=class{device;timer;times=[];waiting=[];asked=!1;open=!1;seen=0;glances=0;glanced=[];constructor(e,t){this.device=e,this.timer=t}ask(){return this.timer?(this.asked=!0,this.times.length>=K.pictures?[...this.times].sort((e,t)=>e-t)[this.times.length>>1]:this.seen>K.patience?null:void 0):null}rest(){this.asked=!1,this.times=[],this.seen=0}glance(){let e=this.glanced.sort((e,t)=>e-t),t=e[e.length>>1];return this.glanced=[],this.glances=this.timer?K.pictures:0,t}get wanted(){return this.asked&&this.times.length+this.waiting.length<K.pictures}keep(e){this.asked&&this.times.push(e),this.glanced.length<K.pictures&&this.glanced.push(e)}begin(){let{gl:e,gpuProfiler:t}=this.device;if(!e||!this.timer||t?.enabled||(this.collect(e,this.timer),!this.wanted&&!this.glances))return;let n=e.createQuery();n&&(this.glances&&this.glances--,e.beginQuery(this.timer.TIME_ELAPSED_EXT,n),this.waiting.push(n),this.open=!0)}end(){this.asked&&this.seen++;let{gl:e,gpuProfiler:t}=this.device;t?.enabled?this.asked&&t.frameTime&&this.times.push(t.frameTime):this.open&&e.endQuery(this.timer.TIME_ELAPSED_EXT),this.open=!1}collect(e,t){if(!this.waiting.length)return;let n=e.getParameter(t.GPU_DISJOINT_EXT);for(;this.waiting.length&&(n||e.getQueryParameter(this.waiting[0],e.QUERY_RESULT_AVAILABLE));){let t=this.waiting.shift();n||this.keep(e.getQueryParameter(t,e.QUERY_RESULT)/1e6),e.deleteQuery(t)}}},ad=new WeakMap;function od(e){let t=ad.get(e);if(!t){let n=e.graphicsDevice;t=new id(n,n.gl?.getExtension(`EXT_disjoint_timer_query_webgl2`)??null),e.on(`prerender`,t.begin,t),e.on(`postrender`,t.end,t),ad.set(e,t)}return t}var sd={maxPixelRatio:2,targetFps:60,steps:4,window:45,missAt:1.12,pacedMissAt:1.06,bigMissAt:1.6,keepAt:1.04,keepWindows:2,barMs:8e3,maxBarMs:12e4,fits:1.1,fitsAgain:.8,askAgainMs:1e4,crawlMs:50,crawlSpellMs:4e3,crawlSpells:2,crawlMostMs:500,walkMs:22},cd=[240,165,144,120,100,90,75,60,50,30];function ld(e){let t=1e3/60;for(let n of cd)Math.abs(1e3/n-e)<Math.abs(t-e)&&(t=1e3/n);return t}var ud=(e,t=sd)=>Math.max(1,Math.min(t.maxPixelRatio,e||1)),dd=class{maxRatio;rules;gauge;least;lastRatio;floor;level=0;samples=[];refreshMs;kept=0;clock=0;barredUntil=new Map;barMs;crawling=!1;stillCrawling=!1;crawls=0;spellMs=0;spellFrames=0;dropped=new Set;constructor(e,t=sd,n,r=1,i=r){this.maxRatio=e,this.rules=t,this.gauge=n,this.least=r,this.lastRatio=i,this.maxRatio=Math.max(1,e),this.floor=Math.min(1,r)/this.maxRatio,this.barMs=t.barMs}get scale(){return this.crawling?this.lastRatio/this.maxRatio:this.scaleAt(this.level)}scaleAt(e){return this.floor>=1?1:this.floor+(1-this.floor)*e/this.rules.steps}fits(e,t){let n=this.gauge?this.gauge.ask():null;if(n===void 0)return;let r=(this.scaleAt(e)/this.scale)**2;return n===null||n*r<=t*(this.dropped.has(e)?this.rules.fitsAgain:this.rules.fits)}get pixelRatio(){return this.scale*this.maxRatio}get last(){return this.crawling}get shadeless(){return this.stillCrawling}get room(){return{less:this.level>0,more:this.floor<1&&this.level<this.rules.steps}}get refresh(){return this.refreshMs}crawl(e,t){if(this.lastRatio>=this.least||this.level>0||!t||!(e>0))return this.crawls=this.spellMs=this.spellFrames=0,!1;if(this.spellMs+=Math.min(e,this.rules.crawlMostMs),this.spellFrames++,this.spellMs<this.rules.crawlSpellMs)return!1;let n=this.spellMs/this.spellFrames;if(this.spellMs=this.spellFrames=0,this.crawls=n>this.rules.crawlMs?Math.max(0,this.crawls)+1:n<this.rules.walkMs?Math.min(0,this.crawls)-1:0,Math.abs(this.crawls)<this.rules.crawlSpells)return!1;let r=this.crawling;return this.stillCrawling=r&&this.crawls>0,this.crawling=this.crawls>0,this.crawls=0,this.crawling!==r}frame(e,t,n,r=!1){if(this.crawl(e,t))return this.scale;if(!(e>0)||e>250||(this.clock+=e,this.samples.push(e),this.samples.length<this.rules.window))return;let i=[...this.samples].sort((e,t)=>e-t),a=this.samples.reduce((e,t)=>e+t,0)/this.samples.length;this.samples=[];let o=ld(i[Math.floor(i.length*.1)]);if(this.refreshMs=Math.min(this.refreshMs??o,o),!t||this.floor>=1){this.kept=0,this.gauge?.rest();return}let s=n??Math.max(this.refreshMs,1e3/this.rules.targetFps),c=n?this.rules.pacedMissAt:this.rules.missAt,l=this.level;if(!this.crawling){if(a>s*c&&this.level>0){let e=a>s*this.rules.bigMissAt?2:1;this.barredUntil.set(this.level,this.clock+this.barMs),this.dropped.add(this.level),this.barMs=Math.min(this.rules.maxBarMs,this.barMs*2),this.level=Math.max(0,this.level-e),this.kept=0}else if(a<s*this.rules.keepAt&&!r){this.kept++;let e=this.level+1;if(this.kept>=this.rules.keepWindows&&e<=this.rules.steps&&(this.barredUntil.get(e)??0)<=this.clock){let t=this.fits(e,s);if(t===void 0)return;t?this.level=e:this.barredUntil.set(e,this.clock+this.rules.askAgainMs),this.kept=0}}else this.kept=0;return this.kept||this.gauge?.rest(),this.level===l?void 0:this.scale}}},ef=()=>typeof location>`u`||new URLSearchParams(location.search).get(`dynres`)!==`0`,tf={extinction:.5,ambientIntensity:.15},nf={trenches:{density:.006,heightFalloff:.09,anisotropy:.6,intensity:.9,maxDistance:140,steps:20,scale:.5},"spring-offensive":{density:.0055,heightFalloff:.08,anisotropy:.6,intensity:.9,maxDistance:150,steps:20,scale:.5},verdun:{density:.005,heightFalloff:.08,anisotropy:.55,intensity:.8,maxDistance:130,steps:20,scale:.5}};nf.souville=nf.verdun;var rf=e=>{let t=typeof location<`u`?new URLSearchParams(location.search).get(`shafts`):null;return t===`1`||t!==`0`&&!!e&&!!k(e).lightShafts};function af(e,t){let n=e.patientShaders;e.patientShaders=!1;try{return t()}finally{e.patientShaders=n}}function*of(e,t){let n=af(e,()=>cn.generateLightingSource(t)),r,i=!1;try{yield;let a=r=new H(t.device,{name:`envAtlas`,width:512,height:512,format:7,type:er,projection:dt,addressU:1,addressV:1,mipmaps:!1});for(let t of sf())af(e,()=>on(n,a,t)),yield;return i=!0,a}finally{n.destroy(),i||r?.destroy()}}function sf(){let e=(e,t,n,r)=>({rect:new or(e,t,n,r),seamPixels:1}),t=[];for(let n=0,r=0;n<6;n++)t.push({numSamples:1,...e(r,r,512>>n,256>>n)}),r+=256>>n;for(let n=1,r=256;n<7;n++){let i=256>>n;t.push({numSamples:1024,distribution:`ggx`,specularPower:Math.max(1,2048>>n*2),...e(0,r,512>>n,i)}),r+=i}return t.push({numSamples:2048,distribution:`lambert`,...e(128,384,64,32)}),t}var cf=new WeakSet;function lf(e){let{scene:t,graphicsDevice:n}=e;if(t.skybox||t.envAtlas)return()=>{};let r=e=>new H(n,{name:`sky to come`,width:4,height:4,mipmaps:!1,cubemap:e,...e?{format:20}:{format:7,type:er}}),i=t.skybox=r(!0),a=t.envAtlas=r(!1);return()=>{t.skybox===i&&(t.skybox=null),t.envAtlas===a&&(t.envAtlas=null),i.destroy(),a.destroy()}}var uf=()=>{let e=typeof location>`u`?null:new URLSearchParams(location.search).get(`tone`);return e===`neutral`?`neutral`:e===`filmic`?`filmic`:df},df=`neutral`,ep=`return mix(vec3(0.5), color, con);`,tp=`float light = dot(max(color, vec3(0.0)), vec3(0.3, 0.59, 0.11));
			return color * max((0.5 + (light - 0.5) * con) / max(light, 1e-4), 0.3);`,np=e=>e.includes(ep)?e.replace(ep,tp):void 0,rp=`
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
${al}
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
`,ip=`bmAdapt = texelFetch(bmEyeState, ivec2(0), 0).g;`;function ap(e){let t=j(e);return t?(t.set(`tonemappingNeutralPS`,rp),t.set(`composeMainStartPS`,ip),st()&&nn(e),tc(e),!0):!1}var q={height:160,tile:300,speed:4,shadow:.16,opacity:.55},op=()=>et(`clouds`),sp=(e,t,n)=>t||n?0:Math.max(0,Math.min(1,e.sky.clouds)),cp=(e=256,t=.6)=>ut(lp(e,t));function*lp(e=256,t=.6){let n=new Uint8Array(e*e*4),r=(e,t,n)=>{let r=Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453;return r-Math.floor(r)},i=(e,t,n)=>{let i=e*n,a=t*n,o=Math.floor(i),s=Math.floor(a),c=i-o,l=a-s,u=c*c*(3-2*c),d=l*l*(3-2*l),f=r(o,s,n),p=r(o+1,s,n),m=r(o,s+1,n),h=r(o+1,s+1,n);return f+(p-f)*u+(m-f)*d+(f-p-m+h)*u*d},a=1-t*.75;for(let t=0;t<e;t++){t%16==0&&(yield`clouds`);for(let r=0;r<e;r++){let o=r/e,s=t/e,c=i(o,s,4)*.5+i(o,s,8)*.25+i(o,s,16)*.15+i(o,s,32)*.1,l=Math.max(0,Math.min(1,(c-a)/.22));n.set([255,255,255,Math.round(l*255)],(t*e+r)*4)}}return n}var up=256;function dp(e,t,n=cp(up,t)){let r=new H(e,{name:`cloud layer`,width:up,height:up,format:7,mipmaps:!0,addressU:0,addressV:0,minFilter:5,magFilter:1});return r.lock().set(n),r.unlock(),r}var em=class{texture;entity;material;shadow=new Float32Array(4);sun=new Float32Array(3);height;radius;constructor(e,t,n,r,i){this.texture=r,this.height=Math.min(q.height,i*.5),this.radius=Math.sqrt(i*i-this.height*this.height)*.95;let a=e.graphicsDevice,o=this.material=new an;o.useLighting=!1,o.useSkybox=!1,o.useFog=!1,o.diffuse=new sn(0,0,0),o.emissive=new sn().fromString(n.sky.cloud),o.emissiveIntensity=1.15,o.opacityMap=this.texture,o.opacityMapChannel=`a`,o.opacity=q.opacity,o.opacityVertexColor=!0,o.opacityVertexColorChannel=`a`,o.blendType=2,o.depthWrite=!1,o.cull=0,o.update();let s=this.radius,c=q.tile,l=[],u=[],d=[],f=[],p=[0,.35,.6,.8,1];l.push(0,0,0),u.push(0,0),d.push(1,1,1,1);for(let e=1;e<p.length;e++)for(let t=0;t<32;t++){let n=t/32*Math.PI*2,r=Math.cos(n)*p[e]*s,i=Math.sin(n)*p[e]*s;l.push(r,0,i),u.push(r/c,i/c),d.push(1,1,1,1-Math.max(0,Math.min(1,(p[e]-.5)/.5))**1.5)}for(let e=0;e<32;e++)f.push(0,1+e,1+(e+1)%32);for(let e=1;e<p.length-1;e++)for(let t=0;t<32;t++){let n=1+(e-1)*32+t,r=1+(e-1)*32+(t+1)%32;f.push(n,n+32,r+32,n,r+32,r)}let m=new A(a);m.setPositions(l),m.setNormals(l.map((e,t)=>t%3==1?-1:0)),m.setUvs(0,u),m.setColors(d),m.setIndices(f),m.update(4),this.entity=new nr(`cloud layer`);let h=new O(m,o,this.entity);h.cull=!1,this.entity.addComponent(`render`,{meshInstances:[h],castShadows:!1,receiveShadows:!1}),t.addChild(this.entity)}update(e,t,n,r,i,a){let o=q.tile,s=t.x*q.speed*e%o,c=t.z*q.speed*e%o,l=Math.round((n.x-s)/o)*o+s,u=Math.round((n.z-c)/o)*o+c;this.entity.setPosition(l,this.height,u),this.shadow[0]=(-l/o%1+1)%1,this.shadow[1]=(-u/o%1+1)%1,this.shadow[2]=1/o,this.shadow[3]=i?q.shadow:0;let d=Math.max(.15,r.y);this.sun[0]=r.x/d,this.sun[1]=this.height,this.sun[2]=r.z/d,a.scope.resolve(`cloud_shadow`).setValue(this.shadow),a.scope.resolve(`cloud_sun`).setValue(this.sun)}},J={from:.45,full:.8,near:.4,far:.85,side:[.9,3.4],widest:2.4,over:[24,44]},tm=e=>Math.min(1,Math.max(0,e));function nm(e,t){let n=tm((e/t-J.from)/(J.full-J.from));return n*n*(3-2*n)}function rm(e,t,n,r,i){if(!i)return e;let a=Math.hypot(...r)||1,o=Math.max(0,(r[0]*n[0]+r[1]*n[1]+r[2]*n[2])/a)**6*i.glow,s=n=>(e[n]**2.2*(1-o)+t[n]*o)**(1/2.2);return[s(0),s(1),s(2)]}var im=([e,t,n],r)=>[e*(1-r),t*(1-r*.95),n*(1-r*.86)];function am(e,t,n){let r=t.x-e.x,i=t.z-e.z,a=Math.hypot(r,i)||1,o=Math.atan2(n,a),[s,c]=J.side;return[r/a,i/a,Math.cos(Math.min(J.widest,o*c)),Math.cos(o*s)]}var om={falloff:.07,ref:0,glow:.45};function sm(e,t,n=cm()){if(!n||e.heightFog===null)return;let r={...om,...e.heightFog??{}};return t&&(r.glow=0),r}var cm=()=>et(`heightfog`),Y=e=>e.toFixed(3),lm=`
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
						float land = smoothstep(${Y(J.near)} * fog_end, ${Y(J.far)} * fog_end, gl_FragCoord.z / gl_FragCoord.w);
						land *= smoothstep(bmHazeAt.z, bmHazeAt.w, dot(view.xz, bmHazeAt.xy) / max(length(view.xz), 0.001));
						land *= 1.0 - smoothstep(${Y(J.over[0])}, ${Y(J.over[1])}, at.y - bmHazeFoot);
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
`;function um(e){let t=j(e);return t?(t.set(`fogPS`,lm),!0):!1}var dm=new n,eh=new n;function th(e,t){let n=e.scope;n.resolve(`bmHaze`).setValue(t?[...t.color.map(e=>e**2.2),1]:[0,0,0,0]),n.resolve(`bmHazeAt`).setValue(t?.sector??[1,0,1,1]),n.resolve(`bmHazeFoot`).setValue(t?.foot??0)}function nh(e){e.diffuse=y(`#0b0f12`),e.emissive=y(`#000000`),e.specular=y(`#a9b4bd`),e.gloss=.88}var rh={color:`#a9bfe6`,intensity:1.2,range:19};function ih(e){let t=e.joint(`night lamps`,e.mapRoot);e.lampHaze=void 0;let n=e.look.nightVision??(e.map.hold&&rh);if(n&&(e.nightVision=e.joint(`night vision`,e.app.root),e.nightVision.addComponent(`light`,{type:`omni`,color:y(n.color),intensity:e.map.night?n.intensity:0,range:n.range,castShadows:!1})),e.flareRigs=Array.from({length:3},()=>{let n=e.joint(`flare light`,t);n.addComponent(`light`,{type:`omni`,color:y(`#eaf4d6`),intensity:0,range:70,castShadows:!1});let r=(n,r)=>{let i=e.joint(n,t);return i.addComponent(`render`,{type:`plane`,material:e.dustMaterial(r,!0),castShadows:!1,receiveShadows:!1}),i},i={light:n,core:r(`flare`,`#ffffff`),halo:r(`flare halo`,`#dcefc6`)};return i.light.enabled=i.core.enabled=i.halo.enabled=!1,i}),e.burstLights=Array.from({length:3},()=>{let n=e.joint(`burst light`,t);return n.addComponent(`light`,{type:`omni`,color:y(`#ffd9a0`),intensity:0,range:40,castShadows:!1,mask:3}),n.enabled=!1,{light:n,bornAt:-1e9,radius:0}}),e.craterGlows=Array.from({length:6},()=>{let n=e.joint(`crater embers`,t);return n.addComponent(`render`,{type:`plane`,material:e.dustMaterial(`#ff6a20`,!0),castShadows:!1,receiveShadows:!1}),n.enabled=!1,n}),!e.map.night)return;let r={brazier:[`#ff8a3a`,2],lantern:[`#ffc878`,.9],flag:[`#ffdca8`,.8]};for(let n of ae(e.map)){if(n.kind===`electric`)continue;let[i,a]=r[n.kind];e.joint(`${n.kind} light`,t,n.x,n.y+.25,n.z).addComponent(`light`,{type:`omni`,color:y(i),intensity:a,range:n.radius*1.35,castShadows:!1}),n.kind===`flag`&&(e.cube(`flag lamp`,n.x+.09,n.y,n.z,.1,.15,.1,`#000000`,!1,t).render.material=e.glowMaterial(`#ffd9a0`),e.cube(`flag lamp cap`,n.x+.09,n.y+.1,n.z,.13,.04,.13,`#2a2621`,!1,t))}let i=ae(e.map).filter(e=>e.kind!==`electric`);i.length&&(e.lampHaze={...e.billboards(`lamp haze`,t,i.length,`#ffae62`,.5,function(e){let t=e.texture(`lamp haze`,64,64,()=>{let e=new Uint8Array(16384);for(let t=0;t<4096;t++){let n=Math.hypot(t%64+.5-32,Math.floor(t/64)+.5-32)/32,r=Math.max(0,1-n)**2.4;e.fill(Math.round(r*255),t*4,t*4+4)}return e},!1),n=new an;return n.diffuse=y(`#000000`),n.emissive=y(`#ffa552`),n.useLighting=!1,n.useSkybox=!1,n.opacityMap=t,n.opacityMapChannel=`a`,n.blendType=6,n.depthWrite=!1,n.cull=0,n.update(),n}(e)),lamps:i});let a=M(ce(e.map)),o=new A(e.app.graphicsDevice);o.setPositions(a.positions),o.setNormals(a.normals),o.setColors(a.colors),o.setIndices(a.indices),o.update(4);let s=e.joint(`lane tape`,t),c=new O(o,e.paintedMaterial(),s);c.castShadow=!1,s.addComponent(`render`,{meshInstances:[c],castShadows:!1})}function ah(e,t,n,r,i,a,o){let s=new cs(r),c=new A(e.app.graphicsDevice),l=o??e.dustMaterial(i);l.opacity=a,l.opacityVertexColor=!0,l.opacityVertexColorChannel=`a`,l.update(),c.setPositions(s.positions),c.setUvs(0,s.uvs),c.setColors32(s.colors),c.setIndices(s.indices),c.update(4);let u=e.joint(t,n),d=new O(c,l,u);return d.castShadow=!1,d.cull=!1,u.addComponent(`render`,{meshInstances:[d],castShadows:!1,receiveShadows:!1}),{buffer:s,mesh:c}}function oh(e,t){let n=e.camera.right,r=e.camera.up;return t.buffer.begin([n.x,n.y,n.z],[r.x,r.y,r.z]),t.buffer}function sh(e,t){t.buffer.end(),t.mesh.setPositions(t.buffer.positions),t.mesh.setColors32(t.buffer.colors),t.mesh.update(4,!1)}function ch(e){let t=e.look.atmosphere,n=e.joint(`atmosphere`,e.mapRoot),r=ue(e.map,t.fieldWidth),i=se(e.map),a=ie(le(e.map)),o=new A(e.app.graphicsDevice);o.setPositions(a.positions),o.setNormals(a.normals),o.setColors(a.colors),o.setIndices(a.indices),o.update(4);let s=e.joint(`cloth on wire`,n),c=new O(o,e.paintedMaterial(),s);c.castShadow=!1,s.addComponent(`render`,{meshInstances:[c],castShadows:!1}),e.atmosphere={root:n,banks:r,sites:i,fieldMist:e.billboards(`field mist`,n,r.filter(e=>!e.trench).length||1,`#bcc1c3`,t.fieldMist),trenchMist:e.billboards(`trench mist`,n,r.filter(e=>e.trench).length||1,`#b4b9bb`,t.trenchMist),brazierSmoke:e.billboards(`brazier smoke`,n,Math.max(1,i.length*6),`#9c9d99`,.22),craterSmoke:e.billboards(`smouldering craters`,n,30,`#5e5a55`,.34),smoulders:Array.from({length:6},()=>({at:null,bornAt:-1e9})),cloth:a,clothMesh:o},n.enabled=e.quality!==`low`}function lh(e,t,n){let r=e.atmosphere;if(!r?.root.enabled)return;let i=e.drawTick(t,n)+1,a=i/30,l=e.camera.getPosition(),u=o(e.map).depth+30,d=e.look.atmosphere.fieldWidth??64,f=e.wind,p=a*at(f.strength)*.25,m=(e,t)=>((e+t/2)%t+t)%t-t/2,h=e.beginBillboards(r.fieldMist),g=e.beginBillboards(r.trenchMist);r.banks.forEach((t,n)=>{let r=t.x,i=t.z,o=t.y;if(t.trench){let e=Math.sin(a*.2+n)*1.2;r+=f.dir.x*e,i+=f.dir.z*e}else{let n=p*(t.drift/.4);r=m(t.x+f.dir.x*n,d),i=m(t.z+f.dir.z*n,u),o+=c(r,i,e.map)-c(t.x,t.z,e.map)}Math.hypot(r-l.x,o-l.y,i-l.z)>7&&(t.trench?g:h).add(r,o,i,t.w,t.h,n*23%9-4)}),e.endBillboards(r.fieldMist),e.endBillboards(r.trenchMist);let _=e.beginBillboards(r.brazierSmoke);r.sites.forEach((t,n)=>{let r=s(t.x,t.z,e.map)+.6;for(let e=0;e<6;e++){let i=(a*.09+e/6+n*.37)%1,o=.5+i*1.9,s=i*ni(f,a,t.x,t.z)*1.6,c=Math.sin(a*.7+e)*.15;_.add(t.x+f.dir.x*s-f.dir.z*c,r+i*6.5,t.z+f.dir.z*s+f.dir.x*c+Math.sin(e*2.3+n)*.2,o,o*1.2,e*41+n*17)}}),e.endBillboards(r.brazierSmoke);let v=e.beginBillboards(r.craterSmoke);for(let e of r.smoulders){let t=Math.max(0,1-(i-e.bornAt)/30/25);if(!(!e.at||t<=0))for(let n=0;n<5;n++){let r=(a*.07+n/5)%1,i=.9+r*3.4,o=r*ni(f,a,e.at.x,e.at.z)*2.4;v.add(e.at.x+f.dir.x*o,e.at.y+.3+r*7,e.at.z+f.dir.z*o+Math.sin(n*1.9)*.4,i,i*1.15,n*53,t)}}e.endBillboards(r.craterSmoke),r.cloth.update(a,f),r.clothMesh.setPositions(r.cloth.positions),r.clothMesh.setNormals(r.cloth.normals),r.clothMesh.update(4,!1)}function uh(e,t,n){let r=e.camera.getPosition(),i=e.drawTick(t,n)+1;e.nightVision?.setPosition(r.x,r.y+1.4,r.z);let a=t.flares.flares.map(e=>({at:te(e,i),strength:re(e,i)})).filter(e=>!!e.at).sort((e,t)=>Math.hypot(e.at.x-r.x,e.at.z-r.z)-Math.hypot(t.at.x-r.x,t.at.z-r.z));if(e.flareRigs.forEach((t,n)=>{let r=a[n];if(t.light.enabled=t.core.enabled=t.halo.enabled=!!r,!r)return;let{at:i,strength:o}=r;t.light.setPosition(i.x,i.y,i.z),t.light.light.intensity=9*o*(e.map.hold?X.flare:e.look.flare??1),t.light.light.range=Math.hypot(i.y,ne.radius)+6;for(let[n,r,a]of[[t.core,2.2,1],[t.halo,15,.3]])n.setPosition(i.x,i.y,i.z),e.faceCamera(n),n.setLocalScale(r,1,r),n.render.meshInstances[0].setParameter(`material_opacity`,a*o)}),e.lampHaze){let t=e.beginBillboards(e.lampHaze);for(let[n,r]of e.lampHaze.lamps.entries()){let e=r.kind===`brazier`,a=1+(Math.sin(i*.31+n*2.1)+Math.sin(i*.13+n))*(e?.09:.02),o=(e?3.4:1.5)*a;t.add(r.x,r.y+(e?.35:0),r.z,o,o,0,e?.75:.6)}e.endBillboards(e.lampHaze)}for(let t of e.burstLights){let e=i-t.bornAt;t.light.enabled=e>=0&&e<oe.burstTicks,t.light.enabled&&(t.light.light.intensity=16*(1-e/oe.burstTicks)**2)}e.craterGlows.forEach((t,n)=>{let r=e.atmosphere?.smoulders[n],a=r?.at?(i-r.bornAt)/30:1/0;t.enabled=a<20,!r?.at||a>=20||(t.setPosition(r.at.x,r.at.y+.25,r.at.z),e.faceCamera(t),t.setLocalScale(2.4,1,1.2),t.render.meshInstances[0].setParameter(`material_opacity`,.55*(1-a/20)*(.85+.15*Math.sin(i*.4+n))))})}function dh(e,t,n){let r=e.backdrop;if(!r?.life.enabled)return;let i=e.drawTick(t,n)+1,a=i/30,{balloons:o,smoke:s}=h(e.map);r.balloons.forEach((e,t)=>{let n=o[t];e.setPosition(n.x,n.y+Math.sin(a*.31+t*2)*1.4,n.z),e.setEulerAngles(Math.sin(a*.23+t)*2,n.yaw*180/Math.PI+Math.sin(a*.07+t)*6,0)});let c=e.beginBillboards(r.smoke),l=.45+1.3*e.wind.strength;for(let t of s){let n=t.y!==void 0,r=t.y??_(e.map,t.x,t.z);for(let i=0;i<12;i++){let o=(a*.035+i/12)%1,s=(4+o*16)*t.scale,u=o**1.4*(n?46:16)*t.scale*l;c.add(t.x+u*e.wind.dir.x,r+o*(n?22:40)*t.scale,t.z+u*e.wind.dir.z+Math.sin(i*2.1)*2*(n?o:1),s,s*1.1,i*37,n?Math.min(1,(1-o)*1.6):1)}}e.endBillboards(r.smoke);let u=ee(e.map,t.tick-45,t.tick+1);r.flashes.forEach((t,n)=>{let r=u[u.length-1-n],a=r?(i-r.tick)/30:1/0;if(t.glow.enabled=a<.35,t.plume.enabled=a<1.5,!r)return;let o=Math.max(0,1-a/.35);t.glow.setPosition(r.x,r.y+2,r.z),e.faceCamera(t.glow),t.glow.setLocalScale(6+a*20,1,6+a*20),t.glow.render.meshInstances[0].setParameter(`material_opacity`,o),t.plume.setPosition(r.x,r.y+3+a*5,r.z),e.faceCamera(t.plume,n*50),t.plume.setLocalScale(5+a*9,1,6+a*10),t.plume.render.meshInstances[0].setParameter(`material_opacity`,.55*Math.max(0,1-a/1.5))});let d=v(t.tick-210,t.tick+1);r.flares.forEach((t,n)=>{let r=d[d.length-1-n],a=r&&g(r,i);if(t.glow.enabled=!!a?.burning,!a?.burning)return;t.glow.setPosition(a.x,a.y,a.z),e.faceCamera(t.glow);let o=.8+.2*Math.sin(i*1.7+n);t.glow.setLocalScale(2.6*o,1,2.6*o),t.glow.render.meshInstances[0].setParameter(`material_opacity`,o)})}function eg(e){ut(e.applyLookSteps())}function*tg(e){ng(e),yield*rg(e)}function ng(e){let t=e.look,n=!k(e.map).testRange;e.app.scene.ambientLight=y(t.sky.horizon),e.app.scene.exposure=t.exposure,e.app.scene.fog.type=`linear`,e.app.scene.fog.color=y(t.sky.horizon),e.app.scene.fog.start=t.fog.start,e.app.scene.fog.end=t.fog.end;let r=e.camera.camera;r.clearColor=y(t.sky.horizon),r.farClip=t.farClip??(n?210:180);let i=e.sun.light;i.color=y(t.sun.color),i.intensity=t.sun.intensity,i.shadowIntensity=t.sun.shadowStrength,i.castShadows=t.sun.shadowStrength>0&&S(`shadows`),e.sun.setEulerAngles(90-t.sun.elevation,t.sun.azimuth,0)}function*rg(e,t){let n=e.look,r=e.app.scene.skybox,i=e.app.scene.envAtlas;e.skyBake?.return(void 0),e.skyBake=void 0,yield*e.buildSkySteps(void 0,32,t),e.skyBakedSun={elevation:n.sun.elevation,azimuth:n.sun.azimuth},r&&r!==e.app.scene.skybox&&r.destroy(),i&&i!==e.app.scene.envAtlas&&i.destroy()}function ig(e,t,n){let r=e.matchLightTime??(e.drawTick(t,n)+1)/30,i=e.look;if(!i.sunPath&&!e.raining&&!i.fogLift)return;let a=uo(f(e.map),r,e.raining?i:void 0,e.raining?ot(r):1),o=e.sun.light;(i.sunPath||e.raining)&&(e.sun.setEulerAngles(90-a.elevation,a.azimuth,0),o.intensity=a.intensity,o.color=e.sunColor.set(a.color[0],a.color[1],a.color[2]),o.shadowIntensity=a.shadowStrength);let c=i.fogLift,d=t.mission?.fog,p=t.players[t.localPlayerId]?.aloft&&t.players[t.localPlayerId],m=e.filmCamera??(p||void 0),h=m&&!e.map.sky?m.y-s(m.x,m.z,e.map):void 0,g=!c||e.reviewCamera&&e.matchLightTime===void 0?1:function(e,t,n){let r=u(t,e.seconds);if(n===void 0)return r;let i=co(Math.min(1,Math.max(0,(n-es.from)/(es.full-es.from))));return Math.max(r,i)}(c,d?l(d,e.drawTick(t,n),c.seconds):r,h);if(e.app.scene.fog.start=c?c.start+(a.fogStart-c.start)*g:a.fogStart,e.app.scene.fog.end=c?c.end+(a.fogEnd-c.end)*g:a.fogEnd,!i.sunPath)return;let _=e.skyBakedSun??={elevation:i.sun.elevation,azimuth:i.sun.azimuth};if(!e.skyBake&&Math.hypot(a.elevation-_.elevation,a.azimuth-_.azimuth)>=3){e.skyBakedSun={elevation:a.elevation,azimuth:a.azimuth};let t=e.sun.up;e.skyBake=e.rebakeSkyWork([t.x,t.y,t.z])}e.skyBake&&e.skyBake.next().done&&(e.skyBake=void 0)}var X={sun:.05,sky:.09,fog:.07,flare:.36,moon:[.55,.68,1],settle:1.6};function ag(e,t,n,r){let i=t.hold?de(t,e.drawTick(t,n)):0;e.dusk=Math.abs(i-e.dusk)<.002?i:e.dusk+(i-e.dusk)*(1-Math.exp(-r/X.settle));let a=e.dusk;if(!a&&!e.duskShown)return;e.duskShown=a>0;let o=e.look,s=e.app.scene,c=e.sun.light,l=!!o.sunPath||e.raining,u=(e,t)=>e+(e*t-e)*a;c.intensity=u(l?c.intensity:o.sun.intensity,X.sun),l||(c.color=e.sunColor.copy(y(o.sun.color)));let d=c.color,[f,p,m]=X.moon;c.color=e.sunColor.set(d.r+(f-d.r)*a,d.g+(p-d.g)*a,d.b+(m-d.b)*a),s.skyboxIntensity=u(Z,X.sky);let h=y(o.sky.horizon),g=u(1,X.fog);s.fog.color=e.fogColor.set(h.r*g*(1-.4*a),h.g*g*(1-.2*a),h.b*g),e.camera.camera.clearColor=e.fogColor,s.ambientLight=e.fogColor,e.nightVision&&(e.nightVision.light.intensity=rh.intensity*a)}function*og(e,t){let n=d.begin(),r=e.app.scene.skybox,i=e.app.scene.envAtlas;yield*e.buildSkySteps(t,4),r&&r!==e.app.scene.skybox&&r.destroy(),i&&i!==e.app.scene.envAtlas&&i.destroy(),d.end(`skyRebake`,n)}var Z=1.6,sg=e=>[{size:256,scale:1/Z,core:lr.strength>0?0:1},{size:64,scale:e.ambient/Z,core:1}];function cg(e,t){let{x:n,y:r,z:i}=e.sun.up;return t.make({type:`sky`,look:e.look,sun:[n,r,i],scales:sg(e.look)})}function*lg(e,t,n=32,r){let i=e.sun.up,a=t??[i.x,i.y,i.z],o=e.app.graphicsDevice,s=(e,t,n)=>new H(o,{name:e,cubemap:!0,width:t,height:t,format:20,mipmaps:!0,addressU:1,addressV:1,levels:[n]});(function(e,t,n){if(!t.extParallelShaderCompile||!e.patientShaders||cf.has(t))return;cf.add(t);let r=n();(function(e){let t=cn.generateLightingSource(e),n=cn.generateAtlas(t);return t.destroy(),n})(r).destroy(),r.destroy()})(e,o,()=>s(`blank sky lighting`,4,Array.from({length:6},()=>new Uint8Array(64)))),yield;let c;r&&(yield r.then(e=>c=e)),c??=[];for(let{size:t,scale:r,core:i}of sg(e.look).slice(c.length))c.push(yield*ss(e.look,a,t,r,n,i));let[l,u]=c,d=s(`generated sky lighting`,64,u),f;try{f=yield*of(e,d)}finally{d.destroy()}e.app.scene.skybox=s(`generated sky`,256,l),e.dusk||(e.app.scene.skyboxIntensity=Z),e.app.scene.envAtlas=f}function ug(e){let t=e.app.graphicsDevice,n=e.look;{let r={gradeOn:!e.frame,curve:e.toneCurve,grade:{brightness:n.grade.brightness,contrast:n.grade.contrast,saturation:n.grade.saturation,tint:p(n.grade.tint)},vignette:n.vignette,viewport:[t.width,t.height]},i=t.scope;i.resolve(`bmGradeOn`).setValue(+!!r.gradeOn),i.resolve(`bmToneCurve`).setValue(+(r.curve===`filmic`)),i.resolve(`bmGrade`).setValue([1+r.grade.brightness,r.grade.contrast,r.grade.saturation]),i.resolve(`bmTint`).setValue(r.grade.tint),i.resolve(`bmVignette`).setValue([r.vignette,.55,1.35,.6]),i.resolve(`bmViewport`).setValue([Math.max(1,r.viewport[0]),Math.max(1,r.viewport[1])])}let r=e.app.scene.fog,i=lr.strength;t.scope.resolve(`wearPrint`).setValue(i),function(e,t){let n=e.scope,r=t.inks;if(n.resolve(`bmSky`).setValue(ct(e,t.sky)),!r){n.resolve(`bmPrint`).setValue([0,1,0,1]),n.resolve(`bmGrain`).setValue(dl(e));return}n.resolve(`bmPrint`).setValue([t.compose?1:2,r.lift*(t.compose?1:V.lowLift),t.fog.start+(t.fog.end-t.fog.start)*V.farFrom,Math.max(t.fog.start+1,t.fog.end*.8)]),[r.key,r.land,r.light,r.sky,r.warm,r.paper,r.disc].forEach((e,t)=>eu.set(e,t*3)),n.resolve(`bmPrintOwn`).setValue(r.own??V.own),n.resolve(`bmPrintStrength`).setValue(t.strength),n.resolve(`bmInks[0]`).setValue(eu),n.resolve(`bmGrain`).setValue(dl(e));let i=t.camera,a=i.entity,o=Math.tan(i.fov*Math.PI/360);n.resolve(`bmPrintLens`).setValue([i.nearClip,i.farClip,o,+!!t.settled]),n.resolve(`bmPrintEye`).setValue(U(a.getPosition())),n.resolve(`bmPrintRight`).setValue(U(a.right)),n.resolve(`bmPrintUp`).setValue(U(a.up)),n.resolve(`bmPrintAhead`).setValue(U(a.forward));let s=t.sun?a.forward.dot(t.sun):0;if(!t.sun||s<=.05)return n.resolve(`bmPrintSun`).setValue([0,0,1,0]);tu.copy(t.sun).mulScalar(1/(s*o));let c=e.width/Math.max(1,e.height);n.resolve(`bmPrintSun`).setValue([.5+tu.dot(a.right)/c*.5,.5+tu.dot(a.up)*.5,Math.tan(V.disc*Math.PI/180)/(2*o),1])}(t,{inks:i>0?cr(e.map):void 0,strength:i,compose:!!e.frame,settled:!!e.frame?.taa.enabled,fog:{start:r.start,end:r.end},camera:e.camera.camera,sun:e.map.fort?void 0:e.sun.up,sky:e.app.scene.skybox})}function dg(e){return op()?sp(e.look??f(e.map),b(e.map),!!e.map.sky):0}function e_(e,t){if(!e.cloudMap){let n=e.app.graphicsDevice;e.cloudMap=dp(n,e.cloudCover(),t),n.scope.resolve(`cloud_shadow`).setValue(new Float32Array(4)),n.scope.resolve(`cloud_sun`).setValue(new Float32Array(3))}return e.cloudMap}function*t_(e){e.cloudMap||e_(e,yield*lp(void 0,e.cloudCover()))}function n_(e){return e.cloudLayer||(e.cloudLayer=new em(e.app,e.app.root,e.look,e.cloudTexture(),e.look.farClip??(k(e.map).testRange?180:210)),e.cloudLayer.entity.enabled=e.cloudCover()>0),e.cloudLayer}function r_(e){let t=e.clouds(),n=e.wind,r=e.camera?.getPosition();if(!r)return;let i=.5+n.strength;t.update(e.simSeconds*i,n.dir,r,e.sun.up,t.entity.enabled&&e.quality!==`low`,e.app.graphicsDevice)}function i_(e){let t=e.look;e.fogLook!==t&&(e.fogLook=t,e.fogSettings=sm(t,b(e.map)));let n=e.sun.up;(function(e,t,n,r,i){let a=e.scope;if(a.resolve(`bmFog`).setValue(n?[1,n.falloff,n.ref,n.glow]:[0,0,0,0]),!n)return;dm.mul2(t.projectionMatrix,t.viewMatrix),eh.copy(dm).invert(),a.resolve(`bmFogInvViewProj`).setValue(eh.data);let o=t.entity.getPosition();a.resolve(`bmFogEye`).setValue([o.x,o.y,o.z]),a.resolve(`bmFogSun`).setValue(r),a.resolve(`bmFogGlow`).setValue(i),a.resolve(`bmFogViewport`).setValue([Math.max(1,e.width),Math.max(1,e.height)])})(e.app.graphicsDevice,e.camera.camera,e.fogSettings,[n.x,n.y,n.z],p(t.sky.glow).map(t=>t**2.2*(1-.97*e.dusk)))}function a_(e,t){let n=ti(e.quality);t.setParameter(`earthDiffuseFar`,n),t.setParameter(`earthNormalFar`,n);let r=m(e.look??{},e.quality);t.setParameter(`turfGreen`,r.green),t.setParameter(`turfStraw`,r.straw),t.setParameter(`settStone`,r.setts),t.setParameter(`groundLayers`,r.layers)}function o_(e,t){i.on&&t===`low`&&S(`plain`)&&function(e){ai.on=!0;let t=j(e);for(let e of oi){let n=ci(t?.get(e)??``);n&&t.set(e,n)}let n=function(e,t){if(ui.test(e)&&t.includes(di))return{toneMap:e.replace(ui,`  #if (GAMMA == SRGB)
  vec3 plain = pow($2);
  color = plain;
  if (bmPrint.x > 1.5) {$1$3    color = $4;
  }
  bmOnScreen = true;
  #endif`),gamma:`bool bmOnScreen = false;
${t.replace(di,`if (bmOnScreen) return color;
		${di}`)}`}}(t?.get(`tonemappingNeutralPS`)??``,t?.get(`gammaPS`)??``);n&&(t.set(`tonemappingNeutralPS`,n.toneMap),t.set(`gammaPS`,n.gamma))}(e)}function s_(e,t){e.quality=t;for(let[t,n]of e.materials)t.startsWith(`surface-mud-`)&&e.setEarthDetailRange(n);e.backdrop&&(e.backdrop.life.enabled=t!==`low`&&!e.eased),e.atmosphere&&(e.atmosphere.root.enabled=t!==`low`&&!e.eased),e.rainView?.setQuality(t),e.snowView?.setQuality(t),e.heatView?.setQuality(t);let n=io(t,e.eased,i.on,C.on),r=e.sun.light,a=e.look;r.numCascades=x(`cascades`,n.cascades,1,3),S(`shadows`)||(r.castShadows=!1),r.cascadeDistribution=.6,r.shadowDistance=n.shadowDistance,r.shadowResolution=x(`shadowres`,n.shadowResolution,256,4096);let o=n.postProcessing&&S(`pcfnear`),s=x(`pcf`,t===`high`||o?5:3,1,5);o&&oa(e.app.graphicsDevice,t===`high`||nt(`pcf`)),r.shadowType=s>=5?4:s>=3?0:5;let c=(t===`high`||C.on)&&ef()&&typeof window<`u`?ud(window.devicePixelRatio):1,l=ef()?n.leastPixels??1:1,u=x(`pixels`,0,10,300);if(e.dynamicResolution=(c>1||l<1)&&!u?new dd(c,n.crawlMs?{...sd,crawlMs:n.crawlMs}:void 0,od(e.app),l,n.lastPixels):void 0,e.setPixelRatio(u?u/100:e.dynamicResolution?.pixelRatio??n.pixelRatio??1),ri(ii(e.app),n.postProcessing&&!nt(`canvasmsaa`)?1:n.canvasSamples??4),!n.postProcessing){e.frame?.destroy(),e.frame=void 0,e.camera.camera.toneMapping=5;return}let d=e.frame??=new du(e.app,e.camera.camera);d.rendering.toneMapping=5,function(e){let t=j(e),n=np(t?.get(`composeGradingPS`)??``);n&&t.set(`composeGradingPS`,n)}(e.app.graphicsDevice);let f=typeof location<`u`&&new URLSearchParams(location.search).get(`taa`)!==`0`&&!nt(`msaa`);d.taa.enabled=f,d.taa.jitter=su.jitter,d.rendering.samples=f?1:x(`msaa`,n.samples,1,4),d.grading.enabled=!0,d.grading.brightness=1+a.grade.brightness,d.grading.contrast=a.grade.contrast,d.grading.saturation=a.grade.saturation,d.grading.tint=y(a.grade.tint),d.vignette.intensity=a.vignette,d.vignette.inner=.55,d.vignette.outer=1.35,d.vignette.curvature=.6;let p=n.ssao&&S(`ssao`);d.ssao.type=p?ir:un,n.ssao&&p&&(d.ssao.intensity=.45,d.ssao.radius=1.4,d.ssao.power=4,d.ssao.samples=n.ssao.samples,d.ssao.scale=tt(n.ssao.scale),d.ssao.blurEnabled=!0);let m=ed(b(e.map),nd());(function(e,t,n){let r=td();t.bloom.intensity=r?.intensity??n.bloom,t.bloom.threshold=r?.threshold??n.bloomThreshold,t.rendering.sharpness=n.sharpness;let i=e.graphicsDevice,a=j(i);if(!a)return;let o=function(e){if(e.grain<=0&&!e.dither)return{declarations:``,end:``};let t=[`{`,`  vec3 finishG = pow(max(result, vec3(0.0)), vec3(1.0 / 2.2));`,`  vec2 finishPx = gl_FragCoord.xy;`];return e.grain>0&&t.push(`  vec2 finishSeed = finishPx + fract(uFinishTime * vec2(7.31, 3.17)) * vec2(311.7, 173.3);`,`  float finishN = finishHash(finishSeed) + finishHash(finishSeed + 57.3) - 1.0;`,`  float finishL = dot(finishG, vec3(0.299, 0.587, 0.114));`,`  finishG += finishN * ${e.grain.toFixed(4)} * mix(1.0, 0.3, smoothstep(0.25, 0.9, finishL)) * (0.35 + 0.65 * smoothstep(0.0, 0.08, finishL));`),e.dither&&t.push(`  finishG += (finishHash(finishPx * 1.37 + 11.0) + finishHash(finishPx * 0.71 + 3.0) - 1.0) / 255.0;`),t.push(`  result = pow(max(finishG, vec3(0.0)), vec3(2.2));`,`}`),{declarations:`
uniform float uFinishTime;
float finishHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`,end:t.join(`
`)}}(n),s=st();if(s&&a.set(`composeCasPS`,en),a.set(`composeDeclarationsPS`,(s?tn:sl)+o.declarations),a.set(`composeMainEndPS`,(s?dn:cl)+o.end),n.grain>0&&!rd.has(e)){rd.add(e);let t=i.scope.resolve(`uFinishTime`),n=0;e.on(`update`,e=>{n=(n+e)%1e3,t.setValue(n)})}})(e.app,d,m),f&&m.sharpness>0&&(d.rendering.sharpness=Math.min(1,m.sharpness+su.extraSharpness));let h=t===`high`&&!e.raining?function(e,t){if(t&&!b(e))return nf[e.id]}(e.map,rf(e.map)):void 0;if(d.volumetricFog.enabled=!!h,h){let t=d.volumetricFog;t.light=e.sun.light,t.tint=y(a.sky.horizon),t.ambientColor=y(a.sky.horizon),t.ambientIntensity=tf.ambientIntensity,t.extinction=tf.extinction,t.heightBase=0,Object.assign(t,{density:h.density,heightFalloff:h.heightFalloff,anisotropy:h.anisotropy,intensity:h.intensity,maxDistance:h.maxDistance,steps:h.steps,scale:h.scale})}d.update()}function c_(e,t,n,r,a=!1){if(e.dynamicResolution?.frame(t,n,r,a)===void 0)return;let o=()=>{let t=e.dynamicResolution;t&&(i.on&&!e.frame&&ri(ii(e.app),t.last?1:io(e.quality,e.eased,!0,C.on).canvasSamples??4),e.setPixelRatio(t.pixelRatio))};e.quiet?e.quiet.later(o):o()}function l_(e,t,n){let r=e.frame?.eyePass;r&&n&&(r.elapsed+=Math.min(t,250)/1e3)}function u_(e,t){let n=e.app.graphicsDevice;n.maxPixelRatio!==t&&(n.maxPixelRatio=t,e.app.resizeCanvas())}function d_(e,t,n,r,i){if(!e.app.graphicsDevice||!e.skyLifeOn)return;let a=d.begin(),o=e.skyLife();if(o.root.enabled=!i,!i){let i=e.skyLifeSoldiers;i.length=0;for(let e of t.players)e.hp>0&&i.push(e);let a=e.camera.getPosition(),s=e.drawTick(t,n)+1;o.draw(r,e.skyLifeTime??s/30,{x:a.x,y:a.y,z:a.z},i,ra(e.eyePlane?void 0:t.mission?.planes,s-1,na(t,s-1,e.eyePlane?.built?e.localPlayerId:void 0,e.battlePlanes)))}d.end(`skyLife`,a),d.gauge(`skyLife`,o.stats.boxes)}var Q=e=>{let t=Math.sin(e*12.9898+2.333)*43758.5453;return t-Math.floor(t)},e1=e=>!!e.fort,t1=180,n1=240,r1=360,i1=40,a1=40,o1=36,s1=30,c1=(e,t)=>{let n=Q(e)*Math.PI*2,r=8+Q(t)*26;return{x:Math.cos(n)*(rt.x1+r),z:Math.sin(n)*(rt.z1+r)}};function l1(e,t,n=0){let r=[],i=i1;for(let a=0;i<=Math.min(t,n-s1);a++)i>=e&&r.push({tick:i,...c1(a*4.3+.5,a*6.1+.5),strength:.5+Q(a*2.9+.5)*.5}),i+=a1+Math.floor(Q(a*3.7+.5)*o1);let a=Math.max(0,n);i=t1;for(let n=0;i+a<=t;n++)i+a>=e&&r.push({tick:i+a,...c1(n*3.1,n*5.7),strength:.35+Q(n*7.3)*.65}),i+=n1+Math.floor(Q(n*1.9)*r1);return r}function u1(e,t,n=0){let r=0;for(let i of l1(e-60,e,n)){let n=e-i.tick,a=1/(1+Math.hypot(i.x-t.x,i.z-t.z)/90);r=Math.max(r,i.strength*a*Math.exp(-n/9))}return r}function $(e,t){let n=Math.min(e.x-t.x0,t.x1-e.x,e.z-t.z0,t.z1-e.z),r=Math.max(0,Math.min(1,.5+n));return r*r*(3-2*r)}function d1(e,t,n=!1){let r=it(t.y??0);if(r===`roof`)return{passage:0,cistern:0,yard:1};if(r===`cistern`)return{passage:0,cistern:Math.max(...[...e.lowRooms,...e.lowPassages].map(e=>$(t,e))),yard:0};let i=Math.max($(t,e.yard),...n?e.breaches.map(e=>$(t,e)):[]),a=e.rooms.find(e=>e.id===`central`),o=e.approach.serviceEntry.blue.x,s=e.approach.serviceEntry.red.x,c=0;for(let n of e.passages)n.x0<o-2||n.x1>s+2||n.z0>=a.z0||(c=Math.max(c,$(t,n)));return{passage:c*(1-$(t,a))*(1-i),cistern:0,yard:i}}export{oo as $,t_ as A,um as B,r_ as C,l_ as D,sh as E,s_ as F,ap as G,rm as H,Z as I,cd as J,uf as K,nh as L,c_ as M,a_ as N,rg as O,u_ as P,so as Q,th as R,dh as S,d_ as T,nm as U,am as V,im as W,od as X,ld as Y,ou as Z,lg as _,ag as a,ia as at,n_ as b,ng as c,ri as ct,ug as d,io as et,cg as f,ih as g,ch as h,u1 as i,ra as it,og as j,o_ as k,tg as l,ah as m,e1 as n,la as nt,i_ as o,ea as ot,oh as p,lf as q,l1 as r,na as rt,eg as s,ai as st,d1 as t,ao as tt,ig as u,dg as v,uh as w,lh as x,e_ as y,cm as z};