// The guns behind the horse lines: two horse artillery batteries on the crest,
// firing over the riders' heads from the muster until they lift. Drawn and
// heard only. Which shells land where, and whom they hit, is the room's
// (src/missions/charge.ts); these fire by the same clock on every page.
import * as pc from "playcanvas";
import type { BattleAudio } from "../battle-audio";
import type { BattleFxCore } from "../battle-fx";
import type { V3 } from "../engine/vec";
import { fieldGunMeshes, mergeMeshes, place, type MeshData } from "../field-gun-geometry";
import { fieldGunRules } from "../field-gun-stats";
import type { MapDefinition } from "../map";
import { shellStreak } from "../shell-streak";
import { gunTimes } from "./course";
import { clipRow, riderRow } from "./gait";
import { plainHeight } from "./horse";
import type { Mounted } from "./riders-view";
import { trenchAt, type ChargeSetting } from "./setting";

export const batteryRules = {
  guns: 8,
  /** Metres behind the players' line, between guns, and left clear in the middle for the eye. */
  back: 46,
  apart: 11,
  gap: 8,
  /** Seconds between two rounds of one gun: with eight of them, one every 0.6 s. */
  every: 4.8,
  /** Seconds a shell is in the air, and how high it goes. */
  flight: 3.1,
  over: 62,
  laid: 0.24,
  /** Metres the barrel runs back, and seconds until it is home. */
  recoil: 0.62,
  home: 0.85,
  /** Past this nobody can make out a gun; its flash still shows. */
  seen: 420,
  heard: 520,
};
const R = batteryRules;
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};

export const gunPlaces = (s: ChargeSetting) =>
  Array.from({ length: R.guns }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    return {
      x: s.start + R.back + 1.6 * hash(i + 3),
      z: side * (R.gap + (i >> 1) * R.apart),
      phase: ((i * 3) % R.guns) * (R.every / R.guns),
    };
  });
/** Which round a gun is on, so many seconds into the match, and how long ago it went; undefined before its first. */
export function roundAt(phase: number, seconds: number) {
  const t = seconds - 1.2 - phase,
    n = Math.floor(t / R.every);
  return n < 0 ? undefined : { n, since: t - n * R.every };
}
/** Where a gun's round comes down: on the first trench or the second. */
function target(s: ChargeSetting, gun: number, n: number) {
  const a = hash(gun * 5.3 + n * 1.7),
    trench = a < 0.65 ? s.trenches[0] : (s.trenches[1] ?? s.trenches[0]),
    z = (hash(gun * 2.1 + n * 3.9) * 2 - 1) * (s.half - 6);
  return { x: (trenchAt(trench, z) ?? trench.pieces[0].x) + (hash(gun + n * 7.7) * 2 - 1) * 9, z };
}

