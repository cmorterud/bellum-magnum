import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createScorecard, hitSide } from "./bot-scorecard";
import { testYard } from "./map";
import { Game } from "./simulation";
import { botSettingsFor } from "./bot-settings";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import type { Difficulty, Team } from "./sim-types";
import { idle } from "./command";

const battle = (sideDifficulty?: Partial<Record<Team, Difficulty>>) =>
  new Game(new WorldCollision(testYard), true, 3000, 12345, undefined, {
    map: testYard,
    teamSize: 10,
    humanPlayerIds: [],
    ambientArtillery: false,
    ...(sideDifficulty ? { sideDifficulty } : {}),
  });
const step = (g: Game) => g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());

describe("bot scorecard", () => {
  it("tells a blow from the front, the flank and the rear by the way the victim faced", () => {
    // Yaw 0 faces down the z axis towards negative z.
    const victim = { x: 0, z: 0, yaw: 0 };
    expect(hitSide(victim, { x: 0, z: -10 })).toBe("front");
    expect(hitSide(victim, { x: 10, z: 0 })).toBe("flank");
    expect(hitSide(victim, { x: -10, z: 1 })).toBe("flank");
    expect(hitSide(victim, { x: 0, z: 10 })).toBe("rear");
    expect(hitSide({ x: 5, z: 5, yaw: Math.PI / 2 }, { x: 20, z: 5 })).toBe("front");
    expect(hitSide({ x: 5, z: 5, yaw: Math.PI / 2 }, { x: -20, z: 5 })).toBe("rear");
  });

  it("counts what the match's own events say, and leaves the match as it was", () => {
    const run = (measure: boolean) => {
      const g = battle();
      const card = measure ? createScorecard(g) : undefined;
      const hash = createHash("sha256");
      let shots = 0,
        deaths = 0;
      // 60 s: since called shells fly 7 s (2026-12-20) the first deaths come
      // later; 50 s saw only one. 90 s since bots run from grenades and hold
      // their fire behind a comrade (2026-12-31): 60 s saw two.
      for (let i = 0; i < 2700; i++) {
        card?.before();
        step(g);
        card?.after();
        for (const e of g.events) {
          if (e.type === "fire") shots++;
          else if (e.type === "death") deaths++;
        }
        hash.update(JSON.stringify(g.events));
      }
      return { shots, deaths, hash: hash.digest("hex"), result: card?.result() };
    };
    const plain = run(false),
      measured = run(true);
    expect(measured.hash).toBe(plain.hash);
    const { sides } = measured.result!;
    expect(plain.shots).toBeGreaterThan(20);
    expect(plain.deaths).toBeGreaterThan(2);
    expect(sides.blue.shots + sides.red.shots).toBe(plain.shots);
    expect(sides.blue.deaths + sides.red.deaths).toBe(plain.deaths);
    // A kill is the other side's death; some deaths have no enemy killer.
    expect(sides.blue.kills).toBeLessThanOrEqual(sides.red.deaths);
    expect(sides.red.kills).toBeLessThanOrEqual(sides.blue.deaths);
    for (const side of [sides.blue, sides.red]) {
      expect(side.bulletHits).toBeLessThanOrEqual(side.shots);
      // Aimed fire is part of all fire, and a hit on the man aimed at is one of the hits.
      expect(side.aimedShots).toBeGreaterThan(0);
      expect(side.aimedShots).toBeLessThanOrEqual(side.shots);
      expect(side.aimedHits).toBeLessThanOrEqual(side.bulletHits);
      expect(side.aimedHits).toBeLessThanOrEqual(side.aimedShots);
      expect(side.hitsPerShot).toBeGreaterThanOrEqual(0);
      expect(side.hitsPerShot).toBeLessThanOrEqual(1);
      expect(side.squadSpread).toBeGreaterThan(0);
    }
    expect(measured.result!.seconds).toBe(90);
    // Two battles of 90 s: over 5 s on a busy runner. The limit is patience, not speed.
  }, 180_000);
});

describe("a difficulty for each side", () => {
  it("leaves both sides on the shared settings when none is given", () => {
    const g = battle();
    expect(g.sideSettings).toBeUndefined();
    expect(g.settingsOf("blue")).toBe(g.botSettings);
    expect(g.settingsOf("red")).toBe(g.botSettings);
  });

  it("gives the named side its level's skill and leaves the other side alone", () => {
    const g = battle({ red: "veteran" });
    expect(g.settingsOf("blue")).toBe(g.botSettings);
    expect(g.settingsOf("blue").difficulty).toBe("regular");
    expect(g.settingsOf("red")).toEqual(botSettingsFor(testYard, "veteran"));
    expect(g.settingsOf("red").aimError).toBeLessThan(g.settingsOf("blue").aimError);
    expect(g.settingsOf("red").reactionTicks).toBeLessThan(g.settingsOf("blue").reactionTicks);
    expect(g.settingsOf("red").hearingRange).toBeGreaterThan(g.settingsOf("blue").hearingRange);
  });

  it("plays the same round with both sides named regular as with no side named", () => {
    const run = (g: Game) => {
      const hash = createHash("sha256");
      for (let i = 0; i < 900; i++) {
        step(g);
        hash.update(JSON.stringify(g.events));
      }
      return hash.digest("hex");
    };
    expect(run(battle({ blue: "regular", red: "regular" }))).toBe(run(battle()));
  });

  it("plays a different round once one side is veteran", () => {
    const shots = (g: Game) => {
      const hash = createHash("sha256");
      for (let i = 0; i < 900; i++) {
        step(g);
        hash.update(JSON.stringify(g.events));
      }
      return hash.digest("hex");
    };
    expect(shots(battle({ red: "veteran" }))).not.toBe(shots(battle()));
  });
});
