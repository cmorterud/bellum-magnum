import { expect, it } from "vitest";
import { battlefields } from "../battlefields";
import { WorldCollision } from "../collision-world";
import { idle } from "../command";
import { Game } from "../simulation";
import { decodeSoldier, soldierSnapshot } from "./soldier-snapshot";

it("writes a soldier over his last record, as a new one would be", () => {
  const map = battlefields.find((b) => b.id === "railhead")!,
    game = new Game(new WorldCollision(map), true, 14400, 12345, undefined, { map, teamSize: 4 });
  // Only a record made here is written over, never a soldier of the battle itself.
  const own = game.players[0];
  expect(decodeSoldier(soldierSnapshot(own, 0), undefined, own)).not.toBe(own);
  let kept = game.players.map((p) => decodeSoldier(soldierSnapshot(p, 0)));
  for (let tick = 1; tick <= 900; tick++) {
    game.step(idle());
    if (tick % 30) continue;
    const sent = game.players.map((p) => soldierSnapshot(p, game.tick)),
      over = sent.map((pose, i) => decodeSoldier(pose, undefined, kept[i]));
    expect(over).toEqual(sent.map((pose) => decodeSoldier(pose)));
    over.forEach((p, i) => expect(p).toBe(kept[i]));
    kept = over;
  }
  // What he no longer has is gone from his record.
  const hurt = { ...soldierSnapshot(game.players[1], game.tick), suppression: 9 },
    record = decodeSoldier(hurt, undefined, kept[1]),
    { suppression: _gone, ...calm } = hurt;
  expect(record.suppression).toBe(9);
  expect(decodeSoldier(calm as typeof hurt, undefined, record).suppression).toBe(decodeSoldier(calm as typeof hurt).suppression);
});
