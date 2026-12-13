// The map guide (map-guide/index.html): every battlefield from straight
// above, with its flags, phases, spawns and capture the flag points drawn
// from the map definitions themselves, so it can't drift from the game.
// The pictures are rendered by tools/map-overheads.mjs and the bot heatmaps
// by tools/map-guide-heat.mjs (both refreshed by the README media workflow);
// each carries a stamp of the layout it shows, and the guide uses it only
// while that still matches. Otherwise it draws a plan from the map data.
import "./map-guide.css";
import { showBuildVersion } from "./build-version";
import { battlefields } from "./battlefields";
import { battlefieldInfo, battlefieldTeamSize } from "./battlefield-info";
import { ctfRules } from "./ctf";
import { dominationRules } from "./domination";
import { prepareMap } from "./lazy-map";
import { groundHeight, playArea, type MapDefinition } from "./map";
import {
  ctfTarget, dominationTarget, groundStamp, guideFeatures, guideMarks, guideModes, layoutStamp, overheadFrame,
  type GuideMode, type Team,
} from "./map-guide-data";
import { publicAsset } from "./public-assets";
import { yieldToBrowser } from "./sliced-work";
import { artilleryRules } from "./artillery";
import { botEngagementCap, projectileRange, strideRules } from "./simulation";
import { redeployTicks } from "./offensive";

type Overheads = { map: string; commit: string; rendered: string; images: { file: string; ground: string; modes: string[] }[] };
type Heat = { map: string; commit: string; modes: Record<string, { layout: string; cell: number; x0: number; z0: number; cols: number; rows: number; deaths: number[]; matches: number; perMinute: number }> };

const root = document.getElementById("map-guide")!;
showBuildVersion();
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const info = (m: MapDefinition) => battlefieldInfo[m.id];
const army = (m: MapDefinition, team: Team) => { const f = info(m).factions.split(" · "); return team === "blue" ? f[0] : f[1] ?? "Red"; };
const teamColour = (t: Team | null | undefined) => (t === "blue" ? "var(--blue)" : t === "red" ? "var(--red)" : "var(--grey)");
const minutes = (s: number) => `${Math.round((s / 60) * 10) / 10} min`;

// Pictures and heatmaps: one small manifest per map, fetched once.
const overheads = new Map<string, Overheads>(), heats = new Map<string, Heat>();
const manifests = Promise.all(battlefields.map(async (m) => {
  const get = async <T>(path: string) => { try { const r = await fetch(publicAsset(path)); return r.ok ? ((await r.json()) as T) : undefined; } catch { return undefined; } };
  const [o, h] = await Promise.all([get<Overheads>(`map-guide/overheads/${m.id}.json`), get<Heat>(`map-guide/heat/${m.id}.json`)]);
  if (o) overheads.set(m.id, o);
  if (h) heats.set(m.id, h);
}));
// Any map's picture of the same ground serves (Ypres at night shows Ypres by day).
function pictureFor(ground: string) {
  for (const o of overheads.values()) for (const i of o.images) if (i.ground === ground) return { src: publicAsset(`map-guide/overheads/${i.file}`), commit: o.commit, rendered: o.rendered };
  return undefined;
}
const anyPicture = (id: string) => overheads.get(id)?.images.length ? overheads.get(id)! : undefined;

