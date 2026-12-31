import { describe, it, expect } from "vitest";
import { widen } from "./ypres-layout";
import { blocked, dist, groundHeight, groundElevation, moveOnMap, walkSegment } from "./map";
import { bentRailwayRise as railwayRise } from "./trench-map";
import { trenchMap } from "./ypres-map";
import { dugWays } from "./ypres-bend";
import { bendPoint } from "./ypres-bend-point";
import { Game } from "./simulation";
import { resolveTeamSize, firingPosition, rifleHeight, projectileRange } from "./combat-rules";
import { botSettingsFor, botReach } from "./bot-settings";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { pathfind } from "./navigation";
import { mantlePosition } from "./movement";

const createGame = (seconds = 60, humanPlayerIds = [0]) =>
  new Game(new WorldCollision(trenchMap), true, seconds * 30, 12345, undefined, {
    map: trenchMap,
    teamSize: 50,
    assaults: false,
    humanPlayerIds,
  });

describe("trench prototype", () => {
  it("spawns 50 soldiers on each side along their reserve trench, spread along the front", () => {
    const game = createGame();
    expect(game.players).toHaveLength(100);
    expect(game.snapshot()).toMatchObject({ mapId: "trenches", teamSize: 50 });
    for (const team of ["blue", "red"]) {
      const soldiers = game.players.filter((p) => p.team === team);
      expect(soldiers).toHaveLength(50);
      expect(new Set(soldiers.map((p) => p.teamIndex)).size).toBe(50);
      expect(new Set(soldiers.map((p) => `${p.x},${p.z}`)).size).toBe(50);
      // One line from flank to flank, not a block round the spawn point.
      const zs = soldiers.map((p) => p.z).sort((a, b) => a - b);
      expect(zs.at(-1)! - zs[0]).toBeGreaterThan(120);
      for (let i = 1; i < zs.length; i++) expect(zs[i] - zs[i - 1]).toBeLessThan(6);
      for (const p of soldiers) {
        expect(p.y).toBeCloseTo(groundHeight(p.x, p.z, trenchMap));
        // On the reserve trench's floor, not open ground behind it.
        expect(p.y).toBeLessThan(0.1);
        expect(Math.abs(p.x)).toBeGreaterThan(55);
        expect(p.team === "blue" ? p.x < 0 : p.x > 0).toBe(true);
        expect(blocked(p.x, p.z, 0.5, trenchMap)).toBe(false);
        for (const s of trenchMap.sectors) expect(dist(p, s)).toBeGreaterThan(8);
        for (const q of soldiers) if (q !== p) expect(dist(p, q)).toBeGreaterThan(1.3);
      }
    }
  });

  it("defaults to 50v50, caps experimental rosters consistently, and keeps distinct firing positions", () => {
    const game = new Game(new WorldCollision(trenchMap), true, 1800, 12345, undefined, { map: trenchMap });
    expect(game.teamSize).toBe(50);
    expect(game.players).toHaveLength(100);
    expect(new Game(new WorldCollision()).players).toHaveLength(10);
    expect(resolveTeamSize(trenchMap, 1000)).toBe(50);
    expect(resolveTeamSize(trenchMap, NaN)).toBe(50);
    expect(resolveTeamSize(trenchMap, 0)).toBe(1);
    for (const team of ["blue", "red"]) {
      const posts = game.map.terrain!.firingPositions!.filter((p) => p.team === team);
      // One each at the least: the bent front is longer than the straight one was.
      expect(posts.length).toBeGreaterThanOrEqual(50);
      expect(new Set(posts.map((p) => `${p.x},${p.z}`)).size).toBe(posts.length);
      for (let i = 0; i < posts.length; i++) for (let j = 0; j < i; j++) expect(dist(posts[i], posts[j])).toBeGreaterThanOrEqual(1);
    }
  });

  it("has four separate trench lines and an exposed central no man's land", () => {
    for (const z of [-59, -29, 25, 57]) {
      let bands = 0,
        inTrench = false;
      for (let x = -101; x <= 101; x += 0.5) {
        const dug = groundHeight(x, z, trenchMap) - groundElevation(x, z, trenchMap) < 1.5;
        if (dug && !inTrench) bands++;
        inTrench = dug;
      }
      expect(bands).toBeGreaterThanOrEqual(2);
      expect(bands).toBeLessThanOrEqual(8);
      expect(trenchMap.terrain!.trenchLines).toHaveLength(4);
      for (const line of trenchMap.terrain!.trenchLines!) {
        const section = line.sections.find((s) => Math.abs(s.z - z) < s.length / 2)!;
        expect(groundHeight(section.x, z, trenchMap)).toBeLessThan(1.1);
      }
    }
    for (let x = -9; x <= 9; x += 2)
      for (let z = -60; z <= 60; z += 5)
        // Shell holes pock the open ground; nothing there is dug to trench depth.
        expect(groundHeight(x, z, trenchMap)).toBeGreaterThanOrEqual(0.4);
    // The field's stumps, snapped trees and two wrecked tanks are its only
    // cover, and sparse: under 100 m² of footprint across the whole band.
    const field = (box: (typeof trenchMap.boxes)[number]) => /^(field-|derelict-)/.test(box.id ?? "");
    expect(trenchMap.boxes.filter(field).reduce((sum, b) => sum + b.w * b.d, 0)).toBeLessThan(100);
    const centerCover = trenchMap.boxes.filter((box) => Math.abs(box.x) < 18 && !box.landmark && !field(box));
    expect(centerCover.filter((box) => box.kind === "sandbag")).toHaveLength(2);
    expect(centerCover.every((box) => box.h <= 0.65 && box.kind !== "bunker")).toBe(true);
    const coverArea = centerCover.reduce((sum, box) => sum + box.w * box.d, 0);
    expect(coverArea).toBeLessThan(15);
    const landmarkArea = trenchMap.boxes.filter((box) => box.landmark && Math.abs(box.x) < 18).reduce((sum, b) => sum + b.w * b.d, 0);
    expect(landmarkArea).toBeLessThan(80);
    for (const sector of trenchMap.sectors) expect(trenchMap.boxes.some((box) => !box.landmark && dist(box, sector) < 10)).toBe(false);
  });

  it("connects every spawn to its own firing station inside the front trench", () => {
    const game = createGame();
    for (const p of game.players) {
      const station = firingPosition(game, p)!;
      const path = pathfind(p, station, game.map);
      expect(path.length, `soldier ${p.id}`).toBeGreaterThan(0);
      expect(groundHeight(station.x, station.z, trenchMap)).toBeCloseTo(0.85);
      let previous = p;
      for (const waypoint of path) {
        expect(walkSegment(previous, waypoint, game.map)).toBe(true);
        previous = { ...p, ...waypoint };
      }
      expect(dist(path.at(-1)!, station)).toBe(0);
    }
  });

  it("walks all one hundred soldiers to their distinct posts through the asymmetric bends", () => {
    // Nobody leads a section here (src/section.ts): its men go where he goes, not to posts of their own.
    const game = createGame(60, []);
    game.botSettings.engagementRange = 0;
    game.artillery.enabled = false;
    // Time for the last of them: the longest walk takes just over half a minute, and
    // a mortar man may stop to fire on his way.
    for (let i = 0; i < 50 * 30; i++) game.step(botCommand(game, game.players[0]));
    for (const p of game.players) {
      // A machine gunner sets the gun down at the post and mans it from just
      // behind, which can leave the gunner a little over a metre from the post.
      expect(dist(p, firingPosition(game, p)!), `soldier ${p.id}`).toBeLessThan(
        p.loadout === "emplacement" || p.loadout === "mortar" ? 1.6 : 1,
      );
      expect(p.y).toBeCloseTo(0.85);
    }
  }, 120_000);

  it("authors different opposing front lines with varying sections and compact, screened communication paths", () => {
    const game = createGame(),
      map = game.map;
    const fronts = map.terrain!.trenchLines!.filter((l) => l.role === "front");
    expect(fronts).toHaveLength(2);
    for (const front of fronts) expect(front.sections).toHaveLength(10);
    expect(new Set(fronts.flatMap((l) => l.sections.map((s) => s.length))).size).toBeGreaterThan(3);
    expect(fronts[1].sections).not.toEqual(fronts[0].sections.map((s) => ({ ...s, x: -s.x })));
    for (const route of map.terrain!.communicationRoutes!) {
      const a = route.points[0],
        b = route.points.at(-1)!;
      expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(16);
      // Those to the noses of the bend are the long ones.
      expect(Math.abs(a.x - b.x)).toBeLessThanOrEqual(43);
      for (let i = 1; i < route.points.length; i++) {
        const a = route.points[i - 1],
          b = route.points[i],
          length = dist(a, b);
        for (const offset of [-0.5, 0, 0.5]) {
          const dx = (-(b.z - a.z) / length) * offset,
            dz = ((b.x - a.x) / length) * offset;
          expect(walkSegment({ x: a.x + dx, z: a.z + dz }, { x: b.x + dx, z: b.z + dz }, map)).toBe(true);
        }
      }
      for (const offset of [-0.5, 0, 0.5])
        expect(game.collision.ray({ ...a, z: a.z + offset, y: 1.65 }, { ...b, z: b.z + offset, y: 1.65 })).toBeLessThan(1);
      expect(walkSegment(a, b, map)).toBe(false);
    }
    // Away from communication routes, front and rear remain separated by earth.
    for (let z = -53; z <= 53; z += 2) {
      if (
        map.terrain!.branchRoutes?.some(
          (r) => z >= Math.min(...r.points.map((p) => p.z)) - 3 && z <= Math.max(...r.points.map((p) => p.z)) + 3,
        ) ||
        map.terrain!.shelterBays?.some((b) => Math.abs(b.z - z) < 4) ||
        map.terrain!.communicationRoutes!.some((r) => Math.abs(r.entrance.z - z) < 8)
      )
        continue;
      let bands = 0,
        inside = false;
      for (let x = -101; x <= 101; x += 0.5) {
        // Trench floors sit at the ground's own elevation; shell holes stop well above.
        const dug = groundHeight(x, z, map) - groundElevation(x, z, map) < 0.5;
        if (dug && !inside) bands++;
        inside = dug;
      }
      expect(bands, `cross-section ${z}`).toBe(4);
    }
  });

  it("keeps every firing-step parapet closed with protected floor positions and no center entrances", () => {
    const game = createGame(),
      map = game.map;
    for (const station of map.terrain!.firingPositions!) {
      const side = station.team === "blue" ? -1 : 1;
      const floor = { x: station.x + side * 2, z: station.z };
      const bank = station.x - side * 1.6;
      // So far out from the middle, where the front bends (src/ypres-bend.ts).
      const out = (x: number) => bendPoint({ x: side * widen(x), z: station.z }).x;
      expect(groundHeight(floor.x, floor.z, map)).toBe(0);
      const stopped = moveOnMap(floor, { x: -side * 14, z: 0 }, map);
      // Setbacks can now drop into their adjacent elbow, but the front bank stays sealed.
      expect(groundHeight(stopped.x, stopped.z, map)).toBeLessThan(1.2);
      expect(side * stopped.x).toBeGreaterThanOrEqual(side * station.x - 1);
      expect(walkSegment(floor, { x: out(10), z: station.z }, map)).toBe(false);
      expect(groundHeight(bank, station.z, map) - groundElevation(bank, station.z, map)).toBeCloseTo(2.4);
      for (const height of [0.6, 1.1, 1.6, 1.98])
        expect(game.collision.ray({ x: 0, y: 2.5, z: station.z }, { ...floor, y: height })).toBeLessThan(1);
      // A standing enemy's chest out on the level of the field (hollows out
      // there are meant to hide him). Only a shattered tree, a landmark's
      // ruin or the railway embankment (src/ypres-field.ts ypresLanes) in no
      // man's land may be in the way, never the parapet.
      const field = out(14),
        seen = game.collision.ray(
          { ...station, y: 2.5 },
          { x: field, y: Math.max(2.4, groundHeight(field, station.z, map)) + 1.25, z: station.z },
        ),
        hit = station.x + (field - station.x) * seen;
      if (seen < 1)
        expect(
          railwayRise(hit, station.z) > 0.2 ||
            map.boxes.some(
              (b) =>
                (b.kind === "tree" || !!b.landmark) && Math.abs(b.x - hit) < b.w / 2 + 0.6 && Math.abs(b.z - station.z) < b.d / 2 + 0.6,
            ),
        ).toBe(true);
    }
    expect(
      // Except those up to the ground between the German trenches: two to the
      // pillboxes there, and where the support trench's wall is broken down.
      // The galleries and saps have their own ways up (src/ypres-bend.ts).
      map
        .terrain!.ramps.filter((r) => r.high === 2.4 && !map.pillboxes?.some((b) => Math.hypot(b.x - r.x, b.z - r.z) < 12))
        .every(
          (r) => dugWays(2.4).ramps.some((w) => dist(w, r) < 0.1) || Math.abs(r.x) > widen(40) || (r.x > widen(36) && r.direction === -1),
        ),
    ).toBe(true);
    const entry = map.terrain!.ramps.find((r) => r.high === 2.4 && r.z === -1)!;
    expect(groundHeight(entry.x, entry.z, map)).toBeCloseTo(1.2);
  });

  it("occludes low trench rays with earth while allowing shots above the bank", () => {
    const collision = new WorldCollision(trenchMap);
    expect(collision.ray({ x: -21, y: 1, z: -33 }, { x: 0, y: 1, z: -33 })).toBeLessThan(1);
    expect(collision.ray({ x: -21, y: 3, z: -33 }, { x: 0, y: 3, z: -33 })).toBe(1);
  });

  it("protects a standing soldier in the center while exposing the raised firing step", () => {
    const collision = new WorldCollision(trenchMap);
    for (const height of [0.6, 1.1, 1.6, 1.98])
      expect(collision.ray({ x: 0, y: 3.85, z: -27 }, { x: widen(-21), y: height, z: -27 })).toBeLessThan(1);
    const game = createGame();
    const p = game.players[1],
      enemy = game.players.find((q) => q.team === "red")!;
    for (const q of game.players) q.hp = 0;
    // A Blue firing step, and a Red soldier standing in no man's land 14 m out.
    const step = trenchMap
      .terrain!.firingPositions!.filter((f) => f.team === "blue")
      .sort((a, b) => Math.abs(a.z + 40) - Math.abs(b.z + 40))[0];
    const out = { x: step.x + 14, z: step.z };
    Object.assign(p, { x: step.x - 2, y: 0, z: step.z, hp: 100, target: -1 });
    Object.assign(enemy, { ...out, y: groundHeight(out.x, out.z, trenchMap), hp: 100 });
    game.tick = 1;
    botCommand(game, p);
    expect(p.target).toBe(-1);
    Object.assign(p, { x: step.x, y: groundHeight(step.x, step.z, trenchMap), z: step.z });
    expect(collision.ray({ x: p.x, y: p.y + rifleHeight(trenchMap), z: p.z }, { x: enemy.x, y: enemy.y + 1.25, z: enemy.z })).toBe(1);
    p.awareness.nextLook = game.tick;
    botCommand(game, p);
    expect(p.target).toBe(enemy.id);
  });

  it("runs a 100-soldier match with combat from its own firing steps, valid heights, and cleanup", () => {
    const game = createGame();
    const counts: Record<string, number> = {};
    let maxProjectiles = 0;
    const income = { blue: 0, red: 0 };
    for (let i = 0; i < 60 * 30; i++) {
      game.step(botCommand(game, game.players[0]));
      for (const event of game.events) {
        counts[event.type] = (counts[event.type] ?? 0) + 1;
        if (event.type === "score") {
          income.blue += event.held!.blue;
          income.red += event.held!.red;
          expect(event.points).toEqual(income);
        }
      }
      maxProjectiles = Math.max(maxProjectiles, game.projectiles.length);
      if (i % 30 === 0)
        for (const p of game.players) {
          expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
          if (p.fall) expect(p.y).toBeGreaterThanOrEqual(groundHeight(p.x, p.z, game.map));
          else
            expect(p.y).toBeCloseTo(
              p.mantle ? mantlePosition(p.mantle, game.tick).y : groundHeight(p.x, p.z, game.map) + (p.hop?.height ?? 0),
            );
          expect(blocked(p.x, p.z, 0.44, game.map)).toBe(false);
          // Intact parapets keep teams inside. Blasts can open real passages;
          // after excavation the shared-height and collision checks above apply.
          const side = p.team === "blue" ? -1 : 1,
            parapet = bendPoint({ x: side * widen(17.8), z: p.z }).x;
          // Beyond them only down in a gallery or its sap.
          if (!game.map.destruction!.craters.length && side * p.x <= side * parapet)
            expect(groundHeight(p.x, p.z, game.map), `${p.team} ${p.x},${p.z}`).toBeLessThan(1.3);
        }
    }
    expect(maxProjectiles).toBeLessThan(1000);
    expect(counts.mantle ?? 0).toBe(0);
    // No man's land is about 90 m across: the lines fight each other from
    // their steps only once bullets carry that far and bots open fire at that
    // range; until then they hold without a shot.
    if (Math.min(projectileRange, botReach(botSettingsFor(trenchMap))) > 95) {
      expect(counts.fire).toBeGreaterThan(100);
      expect(counts.damage).toBeGreaterThan(0);
      expect(counts.death).toBeGreaterThan(0);
    } else expect(counts.fire ?? 0).toBe(0);
    // Each side starts holding its three flags in its own depth
    // (MapDefinition.homesHeld) and nobody reaches another in the first minute:
    // the culvert in the middle of no man's land stays nobody's.
    expect(counts.capture ?? 0).toBe(0);
    expect(game.sectors.every((s) => s.owner === (s.home ?? null))).toBe(true);
    expect(game.scores).toEqual(income);
    expect(income.blue).toBeGreaterThan(0);
    expect(income.red).toBeGreaterThan(0);
    expect(counts.end).toBe(1);
    expect(game.projectiles).toHaveLength(0);
  }, 15000);
});
