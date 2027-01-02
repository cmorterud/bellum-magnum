import { reportAge, shownFlags } from "./flag-reports";
import { mineLethal } from "./mine";
import { flagJobOnMap } from "./flag-jobs-view";
import { jobOnMap } from "./job-view";
import { momentOnMap } from "./moment-view";
import { mineMarked } from "./mine-view";
import { closeQuartersRules, isFoundWeapon } from "./close-quarters";
import { playArea, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import type { Game } from "./simulation";
import { flagPosition } from "./ctf";
import { flagStatus } from "./offensive";
import { activeBarrage, attackSign } from "./zero-hour";
import { fortLevel, fortLevels as levels, type FortLevel } from "./fort-plan";
import { breachOpen } from "./fort-lamps";
import { createTacticalRoutes, drawTacticalTerrain, paintTacticalRoutes } from "./tactical-terrain";
import { hue, viewerOf } from "./team-colors";
import type { Team } from "./sim-types";
import { aidPostsOpen } from "./aid-posts";
import { allyMarks, drawAidMark, drawAllyDot, drawIronMark, drawSquadMark, fitCanvas } from "./ally-marks";
import { armoured } from "./iron-rules";
import { sidePosts } from "./artillery";
import { cloudPatches } from "./gas";
import {
  flagKey,
  flagStrength,
  MarkPictures,
  paintArrow,
  paintFlag,
  paintGas,
  paintNorth,
  paintSymbol,
  type FlagLook,
} from "./minimap-marks";

// Heading-up minimap: the soldier stays in the middle with the arrow pointing
// up, and the battlefield turns under them as they look around, so "ahead" on
// the minimap is ahead on screen. It shows the ground within `minimapRadius`
// metres (closer in a fort, an airship or a small yard, `minimapRadiusFor`); flags and drop points beyond that wait on the rim in their real
// direction. Letters, symbols and the N mark turn back the other way, so they
// always read upright.
//
// Position and markers follow the HUD's 20 Hz update; the turn itself follows
// the view every frame (`draw`), so the map never lags the mouse.
//
// All of it is one upright canvas. As some twenty page elements turning one way
// and their letters the other, Chrome worked out their styles and painted the
// page again every frame: 2 of Spring Offensive's 50 pictures a second on the
// T4 (2026-12-28). The ground, the soldiers' dots and each mark are pictures
// of their own, drawn only when they change and laid down turned.
export const minimapRadius = 75;
const closeRadius = 36;
/** A field no wider than this is shown as close as a fort: at the usual reach Railhead's yard was a stamp in the middle of a dark frame. */
const smallField = 60;
export const minimapRadiusFor = (map: Pick<MapDefinition, "fort" | "zeppelin" | "playArea">) =>
  map.fort || map.zeppelin || (map.playArea && Math.max(map.playArea.width, map.playArea.depth) <= smallField)
    ? closeRadius
    : minimapRadius;
// How far out (as a share of the radius) a marker on the rim sits.
const rimShare = 0.86;
// The ally picture's side as a share of the frame's: covers the corners at 45°.
const allyCanvasShare = 1.42;
// A turn that moves nothing on the map by half a pixel is not drawn yet.
const leastTurn = 0.004;
// An open flag's ring grows and fades, over and over (as `objective-pulse` does in the stylesheet).
const pulse = { every: 1600, grows: 0.9 };

// Where a point sits in the minimap's (unturned) frame, in percent, with the
// player in the middle. A point beyond the rim is pulled in along its bearing.
export function minimapPoint(centre: Vec, point: Vec, radius = minimapRadius) {
  let dx = point.x - centre.x,
    dz = point.z - centre.z;
  const distance = Math.hypot(dx, dz),
    rim = radius * rimShare,
    edge = distance > rim;
  if (edge) {
    dx *= rim / distance;
    dz *= rim / distance;
  }
  return { left: 50 + (dx / (2 * radius)) * 100, top: 50 + (dz / (2 * radius)) * 100, edge };
}

type Mark = { x: number; y: number; rim: boolean };

/** The great moment, a squad's job or a flag's: the mark in play. */
const markedOnMap = (g: Game): { x: number; z: number; r?: number } | undefined =>
  momentOnMap(g, g.localPlayer.team) ?? jobOnMap(g, g.localPlayer.team) ?? flagJobOnMap(g);

export class Minimap {
  private face = document.createElement("canvas");
  // The whole battlefield with its roads and trenches, north up.
  private relief = document.createElement("canvas");
  private ground = document.createElement("canvas");
  // Friendly soldiers (src/ally-marks.ts), larger than the frame so its corners stay covered at any turn.
  private allies = document.createElement("canvas");
  private pictures = new MarkPictures();
  private routes?: SVGSVGElement;
  /** What the player's squad has pointed at (src/coop/squad-marks.ts), online. */
  marks: () => readonly { at: Vec; hostile: boolean }[] = () => [];
  private frameSize = 0;
  private map?: MapDefinition;
  private holed = false;
  private viewer?: Team;
  private terrainRevision = -1;
  // Fort Vaux: the level the player is on (src/fort-plan.ts).
  private level: FortLevel = "gallery";
  private nextDraw = 0;
  private centre: Vec = { x: 0, z: 0 };
  private heading = NaN;
  private radius = minimapRadius;
  private alive = true;
  // What stands on the map, in the frame's pixels from its middle, north up.
  private flags: (Mark & { look: FlagLook })[] = [];
  private symbols: (Mark & { text: string; size: number; colour: string; blinks: boolean })[] = [];
  private gas: { x: number; z: number; radius: number }[] = [];
  private danger?: { x: number; z: number; across: number };
  private barrage?: { near: number; far: number; firing: boolean };
  // Something on it changed since it was last drawn.
  private stale = true;
  private still = false;

  constructor(private frame: HTMLElement) {
    this.face.className = "minimap-face";
    this.face.setAttribute("aria-hidden", "true");
    addEventListener("resize", () => {
      this.frameSize = 0;
    });
    // Its first context decides that the graphics chip draws it: it is laid down every frame.
    this.allies.getContext?.("2d");
    this.still = !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  }

  /** What it shows, for the page's own checks: they read it before the next frame has painted it. */
  shown(now: number) {
    this.draw(now);
    return {
      heading: this.heading,
      centre: { ...this.centre },
      radius: this.radius,
      player: this.alive,
      flags: this.flags.map((f) => ({ id: f.look.id, x: f.x, y: f.y })),
      relief: this.relief,
    };
  }

  /** Draws it turned so the way the player looks (yaw 0 = north) points up; without a yaw it stays as it was turned. */
  draw(now: number, yaw = this.heading) {
    const pulsing = !this.still && (this.flags.some((f) => f.look.active) || this.symbols.some((s) => s.blinks));
    if (Number.isFinite(yaw) && !(Math.abs(yaw - this.heading) < leastTurn)) this.heading = yaw;
    else if (!this.stale && !pulsing) return;
    this.stale = false;
    this.paint(now);
  }

  private paint(now: number) {
    const size = this.frameSize,
      ctx = this.face.getContext?.("2d");
    if (!ctx || !size || !this.map) return;
    const scale = this.pictures.scale,
      mid = size / 2,
      metre = size / (2 * this.radius),
      turn = -(this.heading || 0),
      { width, depth } = playArea(this.map);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = "#182625";
    ctx.fillRect(0, 0, size, size);
    ctx.translate(mid, mid);
    ctx.rotate(turn);
    // In metres, from the middle of the battlefield.
    ctx.save();
    ctx.scale(metre, metre);
    ctx.translate(-this.centre.x, -this.centre.z);
    ctx.drawImage(this.ground, -width / 2, -depth / 2, width, depth);
    for (const g of this.gas) this.pictures.lay(ctx, "gas", 40, g.x, g.z, (ink) => paintGas(ink, 40), g.radius / 40);
    ctx.restore();
    if (this.barrage) this.paintBarrage(ctx, this.barrage, metre, depth);
    if (this.danger) this.paintDanger(ctx, this.danger, metre);
    const reach = size * allyCanvasShare;
    ctx.drawImage(this.allies, -reach / 2, -reach / 2, reach, reach);
    // Letters and symbols stay upright: only their places turn.
    ctx.rotate(-turn);
    const c = Math.cos(turn),
      s = Math.sin(turn),
      at = (m: Mark) => ({ x: m.x * c - m.y * s, y: m.x * s + m.y * c });
    // North sits on the rim, straight "up" the unturned map.
    const north = at({ x: 0, y: -mid * rimShare, rim: true });
    this.pictures.lay(ctx, "north", 8, north.x, north.y, paintNorth);
    const wave = (now % pulse.every) / pulse.every,
      swell = 1 - (1 - wave) ** 2;
    for (const last of [false, true])
      for (const flag of this.flags) {
        const { look } = flag;
        // The objectives lie over the others.
        if (look.active !== last) continue;
        const { x, y } = at(flag),
          { alpha, size: large } = flagStrength(look);
        ctx.globalAlpha = alpha;
        this.pictures.lay(ctx, flagKey(look, this.pictures.shapes), 16, x, y, (ink) => paintFlag(ink, look), large);
        if (!look.active) continue;
        ctx.globalAlpha = this.still ? 0.5 : 0.9 * (1 - swell);
        const grown = this.still ? 1 : 1 + pulse.grows * swell;
        ctx.beginPath();
        ctx.arc(x, y, 8.5 * grown, 0, Math.PI * 2);
        ctx.lineWidth = 2 * grown;
        ctx.strokeStyle = "#ede5c8";
        ctx.stroke();
      }
    for (const mark of this.symbols) {
      const { x, y } = at(mark),
        beat = Math.abs(((now / 700) % 2) - 1);
      ctx.globalAlpha = mark.blinks && !this.still ? 0.4 + 0.6 * beat : mark.rim ? 0.8 : 1;
      this.pictures.lay(ctx, mark.text + mark.colour, 12, x, y, (ink) => paintSymbol(ink, mark.text, mark.size, mark.colour));
    }
    ctx.globalAlpha = 1;
    if (this.alive) this.pictures.lay(ctx, "player", 12, 0, 0, paintArrow);
  }

  // Zero hour: the band the barrage is falling on, in bars (dashed while the guns lift).
  private paintBarrage(ctx: CanvasRenderingContext2D, band: { near: number; far: number; firing: boolean }, metre: number, depth: number) {
    const left = (Math.min(band.near, band.far) - this.centre.x) * metre,
      width = Math.max(2, Math.abs(band.far - band.near) * metre),
      top = Math.max(-this.frameSize, (-depth / 2 - this.centre.z) * metre),
      bottom = Math.min(this.frameSize, (depth / 2 - this.centre.z) * metre);
    const bar = band.firing ? 8 : 9;
    if (band.firing) {
      ctx.fillStyle = "rgba(240, 160, 80, 0.25)";
      ctx.fillRect(left, top, width, bottom - top);
    }
    ctx.fillStyle = band.firing ? "rgba(240, 120, 60, 0.42)" : "rgba(240, 160, 80, 0.45)";
    ctx.beginPath();
    // Counted from the map's own edge, so the bars stay on the ground as he walks.
    const from = (-depth / 2 - this.centre.z) * metre;
    for (let y = from + Math.max(0, Math.floor((top - from) / bar)) * bar; y < bottom; y += bar)
      ctx.rect(left, y, width, band.firing ? 4 : 3);
    ctx.fill();
  }

  // The ground over the mine from the warning until it goes up, or a charge your side can work.
  private paintDanger(ctx: CanvasRenderingContext2D, danger: { x: number; z: number; across: number }, metre: number) {
    const x = (danger.x - this.centre.x) * metre,
      y = (danger.z - this.centre.z) * metre;
    ctx.beginPath();
    if (danger.across) {
      const r = Math.max(2, (danger.across * metre) / 2 - 1);
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 90, 40, 0.38)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ffb347";
      ctx.stroke();
      return;
    }
    for (const [dx, dy] of [
      [0, -6.4],
      [6.4, 0],
      [0, 6.4],
      [-6.4, 0],
    ])
      ctx.lineTo(x + dx, y + dy);
    ctx.fillStyle = "#ffb347";
    ctx.fill();
  }

  // The frame's size only changes with the window; reading it every HUD update
  // would force a layout, so it is read again only after a resize.
  private fit() {
    if (this.frameSize) return;
    const size = this.frame.clientWidth;
    if (!size) return;
    const scale = Math.max(1, Math.min(2, globalThis.devicePixelRatio || 1));
    this.frameSize = size;
    this.face.width = this.face.height = Math.round(size * scale);
    this.pictures.clear();
    this.pictures.scale = this.face.width / size;
    this.pictures.font = getComputedStyle(this.frame).fontFamily;
    this.layGround();
  }

  // The relief with its roads and trench lines, as sharp as the frame shows them.
  private layGround() {
    if (!this.map || !this.frameSize || !this.relief.width) return;
    const { width, depth } = playArea(this.map),
      sharp = Math.min((this.frameSize * this.pictures.scale) / (2 * this.radius), 2048 / Math.max(width, depth)),
      ctx = this.ground.getContext("2d");
    if (!ctx) return;
    this.ground.width = Math.round(width * sharp);
    this.ground.height = Math.round(depth * sharp);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(this.relief, 0, 0, this.ground.width, this.ground.height);
    if (this.routes) {
      const lines = document.createElement("canvas");
      lines.width = this.ground.width;
      lines.height = this.ground.height;
      const pen = lines.getContext("2d")!;
      pen.scale(lines.width / width, lines.height / depth);
      paintTacticalRoutes(pen, this.routes);
      ctx.globalAlpha = 0.55;
      ctx.drawImage(lines, 0, 0);
    }
    this.stale = true;
  }

  update(g: Game, showFlags: boolean) {
    const { map, tick } = g;
    if (this.map !== map || this.viewer !== viewerOf(g)) {
      this.map = map;
      this.viewer = viewerOf(g);
      this.terrainRevision = -1;
      this.nextDraw = 0;
      this.radius = minimapRadiusFor(map);
      this.routes = createTacticalRoutes(map, this.viewer) as SVGSVGElement;
      this.frame.replaceChildren(this.face);
      this.frameSize = 0;
    }
    this.fit();
    const revision = map.destruction?.revision ?? 0;
    // Consecutive impacts can change terrain each tick. Redraw at most once a second.
    // The default size shares the tactical map's cached relief.
    const level = map.fort ? fortLevel(g.localPlayer.y) : this.level;
    // A fort's plan changes only as its turret goes up, an airship's as her bombs go.
    const holed = !!(map.fort || map.zeppelin) && breachOpen(map);
    if (
      level !== this.level ||
      holed !== this.holed ||
      (revision !== this.terrainRevision && tick >= this.nextDraw && (!map.fort || this.terrainRevision < 0))
    ) {
      this.level = level;
      this.holed = holed;
      drawTacticalTerrain(this.relief, map, undefined, level, this.viewer);
      this.terrainRevision = revision;
      this.nextDraw = tick + 30;
      this.layGround();
    }
    const p = g.localPlayer;
    // A dead soldier's minimap stays where they fell until they redeploy.
    if (p.hp > 0) this.centre = { x: p.x, z: p.z };
    this.alive = p.hp > 0;
    this.pictures.shapes = !!this.frame.closest?.(".team-shapes");
    this.placeMarks(g, showFlags);
    this.gas = g.gas.clouds.flatMap((c) => cloudPatches(c, tick, playArea(map), map));
    const moment = g.localPlayer && !mineMarked(g) ? markedOnMap(g) : undefined;
    this.danger =
      g.mine && mineMarked(g)
        ? { x: g.mine.x, z: g.mine.z, across: mineLethal(map) * 2 }
        : moment && { x: moment.x, z: moment.z, across: (moment.r ?? 0) * 2 };
    const band = g.offensive && activeBarrage(g),
      half = playArea(map).width / 2,
      toward = g.offensive ? attackSign(g.offensive.attacker) : 1,
      inside = (x: number) => Math.max(-half, Math.min(half, x * toward));
    this.barrage = band ? { near: inside(band.near), far: inside(band.far), firing: band.firing } : undefined;
    this.drawAllies(g);
    this.stale = true;
  }

  private placeMarks(g: Game, showFlags: boolean) {
    this.flags = [];
    this.symbols = [];
    if (!showFlags) return;
    const place = (point: Vec): Mark => {
      const at = minimapPoint(this.centre, point, this.radius);
      return { x: ((at.left - 50) / 100) * this.frameSize, y: ((at.top - 50) / 100) * this.frameSize, rim: at.edge };
    };
    shownFlags(g).forEach((sector, i) => {
      const at = place(sector),
        f = g.ctf?.flags[i],
        // Attack and defend: a flag outside the open phase is greyed with a padlock,
        // and on the rim only those in play stay, so a far-off row doesn't pile up there.
        status = flagStatus(g, i);
      if (at.rim && status !== "open") return;
      const off = g.map.fort && sector.y !== undefined ? sector.y - levels[this.level] : 0;
      this.flags.push({
        ...at,
        look: {
          id: sector.id,
          // A pickup point shows its team while its flag is on the stand.
          state: f
            ? f.state === "home"
              ? hue(g, f.team)
              : "empty"
            : sector.contested
              ? "contested"
              : sector.owner
                ? hue(g, sector.owner)
                : "neutral",
          status,
          active: !!(g.offensive || g.orders) && status === "open",
          rim: at.rim,
          // An old report is drawn faded (src/flag-reports.ts).
          old: reportAge(g, sector) !== undefined,
          level: Math.abs(off) < 1 ? "" : off > 0 ? "up" : "down",
        },
      });
    });
    // Capture the flag: each side's drop point, and each flag away from its stand.
    const colour = (team: Team) => (hue(g, team) === "blue" ? "#69c5ef" : "#f38e7b");
    for (const team of g.ctf ? (["blue", "red"] as const) : [])
      this.symbols.push({ ...place(g.ctf!.drops[team]), text: "◆", size: 11, colour: colour(team), blinks: false });
    for (const f of g.ctf?.flags ?? [])
      if (f.state === "carried" || f.state === "dropped") {
        const at = flagPosition(g, f);
        if (at) this.symbols.push({ ...place(at), text: "⚑", size: 13, colour: colour(f.team), blinks: f.state === "dropped" });
      }
  }

  // Bots on your side as small blue dots within reach; people in a co-op
  // squad as green dots, waiting on the rim when they are farther off.
  private drawAllies(g: Game) {
    const size = this.frameSize * allyCanvasShare,
      ctx = fitCanvas(this.allies, size, size);
    if (!ctx) return;
    const scale = this.frameSize / (2 * this.radius),
      mid = size / 2;
    const reach = (allyCanvasShare / 2) * 2 * this.radius,
      rim = this.radius * rimShare;
    // Your side's observation posts in reach: small gold triangles.
    if (g.artillery.enabled)
      for (const o of sidePosts(g, g.localPlayer.team)) {
        const dx = o.x - this.centre.x,
          dz = o.z - this.centre.z;
        if (Math.hypot(dx, dz) > reach) continue;
        const x = mid + dx * scale,
          y = mid + dz * scale,
          r = this.frameSize < 150 ? 3.5 : 4.5;
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.lineTo(x + r, y + r * 0.7);
        ctx.lineTo(x - r, y + r * 0.7);
        ctx.closePath();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#0d1a1c";
        ctx.stroke();
        ctx.fillStyle = "#efd07b";
        ctx.fill();
      }
    // Your side's aid posts, where hurt men are patched up.
    for (const post of aidPostsOpen(g)) {
      const dx = post.x - this.centre.x,
        dz = post.z - this.centre.z;
      if (post.team !== g.localPlayer.team || Math.hypot(dx, dz) > reach) continue;
      drawAidMark(ctx, mid + dx * scale, mid + dz * scale, this.frameSize < 150 ? 3.5 : 4.5);
    }
    // Close-quarters weapons lying near: small white diamonds.
    for (const drop of g.weaponDrops.list) {
      if (!isFoundWeapon(drop.weapon)) continue;
      const dx = drop.points[0].x - this.centre.x,
        dz = drop.points[0].z - this.centre.z;
      if (Math.hypot(dx, dz) > Math.min(reach, closeQuartersRules.shown)) continue;
      const x = mid + dx * scale,
        y = mid + dz * scale,
        r = this.frameSize < 150 ? 3 : 4;
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#0d1a1c";
      ctx.stroke();
      ctx.fillStyle = "#f4f1e6";
      ctx.fill();
    }
    // An iron trooper shows to both sides wherever he is (src/iron-trooper.ts).
    for (const q of g.players) {
      if (!armoured(q) || q.id === g.localPlayerId) continue;
      const dx = q.x - this.centre.x,
        dz = q.z - this.centre.z,
        k = Math.min(1, rim / Math.max(1, Math.hypot(dx, dz)));
      drawIronMark(ctx, mid + dx * k * scale, mid + dz * k * scale, q.team === g.localPlayer?.team, this.frameSize < 150 ? 0.85 : 1);
    }
    for (const a of allyMarks(g)) {
      let dx = a.x - this.centre.x,
        dz = a.z - this.centre.z;
      const distance = Math.hypot(dx, dz);
      if (a.human && distance > rim) {
        dx *= rim / distance;
        dz *= rim / distance;
      } else if (distance > reach) continue;
      // A man on another floor of a fort is drawn faint.
      ctx.globalAlpha = g.map.fort && a.y !== undefined && fortLevel(a.y) !== this.level ? 0.35 : 1;
      drawAllyDot(ctx, mid + dx * scale, mid + dz * scale, a.human, this.frameSize < 150 ? 0.85 : 1, a.section, a.hostile);
    }
    ctx.globalAlpha = 1;
    // What the squad has pointed at, on the rim when it is farther off.
    for (const { at, hostile } of this.marks()) {
      const dx = at.x - this.centre.x,
        dz = at.z - this.centre.z,
        k = Math.min(1, rim / Math.max(1, Math.hypot(dx, dz)));
      drawSquadMark(ctx, mid + dx * k * scale, mid + dz * k * scale, hostile, this.frameSize < 150 ? 0.85 : 1);
    }
  }
}