root.innerHTML = `
<header class="mg-head">
  <a class="back" href="${publicAsset("")}">← Back to the game</a>
  <h1>Map guide</h1>
  <p>Every battlefield seen from straight above, with its flags, phases, spawns and capture the flag points drawn from the game's own map data. Below the maps: the rules a new map follows, the numbers to design around, and how a map is written and added in the code.</p>
  <nav class="mg-nav" aria-label="Sections"><a href="#maps">Maps</a><a href="#compare">All maps compared</a><a href="#rules">Design rules</a><a href="#numbers">Numbers</a><a href="#code">How a map is built</a></nav>
</header>
<section id="maps">
  <div class="mg-tabs" id="mg-tabs" role="toolbar" aria-label="Choose a map">${battlefields.map((m) => `<button type="button" data-id="${m.id}" aria-pressed="false"><img src="${publicAsset(`previews/${m.id}.jpg`)}" alt="" width="128" height="72" loading="lazy"><span>${esc(m.name)}</span></button>`).join("")}</div>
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
      <p class="mg-key"><span><i style="background:var(--blue)"></i>Blue team (first army named)</span><span><i style="background:var(--red)"></i>Red team</span><span><i style="background:var(--grey)"></i>Neutral flag</span><span>Circle: ${dominationRules.radius} m capture radius · dashed line: edge of the play area · up is north (−z) · P1: phase 1</span></p>
      <p class="mg-note" id="mg-note"></p>
    </div>
    <div class="mg-info" id="mg-info"></div>
  </div>
</section>
<section id="compare">
  <h2>All maps compared</h2>
  <p>The play area is the fought-over rectangle inside the boundary wire; the terrain runs a little further as a dead zone that bots never use and players are shelled in. The bar compares play areas.</p>
  <div class="mg-scroll"><table id="mg-compare"><thead><tr><th>Map</th><th>Setting</th><th>Play area</th><th>A side</th><th>Modes</th><th>Flags</th></tr></thead><tbody>${battlefields.map((m) => `<tr data-id="${m.id}"><td><a href="#${m.id}">${esc(m.name)}</a></td><td>${esc(info(m).setting)}</td><td class="n" data-cell="area">…</td><td class="n">${battlefieldTeamSize[m.id]}</td><td data-cell="modes">…</td><td class="n" data-cell="flags">…</td></tr>`).join("")}</tbody></table></div>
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
    <div><b>${strideRules.walk} m/s</b><span>walking; ${strideRules.sprint} m/s sprinting. 100 m of open ground takes ${Math.round(100 / strideRules.sprint)} s at a sprint.</span></div>
    <div><b>${dominationRules.radius} m</b><span>flag capture radius (within ${dominationRules.heightTolerance} m of height); one soldier takes a flag in ${dominationRules.captureTicks / 30} s.</span></div>
    <div><b>${botEngagementCap} m</b><span>how far bots pick and fire at targets. Rounds fly on to ${projectileRange} m, so long sight lines favour players.</span></div>
    <div><b>${redeployTicks / 30} s</b><span>to redeploy after falling (an attack's defender may wait longer).</span></div>
    <div><b>${dominationRules.scoreLimit} / ${dominationRules.largeScoreLimit}</b><span>domination points to win; ${dominationRules.largeScoreLimit} on maps with ${dominationRules.largeFlags} or more flags.</span></div>
    <div><b>${ctfRules.captureLimit}</b><span>captures win capture the flag unless a map sets its own. Pickup radius ${ctfRules.pickupRadius} m, drop point ${ctfRules.dropRadius} m.</span></div>
    <div><b>${artilleryRules.scatterRadius} m</b><span>an artillery strike's spread: ${artilleryRules.shellCount} shells, one strike a side every ${artilleryRules.cooldown / 30} s.</span></div>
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
        <li>The about list in <code>index.html</code> and the default-brain list in <code>src/bot-brain-default.test.ts</code>.</li>
      </ol>
    </div>
    <div>
      <h3>Checking a map</h3>
      <p>After <code>npm ci</code> and <code>npm run dev</code>: <code>?map=railhead</code> plays a map, <code>&amp;mode=domination</code> or <code>&amp;mode=ctf</code> picks a mode, and <code>&amp;overview</code> gives the straight-down view these pictures use.</p>
      <p><code>npm run analytics -- --maps railhead --seeds 1-4</code> plays seeded all-bot matches headless and reports where soldiers stand, fight and die, how long flags are held and who wins. Bots show flow and funnels, not what feels fun. <code>npm test</code> includes bot progress tests that play every map in every mode.</p>
      <p>To suggest a change, turn on <b>Grid</b>, screenshot the map and draw on it. Give positions as x, z in metres, name the mode and phase, and say what a player should feel there.</p>
    </div>
  </div>
</section>`;

