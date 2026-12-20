import{u as Y,v as $,H as b,K as T,y as z,L as W,M as _,z as G,p as E,N as O,O as L,E as ee,C as Q,F as H,G as te,P as ae,Q as se,R as oe,S as ie}from"./map-plan-CpoZM3H8.js";const de=8,j={cooldown:1800,shellCount:de,scatterRadius:21},ne=450,B=59,N={reach:100},R={walk:4.5,sprint:7},S=document.getElementById("map-guide");Y();const g=e=>String(e??"").replace(/[&<>"']/g,a=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[a]),M=e=>ee[e.id],re=(e,a)=>{const d=M(e).factions.split(" · ");return a==="blue"?d[0]:d[1]??"Red"},v=e=>e==="blue"?"var(--blue)":e==="red"?"var(--red)":"var(--grey)",q=e=>`${Math.round(e/60*10)/10} min`,C=new Map,U=new Map,le=Promise.all($.map(async e=>{const a=async c=>{try{const i=await fetch(z(c));return i.ok?await i.json():void 0}catch{return}},[d,s]=await Promise.all([a(`map-guide/overheads/${e.id}.json`),a(`map-guide/heat/${e.id}.json`)]);d&&C.set(e.id,d),s&&U.set(e.id,s)}));function ce(e){for(const a of C.values())for(const d of a.images)if(d.ground===e)return{src:z(`map-guide/overheads/${d.file}`),commit:a.commit,rendered:a.rendered}}const he=e=>C.get(e)?.images.length?C.get(e):void 0;S.innerHTML=`
<header class="mg-head">
  <a class="back" href="${z("")}">← Back to the game</a>
  <h1>Map guide</h1>
  <p>Every battlefield seen from straight above, with its flags, phases, spawns and capture the flag points drawn from the game's own map data. Below the maps: the rules a new map follows, the numbers to design around, and how a map is written and added in the code.</p>
  <nav class="mg-nav" aria-label="Sections"><a href="#maps">Maps</a><a href="#compare">All maps compared</a><a href="#rules">Design rules</a><a href="#numbers">Numbers</a><a href="#code">How a map is built</a><a href="${z("map-editor/")}">Map editor ↗</a></nav>
</header>
<section id="maps">
  <div class="mg-tabs" id="mg-tabs" role="toolbar" aria-label="Choose a map">${$.map(e=>`<button type="button" data-id="${e.id}" aria-pressed="false"><img src="${z(`previews/${e.id}.jpg`)}" alt="" width="128" height="72" loading="lazy"><span>${g(e.name)}</span></button>`).join("")}</div>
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
      <p class="mg-key"><span><i style="background:var(--blue)"></i>Blue team (first army named)</span><span><i style="background:var(--red)"></i>Red team</span><span><i style="background:var(--grey)"></i>Neutral flag</span><span>Circle: ${b.radius} m capture radius · dashed line: edge of the play area · up is north (−z) · P1: phase 1</span></p>
      <p class="mg-note" id="mg-note"></p>
    </div>
    <div class="mg-info" id="mg-info"></div>
  </div>
</section>
<section id="compare">
  <h2>All maps compared</h2>
  <p>The play area is the fought-over rectangle inside the boundary wire; the terrain runs a little further as a dead zone that bots never use and players are shelled in. The bar compares play areas.</p>
  <div class="mg-scroll"><table id="mg-compare"><thead><tr><th>Map</th><th>Setting</th><th>Play area</th><th>A side</th><th>Modes</th><th>Flags</th></tr></thead><tbody>${$.map(e=>`<tr data-id="${e.id}"><td><a href="#${e.id}">${g(e.name)}</a></td><td>${g(M(e).setting)}</td><td class="n" data-cell="area">…</td><td class="n">${W[e.id]}</td><td data-cell="modes">…</td><td class="n" data-cell="flags">…</td></tr>`).join("")}</tbody></table></div>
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
    <div><b>${R.walk} m/s</b><span>walking; ${R.sprint} m/s sprinting. 100 m of open ground takes ${Math.round(100/R.sprint)} s at a sprint.</span></div>
    <div><b>${b.radius} m</b><span>flag capture radius (within ${b.heightTolerance} m of height); one soldier takes a flag in ${b.captureTicks/30} s.</span></div>
    <div><b>${B}-${N.reach} m</b><span>how far bots pick and fire at targets: ${B} m through woods, streets and clutter, up to ${N.reach} m across open ground. Rounds fly on to ${ne} m, so long sight lines favour players.</span></div>
    <div><b>${_/30} s</b><span>to redeploy after falling (an attack's defender may wait longer).</span></div>
    <div><b>${b.scoreLimit} / ${b.largeScoreLimit}</b><span>domination points to win; ${b.largeScoreLimit} on maps with ${b.largeFlags} or more flags.</span></div>
    <div><b>${T.captureLimit}</b><span>captures win capture the flag unless a map sets its own. Pickup radius ${T.pickupRadius} m, drop point ${T.dropRadius} m.</span></div>
    <div><b>${j.scatterRadius} m</b><span>an artillery strike's spread: ${j.shellCount} shells, one strike a side every ${j.cooldown/30} s.</span></div>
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
        <li>Career insignia, the fronts map and the landing (<code>src/career.ts</code>, <code>src/fronts-map.ts</code>, <code>src/landing-shell.ts</code>).</li>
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
</section>`;const p=e=>S.querySelector(e);let f=$.find(e=>e.id===location.hash.slice(1))??$.find(e=>e.id==="railhead")??$[0],k=[],w,A=0;const I=new Map;async function V(e,a){f=e;const d=++A;S.querySelectorAll("#mg-tabs button").forEach(s=>s.setAttribute("aria-pressed",String(s.dataset.id===e.id))),p("#mg-wait").hidden=!1,await G(e),await le,d===A&&(k=O(e),w=k.find(s=>s.id===a)??k[0],p("#mg-modes").innerHTML=k.map(s=>`<button type="button" data-mode="${s.id}" aria-pressed="${s===w}">${g(s.label)}</button>`).join(""),await P())}async function P(){if(!w)return;const e=A,a=w.map,d=Q(a),s=ce(H(a)),c=p("#mg-planview").checked||!s;p("#mg-frame").style.width=`min(100%, ${(74*d.width/d.height).toFixed(1)}vh)`,p("#mg-frame").style.aspectRatio=`${d.width} / ${d.height}`;const i=p("#mg-shot"),n=p("#mg-plan");if(!c&&s&&(i.src=s.src,i.alt=`${f.name} from straight above`),i.hidden=c,n.hidden=!c,c){const h=H(a);let m=I.get(h);if(m||(m=await te(a),I.set(h,m)),e!==A)return;n.width=m.width,n.height=m.height,n.getContext("2d").drawImage(m,0,0)}p("#mg-wait").hidden=!0;const r=!s&&he(f.id);p("#mg-planview").disabled=!s;const l=K(a);p("#mg-heat").disabled=!l,p("#mg-note").textContent=[s&&!c?`Picture rendered from the game at ${s.commit||"a recent build"} on ${s.rendered}.`:"",s?"":r?"The map has changed since its picture was rendered, so this is a plan drawn from today's map data. The picture is re-rendered with each release.":"No rendered picture of this layout yet, so this is a plan drawn from the map data.",l?`Bot heat: deaths over ${l.matches} seeded all-bot match${l.matches>1?"es":""}, about ${l.perMinute} a minute.`:"No bot heatmap for this layout yet."].filter(Boolean).join(" "),pe(),Z()}function K(e){const a=U.get(f.id)?.modes[w.id];return a&&a.layout===ae(e)?a:void 0}function pe(){const e=w.map,a=e.offensive,d=E(e),s=L(e),c=r=>{const l=e.sectors.find(h=>h.id===r);return l?`${l.id} ${l.name??""}`:r};let i;if(a){const r=a.zeroHour?` Zero hour: a ${a.zeroHour.bombardSeconds} s bombardment${a.zeroHour.creep?", then a creeping barrage":""}.`:"";i=`<h3>Attack and defend</h3><p class="mg-small">${g(re(f,a.attacker))} (${a.attacker}) attacks with ${a.pool.perSoldier} lives a man, plus ${a.pool.perPhase} a man for each phase taken; ${q(a.clock.start)} on the clock, ${q(a.clock.perPhase)} more per phase.${r}</p>
      <ul class="mg-list">${a.phases.map((l,h)=>`<li><b>Phase ${h+1}</b><span>${l.flags.map(c).map(g).join(", ")}</span></li>`).join("")}</ul>`}else if(e.scoring==="ctf"){const r=l=>`Pickups: ${g(s.pickups.filter(h=>h.team===l).map(h=>h.label).join(", "))}${s.pickups.some(h=>h.team===l&&h.drop)?" (flag and drop point)":`. Drop: ${g(s.drops.find(h=>h.team===l)?.label)}`}`;i=`<h3>Capture the flag</h3><p class="mg-small">Carry an enemy flag from its pickup to your own drop point. ${se(e)} captures win.</p>
      <ul class="mg-list"><li><b style="color:var(--blue)">Blue</b><span>${r("blue")}</span></li><li><b style="color:var(--red)">Red</b><span>${r("red")}</span></li></ul>`}else i=`<h3>${g(w.label)}</h3><p class="mg-small">Hold flags to score; ${oe(e)} points win.${e.homesHeld?" Each side starts holding its home flags.":""}</p>
      <ul class="mg-list">${s.flags.map(r=>`<li><b style="color:${v(r.side)}">${g(r.id)}</b><span>${g(r.name)}${r.side?` <small>(${r.side} home)</small>`:""}</span></li>`).join("")}</ul>`;const n=e.scoring==="ctf"?s.pickups.length:s.flags.length;p("#mg-info").innerHTML=`<h2>${g(f.name)}</h2><p class="mg-sub">${g(M(f).setting)}<br>${g(M(f).factions)}</p><p>${g(M(f).description)}</p>
    <div class="mg-facts"><div><b>${d.width} × ${d.depth} m</b><span>play area (terrain ${e.width} × ${e.depth})</span></div><div><b>${W[f.id]} a side</b><span>by default, up to ${e.maxTeamSize??50}</span></div>
    <div><b>${k.length}</b><span>${k.map(r=>g(r.label)).join(", ")}</span></div><div><b>${n}</b><span>${e.scoring==="ctf"?"flag points":"flags"} in this mode</span></div></div>
    <div class="mg-tags">${ie(e).map(([r,l])=>`<span class="${l?"on":""}">${l?g(r):"No "+g(r.toLowerCase())}</span>`).join("")}</div>${i}`}function Z(){const e=w.map,a=Q(e),d=p("#mg-ov"),s=L(e),c=E(e);d.setAttribute("viewBox",`${a.x0} ${a.z0} ${a.width} ${a.height}`);const i=Math.max(a.width,a.height)/110,n=Math.max(1.9,i*1.55),r=[],l=(t,o,u,J="#fff",D=n,X="middle")=>`<text x="${t}" y="${o}" fill="${J}" font-size="${D}" stroke-width="${D*.22}" text-anchor="${X}">${g(u)}</text>`,h=p("#mg-heat").checked?K(e):void 0;if(h&&r.push(`<image href="${me(h)}" x="${h.x0}" y="${h.z0}" width="${h.cols*h.cell}" height="${h.rows*h.cell}" preserveAspectRatio="none" opacity=".9"/>`),p("#mg-grid").checked){const t=a.width<=60?5:a.width<=150?10:25;for(let o=Math.ceil(a.x0/t)*t;o<=-a.x0;o+=t)r.push(`<line x1="${o}" x2="${o}" y1="${a.z0}" y2="${-a.z0}" stroke="#fff" stroke-opacity="${o?.22:.5}" stroke-width="${i*.12}"/>`,l(o,a.z0+n*1.1,o,"#fff",n*.8));for(let o=Math.ceil(a.z0/t)*t;o<=-a.z0;o+=t)r.push(`<line y1="${o}" y2="${o}" x1="${a.x0}" x2="${-a.x0}" stroke="#fff" stroke-opacity="${o?.22:.5}" stroke-width="${i*.12}"/>`,l(a.x0+n*.4,o-n*.25,o,"#fff",n*.8,"start"))}if(p("#mg-obj").checked){r.push(`<rect x="${-c.width/2}" y="${-c.depth/2}" width="${c.width}" height="${c.depth}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="${i*.18}" stroke-dasharray="${i} ${i*.7}"/>`);for(const t of s.spawns){const o=i*1.3,u=t.phases.length?`spawn P${t.phases.length>1?`${t.phases[0]}–${t.phases[t.phases.length-1]}`:t.phases[0]}`:"spawn";r.push(`<rect x="${t.x-o}" y="${t.z-o}" width="${2*o}" height="${2*o}" fill="${v(t.team)}" stroke="#fff" stroke-width="${i*.2}" transform="rotate(45 ${t.x} ${t.z})"/>`,l(t.x,t.team==="red"?t.z-o-n*.45:t.z+o+n*1.1,u,v(t.team),n*.85))}for(const t of s.deployments)r.push(`<circle cx="${t.x}" cy="${t.z}" r="${i*.8}" fill="none" stroke="#fff" stroke-width="${i*.2}"/>`,l(t.x,t.z-i*1.2,t.label,"#fff",n*.75));for(const t of s.vehicles)r.push(`<circle cx="${t.x}" cy="${t.z}" r="${i*.85}" fill="${v(t.team)}" stroke="#fff" stroke-width="${i*.15}"/>`,l(t.x,t.z+i+n,t.label,t.team?v(t.team):"#fff",n*.8));for(const t of s.pickups){const o=v(t.team),u=i*2.2;r.push(`<line x1="${t.x}" y1="${t.z+u*.6}" x2="${t.x}" y2="${t.z-u}" stroke="#fff" stroke-width="${i*.22}"/><path d="M${t.x} ${t.z-u} l${u*.9} ${u*.32} l${-u*.9} ${u*.32}z" fill="${o}" stroke="#fff" stroke-width="${i*.1}"/>`,l(t.x,t.z+u*.6+n,t.label+(t.drop?" (flag and drop)":""),o,n*.85))}for(const t of s.drops){const o=i*2;r.push(`<rect x="${t.x-o}" y="${t.z-o}" width="${2*o}" height="${2*o}" fill="none" stroke="${v(t.team)}" stroke-width="${i*.35}"/>`,l(t.x,t.z-o-n*.4,`drop: ${t.label}`,v(t.team),n*.85))}for(const t of s.flags){const o=v(t.side),u=Math.max(b.radius,i*1.4);r.push(`<circle cx="${t.x}" cy="${t.z}" r="${u}" fill="${o}" fill-opacity=".28" stroke="${o}" stroke-width="${i*.3}"/>`,l(t.x,t.z+n*.36,t.id,"#fff",n*1.05),l(t.x,t.z+u+n*1.05,t.name+(t.phase?` · phase ${t.phase}`:""),"#fff",n*.85))}}const m=a.width<=60?10:a.width<=150?20:50,y=-a.x0-m-i*2,x=-a.z0-i*2;r.push(`<line x1="${y}" x2="${y+m}" y1="${x}" y2="${x}" stroke="#fff" stroke-width="${i*.4}"/>`,l(y+m/2,x-i*.7,`${m} m`,"#fff",n*.9)),d.innerHTML=r.join("")}const F=new WeakMap;function me(e){const a=F.get(e);if(a)return a;const d=6,s=document.createElement("canvas"),c=document.createElement("canvas");s.width=e.cols,s.height=e.rows;const i=Math.max(1,...e.deaths),n=s.getContext("2d"),r=n.createImageData(e.cols,e.rows);e.deaths.forEach((t,o)=>{r.data[o*4+3]=Math.round(t/i*255)}),n.putImageData(r,0,0),c.width=e.cols*d,c.height=e.rows*d;const l=c.getContext("2d");l.filter=`blur(${d*.8}px)`,l.imageSmoothingEnabled=!0,l.drawImage(s,0,0,c.width,c.height);const h=l.getImageData(0,0,c.width,c.height),m=h.data;let y=1;for(let t=3;t<m.length;t+=4)y=Math.max(y,m[t]);for(let t=0;t<m.length;t+=4){const o=Math.min(1,m[t+3]/y*1.15);m[t]=255,m[t+1]=Math.round(230*(1-o)+30*o),m[t+2]=Math.round(60*(1-o)),m[t+3]=Math.round(Math.min(1,o*1.6)**.8*210)}l.filter="none",l.putImageData(h,0,0);const x=c.toDataURL();return F.set(e,x),x}p("#mg-tabs").addEventListener("click",e=>{const a=e.target.closest("button");a&&(location.hash=a.dataset.id)});p("#mg-modes").addEventListener("click",e=>{const a=e.target.closest("button");a&&(w=k.find(d=>d.id===a.dataset.mode),S.querySelectorAll("#mg-modes button").forEach(d=>d.setAttribute("aria-pressed",String(d===a))),P())});for(const e of["#mg-obj","#mg-heat","#mg-grid"])p(e).addEventListener("change",Z);p("#mg-planview").addEventListener("change",()=>{P()});window.addEventListener("hashchange",()=>{const e=$.find(a=>a.id===location.hash.slice(1));e&&e!==f&&(V(e),p("#maps").scrollIntoView())});p("#mg-copy").addEventListener("click",async e=>{const a=e.currentTarget;try{await navigator.clipboard.writeText(p("#mg-snippet").textContent??""),a.textContent="Copied"}catch{a.textContent="Select and copy"}});V(f).then(async()=>{const e=[];for(const d of $){await G(d);const s=S.querySelector(`#mg-compare tr[data-id="${d.id}"]`),c=E(d),i=O(d);s.querySelector("[data-cell=area]").innerHTML=`${c.width} × ${c.depth} m<div class="mg-bar"></div>`,s.querySelector("[data-cell=modes]").textContent=i.map(n=>n.label).join(", "),s.querySelector("[data-cell=flags]").textContent=[...new Set(i.map(n=>n.map.scoring==="ctf"?L(n.map).pickups.length:n.map.sectors.length))].join(" / "),e.push([s,c.width*c.depth])}const a=Math.max(1,...e.map(([,d])=>d));for(const[d,s]of e)d.querySelector(".mg-bar").style.width=`${Math.max(3,s/a*100)}%`});
