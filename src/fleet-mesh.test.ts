import { expect, it } from "vitest";
import { batteryRules } from "./artillery-battery";
import { coastalRules } from "./coastal-scenery";
import { gallipoliShips, gallipoliTurrets, turretReach } from "./fleet";
import { fleetWater, shipMesh, turretGuns, turretMesh, type ShipMesh } from "./fleet-mesh";

const sea = coastalRules.seaLevel;
/** Triangles wound the other way from their light would vanish: how many of them there are. */
function insideOut({ positions, normals, indices }: ShipMesh) {
  let wrong = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => positions.slice(indices[i + k] * 3, indices[i + k] * 3 + 3)),
      u = b.map((v, k) => v - a[k]),
      v = c.map((w, k) => w - a[k]),
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (Math.hypot(...n) < 1e-6) continue;
    const light = [0, 1, 2].map((k) => normals[indices[i] * 3 + k] + normals[indices[i + 1] * 3 + k] + normals[indices[i + 2] * 3 + k]);
    if (n[0] * light[0] + n[1] * light[1] + n[2] * light[2] < 0) wrong++;
  }
  return wrong;
}
const reach = (mesh: { positions: number[] }, axis: number) => {
  let low = Infinity,
    high = -Infinity;
  for (let i = axis; i < mesh.positions.length; i += 3) {
    low = Math.min(low, mesh.positions[i]);
    high = Math.max(high, mesh.positions[i]);
  }
  return { low, high };
};

it("builds each ship whole, the right way out, and cheap enough to stand at sea", () => {
  for (const ship of gallipoliShips) {
    const mesh = shipMesh(ship),
      along = reach(mesh, 2),
      up = reach(mesh, 1);
    expect(mesh.positions.every(Number.isFinite), ship.kind).toBe(true);
    expect(insideOut(mesh), ship.kind).toBe(0);
    expect(mesh.indices.length / 3, ship.kind).toBeLessThan(9000);
    expect(along.high - along.low).toBeGreaterThan(ship.length * 0.97);
    expect(along.high - along.low).toBeLessThan(ship.length + 8);
    // She sits in the water, and her masts stand well over the funnels.
    expect(up.low).toBeLessThan(sea);
    expect(up.high).toBeGreaterThan(sea + 24);
    expect(mesh.rigging.length % 6).toBe(0);
  }
  expect(insideOut(turretMesh(batteryRules.trunnion))).toBe(0);
  expect(insideOut(turretGuns(10))).toBe(0);
});

it("sets the turrets on their decks, clear of the ship's upper works, with room to turn", () => {
  const turrets = gallipoliTurrets(),
    house = turretMesh(batteryRules.trunnion);
  expect(turrets).toHaveLength(4);
  const foot = turrets[0].y + reach(house, 1).low;
  for (const ship of gallipoliShips.filter((s) => s.turrets.length)) {
    const mesh = shipMesh(ship);
    for (const along of ship.turrets) {
      expect(foot - sea - ship.deck).toBeGreaterThan(0.3);
      expect(foot - sea - ship.deck).toBeLessThan(1);
      // Nothing stands higher than the ring where the house and its guns swing toward the shore.
      for (let i = 0; i < mesh.positions.length; i += 3) {
        const x = mesh.positions[i] - ship.x,
          z = mesh.positions[i + 2] - ship.z - along,
          high = mesh.positions[i + 1] - sea - ship.deck;
        if (high > 0.75 && Math.hypot(x, z) < 3.8) throw Error(`${ship.kind}: ${x}, ${high}, ${z} stands in a turret`);
      }
    }
  }
  expect(-reach(turretGuns(turretReach + batteryRules.navalBarrel), 2).low).toBeCloseTo(turretReach + batteryRules.navalBarrel);
});

it("lays the ships' dark on the water, fading out", () => {
  const water = fleetWater(),
    up = reach(water, 1);
  expect(up.low).toBeGreaterThan(sea);
  expect(up.high).toBeLessThan(sea + 0.1);
  for (let i = 3; i < water.colors.length; i += 4) expect(water.colors[i]).toBeGreaterThanOrEqual(0);
});
