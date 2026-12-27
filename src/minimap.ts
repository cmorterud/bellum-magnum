import { reportAge, shownFlags } from "./flag-reports";
import { mineLethal } from "./mine";
import { momentOnMap } from "./moment-view";
import { mineMarked } from "./mine-view";
import { closeQuartersRules, isFoundWeapon } from "./close-quarters";
import { playArea, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import type { Game } from "./simulation";
import { flagPosition } from "./ctf";
import { flagStatus } from "./offensive";
import { padlock } from "./offensive-hud";
import { activeBarrage, attackSign } from "./zero-hour";
import { fortLevel, fortLevels as levels, type FortLevel } from "./fort-plan";
import { createTacticalRoutes, drawTacticalTerrain } from "./tactical-terrain";
import { hue, viewerOf } from "./team-colors";
import type { Team } from "./sim-types";
import { aidPostsOpen } from "./aid-posts";
import { allyMarks, drawAidMark, drawAllyDot, drawIronMark, drawSquadMark, fitCanvas } from "./ally-marks";
import { armoured } from "./iron-rules";
import { sidePosts } from "./artillery";

// Heading-up minimap: the soldier stays in the middle with the arrow pointing
// up, and the battlefield turns under them as they look around, so "ahead" on
// the minimap is ahead on screen. It shows the ground within `minimapRadius`
// metres (closer inside a fort or an airship, `minimapRadiusFor`); flags and drop points beyond that wait on the rim in their real
// direction. Letters, symbols and the N mark turn back the other way, so they
// always read upright.
//
// Position and markers follow the HUD's 20 Hz update; the turn itself follows
// the view every frame (`turn`), so the map never lags the mouse.
export const minimapRadius = 75;
export const minimapRadiusFor = (map: Pick<MapDefinition, "fort" | "zeppelin">) => (map.fort || map.zeppelin ? 36 : minimapRadius);
// How far out (as a share of the radius) a marker on the rim sits.
const rimShare = 0.86;
// The ally canvas's side as a share of the frame's: covers the corners at 45°.
const allyCanvasShare = 1.42;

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

export class Minimap {
  // A CPU-backed canvas (willReadFrequently): a GPU-accelerated one becomes its
  // own composited layer, turned with the rotor over the 3D view, which costs
  // the game canvas its own display layer on macOS (see .minimap-rotor).
  private canvas = (() => {
    const c = document.createElement("canvas");
    c.getContext("2d", { willReadFrequently: true });
    return c;
  })();
  // The rotor turns with the view around the minimap's middle; the plane is
  // the whole battlefield inside it, slid so the player sits in the middle.
  private rotor = document.createElement("div");
  readonly plane = document.createElement("div");
  private flags: HTMLElement[] = [];
  // Capture the flag: each side's drop point, and each flag away from its stand.
  private drops: HTMLElement[] = [];
  private loose: HTMLElement[] = [];
  // Friendly soldiers (src/ally-marks.ts): one CPU canvas over the plane,
  // larger than the frame so its corners stay covered at any turn.
  private allies = (() => {
    const c = document.createElement("canvas");
    c.className = "minimap-allies";
    c.setAttribute("aria-hidden", "true");
    c.getContext("2d", { willReadFrequently: true });
    return c;
  })();
  /** What the player's squad has pointed at (src/coop/squad-marks.ts), online. */
  marks: () => readonly { at: Vec; hostile: boolean }[] = () => [];
  private frameSize = 0;
  private player = document.createElement("i");
  private barrage = document.createElement("i");
  private mine = document.createElement("i");
  private north = document.createElement("small");
  private map?: MapDefinition;
  private viewer?: Team;
  private terrainRevision = -1;
  // Fort Vaux: the level the player is on (src/fort-plan.ts).
  private level: FortLevel = "gallery";
  private nextDraw = 0;
  private centre: Vec = { x: 0, z: 0 };
  private heading = NaN;
  private radius = minimapRadius;

  constructor(private frame: HTMLElement) {
    this.rotor.className = "minimap-rotor";
    this.plane.className = "minimap-plane";
    this.player.className = "minimap-player";
    this.player.setAttribute("aria-hidden", "true");
    this.barrage.className = "minimap-barrage";
    this.barrage.setAttribute("aria-hidden", "true");
    this.mine.className = "minimap-mine";
    this.mine.hidden = true;
    this.mine.setAttribute("aria-hidden", "true");
    this.north.className = "minimap-north";
    this.north.textContent = "N";
    this.north.title = "North";
    addEventListener("resize", () => {
      this.frameSize = 0;
    });
  }

  // Turn the map so the way the player looks (yaw 0 = north) points up.
  turn(yaw: number) {
    if (!Number.isFinite(yaw) || Math.abs(yaw - this.heading) < 0.002) return;
    this.heading = yaw;
    this.rotor.style.rotate = `${(-yaw).toFixed(4)}rad`;
    this.turnLabels();
  }
  // Labels turn back against the rotor and stay upright.
  private turnLabels() {
    const turn = `${(this.heading || 0).toFixed(4)}rad`;
    for (const label of [this.north, ...this.flags, ...this.drops, ...this.loose]) label.style.rotate = turn;
  }

  update(g: Game, showFlags: boolean) {
    const { map, tick } = g;
    if (this.map !== map || this.viewer !== viewerOf(g)) {
      this.map = map;
      this.viewer = viewerOf(g);
      this.terrainRevision = -1;
      this.nextDraw = 0;
      const { width, depth } = playArea(map),
        radius = (this.radius = minimapRadiusFor(map));
      this.plane.style.width = `${(width / (2 * radius)) * 100}%`;
      this.plane.style.height = `${(depth / (2 * radius)) * 100}%`;
      const routes = createTacticalRoutes(map, this.viewer);
      routes.classList.add("minimap-routes");
      this.flags = g.sectors.map((sector) => {
        const flag = document.createElement("b");
        flag.className = "minimap-flag";
        flag.textContent = sector.id;
        return flag;
      });
      const marker = (cls: string, text: string) => {
        const e = document.createElement("b");
        e.className = cls;
        e.textContent = text;
        return e;
      };
      this.drops = g.ctf ? (["blue", "red"] as const).map((team) => marker(`minimap-drop ${hue(g, team)}`, "◆")) : [];
      this.loose = g.ctf?.flags.map((f) => marker(`minimap-loose ${hue(g, f.team)}`, "⚑")) ?? [];
      // A gas overlay already on the plane stays there.
      const gas = Array.from(this.plane.children).filter((e) => e.classList.contains("gas-map"));
      this.plane.replaceChildren(this.canvas, routes, ...gas, this.barrage, this.mine);
      this.rotor.replaceChildren(this.plane, this.allies, this.north, ...this.flags, ...this.drops, ...this.loose);
      this.frame.replaceChildren(this.rotor, this.player);
      this.turnLabels();
      this.frameSize = 0;
    }
    const revision = map.destruction?.revision ?? 0;
    // Consecutive impacts can change terrain each tick. Redraw at most once a second.
    // The default size shares the tactical map's cached relief.
    const level = map.fort ? fortLevel(g.localPlayer.y) : this.level;
    if (level !== this.level || (revision !== this.terrainRevision && tick >= this.nextDraw && (!map.fort || this.terrainRevision < 0))) {
      this.level = level;
      drawTacticalTerrain(this.canvas, map, undefined, level);
      this.terrainRevision = revision;
      this.nextDraw = tick + 30;
    }
    const p = g.localPlayer;
    // A dead soldier's minimap stays where they fell until they redeploy.
    if (p.hp > 0) this.centre = { x: p.x, z: p.z };
    this.player.hidden = p.hp <= 0;
    const { width, depth } = playArea(map);
    const radius = this.radius;
    this.plane.style.left = `${50 + ((-width / 2 - this.centre.x) / (2 * radius)) * 100}%`;
    this.plane.style.top = `${50 + ((-depth / 2 - this.centre.z) / (2 * radius)) * 100}%`;
    const position = (marker: HTMLElement, point: Vec) => {
      const at = minimapPoint(this.centre, point, radius);
      marker.style.left = `${at.left}%`;
      marker.style.top = `${at.top}%`;
      marker.classList.toggle("rim", at.edge);
    };
    const shown = shownFlags(g);
    this.flags.forEach((flag, i) => {
      const sector = shown[i];
      flag.hidden = !showFlags;
      if (showFlags) {
        position(flag, sector);
        const f = g.ctf?.flags[i];
        // A pickup point shows its team while its flag is on the stand.
        flag.dataset.state = f
          ? f.state === "home"
            ? hue(g, f.team)
            : "empty"
          : sector.contested
            ? "contested"
            : sector.owner
              ? hue(g, sector.owner)
              : "neutral";
        // An old report is drawn faded (src/flag-reports.ts).
        if (map.fort && sector.y !== undefined) {
          const off = sector.y - levels[level];
          flag.dataset.level = Math.abs(off) < 1 ? "" : off > 0 ? "up" : "down";
        }
        flag.classList.toggle("old-report", reportAge(g, sector) !== undefined);
        // Attack and defend: a flag outside the open phase is greyed with a padlock.
        const status = flagStatus(g, i);
        flag.classList.toggle("active", !!(g.offensive || g.orders) && status === "open");
        if (flag.dataset.status !== status) {
          flag.dataset.status = status;
          flag.innerHTML = sector.id + (status === "open" ? "" : padlock);
        }
      }
    });
    this.drops.forEach((drop, i) => {
      drop.hidden = !showFlags;
      if (showFlags) position(drop, g.ctf!.drops[i ? "red" : "blue"]);
    });
    this.loose.forEach((marker, i) => {
      const f = g.ctf!.flags[i],
        at = f.state === "carried" || f.state === "dropped" ? flagPosition(g, f) : null;
      marker.hidden = !showFlags || !at;
      if (at && showFlags) {
        position(marker, at);
        marker.dataset.state = f.state;
      }
    });
    this.drawAllies(g);
    // North sits on the rim, straight "up" the unturned map.
    position(this.north, { x: this.centre.x, z: this.centre.z - radius * 2 });
    this.mine.hidden = !mineMarked(g);
    if (g.mine && !this.mine.hidden) {
      const across = mineLethal(map) * 2;
      this.mine.style.left = `${(g.mine.x / width + 0.5) * 100}%`;
      this.mine.style.top = `${(g.mine.z / depth + 0.5) * 100}%`;
      this.mine.style.width = `${(across / width) * 100}%`;
      this.mine.style.height = `${(across / depth) * 100}%`;
    }
    const moment = this.mine.hidden && g.localPlayer ? momentOnMap(g, g.localPlayer.team) : undefined;
    if (moment) {
      this.mine.hidden = false;
      this.mine.style.left = `${(moment.x / width + 0.5) * 100}%`;
      this.mine.style.top = `${(moment.z / depth + 0.5) * 100}%`;
      this.mine.style.width = `${(((moment.r ?? 0) * 2) / width) * 100}%`;
      this.mine.style.height = `${(((moment.r ?? 0) * 2) / depth) * 100}%`;
    }
    this.mine.classList.toggle("charge", !!moment && !moment.r);
    const band = activeBarrage(g);
    this.barrage.hidden = !band;
    if (band && g.offensive) {
      const d = attackSign(g.offensive.attacker);
      const a = band.near * d,
        b = band.far * d;
      const left = (Math.min(a, b) / width + 0.5) * 100,
        right = (Math.max(a, b) / width + 0.5) * 100;
      this.barrage.style.left = `${Math.max(0, left)}%`;
      this.barrage.style.width = `${Math.max(0.8, Math.min(100, right) - Math.max(0, left))}%`;
      this.barrage.classList.toggle("waiting", !band.firing);
    }
  }
  // Bots on your side as small blue dots within reach; people in a co-op
  // squad as green dots, waiting on the rim when they are farther off.
  private drawAllies(g: Game) {
    // The frame's size only changes with the window; reading it every HUD
    // update would force a layout, so it is read again only after a resize.
    if (!this.frameSize) this.frameSize = this.frame.clientWidth;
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
      drawAllyDot(ctx, mid + dx * scale, mid + dz * scale, a.human, this.frameSize < 150 ? 0.85 : 1, a.section);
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
