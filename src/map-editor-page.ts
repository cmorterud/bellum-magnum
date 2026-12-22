// The map editor (map-editor/index.html): a battlefield from straight above
// with a tool palette, the map, and a properties and rule-check panel. Every
// edit changes the battlefield's layout patch (src/map-layout-patch.ts,
// src/map-editor-model.ts); the code's own map is never touched.
//
// There is no sign-in: Submit downloads src/layouts/<id>.json and opens
// GitHub's upload page for that folder, where a collaborator drops it in
// and opens a pull request. Run locally (npm run editor), Save writes the
// file straight into the checkout instead.
import "./map-editor.css";
import { showBuildVersion } from "./build-version";
import { battlefields } from "./battlefields";
import { battleModes } from "./battle-modes";
import { battlefieldInfo } from "./battlefield-info";
import { dominationRules } from "./domination";
import { mapWork, prepareMap } from "./lazy-map";
import { playArea, type MapDefinition } from "./map";
import {
  addItem,
  editorDraftKey,
  editorItems,
  laidOut,
  layoutFile,
  layoutText,
  moveItem,
  removeItem,
  setItem,
  setPhase,
  tidy,
  type AddTool,
  type Edit,
  type EditorItem,
  type Team,
} from "./map-editor-model";
import { groundStamp } from "./map-guide-data";
import { overheadFrame } from "./map-overhead";
import { layoutPatches, patchMode, type ModePatch, type PatchMode } from "./map-layout-patch";
import { drawPlan } from "./map-plan";
import { layoutChecks, routeChecks, submittable, type RuleResult } from "./map-rules";
import { publicAsset } from "./public-assets";
import { prepareNavigationWork } from "./navigation";
import { runSliced } from "./engine/sliced-work";
import { mapTraits } from "./map-traits";
import { saveStore } from "./save-store";

const root = document.getElementById("map-editor")!;
const repository = root.dataset.repository || "https://github.com/cmorterud/bellum-magnum";
const local = import.meta.env.DEV;
showBuildVersion();
const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const teamColour = (t?: Team) => (t === "blue" ? "#69c5ef" : t === "red" ? "#f38e7b" : "#d7d9cf");
const modeName: Record<PatchMode, string> = { attack: "Attack and defend", domination: "Domination", ctf: "Capture the flag" };
const editable = battlefields.filter((m) => !mapTraits(m).practice);

// The palette: id, label, what it places (none: select and move).
const tools: { group: string; items: { id: "select" | AddTool; label: string; key?: string; modes?: PatchMode[]; colour: string }[] }[] = [
  { group: "Edit", items: [{ id: "select", label: "Select and move", key: "V", colour: "#edf0e7" }] },
  {
    group: "Objectives",
    items: [
      { id: "flag", label: "Flag", key: "F", modes: ["attack", "domination"], colour: "#efd07b" },
      { id: "stand", label: "Flag stand", key: "F", modes: ["ctf"], colour: "#efd07b" },
    ],
  },
  {
    group: "Vehicles and guns",
    items: [
      { id: "sidecar", label: "Patrol car", colour: "#d7d9cf" },
      { id: "depot", label: "Tank depots", colour: "#d7d9cf" },
      { id: "atgun", label: "Anti-tank gun", colour: "#d7d9cf" },
      { id: "nest", label: "MG nest", colour: "#d7d9cf" },
      { id: "rifle", label: "Scoped rifle", colour: "#d7d9cf" },
    ],
  },
  {
    group: "Cover",
    items: [
      { id: "sandbag", label: "Sandbags", key: "B", colour: "#c4b07c" },
      { id: "crate", label: "Crates", colour: "#8b6a43" },
      { id: "barrier", label: "Barrier", colour: "#6c6a62" },
      { id: "wall", label: "Wall", colour: "#9b9284" },
      { id: "timber", label: "Timber", colour: "#7a5a37" },
    ],
  },
];

