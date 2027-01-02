import{A as e,D as t,E as n,O as r,P,S as a,T as o,V as s,_,a as l,g as u,i,k,m,n as p,o as h,r as g,s as c,t as v,y,z}from"./map-guide-data-Bk_m6lxk.js";var x=k.filter(t=>!e(t.id)?.phone),S=document.getElementById(`mg-app`);s();var C=e=>String(e??``).replace(/[&<>"']/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`,"'":`&#39;`})[e]),w=e=>n[e.id],T=(e,t)=>{let n=w(e).factions.split(` · `);return t===`blue`?n[0]:n[1]??`Red`},E=e=>e===`blue`?`var(--blue)`:e===`red`?`var(--red)`:`var(--grey)`,D=e=>`${Math.round(e/60*10)/10} min`,O=new Map,f=new Map,A=Promise.all(x.map(async e=>{let t=async e=>{try{let t=await fetch(r(e));return t.ok?await t.json():void 0}catch{}},[n,P]=await Promise.all([t(`map-guide/overheads/${e.id}.json`),t(`map-guide/heat/${e.id}.json`)]);n&&O.set(e.id,n),P&&f.set(e.id,P)})),j=e=>O.get(e)?.images.length?O.get(e):void 0;S.innerHTML=`
<section id="maps">
  <div class="mg-tabs" id="mg-tabs" role="toolbar" aria-label="Choose a map">${x.map(e=>`<button type="button" data-id="${e.id}" aria-pressed="false"><img src="${r(`previews/${e.id}.jpg`)}" alt="" width="128" height="72" loading="lazy"><span>${C(e.name)}</span></button>`).join(``)}</div>
  <div class="mg-viewer">
    <div>
      <div class="mg-stage"><div class="mg-frame" id="mg-frame"><canvas id="mg-plan" hidden></canvas><img id="mg-shot" alt="" hidden><svg id="mg-ov" preserveAspectRatio="none" aria-hidden="true"></svg><p class="mg-wait" id="mg-wait">Laying out the map…</p></div></div>
      <div class="mg-controls">
        <div class="mg-seg" id="mg-modes" role="group" aria-label="Mode"></div>
        <label class="mg-toggle"><input type="checkbox" id="mg-obj" checked> Objectives</label>
        <label class="mg-toggle"><input type="checkbox" id="mg-heat"> Where bots die</label>
        <label class="mg-toggle"><input type="checkbox" id="mg-grid"> Grid</label>
        <label class="mg-toggle"><input type="checkbox" id="mg-planview"> Plan</label>
      </div>
      <p class="mg-key"><span><i style="background:var(--blue)"></i>Blue team (first army named)</span><span><i style="background:var(--red)"></i>Red team</span><span><i style="background:var(--grey)"></i>Neutral flag</span><span>Circle: ${o.radius} m capture radius · dashed line: edge of the play area · up is north (−z) · P1: phase 1</span></p>
      <p class="mg-note" id="mg-note"></p>
    </div>
    <div class="mg-info" id="mg-info"></div>
  </div>
</section>
<section id="compare">
  <h2>All maps compared</h2>
  <p>The play area is the fought-over rectangle inside the boundary wire; the terrain runs a little further as a dead zone that bots never use and players are shelled in. The bar compares play areas.</p>
  <div class="mg-scroll"><table id="mg-compare"><thead><tr><th>Map</th><th>Setting</th><th>Play area</th><th>A side</th><th>Modes</th><th>Flags</th></tr></thead><tbody>${x.map(e=>`<tr data-id="${e.id}"><td><a href="#${e.id}">${C(e.name)}</a></td><td>${C(w(e).setting)}</td><td class="n" data-cell="area">…</td><td class="n">${t[e.id]}</td><td data-cell="modes">…</td><td class="n" data-cell="flags">…</td></tr>`).join(``)}</tbody></table></div>
</section>
<section id="rules">
  <h2>Design rules every map follows</h2>
  <p>Standing decisions for the game. A map that breaks one won't be built as is, so design inside them.</p>
  <div class="mg-rules">
    <div><h3>Every mode uses the whole map</h3><p>Attack and defend, domination and capture the flag are all fought over the entire map at the same size and depth. Domination and capture the flag points spread across the full depth too, not bunched in the middle.</p></div>
    <div><h3>A phase falls only when every flag in it falls</h3><p>In attack and defend the attacker must hold all of a phase's flags to open the next. No "take two of three" or break-in rule on any map; the defender's advantage that comes with it is accepted.</p></div>
    <div><h3>The match intro shows every objective</h3><p>Each map opens with a short flyover. It keeps the same length on every map and frames every objective, so place flags a camera can see in turn.</p></div>
    <div><h3>No battle royale</h3><p>No battle royale mode, no shrinking zone or storm. The edge of the play area is barbed wire, and a soldier who stays outside it draws a lethal salvo.</p></div>
    <div><h3>No birds</h3><p>No birds anywhere, in visuals or sound: no crows, skylarks or birdsong. Aircraft and rats are fine.</p></div>
    <div><h3>Blue is your side, red the enemy</h3><p>Every HUD, minimap and marker shows the player's own side in blue and the enemy in red, whichever army that is. On this page blue and red are the map's two teams.</p></div>
    <div><h3>Original layouts only</h3><p>A map can have the feel of a classic genre map (a small arena, a valley capture the flag) but never another game's layout, name or look. Real places and battles are welcome: names are real, positions can be approximate.</p></div>
    <div><h3>Fit the history</h3><p>Weapons and effects follow the date and place: a 1914 map has no light machine guns, trench mortars or gas; gas only where it was used; tanks only where they could have fought. Mustard gas exists only as an alternate artillery strike.</p></div>
    <div><h3>Close enough, not perfectly even</h3><p>Bot matches shouldn't be badly one-sided, but exact parity isn't the goal. Even maps (Railhead, Sawmill Valley) are point-symmetric: one half turned round, not mirrored.</p></div>
    <div><h3>Walkable by everyone</h3><p>Steps at most 0.22 m high, doors clear of the highest ground inside, climbable cover that reads as climbable. Steep ground, ledges and water only where they're meant as obstacles.</p></div>
    <div><h3>No hitches</h3><p>A stall is the worst thing for the game. Maps build in slices so the page never freezes; dense props and huge open sight lines cost frame rate on laptops, so keep detail where players are.</p></div>
    <div><h3>No computer voices</h3><p>No generated speech. Squad calls are wordless sounds, so a map never relies on voice lines.</p></div>
  </div>
</section>
<section id="numbers">
  <h2>Numbers to design around</h2>
  <p>Read from the game's rules, so they are always current.</p>
  <div class="mg-nums">
    <div><b>${m.walk} m/s</b><span>walking; ${m.sprint} m/s sprinting. 100 m of open ground takes ${Math.round(100/m.sprint)} s at a sprint.</span></div>
    <div><b>${o.radius} m</b><span>flag capture radius (within ${o.heightTolerance} m of height); one soldier takes a flag in ${o.captureTicks/30} s.</span></div>
    <div><b>59-100 m</b><span>how far bots pick and fire at targets: 59 m through woods, streets and clutter, up to 100 m across open ground. Rounds fly on to 450 m, so long sight lines favour players.</span></div>
    <div><b>5 s</b><span>to redeploy after falling, for both sides on every map.</span></div>
    <div><b>${o.scoreLimit} / ${o.largeScoreLimit}</b><span>domination points to win; ${o.largeScoreLimit} on maps with ${o.largeFlags} or more flags.</span></div>
    <div><b>${y.captureLimit}</b><span>captures win capture the flag unless a map sets its own. Pickup radius ${y.pickupRadius} m, drop point ${y.dropRadius} m.</span></div>
    <div><b>${a.scatterRadius} m</b><span>an artillery strike's spread: ${a.shellCount} shells, one strike a side every ${a.cooldown/30} s.</span></div>
  </div>
</section>
<section id="code">
  <h2>How a map is built in the code</h2>
  <div class="mg-cols">
    <div>
      <p>A map is one <code>MapDefinition</code> object (<code>src/map.ts</code>), usually in its own file such as <code>src/railhead-map.ts</code> or <code>src/sawmill-map.ts</code>. Everything is in metres, centred on (0, 0): <code>x</code> runs west to east and <code>z</code> north to south, so on these pictures right is +x and down is +z. Blue usually starts in the west.</p>
      <div class="mg-scroll"><table><thead><tr><th>Field</th><th>What it is</th></tr></thead><tbody>
        <tr><td><code>width</code>, <code>depth</code>, <code>playArea</code>, <code>boundary</code></td><td>Terrain size, the fought rectangle inside it, and the wire belt round its edge.</td></tr>
        <tr><td><code>spawn</code>, <code>deployments</code></td><td>Each team's spawn, and forward spawns that open while a side holds a named flag.</td></tr>
        <tr><td><code>sectors</code></td><td>The flags: letter, name, position, and <code>home</code> if a side starts holding it.</td></tr>
        <tr><td><code>offensive</code></td><td>Attack and defend: attacker, phases (flags, and new spawns as each falls), the attacker's pool of lives, the clock, the zero hour bombardment.</td></tr>
        <tr><td><code>ctfLayout</code></td><td>Capture the flag pickups per side and each side's drop point.</td></tr>
        <tr><td><code>boxes</code></td><td>Every solid thing: centre, footprint, height and a <code>kind</code> (building, sandbag, wood, masonry, concrete, wire, tree, rubble…) that sets how it takes damage.</td></tr>
        <tr><td><code>terrain</code></td><td>A height grid plus trench lines, ramps, craters and relief.</td></tr>
        <tr><td><code>buildings</code>, <code>landmarks</code>, <code>vegetation</code>, <code>streams</code>, <code>canal</code>, <code>coast</code></td><td>Destructible buildings, named places for the intro and HUD, trees and brush, water.</td></tr>
        <tr><td><code>defaultTeamSize</code>, <code>maxTeamSize</code>, <code>artillery</code>, <code>gas</code>, <code>flamethrower</code>, <code>era</code>, <code>night</code></td><td>Roster, and which weapons and effects the battle allows.</td></tr>
      </tbody></table></div>
    </div>
    <div>
      <p class="mg-small">The outline of a map file, trimmed from Railhead's; a real map also sets its look, wind and dressing elsewhere.</p>
      <button class="mg-copy" id="mg-copy" type="button">Copy</button>
      <pre><code id="mg-snippet">import type { MapDefinition } from "./map";
import { lazyMap, onceWork } from "./lazy-map";

const width = 120, depth = 80, ground = 2.4;
const build = onceWork(function* () {
  const map: MapDefinition = {
    id: "quarry", name: "Chalk Quarry", width, depth,
    navSpacing: 2, defaultTeamSize: 12, maxTeamSize: 24,
    scoring: "domination",
    playArea: { width: 110, depth: 70 },
    boundary: { warningTicks: 150, wireDepth: 3 },
    spawn: { blue: { x: -48, z: 0 }, red: { x: 48, z: 0 } },
    sectors: [
      { id: "A", name: "Lime kiln", x: -30, z: 10, home: "blue" },
      { id: "B", name: "Pit floor", x: 0, z: 0 },
      { id: "C", name: "Crane", x: 30, z: -10, home: "red" },
    ],
    // Solid cover: centre x/z, footprint w by d, height h.
    boxes: [{ x: 0, z: 6, w: 6, d: 3, h: 2.5, kind: "masonry" }],
    terrain: {
      columns: width, rows: depth, cellSize: 1, bankHeight: ground,
      heights: new Float32Array(width * depth).fill(ground),
      rectangles: [], ramps: [], trenchLines: [],
      communicationRoutes: [], lining: [], craters: [], shellScars: [],
    },
  };
  yield "map"; // big maps build in slices so the page never freezes
  return map;
});
export const quarryMap = lazyMap({ id: "quarry", name: "Chalk Quarry" }, build);</code></pre>
      <p class="mg-small">An attack and defend map adds <code>offensive: { attacker: "red", phases: [{ flags: ["A", "B"] }, { flags: ["C"] }], pool: { perSoldier: 3, perPhase: 1.5 }, clock: { start: 360, perPhase: 270 } }</code>.</p>
    </div>
  </div>
  <div class="mg-cols">
    <div>
      <h3>Adding a new map</h3>
      <ol>
        <li>Lay the ground out in <code>src/&lt;id&gt;-map.ts</code>, and give it a line in <code>src/battlefields.ts</code> and in the Worker's loader, <code>src/coop/maps.ts</code>.</li>
        <li>Make its folder, <code>src/maps/&lt;id&gt;/</code>. <code>traits.ts</code> holds its armies and what it turns on. <code>card.ts</code> holds what is said about it before it loads: names, sizes and modes, its pin on the map of the fronts and its ribbon. <code>scene.ts</code> holds how it looks: light, wind, what lies about, and the briefing.</li>
        <li>Add them to <code>src/maps/traits.ts</code>, <code>cards.ts</code> and <code>scenes.ts</code>. The briefing, the website, co-op, the bot tests and the render checks pick it up from there.</li>
        <li>Run <code>npx vitest run src/maps</code>. It names every file still missing: the layout file, the picker card, this guide's picture, its render timing.</li>
      </ol>
    </div>
    <div>
      <h3>Checking a map</h3>
      <p>After <code>npm ci</code> and <code>npm run dev</code>: <code>?map=railhead</code> plays a map, <code>&amp;mode=domination</code> or <code>&amp;mode=ctf</code> picks a mode, and <code>&amp;overview</code> gives the straight-down view these pictures use.</p>
      <p><code>npm run analytics -- --maps railhead --seeds 1-4</code> plays seeded all-bot matches headless and reports where soldiers stand, fight and die, how long flags are held and who wins. Bots show flow and funnels, not what feels fun. <code>npm test</code> includes bot progress tests that play every map in every mode.</p>
      <p>To suggest a change, turn on <b>Grid</b>, screenshot the map and draw on it. Give positions as x, z in metres, name the mode and phase, and say what a player should feel there.</p>
    </div>
  </div>
</section>`;var M=e=>S.querySelector(e),N=x.find(e=>e.id===location.hash.slice(1))??x.find(e=>e.id===`railhead`)??x[0],d=[],F,I=0,L=new Map;async function R(e,t){N=e;let n=++I;S.querySelectorAll(`#mg-tabs button`).forEach(t=>t.setAttribute(`aria-pressed`,String(t.dataset.id===e.id))),M(`#mg-wait`).hidden=!1,await z(e),await A,n===I&&(d=h(e),F=d.find(e=>e.id===t)??d[0],M(`#mg-modes`).innerHTML=d.map(e=>`<button type="button" data-mode="${e.id}" aria-pressed="${e===F}">${C(e.label)}</button>`).join(``),await b())}async function b(){if(!F)return;let e=I,n=F.map,a=_(n),o=function(e){for(let t of O.values())for(let n of t.images)if(n.ground===e)return{src:r(`map-guide/overheads/${n.file}`),commit:t.commit,rendered:t.rendered}}(g(n)),s=M(`#mg-planview`).checked||!o;M(`#mg-frame`).style.width=`min(100%, ${(74*a.width/a.height).toFixed(1)}vh)`,M(`#mg-frame`).style.aspectRatio=`${a.width} / ${a.height}`;let k=M(`#mg-shot`),m=M(`#mg-plan`);if(!s&&o&&(k.src=o.src,k.alt=`${N.name} from straight above`),k.hidden=s,m.hidden=!s,s){let t=g(n),r=L.get(t);if(r||(r=await u(n),L.set(t,r)),e!==I)return;m.width=r.width,m.height=r.height,m.getContext(`2d`).drawImage(r,0,0)}M(`#mg-wait`).hidden=!0;let h=!o&&j(N.id);M(`#mg-planview`).disabled=!o;let c=B(n);M(`#mg-heat`).disabled=!c,M(`#mg-note`).textContent=[o&&!s?`Picture rendered from the game at ${o.commit||`a recent build`} on ${o.rendered}.`:``,o?``:h?`The map has changed since its picture was rendered, so this is a plan drawn from today's map data. The picture is re-rendered with each release.`:`No rendered picture of this layout yet, so this is a plan drawn from the map data.`,c?`Bot heat: deaths over ${c.matches} seeded all-bot match${c.matches>1?`es`:``}, about ${c.perMinute} a minute.`:`No bot heatmap for this layout yet.`].filter(Boolean).join(` `),function(){let e=F.map,n=e.offensive,r=P(e),a=l(e),o=t=>{let n=e.sectors.find(e=>e.id===t);return n?`${n.id} ${n.name??``}`:t},s;if(n){let e=n.zeroHour?` Zero hour: a ${n.zeroHour.bombardSeconds} s bombardment${n.zeroHour.creep?`, then a creeping barrage`:``}.`:``;s=`<h3>Attack and defend</h3><p class="mg-small">${C(T(N,n.attacker))} (${n.attacker}) attacks with ${n.pool.perSoldier} lives a man, plus ${n.pool.perPhase} a man for each phase taken; ${D(n.clock.start)} on the clock, ${D(n.clock.perPhase)} more per phase.${n.lanes?` Each lane opens on its own, and the time and lives are shared out by flag.`:``}${e}</p>
      <ul class="mg-list">${(n.lanes??n.phases.map((e,t)=>({name:`Phase ${t+1}`,flags:e.flags}))).map(e=>`<li><b>${C(e.name)}${n.lanes?` lane`:``}</b><span>${e.flags.map(o).map(C).join(`, `)}</span></li>`).join(``)}</ul>`}else if(e.scoring===`ctf`){let t=e=>`Pickups: ${C(a.pickups.filter(t=>t.team===e).map(e=>e.label).join(`, `))}${a.pickups.some(t=>t.team===e&&t.drop)?` (flag and drop point)`:`. Drop: ${C(a.drops.find(t=>t.team===e)?.label)}`}`;s=`<h3>Capture the flag</h3><p class="mg-small">Carry an enemy flag from its pickup to your own drop point. ${v(e)} captures win.</p>
      <ul class="mg-list"><li><b style="color:var(--blue)">Blue</b><span>${t(`blue`)}</span></li><li><b style="color:var(--red)">Red</b><span>${t(`red`)}</span></li></ul>`}else s=`<h3>${C(F.label)}</h3><p class="mg-small">Hold flags to score; ${p(e)} points win.${e.homesHeld?` Each side starts holding its home flags.`:``}</p>
      <ul class="mg-list">${a.flags.map(e=>`<li><b style="color:${E(e.side)}">${C(e.id)}</b><span>${C(e.name)}${e.side?` <small>(${e.side} home)</small>`:``}</span></li>`).join(``)}</ul>`;let _=e.scoring===`ctf`?a.pickups.length:a.flags.length;M(`#mg-info`).innerHTML=`<h2>${C(N.name)}</h2><p class="mg-sub">${C(w(N).setting)}<br>${C(w(N).factions)}</p><p>${C(w(N).description)}</p>
    <div class="mg-facts"><div><b>${r.width} × ${r.depth} m</b><span>play area (terrain ${e.width} × ${e.depth})</span></div><div><b>${t[N.id]} a side</b><span>by default, up to ${e.maxTeamSize??50}</span></div>
    <div><b>${d.length}</b><span>${d.map(e=>C(e.label)).join(`, `)}</span></div><div><b>${_}</b><span>${e.scoring===`ctf`?`flag points`:`flags`} in this mode</span></div></div>
    <div class="mg-tags">${i(e).map(([e,t])=>`<span class="${t?`on`:``}">${t?C(e):`No `+C(e.toLowerCase())}</span>`).join(``)}</div>${s}`}(),V()}function B(e){let t=f.get(N.id)?.modes[F.id];return t&&t.layout===c(e)?t:void 0}function V(){let e=F.map,t=_(e),n=M(`#mg-ov`),r=l(e),a=P(e);n.setAttribute(`viewBox`,`${t.x0} ${t.z0} ${t.width} ${t.height}`);let s=Math.max(t.width,t.height)/110,u=Math.max(1.9,s*1.55),i=[],k=(e,t,n,r=`#fff`,P=u,a=`middle`)=>`<text x="${e}" y="${t}" fill="${r}" font-size="${P}" stroke-width="${P*.22}" text-anchor="${a}">${C(n)}</text>`,m=M(`#mg-heat`).checked?B(e):void 0;if(m&&i.push(`<image href="${function(e){let t=H.get(e);if(t)return t;let n=document.createElement(`canvas`),r=document.createElement(`canvas`);n.width=e.cols,n.height=e.rows;let P=Math.max(1,...e.deaths),a=n.getContext(`2d`),o=a.createImageData(e.cols,e.rows);e.deaths.forEach((e,t)=>{o.data[t*4+3]=Math.round(e/P*255)}),a.putImageData(o,0,0),r.width=e.cols*6,r.height=e.rows*6;let s=r.getContext(`2d`);s.filter=`blur(${6*.8}px)`,s.imageSmoothingEnabled=!0,s.drawImage(n,0,0,r.width,r.height);let _=s.getImageData(0,0,r.width,r.height),l=_.data,u=1;for(let e=3;e<l.length;e+=4)u=Math.max(u,l[e]);for(let e=0;e<l.length;e+=4){let t=Math.min(1,l[e+3]/u*1.15);l[e]=255,l[e+1]=Math.round(230*(1-t)+30*t),l[e+2]=Math.round(60*(1-t)),l[e+3]=Math.round(Math.min(1,t*1.6)**.8*210)}s.filter=`none`,s.putImageData(_,0,0);let i=r.toDataURL();return H.set(e,i),i}(m)}" x="${m.x0}" y="${m.z0}" width="${m.cols*m.cell}" height="${m.rows*m.cell}" preserveAspectRatio="none" opacity=".9"/>`),M(`#mg-grid`).checked){let e=t.width<=60?5:t.width<=150?10:25;for(let n=Math.ceil(t.x0/e)*e;n<=-t.x0;n+=e)i.push(`<line x1="${n}" x2="${n}" y1="${t.z0}" y2="${-t.z0}" stroke="#fff" stroke-opacity="${n?.22:.5}" stroke-width="${s*.12}"/>`,k(n,t.z0+u*1.1,n,`#fff`,u*.8));for(let n=Math.ceil(t.z0/e)*e;n<=-t.z0;n+=e)i.push(`<line y1="${n}" y2="${n}" x1="${t.x0}" x2="${-t.x0}" stroke="#fff" stroke-opacity="${n?.22:.5}" stroke-width="${s*.12}"/>`,k(t.x0+u*.4,n-u*.25,n,`#fff`,u*.8,`start`))}if(M(`#mg-obj`).checked){i.push(`<rect x="${-a.width/2}" y="${-a.depth/2}" width="${a.width}" height="${a.depth}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="${s*.18}" stroke-dasharray="${s} ${s*.7}"/>`);for(let e of r.spawns){let t=s*1.3,n=e.phases.length?`spawn P${e.phases.length>1?`${e.phases[0]}–${e.phases[e.phases.length-1]}`:e.phases[0]}`:`spawn`;i.push(`<rect x="${e.x-t}" y="${e.z-t}" width="${2*t}" height="${2*t}" fill="${E(e.team)}" stroke="#fff" stroke-width="${s*.2}" transform="rotate(45 ${e.x} ${e.z})"/>`,k(e.x,e.team===`red`?e.z-t-u*.45:e.z+t+u*1.1,n,E(e.team),u*.85))}for(let e of r.deployments)i.push(`<circle cx="${e.x}" cy="${e.z}" r="${s*.8}" fill="none" stroke="#fff" stroke-width="${s*.2}"/>`,k(e.x,e.z-s*1.2,e.label,`#fff`,u*.75));for(let e of r.vehicles)i.push(`<circle cx="${e.x}" cy="${e.z}" r="${s*.85}" fill="${E(e.team)}" stroke="#fff" stroke-width="${s*.15}"/>`,k(e.x,e.z+s+u,e.label,e.team?E(e.team):`#fff`,u*.8));for(let e of r.pickups){let t=E(e.team),n=s*2.2;i.push(`<line x1="${e.x}" y1="${e.z+n*.6}" x2="${e.x}" y2="${e.z-n}" stroke="#fff" stroke-width="${s*.22}"/><path d="M${e.x} ${e.z-n} l${n*.9} ${n*.32} l${-n*.9} ${n*.32}z" fill="${t}" stroke="#fff" stroke-width="${s*.1}"/>`,k(e.x,e.z+n*.6+u,e.label+(e.drop?` (flag and drop)`:``),t,u*.85))}for(let e of r.drops){let t=s*2;i.push(`<rect x="${e.x-t}" y="${e.z-t}" width="${2*t}" height="${2*t}" fill="none" stroke="${E(e.team)}" stroke-width="${s*.35}"/>`,k(e.x,e.z-t-u*.4,`drop: ${e.label}`,E(e.team),u*.85))}for(let e of r.flags){let t=E(e.side),n=Math.max(o.radius,s*1.4);i.push(`<circle cx="${e.x}" cy="${e.z}" r="${n}" fill="${t}" fill-opacity=".28" stroke="${t}" stroke-width="${s*.3}"/>`,k(e.x,e.z+u*.36,e.id,`#fff`,u*1.05),k(e.x,e.z+n+u*1.05,e.name+(e.phase?` · phase ${e.phase}`:``),`#fff`,u*.85))}}let p=t.width<=60?10:t.width<=150?20:50,h=-t.x0-p-s*2,g=-t.z0-s*2;i.push(`<line x1="${h}" x2="${h+p}" y1="${g}" y2="${g}" stroke="#fff" stroke-width="${s*.4}"/>`,k(h+p/2,g-s*.7,`${p} m`,`#fff`,u*.9)),n.innerHTML=i.join(``)}var H=new WeakMap;M(`#mg-tabs`).addEventListener(`click`,e=>{let t=e.target.closest(`button`);t&&(location.hash=t.dataset.id)}),M(`#mg-modes`).addEventListener(`click`,e=>{let t=e.target.closest(`button`);t&&(F=d.find(e=>e.id===t.dataset.mode),S.querySelectorAll(`#mg-modes button`).forEach(e=>e.setAttribute(`aria-pressed`,String(e===t))),b())});for(let e of[`#mg-obj`,`#mg-heat`,`#mg-grid`])M(e).addEventListener(`change`,V);M(`#mg-planview`).addEventListener(`change`,()=>void b()),window.addEventListener(`hashchange`,()=>{let e=x.find(e=>e.id===location.hash.slice(1));e&&e!==N&&(R(e),M(`#maps`).scrollIntoView())}),M(`#mg-copy`).addEventListener(`click`,async e=>{let t=e.currentTarget;try{await navigator.clipboard.writeText(M(`#mg-snippet`).textContent??``),t.textContent=`Copied`}catch{t.textContent=`Select and copy`}}),R(N).then(async()=>{let e=[];for(let t of x){await z(t);let n=S.querySelector(`#mg-compare tr[data-id="${t.id}"]`),r=P(t),a=h(t);n.querySelector(`[data-cell=area]`).innerHTML=`${r.width} × ${r.depth} m<div class="mg-bar"></div>`,n.querySelector(`[data-cell=modes]`).textContent=a.map(e=>e.label).join(`, `),n.querySelector(`[data-cell=flags]`).textContent=[...new Set(a.map(e=>e.map.scoring===`ctf`?l(e.map).pickups.length:e.map.sectors.length))].join(` / `),e.push([n,r.width*r.depth])}let t=Math.max(1,...e.map(([,e])=>e));for(let[n,r]of e)n.querySelector(`.mg-bar`).style.width=`${Math.max(3,r/t*100)}%`});