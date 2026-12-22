// Building in Hold the Line on the page (src/hold-works.ts): the stores and
// what they buy along the bottom, the shape on the ground where it would go,
// and why it can't.
import type { V3 } from "../engine/vec";
import type { Placement } from "../emplacements";
import { groundHeight } from "../map";
import { canBuild, storesOf, workKinds, workRules, workSite, type WorkKind, type WorkOrder, type WorkSite } from "../hold-works";
import type { Renderer } from "../rendering";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { aimName, fireName, inputNames, nextName, ownGunName } from "../input-names";

const names: Record<WorkKind, string> = {
  sandbags: "SANDBAGS",
  wire: "WIRE",
  machineGun: "MACHINE GUN",
  mortar: "MORTAR",
  aidPost: "AID POST",
};
const uses: Record<WorkKind, string> = {
  sandbags: "COVER TO FIRE OVER",
  wire: "HOLDS THEM UP UNDER FIRE",
  machineGun: "MAN IT, OR A COMRADE WILL",
  mortar: "MAN IT, OR A COMRADE WILL",
  aidPost: "HEALS, HANDS OUT ROUNDS, SENDS THE FALLEN BACK SOONER",
};
export const workName = (kind: WorkKind) => names[kind];

export const canOpenBuilding = (g: Game, p: Soldier) =>
  g.hold?.phase === "build" && g.phase === "playing" && p.hp > 0 && !p.downed && p.mountedGun === undefined;
/** The kinds there are here, in the order of their number keys. */
export const buildChoices = (g: Game) => workKinds.filter((k) => canBuild(g, k));

/** Where he is looking to build: the ground his eye falls on, within reach. */
export function buildOrder(p: Soldier, kind: WorkKind, yaw: number, pitch: number): WorkOrder {
  const reach = Math.max(workRules.near + 0.3, Math.min(workRules.reach - 0.5, 1.55 / Math.tan(Math.max(0.05, -pitch))));
  return { kind, x: p.x + Math.sin(yaw) * reach, z: p.z - Math.cos(yaw) * reach, yaw };
}

export class HoldView {
  private readonly bar = document.createElement("div");
  private readonly svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  private readonly shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
  constructor(
    private readonly parent: HTMLElement,
    foot: HTMLElement,
  ) {
    this.bar.className = "hold-build";
    this.bar.hidden = true;
    this.svg.classList.add("build-shape");
    this.svg.setAttribute("aria-hidden", "true");
    this.svg.append(this.shape);
    this.svg.style.display = "none";
    parent.append(this.svg);
    foot.append(this.bar);
  }
  /** `kind`: what he is about to build, while he is. Returns the gun to draw where it would stand. */
  draw(
    renderer: Renderer,
    g: Game,
    show: boolean,
    kind: WorkKind | undefined,
    yaw: number,
    pitch: number,
    keys: { build: string; ownGun: boolean },
  ): Placement | undefined {
    const p = g.localPlayer,
      open = show && canOpenBuilding(g, p);
    const site = open && kind ? workSite(g, p, buildOrder(p, kind, yaw, pitch)) : undefined;
    this.bar.hidden = !open;
    this.parent.classList.toggle("building", open);
    if (open) {
      const html = barHTML(g, p, kind, site, keys);
      if (this.bar.innerHTML !== html) this.bar.innerHTML = html;
    }
    const path = site && !site.pose ? outline(renderer, g, site) : "";
    this.svg.style.display = path ? "" : "none";
    if (path) {
      this.shape.setAttribute("d", path);
      this.svg.classList.toggle("refused", !!site!.reason);
    }
    return site?.pose && { ...site.pose, valid: !site.reason, reason: site.reason, mortar: kind === "mortar" };
  }
}

function barHTML(g: Game, p: Soldier, kind: WorkKind | undefined, site: WorkSite | undefined, keys: { build: string; ownGun: boolean }) {
  const stores = storesOf(g, p.id),
    h = g.hold!;
  const ready = h.ready.includes(p.id),
    waiting = g.humanPlayerIds.length > 1 ? ` ${h.ready.length}/${g.humanPlayerIds.length}` : "";
  const call = `<span><b>${nextName()}</b> ${ready ? "NOT YET" : "CALL THE WAVE"}${waiting}</span>`;
  if (!kind) return `<p class="hold-line"><span class="stores">STORES ${stores}</span><span><b>${keys.build}</b> BUILD</span>${call}</p>`;
  const chips = buildChoices(g)
    .map(
      (k, i) =>
        `<span class="work${k === kind ? " chosen" : ""}${stores < workRules.cost[k] ? " dear" : ""}"><b>${i + 1}</b> ${names[k]}<small>${workRules.cost[k]}</small></span>`,
    )
    .join("");
  const own = keys.ownGun
    ? `<span class="work"><b>${inputNames.pad ? "" : buildChoices(g).length + 1}</b> ${inputNames.pad ? `${ownGunName()} · ` : ""}YOUR OWN GUN</span>`
    : "";
  const note = site?.reason ? `<span class="refused">${site.reason.toUpperCase()}</span>` : `<span>${uses[kind]}</span>`;
  return `<p class="hold-line"><span class="stores">STORES ${stores}</span>${note}</p><p class="works">${chips}${own}</p><p class="hold-line"><span><b>${fireName()}</b> PLACE</span><span><b>${aimName()}</b> DONE</span>${call}</p>`;
}

// The box it would fill, drawn over the ground: its foot, its top and its corners.
function outline(renderer: Renderer, g: Game, site: WorkSite): string {
  const eye = renderer.camera.getPosition(),
    look = renderer.camera.forward;
  const tall = site.kind === "wire" ? 0.7 : site.kind === "aidPost" ? workRules.aid.h : workRules.wall.height;
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a, b]) => ({ x: site.x + (a * site.w) / 2, z: site.z + (b * site.d) / 2 }));
  const at = (q: { x: number; z: number }, up: number): V3 => ({
    x: q.x,
    y: (site.kind === "wire" ? groundHeight(q.x, q.z, g.map) : site.y) + up,
    z: q.z,
  });
  const points = [...corners.map((q) => at(q, 0.03)), ...corners.map((q) => at(q, tall))];
  if (points.some((q) => (q.x - eye.x) * look.x + (q.y - eye.y) * look.y + (q.z - eye.z) * look.z < 0.3)) return "";
  const s = points.map((q) => {
    const r = renderer.project(q);
    return `${r.x.toFixed(1)},${r.y.toFixed(1)}`;
  });
  return `M${s.slice(0, 4).join("L")}ZM${s.slice(4).join("L")}Z${[0, 1, 2, 3].map((i) => `M${s[i]}L${s[i + 4]}`).join("")}`;
}
