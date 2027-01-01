import{r as e}from"./sliced-work-41QLhf3v.js";import{wt as t}from"./destruction-CCQvwY-U.js";import{h as n,m as r,p as i,u as a}from"./fleet-G3A2bEex.js";var o=65536,s=new Float32Array(o);for(let e=0;e<o;e++){let t=Math.imul(e+1,374761393);t=Math.imul(t^t>>>15,739982445),t=Math.imul(t^t>>>12,695872825),s[e]=((t^t>>>15)>>>8)/16777216}var c=(e,t,n=0)=>s[e+Math.imul(t,4099)+Math.imul(n,21179)&65535];function l(e,t,n=0){let r=Math.floor(e),i=Math.floor(t),a=e-r,o=t-i,c=a*a*(3-2*a),l=o*o*(3-2*o),u=r+Math.imul(i,4099)+Math.imul(n,21179),d=s[u&65535],f=s[u+4099&65535],p=d+(s[u+1&65535]-d)*c;return p+(f+(s[u+4100&65535]-f)*c-p)*l}var u=e=>e-Math.floor(e),d=(e,t)=>(e%t+t)%t,f=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},p=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n],m=(e,t,n,r=0)=>a(e*n+r,t*n+r*3,n),h=(e,t,n,r,i)=>a(e*n+i,t*r+i,n,r);function g(e,t,n,r,i){let a=e*n,o=t*n,s=Math.floor(a),l=Math.floor(o),u=d(s,n),p=d(l,n);if(c(u,p,i)>r)return 0;let m=.12+c(u,p,i+1)**2*.3,h=a-s-.5-(c(u,p,i+2)-.5)*(1-m*2),g=o-l-.5-(c(u,p,i+3)-.5)*(1-m*2);return f(1,.55,Math.hypot(h,g*(.8+c(u,p,i+4)*.6))/m)}var _=1.6,v=[[.75,.62,.54],[.68,.55,.48],[.78,.67,.58],[.62,.51,.47],[.55,.46,.43],[.72,.59,.5]],y=(()=>{let e=[.2,.14,.24,.17,.25],t=[];return e.reduce((e,n)=>(t.push(e),e+n),0),{high:e,from:t}})();function b(e,t){let n=m(e,t,128),r=m(e,t,256,3),i=m(e,t,12,1)-.5,a=m(e,t,40,7)-.5,o=u(t+i*.01+1),s=y.from.length-1;for(;s>0&&y.from[s]>o;)s--;let l=y.high[s]*_,h=(o-y.from[s])/y.high[s],v=3+Math.floor(c(s,3)*3),b=e*v+c(s,9)+i*.05,x=Math.floor(b),S=e=>(c(d(e,v)+11,s)-.5)*.4,C=b-x<.5+S(x),w=d(C?x-1:x,v),T=(C?x-1:x)+.5+S(C?x-1:x),E=(C?x:x+1)+.5+S(C?x:x+1),D=(b-T)/(E-T),O=(E-T)/v*_,k=e=>c(w+17,s+2,e),A=Math.min(D,1-D)*O*100,j=Math.min(h,1-h)*l*100,M=1.6+k(1)*3,N=Math.max(0,M-A),P=Math.max(0,M-j),F=f(.35,1.5,M-Math.hypot(N,P)+a*1.1+(n-.5)*.7+(m(e,t,72,2)-.5)*.7),I=k(2)*1.2-.6,L=Math.abs(u((D*O*60+h*l*60*I+i*1.5)*.9)-.5)*2,R=+(k(3)>.45),z=Math.min(1,A/7)*Math.min(1,j/6),B=(k(4)-.5)*(D-.5)*1.6+(k(5)-.5)*(h-.5)*1.6,V=g(e,t,52,.14,30),H=f(.05,0,Math.abs(m(e,t,11,6)-.5))*+(k(6)>.8),ee=1.7+k(7)*.7+B+R*(L-.5)*.26*f(.3,.6,m(e,t,18,9))+(1-R)*(z*.9+(m(e,t,22,4)-.5)*1.8+(m(e,t,46,4)-.5)*.9)+(n-.5)*.3-V*.4-H*.35,U=.55+(r-.5)*.4+(m(e,t,50,8)-.5)*.5-f(.5,.75,m(e,t,8,2))*.8,W=.69+(k(8)-.5)*.07+(n-.5)*.14+(r-.5)*.12+i*.12-V*.1-H*.08,G=(k(9)-.4)*.025,te=[W*(1+G),W*.97,W*(.91-G)],ne=f(.7,.8,m(e,t,26,5)*.75+m(e,t,7,3)*.32)*F;te=p(te,[.74,.73,.6],ne*.3);let K=.56+(r-.5)*.24;return{h:U+(ee-U)*F,rgb:p([K,K*.96,K*.87],te,F),shine:13}}var x=n(46,5,1),S=x.own(1),C=x.own(2),w=[`stone`,`brick`,`slate`,`tiles`,`fabric`,`iron`,`limewash`,`glass`,`fort-stone`,`fort-concrete`],T=e=>e-Math.floor(e),E=(e,t)=>T(Math.sin(e*127.1+t*311.7)*43758.5453),D=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},O=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n],k=[[.96,.82,.73],[.9,.75,.67],[1,.87,.77],[.84,.71,.66],[.77,.65,.6],[.94,.79,.69]];function A(e,t,n,r,i){let a=Math.floor(t*n),o=a%2?.5:0,s=Math.floor(e*r+o),c=T(e*r+o),l=T(t*n);return{row:a,unit:s,bx:c,by:l,edge:Math.min(Math.min(c,1-c)*(n/r)*1,Math.min(l,1-l))+(i-.5)*.04}}function j(e,t,n,r,i){let o=a(r*128,i*128,128),s=E(t*.37,n*.71),c=a(r*8,i*8,8),l=a(r*64,i*64,64);if(e===`brick`||e===`limewash`){let t=A(r,i,20,7,l),n=k[Math.floor(E(t.unit+3,t.row)*k.length)%k.length],u=D(.6,.85,a(r*40,i*40,40))*.05,d=D(.075+u,.03+u,t.edge),f=.9+E(t.unit,t.row+7)*.2+(o-.5)*.16+(s-.5)*.06,p=D(.64,.84,a(r*5,i*5,5))*(.6+o*.4),m=D(.62,.9,a(r*3+7,i*3,3))*.07,h=O(n.map(e=>e*.72*f),[.62,.6,.55],d*.9);h=O(h,[.85,.84,.8],p*.2),h=h.map(e=>e*(1-m));let g=.6-d*.5+(o-.5)*.1+s*.04,_=10+p*6;if(e===`limewash`){let e=a(r*22,i*22,22),t=a(r*9+4,i*9,9),n=Math.max(0,1-Math.abs(Math.sin(r*Math.PI*22+t*9+Math.sin(i*Math.PI*14)*1.3))/.04),o=Math.max(0,1-Math.abs(Math.sin(r*Math.PI*6+c*7+Math.sin(i*Math.PI*4)*1.6))/.02),l=+(s>.985),u=D(.9,.97,a(r*18+3,i*18+9,18))*d,f=a(r*3,i*3,3),p=[.84-f*.03,.825-f*.035,.77-f*.04],m=1-u*.4;h=O(h.map(e=>e*.9),p.map(r=>r+(e-.5)*.06+(t-.5)*.05+(s-.5)*.025-n*.05-o*.12-l*.15),m),g=g*u+m*(.85+e*.05+t*.03)-o*.06-n*.02-l*.05,_=9}return{h:g,rgb:h,shine:_}}if(e===`slate`||e===`tiles`){let t=A(r,i,10,8,l),n=E(t.unit+1,t.row+5),u=(a(r*40,i*40,40)-.5)*.1+(a(r*90,i*90,90)-.5)*.05,d=D(.035,.012,t.edge+u*.4),f=Math.min(1,Math.max(0,t.by+u-(n>.8?.12:0))),p=D(.66,.84,a(r*6,i*6,6))*(1-f)*D(.4,.6,c)*.8,m=+(E(t.unit+9,t.row+2)>.96);if(e===`slate`){let e=+(a(r*26,i*9+n*9,26,9)>.62),t=.55+n*.2+(o-.5)*.12+(s-.5)*.05-e*.05,c=[t*.9,t*.95,+t];return c=O(c,[.2,.2,.22],d),m&&(c=c.map(e=>e*.72)),c=O(c,[.5,.58,.32],p*.7),{h:.4+f*.34-d*.34-m*.12+o*.05-e*.05+n*.08,rgb:c,shine:34-p*20}}let h=Math.sin(t.bx*Math.PI),g=.66+n*.2+(o-.5)*.1,_=[g*1.02,g*.82,g*.66];return _=_.map(e=>e*(.72+h*.32)),_=O(_,[.2,.16,.13],d),m&&(_=_.map(e=>e*.72)),_=O(_,[.55,.6,.35],p*.65),{h:.35+h*.3+f*.18-d*.3-m*.12,rgb:_,shine:24-p*14}}if(e===`iron`){let e=.5+.5*Math.cos(r*Math.PI*2*13),t=D(.02,0,Math.min(T(i*2),1-T(i*2))),n=Math.hypot((T(r*13+.5)-.5)/4,T(i*2+.03)-.04)<.012,s=D(.55,.85,a(r*26,0,26))*D(0,.5,1-T(i*2))*.45,c=D(.6,.9,a(r*5,i*5,5))*.6,l=Math.min(1,s+c*.8),u=.62+e*.16+(o-.5)*.12+(a(r*20,i*20,20)-.5)*.1,d=O([u,u*.99,u*.96],[.46,.3,.2],l);return(n||t>.5)&&(d=d.map(e=>e*.5)),{h:e*.9-t*.2,rgb:d,shine:70-l*50+e*20}}if(e===`glass`){let e=a(r*5,i*3,5),t=a(r*24,i*24,24),n=.84+(e-.5)*.16-D(.6,.95,t)*.04;return{h:e*.5,rgb:[n*.97,n,n],shine:230-t*12}}if(e===`fabric`){let e=(t%4<2?.5:0)+(n%4<2?.5:0),s=D(.55,.62,a(r*4,i*4,4))-D(.62,.7,a(r*4,i*4,4)),l=D(.75,.88,a(r*24,i*24,24))*D(.5,.7,c),u=.78+e*.06+(o-.5)*.12-c*.06-Math.max(0,s)*.12,d=[u,u*.98,u*.92];return d=O(d,[.35,.36,.3],l*.5),{h:.3+e*.1+o*.1,rgb:d,shine:5}}throw Error(`${e} is drawn in src/masonry-surfaces.ts`)}var M={brick:function(e,t){let n=m(e,t,128),r=m(e,t,256,3),i=m(e,t,40,7)-.5,a=d(Math.floor(t*20),20),o=u(t*20),s=e*5+(a%2?.5:0),l=d(Math.floor(s),5),y=u(s),b=y>.667,x=b?(y-.667)/.333:y/.667,S=_/5*(b?.333:.667),C=l*2+ +!!b,w=e=>c(C+3,a+1,e),T=Math.min(x,1-x)*S*100,E=Math.min(o,1-o)*(_/20)*100,D=T+E,O=Math.min(T,E,D*.75-(w(1)>.6?.9:.1))+i*.75+(n-.5)*.3,k=f(.32,.85,O),A=f(.4,.7,m(e,t,9,2)),j=f(.66,.82,m(e,t,22,5))*f(1.8,.7,O)*(1-A),M=w(2)<.09?f(.42,.52,m(e,t,24,9))*f(.8,1.6,O):0,N=(w(3)-.5)*(x-.5)*.5+(w(4)-.5)*(o-.5)*.5,P=g(e,t,74,.16,20),F=1.1+w(5)*.35+N+(n-.5)*.16+(m(e,t,30,6)-.5)*.22-P*.22-M*(.5+n*.35),I=.5-A*.55+(r-.5)*.3+(m(e,t,60,8)-.5)*.3,L=I+(F-I)*k+j*.16,R=v[Math.floor(w(6)*v.length)],z=b&&w(7)<.3?.4:0,B=h(e,t,64,32,1)-.5,V=R.map(e=>e*(.9+w(8)*.2+(n-.5)*.2+(r-.5)*.12+B*.08-P*.18));V=p(V,[.4,.38,.41],z),V=p(V,[.86,.66,.53],M*.6);let H=.64+(r-.5)*.24-A*.12;V=p([H,H*.965,H*.88],V,Math.max(0,k-j*.7));let ee=f(.6,.82,m(e,t,6,4))*(.4+r*.6)*.24;return{h:L,rgb:p(V,[.86,.85,.81],ee),shine:10+z*40}},stone:b,"fort-stone":function(e,t){let{h:n,rgb:r,shine:i}=b(e,t),a=(r[0]+r[1]+r[2])/3;return{h:n,rgb:p(r.map(e=>e*.88),[a*.88,a*.865,a*.835],.6),shine:i}},"fort-concrete":function(e,t){let n=m(e,t,128),r=m(e,t,256,3),i=m(e,t,8,1),o=d(Math.floor(t*9),9),s=u(t*9),l=u(e+c(o,4)+1),v=o*2+ +(l>.5+c(o,6)*.3),y=Math.min(Math.abs(l-(.5+c(o,6)*.3)),l,1-l)*_*100,b=Math.min(s,1-s)*(_/9)*100+(m(e,t,30,2)-.5)*.5,w=e=>c(v+5,7,e),T=u(l*2+w(1))-.5,E=s-.3-w(2)*.4,D=w(3)>.45?Math.exp(-(T*T*160+E*E*26)):0,O=s*9+(m(e,t,6,3)-.5)*2.4+D*3,k=Math.abs(u(O)-.5)*2*.7+a(e*12,t*190,12,190)*.3,A=f(.84,.88,m(e,t,11,5)*.7+m(e,t,34,6)*.3),j=x.at(e+(n-.5)*.006,t+(r-.5)*.006),M=f(.05,.4,j.edge),N=C[j.id],P=Math.max(g(e,t,46,.12,40),g(e,t,23,.02,50))*(1-A),F=f(.42,.12,Math.min(b,y*1.2))*(.25+.75*f(.35,.6,m(e,t,16,8))),I=1.4+w(4)*.5+(s-.5)*(w(5)-.5)*.5+k*.26+F*.5-P*.7+(n-.5)*.12,L=I+(.35+M*(.25+N*.75)+(r-.5)*.2-I)*A,R=f(.52,.74,h(e,t,32,4,5)*.6+h(e,t,64,16,2)*.4)*f(.25,.7,i),z=f(.66,.8,h(e,t,24,3,8))*.5,B=.725+(w(6)-.5)*.09+(n-.5)*.09+(r-.5)*.08+(i-.5)*.12+(k-.5)*.09-P*.2;B+=(.52+S[j.id]*.32*M-B)*A*.85,B*=1-R*.11;let V=S[j.id]*A*M*.06;return{h:L,rgb:p([B*(1+V),B*.976,B*(.94-V)],[.9,.89,.85],z*.35),shine:12+R*26}}},N={brick:1,stone:1,"fort-concrete":1,"fort-stone":1,slate:1.7,tiles:1.7};function P(e,t=512){let n=new Uint8Array(t*t*4),a=new Uint8Array(n.length),o=new Float32Array(t*t),s=512/t;for(let r=0;r<t;r++)for(let i=0;i<t;i++){let c=M[e],l=c?c(i/t,r/t):j(e,i*s,r*s,i/t,r/t),u=(r*t+i)*4;n[u]=Math.max(0,Math.min(255,Math.round(l.rgb[0]*255))),n[u+1]=Math.max(0,Math.min(255,Math.round(l.rgb[1]*255))),n[u+2]=Math.max(0,Math.min(255,Math.round(l.rgb[2]*255))),n[u+3]=255,o[r*t+i]=l.h;let d=Math.max(0,Math.min(255,Math.round(l.shine)));a[u]=a[u+1]=a[u+2]=d,a[u+3]=255}let c=N[e];if(c){let e=e=>r(o,t,Math.max(1,Math.round(e/s))),i=e(2),a=e(7);for(let e=0;e<o.length;e++){let t=(i[e]*.5+a[e]*.4)*c,r=1+(t<0?1.3*t/(1-t):.4*t/(1+t));for(let t=0;t<3;t++)n[e*4+t]=Math.min(255,Math.round(n[e*4+t]*r))}}return{diffuse:n,normal:i(o,t,(e in M?.55:c?1.5:.8)*(t/256)),gloss:a}}function F(e=128){let t=(t,n)=>a(t*12/e,n*12/e,12)*.65+a((t+n)*6/e,(n-t)*6/e,6)*.35,n=new Uint8Array(e*e*4);for(let r=0;r<e;r++)for(let i=0;i<e;i++){let a=t(i-1,r)-t(i+1,r),o=t(i,r-1)-t(i,r+1),s=Math.hypot(a,o,1);n.set([128+127*a/s,128+127*o/s,128+127/s,255],(r*e+i)*4)}return n}var I=e=>e-Math.floor(e),L=(e,t,n)=>I(Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453),R=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},z=e=>{let t=Float32Array.from({length:e*e},(t,n)=>L(n%e,Math.floor(n/e),e));return(n,r)=>{let i=Math.floor(n),a=Math.floor(r),o=n-i,s=r-a,c=o*o*(3-2*o),l=s*s*(3-2*s),u=(i%e+e)%e,d=u+1===e?0:u+1,f=(a%e+e)%e*e,p=f+e===e*e?0:f+e;return(t[f+u]*(1-c)+t[f+d]*c)*(1-l)+(t[p+u]*(1-c)+t[p+d]*c)*l}},B=1024;function V(t=B){return e(H(t))}function*H(e=B){let t=new Uint8Array(e*e*4),a=new Float32Array(e*e),o=new Float32Array(e*e),s=new Float32Array(e*e),c=new Uint8Array(e*e),l=Array.from({length:34},(e,t)=>{let n=t<5,r=Math.floor(t/6);return{x:I(L(n?t:r+60,3,97)+(n?0:(L(t,4,97)-.5)*.09)),top:I(L(n?t:r+60,5,97)+(n?0:L(t,6,97)*.04)),length:n?.12+L(t,7,97)*.16:.03+L(t,7,97)*.1,sway:.004+L(t,9,97)*.012,width:n?.0022+L(t,11,97)*.0018:8e-4+L(t,11,97)*6e-4,lean:(L(t,13,97)-.5)*.7}}),u=z(4),d=z(8),f=z(24),p=z(64),m=z(256),h=Float32Array.from({length:8191},(e,t)=>L(t*1.31,t*.73,4096)),g=n(7,1),_=n(27,2,1.2),v=n(76,3,1.1),[y,b,x]=[0,1,2].map(g.own),[S,C,w,T]=[0,1,2,3].map(_.own),[E,D,O,k]=[0,1,2,3].map(v.own),A=Float64Array.from({length:5},(e,t)=>(L(t,1,5)-.5)*.2);for(let t=0;t<e;t++){t%8==0&&(yield);let n=l.filter(n=>I(n.top-t/e+1)<=n.length);for(let r=0;r<e;r++){let i=r/e,l=t/e,j=t*e+r,M=u(i*4,l*4),N=d(i*8,l*8),P=d(i*8+3,l*8+1),F=f(i*24+5,l*24),z=p(i*64+11,l*64),B=(m(i*256,l*256)+h[(r*7+t*131)%h.length])*.5,V=i+(F-.5)*.024+(z-.5)*.009,H=l+(f(i*24,l*24+9)-.5)*.016+(p(i*64,l*64+7)-.5)*.008,ee=(l+(M-.5)*.13+(N-.5)*.05+(F-.5)*.014)*5,U=Math.floor(ee),W=ee-U,G=A[(U%5+5)%5],te=A[((U+1)%5+5)%5],ne=R(.35,.65,P),K=R(0,.8,W)*(1-R(.93,.985,W))*ne*6,q=.72+G+(te-G)*R(.8,1,W)+(N-.5)*.12+(F-.5)*.08,J=0,re=R(.585,.68,u(i*4+2,l*4+1)*.6+N*.4),ie=1-re,Y=g.at(V,H);K+=((y[Y.id]-.5)*Y.dx+(b[Y.id]-.5)*Y.dy)*4*ie*R(0,.3,Y.edge)+x[Y.id]*3*R(0,.35,Y.edge)*ie;let ae=R(.03+F*.04,0,Y.edge)*R(.6,.8,d(i*8+5,l*8+6))*ie;K-=ae*2.2,q-=ae*.2;let oe=R(.3,.55,M*.45+P*.55)*ie,X=_.at(V,H),Z=T[X.id]<.03?R(.12,.2,X.edge):0;if(Z>0)K+=(1.7+(S[X.id]-.5)*X.dx*5+(C[X.id]-.5)*X.dy*5)*Z,q+=(.5+w[X.id]*.18+(z-.5)*.16-q)*Z,J=Z;else{let e=R(.5,.95,w[X.id]),t=T[X.id]<.03?R(.03,.12,X.edge):0;K+=(((S[X.id]-.5)*X.dx+(C[X.id]-.5)*X.dy)*2.5*e+Math.sqrt(Math.min(.6,X.edge))*10*e)*(.2+.8*oe)*(.25+.75*ie)-t*.8,q+=e*.04*oe-t*.12}let Q=v.at(V+(z-.5)*.004,H),se=k[Q.id]<.022&&Z===0?R(.1,.24,Q.edge):0,ce=R(.34,.6,d(i*8+1,l*8+4)*.6+F*.4)*ie*(1-Z);if(se>0?(K+=(.9+O[Q.id]*.4)*se,q+=(.52+O[Q.id]*.22-q)*se,J=Math.max(J,se)):(K+=(((E[Q.id]-.5)*Q.dx+(D[Q.id]-.5)*Q.dy)*1.2+Math.sqrt(Math.min(.6,Q.edge))*(.3+R(.45,1,O[Q.id])*4.6))*(.35+.65*ce),q+=(O[Q.id]-.5)*.08*ce),re>.01){let e=l*7+(M-.5)*.8,t=Math.floor(e),n=i*15+L((t%7+7)%7,21,7)*15+(N-.5)*.8+(F-.5)*.12+I(e)*.35,r=n-Math.floor(n),a=R(.1,0,I(e)),o=(r-.5)**2*4,s=R(.07,0,Math.min(r,1-r)),c=.25+.75*R(.35,.7,f(i*24+2,l*24+3)*.5+P*.5),u=m(n*9,l*9)-.5;K+=re*(o*2+a*1.6+r*2.2*R(1,.86,r)+u*.5)*c,q+=re*(.05+u*.1-(s*.05+a*.05)*c)}let $=0,le=0;for(let e of n){let t=e.top-l;t<0&&(t+=1);let n=I(i-e.x+.5)-.5;if(n>.12||n<-.12)continue;let r=t/e.length,a=Math.sin(t*60+e.x*90)*e.sway*r+e.lean*t+(F-.5)*.008,o=e.width*(1-r*.7),s=Math.abs(n-a);s>o*2.2||($=Math.max($,R(o,o*.4,s)),le=Math.max(le,R(o*2.2,o,s)))}K+=$*1.3+B*.55+(z-.5)*1.3+(p(i*128,l*128)-.5)*.9*(1-J);let ue=R(.55,.8,p(i*64+F*1.2,l*4)*.6+f(i*24+7,l*4)*.4);K-=ue*.7,q+=ue*.05+(B-.5)*.17-(le-$)*.14,q+=(.44-q)*$*.8,a[j]=K,o[j]=q,s[j]=J*(1-$),c[j]=12+(1-N)*16+J*34+re*26+$*12}}yield;let j=e/1024,M=r(a,e,Math.max(1,Math.round(3*j)));yield;let N=r(a,e,Math.max(1,Math.round(11*j)));yield;let P=r(a,e,Math.max(1,Math.round(34*j)));yield;for(let e=0;e<o.length;e++){let n=M[e]*.075+N[e]*.07+P[e]*.05,r=Math.max(.12,Math.min(1,o[e]*(1+(n<0?1.25*n/(1-n*1.1):.55*n/(1+n*1.6)))+.035)),i=s[e],a=e*4;t[a]=r*(255-i*13),t[a+1]=r*(235-i*3),t[a+2]=r*(202+i*16),t[a+3]=255}return{diffuse:t,normal:i(a,e,.95*j,c)}}function ee(e){return e===`chalk`?`chalk`:e===`mud`?`mud`:e===`sand`?`sand`:`soil`}var U={sprayReach:1.2,scorchDark:.3,sprayDark:{soil:.2,mud:.38,chalk:0,sand:0},sprayCover:{soil:.8,mud:.9,chalk:1,sand:.85},freshSlots:8,freshSeconds:60,minRadius:.8},W=(e,t,n)=>{let r=Math.max(0,Math.min(1,(n-e)/(t-e)));return r*r*(3-2*r)},G=64,te=new WeakMap;function ne(e){let t=te.get(e);if(t)return t;let n=Math.max(U.minRadius,e.radius),r=e.shape,i=new Float32Array(G),a=new Float32Array(G),o=e.id*2.399%(Math.PI*2);for(let e=0;e<G;e++){let t=e/G*Math.PI*2-Math.PI;i[e]=r?1+r.roughness*(Math.sin(t*3+r.phase)+.6*Math.sin(t*5-r.phase*.7)):1,a[e]=Math.max(0,Math.min(1,.5+.32*Math.sin(t*7+o)+.22*Math.sin(t*11-o*1.7)+.12*Math.sin(t*3+o*.6)))}let s=K(e);return t=r?{cos:Math.cos(r.rotation),sin:Math.sin(r.rotation),rx:r.radiusX,rz:r.radiusZ,ox:r.offsetX,oz:r.offsetZ,rim:i,streak:a,reach2:s*s}:{cos:1,sin:0,rx:n,rz:n,ox:0,oz:0,rim:i,streak:a,reach2:s*s},te.set(e,t),t}function K(e){return Math.max(U.minRadius,e.shape?.reach??e.radius)*(1+U.sprayReach)+.5}function q(e){let t=K(e),n=[];for(let r=Math.floor((e.x-t)/8);r<=Math.floor((e.x+t)/8);r++)for(let i=Math.floor((e.z-t)/8);i<=Math.floor((e.z+t)/8);i++)n.push(`${r},${i}`);return n}var J={spray:0,scorch:0};function re(e,t,n){let r=ne(e),i=t-e.x,a=n-e.z;if(i*i+a*a>r.reach2)return J;let o=i-r.ox,s=a-r.oz,c=(o*r.cos+s*r.sin)/r.rx,l=(-o*r.sin+s*r.cos)/r.rz,u=Math.min(63,Math.floor((Math.atan2(l,c)+Math.PI)/(Math.PI*2)*G)),d=Math.hypot(c,l)/r.rim[u],f=1+U.sprayReach;if(d>=f)return J;let p=r.streak[u],m=1.05+(f-1.05)*(.35+.65*p);return{spray:W(.82,1,d)*(1-W(1,m,d))*(.6+.4*p),scorch:1-W(.75,1.12,d)}}var ie=class{byPatch=new Map;seen=new Set;add(e){if(this.seen.has(e.id))return[];this.seen.add(e.id);let t=q(e);for(let n of t){let t=this.byPatch.get(n);t||this.byPatch.set(n,t=[]),t.push(e)}return t}near(e){return this.byPatch.get(e)}clear(){this.byPatch.clear(),this.seen.clear()}};function Y(e,t,n,r,i){if(!n?.length)return t;let a=Float32Array.from(t),o=U.sprayDark[r],s=U.sprayCover[r],c=e.length/3,l=n.map(e=>({c:e,reach:K(e)})),u=new Map;for(let t=0;t<c;t++){let n=e[t*3],c=e[t*3+2],d=Math.round(n*64)*1048576+Math.round(c*64),f=u.get(d);if(f===void 0){let e=0,t=0;for(let{c:r,reach:i}of l){if(Math.abs(n-r.x)>i||Math.abs(c-r.z)>i)continue;let a=re(r,n,c);a.spray>e&&(e=a.spray),a.scorch>t&&(t=a.scorch)}f=Math.round(e*1e3)*1024+Math.round(t*1e3),u.set(d,f)}if(!f)continue;let p=Math.floor(f/1024)/1e3,m=f%1024/1e3;if(p<=.001&&m<=.001)continue;let h=t*4,g=(1-U.scorchDark*m)*(1-o*p);if(a[h]*=g,a[h+1]*=g,a[h+2]*=g,!i)continue;let _=a[h+3];r===`chalk`?a[h+3]=Math.max(_,Math.min(2,p*3*s)):a[h+3]=Math.max(_,Math.min(1,p*s))}return a}function ae(e,t,n,r=new Float32Array(U.freshSlots*4)){return r.fill(0),e.map(e=>({...e,age:t-e.bornAt})).filter(e=>e.age>=0&&e.age<U.freshSeconds).sort((e,t)=>Math.hypot(e.crater.x-n.x,e.crater.z-n.z)-Math.hypot(t.crater.x-n.x,t.crater.z-n.z)).slice(0,U.freshSlots).forEach((e,t)=>{let n=e.age/U.freshSeconds;r[t*4]=e.crater.x,r[t*4+1]=e.crater.z,r[t*4+2]=Math.max(U.minRadius,e.crater.shape?.reach??e.crater.radius)*1.15,r[t*4+3]=1-n*n*(3-2*n)}),r}var oe=`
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
`,X=e=>e-Math.floor(e),Z=(e,t,n)=>X(Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453);function Q(t=512,n=!1){return e(se(t,n))}function*se(e=512,t=!1){let n=new Uint8Array(e*e*4),r=new Uint8Array(n.length),o=new Uint8Array(e*e),s=Float64Array.from({length:324},(e,t)=>Z(t%18,Math.floor(t/18),18)),c=Float64Array.from({length:324},(e,t)=>Z(t%18+39,Math.floor(t/18)+17,18)),l=new Float32Array(e*e);for(let i=0;i<e;i++)for(let u=0;u<e;u++){u===0&&i%16==0&&(yield);let d=u/e,f=i/e,p=d*18+(a(d*8,f*8,8)-.5)*1.2,m=f*18+(a(d*8+3,f*8+7,8)-.5)*1.2,h=9,g=9;for(let e=-1;e<=1;e++)for(let t=-1;t<=1;t++){let n=Math.floor(p)+t,r=Math.floor(m)+e,i=(r+18)%18*18+(n+18)%18,a=p-n-s[i],o=m-r-c[i],l=Math.sqrt(a*a+o*o);l<h?(g=h,h=l):g=Math.min(g,l)}let _=Math.max(0,1-(g-h)/.1)*Math.max(0,(a(d*8+3,f*8,8)-.35)/.65),v=a(d*128,f*128,128),y=a(d*8,f*8,8),b=Math.max(0,(a(d*64+11,f*64,64)-.72)/.28),x=Math.max(0,1-h/.68),S=Math.min(.98,.45+y*.3+x*x*.16+v*.16-_*.12+b*.2),C=(i*e+u)*4;if(t){let e=Math.abs(Math.sin(f*Math.PI*8+y*.8)),t=e<.1&&b>.1||b>.8,r=Math.min(1,.86+y*.06+v*.06-_*.06-(e<.05&&y>.45?.06:0));n[C]=(t?.3:r)*255,n[C+1]=t?76.5:r*250,n[C+2]=t?.32*255:r*236}else n[C]=S*255,n[C+1]=S*235,n[C+2]=S*202;n[C+3]=255,l[i*e+u]=x*x*.55-_*.08+v*.14+b*.4;let w=15+(1-y)*24+_*28;r[C]=r[C+1]=r[C+2]=o[i*e+u]=w,r[C+3]=255}return{diffuse:n,normal:i(l,e,3,o),gloss:r}}var ce=`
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
${oe}${t}
uniform vec3 material_diffuse;
uniform sampler2D chalkDiffuse;
uniform float chalkLine;
// Multiplies exposed soil on steep faces: Gallipoli's gully sides and trench
// walls are pale yellow clay and sandstone under the scrub. White elsewhere.
uniform vec3 cutTint;
uniform vec4 freshCraters[${U.freshSlots}];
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
  // Chalk breaks as the earth does, and is as deep in its cracks.
  if (chalky > 0.0) soil = mix(soil, earthTriplanar(chalkDiffuse, far) * mix(1.0, clamp(soil.g / 0.45, 0.35, 1.25), 0.8 * smoothstep(0.35, 0.8, 1.0 - abs(dVertexNormalW.y))), chalky);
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
  for (int i = 0; i < ${U.freshSlots}; i++) {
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
`,$=`
uniform float material_gloss;
void getGlossiness() {
  float oldGloss = texture2DBias({STD_GLOSS_TEXTURE_NAME}, {STD_GLOSS_TEXTURE_UV}, {STD_TEXTURE_BIAS}).r;
  float exposed = max(clamp(vVertexColor.a, 0.0, 1.0), smoothstep(0.35, 0.8, 1.0 - abs(dVertexNormalW.y)));
  dGlossiness = material_gloss * mix(oldGloss, earthGlossiness, exposed) + 0.0000001;
}
`,le=`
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
`,ue=e=>e===`low`?[18,26]:[30,42];export{P as _,Q as a,l as b,ie as c,ae as d,Y as f,w as g,B as h,le as i,U as l,H as m,ce as n,se as o,V as p,$ as r,oe as s,ue as t,ee as u,F as v,c as y};