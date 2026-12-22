// The landing page's map of the fronts: an engraved map of the Western Front
// with the Dardanelles inset, one pin per battlefield, and a dossier beside it
// that describes the battlefield picked. Picking a pin only tells the page
// (src/site/solo.ts): nothing is loaded or built until Deploy.
//
// The geography is generated (tools/fronts-geography.mjs); everything here is
// static data, so the drawing is built as markup.
import { battlefieldInfo, teamSizeLine } from "./battlefield-info";
import { eastLand, eastSheet, westBorders, westLand, westRivers, westSheet, type FrontsSheet } from "./fronts-geography";
import type { MapDefinition } from "./map";
import { publicAsset } from "./public-assets";
import "./fronts-map.css";
import { mapTraits } from "./map-traits";

type Sheet = "west" | "east";
type Side = "above" | "below" | "left" | "right";
export interface FrontPin {
  sheet: Sheet;
  lon: number;
  lat: number;
  // Where the medallion sits, from the place itself, in map units: close
  // battlefields (Ypres, Verdun) fan out on leader lines.
  dx: number;
  dy: number;
  label: Side;
  // The real place, said in the dossier. Fictional battlefields say where
  // they are pinned, not a claim about the place.
  place: string;
}

export const frontPins: Record<string, FrontPin> = {
  trenches: { sheet: "west", lon: 2.957, lat: 50.866, dx: 50, dy: -58, label: "right", place: "Frezenberg, east of Ypres" },
  "night-raid": { sheet: "west", lon: 2.885, lat: 50.851, dx: -48, dy: -66, label: "left", place: "The Ypres salient" },
  training: { sheet: "west", lon: 1.64, lat: 50.515, dx: -70, dy: -18, label: "left", place: "Étaples, the base depot" },
  village: { sheet: "west", lon: 2.78, lat: 50.29, dx: -74, dy: 30, label: "left", place: "Artois" },
  "spring-offensive": { sheet: "west", lon: 3.287, lat: 49.848, dx: -70, dy: 50, label: "below", place: "St. Quentin" },
  zeppelin: { sheet: "west", lon: 4.2, lat: 49.62, dx: 52, dy: -84, label: "right", place: "Above the Western Front" },
  verdun: { sheet: "west", lon: 5.43, lat: 49.19, dx: -58, dy: 56, label: "below", place: "Fleury, before Verdun" },
  "fort-vaux": { sheet: "west", lon: 5.47, lat: 49.2, dx: 62, dy: 34, label: "right", place: "Fort Vaux, Verdun" },
  sawmill: { sheet: "west", lon: 7.07, lat: 48.01, dx: 40, dy: 44, label: "above", place: "The Vosges" },
  railhead: { sheet: "west", lon: 2.85, lat: 50.1, dx: 52, dy: 18, label: "right", place: "Bapaume" },
  "flanders-sky": { sheet: "west", lon: 3.05, lat: 50.72, dx: 62, dy: -26, label: "right", place: "Above the Lys" },
  gallipoli: { sheet: "east", lon: 26.28, lat: 40.24, dx: -52, dy: -36, label: "above", place: "Anzac Cove" },
};

// Where the inset sits on the sheet.
export const inset = { x: 14, y: 510 };
const legend = { x: 806, y: 14, width: 180, height: 116 };

export function project(sheet: FrontsSheet, lon: number, lat: number): [number, number] {
  return [(lon - sheet.lon0) * sheet.squeeze * sheet.scale, (sheet.lat0 - lat) * sheet.scale];
}
/** A pin's place and medallion in the map's own units. */
export function pinPoint(pin: FrontPin) {
  const [x, y] = pin.sheet === "west" ? project(westSheet, pin.lon, pin.lat) : project(eastSheet, pin.lon, pin.lat);
  const ox = pin.sheet === "east" ? inset.x : 0,
    oy = pin.sheet === "east" ? inset.y : 0;
  return { x: x + ox, y: y + oy, mx: x + ox + pin.dx, my: y + oy + pin.dy };
}

