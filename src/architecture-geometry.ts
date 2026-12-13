import type { Box } from "./map";
import type { SurfaceKind } from "./battlefield-look";
import type { ArchitecturalTexture } from "./architecture-surfaces";
import { holeChord } from "./wall-hole-shape";

export type ArchitectureSurface = Exclude<SurfaceKind,"mud"|"bark"> | ArchitecturalTexture;
type Point = [number,number,number];
export type ArchitecturePiece = { name:string; at:Point; size:Point; tint:string; surface:ArchitectureSurface; rotation?:number; chipped?:boolean; shape?:"bell"|"cylinder"; topSlope?:number };
export type ArchitectureMesh = {surface:ArchitectureSurface;positions:number[];normals:number[];uvs:number[];colors:number[];indices:number[]};
export const architecturePalette = (id:string) => ({
  manor:{wall:"#c6b58f",trim:"#afa28a",wood:"#544b3c",roof:"#647575",roofSurface:"slate"},
  school:{wall:"#bac0a7",trim:"#a99c83",wood:"#526257",roof:"#8a6954",roofSurface:"tiles"},
  inn:{wall:"#c7aa83",trim:"#9c8969",wood:"#4c392d",roof:"#906b4e",roofSurface:"tiles"},
  farm:{wall:"#c6c1a7",trim:"#a89a81",wood:"#68705a",roof:"#8e7560",roofSurface:"tiles"},
  hall:{wall:"#d9d3bf",trim:"#b3ada0",wood:"#4c5b59",roof:"#727e80",roofSurface:"slate"},
  stable:{wall:"#b9ae92",trim:"#8d8066",wood:"#6f5840",roof:"#806c58",roofSurface:"tiles"},
  bakery:{wall:"#d4c5a7",trim:"#a9947a",wood:"#6c5340",roof:"#8d6c55",roofSurface:"tiles"},
  smithy:{wall:"#b5b09e",trim:"#898371",wood:"#4e4b3e",roof:"#6e7573",roofSurface:"slate"},
  cottage:{wall:"#d1c8b1",trim:"#a89a83",wood:"#687264",roof:"#8a6e59",roofSurface:"tiles"},
  townhouse:{wall:"#cbb596",trim:"#a3927a",wood:"#4f4538",roof:"#6a7272",roofSurface:"slate"},
  tenement:{wall:"#d2c9b2",trim:"#ad9f88",wood:"#4a514c",roof:"#5f6a6c",roofSurface:"slate"},
  // Vermandois (St Quentin) villages: red brick on a chalk-block plinth, or
  // limewashed chalk and cob, under pantiles. Dressings are white chalk stone.
  "picardy-brick":{wall:"#a58e84",trim:"#d3cdbb",wood:"#4f4335",roof:"#8d5f4a",roofSurface:"tiles",wallSurface:"brick"},
  "picardy-brick-dark":{wall:"#8f7a72",trim:"#c9c2ae",wood:"#4a3f33",roof:"#7e5747",roofSurface:"tiles",wallSurface:"brick"},
  // Flanders (Frezenberg, Beck House): dark red brick under red pantiles,
  // darker and redder than the Vermandois villages.
  "flanders-brick":{wall:"#8e5e4e",trim:"#b8ad96",wood:"#47382c",roof:"#7b4a3a",roofSurface:"tiles",wallSurface:"brick"},
  "flanders-brick-dark":{wall:"#7a5244",trim:"#ab9f88",wood:"#3f3228",roof:"#6e4335",roofSurface:"tiles",wallSurface:"brick"},
  // Hainaut (Nimy, Mons): red brick terraces under blue slate.
  "hainaut-brick":{wall:"#8d5a49",trim:"#c4baa3",wood:"#3e4a44",roof:"#5a6266",roofSurface:"slate",wallSurface:"brick"},
  "hainaut-brick-dark":{wall:"#764a3d",trim:"#b8ad96",wood:"#4a3a2e",roof:"#545b5f",roofSurface:"slate",wallSurface:"brick"},
  // Riveted girders of the railway bridge, painted iron grey.
  "iron-girder":{wall:"#3c403e",trim:"#2f3331",wood:"#2f3331",roof:"#3c403e",roofSurface:"slate",wallSurface:"iron"},
  "picardy-chalk":{wall:"#d8d2c1",trim:"#c4bba5",wood:"#5a4e3d",roof:"#8a6550",roofSurface:"tiles"},
} as Record<string,{wall:string;trim:string;wood:string;roof:string;roofSurface:"slate"|"tiles";wallSurface?:"brick"|"iron"}>)[id] ??
  {wall:"#cdc4ae",trim:"#aa9b83",wood:"#625b45",roof:"#807363",roofSurface:"tiles" as const};