const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
let field = battlefields.find((m) => m.id === location.hash.slice(1)) ?? battlefields.find((m) => m.id === "railhead") ?? battlefields[0];
let modes: GuideMode[] = [], mode: GuideMode | undefined, token = 0;
const plans = new Map<string, HTMLCanvasElement>();

async function choose(next: MapDefinition, modeId?: string) {
  field = next;
  const mine = ++token;
  root.querySelectorAll<HTMLButtonElement>("#mg-tabs button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === next.id)));
  $("#mg-wait").hidden = false;
  await prepareMap(next);
  await manifests;
  if (mine !== token) return;
  modes = guideModes(next);
  mode = modes.find((m) => m.id === modeId) ?? modes[0];
  $("#mg-modes").innerHTML = modes.map((m) => `<button type="button" data-mode="${m.id}" aria-pressed="${m === mode}">${esc(m.label)}</button>`).join("");
  await show();
}

async function show() {
  if (!mode) return;
  const mine = token, map = mode.map, frame = overheadFrame(map);
  const picture = pictureFor(groundStamp(map)), wantPlan = $<HTMLInputElement>("#mg-planview").checked || !picture;
  $<HTMLElement>("#mg-frame").style.width = `min(100%, ${((74 * frame.width) / frame.height).toFixed(1)}vh)`;
  $<HTMLElement>("#mg-frame").style.aspectRatio = `${frame.width} / ${frame.height}`;
  const img = $<HTMLImageElement>("#mg-shot"), canvas = $<HTMLCanvasElement>("#mg-plan");
  if (!wantPlan && picture) { img.src = picture.src; img.alt = `${field.name} from straight above`; }
  img.hidden = wantPlan;
  canvas.hidden = !wantPlan;
  if (wantPlan) {
    const key = groundStamp(map);
    let plan = plans.get(key);
    if (!plan) { plan = await drawPlan(map); plans.set(key, plan); }
    if (mine !== token) return;
    canvas.width = plan.width; canvas.height = plan.height;
    canvas.getContext("2d")!.drawImage(plan, 0, 0);
  }
  $("#mg-wait").hidden = true;
  const stale = !picture && anyPicture(field.id);
  $<HTMLInputElement>("#mg-planview").disabled = !picture;
  const heat = heatFor(map);
  $<HTMLInputElement>("#mg-heat").disabled = !heat;
  $("#mg-note").textContent = [
    picture && !wantPlan ? `Picture rendered from the game at ${picture.commit || "a recent build"} on ${picture.rendered}.` : "",
    !picture ? (stale ? "The map has changed since its picture was rendered, so this is a plan drawn from today's map data. The picture is re-rendered with each release." : "No rendered picture of this layout yet, so this is a plan drawn from the map data.") : "",
    heat ? `Bot heat: deaths over ${heat.matches} seeded all-bot match${heat.matches > 1 ? "es" : ""}, about ${heat.perMinute} a minute.` : "No bot heatmap for this layout yet.",
  ].filter(Boolean).join(" ");
  details();
  overlay();
}

function heatFor(map: MapDefinition) {
  const h = heats.get(field.id)?.modes[mode!.id];
  return h && h.layout === layoutStamp(map) ? h : undefined;
}

// A plan from the map data: ground height shaded, water, solid boxes by kind, trees.
async function drawPlan(map: MapDefinition): Promise<HTMLCanvasElement> {
  const f = overheadFrame(map), scale = Math.min(4, 1400 / f.width), w = Math.round(f.width * scale), h = Math.round(f.height * scale);
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d")!;
  const px = (x: number) => (x - f.x0) * scale, pz = (z: number) => (z - f.z0) * scale;
  if (map.sky) { g.fillStyle = "#6f7e93"; g.fillRect(0, 0, w, h); }
  else {
    const step = Math.max(2, Math.round(scale * Math.max(0.5, f.width / 500))), cols = Math.ceil(w / step), rows = Math.ceil(h / step);
    const hs = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) hs[r * cols + q] = groundHeight(f.x0 + ((q + 0.5) * step) / scale, f.z0 + ((r + 0.5) * step) / scale, map);
      if (r % 24 === 23) await yieldToBrowser();
    }
    const sorted = Float32Array.from(hs).sort(), lo = sorted[Math.floor(sorted.length * 0.02)], hi = sorted[Math.floor(sorted.length * 0.98)] || lo + 1;
    const metres = step / scale;
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      const v = hs[r * cols + q], t = Math.max(0, Math.min(1, (v - lo) / Math.max(0.5, hi - lo)));
      const dx = (hs[r * cols + Math.min(cols - 1, q + 1)] - hs[r * cols + Math.max(0, q - 1)]) / (2 * metres);
      const dz = (hs[Math.min(rows - 1, r + 1) * cols + q] - hs[Math.max(0, r - 1) * cols + q]) / (2 * metres);
      const shade = Math.max(0.45, Math.min(1.35, 1 + (-dx - dz) * 0.6));
      const wet = v < -0.5;
      const [R, G, B] = wet ? [70, 92, 104] : [96 + 70 * t, 92 + 62 * t, 64 + 44 * t];
      g.fillStyle = `rgb(${R * shade | 0},${G * shade | 0},${B * shade | 0})`;
      g.fillRect(q * step, r * step, step, step);
    }
    if (map.coast) {
      g.save(); g.beginPath(); g.rect(0, 0, w, h);
      map.coast.forEach((p, i) => (i ? g.lineTo(px(p.x), pz(p.z)) : g.moveTo(px(p.x), pz(p.z))));
      g.closePath(); g.fillStyle = "#3d6680"; g.fill("evenodd"); g.restore();
    }
    const line = (points: { x: number; z: number }[], width: number) => {
      g.beginPath(); points.forEach((p, i) => (i ? g.lineTo(px(p.x), pz(p.z)) : g.moveTo(px(p.x), pz(p.z))));
      g.lineWidth = width * scale; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#4b7c96"; g.stroke();
    };
    for (const s of map.streams ?? []) line(s.points, 3);
    if (map.canal) line(map.canal.points, map.canal.width);
  }
  const fills: Record<string, string> = {
    building: "#8a8479", masonry: "#9b9284", concrete: "#a7a49c", bunker: "#7b786f", container: "#4c4a45", barrier: "#6c6a62",
    sandbag: "#c4b07c", wood: "#8b6a43", log: "#7a5a37", stump: "#6b5236", rubble: "#7c7466", gun: "#333", wire: "#2b2b2b", tree: "#3f5f32", brush: "#56703f",
  };
  for (const b of map.boxes) {
    if (b.h < 0.4) continue;
    g.fillStyle = fills[b.kind] ?? "#777";
    g.globalAlpha = b.kind === "tree" || b.kind === "brush" ? 0.8 : 0.95;
    g.fillRect(px(b.x - b.w / 2), pz(b.z - b.d / 2), Math.max(1, b.w * scale), Math.max(1, b.d * scale));
  }
  g.globalAlpha = 0.85; g.fillStyle = "#3f5f32";
  for (const v of map.vegetation ?? []) { g.beginPath(); g.arc(px(v.x), pz(v.z), Math.max(1.5, Math.min(v.w, 4) * scale * 0.5), 0, Math.PI * 2); g.fill(); }
  g.globalAlpha = 1;
  return c;
}

