import { expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { WorldCollision } from "./collision-world";
import { greenEnemy } from "./green-enemy";
import { railheadMap } from "./railhead-map";
import { Game } from "./simulation";

it("greets a newcomer on Railhead alone, on Easy, for his first three battles", () => {
  const spring = battlefields.find((m) => m.id === "spring-offensive")!;
  expect([0, 1, 2, 3].map((battles) => greenEnemy(railheadMap, { battles }, "recruit"))).toEqual([true, true, true, false]);
  expect(greenEnemy(railheadMap, { battles: 0 }, "regular")).toBe(false);
  expect(greenEnemy(spring, { battles: 0 }, "recruit")).toBe(false);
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
