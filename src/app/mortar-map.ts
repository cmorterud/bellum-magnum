// The mortarman's map: hold the aim button at a trench mortar and the ground
// ahead of the tube is shown from above, with where the next bomb will land,
// how far the tube reaches and the ground it may not fire on. The mouse moves
// the mark, and the fire button works as it does without the map
// (src/mortar-lay.ts, src/mortar.ts).
import { allyMarks, drawAllyDot, fitCanvas } from "../ally-marks";
import { emplacementRules, mountedGun, type Emplacement } from "../emplacements";
import type { Vec } from "../engine/vec";
import { shownFlags } from "../flag-reports";
import { playArea, type MapDefinition } from "../map";
import { mortarAim, mortarSpread, mortarTargetBlocked } from "../mortar";
import { mortarLayRules, moveLay, noFireGround, windTo } from "../mortar-lay";
import { mortarRules } from "../mortar-stats";
import type { Game } from "../simulation";
import { createTacticalRoutes, drawTacticalTerrain } from "../tactical-terrain";
import { hue, viewerOf } from "../team-colors";

// The ground the panel shows, in metres: across, ahead of the tube and behind it.
const shown = { across: 176, ahead: 126, behind: 12 };
const flagColours = { blue: "#64bdd6", red: "#e38e77" };

export class MortarMap {
  open = false;
  private readonly root = document.createElement("section");
  private readonly field = document.createElement("div");
  private readonly plane = document.createElement("div");
  private readonly terrain = document.createElement("canvas");
  private readonly marks = document.createElement("canvas");
  private readonly status = document.createElement("p");
  private map?: MapDefinition;
  private viewer?: string;
  private gun?: Emplacement;
  private terrainRevision = -1;
  private nextDraw = 0;
  private size = { width: 0, height: 0 };
  private noFire: { at: number; cells: Vec[] } = { at: -Infinity, cells: [] };
  // The range the mark asks for, until the tube is wound there or W and S take over.
  private wanted?: number;

  constructor(parent: HTMLElement) {
    this.root.className = "mortar-map";
    this.root.hidden = true;
    this.root.setAttribute("aria-label", "Mortar map");
    this.field.className = "mortar-field";
    this.plane.className = "mortar-plane";
    this.marks.className = "mortar-marks";
    this.terrain.getContext("2d", { willReadFrequently: true });
    this.field.append(this.plane, this.marks);
    this.root.append(this.field, this.status);
    parent.append(this.root);
    addEventListener("resize", () => {
      this.size.width = 0;
    });
  }

  /** The mortar the player kneels at, if he does. */
  private mortar(g: Game) {
    const gun = g.localPlayer.hp > 0 ? mountedGun(g, g.localPlayer) : undefined;
    return gun?.mortar ? gun : undefined;
  }

  /** Moves the mark by pixels of mouse travel; the way the tube should face, or undefined while the map is shut. */
  drag(g: Game, yaw: number, right: number, down: number, speed: number): number | undefined {
    const gun = this.open ? this.mortar(g) : undefined;
    if (!gun) return undefined;
    const k = mortarLayRules.metresPerPixel * speed,
      lay = moveLay(gun, { yaw, range: this.wanted ?? gun.mortar!.range }, right * k, -down * k);
    this.wanted = lay.range;
    return lay.yaw;
  }

  /** The order to the range card this tick: the keys' if they are pressed, otherwise towards the mark. */
  wind(g: Game, keys: number) {
    const gun = this.mortar(g);
    // By hand the card goes at half speed, for a finer touch.
    if (!gun || keys) this.wanted = undefined;
    if (!gun) return keys;
    if (this.wanted === undefined) return keys / 2;
    const order = windTo(gun.mortar!.range, this.wanted);
    if (!order && !this.open) this.wanted = undefined;
    return order;
  }

  update(g: Game, aiming: boolean) {
    const gun = this.mortar(g);
    this.open = aiming && !!gun;
    if (this.root.hidden === this.open) this.root.hidden = !this.open;
    if (!gun || !this.open) return;
    this.lay(g, gun);
    this.draw(g, gun);
  }

  // The ground under the marks, turned so that the way the tube was set up is up.
  private lay(g: Game, gun: Emplacement) {
    const { map } = g,
      viewer = viewerOf(g),
      area = playArea(map);
    if (this.map !== map || this.viewer !== viewer) {
      this.map = map;
      this.viewer = viewer;
      this.gun = undefined;
      this.terrainRevision = -1;
      this.nextDraw = 0;
      this.plane.replaceChildren(this.terrain, createTacticalRoutes(map, viewer));
      this.plane.style.width = `${(area.width / shown.across) * 100}%`;
      this.plane.style.height = `${(area.depth / (shown.ahead + shown.behind)) * 100}%`;
    }
    if (this.gun?.at.x !== gun.at.x || this.gun?.at.z !== gun.at.z || this.gun?.baseYaw !== gun.baseYaw) {
      this.gun = gun;
      this.noFire.at = -Infinity;
      const left = gun.at.x / area.width + 0.5,
        top = gun.at.z / area.depth + 0.5;
      this.plane.style.left = `${50 - left * (area.width / shown.across) * 100}%`;
      this.plane.style.top = `${((shown.ahead - top * area.depth) / (shown.ahead + shown.behind)) * 100}%`;
      this.plane.style.transformOrigin = `${left * 100}% ${top * 100}%`;
      this.plane.style.rotate = `${(-gun.baseYaw).toFixed(4)}rad`;
    }
    // Shares the minimap's relief, and is repainted no more than once a second.
    const revision = map.destruction?.revision ?? 0;
    if (revision !== this.terrainRevision && g.tick >= this.nextDraw) {
      drawTacticalTerrain(this.terrain, map);
      this.terrainRevision = revision;
      this.nextDraw = g.tick + 30;
    }
  }