// The line of trenches from the sea to Switzerland, roughly as it stood
// from 1915 to early 1918. Lon/lat.
const frontLine: [number, number][] = [
  [2.73, 51.15],
  [2.86, 51.0],
  [2.98, 50.88],
  [2.94, 50.78],
  [2.88, 50.69],
  [2.82, 50.53],
  [2.79, 50.4],
  [2.8, 50.29],
  [2.72, 50.12],
  [2.68, 50.0],
  [2.78, 49.83],
  [2.83, 49.69],
  [3.0, 49.56],
  [3.2, 49.46],
  [3.52, 49.4],
  [3.82, 49.33],
  [4.05, 49.29],
  [4.4, 49.2],
  [4.8, 49.19],
  [5.0, 49.22],
  [5.25, 49.25],
  [5.42, 49.22],
  [5.6, 49.13],
  [5.55, 48.93],
  [5.75, 48.88],
  [6.05, 48.9],
  [6.4, 48.75],
  [6.8, 48.58],
  [7.05, 48.4],
  [7.1, 48.15],
  [7.15, 47.9],
  [7.12, 47.7],
  [7.15, 47.49],
];
const cities: [string, number, number, Side][] = [
  ["London", -0.13, 51.51, "above"],
  ["Paris", 2.35, 48.86, "right"],
  ["Brussels", 4.35, 50.85, "right"],
  ["Antwerp", 4.4, 51.22, "right"],
  ["Calais", 1.86, 50.95, "left"],
  ["Amiens", 2.3, 49.89, "left"],
  ["Lille", 3.06, 50.63, "right"],
  ["Rouen", 1.1, 49.44, "below"],
  ["Reims", 4.03, 49.26, "below"],
  ["Nancy", 6.18, 48.69, "left"],
  ["Metz", 6.18, 49.12, "right"],
  ["Strasbourg", 7.75, 48.58, "left"],
  ["Cologne", 6.96, 50.94, "right"],
];
const countries: [string, number, number, number?][] = [
  ["ENGLAND", -1.4, 51.95],
  ["FRANCE", 1.6, 47.95],
  ["BELGIUM", 4.75, 50.5],
  ["HOLLAND", 5.0, 51.8],
  ["GERMANY", 7.25, 50.15],
  ["SWITZERLAND", 6.75, 47.3],
];
const seas: [string, number, number, number?][] = [
  ["NORTH SEA", 3.0, 52.05],
  ["ENGLISH CHANNEL", -0.6, 50.3, -8],
];

const n = (v: number) => Math.round(v * 10) / 10;
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function label(text: string, x: number, y: number, side: Side, cls: string, gap = 6) {
  const [ax, ay, anchor] =
    side === "above"
      ? [x, y - gap, "middle"]
      : side === "below"
        ? [x, y + gap + 9, "middle"]
        : side === "left"
          ? [x - gap, y + 3.5, "end"]
          : [x + gap, y + 3.5, "start"];
  return `<text class="${cls}" x="${n(ax)}" y="${n(ay)}" text-anchor="${anchor}">${escape(text)}</text>`;
}

