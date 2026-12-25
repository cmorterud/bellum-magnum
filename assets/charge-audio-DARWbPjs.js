var e=/^(brass cartridge|loose cartridge|team armband|wound patch|mud|mask eyepiece|front sight|ejection port|clip bridge|scope lens)\b/,t=t=>!e.test(t),n=new Set([`limbs`,`deadLimbs`,`branch`,`root`]),r=/^(brass cartridge|loose cartridge|bolt body|front sight|ejection port|clip bridge|scope lens|mask eyepiece)\b/,i=e=>!r.test(e),a={enter:22,leave:18},o=e=>Math.tan(e*Math.PI/360)/Math.tan(70*Math.PI/360),s={trenches:{seconds:200,color:`#5e4b36`},"st-eloi":{seconds:190,color:`#54432f`},"night-raid":{seconds:200,color:`#54432f`},verdun:{seconds:260,color:`#5b4a36`},"spring-offensive":{seconds:280,color:`#8a8474`},gallipoli:{seconds:380,color:`#9a8764`},beersheba:{seconds:300,color:`#a08a62`},village:{seconds:420,color:`#64553f`},sawmill:{seconds:440,color:`#5f553f`},training:{seconds:360,color:`#665640`},"fort-vaux":{seconds:500,color:`#8a8577`}},c=e=>s[e.id];function l(e,t,n,r,i,a=!1){let o=c(n);if(!o)return 0;let s=(.25+.75*Math.min(1,r)+1.5*Math.min(1,i))*(a?1.5:1)/o.seconds;return Math.min(1,e+s*Math.max(0,t))}function u(e){return{shin:Math.min(1,e/.6),thigh:Math.max(0,Math.min(1,(e-.45)/.55))}}var d=e=>{let t=Number.parseInt(e.slice(1),16);return[16,8,0].map(e=>((t>>e&255)/255)**2.2)},f=(e,t)=>e.map(e=>e+(1-e)*t),p=`#4d4334`;function m(e){let t=c(e),n=d(t?.color??p),r=(n[0]+n[1]+n[2])/3>.2;return{soil:n,dust:f(n,r?.25:.4),soilAmount:t?.8:.4,dustAmount:t?r?.22:.16:.06}}var h=`uniform float wearPrint;
// Printed as a poster (src/print-inks.ts), a man stands clear of the land he is
// on: his army's cloth in its own strong hue, field grey as slate blue, and a
// shade darker than the ground.
vec3 printCloth(vec3 c) {
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  float grey = smoothstep(-0.02, 0.06, (c.g - c.r) / max(l, 0.001)) * step(c.b, c.g * 1.1);
  vec3 hue = mix(l + (c - l) * 1.5, l * vec3(0.66, 1.02, 1.32), grey);
  return mix(c, max(hue, vec3(0.0)) * 0.88, wearPrint);
}`,g=`
uniform vec3 material_diffuse;
uniform vec3 wearSoil;
uniform vec3 wearDust;
uniform vec2 wearAmount;
${h}
void getAlbedo() {
  dAlbedo = material_diffuse.rgb;
  float grime = 0.0;
  float grain = 1.0;
  #ifdef STD_DIFFUSE_TEXTURE
    vec4 texel = texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_UV}, {STD_TEXTURE_BIAS});
    vec3 albedoTexture = {STD_DIFFUSE_TEXTURE_DECODE}(texel).rgb;
    dAlbedo *= albedoTexture;
    grime = (1.0 - texel.a) * wearAmount.x;
    grain = albedoTexture.r;
  #endif
  #ifdef STD_DIFFUSE_VERTEX
    dAlbedo *= saturate(vVertexColor.{STD_DIFFUSE_VERTEX_CHANNEL});
  #endif
  if (wearPrint > 0.0) dAlbedo = printCloth(dAlbedo);
  dAlbedo = mix(dAlbedo, wearSoil * (0.55 + 0.6 * grain), grime);
  float up = smoothstep(0.7, 1.0, dVertexNormalW.y) * wearAmount.y;
  dAlbedo = mix(dAlbedo, wearDust * (0.7 + 0.4 * grain), up * smoothstep(0.55, 0.85, grain + 0.1));
}
`;function _(e,t,n){let r=e.context;if(!t)return{node:e.bus,extra:[]};let i=r.createPanner();return i.panningModel=`equalpower`,i.distanceModel=`inverse`,i.refDistance=n,i.maxDistance=160,i.positionX.value=t.x,i.positionY.value=t.y,i.positionZ.value=t.z,i.connect(e.bus),{node:i,extra:[i]}}function v(e,t){let n=0;for(let r of e)r.onended=()=>{if(!(++n<e.length))for(let n of[...e,...t])n.disconnect()}}function y(e,t,n=.16,r=!1){if(!e.live)return;let i=e.context,a=i.currentTime+.01,{node:o,extra:s}=_(e,t,25),c=i.createOscillator(),l=i.createOscillator(),u=i.createGain(),d=i.createGain();c.type=`sine`,c.frequency.setValueAtTime(2750,a),c.frequency.linearRampToValueAtTime(2950,a+.12),c.frequency.setValueAtTime(2800,a+.3),c.frequency.linearRampToValueAtTime(3e3,a+.5),c.frequency.linearRampToValueAtTime(2900,a+1.15),l.frequency.value=34,u.gain.value=.3;let f=i.createGain();f.gain.setValueAtTime(1e-4,a);for(let[e,t]of[[0,.17],[.3,1.15]].slice(0,r?1:2))f.gain.exponentialRampToValueAtTime(n,a+e+.025),f.gain.setValueAtTime(n,a+t-.04),f.gain.exponentialRampToValueAtTime(1e-4,a+t);d.gain.value=.7,l.connect(u).connect(d.gain),c.connect(d).connect(f).connect(o);for(let e of[c,l])e.start(a),e.stop(a+1.2);v([c,l],[u,d,f,...s])}function b(e,t,n,r=.05){if(!e.live||n<=0)return;let i=e.context,{node:a,extra:o}=_(e,t,12),s=[],c=[...o];for(let e=0;e<Math.min(6,n);e++){let t=i.currentTime+.25+e*.09+e%2*.05,n=1.3+e%3*.25,o=i.createOscillator(),l=i.createOscillator(),u=i.createGain(),d=i.createBiquadFilter(),f=i.createBiquadFilter(),p=i.createGain(),m=150+e*37%90;o.type=`sawtooth`,o.frequency.setValueAtTime(m,t),o.frequency.linearRampToValueAtTime(m*1.35,t+n*.4),o.frequency.linearRampToValueAtTime(m*1.1,t+n),l.frequency.value=5+e%3,u.gain.value=m*.04,l.connect(u).connect(o.frequency),d.type=f.type=`bandpass`,d.frequency.value=720+e%2*60,f.frequency.value=1180+e%3*70,d.Q.value=f.Q.value=4,p.gain.setValueAtTime(1e-4,t),p.gain.exponentialRampToValueAtTime(r,t+.12),p.gain.setValueAtTime(r,t+n*.6),p.gain.exponentialRampToValueAtTime(1e-4,t+n),o.connect(d).connect(p),o.connect(f).connect(p),p.connect(a);for(let e of[o,l])e.start(t),e.stop(t+n),s.push(e);c.push(u,d,f,p)}v(s,c)}function x(e,t,n=.09){if(!e.live)return;let r=e.context,i=r.currentTime+.01,{node:a,extra:o}=_(e,t,20),s=r.createBuffer(1,Math.ceil(r.sampleRate*.02),r.sampleRate),c=s.getChannelData(0);for(let e=0;e<c.length;e++)c[e]=(Math.random()*2-1)*Math.exp(-e/(r.sampleRate*.004));let l=r.createBiquadFilter(),u=r.createBiquadFilter();l.type=`bandpass`,l.frequency.value=1500,l.Q.value=2.5,u.type=`peaking`,u.frequency.value=520,u.gain.value=8,l.connect(u).connect(a);let d=[];for(let e=0;e<27;e++){let t=e/27,a=i+e/17+e%2*.006,c=r.createBufferSource(),u=r.createGain();c.buffer=s,c.playbackRate.value=.9+e%3*.08,u.gain.value=n*Math.sin(Math.PI*Math.min(1,t*1.3))**.6*(.75+e%2*.25),c.connect(u).connect(l),c.start(a),d.push(c),o.push(u)}v(d,[l,u,...o])}export{y as a,h as c,c as d,a as f,o as g,i as h,x as i,l,t as m,_ as n,m as o,n as p,b as r,g as s,v as t,u};