root.innerHTML = `
<header class="me-bar">
  <a class="me-brand" href="${publicAsset("map-guide/")}">Map editor</a>
  <label>Map <select id="me-map">${editable.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("")}</select></label>
  <label>Mode <select id="me-mode"></select></label>
  <span class="me-status" id="me-status" role="status"></span>
  <button type="button" id="me-undo" title="Undo (Ctrl+Z)">Undo</button>
  <button type="button" id="me-reset">Reset to committed</button>
  <button type="button" id="me-playtest" title="Opens the game on this draft with bots, in a new tab">Playtest</button>
  <button type="button" id="me-export">Export file</button>
  <button type="button" id="me-submit" class="me-primary">${local ? "Save to checkout" : "Submit for review"}</button>
</header>
<div class="me-body">
  <nav class="me-palette" aria-label="Tools">${tools.map((g) => `<div class="me-group"><h2>${g.group}</h2>${g.items.map((t) => `<button type="button" class="me-tool" data-tool="${t.id}" ${t.modes ? `data-modes="${t.modes.join(" ")}"` : ""} aria-pressed="false"><i style="background:${t.colour}"></i>${t.label}${t.key ? `<kbd>${t.key}</kbd>` : ""}</button>`).join("")}</div>`).join("")}
    <div class="me-side-pick"><h2>New items' side</h2><div class="me-seg"><button type="button" data-side="blue" aria-pressed="true">Blue</button><button type="button" data-side="red" aria-pressed="false">Red</button></div></div>
    <p class="me-note">Ground, trenches, rivers and buildings are built in code. Ask on GitHub for terrain changes.</p>
  </nav>
  <main class="me-main">
    <div class="me-layers">
      <span id="me-toolname"></span>
      <label><input type="checkbox" id="me-l-obj" checked> Objectives</label>
      <label><input type="checkbox" id="me-l-cover" checked> Map's loose cover</label>
      <label><input type="checkbox" id="me-l-grid" checked> Grid</label>
      <span class="me-zoom"><button type="button" id="me-zout" aria-label="Zoom out">−</button><span id="me-zlevel">100%</span><button type="button" id="me-zin" aria-label="Zoom in">+</button><button type="button" id="me-zfit">Fit</button></span>
    </div>
    <div class="me-stage" id="me-stage">
      <div class="me-frame" id="me-frame">
        <img id="me-shot" alt="" draggable="false" hidden>
        <canvas id="me-plan" hidden></canvas>
        <svg id="me-ov" xmlns="http://www.w3.org/2000/svg" role="application" aria-label="Map: click to select, drag to move"></svg>
      </div>
      <p class="me-wait" id="me-wait">Laying out the battlefield…</p>
    </div>
    <div class="me-foot"><span id="me-cursor">x –, z –</span><span id="me-area"></span><span>Snap 0.5 m · Delete removes · Ctrl+Z undoes · scroll to zoom, drag empty ground to pan</span></div>
  </main>
  <aside class="me-panel">
    <section id="me-props"></section>
    <section><h2>Rule checks</h2><ul class="me-checks" id="me-checks"></ul></section>
    <section id="me-phases"></section>
  </aside>
</div>
<div class="me-toast" id="me-toast" role="alert" hidden></div>
<dialog id="me-dialog"></dialog>`;

const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;

// --- State ---------------------------------------------------------------
let field: MapDefinition = editable.find((m) => m.id === location.hash.slice(1)) ?? editable.find((m) => m.id === "sawmill") ?? editable[0];
let bases: { mode: PatchMode; map: MapDefinition }[] = [];
let base: MapDefinition | undefined,
  mode: PatchMode = "domination";
let drafts: Partial<Record<PatchMode, ModePatch>> = {};
let laid: MapDefinition | undefined,
  items: EditorItem[] = [],
  checks: RuleResult[] = [],
  routes: RuleResult[] | undefined;
let selected: { list: string; key: string } | undefined;
let tool: "select" | AddTool = "select",
  side: Team = "blue";
let undo: Partial<Record<PatchMode, ModePatch>>[] = [];
let token = 0;
const committed = (id: string, m: PatchMode): ModePatch => structuredClone(layoutPatches[id as MapDefinition["id"]]?.modes[m] ?? {});
const draft = () => drafts[mode] ?? {};

async function choose(next: MapDefinition, wanted?: PatchMode) {
  const mine = ++token;
  field = next;
  $<HTMLSelectElement>("#me-map").value = next.id;
  $("#me-wait").hidden = false;
  $("#me-wait").textContent = "Laying out the battlefield…";
  await prepareMap(next);
  if (mine !== token) return;
  bases = battleModes(next, {}).map((m) => ({ mode: patchMode(m.map), map: m.map }));
  let saved: Partial<Record<PatchMode, ModePatch>> | undefined;
  try {
    saved = JSON.parse(saveStore.getItem(editorDraftKey(next.id)) ?? "null")?.modes;
  } catch {
    saved = undefined;
  }
  drafts = Object.fromEntries(bases.map((b) => [b.mode, saved?.[b.mode] ?? committed(next.id, b.mode)]));
  undo = [];
  $<HTMLSelectElement>("#me-mode").innerHTML = bases.map((b) => `<option value="${b.mode}">${modeName[b.mode]}</option>`).join("");
  await chooseMode(bases.find((b) => b.mode === wanted)?.mode ?? bases[0].mode);
}

async function chooseMode(next: PatchMode) {
  const mine = token;
  mode = next;
  base = bases.find((b) => b.mode === next)!.map;
  $<HTMLSelectElement>("#me-mode").value = next;
  selected = undefined;
  tool = "select";
  await drawGround(base);
  if (mine !== token) return;
  fit();
  refresh();
  void buildRoutes(base, mine);
}

