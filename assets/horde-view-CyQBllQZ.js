import{n as e}from"./shader-chunks-1ToAzYa3.js";import{n as t}from"./used-upload-DL2CMDbR.js";import{n,r}from"./crowd-DlO-HNDR.js";import{A as i,C as a,K as o,O as s,R as c,St as l,Y as u,l as d,nt as f,q as p,tt as m,z as h}from"./playcanvas-BG2V_w9l.js";import{n as g}from"./wire-C5XlX7CG.js";import{f as _}from"./map-DgwYs2Lf.js";var v={hips:0,chest:1,head:2,thighL:3,thighR:4,shinL:5,shinR:6,armL:7,armR:8,foreL:9,foreR:10},y={cloth:0,skin:1,leather:2,eye:3,hollow:4},b={knee:.5,hip:.93,waist:1.02,neck:1.47,shoulder:1.41,elbow:1.13,hipOut:.1,armOut:.215},x=e=>e.toFixed(3),S=`
attribute vec4 horde_a;
attribute vec4 horde_b;
attribute vec4 horde_c;
mat4 getModelMatrix() {
  return mat4(1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, horde_a.x, horde_a.y, horde_a.z, 1.0);
}
`,C=`
attribute vec4 horde_bone;
// The engine declares its own only after this, and not at all where no light is needed.
attribute vec3 horde_normal;
uniform vec4 wind_state;
varying vec4 vHorde;
varying vec3 vHordeRest;
vec3 hordeNormal;
float hordeChance(float k) { return fract(sin(horde_b.w * 91.7 + k * 17.31) * 4375.5); }
vec3 hordePitch(vec3 v, float a) { float s = sin(a), c = cos(a); return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }
vec3 hordeRoll(vec3 v, float a) { float s = sin(a), c = cos(a); return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }
vec3 hordeTurn(vec3 v, float a) { float s = sin(a), c = cos(a); return vec3(v.x * c - v.z * s, v.y, v.x * s + v.z * c); }
vec4 hordePosition(vec3 rest) {
  vec3 p = rest, m = horde_normal;
  float part = floor(horde_bone.x + 0.5), kind = floor(horde_bone.y + 0.5);
  float ph = horde_b.x, run = horde_b.y, claw = horde_b.z, t = wind_state.z;
  float fallen = smoothstep(0.0, 0.9, abs(horde_c.x)), crawl = horde_c.z;
  float side = rest.x < 0.0 ? -1.0 : 1.0, own = hordeChance(side + 3.0);
  // A helmet stays on two heads in five.
  if (part == 2.0 && kind == 2.0 && hordeChance(9.0) > 0.4) p = vec3(0.0, 1.7, 0.0);
  if (kind == 3.0) {
    float away = distance(view_position, horde_a.xyz + vec3(0.0, 1.6, 0.0));
    p += horde_normal * 0.0145 * max(1.0, away / 11.0) * step(0.02, horde_c.w);
  }
  float step_ = ph + (side < 0.0 ? 0.0 : 3.14159);
  if (horde_bone.z > 0.0) {
    // Rags stream back as he runs, and swing with his legs.
    p.z += horde_bone.z * (0.10 * run + 0.05 * sin(ph * 2.0 + rest.x * 9.0) * run + 0.012 * sin(t * 2.3 + horde_b.w * 20.0));
  }
  if (part >= 3.0 && part <= 6.0) {
    float limp = 0.72 + 0.4 * hordeChance(side + 11.0);
    float thigh = (sin(step_) * 0.92 * limp + 0.22) * run + (own - 0.35) * 0.5 * fallen;
    float knee = -(0.12 + run * (0.25 + 1.25 * limp * max(0.0, cos(step_ - 0.35))) + own * 0.9 * fallen);
    if (crawl > 0.5) {
      // Shot off at the thigh: what is left trails.
      if (part >= 5.0) p = vec3(side * ${x(b.hipOut)}, ${x(b.knee)}, 0.0);
      thigh = 0.12 * sin(step_);
      knee = 0.0;
    }
    if (part >= 5.0) {
      vec3 k = vec3(0.0, ${x(b.knee)}, 0.0);
      p = hordePitch(p - k, knee) + k;
      m = hordePitch(m, knee);
    }
    vec3 h = vec3(0.0, ${x(b.hip)}, 0.0);
    p = hordePitch(p - h, thigh) + h;
    m = hordePitch(m, thigh);
  } else if (part >= 1.0) {
    if (part >= 7.0) {
      // Each arm has a way of its own: stretched out ahead, flung about, or hanging.
      float reach = smoothstep(0.35, 0.5, own), hang = 1.0 - smoothstep(0.12, 0.2, own);
      float swing = -sin(step_) * 1.15 * run + 0.12;
      float raise = mix(swing, 1.25 + 0.3 * own + 0.28 * sin(ph * 1.0 + own * 9.0), reach * (0.25 + 0.75 * run));
      raise = mix(raise, 0.25 * sin(ph + own * 6.0), hang);
      float bend = mix(0.95, 0.35 + 0.3 * sin(ph * 2.0 + own * 5.0), reach) * (1.0 - 0.8 * hang) * (0.3 + 0.7 * run) + 0.15;
      float blow = sin(t * 10.5 + side * 1.4 + horde_b.w * 30.0);
      raise = mix(raise, 1.75 + 0.95 * blow, claw);
      bend = mix(bend, 0.75 - 0.6 * blow, claw);
      raise = mix(raise, 2.75 + 0.45 * sin(step_), crawl);
      bend = mix(bend, 0.2 + 0.7 * max(0.0, cos(step_)), crawl);
      raise = mix(raise, own * 2.8, fallen);
      float splay = side * (0.06 + 0.3 * hordeChance(side + 21.0) * (run + 0.3) + fallen * own * 0.8);
      if (part >= 9.0) {
        vec3 e = vec3(0.0, ${x(b.elbow)}, 0.0);
        p = hordePitch(p - e, bend) + e;
        m = hordePitch(m, bend);
      }
      vec3 s = vec3(side * ${x(b.armOut)}, ${x(b.shoulder)}, 0.0);
      p = hordeRoll(hordePitch(p - s, raise), splay) + s;
      m = hordeRoll(hordePitch(m, raise), splay);
    } else if (part == 2.0) {
      // The head lolls, and twitches.
      float loll = (hordeChance(5.0) - 0.5) * 1.1 + 0.12 * sin(t * 7.0 + horde_b.w * 40.0) * run;
      float up = 0.2 + 0.42 * run + 0.75 * crawl;
      vec3 k = vec3(0.0, ${x(b.neck)}, 0.0);
      p = hordeRoll(hordePitch(p - k, up), loll) + k;
      m = hordeRoll(hordePitch(m, up), loll);
    }
    float lean = -(0.14 + 0.44 * run * (0.75 + 0.5 * hordeChance(2.0)) + 0.18 * claw) * (1.0 - crawl) * (1.0 - fallen);
    float roll = (hordeChance(1.0) - 0.5) * 0.34 + 0.07 * sin(ph) * run;
    float twist = 0.24 * sin(ph) * run + 0.3 * claw * sin(t * 10.5 + horde_b.w * 30.0) + 0.3 * crawl * sin(ph);
    vec3 w = vec3(0.0, ${x(b.waist)}, 0.0);
    p = hordeTurn(hordePitch(hordeRoll(p - w, roll), lean), twist) + w;
    m = hordeTurn(hordePitch(hordeRoll(m, roll), lean), twist);
  }
  p.y += (abs(cos(ph)) * 0.085 - 0.075) * run * (1.0 - crawl);
  if (crawl > 0.5) {
    vec3 h = vec3(0.0, ${x(b.hip)}, 0.0);
    p = hordePitch(p - h, -1.42) + vec3(0.0, 0.17, 0.45);
    m = hordePitch(m, -1.42);
  }
  p *= 0.94 + 0.12 * hordeChance(4.0);
  p = hordeTurn(p, horde_a.w);
  m = hordeTurn(m, horde_a.w);
  if (horde_c.x > 0.0) {
    // Over he goes, about his feet.
    vec2 d = vec2(sin(horde_c.y), -cos(horde_c.y));
    float s = sin(horde_c.x), c = cos(horde_c.x);
    float a = dot(p.xz, d), b = dot(m.xz, d);
    p = vec3(p.x + d.x * (a * c + p.y * s - a), p.y * c - a * s + 0.13 * s, p.z + d.y * (a * c + p.y * s - a));
    m = vec3(m.x + d.x * (b * c + m.y * s - b), m.y * c - b * s, m.z + d.y * (b * c + m.y * s - b));
  }
  hordeNormal = m;
  vHorde = vec4(horde_b.w, kind, horde_bone.w, horde_c.w);
  vHordeRest = rest;
  return vec4(horde_a.xyz + p, 1.0);
}
vec4 evalWorldPosition(vec3 vertexPosition, mat4 modelMatrix) {
  return hordePosition(vertexPosition);
}
vec4 getPosition() {
  dModelMatrix = getModelMatrix();
  vec4 posW = hordePosition(vertex_position.xyz);
  dPositionW = posW.xyz;
  return matrix_viewProjection * posW;
}
vec3 getWorldPosition() {
  return dPositionW;
}
`,w=`
mat3 dNormalMatrix;
vec3 getNormal() {
  dNormalMatrix = mat3(1.0);
  return normalize(hordeNormal);
}
`,T=`
uniform vec3 material_diffuse;
varying vec4 vHorde;
varying vec3 vHordeRest;
float hordeHash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); }
float hordeNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hordeHash(i), hordeHash(i + vec3(1, 0, 0)), f.x), mix(hordeHash(i + vec3(0, 1, 0)), hordeHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hordeHash(i + vec3(0, 0, 1)), hordeHash(i + vec3(1, 0, 1)), f.x), mix(hordeHash(i + vec3(0, 1, 1)), hordeHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
void getAlbedo() {
  float own = vHorde.x, kind = floor(vHorde.y + 0.5);
  vec3 at = vHordeRest + own * 31.0;
  float broad = hordeNoise(at * 9.0), fine = hordeNoise(at * 41.0);
  vec3 skin = mix(vec3(0.30, 0.34, 0.25), vec3(0.20, 0.21, 0.19), broad) * (0.65 + 0.5 * fine);
  vec3 cloth = own < 0.62 ? vec3(0.125, 0.145, 0.115) : own < 0.86 ? vec3(0.19, 0.145, 0.082) : vec3(0.11, 0.145, 0.19);
  cloth *= 0.55 + 0.6 * broad + 0.35 * fine;
  // Holes worn through, black at their edges, and ribs in them.
  float hole = hordeNoise(at * vec3(13.0, 8.0, 13.0) + 7.0);
  float ribs = 0.55 + 0.45 * step(0.45, fract(vHordeRest.y * 22.0));
  cloth = mix(cloth, cloth * 0.18, smoothstep(0.6, 0.66, hole));
  cloth = mix(cloth, skin * 0.75 * ribs, smoothstep(0.68, 0.71, hole));
  vec3 made = kind < 0.5 ? cloth : kind < 1.5 ? skin : kind < 2.5 ? vec3(0.055, 0.047, 0.038) * (0.6 + broad) : vec3(0.004);
  // The mud they got up out of: to the knees on all, and all over some.
  float mud = smoothstep(0.55, 0.1, vHordeRest.y) + smoothstep(0.45, 0.75, broad + 0.25 * own) * 0.75;
  if (kind < 2.5) made = mix(made, vec3(0.085, 0.066, 0.045) * (0.55 + 0.6 * fine), clamp(mud, 0.0, 0.85));
  // The moon is behind them: it catches their edges.
  float facing = abs(dot(normalize(view_position - vPositionW), normalize(vNormalW)));
  dAlbedo = made * 0.7 * (1.0 + 1.3 * pow(1.0 - facing, 2.5));
}
`,E=`
uniform vec3 material_emissive;
uniform float material_emissiveIntensity;
uniform vec3 hordeEye;
void getEmission() {
  // The moon behind them draws each one's outline, so that he stands out from the dark trees.
  float edge = pow(1.0 - abs(dot(normalize(view_position - vPositionW), normalize(vNormalW))), 3.0);
  dEmission = vHorde.y > 2.5 && vHorde.y < 3.5 ? hordeEye * vHorde.w : vec3(0.15, 0.2, 0.15) * edge;
}
`,D={near:20,clear:.42,lying:240,lies:75,sinks:6,stride:2.7},O=[o,p,u],k=n.most+D.lying,A=(e,t,n)=>e+Math.atan2(Math.sin(t-e),Math.cos(t-e))*n,j=(e,t)=>{let n=Math.sin((e*16+t)*12.9898)*43758.5453;return n-Math.floor(n)},M=class{self;root=new d(`horde`);near;far;men=[];bodies=[];from;to;text=``;at=0;constructor(e){this.self=e,e.app.root.addChild(this.root);let t=this.material();this.near=this.bucket(`near`,t,160),this.far=this.bucket(`far`,t,k)}bucket(e,t,n){let r=this.self.app.graphicsDevice,a=function(e){let t=e===`near`,n={positions:[],normals:[],bones:[],indices:[]},r=(e,t,r)=>(n.positions.push(...e),n.normals.push(...t),n.bones.push(...r),n.positions.length/3-1),i=(e,i,a,o,s={})=>{let c=t?o:Math.max(4,Math.ceil(o/2)),l=n.positions.length/3;a.forEach(([t,n,o,l=0,u=0],d)=>{let f=d===a.length-1;for(let p=0;p<c;p++){let m=p/c*Math.PI*2+Math.PI/c,h=Math.sin(m),g=Math.cos(m),_=f&&s.rag?s.rag*(p%2?-.35:.25+.75*Math.abs(Math.sin(p*12.9+e*4.1))):0,v=d?(a[d-1][1]-n)/Math.max(.03,a[d-1][0]-t):0,y=Math.hypot(h/n,g/o);r([l+h*n,t-_,u+g*o],[h/n/y,Math.max(-.5,Math.min(.5,-v))*-1,g/o/y],[e,i,s.loose&&f?s.loose:0,0])}});for(let e=0;e+1<a.length;e++)for(let t=0;t<c;t++){let r=l+e*c+t,i=l+e*c+(t+1)%c;n.indices.push(r,r+c,i,i,r+c,i+c)}for(let[t,o]of[[0,1],[a.length-1,-1]]){if(o<0&&(s.rag||s.open))continue;let[u,d,f,p=0,m=0]=a[t],h=r([p,u+o*Math.min(d,f)*.25,m],[0,o,0],[e,i,0,0]);for(let e=0;e<c;e++){let r=l+t*c+e,i=l+t*c+(e+1)%c;o>0?n.indices.push(h,r,i):n.indices.push(h,i,r)}}},a=v,o=y,s=b;i(a.chest,o.cloth,[[1.475,.075,.075],[1.445,.17,.1],[1.36,.205,.125],[1.2,.18,.125],[1.02,.155,.11]],10,{open:!0}),i(a.hips,o.cloth,[[1.06,.152,.108],[.98,.165,.12],[.86,.185,.14],[.68,.21,.165]],10,{rag:.16,loose:1}),t&&i(a.hips,o.leather,[[1.045,.166,.122],[.995,.17,.126]],10,{open:!0});for(let[e,n,r,c,l]of[[-1,a.thighL,a.shinL,a.armL,a.foreL],[1,a.thighR,a.shinR,a.armR,a.foreR]]){let a=e*s.hipOut,u=e*s.armOut;if(i(n,o.cloth,[[.95,.088,.1,a],[.72,.08,.086,a],[s.knee-.02,.062,.066,a]],6),i(r,e<0?o.skin:o.cloth,[[s.knee+.02,.06,.064,a],[.34,.056,.064,a,.012],[.2,.044,.05,a,.01]],6),i(r,o.leather,[[.24,.056,.062,a,.01],[.1,.05,.062,a],[0,.054,.13,a,-.05]],6),i(c,o.cloth,[[1.45,.05,.05,u-e*.03],[1.39,.064,.066,u],[s.elbow-.02,.05,.052,u]],6),i(l,o.cloth,[[s.elbow+.02,.05,.052,u],[e<0?1.07:.96,.056,.058,u]],8,{rag:.07,loose:.3}),i(l,o.skin,[[s.elbow,.034,.036,u],[.94,.028,.03,u],[.87,.022,.04,u],[.79,.016,.042,u,-.02]],6),t)for(let t=0;t<4;t++){let n=-.056+t*.022;i(l,o.skin,[[.8,.008,.008,u,n],[.74,.007,.007,u-e*.006,n*1.5-.01],[.7,.003,.003,u-e*.03,n*1.6-.02]],4)}}i(a.head,o.skin,[[1.53,.052,.055,0,.01],[1.42,.056,.06,0,.012]],6,{open:!0}),i(a.head,o.skin,[[1.775,.045,.055,0,.012],[1.735,.077,.095,0,.008],[1.665,.082,.102,0,.004],[1.6,.066,.088,0,-.008],[1.545,.05,.066,0,-.026],[1.505,.032,.036,0,-.05]],10);let c=(e,t,i,o,s)=>{let[c,l,u]=e,d=[[-t,-i],[t,-i],[t,i],[-t,i]].map(([e,t])=>r([c+e,l+t,u],[0,0,-1],[a.head,o,0,s]));n.indices.push(d[0],d[2],d[1],d[0],d[3],d[2])};t&&c([0,1.548,-.096],.024,.023,o.hollow,1);for(let e of[-1,1]){t&&c([e*.034,1.655,-.103],.021,.019,o.hollow,1);let i=[e*.034,1.655,-.107],s=t?8:4,l=r(i,[0,0,-.6],[a.head,o.eye,0,0]),u=Array.from({length:s},(e,t)=>t/s*Math.PI*2).map(e=>r(i,[Math.cos(e),Math.sin(e),0],[a.head,o.eye,0,0]));u.forEach((e,t)=>n.indices.push(l,u[(t+1)%s],e))}return function(e,t){let n=e.positions.length/3,r=[[1.815,.03,.035],[1.79,.088,.1],[1.73,.112,.13],[1.68,.122,.145]];for(let[n,i,a]of r)for(let r=0;r<t;r++){let o=r/t*Math.PI*2,s=Math.sin(o),c=Math.cos(o);e.positions.push(s*i,n-Math.max(0,c)*(n<1.7?.05:0),c*a+.01);let l=(n-1.66)*5,u=Math.hypot(s,c,l);e.normals.push(s/u,l/u,c/u),e.bones.push(v.head,y.leather,0,.5)}for(let i=0;i+1<r.length;i++)for(let r=0;r<t;r++){let a=n+i*t+r,o=n+i*t+(r+1)%t;e.indices.push(a,a+t,o,o,a+t,o+t)}}(n,t?10:6),n}(e),o=new i(r);o.setPositions(a.positions),o.setNormals(a.normals),o.setVertexStream(m,a.bones,4),o.setVertexStream(f,a.normals,3),o.setIndices(a.indices),o.update(4);let l=new d(`horde ${e}`),u=new s(o,t,l),p=new c(r,O.map(e=>({semantic:e,components:4,type:6}))),g=new h(r,p,n,{usage:1});return this.root.addChild(l),u.setInstancing(g),u.instancingCount=0,u.castShadow=!1,l.addComponent(`render`,{meshInstances:[u],castShadows:!1,receiveShadows:!0}),{instance:u,buffer:g,data:new Float32Array(n*12),count:0}}material(){let t=`horde`,n=this.self.materials.get(t);return n||(n=new a,n.gloss=.22,n.specular=new l(.1,.11,.1),n.cull=0,n.twoSidedLighting=!0,n.setParameter(`hordeEye`,[1.6,.42,0]),e(n,`transformInstancingVS`,S),e(n,`transformVS`,C),e(n,`normalVS`,w),e(n,`diffusePS`,T),e(n,`emissivePS`,E),[`a`,`b`,`c`].forEach((e,t)=>n.setAttribute(`horde_${e}`,O[t])),n.setAttribute(`horde_bone`,m),n.setAttribute(`horde_normal`,f),n.update(),this.self.materials.set(t,n),n)}heard(e){if(e.phase!==`fell`)return;let t=e.one,n=this.men[t],i=this.to?.all.find(e=>e.row===t)?.state===r.crawl,a=e.by===`blast`,o=a?2.5+e.force*4:.8+e.force*.8,s=n?j(t,n.who):Math.random(),c=e.by!==`blast`&&s<.55;this.bodies.push({x:n?.x??e.at.x,y:n?.y??e.at.y,z:n?.z??e.at.z,yaw:e.yaw,seed:s,phase:n?.phase??0,way:c?e.yaw+(s-.25)*1.2:e.way+(s-.5)*.9,crawled:i,tilt:i?0:.02,rest:1.45+s*.12,age:0,vx:Math.sin(e.way)*o+(c?Math.sin(e.yaw)*2.6:0),vz:-Math.cos(e.way)*o-(c?Math.cos(e.yaw)*2.6:0),vy:a?2+Math.min(4,e.force*4):.6,landed:!1}),this.men[t]=void 0,this.bodies.length>D.lying&&this.bodies.splice(0,this.bodies.length-D.lying)}take(e){this.text=e;let t=g(e);this.to&&t.tick<this.to.tick&&this.clear();let n=[];for(let e of this.to?.all??[])n[e.row]=e;this.from=this.to&&{tick:this.to.tick,rows:n},this.to=t}put(e,t,n,r,i,a){let o=e-r.x,s=t+1-r.y,c=n-r.z,l=Math.hypot(o,s,c);if(Math.abs(s)<1.1&&Math.hypot(o,c)<D.clear||l>4&&o*i.x+s*i.y+c*i.z<-2)return;let u=l<D.near&&this.near.count<this.near.data.length/12?this.near:this.far;if((u.count+1)*12>u.data.length)return;let d=u.count++*12;u.data[d]=e,u.data[d+1]=t,u.data[d+2]=n,u.data.set(a,d+3)}frame(e,t){let n=Math.max(0,Math.min(.5,(t-this.at)/30));this.at=t;let{self:i}=this,a=e.horde?.crowd,o=i.camera.getPosition(),s=i.camera.forward;if(a===void 0)return;a!==this.text&&this.take(a);let{from:c,to:l}=this;if(l){let e=c?Math.max(.5,l.tick-c.tick):1,i=c?Math.max(0,Math.min(1.25,(t-c.tick-Math.max(0,e-1))/e)):1;for(let e of l.all){let t=c?.rows[e.row],a=e.x,l=e.y,u=e.z,d=e.yaw;t&&t.who===e.who&&(a=t.x+(e.x-t.x)*i,l=t.y+(e.y-t.y)*i,u=t.z+(e.z-t.z)*i,d=A(t.yaw,e.yaw,i));let f=this.men[e.row];if(!f||f.who!==e.who){let t=j(e.row,e.who);f=this.men[e.row]={who:e.who,phase:t*40,run:.5,claw:0,eyes:0,x:a,y:l,z:u,yaw:d}}let p=Math.hypot(a-f.x,u-f.z),m=e.state===r.climb?Math.abs(l-f.y)*2:0,h=n>0?(p+m)/n:0,g=Math.min(1,n*9),_=e.state===r.run?Math.max(0,1-h/1.6):0;f.phase+=((p+m)/(e.state===r.crawl?1.1:D.stride)+_*n*1.3)*Math.PI*2,f.run+=(Math.max(_*.55,Math.min(1,h/4.2))-f.run)*g,f.claw+=(Math.max(_*.7,Number(e.state===r.claw||e.state===r.climb))-f.claw)*g,f.eyes=Math.min(1,f.eyes+n*1.5),f.x=a,f.y=l,f.z=u,f.yaw=A(f.yaw,d,Math.min(1,n*12)),this.put(a,l,u,o,s,[f.yaw,f.phase,f.run,f.claw,j(e.row,e.who),0,0,Number(e.state===r.crawl),f.eyes])}}for(let e of this.bodies)this.lie(e,n,o,s);for(;this.bodies.length&&this.bodies[0].age>D.lies+D.sinks;)this.bodies.shift();this.flush()}lie(e,t,n,r){if(e.age+=t,!e.landed){e.vy-=12*t,e.x+=e.vx*t,e.y+=e.vy*t,e.z+=e.vz*t;let n=_(e.x,e.z,this.self.map);if(e.y<=n){e.y=n,e.vy=0;let r=Math.max(0,1-t*6);e.vx*=r,e.vz*=r}e.crawled||(e.tilt=Math.min(e.rest,e.tilt+t*(1.2+e.tilt*6.5))),e.landed=e.age>1.6&&e.y<=n+.01}let i=Math.max(0,e.age-D.lies)/D.sinks,a=Math.max(0,1-e.age*1.6);this.put(e.x,e.y-i*.45,e.z,n,r,[e.yaw,e.phase,Math.max(0,1-e.age*3),0,e.seed,e.tilt,e.way,Number(e.crawled),a])}flush(){for(let e of[this.near,this.far])e.instance.instancingCount=e.count,e.instance.visible=e.count>0,t(e.buffer,e.data,e.count),e.count=0}warm(e){for(let t of[this.near,this.far])t.data.set([e.x,e.y-1,e.z,0,0,1,0,.3,0,0,0,1]),t.count=1;this.flush()}clear(){this.men=[],this.bodies=[],this.from=this.to=void 0,this.text=``,this.flush()}places(){let e=this.to?.all??[];return{top:e.length,state:e.map(e=>e.state),x:e.map(e=>e.x),y:e.map(e=>e.y),z:e.map(e=>e.z)}}drawn(){return{near:this.near.instance.instancingCount,far:this.far.instance.instancingCount,lying:this.bodies.length}}destroy(){for(let e of[this.near,this.far])e.buffer.destroy();this.root.destroy()}};export{M as HordeView,D as hordeViewRules};