function details() {
  const m = mode!.map, o = m.offensive, area = playArea(m), marks = guideMarks(m);
  const flagName = (id: string) => { const s = m.sectors.find((f) => f.id === id); return s ? `${s.id} ${s.name ?? ""}` : id; };
  let modeHtml: string;
  if (o) {
    const zero = o.zeroHour ? ` Zero hour: a ${o.zeroHour.bombardSeconds} s bombardment${o.zeroHour.creep ? ", then a creeping barrage" : ""}.` : "";
    modeHtml = `<h3>Attack and defend</h3><p class="mg-small">${esc(army(field, o.attacker))} (${o.attacker}) attacks with ${o.pool.perSoldier} lives a man, plus ${o.pool.perPhase} a man for each phase taken; ${minutes(o.clock.start)} on the clock, ${minutes(o.clock.perPhase)} more per phase.${zero}</p>
      <ul class="mg-list">${o.phases.map((p, i) => `<li><b>Phase ${i + 1}</b><span>${p.flags.map(flagName).map(esc).join(", ")}</span></li>`).join("")}</ul>`;
  } else if (m.scoring === "ctf") {
    const side = (t: Team) => `Pickups: ${esc(marks.pickups.filter((p) => p.team === t).map((p) => p.label).join(", "))}${marks.pickups.some((p) => p.team === t && p.drop) ? " (flag and drop point)" : `. Drop: ${esc(marks.drops.find((d) => d.team === t)?.label)}`}`;
    modeHtml = `<h3>Capture the flag</h3><p class="mg-small">Carry an enemy flag from its pickup to your own drop point. ${ctfTarget(m)} captures win.</p>
      <ul class="mg-list"><li><b style="color:var(--blue)">Blue</b><span>${side("blue")}</span></li><li><b style="color:var(--red)">Red</b><span>${side("red")}</span></li></ul>`;
  } else {
    modeHtml = `<h3>${esc(mode!.label)}</h3><p class="mg-small">Hold flags to score; ${dominationTarget(m)} points win.${m.homesHeld ? " Each side starts holding its home flags." : ""}</p>
      <ul class="mg-list">${marks.flags.map((f) => `<li><b style="color:${teamColour(f.side)}">${esc(f.id)}</b><span>${esc(f.name)}${f.side ? ` <small>(${f.side} home)</small>` : ""}</span></li>`).join("")}</ul>`;
  }
  const count = m.scoring === "ctf" ? marks.pickups.length : marks.flags.length;
  $("#mg-info").innerHTML = `<h2>${esc(field.name)}</h2><p class="mg-sub">${esc(info(field).setting)}<br>${esc(info(field).factions)}</p><p>${esc(info(field).description)}</p>
    <div class="mg-facts"><div><b>${area.width} × ${area.depth} m</b><span>play area (terrain ${m.width} × ${m.depth})</span></div><div><b>${battlefieldTeamSize[field.id]} a side</b><span>by default, up to ${m.maxTeamSize ?? 50}</span></div>
    <div><b>${modes.length}</b><span>${modes.map((x) => esc(x.label)).join(", ")}</span></div><div><b>${count}</b><span>${m.scoring === "ctf" ? "flag points" : "flags"} in this mode</span></div></div>
    <div class="mg-tags">${guideFeatures(m).map(([t, on]) => `<span class="${on ? "on" : ""}">${on ? esc(t) : "No " + esc(t.toLowerCase())}</span>`).join("")}</div>${modeHtml}`;
}

