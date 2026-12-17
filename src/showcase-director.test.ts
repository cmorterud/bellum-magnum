import { describe, expect, it } from "vitest";
import {
  ShowcaseDirector,
  compose,
  contactDistances,
  framing,
  frontOf,
  hotspot,
  showcaseRules,
  type FilmShot,
  type ShowcaseScene,
  type ShowcaseSoldier,
  type ShotKind,
} from "./showcase-director";
import { showcaseRefusal } from "./showcase";

const soldier = (id: number, team: "blue" | "red", x: number, z: number, hp = 100): ShowcaseSoldier => ({
  id,
  team,
  x,
  y: 0,
  z,
  yaw: team === "blue" ? Math.PI : 0,
  hp,
});

// Blue starts at z = 80 and walks north (-z); red holds at z = -80 and walks south.
function battle(t: number) {
  const soldiers: ShowcaseSoldier[] = [];
  for (let i = 0; i < 12; i++) {
    soldiers.push(soldier(i, "blue", -30 + i * 5, Math.max(-10, 80 - t * 2)));
    soldiers.push(soldier(12 + i, "red", -30 + i * 5, Math.min(10, -80 + t * 1.5)));
  }
  return soldiers;
}
const flat = (overrides: Partial<ShowcaseScene> = {}): ShowcaseScene => ({
  soldiers: battle(0),
  blasts: [],
  ground: () => 0,
  ray: () => 1,
  spawn: { blue: { x: 0, z: 90 }, red: { x: 0, z: -90 } },
  extent: { x: 100, z: 100 },
  enclosed: false,
  ...overrides,
});

// Where a world point lands on screen for a camera, as fractions of the half-frame.
function project(c: FilmShot, p: { x: number; y: number; z: number }) {
  const f = { x: c.tx - c.x, y: c.ty - c.y, z: c.tz - c.z },
    n = Math.hypot(f.x, f.y, f.z);
  f.x /= n;
  f.y /= n;
  f.z /= n;
  const r = { x: -f.z, y: 0, z: f.x },
    rn = Math.hypot(r.x, r.z);
  r.x /= rn;
  r.z /= rn;
  const u = { x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x };
  const d = { x: p.x - c.x, y: p.y - c.y, z: p.z - c.z },
    depth = d.x * f.x + d.y * f.y + d.z * f.z;
  const half = (c.fov * Math.PI) / 360,
    across = Math.atan(Math.tan(half) * framing.aspect);
  return {
    right: (d.x * r.x + d.y * r.y + d.z * r.z) / depth / Math.tan(across),
    up: (d.x * u.x + d.y * u.y + d.z * u.z) / depth / Math.tan(half),
  };
}

describe("finding the fighting", () => {
  it("measures each soldier's distance to the nearest living enemy", () => {
    const d = contactDistances([soldier(0, "blue", 0, 0), soldier(1, "red", 3, 4), soldier(2, "red", 30, 0), soldier(3, "red", 1, 0, 0)]);
    expect(d.get(0)).toBe(5);
    expect(d.get(2)).toBe(30);
    expect(d.has(3)).toBe(false);
  });

  it("takes a side's front from its leading soldiers", () => {
    const scene = flat({ soldiers: [soldier(0, "blue", 0, 10), soldier(1, "blue", 0, 60), soldier(2, "red", 0, -10)] });
    const front = frontOf(scene, "blue")!;
    expect(front.leaders[0].id).toBe(0);
    expect(front.gap).toBe(20);
  });

  it("watches the shells while nobody is in contact, and the men once they are", () => {
    const shells = [
      { x: 0, y: 0, z: -60, at: 9 },
      { x: 10, y: 0, z: -64, at: 9.5 },
    ];
    const apart = flat({ soldiers: battle(0), blasts: shells });
    // The bombardment pulls the focus most of the way to the bursts.
    expect(hotspot(apart, "blue", 10)!.z).toBeLessThan(0);
    // Old bursts are forgotten.
    expect(hotspot(apart, "blue", 10 + showcaseRules.blastMemory + 1)!.z).toBeGreaterThan(60);
    const close = flat({ soldiers: battle(60), blasts: shells });
    expect(Math.abs(hotspot(close, "blue", 10)!.z)).toBeLessThan(15);
  });
});

