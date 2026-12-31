import { expect, it } from "vitest";
import { BattleFxCore, battleFxLimits, blastKind, blastLooks, earthTint } from "./battle-fx";
import { FxQuads } from "./engine/render/fx-quads";

const core = (quality = "high", night = false) => new BattleFxCore(() => 0, { quality, night, earth: earthTint("earth") });
const run = (c: BattleFxCore, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 30) c.advance(1 / 30, { x: 1, z: 0 });
};
const live = <T extends { age: number; life: number }>(list: T[]) => list.filter((p) => p.age < p.life);
const write = (c: BattleFxCore) => {
  const fire = new FxQuads(battleFxLimits.fire + 600),
    smoke = new FxQuads(battleFxLimits.smoke + 300);
  fire.begin([0, 2, 30], [1, 0, 0], [0, 1, 0]);
  smoke.begin([0, 2, 30], [1, 0, 0], [0, 1, 0]);
  c.write(fire, smoke, { x: 0, y: 2, z: 30 });
  return { fire: fire.end(), smoke: smoke.end() };
};

it("gives each burst event its look: grenades, mortar bombs, tank shells, field and heavy shells", () => {
  expect(blastKind({ type: "grenadeExplosion", grenade: 4, radius: 5 })).toBe("grenade");
  expect(blastKind({ type: "grenadeExplosion", grenade: -1003, mortar: true, radius: 6 })).toBe("mortar");
  expect(blastKind({ type: "grenadeExplosion", grenade: -2, radius: 5 })).toBe("tankShell");
  expect(blastKind({ type: "artilleryImpact", radius: 8 })).toBe("field");
  expect(blastKind({ type: "artilleryImpact", radius: 8, ambient: true })).toBe("heavy");
  // Bigger guns throw higher and hang longer.
  const order = (["grenade", "mortar", "field", "heavy"] as const).map((k) => blastLooks[k]);
  for (let i = 1; i < order.length; i++) {
    expect(order[i].column).toBeGreaterThan(order[i - 1].column);
    expect(order[i].linger).toBeGreaterThan(order[i - 1].linger);
  }
});

it("throws a flash, fireball, earth column and ejecta that start fresh and are drawn the same frame", () => {
  const c = core();
  c.blast({ x: 0, y: 0, z: 0 }, "field", 3);
  // Every particle starts at age zero, so the brief flash is not dead on arrival.
  expect([...c.fire, ...c.smoke].every((p) => p.age === 0)).toBe(true);
  c.advance(1 / 30, { x: 0, z: 0 });
  const drawn = write(c);
  expect(drawn.fire).toBeGreaterThan(10);
  expect(drawn.smoke).toBeGreaterThan(60);
  // The column climbs well above the ground within a second and a half.
  run(c, 1.5);
  expect(Math.max(...live(c.smoke).map((p) => p.y))).toBeGreaterThan(blastLooks.field.column * 0.5);
  // The fire is gone long before the smoke.
  run(c, 2);
  expect(live(c.fire)).toHaveLength(0);
  expect(live(c.smoke).length).toBeGreaterThan(0);
});

it("drifts hanging smoke downwind and lets it go", () => {
  const c = core();
  c.blast({ x: 0, y: 0, z: 0 }, "heavy", 9);
  run(c, 15);
  const left = live(c.smoke);
  expect(left.length).toBeGreaterThan(0);
  expect(left.reduce((n, p) => n + p.x, 0) / left.length).toBeGreaterThan(3);
  run(c, blastLooks.heavy.linger * 1.3);
  // Only the haze it fed is left (wind 0.95 marks haze banks).
  expect(live(c.smoke).filter((p) => p.wind !== 0.95)).toHaveLength(0);
});