/** The engraved sheet, without pins. */
export function frontsSheetSVG() {
  const line = frontLine
    .map(([lon, lat]) => project(westSheet, lon, lat))
    .map(([x, y], i) => `${i ? "L" : "M"}${n(x)} ${n(y)}`)
    .join("");
  const at = (lon: number, lat: number) => project(westSheet, lon, lat);
  const town = ([name, lon, lat, side]: [string, number, number, Side]) => {
    const [x, y] = at(lon, lat);
    return `<circle class="fm-town" cx="${n(x)}" cy="${n(y)}" r="2.6"/>${label(name, x, y, side, "fm-town-name", 5)}`;
  };
  const named =
    (cls: string) =>
    ([name, lon, lat, angle = 0]: [string, number, number, number?]) => {
      const [x, y] = at(lon, lat);
      return `<text class="${cls}" x="${n(x)}" y="${n(y)}" text-anchor="middle"${angle ? ` transform="rotate(${angle} ${n(x)} ${n(y)})"` : ""}>${name}</text>`;
    };
  const [ax, ay] = at(7.42, 48.38);
  const [cx, cy] = at(2.15, 51.82);
  const e = (lon: number, lat: number) => project(eastSheet, lon, lat);
  const [hx, hy] = e(26.18, 40.045),
    [kx, ky] = e(26.405, 40.155),
    [sx, sy] = e(26.03, 40.12),
    [dx, dy] = e(26.46, 40.24),
    [gx, gy] = e(26.47, 40.36);
  const km = (100 / 111.2) * westSheet.scale;
  return `<defs>
    <pattern id="fm-sea" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 3H6" class="fm-sea-line"/></pattern>
    <clipPath id="fm-inset-clip"><rect width="${eastSheet.width}" height="${eastSheet.height}"/></clipPath>
  </defs>
  <rect class="fm-sea" width="${westSheet.width}" height="${westSheet.height}"/>
  <rect width="${westSheet.width}" height="${westSheet.height}" fill="url(#fm-sea)"/>
  <path class="fm-coast-wash" d="${westLand}"/>
  <path class="fm-land" d="${westLand}"/>
  <path class="fm-rivers" d="${westRivers}"/>
  <path class="fm-borders" d="${westBorders}"/>
  ${countries.map(named("fm-country")).join("")}
  ${seas.map(named("fm-sea-name")).join("")}
  <text class="fm-region" x="${n(ax)}" y="${n(ay)}" text-anchor="middle" transform="rotate(-72 ${n(ax)} ${n(ay)})">Alsace-Lorraine</text>
  <path class="fm-front-wash" d="${line}"/>
  <path class="fm-front" d="${line}"/>
  ${cities.map(town).join("")}
  <g class="fm-compass" transform="translate(${n(cx)} ${n(cy)})"><circle r="17"/><path d="M0-25L4.5 0L0 25L-4.5 0Z"/><path class="fm-compass-n" d="M0-25L4.5 0H-4.5Z"/><text y="-29" text-anchor="middle">N</text></g>
  <g class="fm-legend" transform="translate(${legend.x} ${legend.y})">
    <rect class="fm-panel" width="${legend.width}" height="${legend.height}"/>
    <text class="fm-legend-title" x="${legend.width / 2}" y="20" text-anchor="middle">THE WESTERN FRONT</text>
    <text class="fm-legend-sub" x="${legend.width / 2}" y="34" text-anchor="middle">1914 – 1918</text>
    <path class="fm-front-wash" d="M14 52H44"/><path class="fm-front" d="M14 52H44"/><text class="fm-legend-text" x="52" y="55">The line, 1915–1917</text>
    <circle class="fm-town" cx="29" cy="72" r="2.6"/><text class="fm-legend-text" x="52" y="75">Town</text>
    <circle class="fm-legend-pin" cx="29" cy="91" r="6"/><text class="fm-legend-text" x="52" y="94">Battlefield</text>
    <path class="fm-scale" d="M14 106H${n(14 + km)}M14 102V110M${n(14 + km / 2)} 103V109M${n(14 + km)} 102V110"/><text class="fm-legend-text" x="${n(20 + km)}" y="109">100 km</text>
  </g>
  <g class="fm-inset" transform="translate(${inset.x} ${inset.y})">
    <g clip-path="url(#fm-inset-clip)">
      <rect class="fm-sea" width="${eastSheet.width}" height="${eastSheet.height}"/>
      <rect width="${eastSheet.width}" height="${eastSheet.height}" fill="url(#fm-sea)"/>
      <path class="fm-coast-wash" d="${eastLand}"/>
      <path class="fm-land" d="${eastLand}"/>
      <text class="fm-sea-name" x="${n(sx)}" y="${n(sy)}" text-anchor="middle" transform="rotate(-62 ${n(sx)} ${n(sy)})">AEGEAN SEA</text>
      <text class="fm-sea-name" x="${n(dx)}" y="${n(dy)}" text-anchor="middle" transform="rotate(-38 ${n(dx)} ${n(dy)})">DARDANELLES</text>
      <text class="fm-country" x="${n(gx)}" y="${n(gy)}" text-anchor="middle" transform="rotate(-38 ${n(gx)} ${n(gy)})">GALLIPOLI</text>
      <circle class="fm-town" cx="${n(hx)}" cy="${n(hy)}" r="2.2"/>${label("Cape Helles", hx, hy, "right", "fm-town-name", 5)}
      <circle class="fm-town" cx="${n(kx)}" cy="${n(ky)}" r="2.2"/>${label("Chanak", kx, ky, "right", "fm-town-name", 5)}
    </g>
    <rect class="fm-inset-frame" width="${eastSheet.width}" height="${eastSheet.height}"/>
    <rect class="fm-panel" x="0" y="-22" width="${eastSheet.width}" height="22"/>
    <text class="fm-inset-title" x="${eastSheet.width / 2}" y="-7" text-anchor="middle">THE DARDANELLES · 1915</text>
  </g>`;
}

