import { test, expect } from "vitest";
import { verdunMap } from "./verdun-map";
import { mapLooks, sunDirection } from "./map-look";
import { lightShaftsFor } from "./light-shafts";
import { mapsWith } from "./map-traits";

test("opens Verdun at dawn: a low sun over the German side that climbs as the mist lifts", () => {
  const look = mapLooks.verdun;
  expect(look.sun.elevation).toBeLessThan(14);
  expect(look.sunPath!.elevation).toBeGreaterThan(look.sun.elevation + 10);
  // The light comes from the east, behind the attack, so the woods throw long shadows west.
  expect(sunDirection(look)[0]).toBeGreaterThan(0);
  expect(look.fogLift!.start).toBeLessThan(look.fog.start);
  expect(look.fogLift!.seconds).toBeGreaterThanOrEqual(180);
  // Light shafts through the mist are on by default at Verdun only, and the piece cut from it for phones.
  expect([...mapsWith((t) => t.lightShafts)].sort()).toEqual(["souville", "verdun"]);
  expect(lightShaftsFor(verdunMap, true)).toBeDefined();
});