// Rendered floorboards stand this far above the walkable surface.
export const floorboardLift=.006;
const variant=(id:string)=>[...id].reduce((s,c)=>(Math.imul(s,31)+c.charCodeAt(0))>>>0,17)%4;
// A fuller hash of an id than `variant`, for picking a ruin's clutter.
export const dressing=(id:string)=>[...id].reduce((s,c)=>Math.imul(s^c.charCodeAt(0),16777619)>>>0,2166136261);
// Faded French wallpapers of before the war: ground and stripe.
const wallpapers=[["#b9a988","#9d8a68"],["#a7ad93","#8a9178"],["#c2ab95","#a3897a"],["#a3a6a2","#878b86"],["#c4b48c","#a38f63"],["#b59b8d","#957b70"]];
const letters:Record<string,string[]>={
 "0":["111","101","101","101","111"],"1":["010","110","010","010","111"],"2":["110","001","010","100","111"],"3":["110","001","110","001","110"],
 "4":["101","101","111","001","001"],"5":["111","100","110","001","110"],"6":["011","100","111","101","111"],"7":["111","001","010","010","010"],
 "8":["111","101","111","101","111"],"9":["111","101","111","001","110"],".":["000","000","000","000","010"],"&":["010","101","010","101","011"],
 H:["101","101","111","101","101"],J:["001","001","001","101","010"],K:["101","101","110","101","101"],P:["110","101","110","100","100"],
 Q:["010","101","101","111","011"],V:["101","101","101","101","010"],W:["101","101","111","111","101"],X:["101","101","010","101","101"],Y:["101","101","010","010","010"],Z:["111","001","010","100","111"],
 A:["010","101","111","101","101"],B:["110","101","110","101","110"],C:["011","100","100","100","011"],D:["110","101","101","101","110"],
 E:["111","100","110","100","111"],F:["111","100","110","100","100"],G:["011","100","101","101","011"],I:["111","010","010","010","111"],
 L:["100","100","100","100","111"],M:["101","111","111","101","101"],N:["101","111","111","111","101"],O:["010","101","101","101","010"],
 R:["110","101","110","101","101"],S:["011","100","010","001","110"],T:["111","010","010","010","010"],U:["101","101","101","101","111"],
};

