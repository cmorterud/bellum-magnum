import{r as c}from"./sliced-work-DGZcRSlO.js";import"./map-DgwYs2Lf.js";import{Tt as e}from"./destruction-DZS17OwK.js";import{h as S,m as M,p as i,u as a}from"./fleet-Dr-aY14S.js";var o=new Float32Array(65536);for(let e=0;e<65536;e++){let t=Math.imul(e+1,374761393);t=Math.imul(t^t>>>15,739982445),t=Math.imul(t^t>>>12,695872825),o[e]=((t^t>>>15)>>>8)/16777216}var s=(e,t,n=0)=>o[e+Math.imul(t,4099)+Math.imul(n,21179)&65535];function t(e,t,n=0){let r=Math.floor(e),i=Math.floor(t),a=e-r,s=t-i,c=a*a*(3-2*a),l=s*s*(3-2*s),u=r+Math.imul(i,4099)+Math.imul(n,21179),d=o[u&65535],f=o[u+4099&65535],p=d+(o[u+1&65535]-d)*c;return p+(f+(o[u+4100&65535]-f)*c-p)*l}var l=e=>e-Math.floor(e),u=(e,t)=>(e%t+t)%t,d=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},f=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n],p=(e,t,n,r=0)=>a(e*n+r,t*n+r*3,n),m=(e,t,n,r,i)=>a(e*n+i,t*r+i,n,r);function h(e,t,n,r,i){let a=e*n,o=t*n,c=Math.floor(a),l=Math.floor(o),f=u(c,n),p=u(l,n);if(s(f,p,i)>r)return 0;let m=.12+s(f,p,i+1)**2*.3,h=a-c-.5-(s(f,p,i+2)-.5)*(1-m*2),g=o-l-.5-(s(f,p,i+3)-.5)*(1-m*2);return d(1,.55,Math.hypot(h,g*(.8+s(f,p,i+4)*.6))/m)}var g=[[.75,.62,.54],[.68,.55,.48],[.78,.67,.58],[.62,.51,.47],[.55,.46,.43],[.72,.59,.5]],_=(()=>{let e=[.2,.14,.24,.17,.25],t=[];return e.reduce((e,n)=>(t.push(e),e+n),0),{high:e,from:t}})();function v(e,t){let n=p(e,t,128),r=p(e,t,256,3),i=p(e,t,12,1)-.5,a=p(e,t,40,7)-.5,o=l(t+i*.01+1),c=_.from.length-1;for(;c>0&&_.from[c]>o;)c--;let m=_.high[c]*1.6,g=(o-_.from[c])/_.high[c],v=3+Math.floor(s(c,3)*3),y=e*v+s(c,9)+i*.05,b=Math.floor(y),x=e=>(s(u(e,v)+11,c)-.5)*.4,S=y-b<.5+x(b),C=u(S?b-1:b,v),w=(S?b-1:b)+.5+x(S?b-1:b),T=(S?b:b+1)+.5+x(S?b:b+1),E=(y-w)/(T-w),D=(T-w)/v*1.6,O=e=>s(C+17,c+2,e),k=Math.min(E,1-E)*D*100,A=Math.min(g,1-g)*m*100,j=1.6+O(1)*3,M=Math.max(0,j-k),N=Math.max(0,j-A),P=d(.35,1.5,j-Math.hypot(M,N)+a*1.1+(n-.5)*.7+(p(e,t,72,2)-.5)*.7),F=O(2)*1.2-.6,I=Math.abs(l((E*D*60+g*m*60*F+i*1.5)*.9)-.5)*2,L=+(O(3)>.45),R=Math.min(1,k/7)*Math.min(1,A/6),z=(O(4)-.5)*(E-.5)*1.6+(O(5)-.5)*(g-.5)*1.6,B=h(e,t,52,.14,30),V=d(.05,0,Math.abs(p(e,t,11,6)-.5))*+(O(6)>.8),H=1.7+O(7)*.7+z+L*(I-.5)*.26*d(.3,.6,p(e,t,18,9))+(1-L)*(R*.9+(p(e,t,22,4)-.5)*1.8+(p(e,t,46,4)-.5)*.9)+(n-.5)*.3-B*.4-V*.35,U=.55+(r-.5)*.4+(p(e,t,50,8)-.5)*.5-d(.5,.75,p(e,t,8,2))*.8,W=.69+(O(8)-.5)*.07+(n-.5)*.14+(r-.5)*.12+i*.12-B*.1-V*.08,G=(O(9)-.4)*.025,K=[W*(1+G),W*.97,W*(.91-G)],ee=d(.7,.8,p(e,t,26,5)*.75+p(e,t,7,3)*.32)*P;K=f(K,[.74,.73,.6],ee*.3);let te=.56+(r-.5)*.24;return{h:U+(H-U)*P,rgb:f([te,te*.96,te*.87],K,P),shine:13}}var y=S(46,5,1),b=y.own(1),x=y.own(2),n=[`stone`,`brick`,`slate`,`tiles`,`fabric`,`iron`,`limewash`,`glass`,`fort-stone`,`fort-concrete`],C=e=>e-Math.floor(e),w=(e,t)=>C(Math.sin(e*127.1+t*311.7)*43758.5453),T=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},E=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n],D=[[.96,.82,.73],[.9,.75,.67],[1,.87,.77],[.84,.71,.66],[.77,.65,.6],[.94,.79,.69]];function O(e,t,n,r,i){let a=Math.floor(t*n),o=a%2?.5:0,s=Math.floor(e*r+o),c=C(e*r+o),l=C(t*n);return{row:a,unit:s,bx:c,by:l,edge:Math.min(Math.min(c,1-c)*(n/r)*1,Math.min(l,1-l))+(i-.5)*.04}}function k(e,t,n,r,i){let o=a(r*128,i*128,128),s=w(t*.37,n*.71),c=a(r*8,i*8,8),l=a(r*64,i*64,64);if(e===`brick`||e===`limewash`){let t=O(r,i,20,7,l),n=D[Math.floor(w(t.unit+3,t.row)*D.length)%D.length],u=T(.6,.85,a(r*40,i*40,40))*.05,d=T(.075+u,.03+u,t.edge),f=.9+w(t.unit,t.row+7)*.2+(o-.5)*.16+(s-.5)*.06,p=T(.64,.84,a(r*5,i*5,5))*(.6+o*.4),m=T(.62,.9,a(r*3+7,i*3,3))*.07,h=E(n.map(e=>e*.72*f),[.62,.6,.55],d*.9);h=E(h,[.85,.84,.8],p*.2),h=h.map(e=>e*(1-m));let g=.6-d*.5+(o-.5)*.1+s*.04,_=10+p*6;if(e===`limewash`){let e=a(r*22,i*22,22),t=a(r*9+4,i*9,9),n=Math.max(0,1-Math.abs(Math.sin(r*Math.PI*22+t*9+Math.sin(i*Math.PI*14)*1.3))/.04),o=Math.max(0,1-Math.abs(Math.sin(r*Math.PI*6+c*7+Math.sin(i*Math.PI*4)*1.6))/.02),l=+(s>.985),u=T(.9,.97,a(r*18+3,i*18+9,18))*d,f=a(r*3,i*3,3),p=[.84-f*.03,.825-f*.035,.77-f*.04],m=1-u*.4;h=E(h.map(e=>e*.9),p.map(r=>r+(e-.5)*.06+(t-.5)*.05+(s-.5)*.025-n*.05-o*.12-l*.15),m),g=g*u+m*(.85+e*.05+t*.03)-o*.06-n*.02-l*.05,_=9}return{h:g,rgb:h,shine:_}}if(e===`slate`||e===`tiles`){let t=O(r,i,10,8,l),n=w(t.unit+1,t.row+5),u=(a(r*40,i*40,40)-.5)*.1+(a(r*90,i*90,90)-.5)*.05,d=T(.035,.012,t.edge+u*.4),f=Math.min(1,Math.max(0,t.by+u-(n>.8?.12:0))),p=T(.66,.84,a(r*6,i*6,6))*(1-f)*T(.4,.6,c)*.8,m=+(w(t.unit+9,t.row+2)>.96);if(e===`slate`){let e=+(a(r*26,i*9+n*9,26,9)>.62),t=.55+n*.2+(o-.5)*.12+(s-.5)*.05-e*.05,c=[t*.9,t*.95,+t];return c=E(c,[.2,.2,.22],d),m&&(c=c.map(e=>e*.72)),c=E(c,[.5,.58,.32],p*.7),{h:.4+f*.34-d*.34-m*.12+o*.05-e*.05+n*.08,rgb:c,shine:34-p*20}}let h=Math.sin(t.bx*Math.PI),g=.66+n*.2+(o-.5)*.1,_=[g*1.02,g*.82,g*.66];return _=_.map(e=>e*(.72+h*.32)),_=E(_,[.2,.16,.13],d),m&&(_=_.map(e=>e*.72)),_=E(_,[.55,.6,.35],p*.65),{h:.35+h*.3+f*.18-d*.3-m*.12,rgb:_,shine:24-p*14}}if(e===`iron`){let e=.5+.5*Math.cos(r*Math.PI*2*13),t=T(.02,0,Math.min(C(i*2),1-C(i*2))),n=Math.hypot((C(r*13+.5)-.5)/4,C(i*2+.03)-.04)<.012,s=T(.55,.85,a(r*26,0,26))*T(0,.5,1-C(i*2))*.45,c=T(.6,.9,a(r*5,i*5,5))*.6,l=Math.min(1,s+c*.8),u=.62+e*.16+(o-.5)*.12+(a(r*20,i*20,20)-.5)*.1,d=E([u,u*.99,u*.96],[.46,.3,.2],l);return(n||t>.5)&&(d=d.map(e=>e*.5)),{h:e*.9-t*.2,rgb:d,shine:70-l*50+e*20}}if(e===`glass`){let e=a(r*5,i*3,5),t=a(r*24,i*24,24),n=.84+(e-.5)*.16-T(.6,.95,t)*.04;return{h:e*.5,rgb:[n*.97,n,n],shine:230-t*12}}if(e===`fabric`){let e=(t%4<2?.5:0)+(n%4<2?.5:0),s=T(.55,.62,a(r*4,i*4,4))-T(.62,.7,a(r*4,i*4,4)),l=T(.75,.88,a(r*24,i*24,24))*T(.5,.7,c),u=.78+e*.06+(o-.5)*.12-c*.06-Math.max(0,s)*.12,d=[u,u*.98,u*.92];return d=E(d,[.35,.36,.3],l*.5),{h:.3+e*.1+o*.1,rgb:d,shine:5}}throw Error(`${e} is drawn in src/masonry-surfaces.ts`)}var A={brick:function(e,t){let n=p(e,t,128),r=p(e,t,256,3),i=p(e,t,40,7)-.5,a=u(Math.floor(t*20),20),o=l(t*20),c=e*5+(a%2?.5:0),_=u(Math.floor(c),5),v=l(c),y=v>.667,b=y?(v-.667)/.333:v/.667,x=.32*(y?.333:.667),S=_*2+ +!!y,C=e=>s(S+3,a+1,e),w=Math.min(b,1-b)*x*100,T=Math.min(o,1-o)*.08*100,E=w+T,D=Math.min(w,T,E*.75-(C(1)>.6?.9:.1))+i*.75+(n-.5)*.3,O=d(.32,.85,D),k=d(.4,.7,p(e,t,9,2)),A=d(.66,.82,p(e,t,22,5))*d(1.8,.7,D)*(1-k),j=C(2)<.09?d(.42,.52,p(e,t,24,9))*d(.8,1.6,D):0,M=(C(3)-.5)*(b-.5)*.5+(C(4)-.5)*(o-.5)*.5,N=h(e,t,74,.16,20),P=1.1+C(5)*.35+M+(n-.5)*.16+(p(e,t,30,6)-.5)*.22-N*.22-j*(.5+n*.35),F=.5-k*.55+(r-.5)*.3+(p(e,t,60,8)-.5)*.3,I=F+(P-F)*O+A*.16,L=g[Math.floor(C(6)*g.length)],R=y&&C(7)<.3?.4:0,z=m(e,t,64,32,1)-.5,B=L.map(e=>e*(.9+C(8)*.2+(n-.5)*.2+(r-.5)*.12+z*.08-N*.18));B=f(B,[.4,.38,.41],R),B=f(B,[.86,.66,.53],j*.6);let V=.64+(r-.5)*.24-k*.12;B=f([V,V*.965,V*.88],B,Math.max(0,O-A*.7));let H=d(.6,.82,p(e,t,6,4))*(.4+r*.6)*.24;return{h:I,rgb:f(B,[.86,.85,.81],H),shine:10+R*40}},stone:v,"fort-stone":function(e,t){let{h:n,rgb:r,shine:i}=v(e,t),a=(r[0]+r[1]+r[2])/3;return{h:n,rgb:f(r.map(e=>e*.88),[a*.88,a*.865,a*.835],.6),shine:i}},"fort-concrete":function(e,t){let n=p(e,t,128),r=p(e,t,256,3),i=p(e,t,8,1),o=u(Math.floor(t*9),9),c=l(t*9),g=l(e+s(o,4)+1),_=o*2+ +(g>.5+s(o,6)*.3),v=Math.min(Math.abs(g-(.5+s(o,6)*.3)),g,1-g)*1.6*100,S=Math.min(c,1-c)*(1.6/9)*100+(p(e,t,30,2)-.5)*.5,C=e=>s(_+5,7,e),w=l(g*2+C(1))-.5,T=c-.3-C(2)*.4,E=C(3)>.45?Math.exp(-(w*w*160+T*T*26)):0,D=c*9+(p(e,t,6,3)-.5)*2.4+E*3,O=Math.abs(l(D)-.5)*2*.7+a(e*12,t*190,12,190)*.3,k=d(.84,.88,p(e,t,11,5)*.7+p(e,t,34,6)*.3),A=y.at(e+(n-.5)*.006,t+(r-.5)*.006),j=d(.05,.4,A.edge),M=x[A.id],N=Math.max(h(e,t,46,.12,40),h(e,t,23,.02,50))*(1-k),P=d(.42,.12,Math.min(S,v*1.2))*(.25+.75*d(.35,.6,p(e,t,16,8))),F=1.4+C(4)*.5+(c-.5)*(C(5)-.5)*.5+O*.26+P*.5-N*.7+(n-.5)*.12,I=F+(.35+j*(.25+M*.75)+(r-.5)*.2-F)*k,L=d(.52,.74,m(e,t,32,4,5)*.6+m(e,t,64,16,2)*.4)*d(.25,.7,i),R=d(.66,.8,m(e,t,24,3,8))*.5,z=.725+(C(6)-.5)*.09+(n-.5)*.09+(r-.5)*.08+(i-.5)*.12+(O-.5)*.09-N*.2;z+=(.52+b[A.id]*.32*j-z)*k*.85,z*=1-L*.11;let B=b[A.id]*k*j*.06;return{h:I,rgb:f([z*(1+B),z*.976,z*(.94-B)],[.9,.89,.85],R*.35),shine:12+L*26}}},j={brick:1,stone:1,"fort-concrete":1,"fort-stone":1,slate:1.7,tiles:1.7};function r(e,t=512){let n=new Uint8Array(t*t*4),r=new Uint8Array(n.length),a=new Float32Array(t*t),o=512/t;for(let i=0;i<t;i++)for(let s=0;s<t;s++){let c=A[e],l=c?c(s/t,i/t):k(e,s*o,i*o,s/t,i/t),u=(i*t+s)*4;n[u]=Math.max(0,Math.min(255,Math.round(l.rgb[0]*255))),n[u+1]=Math.max(0,Math.min(255,Math.round(l.rgb[1]*255))),n[u+2]=Math.max(0,Math.min(255,Math.round(l.rgb[2]*255))),n[u+3]=255,a[i*t+s]=l.h;let d=Math.max(0,Math.min(255,Math.round(l.shine)));r[u]=r[u+1]=r[u+2]=d,r[u+3]=255}let s=j[e];if(s){let e=e=>M(a,t,Math.max(1,Math.round(e/o))),r=e(2),i=e(7);for(let e=0;e<a.length;e++){let t=(r[e]*.5+i[e]*.4)*s,a=1+(t<0?1.3*t/(1-t):.4*t/(1+t));for(let t=0;t<3;t++)n[e*4+t]=Math.min(255,Math.round(n[e*4+t]*a))}}return{diffuse:n,normal:i(a,t,(e in A?.55:s?1.5:.8)*(t/256)),gloss:r}}function N(e=128){let t=(t,n)=>a(t*12/e,n*12/e,12)*.65+a((t+n)*6/e,(n-t)*6/e,6)*.35,n=new Uint8Array(e*e*4);for(let r=0;r<e;r++)for(let i=0;i<e;i++){let a=t(i-1,r)-t(i+1,r),o=t(i,r-1)-t(i,r+1),s=Math.hypot(a,o,1);n.set([128+127*a/s,128+127*o/s,128+127/s,255],(r*e+i)*4)}return n}var P=e=>e-Math.floor(e),F=(e,t,n)=>P(Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453),I=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},L=e=>{let t=Float32Array.from({length:e*e},(t,n)=>F(n%e,Math.floor(n/e),e));return(n,r)=>{let i=Math.floor(n),a=Math.floor(r),o=n-i,s=r-a,c=o*o*(3-2*o),l=s*s*(3-2*s),u=(i%e+e)%e,d=u+1===e?0:u+1,f=(a%e+e)%e*e,p=f+e===e*e?0:f+e;return(t[f+u]*(1-c)+t[f+d]*c)*(1-l)+(t[p+u]*(1-c)+t[p+d]*c)*l}},R=1024;function z(e=R){return c(B(e))}function*B(e=R){let t=new Uint8Array(e*e*4),n=new Float32Array(e*e),r=new Float32Array(e*e),a=new Float32Array(e*e),o=new Uint8Array(e*e),s=Array.from({length:34},(e,t)=>{let n=t<5,r=Math.floor(t/6);return{x:P(F(n?t:r+60,3,97)+(n?0:(F(t,4,97)-.5)*.09)),top:P(F(n?t:r+60,5,97)+(n?0:F(t,6,97)*.04)),length:n?.12+F(t,7,97)*.16:.03+F(t,7,97)*.1,sway:.004+F(t,9,97)*.012,width:n?.0022+F(t,11,97)*.0018:8e-4+F(t,11,97)*6e-4,lean:(F(t,13,97)-.5)*.7}}),c=L(4),l=L(8),u=L(24),d=L(64),f=L(256),p=Float32Array.from({length:8191},(e,t)=>F(t*1.31,t*.73,4096)),m=S(7,1),h=S(27,2,1.2),g=S(76,3,1.1),[_,v,y]=[0,1,2].map(m.own),[b,x,C,w]=[0,1,2,3].map(h.own),[T,E,D,O]=[0,1,2,3].map(g.own),k=Float64Array.from({length:5},(e,t)=>(F(t,1,5)-.5)*.2);for(let t=0;t<e;t++){t%8==0&&(yield);let i=s.filter(n=>P(n.top-t/e+1)<=n.length);for(let s=0;s<e;s++){let S=s/e,A=t/e,j=t*e+s,M=c(S*4,A*4),N=l(S*8,A*8),L=l(S*8+3,A*8+1),R=u(S*24+5,A*24),z=d(S*64+11,A*64),B=(f(S*256,A*256)+p[(s*7+t*131)%p.length])*.5,V=S+(R-.5)*.024+(z-.5)*.009,H=A+(u(S*24,A*24+9)-.5)*.016+(d(S*64,A*64+7)-.5)*.008,U=(A+(M-.5)*.13+(N-.5)*.05+(R-.5)*.014)*5,W=Math.floor(U),G=U-W,K=k[(W%5+5)%5],ee=k[((W+1)%5+5)%5],te=I(.35,.65,L),q=I(0,.8,G)*(1-I(.93,.985,G))*te*6,J=.72+K+(ee-K)*I(.8,1,G)+(N-.5)*.12+(R-.5)*.08,Y=0,ne=I(.585,.68,c(S*4+2,A*4+1)*.6+N*.4),X=1-ne,Z=m.at(V,H);q+=((_[Z.id]-.5)*Z.dx+(v[Z.id]-.5)*Z.dy)*4*X*I(0,.3,Z.edge)+y[Z.id]*3*I(0,.35,Z.edge)*X;let re=I(.03+R*.04,0,Z.edge)*I(.6,.8,l(S*8+5,A*8+6))*X;q-=re*2.2,J-=re*.2;let ie=I(.3,.55,M*.45+L*.55)*X,Q=h.at(V,H),ae=w[Q.id]<.03?I(.12,.2,Q.edge):0;if(ae>0)q+=(1.7+(b[Q.id]-.5)*Q.dx*5+(x[Q.id]-.5)*Q.dy*5)*ae,J+=(.5+C[Q.id]*.18+(z-.5)*.16-J)*ae,Y=ae;else{let e=I(.5,.95,C[Q.id]),t=w[Q.id]<.03?I(.03,.12,Q.edge):0;q+=(((b[Q.id]-.5)*Q.dx+(x[Q.id]-.5)*Q.dy)*2.5*e+Math.sqrt(Math.min(.6,Q.edge))*10*e)*(.2+.8*ie)*(.25+.75*X)-t*.8,J+=e*.04*ie-t*.12}let $=g.at(V+(z-.5)*.004,H),oe=O[$.id]<.022&&ae===0?I(.1,.24,$.edge):0,se=I(.34,.6,l(S*8+1,A*8+4)*.6+R*.4)*X*(1-ae);if(oe>0?(q+=(.9+D[$.id]*.4)*oe,J+=(.52+D[$.id]*.22-J)*oe,Y=Math.max(Y,oe)):(q+=(((T[$.id]-.5)*$.dx+(E[$.id]-.5)*$.dy)*1.2+Math.sqrt(Math.min(.6,$.edge))*(.3+I(.45,1,D[$.id])*4.6))*(.35+.65*se),J+=(D[$.id]-.5)*.08*se),ne>.01){let e=A*7+(M-.5)*.8,t=Math.floor(e),n=S*15+F((t%7+7)%7,21,7)*15+(N-.5)*.8+(R-.5)*.12+P(e)*.35,r=n-Math.floor(n),i=I(.1,0,P(e)),a=(r-.5)**2*4,o=I(.07,0,Math.min(r,1-r)),s=.25+.75*I(.35,.7,u(S*24+2,A*24+3)*.5+L*.5),c=f(n*9,A*9)-.5;q+=ne*(a*2+i*1.6+r*2.2*I(1,.86,r)+c*.5)*s,J+=ne*(.05+c*.1-(o*.05+i*.05)*s)}let ce=0,le=0;for(let e of i){let t=e.top-A;t<0&&(t+=1);let n=P(S-e.x+.5)-.5;if(n>.12||n<-.12)continue;let r=t/e.length,i=Math.sin(t*60+e.x*90)*e.sway*r+e.lean*t+(R-.5)*.008,a=e.width*(1-r*.7),o=Math.abs(n-i);o>a*2.2||(ce=Math.max(ce,I(a,a*.4,o)),le=Math.max(le,I(a*2.2,a,o)))}q+=ce*1.3+B*.55+(z-.5)*1.3+(d(S*128,A*128)-.5)*.9*(1-Y);let ue=I(.55,.8,d(S*64+R*1.2,A*4)*.6+u(S*24+7,A*4)*.4);q-=ue*.7,J+=ue*.05+(B-.5)*.17-(le-ce)*.14,J+=(.44-J)*ce*.8,n[j]=q,r[j]=J,a[j]=Y*(1-ce),o[j]=12+(1-N)*16+Y*34+ne*26+ce*12}}yield;let A=e/1024,j=M(n,e,Math.max(1,Math.round(3*A)));yield;let N=M(n,e,Math.max(1,Math.round(11*A)));yield;let z=M(n,e,Math.max(1,Math.round(34*A)));yield;for(let e=0;e<r.length;e++){let n=j[e]*.075+N[e]*.07+z[e]*.05,i=Math.max(.12,Math.min(1,r[e]*(1+(n<0?1.25*n/(1-n*1.1):.55*n/(1+n*1.6)))+.035)),o=a[e],s=e*4;t[s]=i*(255-o*13),t[s+1]=i*(235-o*3),t[s+2]=i*(202+o*16),t[s+3]=255}return{diffuse:t,normal:i(n,e,.95*A,o)}}function V(e){return e===`chalk`?`chalk`:e===`mud`?`mud`:e===`sand`?`sand`:`soil`}var H={sprayReach:1.2,scorchDark:.3,sprayDark:{soil:.2,mud:.38,chalk:0,sand:0},sprayCover:{soil:.8,mud:.9,chalk:1,sand:.85},freshSlots:8,freshSeconds:60,minRadius:.8},U=(e,t,n)=>{let r=Math.max(0,Math.min(1,(n-e)/(t-e)));return r*r*(3-2*r)},W=64,G=new WeakMap;function K(e){return Math.max(H.minRadius,e.shape?.reach??e.radius)*(1+H.sprayReach)+.5}var ee={spray:0,scorch:0};function te(e,t,n){let r=function(e){let t=G.get(e);if(t)return t;let n=Math.max(H.minRadius,e.radius),r=e.shape,i=new Float32Array(W),a=new Float32Array(W),o=e.id*2.399%(Math.PI*2);for(let e=0;e<W;e++){let t=e/W*Math.PI*2-Math.PI;i[e]=r?1+r.roughness*(Math.sin(t*3+r.phase)+.6*Math.sin(t*5-r.phase*.7)):1,a[e]=Math.max(0,Math.min(1,.5+.32*Math.sin(t*7+o)+.22*Math.sin(t*11-o*1.7)+.12*Math.sin(t*3+o*.6)))}let s=K(e);return t=r?{cos:Math.cos(r.rotation),sin:Math.sin(r.rotation),rx:r.radiusX,rz:r.radiusZ,ox:r.offsetX,oz:r.offsetZ,rim:i,streak:a,reach2:s*s}:{cos:1,sin:0,rx:n,rz:n,ox:0,oz:0,rim:i,streak:a,reach2:s*s},G.set(e,t),t}(e),i=t-e.x,a=n-e.z;if(i*i+a*a>r.reach2)return ee;let o=i-r.ox,s=a-r.oz,c=(o*r.cos+s*r.sin)/r.rx,l=(-o*r.sin+s*r.cos)/r.rz,u=Math.min(63,Math.floor((Math.atan2(l,c)+Math.PI)/(Math.PI*2)*W)),d=Math.hypot(c,l)/r.rim[u],f=1+H.sprayReach;if(d>=f)return ee;let p=r.streak[u],m=1.05+(f-1.05)*(.35+.65*p);return{spray:U(.82,1,d)*(1-U(1,m,d))*(.6+.4*p),scorch:1-U(.75,1.12,d)}}var q=class{byPatch=new Map;seen=new Set;add(e){if(this.seen.has(e.id))return[];this.seen.add(e.id);let t=function(e){let t=K(e),n=[];for(let r=Math.floor((e.x-t)/8);r<=Math.floor((e.x+t)/8);r++)for(let i=Math.floor((e.z-t)/8);i<=Math.floor((e.z+t)/8);i++)n.push(`${r},${i}`);return n}(e);for(let n of t){let t=this.byPatch.get(n);t||this.byPatch.set(n,t=[]),t.push(e)}return t}near(e){return this.byPatch.get(e)}clear(){this.byPatch.clear(),this.seen.clear()}};function J(e,t,n,r,i){if(!n?.length)return t;let a=Float32Array.from(t),o=H.sprayDark[r],s=H.sprayCover[r],c=e.length/3,l=n.map(e=>({c:e,reach:K(e)})),u=new Map;for(let t=0;t<c;t++){let n=e[t*3],c=e[t*3+2],d=Math.round(n*64)*1048576+Math.round(c*64),f=u.get(d);if(f===void 0){let e=0,t=0;for(let{c:r,reach:i}of l){if(Math.abs(n-r.x)>i||Math.abs(c-r.z)>i)continue;let a=te(r,n,c);a.spray>e&&(e=a.spray),a.scorch>t&&(t=a.scorch)}f=Math.round(e*1e3)*1024+Math.round(t*1e3),u.set(d,f)}if(!f)continue;let p=Math.floor(f/1024)/1e3,m=f%1024/1e3;if(p<=.001&&m<=.001)continue;let h=t*4,g=(1-H.scorchDark*m)*(1-o*p);if(a[h]*=g,a[h+1]*=g,a[h+2]*=g,!i)continue;let _=a[h+3];r===`chalk`?a[h+3]=Math.max(_,Math.min(2,p*3*s)):a[h+3]=Math.max(_,Math.min(1,p*s))}return a}function Y(e,t,n,r=new Float32Array(H.freshSlots*4)){return r.fill(0),e.map(e=>({...e,age:t-e.bornAt})).filter(e=>e.age>=0&&e.age<H.freshSeconds).sort((e,t)=>Math.hypot(e.crater.x-n.x,e.crater.z-n.z)-Math.hypot(t.crater.x-n.x,t.crater.z-n.z)).slice(0,H.freshSlots).forEach((e,t)=>{let n=e.age/H.freshSeconds;r[t*4]=e.crater.x,r[t*4+1]=e.crater.z,r[t*4+2]=Math.max(H.minRadius,e.crater.shape?.reach??e.crater.radius)*1.15,r[t*4+3]=1-n*n*(3-2*n)}),r}var ne=`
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
`,X=(e,t,n)=>(e=>e-Math.floor(e))(Math.sin((e%n+n)%n*127.1+(t%n+n)%n*311.7)*43758.5453);function Z(e=512,t=!1){return c(re(e,t))}function*re(e=512,t=!1){let n=new Uint8Array(e*e*4),r=new Uint8Array(n.length),o=new Uint8Array(e*e),s=Float64Array.from({length:324},(e,t)=>X(t%18,Math.floor(t/18),18)),c=Float64Array.from({length:324},(e,t)=>X(t%18+39,Math.floor(t/18)+17,18)),l=new Float32Array(e*e);for(let i=0;i<e;i++)for(let u=0;u<e;u++){u===0&&i%16==0&&(yield);let d=u/e,f=i/e,p=d*18+(a(d*8,f*8,8)-.5)*1.2,m=f*18+(a(d*8+3,f*8+7,8)-.5)*1.2,h=9,g=9;for(let e=-1;e<=1;e++)for(let t=-1;t<=1;t++){let n=Math.floor(p)+t,r=Math.floor(m)+e,i=(r+18)%18*18+(n+18)%18,a=p-n-s[i],o=m-r-c[i],l=Math.sqrt(a*a+o*o);l<h?(g=h,h=l):g=Math.min(g,l)}let _=Math.max(0,1-(g-h)/.1)*Math.max(0,(a(d*8+3,f*8,8)-.35)/.65),v=a(d*128,f*128,128),y=a(d*8,f*8,8),b=Math.max(0,(a(d*64+11,f*64,64)-.72)/.28),x=Math.max(0,1-h/.68),S=Math.min(.98,.45+y*.3+x*x*.16+v*.16-_*.12+b*.2),C=(i*e+u)*4;if(t){let e=Math.abs(Math.sin(f*Math.PI*8+y*.8)),t=e<.1&&b>.1||b>.8,r=Math.min(1,.86+y*.06+v*.06-_*.06-(e<.05&&y>.45?.06:0));n[C]=(t?.3:r)*255,n[C+1]=t?76.5:r*250,n[C+2]=t?.32*255:r*236}else n[C]=S*255,n[C+1]=S*235,n[C+2]=S*202;n[C+3]=255,l[i*e+u]=x*x*.55-_*.08+v*.14+b*.4;let w=15+(1-y)*24+_*28;r[C]=r[C+1]=r[C+2]=o[i*e+u]=w,r[C+3]=255}return{diffuse:n,normal:i(l,e,3,o),gloss:r}}var ie=`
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
${ne}${e}
uniform vec3 material_diffuse;
uniform sampler2D chalkDiffuse;
uniform float chalkLine;
// Multiplies exposed soil on steep faces: Gallipoli's gully sides and trench
// walls are pale yellow clay and sandstone under the scrub. White elsewhere.
uniform vec3 cutTint;
uniform vec4 freshCraters[${H.freshSlots}];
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
  for (int i = 0; i < ${H.freshSlots}; i++) {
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
`,Q=`
uniform float material_gloss;
void getGlossiness() {
  float oldGloss = texture2DBias({STD_GLOSS_TEXTURE_NAME}, {STD_GLOSS_TEXTURE_UV}, {STD_TEXTURE_BIAS}).r;
  float exposed = max(clamp(vVertexColor.a, 0.0, 1.0), smoothstep(0.35, 0.8, 1.0 - abs(dVertexNormalW.y)));
  dGlossiness = material_gloss * mix(oldGloss, earthGlossiness, exposed) + 0.0000001;
}
`,ae=`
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
`,$=e=>e===`low`?[18,26]:[30,42];export{r as _,Z as a,t as b,q as c,Y as d,J as f,n as g,R as h,ae as i,H as l,B as m,ie as n,re as o,z as p,Q as r,ne as s,$ as t,V as u,N as v,s as y};