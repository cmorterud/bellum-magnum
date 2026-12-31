import { expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { WorldCollision } from "./collision-world";
import { gasHeldFor, greenEnemy, newcomerGasTicks } from "./green-enemy";
import { railheadMap } from "./railhead-map";
import { Game } from "./simulation";

it("greets a newcomer on Railhead and Spring Offensive, on Easy, for his first three battles", () => {
  const field = (id: string) => battlefields.find((m) => m.id === id)!,
    spring = field("spring-offensive");
  for (const map of [railheadMap, spring]) {
    expect([0, 1, 2, 3].map((battles) => greenEnemy(map, { battles }, "recruit"))).toEqual([true, true, true, false]);
    expect(greenEnemy(map, { battles: 0 }, "regular")).toBe(false);
  }
  expect(greenEnemy(field("verdun"), { battles: 0 }, "recruit")).toBe(false);
  expect(greenEnemy({ id: spring.id, mission: {} }, { battles: 0 }, "recruit")).toBe(false);
});

it("makes only the enemy slower and wilder", () => {
  const make = (greenSide?: "red") =>
    new Game(new WorldCollision(railheadMap), true, 900, 1, { difficulty: "recruit" }, { map: railheadMap, greenSide });
  const easy = make(),
    green = make("red");
  expect(green.settingsOf("blue")).toEqual(easy.settingsOf("blue"));
  expect(green.settingsOf("red").reactionTicks).toBeGreaterThan(easy.settingsOf("red").reactionTicks);
  expect(green.settingsOf("red").aimError).toBeGreaterThan(easy.settingsOf("red").aimError);
  expect(green.settingsOf("red").difficulty).toBe("recruit");
});

it("holds back the bots' gas for the first minutes of a newcomer's battles, on every map but a mission", () => {
  expect([0, 1, 2, 3].map((battles) => gasHeldFor({}, { battles }, "recruit"))).toEqual([
    newcomerGasTicks,
    newcomerGasTicks,
    newcomerGasTicks,
    0,
  ]);
  expect(gasHeldFor({}, { battles: 0 }, "regular")).toBe(0);
  expect(gasHeldFor({ mission: {} }, { battles: 0 }, "recruit")).toBe(0);
});
