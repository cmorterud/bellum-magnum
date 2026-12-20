// Capture the flag in the world: a stand at each pickup point, a signboard at
// each team's drop point, and the flags themselves, on their stands, lying
// where a carrier fell, or held high in both of a carrier's hands.
// Presentation only; flag state comes from Game.ctf.
import type { RenderScene } from "./render/scene";
import * as pc from "playcanvas";
import { flagColor, flagRingColor } from "./flag";
import { groundHeight } from "./map";
import { firstPersonView } from "./player-view";
import { ctfRules, type CtfFlag } from "./ctf";
import {
  bodyClothYaw,
  bodyGrip,
  carriedFlagScale,
  carriedStaffThickness,
  homeFlagScale,
  staffRotation,
  viewClothYaw,
  viewGrip,
  type StaffGrip,
} from "./flag-carry";
import type { Team } from "./sim-types";
import { hue } from "./team-colors";
import type { Renderer } from "./rendering";

// Staff and stand sizes, in metres, before the flag is scaled up
// (carriedFlagScale): carried, its staff rises well over a metre above the
// carrier's head, so a raider is picked out above a trench parapet.
const staff = 1.75,
  standTop = 1.05,
  segments = 28;

interface FlagModel {
  banner: pc.Entity;
  ring: pc.Entity[];
  state: string;
}
const staffThickness = 0.05;

export class CtfMarkers {
  private root?: pc.Entity;
  private models = new Map<string, FlagModel>();
  constructor(private renderer: Renderer) {}

  reset(g: RenderScene) {
    this.root?.destroy();
    this.root = undefined;
    this.models.clear();
    const ctf = g.ctf;
    if (!ctf) return;
    const r = this.renderer,
      map = g.map;
    this.root = new pc.Entity("capture the flag");
    r.app.root.addChild(this.root);
    for (const f of ctf.flags) {
      const stand = new pc.Entity(`flag stand ${f.id}`);
      this.root.addChild(stand);
      stand.setPosition(f.home.x, f.home.y, f.home.z);
      // An ammunition box with a post: the flag's stand in the trench bay.
      r.cube("flag stand box", 0, 0.22, 0, 0.72, 0.44, 0.5, "#4f4230", false, stand);
      r.cube("flag stand band", 0, 0.3, 0, 0.74, 0.06, 0.52, flagRingColor(hue(g, f.team), map), false, stand);
      r.cube("flag stand post", 0, 0.44 + (standTop - 0.44) / 2, 0, 0.09, standTop - 0.44, 0.09, "#6d5a3e", false, stand);
      const ring = this.ring(stand, f.home, ctfRules.pickupRadius, flagRingColor(hue(g, f.team), map), g);
      this.models.set(f.id, { banner: this.banner(hue(g, f.team), g), ring, state: "" });
    }
    for (const team of ["blue", "red"] as const) {
      const drop = ctf.drops[team],
        post = new pc.Entity(`flag drop ${team}`);
      this.root.addChild(post);
      post.setPosition(drop.x, drop.y, drop.z);
      // A signboard on a tall post: plain to a carrier looking for home.
      r.cube("drop post", 0, 1.3, 0, 0.11, 2.6, 0.11, "#5d4b33", false, post);
      r.cube("drop board", 0, 2.35, 0, 1.25, 0.5, 0.06, flagColor(hue(g, team), map), false, post);
      r.cube("drop board band", 0, 2.12, 0, 1.25, 0.06, 0.07, "#e8dfc4", false, post);
      r.cube("drop board", 0, 2.35, 0, 0.06, 0.5, 1.25, flagColor(hue(g, team), map), false, post);
      this.ring(post, drop, ctfRules.dropRadius, flagColor(hue(g, team), map), g);
    }
  }

