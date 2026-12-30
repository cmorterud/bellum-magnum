import{o as e}from"./battlefield-look-6x_cELOp.js";var t=1.6,n=e=>e-Math.floor(e),r=(e,t,n)=>{let r=Math.imul(e,374761393)+Math.imul(t,668265263)+Math.imul(n,0x4bf19f61)|0;return(((r=Math.imul(r^r>>>13,0x4bf19f61))^r>>>16)>>>0)/4294967296},i=e=>e*e*(3-2*e),a=e=>Math.max(0,Math.min(1,e)),o=(e,t,n)=>i(a((e-t)/(n-t)));function s(e,t,n,a,o){let s=e*n,c=t*a,l=Math.floor(s),u=Math.floor(c),d=i(s-l),f=i(c-u),p=(l%n+n)%n,m=(u%a+a)%a,h=(p+1)%n,g=(m+1)%a,_=r(p,m,o),v=r(h,m,o),y=r(p,g,o),b=r(h,g,o);return _+(v-_)*d+(y-_)*f+(_-v-y+b)*d*f}function c(e,t,n,r,i,a=4){let o=0,c=.5,l=0;for(let u=0;u<a;u++)o+=s(e,t,n,r,i+u*13)*c,l+=c,c*=.5,n*=2,r*=2;return o/l}function l(e,t){let r=.5+(c(e,t,5,5,1)-.5)*.45+(c(e,t,64,64,2,2)-.5)*.12,i=o(c(e,t,4,4,3,3),.5,.72),l=c(e,t,22,22,4,3),u=o(l,.66-i*.1,.74-i*.1)*(.25+i*.75),d=o(l,.7-i*.08,.8-i*.08)*i,f=a(1-Math.abs(n(e*3+t*7+c(e,t,3,3,5,2)*.4)-.5)/.006)*o(s(e,t,5,3,6),.8,.9),p=o(c(e,t,24,24,7,2),.73,.8)*.7,m=a(Math.max(p,d*.8)),h=o(c(e,t,70,3,8,2),.45,.75),g=o(c(e,t,6,4,9,3),.66,.84)*.6,_=-Math.max(u,f*.7)*.8+(c(e,t,64,64,2,2)-.5)*.15-m*.15;return{shade:a(r),chip:a(Math.max(u*.65+d*.35,f*.75)),rust:m,streak:h,oil:g,height:_}}function u(t=512){let n=new Uint8Array(t*t*4),r=new Float32Array(t*t),i=new Float32Array(t*t),o=new Float32Array(t*t);for(let e=0;e<t;e++)for(let a=0;a<t;a++){let s=l(a/t,e/t),c=e*t+a;r[c]=s.height,n[c*4]=Math.round(s.shade*255),n[c*4+1]=Math.round(s.chip*255),i[c]=s.rust,o[c]=s.streak,n[c*4+3]=Math.round((1-s.oil)*255)}let s=Math.exp(-1/(t*.09));for(let e=0;e<t;e++){let r=0;for(let c=0;c<2;c++)for(let l=t-1;l>=0;l--){let u=l*t+e;r=Math.max(i[u],r*s),c&&(n[u*4+2]=Math.round(a(Math.max(i[u],r*o[u]))*255))}}return{detail:n,normal:e(r,t,1.6*t/512,void 0,!0)}}function d(e,n){let r=[];for(let i=0;i<e.length;i+=3){let[a,o,s]=[e[i],e[i+1],e[i+2]],[c,l,u]=[Math.abs(n[i]),Math.abs(n[i+1]),Math.abs(n[i+2])];l>=c&&l>=u?r.push(a/t+.37,s/t):c>=u?r.push(s/t+.61,o/t):r.push(a/t,o/t+.19)}return r}var f=`
  #if defined(STD_DIFFUSE_TEXTURE) && defined(STD_DIFFUSEDETAIL_TEXTURE)
    // The atlas's small metal tiles stretch across whole plates: on metal
    // (tiles 4 and 6 of the 4 x 2 atlas) its pattern is flattened to its own
    // local mean, so the plate below carries the wear.
    vec2 atlasTile = floor({STD_DIFFUSE_TEXTURE_UV} * vec2(4.0, 2.0));
    if (atlasTile.y > 0.5 && (atlasTile.x < 0.5 || abs(atlasTile.x - 2.0) < 0.5)) {
      vec3 atlasMean = {STD_DIFFUSE_TEXTURE_DECODE}(texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_UV}, 7.0)).rgb;
      dAlbedo *= mix(albedoTexture, atlasMean, 0.85) / max(albedoTexture, vec3(0.02));
    }
  #endif
  #ifdef STD_DIFFUSEDETAIL_TEXTURE
    vec4 plate = texture2DBias({STD_DIFFUSEDETAIL_TEXTURE_NAME}, {STD_DIFFUSEDETAIL_TEXTURE_UV}, {STD_TEXTURE_BIAS});
    dAlbedo *= 0.72 + plate.r * 0.56;
    float primer = smoothstep(0.2, 0.45, plate.g) * vehicleWear.x;
    float bare = smoothstep(0.55, 0.85, plate.g) * vehicleWear.x;
    dAlbedo *= mix(vec3(1.0), vec3(0.5, 0.3, 0.22), primer);
    dAlbedo *= mix(vec3(1.0), vec3(0.42, 0.42, 0.44), bare);
    dAlbedo *= mix(vec3(1.0), vec3(0.62, 0.32, 0.16), plate.b * vehicleWear.y);
    dAlbedo *= 0.55 + 0.45 * plate.a;
  #endif
`;function p(e){let t=e.indexOf(`  dAlbedo = mix(dAlbedo, wearSoil`);if(t<0)throw Error(`model wear chunk changed: no soil line to lay the plate before`);return`uniform vec2 vehicleWear;
${e.slice(0,t)}${f}${e.slice(t)}`}export{d as n,p as r,u as t};