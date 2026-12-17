import { describe, expect, it } from "vitest";
import { allyMarks } from "./ally-marks";

const soldier = (id: number, team: "blue" | "red", hp = 100) => ({ id, team, hp, x: id, z: -id });
const game = (localPlayerId: number, humans: number[]) => {
  const players = [soldier(0, "blue"), soldier(1, "blue"), soldier(2, "blue", 0), soldier(3, "red"), soldier(4, "blue"), soldier(5, "red")];
  return { players, localPlayerId, humanPlayerIds: humans, localPlayer: players[localPlayerId] } as never;
};

describe("ally marks", () => {
  it("shows living soldiers on your side only, never you or the enemy", () => {
    const marks = allyMarks(game(0, [0]));
    expect(marks.map((m) => m.id)).toEqual([1, 4]);
    expect(marks.every((m) => !m.human)).toBe(true);
  });
  it("marks co-op squadmates as people and draws them last, on top of the bots", () => {
    const marks = allyMarks(game(1, [0, 1, 4]));
    expect(marks.map((m) => [m.id, m.human])).toEqual([
      [0, true],
      [4, true],
    ]);
  });
  it("follows the local soldier's side when playing the other army", () => {
    expect(allyMarks(game(3, [3])).map((m) => m.id)).toEqual([5]);
  });
});