// These pieces merge by material into a handful of meshes per structural
// object. They add no colliders, per-frame work or independently alive debris.
export function architecturePieces(b:Box,stage:number):ArchitecturePiece[] {
  const pieces:ArchitecturePiece[]=[],{w,h,d}=b,a=b.architecture,p=architecturePalette(a?.style??a?.building??""),seed=variant(b.id??"");
  const add=(name:string,x:number,y:number,z:number,sx:number,sy:number,sz:number,tint:string,surface:ArchitectureSurface="wood",rotation=0,chipped=false)=>{
    if(Math.min(sx,sy,sz)<=0)return;
    pieces.push({name,at:[x,y-h/2,z],size:[sx,sy,sz],tint,surface,rotation,chipped});
  };
  if(!a && b.rubbleStyle) {
    // A house's rubble (src/kit-ruin.ts): its own brick, plaster and roof
    // tile in a lumpy heap that rises to the middle, inside the collision envelope.
    const s=architecturePalette(b.rubbleStyle),brick=s.wallSurface==="brick";
    let r=dressing(b.id??"")||1;
    const rand=()=>(r=Math.imul(r,1664525)+1013904223>>>0)/4294967296;
    const dust=brick?"#7f6153":"#9e9684",mortar=brick?"#9d907c":"#b0a895";
    add("rubble base",0,h*.12,0,w*.96,h*.24,d*.94,dust,"plaster",0,true);
    for(let k=0;k<14;k++) {
      const t=Math.sqrt(rand()),angle=rand()*Math.PI*2,x=Math.cos(angle)*t*w*.4,z=Math.sin(angle)*t*d*.4;
      const sx=.22+rand()*.4,sz=.2+rand()*.35,sy=Math.min(h*.5,.1+rand()*.24),cap=h*(1-t*.7);
      const y=Math.max(sy/2,Math.min(cap-sy/2,h*.2+(1-t)*h*.55));
      const small=sx<.34,tint=k%3===0?mortar:k%3===1?dust:brick?s.wall:"#c3bba6";
      add(small&&brick?"broken brickwork":"masonry lump",x,y,z,sx,sy,sz,tint,small&&brick?"brick":"plaster",(rand()-.5)*.7,true);
    }
    for(let k=0;k<6;k++) {
      const x=(rand()-.5)*w*.8,z=(rand()-.5)*d*.8,t=Math.hypot(x/w,z/d)*2;
      add(brick?"loose brick":"chalk block",x,Math.max(.04,h*(1-t*.7)*.75),z,.26,.08,.13,brick?"#9c6a52":"#bdb5a0",brick?"brick":"plaster",(rand()-.5)*.6,true);
    }
    for(let k=0;k<3;k++)add("broken roof tiles",(rand()-.5)*w*.6,h*(.4+k*.15),(rand()-.5)*d*.6,.32,.025,.24,s.roof,s.roofSurface,(rand()-.5)*.6,true);
    add("fallen plaster slab",(rand()-.5)*w*.4,h*.45,(rand()-.5)*d*.4,.46,.045,.36,"#bfb6a1","plaster",(rand()-.5)*.5,true);
    const tilt=Math.min(.35,Math.asin(Math.min(1,h*.35/(w*.45))));
    add("splintered roof beam",(rand()-.5)*w*.15,h*.55,(rand()-.5)*d*.3,w*.9,.12,.12,"#5d4631","wood",rand()<.5?tilt:-tilt,true);
    return pieces;
  }
  if(!a) {
    // Low, stable rubble envelopes with irregular stones, broken brick and
    // one splintered beam, instead of a solid gray cube and rectangular cap.
    for(let i=0;i<8;i++) {
      const x=((i%3)-1)*w*.24,z=(Math.floor(i/3)-1)*d*.24;
      const sy=h*(i<3?.65:.35),sx=w*(i<3?.56:.28),sz=d*(i<3?.58:.28);
      add(i%3?"broken masonry":"plaster fragment",x,sy/2+(i<3?0:h*.52),z,sx,sy,sz,
        i%3?"#a38c72":"#c5b89e",i%3?"stone":"plaster",(i+seed)%2?.1:-.12,true);
    }
    add("splintered joist",0,h*.76,0,w*.78,.08,d*.12,"#69513a","wood",.12,true);
    return pieces;
  }
  if (a.feature === "barricade") {
    for (let i = 0; i < 4; i++)
      add("weathered barricade plank", (i % 2 - .5) * .14, h * (.14 + i * .235), 0,
        w * (1 - .065 * i), h * .205, d * .28, i % 2 ? "#66513d" : "#806650", "wood", (i - 1.5) * .023, true);
    for (const side of [-1, 1])
      add("barricade upright", side * w * .3, h * .49, d * .21, .16, h * .96, .18, "#66503b", "wood", side * .055, true);
    return pieces;
  }
  const wall=a.part==="wall",alongX=w>d;
  const holes=wall?a.holes??[]:[];
  // A blast's ragged hole (src/wall-holes.ts): what's left of a run along
  // the wall at heights v0..v1, as [from, to] spans; null where no hole reaches.
  const spared=(u0:number,u1:number,v0:number,v1:number)=>{
    const cut:[number,number][]=[];
    for(const hole of holes)for(const v of [v0,(v0+v1)/2,v1]) {
      const c=holeChord(hole,v);if(c)cut.push(c);
    }
    if(!cut.length)return null;
    cut.sort((p,q)=>p[0]-q[0]);
    const out:[number,number][]=[];let at=u0;
    for(const [from,to] of cut){if(from>at)out.push([at,Math.min(from,u1)]);at=Math.max(at,to);if(at>=u1)break;}
    if(at<u1)out.push([at,u1]);
    return out.filter(([p,q])=>q-p>.03);
  };
  const face=(name:string,u:number,y:number,side:number,su:number,sy:number,depth:number,tint:string,surface:ArchitectureSurface="wood",chipped=false)=>{
    const put=(u:number,su:number)=>add(name,alongX?u:side*(w/2+depth/2),y,alongX?side*(d/2+depth/2):u,
      alongX?su:depth,sy,alongX?depth:su,tint,surface,0,chipped);
    if(!holes.length)return put(u,su);
    // Dressing over a hole: a low band (plinth, cornice) keeps the spans either
    // side; anything taller that the hole reaches goes with the brick.
    const spans=spared(u-su/2,u+su/2,y-sy/2,y+sy/2);
    if(!spans)return put(u,su);
    if(sy>.4)return;
    for(const [p,q] of spans)put((p+q)/2,q-p);
  };
  // The wall itself, broken through by its holes: courses of brick about
  // 0.11 m deep, each stopping where the hole's edge crosses it, a little
  // short or long like broken brickwork, solid above and below.
  const panel=(name:string,tint:string,surface:ArchitectureSurface)=>{
    if(!holes.length)return add(name,0,h/2,0,w,h,d,tint,surface);
    const length=alongX?w:d,lo=Math.max(0,Math.min(...holes.map(q=>q.v-q.r*1.25))),hi=Math.min(h,Math.max(...holes.map(q=>q.v+q.r*1.25)));
    const block=(u0:number,u1:number,v0:number,v1:number,label=name)=>{
      const u=(u0+u1)/2,su=u1-u0;
      if(su>.02&&v1-v0>.01)add(label,alongX?u:0,(v0+v1)/2,alongX?0:u,alongX?su:w,v1-v0,alongX?d:su,tint,surface);
    };
    if(lo>=hi)return add(name,0,h/2,0,w,h,d,tint,surface);
    block(-length/2,length/2,0,lo);block(-length/2,length/2,hi,h);
    const courses=Math.max(1,Math.round((hi-lo)/.11)),step=(hi-lo)/courses;
    for(let i=0;i<courses;i++) {
      const v0=lo+i*step,v1=v0+step,spans=spared(-length/2,length/2,v0,v1);
      if(!spans){block(-length/2,length/2,v0,v1);continue;}
      spans.forEach(([p,q],k)=>{
        // Broken ends: each course stops a brick-length short or long at random.
        const jag=(n:number)=>(((holes[0].s>>>((i*5+k*3+n)%23))&7)/7-.5)*.12;
        const from=p<=-length/2+1e-6?p:Math.max(-length/2,p+jag(0)),to=q>=length/2-1e-6?q:Math.min(length/2,q+jag(1));
        block(from,to,v0,v1,"broken brickwork course");
      });
    }
  };
  // The inside of a ruined house's wall: the paper the family hung, what
  // they left on it, and what the soldiers who sheltered there since added.
  const ruinWall=(side:number,length:number)=>{
    const room=dressing(a.building+":"+a.level+":"+Math.floor(b.x/5)+":"+Math.floor(b.z/5)+":"+side),own=dressing((b.id??"")+":"+side);
    const paper=wallpapers[room%wallpapers.length],papered=a.level>0||room%3!==0;
    if(a.wallRow===0) {
      face("painted dado",0,h/2+.07,side,length,h-.2,.004,papered?paper[1]:"#8e8470","plaster");
      face("dado rail",0,h-.035,side,length,.05,.02,p.wood);
      return;
    }
    // Five materials at most per piece: limewashed walls already show brick where chipped.
    const paperSurface=p.wallSurface==="brick"?"fabric":"plaster";
    if(papered) {
      face("faded wallpaper",0,h/2,side,length,h,.004,paper[0],paperSurface);
      const stripes=Math.max(1,Math.round(length/.5));
      for(let k=0;k<stripes;k++) {
        const u=-length/2+(k+.5)*length/stripes;
        face("wallpaper stripe",u-.09,h/2,side,.03,h,.006,paper[1],paperSurface);
        face("wallpaper stripe",u+.09,h/2,side,.03,h,.006,paper[1],paperSurface);
        // A small printed sprig between each pair of stripes.
        for(let y=.3;y<h-.1;y+=.45)face("wallpaper sprig",u,y+(k%2)*.22,side,.06,.06,.007,paper[1],paperSurface);
      }
    }
    if(own%3===0)face("torn wallpaper",((own>>>4)%5-2)*length*.12,h*.45,side,Math.min(.6,length*.35),Math.min(.45,h*.4),.008,"#b4a487","plaster",true);
    if(a.wallRow===1 && length>=1.2) {
      const u=((own>>>8)%3-1)*length*.22,kind=(own>>>11)%9;
      if(kind===0||kind===1) {
        // A framed print; on a wall along x it may hang askew.
        const before=pieces.length;
        face("picture frame",u,h*.55,side,.5,.4,.025,"#4a3a2a");
        face("faded print",u,h*.55,side,.4,.3,.03,["#5f5443","#4f5a4a","#6d5a45"][own%3],"plaster");
        if(kind===1&&alongX&&pieces.length===before+2)pieces[before].rotation=pieces[before+1].rotation=.12;
      } else if(kind===2) {
        face("wooden crucifix upright",u,h*.58,side,.05,.42,.03,"#4e3c2b");
        face("wooden crucifix arm",u,h*.66,side,.24,.05,.03,"#4e3c2b");
      } else if(kind===3) {
        face("calendar",u,h*.5,side,.3,.42,.012,"#ddd3b8","plaster");
        for(let k=0;k<4;k++)face("calendar rows",u,h*(.42+k*.04),side,.22,.012,.016,"#7b6f5c","plaster");
      } else if(kind===4) {
        // Tally marks chalked by men waiting out a bombardment.
        for(let k=0;k<4;k++)face("chalk tally",u-.12+k*.07,h*.5,side,.018,.24,.008,"#e9e5d8","plaster");
        face("chalk tally",u-.015,h*.5,side,.32,.018,.008,"#e9e5d8","plaster");
      } else if(kind===5)face("coat peg rail",u,h*.72,side,.8,.06,.04,p.wood);
    }
    if(a.wallRow===2 && papered && own%4===1)face("soot from a fire",((own>>>6)%3-1)*length*.25,h*.55,side,Math.min(.9,length*.5),h*.9,.006,"#4d463d","plaster");
    // Joist pockets where the floor or roof above was carried, its beams burnt off.
    if(a.brokenTop && a.wallRow===2 && (a.exterior!==undefined||a.bearing))
      for(const u of [-length*.25,length*.25])face("charred joist stub",u,h-.12,side,.12,.16,.3,"#3b3129","wood",true);
  };
  // A ruined room's floor: fallen plaster and brick, and the household's and
  // the soldiers' leavings. All of it lies low, so it never looks like cover.
  const ruinFloor=(top:number)=>{
    const r=dressing(b.id??""),at=(k:number,s:number)=>(((r>>>(k%27))&15)/15-.5)*s;
    add("fallen plaster dust",at(0,w*.4),top+.006,at(4,d*.4),w*.38,.012,d*.3,"#b3a993","plaster");
    for(let k=0;k<3;k++)add("loose brick",at(k*3+1,w*.7),top+.035,at(k*3+2,d*.7),.22,.07,.11,"#9c6a52","brick",(k-1)*.12,true);
    const x=at(8,w*.45),z=at(12,d*.45),y=top;
    switch(r%8) {
      case 0: // A broken chair on its side.
        add("broken chair seat",x,y+.2,z,.42,.05,.42,p.wood,"wood",1.25);
        for(const dz of [-.17,.17])add("broken chair leg",x+.12,y+.03,z+dz,.42,.05,.05,p.wood,"wood",.1,true);
        add("broken chair back",x-.25,y+.04,z,.5,.06,.4,"#a58c65","wood",.05,true);
        break;
      case 1: // Where a man slept: straw and a folded blanket.
        add("straw bedding",x,y+.025,z,1.6,.05,.75,"#b7a178","fabric");
        add("folded army blanket",x+.45,y+.1,z,.55,.11,.5,"#5e6352","fabric");
        break;
      case 2: // A small-arms ammunition box and empty ration tins.
        add("ammunition box",x,y+.14,z,.62,.28,.3,"#5b5034","wood");
        add("ammunition box lid",x+.05,y+.29,z,.6,.03,.29,"#4a412b","wood",.04);
        for(let k=0;k<3;k++){add("empty ration tin",x-.5+k*.14,y+.055,z+.3-(k%2)*.12,.09,.11,.09,"#7d8078","plaster");pieces[pieces.length-1].shape="cylinder";}
        break;
      case 3: // Smashed crockery and a jug on its side.
        for(let k=0;k<4;k++)add("crockery shard",x+(k-1.5)*.16,y+.008,z+(k%2-.5)*.18,.12,.014,.09,"#e2dccb","plaster",0,true);
        add("jug on its side",x+.35,y+.09,z-.1,.16,.18,.16,"#a98c67","plaster",Math.PI/2);pieces[pieces.length-1].shape="cylinder";
        break;
      case 4: // Letters, a ledger and a prayer book.
        for(let k=0;k<5;k++)add("scattered paper",x+(k-2)*.19,y+.004,z+((k*7)%3-1)*.16,.21,.005,.29,"#e8e1cc","plaster");
        add("ledger",x+.5,y+.03,z,.24,.05,.32,"#6b4f3c","fabric");
        add("prayer book",x-.5,y+.02,z+.1,.12,.035,.17,"#2f2d2a","fabric");
        break;
      case 5: // A family photograph fallen from the wall.
        add("fallen picture frame",x,y+.015,z,.5,.03,.4,"#4a3a2a","wood");
        add("fallen photograph",x,y+.032,z,.36,.005,.27,"#8f8a7a","plaster");
        break;
      case 6: // A crate for a table, a candle stub on it.
        add("upturned crate",x,y+.18,z,.42,.36,.42,"#6a5a3e","wood");
        add("candle stub",x+.08,y+.41,z,.05,.1,.05,"#efe8d2","plaster");pieces[pieces.length-1].shape="cylinder";
        add("spilt candle wax",x+.08,y+.362,z,.14,.004,.12,"#e6dfc6","plaster");
        break;
      case 7: // Empty bottles.
        for(let k=0;k<2;k++)add("empty wine bottle",x+k*.2,y+.04,z+k*.12,.28,.075,.075,"#3d4a3a","plaster");
        break;
    }
  };
  if(wall) {
    // A mansard slope is slate over timber; it keeps only its dormer framing.
    const slate=!!a.mansard;
    // Timber facades read as planks; interior timber stays lath and plaster.
    const planks=b.kind==="wood"&&a.exterior!==undefined&&!slate;
    if(slate)add("slate mansard slope",0,h/2,0,w,h,d,p.roof,p.roofSurface);
    else if(planks)panel("weathered plank wall",p.wood,"wood");
    else if(p.wallSurface==="brick")panel("brick wall panel",p.wall,"brick");
    else if(p.wallSurface==="iron")panel("riveted iron girder",p.wall,"iron");
    else panel("limewashed masonry panel",p.wall,"limewash");
    pieces[pieces.length-1].topSlope=a.gableSlope;
    for(const side of [-1,1]) {
      const outside=a.exterior===side,length=alongX?w:d,span=a.openingWidth??length;
      if(slate) {
        if(a.opening==="window" && h<=1.01)for(const edge of [-1,1])face("dormer cheek",edge*(length/2-.055),h+.625,side,.09,1.25,.055,p.wood);
        if(a.opening==="window" && h>1.01)face("dormer head",0,.065,side,span+.06,.13,.055,p.wood);
        continue;
      }
      if(a.wallRow===0) {
        if(outside)face("weathered stone plinth",0,.16,side,length,.32,.025,p.trim,"stone");
        else face("interior skirting",0,.065,side,length,.13,.025,p.wood);
      }
      if(a.opening==="window") {
        if(h<=1.01) {
          face("projecting stone sill",0,h-.055,side,length+.08,.11,.09,p.trim,"stone");
          for(const edge of [-1,1])face("painted window jamb",edge*(length/2-.055),h+.625,side,.09,1.25,.055,p.wood);
          if(outside && ["farm","cottage","school","inn"].includes(a.building))for(const edge of [-1,1]) {
            const u=edge*(length/2+.2);
            face("open timber shutter",u,h+.62,side,.34,1.18,.07,p.wood);
            for(const y of [.15,.35,.55,.75,.95])face("shutter louvre",u,h+y,side,.31,.035,.085,"#929278");
            for(const y of [.25,.95])face("shutter iron hinge",u,h+y,side,.3,.035,.095,"#434a40","iron");
          }
        } else {
          face("window head moulding",0,.065,side,span+.06,.13,.055,p.trim,"stone");
          if(outside && ["manor","hall"].includes(a.building))face("window keystone",0,.14,side,.2,.28,.075,"#c9bda2","stone");
        }
      }
      if(a.opening==="door") {
        face("entrance lintel",0,.09,side,span+.08,.18,.085,p.trim,"stone");
        for(const edge of [-1,1])face("entrance surround",edge*(span/2-.04),-1.03,side,.13,2.2,.06,p.trim,"stone");
      }
      if(a.corner && outside) {
        if(a.building==="inn"||a.building==="stable")face("exterior timber upright",a.corner*(length/2-.08),h/2,side,.16,h,.055,p.wood);
        else for(let y=.16;y<h;y+=.34)face("dressed corner stone",a.corner*(length/2-.15),y,side,.3,.29,.04,p.trim,"stone");
      }
      if(a.facade && outside) {
        // Sash windows in brick reveals, stone sills, a brick arch over each,
        // and the street door with its fanlight; the back has plainer ones.
        const f=a.facade,story=h/f.stories,bay=length/f.bays;
        for(let s=0;s<f.stories;s++)for(let i=0;i<f.bays;i++) {
          const u=-length/2+(i+.5)*bay,door=s===0&&f.door===i,wide=f.back?.9:1.1,tall=door?2.35:f.back?1.2:1.55;
          const y=s*story+(door?0:story*.36),cy=y+tall/2;
          face(door?"panelled street door":"dark window glass",u,cy,side,wide,tall,.012,door?p.wood:"#262c2d",door?"wood":"iron");
          if(!door)face("window glazing bar",u,cy,side,.05,tall,.02,"#d8d4c4","stone");
          if(!door)face("window glazing bar",u,cy+tall*.12,side,wide,.05,.02,"#d8d4c4","stone");
          for(const edge of [-1,1])face("brick window reveal",u+edge*(wide/2+.06),cy,side,.12,tall,.05,p.wall,"brick");
          face("segmental brick arch",u,y+tall+.12,side,wide+.32,.24,.06,p.wall,"brick");
          if(door)face("door fanlight",u,y+tall+.02,side,wide*.9,.22,.02,"#2c3332","iron");
          else face("stone window sill",u,y-.05,side,wide+.18,.1,.09,p.trim,"stone");
        }
        if(!f.back) {
          face("first-floor string course",0,story,side,length,.09,.05,p.trim,"stone");
          face("brick eaves cornice",0,h-.1,side,length,.2,.08,p.wall,"brick");
          face("blue stone plinth",0,.3,side,length,.6,.035,"#5d6466","stone");
        }
      }
      if(a.wallRow===2 && outside)face("story cornice",0,h-.055,side,length,.11,.07,a.building==="inn"?p.wood:p.trim,a.building==="inn"?"wood":"stone");
      if(outside && a.wallRow===0 && seed%2===0)face("worn limewash edge",length*.22,.37,side,length*.26,.15,.006,"#a69e84","limewash",true);
      if(a.ruin && !planks && a.exterior!==side)ruinWall(side,length);
      if(stage)for(let i=0;i<2;i++) {
        const length=alongX?w:d,sy=Math.min(h*.65,.55),u=((seed+i)%3-1)*length*.22;
        face("chipped plaster exposes brick",u,h*(.3+i*.4),side,Math.min(length*.46,.85),sy,.018,"#a98267","brick",true);
      }
    }
    if(a.brokenTop) {
      // Courses knocked off unevenly: a ragged, stepped top in the wall's own
      // material, not a sawn edge. Steps overlap so no teeth show.
      const length=alongX?w:d,r=dressing(b.id??""),steps=Math.max(2,Math.round(length/.7));
      let top=.06+((r>>>3)&3)*.05;
      for(let i=0;i<steps;i++) {
        top=Math.max(0,Math.min(.3,top+(((r>>>((i*3+1)%27))&7)-3.5)*.035));
        if(top<.04)continue;
        const su=length/steps*(1.05+((r>>>(i+6))&3)*.1),u=Math.max(-length/2+su/2,Math.min(length/2-su/2,-length/2+(i+.5)*length/steps));
        add("broken top course",alongX?u:0,h+top/2,alongX?0:u,alongX?su:w,top,alongX?d:su,p.wall,p.wallSurface==="brick"?"brick":"limewash");
        // A loose brick or two still lying on the break.
        if(((r>>>(i+11))&3)===0)add("loose brick on wall top",(alongX?u:0)+.08,h+top+.035,alongX?0:u-.06,.22,.07,.11,"#9c6a52","brick",.08,true);
      }
    }
    if(a.feature==="clock")for(const side of [-1,1]) {
      face("clock stone surround",0,h*.53,side,.95,.95,.07,p.trim,"stone");
      face("clock face",0,h*.53,side,.76,.76,.085,"#eee5ca","plaster");
      face("clock vertical hand",0,h*.6,side,.035,.27,.095,"#394038","iron");
      face("clock horizontal hand",.12,h*.53,side,.28,.035,.095,"#394038","iron");
    }
    if(a.sign)for(const side of a.signBothSides?[-1,1]:[a.exterior??-1]) {
      const length=alongX?w:d,pixel=Math.min(.055,(length-.24)/(a.sign.length*4));
      const signY=b.landmark?h*.2:h*.57; // Below the capture buildings' porch canopies.
      face("painted entrance sign",0,signY,side,length-.1,.4,.055,p.wood);
      [...a.sign].forEach((letter,index)=>(letters[letter]??[]).forEach((row,iy)=>[...row].forEach((ink,ix)=>{
        if(ink==="1")face("painted sign lettering",(index*4+ix-a.sign!.length*2+1)*pixel*(alongX?side:-side),signY+(2-iy)*pixel,side,pixel*.86,pixel*.86,.065,"#e2d7bb","limewash");
      })));
    }
    if(a.sign && a.exterior!==undefined) {
      const side=a.exterior,length=alongX?w:d;
      if(a.building==="school") {
        face("aid post enamel plaque",length/2+.33,-.2,side,.48,.5,.055,"#e4ddc8","iron");
        face("aid post cross vertical",length/2+.33,-.2,side,.095,.35,.065,"#9e4c3c","iron");
        face("aid post cross horizontal",length/2+.33,-.2,side,.33,.095,.065,"#9e4c3c","iron");
      }
      // Unlit lanterns give entrances scale without lights or per-frame work.
      const lanternY=b.landmark?h*.12:h*.45;
      face("entrance lantern bracket",-length/2-.2,lanternY+.25,side,.08,.07,.28,"#42483c","iron");
      face("entrance lantern frame",-length/2-.2,lanternY,side,.19,.32,.18,"#42483c","iron");
      face("entrance lantern glass",-length/2-.2,lanternY,side,.12,.22,.195,"#b7b59a","iron");
    }
  } else if(a.part==="floor"||a.part==="ceiling"||a.part==="stair") {
    const paved=b.kind==="concrete";
    const ceiling=a.part==="ceiling";
    // The walls below reach the underside of the boards' top face: upper floor
    // tops share that plane, and flicker in doorways without this small lift.
    const lift=a.part==="floor"?floorboardLift:0;
    add(a.part,0,(h+lift)/2,0,w,h+lift,d,paved?"#c2b9a0":ceiling?"#e0d5bc":"#a68a61",paved?"stone":ceiling?"plaster":"floorboards");
    if(a.part!=="stair" && !paved) {
      for(const x of [-w*.28,w*.28])add("exposed floor joist",x,-.07,0,.12,.14,d,"#6e543c");
      if(stage)add("splintered floor edge",w*.38,-.02,d*.38,w*.24,.09,d*.18,"#c2a06f","wood",.08,true);
    }
    if(a.ruin && a.part==="floor")ruinFloor(h+lift);
    if(a.part==="stair") {
      add("worn tread nosing",0,h-.02,-d/2-.015,w,.055,.07,"#bb9968");
      for(const x of [-w*.46,w*.46])add("stair runner",x,h/2,0,.09,h,d,"#5c4631");
    }
  } else if(a.part==="roof") {
    add("roof battens and decking",0,h/2,0,w,h,d,"#72583e");
    add("weathered roof courses",0,h+.018,0,w,.035,d,p.roof,p.roofSurface);
    for(const z of [-d*.3,d*.3])add("exposed roof rafter",0,-.055,z,w,.11,.11,"#645039");
    if(a.eave) {
      add("timber fascia",a.eave*(w/2-.02),-.035,0,.09,.2,d,p.wood);
      add("iron rain gutter",a.eave*(w/2+.045),-.005,0,.09,.075,d,"#525e55","iron");
    }
    if(a.ridge!==undefined)add("roof ridge flashing",a.ridge,h+.035,0,.2,.095,d,p.roof,p.roofSurface);
    if(stage)for(let i=0;i<3;i++)add("broken roof tile",(i-1)*w*.22,h+.055,(seed%2?1:-1)*d*.22,w*.17,.04,d*.2,"#807062",p.roofSurface,.08*(i-1),true);
    if(a.feature==="bell") {
      for(const x of [-.4,.4])add("school bell post",x,h+.42,0,.12,.85,.15,p.wood);
      add("bell shelter",0,h+.9,0,1.1,.16,.95,p.roof,p.roofSurface);
      add("school bell",0,h+.49,0,.28,.35,.28,"#777255","iron");
      pieces[pieces.length-1].shape="bell";
      add("bell clapper",0,h+.27,0,.055,.1,.055,"#514f39","iron");
    }
  } else {
    if(!a.feature) {
      const chimney=b.id?.includes("chimney"),surface=chimney?"brick":b.kind==="wood"?"wood":"stone";
      add(chimney?"brick chimney":"porch pier",0,h/2,0,w,h,d,p.trim,surface);
      add(chimney?"chimney crown":"pier capital",0,h-.05,0,w+.1,.1,d+.1,p.trim,"stone");
      if(chimney)add("dark chimney flue",0,h+.008,0,w*.62,.018,d*.62,"#34332b","iron");
      else add("pier plinth",0,.075,0,w+.1,.15,d+.1,p.trim,"stone");
      return pieces;
    }
    const f=a.feature??"cupboard";
    if(f==="tricolour") {
      // Belgium's black, yellow and red in vertical bands, black at the hoist.
      for(const [k,tint] of ["#1d1c1a","#e9b92c","#c3262c"].entries())add("flag band",0,h/2,(k-1)*d/3,w,h,d/3,tint,"plaster");
      return pieces;
    }
    if(f==="oven"||f==="hearth") {
      add("brick hearth",0,h/2,0,w,h,d,"#b09678","brick");
      add("dark firebox",0,h*.39,-d/2-.012,w*.56,h*.5,.025,"#34332b","iron");
      add("stone mantel",0,h*.92,0,w+.09,h*.13,d+.06,p.trim,"stone");
      if(f==="oven")add("oven iron door",0,h*.37,-d/2-.03,w*.36,h*.28,.025,"#515249","iron");
    } else if(f==="bed") {
      add("bed frame",0,h*.22,0,w,h*.35,d,p.wood);
      add("folded blanket",0,h*.58,d*.08,w*.93,h*.36,d*.72,"#8a8c76","fabric");
      add("pillow",0,h*.62,-d*.36,w*.75,h*.26,d*.2,"#ddd4bb","fabric");
      for(const z of [-d*.46,d*.46])add("bed end",0,h*.42,z,w,h*.84,.09,p.wood);
    } else if(f==="chair") {
      add("chair seat",0,h*.48,0,w,.075,d,p.wood,"floorboards");
      for(const x of [-w*.39,w*.39])for(const z of [-d*.37,d*.37])add("chair leg",x,h*.23,z,.065,h*.46,.065,p.wood);
      for(const x of [-w*.39,w*.39])add("chair back upright",x,h*.71,d*.38,.065,h*.58,.065,p.wood);
      for(const y of [.7,.91])add("chair back slat",0,h*y,d*.38,w,.085,.065,"#a58c65");
    } else if(f==="table"||f==="desk"||f==="workbench") {
      add("plank tabletop",0,h-.055,0,w,.11,d,"#a78a60","floorboards");
      for(const x of [-w*.41,w*.41])for(const z of [-d*.37,d*.37])add("table leg",x,h*.46,z,.11,h*.92,.11,p.wood);
      add("table apron",0,h*.62,d*.38,w*.9,h*.45,.1,p.wood);
      if(f==="table") {
        add("earthenware jug",-w*.2,h+.11,0,.15,.22,.15,"#a98c67","stone");pieces[pieces.length-1].shape="bell";
        add("jug neck",-w*.2,h+.24,0,.07,.06,.07,"#a98c67","stone");pieces[pieces.length-1].shape="cylinder";
        add("ceramic plate",w*.21,h+.025,0,.26,.035,.26,"#d3c8a5","stone");pieces[pieces.length-1].shape="cylinder";
      } else add(f==="desk"?"school exercise book":"iron tools",-w*.2,h+.045,0,w*.22,.09,d*.33,f==="workbench"?"#62655c":"#bcb69b",f==="workbench"?"iron":"fabric");
    } else if(f==="stall") {
      add("stable manger",0,h*.26,0,w,h*.52,d,p.wood);
      add("straw in trough",0,h*.54,0,w*.82,.08,d*.72,"#b7a178","fabric");
      for(const x of [-w*.45,w*.45])add("stall upright",x,h*.5,d*.35,.12,h,.12,p.wood);
    } else {
      add("cabinet carcass",0,h/2,0,w,h,d,p.wood);
      const shelves=f==="bookcase"?3:1;
      for(let row=0;row<shelves;row++) {
        const y=h*(row+.45)/shelves;
        add("recessed cabinet shelf",0,y,-d/2-.008,w*.9,h*.7/shelves,.025,"#3c352d");
        if(f==="bookcase")for(let book=0;book<6;book++)add("individual book spine",w*(book-2.5)*.135,y,-d/2-.026,w*.1,h*.54/shelves,.035,["#866754","#677464","#a08c67"][book%3],"fabric");
        else for(const side of [-1,1]) {
          add("cabinet door",side*w*.235,h*.48,-d/2-.025,w*.44,h*.8,.04,"#8b7150");
          add("cabinet brass pull",side*w*.06,h*.48,-d/2-.055,.035,.09,.035,"#aa9770","iron");
        }
      }
      add("countertop and crown",0,h-.025,0,w+.06,.08,d+.04,"#b29974","floorboards");
      if(f==="counter")add("inn counter rail",0,h*.23,-d/2-.08,w*.94,.055,.055,"#6b6750","iron");
    }
    if(a.ruin) {
      // A year of plaster and brick fallen from the ceiling that went.
      const r=dressing(b.id??"");
      add("plaster fallen on furniture",(r%3-1)*w*.18,h+.03,((r>>>3)%3-1)*d*.15,w*.5,.06,d*.42,"#b8ae98","plaster",0,true);
      add("loose brick",((r>>>6)%3-1)*w*.25,h+.04,((r>>>9)%3-1)*d*.2,.22,.07,.11,"#9c6a52","brick",.15,true);
    }
    if(stage)add("splintered furnishing",0,h*.78,-d*.45,w*.67,.06,.08,"#c4a174","wood",.13,true);
  }
  return pieces;
}