it("never grows past its pools under a heavy barrage, and thins on low quality", () => {
  const high = core(),
    low = core("low");
  for (let i = 0; i < 80; i++) {
    high.blast({ x: i, y: 0, z: 0 }, "heavy", i);
    low.blast({ x: i, y: 0, z: 0 }, "heavy", i);
    high.advance(0.05, { x: 0, z: 0 });
    low.advance(0.05, { x: 0, z: 0 });
  }
  expect(high.fire.length).toBeLessThanOrEqual(battleFxLimits.fire);
  expect(high.smoke.length).toBeLessThanOrEqual(battleFxLimits.smoke);
  const one = core(),
    oneLow = core("low");
  one.blast({ x: 0, y: 0, z: 0 }, "field", 1);
  oneLow.blast({ x: 0, y: 0, z: 0 }, "field", 1);
  expect(oneLow.smoke.length).toBeLessThan(one.smoke.length * 0.7);
});

it("is the same for the same seed and draws nothing from Math.random", () => {
  const random = Math.random;
  Math.random = () => {
    throw Error("battle effects must not use Math.random");
  };
  try {
    const a = core(),
      b = core();
    for (const c of [a, b]) {
      c.blast({ x: 1, y: 0, z: 2 }, "mortar", 42);
      c.strike({ x: 0, y: 1, z: 0 }, "metal", { x: 0, y: 0, z: 1 }, 7, 30, { tracer: true });
      run(c, 0.5);
    }
    expect(a.smoke.map((p) => [p.x, p.y, p.z])).toEqual(b.smoke.map((p) => [p.x, p.y, p.z]));
  } finally {
    Math.random = random;
  }
});

it("splashes each surface its own way: water columns, earth fountains, spark showers, splinters", () => {
  const kinds = (material: Parameters<BattleFxCore["strike"]>[1]) => {
    const c = core();
    c.strike({ x: 0, y: 0.02, z: 0 }, material, { x: 0, y: 0, z: 1 }, 5, 30);
    return c;
  };
  expect(kinds("water").smoke.some((p) => p.vy > 7)).toBe(true);
  const earth = kinds("earth");
  // Thrown up and back toward the gun.
  expect(earth.smoke[0].vy).toBeGreaterThan(5);
  expect(earth.smoke[0].vz).toBeGreaterThan(0);
  expect(kinds("metal").fire.length).toBeGreaterThan(5);
  expect(kinds("wood").smoke.some((p) => p.stretch > 0)).toBe(true);
  // Farther strikes are drawn larger so a burst reads at range.
  const near = core(),
    far = core();
  near.strike({ x: 0, y: 0, z: 0 }, "chalk", { x: 0, y: 0, z: 1 }, 5, 10);
  far.strike({ x: 0, y: 0, z: 0 }, "chalk", { x: 0, y: 0, z: 1 }, 5, 120);
  expect(far.smoke[1].grow).toBeGreaterThan(near.smoke[1].grow * 1.5);
});

it("sends tracers skipping off hard faces more often than ball", () => {
  const tracer = core(),
    ball = core();
  for (let i = 0; i < 200; i++) {
    tracer.strike({ x: 0, y: 1, z: 0 }, "stone", { x: 0, y: 0, z: 1 }, i, 20, { tracer: true });
    ball.strike({ x: 0, y: 1, z: 0 }, "stone", { x: 0, y: 0, z: 1 }, i, 20);
  }
  expect(tracer.stats.ricochets).toBeGreaterThan(ball.stats.ricochets * 2);
});

it("shakes the eye hard near a heavy shell, barely far off, and only once the shock arrives", () => {
  const c = core();
  c.blast({ x: 0, y: 0, z: 0 }, "heavy", 1);
  c.advance(0.02, { x: 0, z: 0 });
  const near = c.tremor({ x: 5, y: 1.6, z: 0 });
  expect(near).toBeGreaterThan(0.5);
  expect(c.tremor({ x: 70, y: 1.6, z: 0 })).toBeLessThan(near * 0.1);
  // 80 m off, the shock is still on its way at 0.02 s.
  expect(c.tremor({ x: 80, y: 1.6, z: 0 })).toBe(0);
  run(c, 2.1);
  expect(c.tremor({ x: 5, y: 1.6, z: 0 })).toBe(0);
});