function overlay() {
  const m = mode!.map, f = overheadFrame(m), svg = $<SVGSVGElement>("#mg-ov"), marks = guideMarks(m), area = playArea(m);
  svg.setAttribute("viewBox", `${f.x0} ${f.z0} ${f.width} ${f.height}`);
  const u = Math.max(f.width, f.height) / 110, fs = Math.max(1.9, u * 1.55), out: string[] = [];
  const text = (x: number, z: number, t: unknown, colour = "#fff", size = fs, anchor = "middle") =>
    `<text x="${x}" y="${z}" fill="${colour}" font-size="${size}" stroke-width="${size * 0.22}" text-anchor="${anchor}">${esc(t)}</text>`;
  const heat = $<HTMLInputElement>("#mg-heat").checked ? heatFor(m) : undefined;
  if (heat) out.push(`<image href="${heatImage(heat)}" x="${heat.x0}" y="${heat.z0}" width="${heat.cols * heat.cell}" height="${heat.rows * heat.cell}" preserveAspectRatio="none" opacity=".9"/>`);
  if ($<HTMLInputElement>("#mg-grid").checked) {
    const step = f.width <= 60 ? 5 : f.width <= 150 ? 10 : 25;
    for (let x = Math.ceil(f.x0 / step) * step; x <= -f.x0; x += step)
      out.push(`<line x1="${x}" x2="${x}" y1="${f.z0}" y2="${-f.z0}" stroke="#fff" stroke-opacity="${x ? 0.22 : 0.5}" stroke-width="${u * 0.12}"/>`, text(x, f.z0 + fs * 1.1, x, "#fff", fs * 0.8));
    for (let z = Math.ceil(f.z0 / step) * step; z <= -f.z0; z += step)
      out.push(`<line y1="${z}" y2="${z}" x1="${f.x0}" x2="${-f.x0}" stroke="#fff" stroke-opacity="${z ? 0.22 : 0.5}" stroke-width="${u * 0.12}"/>`, text(f.x0 + fs * 0.4, z - fs * 0.25, z, "#fff", fs * 0.8, "start"));
  }
  if ($<HTMLInputElement>("#mg-obj").checked) {
    out.push(`<rect x="${-area.width / 2}" y="${-area.depth / 2}" width="${area.width}" height="${area.depth}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="${u * 0.18}" stroke-dasharray="${u} ${u * 0.7}"/>`);
    for (const s of marks.spawns) {
      const r = u * 1.3, phases = s.phases.length ? `spawn P${s.phases.length > 1 ? `${s.phases[0]}–${s.phases[s.phases.length - 1]}` : s.phases[0]}` : "spawn";
      out.push(`<rect x="${s.x - r}" y="${s.z - r}" width="${2 * r}" height="${2 * r}" fill="${teamColour(s.team)}" stroke="#fff" stroke-width="${u * 0.2}" transform="rotate(45 ${s.x} ${s.z})"/>`,
        text(s.x, s.team === "red" ? s.z - r - fs * 0.45 : s.z + r + fs * 1.1, phases, teamColour(s.team), fs * 0.85));
    }
    for (const d of marks.deployments) out.push(`<circle cx="${d.x}" cy="${d.z}" r="${u * 0.8}" fill="none" stroke="#fff" stroke-width="${u * 0.2}"/>`, text(d.x, d.z - u * 1.2, d.label, "#fff", fs * 0.75));
    for (const v of marks.vehicles) out.push(`<circle cx="${v.x}" cy="${v.z}" r="${u * 0.85}" fill="${teamColour(v.team)}" stroke="#fff" stroke-width="${u * 0.15}"/>`, text(v.x, v.z + u + fs, v.label, v.team ? teamColour(v.team) : "#fff", fs * 0.8));
    for (const p of marks.pickups) {
      const c = teamColour(p.team), s = u * 2.2;
      out.push(`<line x1="${p.x}" y1="${p.z + s * 0.6}" x2="${p.x}" y2="${p.z - s}" stroke="#fff" stroke-width="${u * 0.22}"/><path d="M${p.x} ${p.z - s} l${s * 0.9} ${s * 0.32} l${-s * 0.9} ${s * 0.32}z" fill="${c}" stroke="#fff" stroke-width="${u * 0.1}"/>`,
        text(p.x, p.z + s * 0.6 + fs, p.label + (p.drop ? " (flag and drop)" : ""), c, fs * 0.85));
    }
    for (const d of marks.drops) { const r = u * 2; out.push(`<rect x="${d.x - r}" y="${d.z - r}" width="${2 * r}" height="${2 * r}" fill="none" stroke="${teamColour(d.team)}" stroke-width="${u * 0.35}"/>`, text(d.x, d.z - r - fs * 0.4, `drop: ${d.label}`, teamColour(d.team), fs * 0.85)); }
    for (const fl of marks.flags) {
      const c = teamColour(fl.side), r = Math.max(dominationRules.radius, u * 1.4);
      out.push(`<circle cx="${fl.x}" cy="${fl.z}" r="${r}" fill="${c}" fill-opacity=".28" stroke="${c}" stroke-width="${u * 0.3}"/>`, text(fl.x, fl.z + fs * 0.36, fl.id, "#fff", fs * 1.05),
        text(fl.x, fl.z + r + fs * 1.05, fl.name + (fl.phase ? ` · phase ${fl.phase}` : ""), "#fff", fs * 0.85));
    }
  }
  const bar = f.width <= 60 ? 10 : f.width <= 150 ? 20 : 50, bx = -f.x0 - bar - u * 2, by = -f.z0 - u * 2;
  out.push(`<line x1="${bx}" x2="${bx + bar}" y1="${by}" y2="${by}" stroke="#fff" stroke-width="${u * 0.4}"/>`, text(bx + bar / 2, by - u * 0.7, `${bar} m`, "#fff", fs * 0.9));
  svg.innerHTML = out.join("");
}