  private draw(g: Game, gun: Emplacement) {
    if (!this.size.width) this.size = { width: this.field.clientWidth, height: this.field.clientHeight };
    const { width, height } = this.size,
      ctx = fitCanvas(this.marks, width, height);
    if (!ctx) return;
    const scale = width / shown.across,
      sin = Math.sin(gun.baseYaw),
      cos = Math.cos(gun.baseYaw),
      tube = { x: width / 2, y: shown.ahead * scale };
    const at = (p: Vec) => {
      const dx = p.x - gun.at.x,
        dz = p.z - gun.at.z;
      return { x: tube.x + (dx * cos + dz * sin) * scale, y: tube.y - (dx * sin - dz * cos) * scale };
    };
    const { minRange, maxRange } = mortarRules,
      arc = emplacementRules.traverse,
      up = -Math.PI / 2;
    // Ground out of reach is dimmed.
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.moveTo(tube.x - Math.sin(arc) * maxRange * scale, tube.y - Math.cos(arc) * maxRange * scale);
    ctx.arc(tube.x, tube.y, maxRange * scale, up - arc, up + arc);
    ctx.arc(tube.x, tube.y, minRange * scale, up + arc, up - arc, true);
    ctx.closePath();
    ctx.fillStyle = "#0b1618a0";
    ctx.fill("evenodd");
    ctx.beginPath();
    ctx.arc(tube.x, tube.y, maxRange * scale, up - arc, up + arc);
    ctx.arc(tube.x, tube.y, minRange * scale, up + arc, up - arc, true);
    ctx.closePath();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#f4f1e6b0";
    ctx.stroke();
    // The ground by a side's spawn: it moves with the front, so it is looked at again each second.
    if (g.tick - this.noFire.at >= 30 || g.tick < this.noFire.at) this.noFire = { at: g.tick, cells: noFireGround(g, gun) };
    const cell = mortarLayRules.cell * scale;
    ctx.fillStyle = "#c8452f70";
    ctx.save();
    ctx.translate(tube.x, tube.y);
    ctx.rotate(-gun.baseYaw);
    ctx.beginPath();
    for (const c of this.noFire.cells) ctx.rect((c.x - gun.at.x) * scale - cell / 2, (c.z - gun.at.z) * scale - cell / 2, cell, cell);
    ctx.fill();
    ctx.restore();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 11px system-ui, sans-serif";
    for (const flag of shownFlags(g)) {
      const { x, y } = at(flag);
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fillStyle = flag.contested ? "#efd07b" : flag.owner ? flagColours[hue(g, flag.owner)] : "#d0c7a3";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#0d1a1c";
      ctx.stroke();
      ctx.fillStyle = "#0d1a1c";
      ctx.fillText(flag.id, x, y + 0.5);
    }
    for (const a of allyMarks(g)) {
      const { x, y } = at(a);
      drawAllyDot(ctx, x, y, a.human, 1.4, a.section, a.hostile);
    }
    // The tube.
    ctx.beginPath();
    ctx.arc(tube.x, tube.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#f4f1e6";
    ctx.fill();
    ctx.stroke();
    // Where the next bomb will land, and how wide it bursts.
    const aim = mortarAim(g, gun),
      refused = mortarTargetBlocked(g, aim),
      land = at(aim),
      colour = refused ? "#ff8a70" : "#f2d48a";
    ctx.beginPath();
    ctx.moveTo(tube.x, tube.y);
    ctx.lineTo(land.x, land.y);
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = `${colour}90`;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(land.x, land.y, mortarSpread(gun) * scale + 1, 0, Math.PI * 2);
    ctx.fillStyle = `${colour}50`;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = colour;
    ctx.stroke();
    // The mark, while the range card is still being wound to it.
    if (this.wanted !== undefined && Math.abs(this.wanted - gun.mortar!.range) > 1) {
      const mark = at({ x: gun.at.x + Math.sin(gun.yaw) * this.wanted, z: gun.at.z - Math.cos(gun.yaw) * this.wanted });
      ctx.beginPath();
      ctx.moveTo(mark.x - 7, mark.y);
      ctx.lineTo(mark.x + 7, mark.y);
      ctx.moveTo(mark.x, mark.y - 7);
      ctx.lineTo(mark.x, mark.y + 7);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    // A bomb of yours in the air, over where it is now.
    for (const bomb of g.mortars.bombs) {
      if (bomb.owner !== gun.owner) continue;
      const { x, y } = at(bomb);
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }
    const text = refused
      ? "TOO CLOSE TO A SPAWN"
      : `${Math.round(gun.mortar!.range)} m${this.noFire.cells.length ? " · NO FIRING ON THE RED GROUND" : ""}`;
    if (this.status.textContent !== text) this.status.textContent = text;
    this.status.classList.toggle("refused", refused);
  }
}