describe("the director", () => {
  const film = (scene: (t: number) => ShowcaseScene, seconds: number, enclosed = false) => {
    const director = new ShowcaseDirector(enclosed, 7);
    const frames: { t: number; camera: FilmShot; kind: ShotKind; dip: number }[] = [];
    for (let t = 0; t <= seconds; t += 1 / 30)
      frames.push({ t, camera: director.frame(scene(t), t, 1 / 30), kind: director.shot.kind, dip: director.dip(t) });
    return frames;
  };

  it("opens wide, then cuts between different shots, never the same twice running", () => {
    const frames = film((t) => flat({ soldiers: battle(t) }), 120);
    expect(frames[0].kind).toBe("establish");
    const kinds = frames.map((f) => f.kind).filter((k, i, all) => i === 0 || all[i - 1] !== k);
    expect(kinds.length).toBeGreaterThanOrEqual(9);
    expect(new Set(kinds).size).toBeGreaterThanOrEqual(4);
  });

  it("keeps the camera above the ground and over the battlefield", () => {
    const hill = (x: number, z: number) => 6 * Math.sin(x / 20) * Math.cos(z / 25);
    for (const { camera } of film((t) => flat({ soldiers: battle(t).map((s) => ({ ...s, y: hill(s.x, s.z) })), ground: hill }), 90)) {
      expect(camera.y).toBeGreaterThan(hill(camera.x, camera.z) + 1.3);
      expect(Math.abs(camera.x)).toBeLessThanOrEqual(140);
      expect(Math.abs(camera.z)).toBeLessThanOrEqual(140);
    }
  });

  it("dips to black at each cut and is clear mid-shot", () => {
    const frames = film((t) => flat({ soldiers: battle(t) }), 60);
    const cuts = frames.filter((f, i) => (i > 0 && frames[i - 1].kind !== f.kind) || (i > 0 && frames[i - 1].t < 9 && f.t >= 9));
    expect(cuts.length).toBeGreaterThan(2);
    for (const cut of cuts) expect(cut.dip).toBeGreaterThan(0.8);
    // The first frames come up from the still picture, not from black.
    expect(frames[3].dip).toBe(0);
    expect(frames.filter((f) => f.dip === 0).length).toBeGreaterThan(frames.length * 0.8);
  });

  it("films a fort from over a soldier's shoulder, and never through a wall", () => {
    // A passage 4 m wide along z, roofed at 2.85 m.
    const wall = (from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) => {
      let f = 1;
      for (const [axis, limit] of [
        ["x", 2],
        ["x", -2],
        ["y", 2.85],
      ] as const) {
        const a = from[axis],
          b = to[axis];
        if ((b - limit) * (a - limit) < 0) f = Math.min(f, (limit - a) / (b - a));
      }
      return f;
    };
    const walker = (t: number) => [soldier(0, "blue", 0, 20 - t, 100), soldier(1, "red", 0, -40, 100)];
    const frames = film((t) => flat({ soldiers: walker(t), ray: wall, enclosed: true }), 40, true);
    expect(new Set(frames.map((f) => f.kind))).toEqual(new Set(["shoulder"]));
    for (const { camera } of frames) {
      expect(Math.abs(camera.x)).toBeLessThan(2);
      expect(camera.y).toBeLessThan(2.85);
    }
  });

  it("glides in and out when a ruin or a ridge hides the fighting, never jolts", () => {
    // A ruin that hides the fighting for a couple of seconds at a time, on
    // rolling, shell-pocked ground.
    const ruin = (t: number) => () => (Math.floor(t / 2.5) % 2 ? 0.45 : 1);
    const hill = (x: number, z: number) => 6 * Math.sin(x / 20) * Math.cos(z / 25) + 1.5 * Math.sin(x / 3) * Math.sin(z / 4);
    const scene = (t: number) => flat({ soldiers: battle(t).map((s) => ({ ...s, y: hill(s.x, s.z) })), ground: hill, ray: ruin(t) });
    const worst = () => {
      // The camera's worst lurch: its change of speed between frames, cuts aside.
      let peak = 0,
        prev: FilmShot | undefined,
        speed: number | undefined;
      for (const { camera, kind } of film(scene, 90).map((f, i, all) => ({
        ...f,
        kind: i && all[i - 1].kind !== f.kind ? "cut" : f.kind,
      }))) {
        const v = prev && kind !== "cut" ? Math.hypot(camera.x - prev.x, camera.y - prev.y, camera.z - prev.z) * 30 : undefined;
        if (v !== undefined && speed !== undefined) peak = Math.max(peak, Math.abs(v - speed) * 30);
        prev = camera;
        speed = v;
      }
      return peak;
    };
    const rules = { ...showcaseRules };
    Object.assign(showcaseRules, { pullIn: 1e-6, pullOut: 1e-6, cameraLag: 0.45 });
    const snapping = worst();
    Object.assign(showcaseRules, rules);
    const gliding = worst();
    // m/s², cuts aside: the old camera lurched at hundreds.
    expect(snapping).toBeGreaterThan(200);
    expect(gliding).toBeLessThan(snapping / 15);
    expect(gliding).toBeLessThan(100);
  });

  it("holds the shot where it was when the soldier it rides with falls", () => {
    const director = new ShowcaseDirector(false, 3);
    let alive = true;
    const scene = () =>
      flat({ soldiers: [soldier(0, "blue", 0, 20, alive ? 100 : 0), soldier(1, "red", 0, -30), soldier(2, "blue", 4, 22)] });
    // Run to the first shoulder shot.
    let t = 0,
      camera = director.frame(scene(), t, 1 / 30);
    while (director.shot.kind !== "shoulder" || director.shot.subject !== 0) {
      t += 1 / 30;
      camera = director.frame(scene(), t, 1 / 30);
      if (t > 600) return; // this seed never rides with soldier 0
    }
    alive = false;
    const held = director.frame(scene(), t + 1 / 30, 1 / 30);
    const later = director.frame(scene(), t + 1, 1 / 30);
    expect(later.x).toBeCloseTo(held.x, 5);
    expect(camera).toBeDefined();
  });
});