// Deaths per 4 m cell, smoothed and coloured yellow to deep red.
const heatImages = new WeakMap<object, string>();
function heatImage(h: NonNullable<ReturnType<typeof heatFor>>) {
  const cached = heatImages.get(h);
  if (cached) return cached;
  const k = 6, small = document.createElement("canvas"), big = document.createElement("canvas");
  small.width = h.cols; small.height = h.rows;
  const top = Math.max(1, ...h.deaths), sg = small.getContext("2d")!, img = sg.createImageData(h.cols, h.rows);
  h.deaths.forEach((n, i) => { img.data[i * 4 + 3] = Math.round((n / top) * 255); });
  sg.putImageData(img, 0, 0);
  big.width = h.cols * k; big.height = h.rows * k;
  const bg = big.getContext("2d")!;
  bg.filter = `blur(${k * 0.8}px)`; bg.imageSmoothingEnabled = true;
  bg.drawImage(small, 0, 0, big.width, big.height);
  const px = bg.getImageData(0, 0, big.width, big.height), d = px.data;
  let peak = 1;
  for (let i = 3; i < d.length; i += 4) peak = Math.max(peak, d[i]);
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.min(1, (d[i + 3] / peak) * 1.15);
    d[i] = 255; d[i + 1] = Math.round(230 * (1 - v) + 30 * v); d[i + 2] = Math.round(60 * (1 - v));
    d[i + 3] = Math.round(Math.min(1, v * 1.6) ** 0.8 * 210);
  }
  bg.filter = "none"; bg.putImageData(px, 0, 0);
  const url = big.toDataURL();
  heatImages.set(h, url);
  return url;
}

