import{r as e}from"./sliced-work-41QLhf3v.js";import{N as t}from"./standing-water-D3Hh1ax1.js";import{o as n,r}from"./battlefield-look-6x_cELOp.js";var i=[`stone`,`brick`,`slate`,`tiles`,`fabric`,`iron`,`limewash`,`glass`,`fort-stone`,`fort-concrete`],a=e=>e-Math.floor(e),o=(e,t)=>a(Math.sin(e*127.1+t*311.7)*43758.5453),s=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},c=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n],l=[[.96,.82,.73],[.9,.75,.67],[1,.87,.77],[.84,.71,.66],[.77,.65,.6],[.94,.79,.69]];function u(e,t,n,r,i){let o=Math.floor(t*n),s=o%2?.5:0,c=Math.floor(e*r+s),l=a(e*r+s),u=a(t*n);return{row:o,unit:c,bx:l,by:u,edge:Math.min(Math.min(l,1-l)*(n/r)*1,Math.min(u,1-u))+(i-.5)*.04}}function d(e,t,n,i,d){let f=r(i*128,d*128,128),p=o(t*.37,n*.71),m=r(i*8,d*8,8),h=r(i*64,d*64,64);if(e===`brick`||e===`limewash`){let t=u(i,d,20,7,h),n=l[Math.floor(o(t.unit+3,t.row)*l.length)%l.length],a=s(.6,.85,r(i*40,d*40,40))*.05,g=s(.075+a,.03+a,t.edge),_=.9+o(t.unit,t.row+7)*.2+(f-.5)*.16+(p-.5)*.06,v=s(.64,.84,r(i*5,d*5,5))*(.6+f*.4),y=s(.62,.9,r(i*3+7,d*3,3))*.07,b=c(n.map(e=>e*.72*_),[.62,.6,.55],g*.9);b=c(b,[.85,.84,.8],v*.2),b=b.map(e=>e*(1-y));let x=.6-g*.5+(f-.5)*.1+p*.04,S=10+v*6;if(e===`limewash`){let e=r(i*22,d*22,22),t=r(i*9+4,d*9,9),n=Math.max(0,1-Math.abs(Math.sin(i*Math.PI*22+t*9+Math.sin(d*Math.PI*14)*1.3))/.04),a=Math.max(0,1-Math.abs(Math.sin(i*Math.PI*6+m*7+Math.sin(d*Math.PI*4)*1.6))/.02),o=+(p>.985),l=s(.9,.97,r(i*18+3,d*18+9,18))*g,u=r(i*3,d*3,3),f=[.86-u*.08,.85-u*.09,.8-u*.1],h=1-l*.4;b=c(b.map(e=>e*.9),f.map(r=>r+(e-.5)*.06+(t-.5)*.05+(p-.5)*.025-n*.05-a*.12-o*.15),h),x=x*l+h*(.85+e*.05+t*.03)-a*.06-n*.02-o*.05,S=9}return{h:x,rgb:b,shine:S}}if(e===`stone`){let e=d*5+(r(i*6,d*6,6)-.5)*.18,t=Math.floor(e),n=a(e),l=3+Math.floor(o(t,3)*3),u=i*l+o(t,9)+(r(i*6,d*6,6)-.5)*.12,h=Math.floor(u),g=a(u),_=s(0,.12,Math.min(Math.min(g,1-g)*(5/l),Math.min(n,1-n))),v=o(h+17,t),y=s(.7,.9,r(i*90,d*90,90)),b=s(.74,.86,r(i*12+5,d*12,12))*s(.5,.7,m)*(.7+p*.3),x=.62+v*.22+(f-.5)*.14-y*.08-m*.06,S=[+x,x*.97,x*.92];return S=c([.42,.4,.36],S,_),S=c(S,[.66,.66,.48],b*.45),{h:_*(.65+(f-.5)*.15)-y*.05,rgb:S,shine:14}}if(e===`slate`||e===`tiles`){let t=u(i,d,10,8,h),n=o(t.unit+1,t.row+5),a=s(.03,.012,t.edge),l=t.by,g=s(.66,.84,r(i*6,d*6,6))*(1-l)*s(.4,.6,m)*.8,_=+(o(t.unit+9,t.row+2)>.96);if(e===`slate`){let e=.55+n*.18+(f-.5)*.08+(p-.5)*.04,t=[e*.9,e*.95,+e];return t=c(t,[.2,.2,.22],a),_&&(t=t.map(e=>e*.72)),t=c(t,[.5,.58,.32],g*.7),{h:.4+l*.3-a*.3-_*.12+f*.04,rgb:t,shine:34-g*20}}let v=Math.sin(t.bx*Math.PI),y=.66+n*.2+(f-.5)*.1,b=[y*1.02,y*.82,y*.66];return b=b.map(e=>e*(.72+v*.32)),b=c(b,[.2,.16,.13],a),_&&(b=b.map(e=>e*.72)),b=c(b,[.55,.6,.35],g*.65),{h:.35+v*.3+l*.18-a*.3-_*.12,rgb:b,shine:24-g*14}}if(e===`iron`){let e=.5+.5*Math.cos(i*Math.PI*2*13),t=s(.02,0,Math.min(a(d*2),1-a(d*2))),n=Math.hypot((a(i*13+.5)-.5)/4,a(d*2+.03)-.04)<.012,o=s(.55,.85,r(i*26,0,26))*s(0,.5,1-a(d*2))*.45,l=s(.6,.9,r(i*5,d*5,5))*.6,u=Math.min(1,o+l*.8),p=.62+e*.16+(f-.5)*.12+(r(i*20,d*20,20)-.5)*.1,m=c([p,p*.99,p*.96],[.46,.3,.2],u);return(n||t>.5)&&(m=m.map(e=>e*.5)),{h:e*.9-t*.2,rgb:m,shine:70-u*50+e*20}}if(e===`glass`){let e=r(i*5,d*3,5),t=r(i*24,d*24,24),n=.84+(e-.5)*.16-s(.6,.95,t)*.04;return{h:e*.5,rgb:[n*.97,n,n],shine:230-t*12}}if(e===`fabric`){let e=(t%4<2?.5:0)+(n%4<2?.5:0),a=s(.55,.62,r(i*4,d*4,4))-s(.62,.7,r(i*4,d*4,4)),o=s(.75,.88,r(i*24,d*24,24))*s(.5,.7,m),l=.78+e*.06+(f-.5)*.12-m*.06-Math.max(0,a)*.12,u=[l,l*.98,l*.92];return u=c(u,[.35,.36,.3],o*.5),{h:.3+e*.1+f*.1,rgb:u,shine:5}}if(e===`fort-stone`){let e=d*5+(r(i*6,d*6,6)-.5)*.12,t=Math.floor(e),n=r(t,4,5),a=i*5+n+(r(i*6,d*6,6)-.5)*.1,o=e=>Math.abs(e-Math.round(e)),c=Math.min(1,Math.min(o(e),o(a))/.065),l=r(Math.floor(a),t,5),u=s(.72,.9,r(i*90,d*90,90)),p=.38+c*(.17+l*.15+f*.15-m*.12-u*.06);return{h:.24+c*(.25+f*.11+m*.14)-u*.04,rgb:[p,p*.976,p*.94],shine:12}}let g=r(i*24,d*6,24),_=r(i*4,d*4,4),v=Math.max(0,r(i*92,d*92,92)-.74)*3,y=s(.015,0,Math.min(a(d*3),1-a(d*3))),b=.81+f*.12-g*.12-_*.23-v*.15-y*.12+(p-.5)*.04;return{h:.51+f*.08+m*.09-v*.2-y*.1,rgb:[b,b*.976,b*.94],shine:12}}function f(e,t=512){let r=new Uint8Array(t*t*4),i=new Uint8Array(r.length),a=new Float32Array(t*t),o=512/t;for(let n=0;n<t;n++)for(let s=0;s<t;s++){let c=d(e,s*o,n*o,s/t,n/t),l=(n*t+s)*4;r[l]=Math.max(0,Math.min(255,Math.round(c.rgb[0]*255))),r[l+1]=Math.max(0,Math.min(255,Math.round(c.rgb[1]*255))),r[l+2]=Math.max(0,Math.min(255,Math.round(c.rgb[2]*255))),r[l+3]=255,a[n*t+s]=c.h;let u=Math.max(0,Math.min(255,Math.round(c.shine)));i[l]=i[l+1]=i[l+2]=u,i[l+3]=255}return{diffuse:r,normal:n(a,t,t/256*.8),gloss:i}}function p(e=128){let t=(t,n)=>r(t*12/e,n*12/e,12)*.65+r((t+n)*6/e,(n-t)*6/e,6)*.35,n=new Uint8Array(e*e*4);for(let r=0;r<e;r++)for(let i=0;i<e;i++){let a=t(i-1,r)-t(i+1,r),o=t(i,r-1)-t(i,r+1),s=Math.hypot(a,o,1);n.set([128+127*a/s,128+127*o/s,128+127/s,255],(r*e+i)*4)}return n}var m=e=>e-Math.floor(e),h=(e,t,n)=>m(Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453),g=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},_=e=>{let t=Float32Array.from({length:e*e},(t,n)=>h(n%e,Math.floor(n/e),e));return(n,r)=>{let i=Math.floor(n),a=Math.floor(r),o=n-i,s=r-a,c=o*o*(3-2*o),l=s*s*(3-2*s),u=(i%e+e)%e,d=u+1===e?0:u+1,f=(a%e+e)%e*e,p=f+e===e*e?0:f+e;return(t[f+u]*(1-c)+t[f+d]*c)*(1-l)+(t[p+u]*(1-c)+t[p+d]*c)*l}},v=e=>{let t=(t,n)=>Float32Array.from({length:e*e},(r,i)=>h(i%e+t,Math.floor(i/e)+n,e)),n=t(0,0),r=t(39,17),i=t(5,3).map(e=>1/(.7+e*.5));return(t,a,o)=>{let s=t*e+(o-.5)*.7,c=a*e+(o-.5)*.5,l=Math.floor(s),u=Math.floor(c),d=1,f=((l-1)%e+e)%e,p=((u-1)%e+e)%e;for(let t=u-1;t<=u+1;t++){let a=f;for(let o=l-1;o<=l+1;o++){let l=p*e+a,u=s-o-n[l],f=c-t-r[l],m=(u*u+f*f)*i[l]*i[l];m<d&&(d=m),++a===e&&(a=0)}++p===e&&(p=0)}return d<1?(1-Math.sqrt(d))**1.3:0}},y=1024;function b(t=y){return e(x(t))}function*x(e=y){let t=new Uint8Array(e*e*4),r=new Float32Array(e*e),i=new Uint8Array(e*e),a=Array.from({length:9},(e,t)=>({x:h(t,3,97),top:.5+h(t,5,97)*.5,length:.1+h(t,7,97)*.26,sway:.008+h(t,9,97)*.02,width:.0014+h(t,11,97)*.0022,fork:h(t,13,97)<.5?(h(t,15,97)-.5)*.22:0})),o=_(4),s=_(8),c=_(9),l=_(24),u=_(64),d=_(256),f=Float32Array.from({length:8191},(e,t)=>h(t*1.31,t*.73,4096)),p=v(26),b=v(61),x=[{cells:12,share:.1,shift:0},{cells:30,share:.08,shift:50}].map(({cells:e,share:t,shift:n})=>{let r=Array.from({length:e*e},(r,i)=>{let a=i%e,o=Math.floor(i/e),s=(h(a+1,o+5,e)-.5)*1.2;if(!(h(a+7+n,o+13,e)>t))return{r:.16+h(a+3,o+1+n,e)*.3,cos:Math.cos(s),sin:Math.sin(s),x:.25+h(a+n,o,e)*.5,y:.25+h(a+39,o+17,e)*.5,tone:h(a+5,o+9,e)}});return{cells:e,stones:r,near:r.map((t,n)=>[-1,0,1].some(t=>[-1,0,1].some(i=>r[(Math.floor(n/e)+t+e)%e*e+(n%e+i+e)%e])))}}),S=Float64Array.from({length:9},(e,t)=>h(t,21,9)),C=Float64Array.from({length:5},(e,t)=>(h(t,1,5)-.5)*.26);for(let n=0;n<e;n++){n%8==0&&(yield);for(let h=0;h<e;h++){let _=h/e,v=n/e,y=o(_*4,v*4),w=s(_*8,v*8),T=l(_*24+5,v*24),E=u(_*64+11,v*64),D=(v+((y-.5)*.12+(w-.5)*.05+(T-.5)*.02))*5,O=Math.floor(D),k=m(D),A=C[(O%5+5)%5],j=A+(C[((O+1)%5+5)%5]-A)*g(.72,1,k),M=g(.1,0,Math.abs(k-.9))*g(.45,.75,s(_*8+3,v*8+1)),N=g(.38,.72,y*.5+w*.5),P=p(_,v,T),F=b(_,v,E),I=(P*.6+F*.4)*(.3+N*.7),L=g(.3,.05,P)*N,R=0,z=0,B=0;for(let{cells:e,stones:t,near:n}of x){let r=_*e,i=v*e;if(n[Math.floor(i)*e+Math.floor(r)])for(let n=Math.floor(i)-1;n<=Math.floor(i)+1;n++)for(let a=Math.floor(r)-1;a<=Math.floor(r)+1;a++){let o=t[(n+e)%e*e+(a+e)%e];if(!o)continue;let s=r-a-o.x,c=i-n-o.y,l=Math.abs(s*o.cos+c*o.sin),u=(c*o.cos-s*o.sin)*1.7;if(l>o.r*1.6||Math.abs(u)>o.r*1.6)continue;let d=(l**2.6+Math.abs(u)**2.6)**(1/2.6)/o.r*(.86+E*.28);if(B=Math.max(B,g(1.3,1,d)),d<1){let e=Math.min(1,(1-d)*2.6)*.8+.2*Math.max(0,u/o.r);e>R&&(R=Math.max(.06,e),z=o.tone)}}}let V=v*9+(w-.5)*.9,H=Math.floor(V),U=m(_*9+S[(H%9+9)%9]*9+(T-.5)*.45+m(V)*.3),W=g(.5,.72,c(_*9+2,v*9+5)),G=(U*.35+g(.12,0,U)*.35*g(.02,.2,m(V)))*W,K=g(.05,0,U)*W,q=0;for(let e of a){if(v>e.top||v<e.top-e.length)continue;let t=(e.top-v)/e.length;if(Math.abs(m(_-e.x+.5)-.5)>.2)continue;let n=e.x+Math.sin(v*23+e.x*20)*e.sway+Math.sin(v*9+e.x*7)*e.sway*1.7;for(let r of e.fork&&t>.4?[n,n+(t-.4)*e.fork]:[n]){let n=Math.abs(m(_-r+.5)-.5),i=e.width*(1-t*.75);q=Math.max(q,g(i,i*.35,n))}}let J=(d(_*256,v*256)+f[(h*7+n*131)%f.length])*.5,Y=Math.max(0,(E-.7)/.3),X=.7+j+(w-.5)*.2+(T-.5)*.14+(J-.5)*.18-M*.1+Y*.14-L*.13+I*.1-K*.14+G*.08;X=Math.min(.98,X*(1-(R>.05?0:B*.2)))*(1-q*.38);let Z=(n*e+h)*4;if(R>.05){let e=.5+z*.2+(J-.5)*.16+(E-.5)*.12+R*.1;t[Z]=e*240,t[Z+1]=e*230,t[Z+2]=e*214}else t[Z]=X*255,t[Z+1]=X*235,t[Z+2]=X*202;t[Z+3]=255,r[n*e+h]=R*1.1-(R>.05?0:B*.3)+J*.12+Y*.3-M*.3-L*.2+I*1.5+T*.7+G*1.1+q*.35,i[n*e+h]=R>.05?36+R*20:14+(1-w)*20+q*20}}return{diffuse:t,normal:n(r,e,4,i)}}function S(e){return e===`chalk`?`chalk`:e===`mud`?`mud`:e===`sand`?`sand`:`soil`}var C={sprayReach:1.2,scorchDark:.3,sprayDark:{soil:.2,mud:.38,chalk:0,sand:0},sprayCover:{soil:.8,mud:.9,chalk:1,sand:.85},freshSlots:8,freshSeconds:60,minRadius:.8},w=(e,t,n)=>{let r=Math.max(0,Math.min(1,(n-e)/(t-e)));return r*r*(3-2*r)},T=64,E=new WeakMap;function D(e){let t=E.get(e);if(t)return t;let n=Math.max(C.minRadius,e.radius),r=e.shape,i=new Float32Array(T),a=new Float32Array(T),o=e.id*2.399%(Math.PI*2);for(let e=0;e<T;e++){let t=e/T*Math.PI*2-Math.PI;i[e]=r?1+r.roughness*(Math.sin(t*3+r.phase)+.6*Math.sin(t*5-r.phase*.7)):1,a[e]=Math.max(0,Math.min(1,.5+.32*Math.sin(t*7+o)+.22*Math.sin(t*11-o*1.7)+.12*Math.sin(t*3+o*.6)))}let s=O(e);return t=r?{cos:Math.cos(r.rotation),sin:Math.sin(r.rotation),rx:r.radiusX,rz:r.radiusZ,ox:r.offsetX,oz:r.offsetZ,rim:i,streak:a,reach2:s*s}:{cos:1,sin:0,rx:n,rz:n,ox:0,oz:0,rim:i,streak:a,reach2:s*s},E.set(e,t),t}function O(e){return Math.max(C.minRadius,e.shape?.reach??e.radius)*(1+C.sprayReach)+.5}function k(e){let t=O(e),n=[];for(let r=Math.floor((e.x-t)/8);r<=Math.floor((e.x+t)/8);r++)for(let i=Math.floor((e.z-t)/8);i<=Math.floor((e.z+t)/8);i++)n.push(`${r},${i}`);return n}var A={spray:0,scorch:0};function j(e,t,n){let r=D(e),i=t-e.x,a=n-e.z;if(i*i+a*a>r.reach2)return A;let o=i-r.ox,s=a-r.oz,c=(o*r.cos+s*r.sin)/r.rx,l=(-o*r.sin+s*r.cos)/r.rz,u=Math.min(63,Math.floor((Math.atan2(l,c)+Math.PI)/(Math.PI*2)*T)),d=Math.hypot(c,l)/r.rim[u],f=1+C.sprayReach;if(d>=f)return A;let p=r.streak[u],m=1.05+(f-1.05)*(.35+.65*p);return{spray:w(.82,1,d)*(1-w(1,m,d))*(.6+.4*p),scorch:1-w(.75,1.12,d)}}var M=class{byPatch=new Map;seen=new Set;add(e){if(this.seen.has(e.id))return[];this.seen.add(e.id);let t=k(e);for(let n of t){let t=this.byPatch.get(n);t||this.byPatch.set(n,t=[]),t.push(e)}return t}near(e){return this.byPatch.get(e)}clear(){this.byPatch.clear(),this.seen.clear()}};function N(e,t,n,r,i){if(!n?.length)return t;let a=Float32Array.from(t),o=C.sprayDark[r],s=C.sprayCover[r],c=e.length/3,l=n.map(e=>({c:e,reach:O(e)})),u=new Map;for(let t=0;t<c;t++){let n=e[t*3],c=e[t*3+2],d=Math.round(n*64)*1048576+Math.round(c*64),f=u.get(d);if(f===void 0){let e=0,t=0;for(let{c:r,reach:i}of l){if(Math.abs(n-r.x)>i||Math.abs(c-r.z)>i)continue;let a=j(r,n,c);a.spray>e&&(e=a.spray),a.scorch>t&&(t=a.scorch)}f=Math.round(e*1e3)*1024+Math.round(t*1e3),u.set(d,f)}if(!f)continue;let p=Math.floor(f/1024)/1e3,m=f%1024/1e3;if(p<=.001&&m<=.001)continue;let h=t*4,g=(1-C.scorchDark*m)*(1-o*p);if(a[h]*=g,a[h+1]*=g,a[h+2]*=g,!i)continue;let _=a[h+3];r===`chalk`?a[h+3]=Math.max(_,Math.min(2,p*3*s)):a[h+3]=Math.max(_,Math.min(1,p*s))}return a}function P(e,t,n,r=new Float32Array(C.freshSlots*4)){return r.fill(0),e.map(e=>({...e,age:t-e.bornAt})).filter(e=>e.age>=0&&e.age<C.freshSeconds).sort((e,t)=>Math.hypot(e.crater.x-n.x,e.crater.z-n.z)-Math.hypot(t.crater.x-n.x,t.crater.z-n.z)).slice(0,C.freshSlots).forEach((e,t)=>{let n=e.age/C.freshSeconds;r[t*4]=e.crater.x,r[t*4+1]=e.crater.z,r[t*4+2]=Math.max(C.minRadius,e.crater.shape?.reach??e.crater.radius)*1.15,r[t*4+3]=1-n*n*(3-2*n)}),r}var F=`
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
`,I=e=>e-Math.floor(e),L=(e,t,n)=>I(Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453);function R(t=512,n=!1){return e(z(t,n))}function*z(e=512,t=!1){let i=new Uint8Array(e*e*4),a=new Uint8Array(i.length),o=new Uint8Array(e*e),s=Float64Array.from({length:324},(e,t)=>L(t%18,Math.floor(t/18),18)),c=Float64Array.from({length:324},(e,t)=>L(t%18+39,Math.floor(t/18)+17,18)),l=new Float32Array(e*e);for(let n=0;n<e;n++)for(let u=0;u<e;u++){u===0&&n%16==0&&(yield);let d=u/e,f=n/e,p=d*18+(r(d*8,f*8,8)-.5)*1.2,m=f*18+(r(d*8+3,f*8+7,8)-.5)*1.2,h=9,g=9;for(let e=-1;e<=1;e++)for(let t=-1;t<=1;t++){let n=Math.floor(p)+t,r=Math.floor(m)+e,i=(r+18)%18*18+(n+18)%18,a=p-n-s[i],o=m-r-c[i],l=Math.sqrt(a*a+o*o);l<h?(g=h,h=l):g=Math.min(g,l)}let _=Math.max(0,1-(g-h)/.1)*Math.max(0,(r(d*8+3,f*8,8)-.35)/.65),v=r(d*128,f*128,128),y=r(d*8,f*8,8),b=Math.max(0,(r(d*64+11,f*64,64)-.72)/.28),x=Math.max(0,1-h/.68),S=Math.min(.98,.45+y*.3+x*x*.16+v*.16-_*.12+b*.2),C=(n*e+u)*4;if(t){let e=Math.abs(Math.sin(f*Math.PI*8+y*.8)),t=e<.1&&b>.1||b>.8,n=Math.min(1,.86+y*.06+v*.06-_*.06-(e<.05&&y>.45?.06:0));i[C]=(t?.3:n)*255,i[C+1]=t?76.5:n*250,i[C+2]=t?.32*255:n*236}else i[C]=S*255,i[C+1]=S*235,i[C+2]=S*202;i[C+3]=255,l[n*e+u]=x*x*.55-_*.08+v*.14+b*.4;let w=15+(1-y)*24+_*28;a[C]=a[C+1]=a[C+2]=o[n*e+u]=w,a[C+3]=255}return{diffuse:i,normal:n(l,e,3,o),gloss:a}}var B=`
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
${F}${t}
uniform vec3 material_diffuse;
uniform sampler2D chalkDiffuse;
uniform float chalkLine;
// Multiplies exposed soil on steep faces: Gallipoli's gully sides and trench
// walls are pale yellow clay and sandstone under the scrub. White elsewhere.
uniform vec3 cutTint;
uniform vec4 freshCraters[${C.freshSlots}];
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
  for (int i = 0; i < ${C.freshSlots}; i++) {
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
`,V=`
uniform float material_gloss;
void getGlossiness() {
  float oldGloss = texture2DBias({STD_GLOSS_TEXTURE_NAME}, {STD_GLOSS_TEXTURE_UV}, {STD_TEXTURE_BIAS}).r;
  float exposed = max(clamp(vVertexColor.a, 0.0, 1.0), smoothstep(0.35, 0.8, 1.0 - abs(dVertexNormalW.y)));
  dGlossiness = material_gloss * mix(oldGloss, earthGlossiness, exposed) + 0.0000001;
}
`,H=`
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
`,U=e=>e===`low`?[18,26]:[30,42];export{f as _,R as a,M as c,P as d,N as f,i as g,y as h,H as i,C as l,x as m,B as n,z as o,b as p,V as r,F as s,U as t,S as u,p as v};