it("burns a knocked-out tank: flames that die down, smoke that outlasts them and ends", () => {
  const c = core();
  c.wreck({ x: 0, y: 0, z: 0 }, 3);
  expect(c.burners).toHaveLength(1);
  run(c, 10);
  expect(live(c.fire).length).toBeGreaterThan(0);
  run(c, 90);
  const flames = live(c.fire).length;
  expect(flames).toBe(0);
  expect(live(c.smoke).length).toBeGreaterThan(0);
  // The same wreck reported twice keeps one fire.
  c.wreck({ x: 0.5, y: 0, z: 0 }, 4);
  expect(c.burners).toHaveLength(1);
  // It burns out rather than smoking over a flag for the whole battle.
  run(c, 180);
  expect(live(c.smoke)).toHaveLength(0);
});

it("draws rounds hot in a dark rim, and shells with a body", () => {
  const c = core();
  c.streaks.push(
    { x: 0, y: 1, z: 0, dx: 1, dy: 0, dz: 0, length: 5, kind: "tracer" },
    { x: 0, y: 1, z: 0, dx: 1, dy: 0, dz: 0, length: 1, kind: "ball" },
    { x: 0, y: 1, z: 0, dx: 1, dy: 0, dz: 0, length: 3, kind: "snap" },
    { x: 0, y: 30, z: 0, dx: 0, dy: -1, dz: 0, length: 3, kind: "shell" },
  );
  const drawn = write(c);
  // A streak, a head of three squares and its heart to each round, all but the
  // heart rimmed; a glowing base, its shimmer and a dark body for the shell.
  expect(drawn.fire).toBe(3 * 5 + 2);
  expect(drawn.smoke).toBe(3 * 4 + 1);
});

it("blows a fireball and a dust ring off a field gun and leaves smoke hanging over the battery", () => {
  const c = core();
  c.gunBlast({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0.4, z: -0.9 }, 3);
  expect(c.fire.length).toBeGreaterThan(4);
  // The fireball goes out of the muzzle, not back over the crew.
  expect(c.fire.every((p) => p.vz < 0)).toBe(true);
  run(c, 12);
  expect(live(c.smoke).length).toBeGreaterThan(2);
  expect(live(c.fire)).toHaveLength(0);
});

it("scours the ground only under a low muzzle", () => {
  const low = core(),
    high = core();
  low.muzzleDust({ x: 0, y: 0.4, z: 0 }, { x: 0, y: 0, z: -1 }, 1);
  high.muzzleDust({ x: 0, y: 2.5, z: 0 }, { x: 0, y: 0, z: -1 }, 1);
  expect(low.smoke.length).toBeGreaterThan(0);
  expect(high.smoke).toHaveLength(0);
});