// The picture of the code's own ground, else a plan drawn from the map data.
const plans = new Map<string, HTMLCanvasElement>();
async function drawGround(map: MapDefinition) {
  const f = overheadFrame(map),
    stamp = groundStamp(map);
  const frame = $<HTMLElement>("#me-frame");
  frame.style.aspectRatio = `${f.width} / ${f.height}`;
  frame.dataset.ratio = String(f.width / f.height);
  const img = $<HTMLImageElement>("#me-shot"),
    canvas = $<HTMLCanvasElement>("#me-plan");
  const picture = await findPicture(stamp);
  if (picture) {
    img.src = picture;
    img.hidden = false;
    canvas.hidden = true;
  } else {
    let plan = plans.get(stamp);
    if (!plan) {
      plan = await drawPlan(map);
      plans.set(stamp, plan);
    }
    canvas.width = plan.width;
    canvas.height = plan.height;
    canvas.getContext("2d")!.drawImage(plan, 0, 0);
    img.hidden = true;
    canvas.hidden = false;
  }
  $("#me-wait").hidden = true;
  const area = playArea(map);
  $("#me-area").textContent = `Play area ${area.width} × ${area.depth} m`;
}
let manifests: Promise<{ file: string; ground: string }[]> | undefined;
async function findPicture(stamp: string) {
  manifests ??= Promise.all(
    battlefields.map(async (m) => {
      try {
        const r = await fetch(publicAsset(`map-guide/overheads/${m.id}.json`));
        return r.ok ? ((await r.json()).images as { file: string; ground: string }[]) : [];
      } catch {
        return [];
      }
    }),
  ).then((all) => all.flat());
  const hit = (await manifests).find((i) => i.ground === stamp);
  return hit && publicAsset(`map-guide/overheads/${hit.file}`);
}

// Route checks need the walking graph of the code's ground plus the draft's
// cover; built in slices so the page stays live. A route the code's own
// layout already lacks is shown, but doesn't block Submit: it isn't this
// draft's doing.
const routeGraphs = new Map<string, Promise<MapDefinition>>();
let baseRoutes: RuleResult[] | undefined;
function routeGraph(map: MapDefinition, key: string) {
  let ready = routeGraphs.get(key);
  if (!ready) {
    ready = runSliced(
      (function* () {
        yield* mapWork(map);
        yield* prepareNavigationWork(map);
      })(),
    ).then(() => map);
    routeGraphs.set(key, ready);
    // Keep the code's own graph and the last few drafts'.
    if (routeGraphs.size > 6) routeGraphs.delete([...routeGraphs.keys()].find((k) => !k.endsWith(":{}"))!);
  }
  return ready;
}
const graphBuilt = new Set<string>();
async function buildRoutes(forBase: MapDefinition, mine: number) {
  if (!laid) return;
  const cover = JSON.stringify(draft().cover ?? {}),
    key = `${forBase.id}:${mode}:${cover}`,
    baseKey = `${forBase.id}:${mode}:{}`;
  if (!graphBuilt.has(key)) {
    routes = undefined;
    renderChecks();
  }
  const own = await routeGraph(forBase, baseKey);
  graphBuilt.add(baseKey);
  if (mine !== token) return;
  baseRoutes = routeChecks(forBase, {}, forBase, own);
  const graph = cover === "{}" ? own : await routeGraph(laid, key);
  graphBuilt.add(key);
  if (mine !== token || !laid) return;
  // Edits made meanwhile with other cover: build again.
  if (JSON.stringify(draft().cover ?? {}) !== cover) {
    await buildRoutes(forBase, mine);
    return;
  }
  const known = new Set(baseRoutes?.filter((r) => r.level === "error").map((r) => r.text));
  routes = routeChecks(forBase, draft(), laid, graph)?.map((r) =>
    r.level === "error" && known.has(r.text) ? { ...r, level: "warn" as const, text: `${r.text} (the game's own layout has this too)` } : r,
  );
  renderChecks();
}

// --- Edits -----------------------------------------------------------------
function apply(edit: Edit, select?: (items: EditorItem[]) => EditorItem | undefined) {
  if ("error" in edit) {
    toast(edit.error);
    return false;
  }
  undo.push(structuredClone(drafts));
  if (undo.length > 100) undo.shift();
  drafts[mode] = edit.draft;
  save();
  refresh();
  if (select) {
    const it = select(items);
    selected = it && { list: it.list, key: it.key };
    renderProps();
    renderOverlay();
  }
  void buildRoutes(base!, token);
  return true;
}
function save() {
  try {
    saveStore.setItem(editorDraftKey(field.id), JSON.stringify({ modes: drafts }));
  } catch {
    /* private browsing: the draft lives until the tab closes */
  }
}
function refresh() {
  const result = laidOut(base!, draft());
  if ("error" in result) {
    toast(`This draft no longer fits the map: ${result.error}. Undo or reset it.`);
    return;
  }
  laid = result.map;
  items = editorItems(base!, draft(), laid);
  if (selected && !items.some((i) => i.list === selected!.list && i.key === selected!.key)) selected = undefined;
  checks = layoutChecks(base!, draft(), laid);
  renderOverlay();
  renderProps();
  renderChecks();
  renderPhases();
  renderStatus();
  renderTools();
}
const current = () => selected && items.find((i) => i.list === selected!.list && i.key === selected!.key);