it("puts a wide shot's subject right of centre and above it, clear of the title", () => {
  const camera = compose({ x: 0, y: 20, z: 40, tx: 0, ty: 0, tz: 0, fov: 50 });
  const spot = project(camera, { x: 0, y: 0, z: 0 });
  expect(spot.right).toBeCloseTo(framing.right, 1);
  expect(spot.up).toBeCloseTo(framing.up, 1);
});

describe("when the landing shows the still picture instead", () => {
  const ok = { landing: true, phone: false, reducedMotion: false, scripted: false };
  it("plays on the landing page by default", () => expect(showcaseRefusal(new URLSearchParams(), ok)).toBeNull());
  it("respects reduced motion, phones, scripted pages and ?showcase=0", () => {
    expect(showcaseRefusal(new URLSearchParams(), { ...ok, reducedMotion: true })).toBe("reduced motion");
    expect(showcaseRefusal(new URLSearchParams(), { ...ok, phone: true })).toBe("phone");
    expect(showcaseRefusal(new URLSearchParams(), { ...ok, scripted: true })).toBe("scripted");
    expect(showcaseRefusal(new URLSearchParams("showcase=0"), ok)).toBe("turned off");
    expect(showcaseRefusal(new URLSearchParams(), { ...ok, landing: false })).toBe("not the landing page");
  });
  it("can be forced on for a look at a scripted page", () =>
    expect(showcaseRefusal(new URLSearchParams("showcase=1"), { ...ok, scripted: true })).toBeNull());
});