it("keeps a capped set of bullet holes on the face, fades them, and drops them with a fallen wall", () => {
  const c = core();
  c.hole({ x: 2, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, "brick", 1);
  const h = c.holes[0];
  // Lifted just off the face, both axes lying in it.
  expect(h.x).toBeGreaterThan(2);
  expect(Math.abs(h.ax)).toBeLessThan(1e-9);
  expect(Math.abs(h.bx)).toBeLessThan(1e-9);
  for (let i = 0; i < battleFxLimits.holes + 50; i++) c.hole({ x: 2, y: 1, z: i * 0.1 }, { x: 1, y: 0, z: 0 }, "stone", i);
  expect(c.holes).toHaveLength(battleFxLimits.holes);
  const before = write(c).smoke;
  c.clearHoles({ x: 2, y: 0, z: 0 }, 1000);
  expect(write(c).smoke).toBeLessThan(before - battleFxLimits.holes);
});

it("clears a flag of artillery smoke between two strikes", () => {
  for (const kind of ["field", "heavy"] as const) {
    const c = core();
    for (let i = 0; i < 8; i++) c.blast({ x: i * 3, y: 0, z: i % 3 }, kind, i);
    expect(c.haze.size).toBe(0);
    run(c, 20);
    expect(live(c.smoke)).toHaveLength(0);
  }
});

it("pools haze over a stretch heavily bombed by mortars, within its cap, and not on low quality", () => {
  const c = core(),
    low = core("low");
  for (let i = 0; i < 6; i++) {
    c.blast({ x: 4, y: 0, z: 4 }, "mortar", i);
    low.blast({ x: 4, y: 0, z: 4 }, "mortar", i);
  }
  expect(c.haze.size).toBe(1);
  expect(low.haze.size).toBe(0);
  run(c, 30);
  expect(c.stats.hazePuffs).toBeGreaterThan(2);
  const banks = live(c.smoke).filter((p) => p.wind === 0.95);
  expect(banks.length).toBeLessThanOrEqual(battleFxLimits.hazePuffs);
  // Haze lies low over the ground.
  expect(banks.every((p) => p.y < 4)).toBe(true);
});

it("keeps a mine's column and pall in the sky through a barrage that fills the smoke pool", () => {
  const c = core();
  c.mine({ x: 0, y: 0, z: 0 }, 14, 7);
  const kept = c.smoke.filter((p) => p.kept).length;
  expect(kept).toBeGreaterThan(300);
  for (let i = 0; i < 40; i++) {
    c.blast({ x: 60 + i, y: 0, z: 0 }, "heavy", i);
    run(c, 0.1);
  }
  expect(c.smoke.length).toBe(battleFxLimits.smoke);
  // Every puff of the mine's that is still alive is still there.
  expect(c.smoke.filter((p) => p.kept && p.life > 20 && p.age < p.life)).toHaveLength(16);
});

it("writes only the smoke in view, and leaves out none that shows", () => {
  const eye = [0, 2, 30],
    right = [1, 0, 0],
    up = [0, 1, 0],
    // 70 degrees high, 16 to 9, looking down -z.
    y = Math.tan((35 * Math.PI) / 180),
    half = { x: (y * 16) / 9, y },
    quads = () => new FxQuads(battleFxLimits.smoke + 2000);
  const c = core();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    c.blast({ x: Math.sin(a) * 25, y: 0, z: 30 + Math.cos(a) * 25 }, "grenade", i * 1.7, 1);
  }
  run(c, 0.6);
  const draw = (view?: typeof half) => {
    const fire = quads(),
      smoke = quads();
    for (const q of [fire, smoke]) q.begin(eye, right, up, view);
    c.write(fire, smoke, { x: 0, y: 2, z: 30 });
    return [fire, smoke];
  };
  // A quad shows if it is not wholly outside one side of the view.
  const showing = (q: FxQuads) => {
    const seen: string[] = [];
    for (let i = 0; i < q.count; i++) {
      const at = Array.from(q.positions.subarray(i * 12, i * 12 + 12)),
        corners = [0, 3, 6, 9].map((k) => ({ x: at[k], y: at[k + 1] - 2, d: 30 - at[k + 2] }));
      const outside = (test: (p: (typeof corners)[0]) => boolean) => corners.every(test);
      if (
        outside((p) => p.d < 0) ||
        outside((p) => p.x > p.d * half.x) ||
        outside((p) => -p.x > p.d * half.x) ||
        outside((p) => p.y > p.d * half.y) ||
        outside((p) => -p.y > p.d * half.y)
      )
        continue;
      seen.push(at.join());
    }
    return seen;
  };
  const all = draw(),
    seen = draw(half);
  for (const i of [0, 1]) {
    expect(showing(all[i]).length).toBeGreaterThan(5);
    expect(showing(seen[i])).toEqual(showing(all[i]));
  }
  expect(seen[1].count).toBeLessThan(all[1].count * 0.6);
});