function renderStatus() {
  const changed = bases.filter((b) => JSON.stringify(tidy(drafts[b.mode] ?? {})) !== JSON.stringify(tidy(committed(field.id, b.mode))));
  $("#me-status").textContent = changed.length ? `Unsaved changes: ${changed.map((b) => modeName[b.mode]).join(", ")}` : "Matches the game";
  $<HTMLButtonElement>("#me-undo").disabled = !undo.length;
}
function renderTools() {
  root.querySelectorAll<HTMLButtonElement>(".me-tool").forEach((b) => {
    const modes = b.dataset.modes?.split(" ");
    b.hidden = !!modes && !modes.includes(mode);
    b.setAttribute("aria-pressed", String(b.dataset.tool === tool));
  });
  $("#me-toolname").innerHTML =
    `Tool: <b>${esc(tools.flatMap((g) => g.items).find((t) => t.id === tool && (!t.modes || t.modes.includes(mode)))?.label ?? "Select and move")}</b>`;
  $<SVGSVGElement>("#me-ov").classList.toggle("placing", tool !== "select");
}

// --- Drawing ---------------------------------------------------------------
function renderOverlay() {
  if (!base || !laid) return;
  const f = overheadFrame(base),
    svg = $<SVGSVGElement>("#me-ov"),
    area = playArea(base);
  svg.setAttribute("viewBox", `${f.x0} ${f.z0} ${f.width} ${f.height}`);
  const u = Math.max(f.width, f.height) / 110 / zoom,
    fs = Math.max(1.4, u * 1.4),
    out: string[] = [];
  const text = (x: number, z: number, t: unknown, colour = "#fff", size = fs) =>
    `<text x="${x}" y="${z}" fill="${colour}" font-size="${size}" stroke-width="${size * 0.22}" text-anchor="middle">${esc(t)}</text>`;
  if ($<HTMLInputElement>("#me-l-grid").checked) {
    const step = f.width <= 60 ? 5 : f.width <= 150 ? 10 : 25;
    for (let x = Math.ceil(f.x0 / step) * step; x <= -f.x0; x += step)
      out.push(
        `<line class="grid" x1="${x}" x2="${x}" y1="${f.z0}" y2="${-f.z0}" stroke-opacity="${x ? 0.18 : 0.45}" stroke-width="${u * 0.1}"/>`,
      );
    for (let z = Math.ceil(f.z0 / step) * step; z <= -f.z0; z += step)
      out.push(
        `<line class="grid" y1="${z}" y2="${z}" x1="${f.x0}" x2="${-f.x0}" stroke-opacity="${z ? 0.18 : 0.45}" stroke-width="${u * 0.1}"/>`,
      );
  }
  out.push(
    `<rect class="area" x="${-area.width / 2}" y="${-area.depth / 2}" width="${area.width}" height="${area.depth}" stroke-width="${u * 0.25}" stroke-dasharray="${u} ${u * 0.7}"/>`,
  );
  const removed = new Set(draft().cover?.remove ?? []);
  for (const id of removed) {
    const b = base.boxes.find((x) => x.id === id);
    if (b)
      out.push(
        `<g class="gone"><rect x="${b.x - b.w / 2}" y="${b.z - b.d / 2}" width="${b.w}" height="${b.d}" stroke-width="${u * 0.2}"/><path d="M${b.x - b.w / 2} ${b.z - b.d / 2}L${b.x + b.w / 2} ${b.z + b.d / 2}M${b.x + b.w / 2} ${b.z - b.d / 2}L${b.x - b.w / 2} ${b.z + b.d / 2}" stroke-width="${u * 0.2}"/></g>`,
      );
  }
  const sel = current(),
    showCover = $<HTMLInputElement>("#me-l-cover").checked,
    showObj = $<HTMLInputElement>("#me-l-obj").checked;
  const flagged = new Set(
    checks
      .concat(routes ?? [])
      .filter((c) => c.item && c.level !== "ok")
      .map((c) => `${c.item!.list}:${c.item!.key}`),
  );
  for (const it of items) {
    const id = `${it.list}:${it.key}`,
      on = sel === it,
      warn = flagged.has(id) ? " warn" : "";
    const attrs = `data-list="${it.list}" data-key="${esc(it.key)}" class="mk${on ? " on" : ""}${warn}${it.added ? " added" : ""}"`;
    if (it.list === "mapCover") {
      if (!showCover && !on) continue;
      out.push(
        `<rect ${attrs} x="${it.x - it.w! / 2}" y="${it.z - it.d! / 2}" width="${it.w}" height="${it.d}" fill="#000" fill-opacity=".01" stroke="#c4b07c" stroke-opacity="${on ? 1 : 0.45}" stroke-width="${u * (on ? 0.35 : 0.12)}"/>`,
      );
      continue;
    }
    if (it.list === "cover") {
      out.push(
        `<rect ${attrs} x="${it.x - it.w! / 2}" y="${it.z - it.d! / 2}" width="${it.w}" height="${it.d}" fill="${tools[3].items.find((t) => t.id === it.kind)?.colour ?? "#c4b07c"}" stroke="#fff" stroke-width="${u * (on ? 0.4 : 0.15)}"/>`,
      );
      continue;
    }
    if (!showObj && !on) continue;
    const c = teamColour(it.team),
      r = u * (on ? 1.6 : 1.2),
      ring = on ? `<circle cx="${it.x}" cy="${it.z}" r="${r * 1.7}" class="halo" stroke-width="${u * 0.3}"/>` : "";
    let shape: string,
      label = it.label;
    switch (it.list) {
      case "flags": {
        const rr = Math.max(dominationRules.radius, u * 1.4);
        shape =
          `<circle cx="${it.x}" cy="${it.z}" r="${rr}" fill="${c}" fill-opacity=".3" stroke="${c}" stroke-width="${u * (on ? 0.5 : 0.3)}"/>` +
          text(it.x, it.z + fs * 0.36, it.key, "#fff", fs * 1.1);
        label = `${it.name ?? ""}${it.phase !== undefined ? ` · phase ${it.phase + 1}` : ""}`;
        out.push(`<g ${attrs}>${ring}${shape}${text(it.x, it.z + rr + fs * 1.05, label, "#fff", fs * 0.85)}</g>`);
        continue;
      }
      case "spawns":
      case "phaseSpawns":
        shape = `<rect x="${it.x - r}" y="${it.z - r}" width="${2 * r}" height="${2 * r}" fill="${c}" stroke="#fff" stroke-width="${u * 0.2}" transform="rotate(45 ${it.x} ${it.z})"/>`;
        break;
      case "drops":
        shape = `<rect x="${it.x - r * 1.4}" y="${it.z - r * 1.4}" width="${r * 2.8}" height="${r * 2.8}" fill="none" stroke="${c}" stroke-width="${u * 0.4}"/>`;
        break;
      default: {
        const facing =
          it.yaw !== undefined
            ? `<line x1="${it.x}" y1="${it.z}" x2="${it.x + Math.sin(it.yaw) * r * 2.4}" y2="${it.z - Math.cos(it.yaw) * r * 2.4}" stroke="#fff" stroke-width="${u * 0.25}"/>`
            : "";
        shape = `${facing}<circle cx="${it.x}" cy="${it.z}" r="${r * 0.8}" fill="${c}" stroke="#fff" stroke-width="${u * 0.18}"/>`;
      }
    }
    out.push(`<g ${attrs}>${ring}${shape}${text(it.x, it.z + r + fs * 1.05, label, it.team ? c : "#fff", fs * 0.8)}</g>`);
  }
  svg.innerHTML = out.join("");
}