export function architectureGeometry(b:Box,stage:number):ArchitectureMesh[] {
  const groups=new Map<ArchitectureSurface,ArchitectureMesh>();
  const boxFaces=[[1,0,3,2],[4,5,6,7],[5,1,2,6],[0,4,7,3],[3,7,6,2],[0,1,5,4]];
  for(const piece of architecturePieces(b,stage)) {
    let mesh=groups.get(piece.surface);
    if(!mesh){mesh={surface:piece.surface,positions:[],normals:[],uvs:[],colors:[],indices:[]};groups.set(piece.surface,mesh);}
    const [w,h,d]=piece.size.map(n=>n/2),[x,y,z]=piece.at,angle=piece.rotation??0;
    let corners:Point[]=[[-w,-h,-d],[w,-h,-d],[w,h,-d],[-w,h,-d],[-w,-h,d],[w,-h,d],[w,h,d],[-w,h,d]],faces=boxFaces;
    if(piece.shape==="bell"||piece.shape==="cylinder") {
      const sides=12;
      corners=Array.from({length:sides*2},(_,i)=>{const angle=i%sides/sides*Math.PI*2,radius=i<sides||piece.shape==="cylinder"?1:.45;return [Math.cos(angle)*w*radius,i<sides?-h:h,Math.sin(angle)*d*radius];});
      corners.push([0,h,0],[0,-h,0]);faces=[];
      for(let i=0;i<sides;i++) {const next=(i+1)%sides;faces.push([i+sides,next+sides,next,i],[24,next+sides,i+sides],[25,i,next]);}
    }
    const pts=corners.map(([a,c,e],i)=>{
      if(c>0 && piece.topSlope!==undefined)c+=a*piece.topSlope-Math.abs(piece.topSlope)*w;
      if(piece.chipped){a*=.82+(i%3)*.075;c*=.8+((i+2)%3)*.085;e*=.86+(i%2)*.1;}
      return [x+a*Math.cos(angle)-c*Math.sin(angle),y+a*Math.sin(angle)+c*Math.cos(angle),z+e] as Point;
    });
    const tint=[1,3,5].map(i=>parseInt(piece.tint.slice(i,i+2),16)/255);
    for(const face of faces) {
      const q=face.map(i=>pts[i]),u=q[1].map((n,i)=>n-q[0][i]),v=q[q.length-1].map((n,i)=>n-q[0][i]);
      const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],length=Math.hypot(...normal);
      const start=mesh.positions.length/3,us=Math.hypot(...u)*.625,vs=Math.hypot(...v)*.625;
      for(const point of q){mesh.positions.push(...point);mesh.normals.push(...normal.map(n=>n/length));mesh.colors.push(...tint,1);}
      if(q.length===4){mesh.uvs.push(0,0,us,0,us,vs,0,vs);mesh.indices.push(start,start+1,start+2,start,start+2,start+3);}
      else{mesh.uvs.push(0,0,us,0,0,vs);mesh.indices.push(start,start+1,start+2);}
    }
  }
  return [...groups.values()];
}
export const architectureKey=(b:Box,stage:number)=>JSON.stringify([b.w,b.h,b.d,b.kind,b.architecture,stage,variant(b.id??""),b.rubbleStyle??null,b.architecture?.ruin||b.rubbleStyle?dressing(b.id??""):0]);