const tones = {
  paint: "#4c4d38",
  wood: "#5c4a33",
  iron: "#57564f",
  dark: "#24241f",
  cradle: "#4c4d38",
  sight: "#3a3a36",
  barrel: "#45463a",
  breech: "#6b6b64",
};
const linear = (hex: string) => [1, 3, 5].map((i) => (Number.parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
/** An 18-pounder in two pieces, the carriage with its cradle and the barrel that slides on it, each one painted mesh. */
function gunMeshes(device: pc.GraphicsDevice) {
  const all = fieldGunMeshes("qf18"),
    made = (keys: (keyof typeof tones)[], laid: (key: keyof typeof tones, m: MeshData) => MeshData) => {
      const parts = keys.map((key) => laid(key, all[key])),
        merged = mergeMeshes(parts),
        mesh = new pc.Mesh(device);
      mesh.setPositions(merged.positions);
      mesh.setNormals(merged.normals);
      mesh.setColors(parts.flatMap((m, i) => Array.from({ length: m.positions.length / 3 }, () => [...linear(tones[keys[i]]), 1]).flat()));
      mesh.setIndices(merged.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      mesh.incRefCount();
      return mesh;
    };
  return {
    carriage: made(["paint", "wood", "iron", "dark", "cradle", "sight"], (key, m) =>
      key === "cradle" || key === "sight" ? place(m, [0, fieldGunRules.boreHeight, 0], { x: R.laid }) : m,
    ),
    barrel: made(["barrel", "breech"], (_, m) => m),
  };
}

interface Gun {
  at: V3;
  phase: number;
  root: pc.Entity;
  barrel: pc.Entity;
  /** The last round drawn, so that each flashes once. */
  fired: number;
  landed: number;
}
const plain: Mounted = {
  x: 0,
  y: 0,
  z: 0,
  yaw: -Math.PI / 2,
  pitch: 0,
  lean: 0,
  size: 1,
  own: 0.5,
  row: 0,
  from: 0,
  blend: 1,
  riderRow: 0,
  coat: 0,
  ours: true,
  blow: 0.12,
  horse: false,
  rider: false,
};
/** Behind his gun and to its side, facing it more or less; whether he works it. */
const crew = [
  { back: 1.15, side: -0.72, yaw: 0.5, serves: true },
  { back: 1.7, side: 0.78, yaw: -0.4, serves: true },
  { back: 3.6, side: 1.7, yaw: -0.9, serves: false },
  { back: 4.4, side: -1.9, yaw: 0.35, serves: false },
];

export class BatteryLine {
  private guns: Gun[] = [];
  private meshes: pc.Mesh[] = [];
  private root = new pc.Entity("horse artillery");
  private roar: { at: V3; seed: number }[] = [];
  constructor(
    private app: pc.AppBase,
    parent: pc.Entity,
    private map: MapDefinition,
    private setting: ChargeSetting,
    private material: pc.Material,
  ) {
    parent.addChild(this.root);
  }
  build() {
    const { carriage, barrel } = gunMeshes(this.app.graphicsDevice);
    this.meshes = [carriage, barrel];
    for (const g of gunPlaces(this.setting)) {
      const at = { x: g.x, y: plainHeight(g.x, g.z, this.map) - 0.04, z: g.z },
        root = new pc.Entity("horse artillery gun"),
        laid = new pc.Entity("laid"),
        slide = new pc.Entity("barrel"),
        show = (mesh: pc.Mesh, on: pc.Entity) =>
          on.addComponent("render", {
            meshInstances: [new pc.MeshInstance(mesh, this.material, on)],
            castShadows: true,
            receiveShadows: true,
          });
      root.setPosition(at.x, at.y, at.z);
      root.setEulerAngles(0, 90, 0);
      laid.setLocalPosition(0, fieldGunRules.boreHeight, 0);
      laid.setLocalEulerAngles((R.laid * 180) / Math.PI, 0, 0);
      show(carriage, root);
      show(barrel, slide);
      laid.addChild(slide);
      root.addChild(laid);
      this.root.addChild(root);
      this.guns.push({ at, phase: g.phase, root, barrel: slide, fired: -1, landed: -1 });
    }
  }
  /** The guns, their crews and teams, and what they have in the air. `ride` is seconds since the whistle, below 0 before it. */
  draw(
    f: { seconds: number; ride: number; eye: V3; over: boolean; core: BattleFxCore },
    add: (q: Mounted, distance: number, seen: boolean) => void,
    ahead: V3,
  ) {
    const { open, stop } = gunTimes(this.setting),
      near = Math.hypot(this.guns[0].at.x - f.eye.x, f.eye.z) < R.seen,
      quiet = f.over || f.ride > stop - R.flight;
    this.root.enabled = near;
    this.roar.length = 0;
    this.guns.forEach((g, i) => {
      const round = roundAt(g.phase, f.seconds);
      if (round && !quiet) this.fire(g, i, round, f, f.ride < open);
      const since = round && g.fired === round.n ? round.since : R.home,
        kick = since < 0.07 ? since / 0.07 : Math.max(0, 1 - (since - 0.07) / R.home) ** 2;
      if (!near) return;
      g.barrel.setLocalPosition(0, 0, R.recoil * kick);
      const see = (q: Mounted, d: number) => add(q, d, (q.x - f.eye.x) * ahead.x + (q.z - f.eye.z) * ahead.z > -4);
      crew.forEach((c, k) => {
        const x = g.at.x + c.back,
          z = g.at.z + c.side,
          own = hash(i * 7 + k),
          d = Math.hypot(x - f.eye.x, z - f.eye.z);
        if (d > 190) return;
        // The loaders keep time with the gun; the rest stand to their work.
        const t = c.serves ? (round && !quiet ? round.since / R.every + k * 0.07 : 0) : f.seconds / 9 + own;
        see(
          {
            ...plain,
            x,
            y: plainHeight(x, z, this.map),
            z,
            yaw: plain.yaw + c.yaw,
            own,
            row: clipRow("stand", 0),
            riderRow: riderRow(c.serves ? "serve" : "guard", t),
            afoot: true,
          },
          d,
        );
      });
      // Every other gun's team waits behind with the limber, two and two.
      if (i % 4 < 2)
        for (let k = 0; k < 4; k++) {
          const x = g.at.x + 17.5 + (k >> 1) * 2.9,
            z = g.at.z + (k % 2 ? 0.72 : -0.72),
            d = Math.hypot(x - f.eye.x, z - f.eye.z),
            own = hash(i * 3 + k + 40);
          if (d < 260)
            see(
              {
                ...plain,
                x,
                y: plainHeight(x, z, this.map),
                z,
                yaw: Math.PI / 2,
                own,
                coat: (i + k) % 4,
                row: clipRow("stand", f.seconds / 8 + own),
                horse: true,
              },
              d,
            );
        }
    });
  }
  private fire(
    g: Gun,
    i: number,
    round: { n: number; since: number },
    f: { seconds: number; eye: V3; core: BattleFxCore },
    alone: boolean,
  ) {
    const seed = i * 131 + round.n,
      up = Math.sin(R.laid),
      flat = Math.cos(R.laid),
      from = { x: g.at.x - 2.3 * flat, y: g.at.y + fieldGunRules.boreHeight + 2.3 * up, z: g.at.z };
    if (g.fired !== round.n && round.since < 0.4) {
      f.core.gunBlast(from, { x: -flat, y: up, z: 0 }, seed, 0.62);
      this.roar.push({ at: from, seed });
    }
    g.fired = round.n;
    const t = round.since / R.flight,
      to = target(this.setting, i, round.n);
    if (t < 1) {
      const at = {
        x: from.x + (to.x - from.x) * t,
        y: from.y + (1 - from.y + 0) * t + R.over * 4 * t * (1 - t),
        z: from.z + (to.z - from.z) * t,
      };
      f.core.streaks.push(
        shellStreak(
          at,
          { x: (to.x - from.x) / R.flight, y: (R.over * 4 * (1 - 2 * t)) / R.flight, z: (to.z - from.z) / R.flight },
          f.eye,
          7e5 + seed,
        ),
      );
    } else if (g.landed !== round.n) {
      g.landed = round.n;
      // Until the real bombardment opens, the ranging rounds are only to look at.
      if (alone) f.core.blast({ x: to.x, y: plainHeight(to.x, to.z, this.map), z: to.z }, "field", seed, 1.25);
    }
  }
  /** Their reports, once each. */
  hear(audio: BattleAudio, ear: V3) {
    for (const r of this.roar) {
      const distance = Math.hypot(r.at.x - ear.x, r.at.z - ear.z);
      if (distance < R.heard)
        audio.play({ kind: "fieldGun", at: r.at, distance, seed: r.seed, volume: 0.34 * Math.max(0, 1 - distance / R.heard) ** 2 });
    }
    this.roar.length = 0;
  }
  destroy() {
    this.root.destroy();
    for (const m of this.meshes) {
      m.decRefCount();
      m.destroy();
    }
  }
}
