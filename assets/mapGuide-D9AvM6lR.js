import{A as e,C as t,I as n,O as r,_ as i,a,g as o,h as s,i as c,m as l,n as u,o as d,r as f,s as p,t as m,v as h,x as g,y as _,z as v}from"./map-guide-data-jiGWlPR9.js";var y={reach:100,from:60,step:50,per:1},b={walk:4.5,sprint:7},x=document.getElementById(`map-guide`);v();var S=e=>String(e??``).replace(/[&<>"']/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`,"'":`&#39;`})[e]),C=e=>o[e.id],w=(e,t)=>{let n=C(e).factions.split(` · `);return t===`blue`?n[0]:n[1]??`Red`},T=e=>e===`blue`?`var(--blue)`:e===`red`?`var(--red)`:`var(--grey)`,E=e=>`${Math.round(e/60*10)/10} min`,D=new Map,O=new Map,k=Promise.all(_.map(async e=>{let t=async e=>{try{let t=await fetch(h(e));return t.ok?await t.json():void 0}catch{}},[n,r]=await Promise.all([t(`map-guide/overheads/${e.id}.json`),t(`map-guide/heat/${e.id}.json`)]);n&&D.set(e.id,n),r&&O.set(e.id,r)}));function A(e){for(let t of D.values())for(let n of t.images)if(n.ground===e)return{src:h(`map-guide/overheads/${n.file}`),commit:t.commit,rendered:t.rendered}}var j=e=>D.get(e)?.images.length?D.get(e):void 0;x.innerHTML=`
<header class="mg-head">
  <a class="back" href="${h(``)}">← Back to the game</a>
  <h1>Map guide</h1>
  <p>Every battlefield seen from straight above, with its flags, phases, spawns and capture the flag points drawn from the game's own map data. Below the maps: the rules a new map follows, the numbers to design around, and how a map is written and added in the code.</p>
  <nav class="mg-nav" aria-label="Sections"><a href="#maps">Maps</a><a href="#compare">All maps compared</a><a href="#rules">Design rules</a><a href="#numbers">Numbers</a><a href="#code">How a map is built</a><a href="${h(`map-editor/`)}">Map editor ↗</a></nav>
</header>
<section id="maps">
  <div class="mg-tabs" id="mg-tabs" role="toolbar" aria-label="Choose a map">${_.map(e=>`<button type="button" data-id="${e.id}" aria-pressed="false"><img src="${h(`previews/${e.id}.jpg`)}" alt="" width="128" height="72" loading="lazy"><span>${S(e.name)}</span></button>`).join(``)}</div>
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
      <p class="mg-key"><span><i style="background:var(--blue)"></i>Blue team (first army named)</span><span><i style="background:var(--red)"></i>Red team</span><span><i style="background:var(--grey)"></i>Neutral flag</span><span>Circle: ${r.radius} m capture radius · dashed line: edge of the play area · up is north (−z) · P1: phase 1</span></p>
      <p class="mg-note" id="mg-note"></p>
    </div>
    <div class="mg-info" id="mg-info"></div>
  </div>
</section>
<section id="compare">
  <h2>All maps compared</h2>
  <p>The play area is the fought-over rectangle inside the boundary wire; the terrain runs a little further as a dead zone that bots never use and players are shelled in. The bar compares play areas.</p>
  <div class="mg-scroll"><table id="mg-compare"><thead><tr><th>Map</th><th>Setting</th><th>Play area</th><th>A side</th><th>Modes</th><th>Flags</th></tr></thead><tbody>${_.map(e=>`<tr data-id="${e.id}"><td><a href="#${e.id}">${S(e.name)}</a></td><td>${S(C(e).setting)}</td><td class="n" data-cell="area">…</td><td class="n">${i[e.id]}</td><td data-cell="modes">…</td><td class="n" data-cell="flags">…</td></tr>`).join(``)}</tbody></table></div>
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
    <div><b>${b.walk} m/s</b><span>walking; ${b.sprint} m/s sprinting. 100 m of open ground takes ${Math.round(100/b.sprint)} s at a sprint.</span></div>
    <div><b>${r.radius} m</b><span>flag capture radius (within ${r.heightTolerance} m of height); one soldier takes a flag in ${r.captureTicks/30} s.</span></div>
    <div><b>59-${y.reach} m</b><span>how far bots pick and fire at targets: 59 m through woods, streets and clutter, up to ${y.reach} m across open ground. Rounds fly on to 450 m, so long sight lines favour players.</span></div>
    <div><b>3 s</b><span>to redeploy after falling (an attack's defender may wait longer).</span></div>
    <div><b>${r.scoreLimit} / ${r.largeScoreLimit}</b><span>domination points to win; ${r.largeScoreLimit} on maps with ${r.largeFlags} or more flags.</span></div>
    <div><b>${t.captureLimit}</b><span>captures win capture the flag unless a map sets its own. Pickup radius ${t.pickupRadius} m, drop point ${t.dropRadius} m.</span></div>
    <div><b>${g.scatterRadius} m</b><span>an artillery strike's spread: ${g.shellCount} shells, one strike a side every ${g.cooldown/30} s.</span></div>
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
        <li>Add the id to the <code>MapDefinition["id"]</code> union in <code>src/map.ts</code> and the map to <code>battlefields</code> in <code>src/battlefields.ts</code> (the bot progress tests and this guide pick it up from there).</li>
        <li>Card text and team size in <code>src/battlefield-info.ts</code>.</li>
        <li>Look in <code>src/map-look.ts</code>, wind in <code>src/wind.ts</code>, ground scatter in <code>src/ground-scatter.ts</code>, aircraft and rats in <code>src/sky-life.ts</code>.</li>
        <li>Career insignia, the fronts map and the website (<code>src/career.ts</code>, <code>src/fronts-map.ts</code>, <code>src/site/catalogue.ts</code>).</li>
        <li>Co-op: the protocol's map names, the Worker's map loader and the co-op simulation list.</li>
        <li>Render review maps and <code>tools/render-timings.json</code>; the picker card (<code>tools/map-preview-shots.mjs</code>, <code>public/previews/</code>); a survey pose in <code>src/main.ts</code>.</li>
        <li>This guide's picture: <code>node tools/map-overheads.mjs dist public/map-guide/overheads &lt;id&gt;</code> after a build, and optionally its bot heatmap with <code>node tools/map-guide-heat.mjs &lt;id&gt;</code>.</li>
        <li>The about list in <code>index.html</code>.</li>
      </ol>
    </div>
    <div>
      <h3>Checking a map</h3>
      <p>After <code>npm ci</code> and <code>npm run dev</code>: <code>?map=railhead</code> plays a map, <code>&amp;mode=domination</code> or <code>&amp;mode=ctf</code> picks a mode, and <code>&amp;overview</code> gives the straight-down view these pictures use.</p>
      <p><code>npm run analytics -- --maps railhead --seeds 1-4</code> plays seeded all-bot matches headless and reports where soldiers stand, fight and die, how long flags are held and who wins. Bots show flow and funnels, not what feels fun. <code>npm test</code> includes bot progress tests that play every map in every mode.</p>
      <p>To suggest a change, turn on <b>Grid</b>, screenshot the map and draw on it. Give positions as x, z in metres, name the mode and phase, and say what a player should feel there.</p>
    </div>
  </div>
</section>`;var M=e=>x.querySelector(e),N=_.find(e=>e.id===location.hash.slice(1))??_.find(e=>e.id===`railhead`)??_[0],P=[],F,I=0,L=new Map;async function R(t,n){N=t;let r=++I;x.querySelectorAll(`#mg-tabs button`).forEach(e=>e.setAttribute(`aria-pressed`,String(e.dataset.id===t.id))),M(`#mg-wait`).hidden=!1,await e(t),await k,r===I&&(P=d(t),F=P.find(e=>e.id===n)??P[0],M(`#mg-modes`).innerHTML=P.map(e=>`<button type="button" data-mode="${e.id}" aria-pressed="${e===F}">${S(e.label)}</button>`).join(``),await z())}async function z(){if(!F)return;let e=I,t=F.map,n=s(t),r=A(f(t)),i=M(`#mg-planview`).checked||!r;M(`#mg-frame`).style.width=`min(100%, ${(74*n.width/n.height).toFixed(1)}vh)`,M(`#mg-frame`).style.aspectRatio=`${n.width} / ${n.height}`;let a=M(`#mg-shot`),o=M(`#mg-plan`);if(!i&&r&&(a.src=r.src,a.alt=`${N.name} from straight above`),a.hidden=i,o.hidden=!i,i){let n=f(t),r=L.get(n);if(r||(r=await l(t),L.set(n,r)),e!==I)return;o.width=r.width,o.height=r.height,o.getContext(`2d`).drawImage(r,0,0)}M(`#mg-wait`).hidden=!0;let c=!r&&j(N.id);M(`#mg-planview`).disabled=!r;let u=B(t);M(`#mg-heat`).disabled=!u,M(`#mg-note`).textContent=[r&&!i?`Picture rendered from the game at ${r.commit||`a recent build`} on ${r.rendered}.`:``,r?``:c?`The map has changed since its picture was rendered, so this is a plan drawn from today's map data. The picture is re-rendered with each release.`:`No rendered picture of this layout yet, so this is a plan drawn from the map data.`,u?`Bot heat: deaths over ${u.matches} seeded all-bot match${u.matches>1?`es`:``}, about ${u.perMinute} a minute.`:`No bot heatmap for this layout yet.`].filter(Boolean).join(` `),V(),H()}function B(e){let t=O.get(N.id)?.modes[F.id];return t&&t.layout===p(e)?t:void 0}function V(){let e=F.map,t=e.offensive,r=n(e),o=a(e),s=t=>{let n=e.sectors.find(e=>e.id===t);return n?`${n.id} ${n.name??``}`:t},l;if(t){let e=t.zeroHour?` Zero hour: a ${t.zeroHour.bombardSeconds} s bombardment${t.zeroHour.creep?`, then a creeping barrage`:``}.`:``;l=`<h3>Attack and defend</h3><p class="mg-small">${S(w(N,t.attacker))} (${t.attacker}) attacks with ${t.pool.perSoldier} lives a man, plus ${t.pool.perPhase} a man for each phase taken; ${E(t.clock.start)} on the clock, ${E(t.clock.perPhase)} more per phase.${e}</p>
      <ul class="mg-list">${t.phases.map((e,t)=>`<li><b>Phase ${t+1}</b><span>${e.flags.map(s).map(S).join(`, `)}</span></li>`).join(``)}</ul>`}else if(e.scoring===`ctf`){let t=e=>`Pickups: ${S(o.pickups.filter(t=>t.team===e).map(e=>e.label).join(`, `))}${o.pickups.some(t=>t.team===e&&t.drop)?` (flag and drop point)`:`. Drop: ${S(o.drops.find(t=>t.team===e)?.label)}`}`;l=`<h3>Capture the flag</h3><p class="mg-small">Carry an enemy flag from its pickup to your own drop point. ${m(e)} captures win.</p>
      <ul class="mg-list"><li><b style="color:var(--blue)">Blue</b><span>${t(`blue`)}</span></li><li><b style="color:var(--red)">Red</b><span>${t(`red`)}</span></li></ul>`}else l=`<h3>${S(F.label)}</h3><p class="mg-small">Hold flags to score; ${u(e)} points win.${e.homesHeld?` Each side starts holding its home flags.`:``}</p>
      <ul class="mg-list">${o.flags.map(e=>`<li><b style="color:${T(e.side)}">${S(e.id)}</b><span>${S(e.name)}${e.side?` <small>(${e.side} home)</small>`:``}</span></li>`).join(``)}</ul>`;let d=e.scoring===`ctf`?o.pickups.length:o.flags.length;M(`#mg-info`).innerHTML=`<h2>${S(N.name)}</h2><p class="mg-sub">${S(C(N).setting)}<br>${S(C(N).factions)}</p><p>${S(C(N).description)}</p>
    <div class="mg-facts"><div><b>${r.width} × ${r.depth} m</b><span>play area (terrain ${e.width} × ${e.depth})</span></div><div><b>${i[N.id]} a side</b><span>by default, up to ${e.maxTeamSize??50}</span></div>
    <div><b>${P.length}</b><span>${P.map(e=>S(e.label)).join(`, `)}</span></div><div><b>${d}</b><span>${e.scoring===`ctf`?`flag points`:`flags`} in this mode</span></div></div>
    <div class="mg-tags">${c(e).map(([e,t])=>`<span class="${t?`on`:``}">${t?S(e):`No `+S(e.toLowerCase())}</span>`).join(``)}</div>${l}`}function H(){let e=F.map,t=s(e),i=M(`#mg-ov`),o=a(e),c=n(e);i.setAttribute(`viewBox`,`${t.x0} ${t.z0} ${t.width} ${t.height}`);let l=Math.max(t.width,t.height)/110,u=Math.max(1.9,l*1.55),d=[],f=(e,t,n,r=`#fff`,i=u,a=`middle`)=>`<text x="${e}" y="${t}" fill="${r}" font-size="${i}" stroke-width="${i*.22}" text-anchor="${a}">${S(n)}</text>`,p=M(`#mg-heat`).checked?B(e):void 0;if(p&&d.push(`<image href="${W(p)}" x="${p.x0}" y="${p.z0}" width="${p.cols*p.cell}" height="${p.rows*p.cell}" preserveAspectRatio="none" opacity=".9"/>`),M(`#mg-grid`).checked){let e=t.width<=60?5:t.width<=150?10:25;for(let n=Math.ceil(t.x0/e)*e;n<=-t.x0;n+=e)d.push(`<line x1="${n}" x2="${n}" y1="${t.z0}" y2="${-t.z0}" stroke="#fff" stroke-opacity="${n?.22:.5}" stroke-width="${l*.12}"/>`,f(n,t.z0+u*1.1,n,`#fff`,u*.8));for(let n=Math.ceil(t.z0/e)*e;n<=-t.z0;n+=e)d.push(`<line y1="${n}" y2="${n}" x1="${t.x0}" x2="${-t.x0}" stroke="#fff" stroke-opacity="${n?.22:.5}" stroke-width="${l*.12}"/>`,f(t.x0+u*.4,n-u*.25,n,`#fff`,u*.8,`start`))}if(M(`#mg-obj`).checked){d.push(`<rect x="${-c.width/2}" y="${-c.depth/2}" width="${c.width}" height="${c.depth}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="${l*.18}" stroke-dasharray="${l} ${l*.7}"/>`);for(let e of o.spawns){let t=l*1.3,n=e.phases.length?`spawn P${e.phases.length>1?`${e.phases[0]}–${e.phases[e.phases.length-1]}`:e.phases[0]}`:`spawn`;d.push(`<rect x="${e.x-t}" y="${e.z-t}" width="${2*t}" height="${2*t}" fill="${T(e.team)}" stroke="#fff" stroke-width="${l*.2}" transform="rotate(45 ${e.x} ${e.z})"/>`,f(e.x,e.team===`red`?e.z-t-u*.45:e.z+t+u*1.1,n,T(e.team),u*.85))}for(let e of o.deployments)d.push(`<circle cx="${e.x}" cy="${e.z}" r="${l*.8}" fill="none" stroke="#fff" stroke-width="${l*.2}"/>`,f(e.x,e.z-l*1.2,e.label,`#fff`,u*.75));for(let e of o.vehicles)d.push(`<circle cx="${e.x}" cy="${e.z}" r="${l*.85}" fill="${T(e.team)}" stroke="#fff" stroke-width="${l*.15}"/>`,f(e.x,e.z+l+u,e.label,e.team?T(e.team):`#fff`,u*.8));for(let e of o.pickups){let t=T(e.team),n=l*2.2;d.push(`<line x1="${e.x}" y1="${e.z+n*.6}" x2="${e.x}" y2="${e.z-n}" stroke="#fff" stroke-width="${l*.22}"/><path d="M${e.x} ${e.z-n} l${n*.9} ${n*.32} l${-n*.9} ${n*.32}z" fill="${t}" stroke="#fff" stroke-width="${l*.1}"/>`,f(e.x,e.z+n*.6+u,e.label+(e.drop?` (flag and drop)`:``),t,u*.85))}for(let e of o.drops){let t=l*2;d.push(`<rect x="${e.x-t}" y="${e.z-t}" width="${2*t}" height="${2*t}" fill="none" stroke="${T(e.team)}" stroke-width="${l*.35}"/>`,f(e.x,e.z-t-u*.4,`drop: ${e.label}`,T(e.team),u*.85))}for(let e of o.flags){let t=T(e.side),n=Math.max(r.radius,l*1.4);d.push(`<circle cx="${e.x}" cy="${e.z}" r="${n}" fill="${t}" fill-opacity=".28" stroke="${t}" stroke-width="${l*.3}"/>`,f(e.x,e.z+u*.36,e.id,`#fff`,u*1.05),f(e.x,e.z+n+u*1.05,e.name+(e.phase?` · phase ${e.phase}`:``),`#fff`,u*.85))}}let m=t.width<=60?10:t.width<=150?20:50,h=-t.x0-m-l*2,g=-t.z0-l*2;d.push(`<line x1="${h}" x2="${h+m}" y1="${g}" y2="${g}" stroke="#fff" stroke-width="${l*.4}"/>`,f(h+m/2,g-l*.7,`${m} m`,`#fff`,u*.9)),i.innerHTML=d.join(``)}var U=new WeakMap;function W(e){let t=U.get(e);if(t)return t;let n=document.createElement(`canvas`),r=document.createElement(`canvas`);n.width=e.cols,n.height=e.rows;let i=Math.max(1,...e.deaths),a=n.getContext(`2d`),o=a.createImageData(e.cols,e.rows);e.deaths.forEach((e,t)=>{o.data[t*4+3]=Math.round(e/i*255)}),a.putImageData(o,0,0),r.width=e.cols*6,r.height=e.rows*6;let s=r.getContext(`2d`);s.filter=`blur(${6*.8}px)`,s.imageSmoothingEnabled=!0,s.drawImage(n,0,0,r.width,r.height);let c=s.getImageData(0,0,r.width,r.height),l=c.data,u=1;for(let e=3;e<l.length;e+=4)u=Math.max(u,l[e]);for(let e=0;e<l.length;e+=4){let t=Math.min(1,l[e+3]/u*1.15);l[e]=255,l[e+1]=Math.round(230*(1-t)+30*t),l[e+2]=Math.round(60*(1-t)),l[e+3]=Math.round(Math.min(1,t*1.6)**.8*210)}s.filter=`none`,s.putImageData(c,0,0);let d=r.toDataURL();return U.set(e,d),d}M(`#mg-tabs`).addEventListener(`click`,e=>{let t=e.target.closest(`button`);t&&(location.hash=t.dataset.id)}),M(`#mg-modes`).addEventListener(`click`,e=>{let t=e.target.closest(`button`);t&&(F=P.find(e=>e.id===t.dataset.mode),x.querySelectorAll(`#mg-modes button`).forEach(e=>e.setAttribute(`aria-pressed`,String(e===t))),z())});for(let e of[`#mg-obj`,`#mg-heat`,`#mg-grid`])M(e).addEventListener(`change`,H);M(`#mg-planview`).addEventListener(`change`,()=>void z()),window.addEventListener(`hashchange`,()=>{let e=_.find(e=>e.id===location.hash.slice(1));e&&e!==N&&(R(e),M(`#maps`).scrollIntoView())}),M(`#mg-copy`).addEventListener(`click`,async e=>{let t=e.currentTarget;try{await navigator.clipboard.writeText(M(`#mg-snippet`).textContent??``),t.textContent=`Copied`}catch{t.textContent=`Select and copy`}}),R(N).then(async()=>{let t=[];for(let r of _){await e(r);let i=x.querySelector(`#mg-compare tr[data-id="${r.id}"]`),o=n(r),s=d(r);i.querySelector(`[data-cell=area]`).innerHTML=`${o.width} × ${o.depth} m<div class="mg-bar"></div>`,i.querySelector(`[data-cell=modes]`).textContent=s.map(e=>e.label).join(`, `),i.querySelector(`[data-cell=flags]`).textContent=[...new Set(s.map(e=>e.map.scoring===`ctf`?a(e.map).pickups.length:e.map.sectors.length))].join(` / `),t.push([i,o.width*o.depth])}let r=Math.max(1,...t.map(([,e])=>e));for(let[e,n]of t)e.querySelector(`.mg-bar`).style.width=`${Math.max(3,n/r*100)}%`});