/** A battlefield on the map: the website's catalogue (src/site/catalogue.ts) has them. */
export interface FrontEntry {
  id: string;
  name: string;
}

// The order modes, said plainly, for the dossier. Written out: working them out
// reads the whole map, which lays a battlefield out (src/lazy-map.ts) and froze
// the page while a pin was only hovered. fronts-map.test.ts checks them.
export const battlefieldModeNames: Partial<Record<MapDefinition["id"], readonly string[]>> = {
  "fort-vaux": ["Domination"],
  zeppelin: ["Domination", "Burn the Airship"],
  training: ["Basic training", "Timed course", "Free practice"],
  trenches: ["Attack and defend", "Hold the Line", "Domination", "Capture the flag"],
  "night-raid": ["Domination", "Capture the flag", "Lights Out"],
  village: ["Attack and defend", "Hold the Line", "Domination", "Capture the flag"],
  verdun: ["Attack and defend", "Hold the Line", "Domination", "Capture the flag"],
  "spring-offensive": ["Attack and defend", "Hold the Line", "Domination", "Capture the flag", "Eye in the Sky"],
  gallipoli: ["Attack and defend", "Hold the Line", "Domination"],
  sawmill: ["Capture the flag"],
  railhead: ["Domination", "Capture the flag"],
  "flanders-sky": ["Dawn Patrol"],
};
export const modeNames = (map: { id: string }): readonly string[] => battlefieldModeNames[map.id as MapDefinition["id"]] ?? [];

const medallion = 15;
function pinSVG(id: string, pin: FrontPin, entry: FrontEntry, index: number) {
  const { x, y, mx, my } = pinPoint(pin);
  const length = Math.hypot(mx - x, my - y),
    ux = (mx - x) / length,
    uy = (my - y) / length;
  const name = escape(entry.name);
  const [lx, ly] =
    pin.label === "above"
      ? [mx, my - medallion - 8]
      : pin.label === "below"
        ? [mx, my + medallion + 16]
        : pin.label === "left"
          ? [mx - medallion - 8, my + 4]
          : [mx + medallion + 8, my + 4];
  const anchor = pin.label === "left" ? "end" : pin.label === "right" ? "start" : "middle";
  const glyph =
    id === "zeppelin"
      ? `<path class="fm-pin-glyph" d="M-8 0C-8-3.4-3-4.6 1-4.6S8-2.6 9 0C8 2.6 5 4.6 1 4.6S-8 3.4-8 0ZM-8 0L-11-3.5V3.5Z"/>`
      : `<text class="fm-pin-number" y="4.5" text-anchor="middle">${["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"][index] ?? index + 1}</text>`;
  return `<g class="fm-pin" data-front="${id}" role="radio" tabindex="-1" aria-checked="false" aria-label="${name}, ${escape(pin.place)}" style="--i:${index}">
    <circle class="fm-reach" cx="${n(mx)}" cy="${n(my)}" r="24"/>
    <path class="fm-leader" d="M${n(x)} ${n(y)}L${n(mx - ux * medallion)} ${n(my - uy * medallion)}"/>
    <circle class="fm-spot" cx="${n(x)}" cy="${n(y)}" r="3.2"/>
    <g class="fm-medal" transform="translate(${n(mx)} ${n(my)})"><circle class="fm-pulse" r="${medallion}"/><circle class="fm-ring" r="${medallion}"/><circle class="fm-face" r="${medallion - 3}"/>${glyph}</g>
    <text class="fm-pin-name" x="${n(lx)}" y="${n(ly)}" text-anchor="${anchor}">${name}</text>
  </g>`;
}