function renderProps() {
  const it = current(),
    box = $("#me-props");
  if (!it) {
    box.innerHTML = `<h2>${esc(field.name)}</h2><p class="me-small">${esc(battlefieldInfo[field.id].setting)} · ${esc(modeName[mode])}</p><p class="me-small">Pick a tool on the left and click the map to place it, or click a marker to select it. Drag to move.</p>`;
    return;
  }
  const num = (k: string, label: string, v: number | undefined, step = 0.5) =>
    `<label class="me-field"><span>${label}</span><input type="number" step="${step}" data-prop="${k}" value="${v ?? ""}"></label>`;
  const fields: string[] = [num("x", "X (m)", it.x), num("z", "Z (m)", it.z)];
  if (it.list === "flags" || it.list === "drops")
    fields.push(`<label class="me-field"><span>Name</span><input type="text" data-prop="name" value="${esc(it.name ?? "")}"></label>`);
  if (it.yaw !== undefined) fields.push(num("yaw", "Facing (°)", Math.round((it.yaw * 180) / Math.PI), 15));
  if (it.added && it.team && it.list !== "tankDepots")
    fields.push(
      `<label class="me-field"><span>Side</span><select data-prop="team"><option value="blue"${it.team === "blue" ? " selected" : ""}>Blue</option><option value="red"${it.team === "red" ? " selected" : ""}>Red</option></select></label>`,
    );
  if (it.list === "flags" && laid?.offensive) {
    const n = laid.offensive.phases.length;
    fields.push(
      `<label class="me-field"><span>Phase</span><select data-prop="phase">${Array.from({ length: n + 1 }, (_, i) => `<option value="${i}"${it.phase === i ? " selected" : ""}>${i < n ? `Phase ${i + 1}` : "New last phase"}</option>`).join("")}</select></label>`,
    );
  }
  if (it.list === "nests" || it.list === "weaponPickups")
    fields.push(
      `<label class="me-toggle"><input type="checkbox" data-prop="onTop"${it.onTop ? " checked" : ""}><span>On top: stands on the roof here, not the ground</span></label>`,
    );
  if (it.list === "cover")
    for (const [k, label] of [
      ["w", "Width (m)"],
      ["d", "Depth (m)"],
      ["h", "Height (m)"],
    ] as const)
      fields.push(num(k, label, it[k], 0.1));
  const twin = it.added && ["flags", "motorcycles", "fieldGuns", "nests", "weaponPickups", "cover"].includes(it.list);
  box.innerHTML = `<p class="me-kicker">Selected${it.added ? " · added in this patch" : it.list === "mapCover" ? " · the map's own" : ""}</p><h2>${esc(it.label)}</h2>
    ${it.list === "mapCover" ? `<p class="me-small">The map's own cover can be deleted, not moved. Place new cover where you want it.</p>` : fields.join("")}
    <div class="me-actions">${twin ? `<button type="button" id="me-twin">Add its twin on the other half</button>` : ""}${it.removable ? `<button type="button" id="me-delete" class="me-danger">Delete</button>` : ""}</div>`;
  box.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-prop]").forEach((input) =>
    input.addEventListener("change", () => {
      const k = input.dataset.prop!,
        raw = input.value;
      const item = current()!;
      if (k === "onTop") {
        apply(setItem(base!, draft(), item, { onTop: (input as HTMLInputElement).checked }), (all) =>
          all.find((i) => i.list === item.list && i.key === item.key),
        );
        return;
      }
      if (k === "phase") {
        apply(setPhase(base!, draft(), item.key, Number(raw)), (all) => all.find((i) => i.list === item.list && i.key === item.key));
        return;
      }
      const value = k === "name" || k === "team" ? raw : k === "yaw" ? (Number(raw) * Math.PI) / 180 : Number(raw);
      if (typeof value === "number" && !Number.isFinite(value)) return;
      apply(setItem(base!, draft(), item, { [k]: value }), (all) => all.find((i) => i.list === item.list && i.key === item.key));
    }),
  );
  box.querySelector("#me-delete")?.addEventListener("click", deleteSelected);
  box.querySelector("#me-twin")?.addEventListener("click", () => addTwin(it));
}
function deleteSelected() {
  const it = current();
  if (it?.removable) apply(removeItem(base!, draft(), it));
}
function addTwin(it: EditorItem) {
  const toolFor: Partial<Record<string, AddTool>> = {
    flags: mode === "ctf" ? "stand" : "flag",
    motorcycles: "sidecar",
    fieldGuns: "atgun",
    nests: "nest",
    weaponPickups: "rifle",
  };
  const t = it.list === "cover" ? (it.kind as AddTool) : toolFor[it.list];
  if (!t) return;
  const other: Team = it.team === "red" ? "blue" : "red";
  const before = new Set(items.map((i) => `${i.list}:${i.key}`));
  const edit = addItem(base!, draft(), t, -it.x, -it.z, other);
  if ("error" in edit) {
    toast(edit.error);
    return;
  }
  // The twin faces the other way and keeps the original's size.
  let next = edit;
  const added = editorItems(base!, edit.draft).find((i) => !before.has(`${i.list}:${i.key}`));
  if (added) {
    const props = {
      ...(it.yaw !== undefined ? { yaw: it.yaw + Math.PI } : {}),
      ...(it.list === "cover" ? { w: it.w, d: it.d, h: it.h } : {}),
      ...(it.list === "flags" && it.phase !== undefined ? {} : {}),
    };
    if (Object.keys(props).length) {
      const sized = setItem(base!, edit.draft, added, props);
      if (!("error" in sized)) next = sized;
    }
  }
  apply(next, (all) => all.find((i) => added && i.list === added.list && i.key === added.key));
}

function renderChecks() {
  const all = [...checks, ...(routes ?? [{ level: "ok" as const, text: "Checking that bots can walk from every spawn to every flag…" }])];
  const order = { error: 0, warn: 1, ok: 2 };
  all.sort((a, b) => order[a.level] - order[b.level]);
  $("#me-checks").innerHTML = all
    .map(
      (c, i) =>
        `<li class="${c.level}"><span aria-hidden="true">${c.level === "ok" ? "✓" : c.level === "warn" ? "!" : "✗"}</span>${c.item ? `<button type="button" data-check="${i}">${esc(c.text)}</button>` : esc(c.text)}</li>`,
    )
    .join("");
  $("#me-checks")
    .querySelectorAll<HTMLButtonElement>("[data-check]")
    .forEach((b) =>
      b.addEventListener("click", () => {
        const c = all[Number(b.dataset.check)];
        if (c.item) {
          selected = { list: c.item.list, key: c.item.key };
          renderOverlay();
          renderProps();
        }
      }),
    );
  const blocked = !submittable(all);
  const submit = $<HTMLButtonElement>("#me-submit");
  submit.disabled = blocked;
  submit.title = blocked ? "Fix the red checks first" : "";
}
function renderPhases() {
  const plan = laid?.offensive,
    box = $("#me-phases");
  if (!plan) {
    box.innerHTML = "";
    return;
  }
  box.innerHTML = `<h2>Attack phases</h2><p class="me-small">${plan.attacker === "blue" ? "Blue" : "Red"} attacks. A phase falls when every one of its flags is taken. Select a flag to move it to another phase.</p><ol class="me-phase-list">${plan.phases.map((p) => `<li>${p.flags.map((f) => `<button type="button" data-flag="${esc(f)}">${esc(f)}</button>`).join("")}</li>`).join("")}</ol>`;
  box.querySelectorAll<HTMLButtonElement>("[data-flag]").forEach((b) =>
    b.addEventListener("click", () => {
      selected = { list: "flags", key: b.dataset.flag! };
      renderOverlay();
      renderProps();
    }),
  );
}

let toastTimer = 0;
function toast(text: string) {
  const t = $("#me-toast");
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (t.hidden = true), 5000);
}

// --- Zoom, pan and pointer -------------------------------------------------
let zoom = 1,
  panX = 0,
  panY = 0;
function placeFrame() {
  const stage = $<HTMLElement>("#me-stage"),
    frame = $<HTMLElement>("#me-frame"),
    ratio = Number(frame.dataset.ratio || 1.6);
  const fitW = Math.min(stage.clientWidth - 24, (stage.clientHeight - 24) * ratio);
  frame.style.width = `${fitW * zoom}px`;
  frame.style.height = `${(fitW * zoom) / ratio}px`;
  frame.style.transform = `translate(${panX}px, ${panY}px)`;
  $("#me-zlevel").textContent = `${Math.round(zoom * 100)}%`;
}
function fit() {
  zoom = 1;
  panX = 0;
  panY = 0;
  placeFrame();
}
function zoomBy(k: number, at?: { x: number; y: number }) {
  const next = Math.max(1, Math.min(8, zoom * k));
  if (at) {
    const stage = $<HTMLElement>("#me-stage").getBoundingClientRect();
    const cx = at.x - stage.left - stage.width / 2,
      cy = at.y - stage.top - stage.height / 2;
    panX = cx - ((cx - panX) * next) / zoom;
    panY = cy - ((cy - panY) * next) / zoom;
  }
  if (next === 1) {
    panX = 0;
    panY = 0;
  }
  zoom = next;
  placeFrame();
  renderOverlay();
}
function mapPoint(e: { clientX: number; clientY: number }) {
  const svg = $<SVGSVGElement>("#me-ov"),
    m = svg.getScreenCTM();
  if (!m) return { x: 0, z: 0 };
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return { x: p.x, z: p.y };
}
let drag:
  | { item?: EditorItem; startX: number; startY: number; from?: { x: number; z: number }; pan?: { x: number; y: number }; moved: boolean }
  | undefined;
const svg = $<SVGSVGElement>("#me-ov");
svg.addEventListener("pointerdown", (e) => {
  if (!base || e.button !== 0) return;
  // No native image drag or text selection: they swallow the pan.
  e.preventDefault();
  const target = (e.target as Element).closest<SVGElement>("[data-list]");
  const p = mapPoint(e);
  if (tool !== "select") {
    const before = new Set(items.map((i) => `${i.list}:${i.key}`));
    const placed = apply(addItem(base, draft(), tool, p.x, p.z, side), (all) => all.find((i) => !before.has(`${i.list}:${i.key}`)));
    if (placed && tool === "depot") tool = "select";
    renderTools();
    return;
  }
  svg.setPointerCapture(e.pointerId);
  if (target) {
    const it = items.find((i) => i.list === target.dataset.list && i.key === target.dataset.key);
    selected = it && { list: it.list, key: it.key };
    renderOverlay();
    renderProps();
    drag = { item: it, startX: e.clientX, startY: e.clientY, from: it && { x: it.x, z: it.z }, moved: false };
  } else {
    selected = undefined;
    renderOverlay();
    renderProps();
    drag = { startX: e.clientX, startY: e.clientY, pan: { x: panX, y: panY }, moved: false };
  }
});
svg.addEventListener("pointermove", (e) => {
  const p = mapPoint(e);
  $("#me-cursor").textContent = `x ${p.x.toFixed(1)} · z ${p.z.toFixed(1)} m`;
  if (!drag) return;
  if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 3) drag.moved = true;
  if (!drag.moved) return;
  if (drag.pan) {
    panX = drag.pan.x + e.clientX - drag.startX;
    panY = drag.pan.y + e.clientY - drag.startY;
    placeFrame();
    return;
  }
  if (drag.item && drag.item.list !== "mapCover") {
    // Preview: move the marker's drawing; the edit lands on release.
    const node = svg.querySelector<SVGGElement>(`[data-list="${drag.item.list}"][data-key="${CSS.escape(drag.item.key)}"]`);
    node?.setAttribute("transform", `translate(${Math.round(p.x * 2) / 2 - drag.from!.x} ${Math.round(p.z * 2) / 2 - drag.from!.z})`);
  }
});
svg.addEventListener("pointerup", (e) => {
  const d = drag;
  drag = undefined;
  if (!d?.moved || !d.item || d.item.list === "mapCover") return;
  const p = mapPoint(e),
    item = d.item;
  if (!apply(moveItem(base!, draft(), item, p.x, p.z), (all) => all.find((i) => i.list === item.list && i.key === item.key)))
    renderOverlay();
});
svg.addEventListener("pointercancel", () => {
  drag = undefined;
});
svg.addEventListener("lostpointercapture", () => {
  drag = undefined;
});
// Dragging the bare stage round a zoomed-out map pans too, and a browser
// never gets to treat the map picture as an image to drag away.
const stage = $("#me-stage");
stage.addEventListener("dragstart", (e) => e.preventDefault());
stage.addEventListener("pointerdown", (e) => {
  if (!base || e.button !== 0 || svg.contains(e.target as Node)) return;
  e.preventDefault();
  svg.setPointerCapture(e.pointerId);
  drag = { startX: e.clientX, startY: e.clientY, pan: { x: panX, y: panY }, moved: false };
});
svg.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2, { x: e.clientX, y: e.clientY });
  },
  { passive: false },
);
new ResizeObserver(() => placeFrame()).observe($("#me-stage"));

// --- Controls --------------------------------------------------------------
$("#me-map").addEventListener("change", (e) => {
  location.hash = (e.target as HTMLSelectElement).value;
});
window.addEventListener("hashchange", () => {
  const next = editable.find((m) => m.id === location.hash.slice(1));
  if (next && next !== field) void choose(next);
});
$("#me-mode").addEventListener("change", (e) => void chooseMode((e.target as HTMLSelectElement).value as PatchMode));
root.querySelector(".me-palette")!.addEventListener("click", (e) => {
  const t = (e.target as Element).closest<HTMLButtonElement>("[data-tool]");
  if (t) {
    tool = t.dataset.tool as typeof tool;
    renderTools();
    return;
  }
  const s = (e.target as Element).closest<HTMLButtonElement>("[data-side]");
  if (s) {
    side = s.dataset.side as Team;
    root.querySelectorAll<HTMLButtonElement>("[data-side]").forEach((b) => b.setAttribute("aria-pressed", String(b === s)));
  }
});
for (const id of ["#me-l-obj", "#me-l-cover", "#me-l-grid"]) $(id).addEventListener("change", renderOverlay);
$("#me-zin").addEventListener("click", () => zoomBy(1.4));
$("#me-zout").addEventListener("click", () => zoomBy(1 / 1.4));
$("#me-zfit").addEventListener("click", () => {
  fit();
  renderOverlay();
});
$("#me-undo").addEventListener("click", undoLast);
function undoLast() {
  const last = undo.pop();
  if (!last) return;
  drafts = last;
  save();
  refresh();
  void buildRoutes(base!, token);
}
$("#me-reset").addEventListener("click", () => {
  if (!confirm(`Throw away your edits to ${field.name} and go back to the layout the game has now?`)) return;
  undo.push(structuredClone(drafts));
  drafts = Object.fromEntries(bases.map((b) => [b.mode, committed(field.id, b.mode)]));
  save();
  refresh();
  void buildRoutes(base!, token);
});
document.addEventListener("keydown", (e) => {
  if ((e.target as Element).closest("input, select, textarea")) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    undoLast();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "Delete" || e.key === "Backspace") {
    e.preventDefault();
    deleteSelected();
  } else if (e.key === "Escape") {
    tool = "select";
    selected = undefined;
    renderTools();
    renderOverlay();
    renderProps();
  } else if (e.key.toLowerCase() === "v") {
    tool = "select";
    renderTools();
  } else if (e.key.toLowerCase() === "f") {
    tool = mode === "ctf" ? "stand" : "flag";
    renderTools();
  } else if (e.key.toLowerCase() === "b") {
    tool = "sandbag";
    renderTools();
  }
});

const fileText = () => layoutText(layoutFile(field.id, drafts));
function download() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([fileText()], { type: "application/json" }));
  a.download = `${field.id}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$("#me-export").addEventListener("click", download);
// The game reads the draft this page keeps in the browser (src/app/page-map.ts ?draft).
$("#me-playtest").addEventListener("click", () => {
  save();
  const q = new URLSearchParams({ map: field.id });
  if (mode === "ctf") q.set("mode", "ctf");
  if (mode === "domination" && field.offensive) q.set("mode", "domination");
  q.set("draft", "1");
  window.open(`${publicAsset("")}?${q}`, "_blank", "noopener");
});
$("#me-submit").addEventListener("click", async () => {
  if (local) {
    const r = await fetch("/__map-layout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ map: field.id, text: fileText() }),
    }).catch(() => undefined);
    toast(
      r?.ok
        ? `Saved src/layouts/${field.id}.json. Commit and push it to open a pull request.`
        : "Couldn't save: is this the editor from npm run editor?",
    );
    return;
  }
  download();
  const upload = `${repository}/upload/main/src/layouts`;
  const dialog = $<HTMLDialogElement>("#me-dialog");
  dialog.innerHTML = `<h2>Submit ${esc(field.name)}</h2><ol>
    <li>Your browser just downloaded <b>${esc(field.id)}.json</b>.</li>
    <li>On the GitHub page that opens, drag that file onto the page. It replaces the map's current file.</li>
    <li>Write a line saying what you changed, choose <b>Create a new branch for this commit and start a pull request</b>, and press <b>Propose changes</b>.</li>
    <li>The game's checks run on the pull request. Once they pass and it's merged, the change goes live with the next deploy.</li>
  </ol><p class="me-small">This uses your own GitHub account and its access to the repository; the editor never signs in anywhere.</p>
  <div class="me-actions"><a class="me-primary" href="${upload}" target="_blank" rel="noopener">Open GitHub's upload page</a><button type="button" id="me-dialog-close">Close</button></div>`;
  dialog.querySelector("#me-dialog-close")!.addEventListener("click", () => dialog.close());
  dialog.showModal();
});

void choose(field);