  // A dashed painted ring on the ground around a point.
  private ring(parent: pc.Entity, at: { x: number; y: number; z: number }, radius: number, color: string, g: RenderScene) {
    const parts: pc.Entity[] = [];
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2,
        x = Math.sin(a) * radius,
        z = Math.cos(a) * radius;
      const ground = groundHeight(at.x + x, at.z + z, g.map);
      // Where the ring meets a trench wall it stops rather than climbing it.
      if (Math.abs(ground - at.y) > 0.5) continue;
      const e = this.renderer.cube("flag ring", x, ground - at.y + 0.04, z, 0.14, 0.04, radius * 0.13, color, false, parent);
      e.setLocalEulerAngles(0, (a * 180) / Math.PI, 0);
      parts.push(e);
    }
    return parts;
  }

  // The flag on its staff; the staff's foot is the entity's origin.
  private banner(team: Team, g: RenderScene) {
    const r = this.renderer,
      banner = new pc.Entity("ctf flag");
    this.root!.addChild(banner);
    r.cube("ctf flag staff", 0, staff / 2, 0, staffThickness, staff, staffThickness, "#a39a82", false, banner);
    // It ripples in the map's wind (src/wind.ts) but keeps its set: a carried
    // flag turns with its carrier.
    const mesh = r.flagMesh(0.85, 0.52, 30);
    const e = new pc.Entity("ctf flag cloth");
    e.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, r.flagMaterial(flagColor(team, g.map)), e)], castShadows: false });
    banner.addChild(e);
    // The cloth runs out along the entity's +x, a little to the rear: from
    // behind a carrier it shows its face rather than its edge.
    e.setLocalPosition(0.03, staff - 0.03, 0);
    e.setLocalEulerAngles(0, -25, 0);
    return banner;
  }

  draw(g: RenderScene, overview = false) {
    const ctf = g.ctf;
    if (!ctf || !this.root) return;
    for (const f of ctf.flags) {
      const model = this.models.get(f.id)!;
      const state = f.state;
      if (model.state !== state) {
        model.state = state;
        const color = state === "home" ? flagRingColor(hue(g, f.team), g.map) : flagRingColor("neutral", g.map);
        for (const part of model.ring) part.render!.material = this.renderer.material(color);
      }
      this.place(g, f, model.banner, overview);
    }
  }

  private place(g: RenderScene, f: CtfFlag, banner: pc.Entity, overview: boolean) {
    if (f.state === "restocking") {
      banner.enabled = false;
      return;
    }
    // Big everywhere: a standard on its stand (its top about 4.5 m up), and
    // on the ground the size a carrier holds it.
    this.scale(banner, f.state === "home" ? homeFlagScale : carriedFlagScale, staffThickness * carriedStaffThickness);
    if (f.state === "home") {
      banner.enabled = true;
      banner.setPosition(f.home.x, f.home.y + standTop, f.home.z);
      // The cloth flies along the line, square on to both sides: raiders
      // coming across no man's land see its face, not its edge.
      banner.setEulerAngles(0, f.team === "blue" ? 90 : -90, 0);
      return;
    }
    if (f.state === "dropped" && f.at) {
      banner.enabled = true;
      // Fallen staff leaning on the ground.
      banner.setPosition(f.at.x, f.at.y + 0.05, f.at.z);
      banner.setEulerAngles(62, (f.id.charCodeAt(0) * 47) % 360, 0);
      return;
    }
    // Held in both hands in front of the carrier (src/flag-carry.ts). Your
    // own is drawn from the first-person view's frame instead (placeView).
    const p = g.players[f.carrier!];
    const frame =
      p.hp > 0 && !(p.id === g.localPlayerId && firstPersonView(p) && !overview) ? this.renderer.flagStaffFrame(p.id) : undefined;
    banner.enabled = !!frame;
    if (frame) this.hold(banner, frame, bodyGrip, bodyClothYaw);
  }

  // The flag on its staff in a carrier's grip: the frame's transform, then
  // the staff's foot, lean and the cloth's set, scaled up to carrying size.
  private hold(banner: pc.Entity, frame: pc.Mat4, grip: StaffGrip, clothYaw: number, bob?: readonly [number, number]) {
    const foot = frame.transformPoint(new pc.Vec3(grip.foot[0] + (bob?.[0] ?? 0), grip.foot[1] + (bob?.[1] ?? 0), grip.foot[2]));
    const turn = new pc.Quat().setFromMat4(frame);
    banner.setPosition(foot);
    banner.setRotation(turn.mul(staffRotation(grip.along)).mul(new pc.Quat().setFromEulerAngles(0, clothYaw, 0)));
    this.scale(banner, carriedFlagScale, staffThickness * carriedStaffThickness);
  }
  private scale(banner: pc.Entity, by: number, thickness: number) {
    if (banner.getLocalScale().x === by) return;
    banner.setLocalScale(by, by, by);
    const pole = banner.findByName("ctf flag staff") as pc.Entity | null;
    const size = pole?.getLocalScale();
    if (pole && size) pole.setLocalScale(thickness, size.y, thickness);
  }

  // The local carrier's own flag in first person: frame is the view's, or
  // undefined when the view shows no staff.
  placeView(g: RenderScene, frame: pc.Mat4 | undefined, bob?: readonly [number, number]) {
    const ctf = g.ctf;
    if (!ctf || !this.root || !frame) return;
    const f = ctf.flags.find((q) => q.state === "carried" && q.carrier === g.localPlayerId);
    const banner = f && this.models.get(f.id)?.banner;
    if (!banner) return;
    banner.enabled = true;
    this.hold(banner, frame, viewGrip, viewClothYaw, bob);
  }
}