/** The map and dossier; `pick` hears every battlefield picked, and `show` marks one without telling anyone. */
export function mountFrontsMap(entries: readonly FrontEntry[], picked: string, pick: (id: string) => void) {
  const shown = entries.filter((entry) => frontPins[entry.id]);
  const figure = document.createElement("div");
  figure.className = "fronts";
  figure.innerHTML = `<div class="fronts-sheet"><svg class="fronts-svg" viewBox="0 0 ${westSheet.width} ${westSheet.height}" role="radiogroup" aria-label="Map of the fronts: pick a battlefield">
      ${frontsSheetSVG()}
      <g class="fm-pins">${shown.map((entry, i) => pinSVG(entry.id, frontPins[entry.id], entry, i)).join("")}</g>
    </svg></div>
    <aside class="fronts-dossier" aria-live="polite">
      <div class="fronts-dossier-picture"><img alt="" width="640" height="360"><em class="tank-badge" hidden>TANKS</em></div>
      <div class="fronts-dossier-body">
        <div class="eyebrow fronts-dossier-place"></div>
        <h3 class="fronts-dossier-name"></h3>
        <div class="fronts-dossier-setting"></div>
        <ul class="fronts-dossier-modes"></ul>
        <p class="fronts-dossier-text"></p>
      </div>
    </aside>`;
  const byId = new Map(shown.map((entry) => [entry.id, entry]));
  const pins = new Map(
    Array.from(figure.querySelectorAll<SVGGElement>(".fm-pin"), (pin) => [pin.dataset.front!, pin] as [string, SVGGElement]),
  );
  const dossier = figure.querySelector<HTMLElement>(".fronts-dossier")!;
  let showing = "";
  const show = (id: string) => {
    const entry = byId.get(id);
    if (!entry || id === showing) return;
    showing = id;
    const info = (battlefieldInfo as Record<string, { setting: string; factions: string; description: string } | undefined>)[id];
    for (const [pid, pin] of pins) {
      pin.classList.toggle("current", pid === id);
      pin.setAttribute("aria-checked", String(pid === id));
      pin.setAttribute("tabindex", pid === id ? "0" : "-1");
    }
    dossier.classList.remove("swap");
    void dossier.offsetWidth;
    dossier.classList.add("swap");
    const picture = dossier.querySelector<HTMLImageElement>("img")!;
    picture.src = publicAsset(`previews/${id}.jpg`);
    picture.alt = `${entry.name} battlefield`;
    dossier.querySelector<HTMLElement>(".tank-badge")!.hidden = !mapTraits(entry).tanks;
    dossier.querySelector(".fronts-dossier-place")!.textContent = info?.setting ?? frontPins[id].place;
    dossier.querySelector(".fronts-dossier-name")!.textContent = entry.name;
    dossier.querySelector(".fronts-dossier-setting")!.textContent = info?.factions ?? "";
    dossier
      .querySelector(".fronts-dossier-modes")!
      .replaceChildren(...modeNames(entry).map((name) => Object.assign(document.createElement("li"), { textContent: name })));
    dossier.querySelector(".fronts-dossier-text")!.textContent =
      `${teamSizeLine(entry as { id: MapDefinition["id"] })}${info?.description ?? ""}`;
  };
  show(byId.has(picked) ? picked : shown[0].id);
  // The pins drop in the first time the sheet scrolls into view; a phone,
  // which scrolls the sheet sideways, starts it on the line.
  if (typeof IntersectionObserver === "function") {
    figure.classList.add("arming");
    const watch = new IntersectionObserver(
      (seen) => {
        if (!seen.some((entry) => entry.isIntersecting)) return;
        watch.disconnect();
        figure.classList.replace("arming", "seen");
        const sheet = figure.querySelector<HTMLElement>(".fronts-sheet")!;
        if (sheet.scrollWidth > sheet.clientWidth) sheet.scrollLeft = sheet.scrollWidth * 0.52 - sheet.clientWidth / 2;
      },
      { threshold: 0.25 },
    );
    watch.observe(figure);
  }
  const choose = (id: string) => {
    show(id);
    pick(id);
  };
  figure.addEventListener("click", (e) => {
    const pin = (e.target as Element).closest?.<SVGGElement>(".fm-pin");
    if (pin) choose(pin.dataset.front!);
  });
  // A radio group: the arrow keys walk the pins in the order they are numbered.
  figure.addEventListener("keydown", (e) => {
    const pin = (e.target as Element).closest?.<SVGGElement>(".fm-pin");
    if (!pin) return;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step && e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    const at = shown.findIndex((entry) => entry.id === pin.dataset.front);
    const next = shown[(at + (step ?? 0) + shown.length) % shown.length];
    choose(next.id);
    pins.get(next.id)!.focus();
  });
  return { element: figure, show };
}