$("#mg-tabs").addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>("button");
  if (b) location.hash = b.dataset.id!;
});
$("#mg-modes").addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>("button");
  if (!b) return;
  mode = modes.find((m) => m.id === b.dataset.mode);
  root.querySelectorAll<HTMLButtonElement>("#mg-modes button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  void show();
});
for (const id of ["#mg-obj", "#mg-heat", "#mg-grid"]) $(id).addEventListener("change", overlay);
$("#mg-planview").addEventListener("change", () => void show());
window.addEventListener("hashchange", () => {
  const next = battlefields.find((m) => m.id === location.hash.slice(1));
  if (next && next !== field) { void choose(next); $("#maps").scrollIntoView(); }
});
$("#mg-copy").addEventListener("click", async (e) => {
  const button = e.currentTarget as HTMLButtonElement;
  try { await navigator.clipboard.writeText($("#mg-snippet").textContent ?? ""); button.textContent = "Copied"; } catch { button.textContent = "Select and copy"; }
});

void choose(field).then(async () => {
  // The comparison table builds each map in slices, the shown one first.
  const areas: [Element, number][] = [];
  for (const m of battlefields) {
    await prepareMap(m);
    const row = root.querySelector(`#mg-compare tr[data-id="${m.id}"]`)!, area = playArea(m), all = guideModes(m);
    row.querySelector("[data-cell=area]")!.innerHTML = `${area.width} × ${area.depth} m<div class="mg-bar"></div>`;
    row.querySelector("[data-cell=modes]")!.textContent = all.map((x) => x.label).join(", ");
    row.querySelector("[data-cell=flags]")!.textContent = [...new Set(all.map((x) => (x.map.scoring === "ctf" ? guideMarks(x.map).pickups.length : x.map.sectors.length)))].join(" / ");
    areas.push([row, area.width * area.depth]);
  }
  const biggest = Math.max(1, ...areas.map(([, a]) => a));
  for (const [row, a] of areas) row.querySelector<HTMLElement>(".mg-bar")!.style.width = `${Math.max(3, (a / biggest) * 100)}%`;
});
