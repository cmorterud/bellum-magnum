import { describe, expect, it } from "vitest";
import { lineRules, manLine, stretches } from "./line";

const posts = Array.from({ length: 30 }, (_, i) => ({ x: 0, z: -29 + i * 2 })),
  men = Array.from({ length: 20 }, (_, id) => ({ id, x: -5, z: (id % 7) - 3 }));
const count = (was: Map<number, number>, from: number, to: number) =>
  [...was.values()].filter((p) => posts[p].z >= from && posts[p].z < to).length;

describe("men along a line", () => {
  it("gives every man a post of his own and leaves no stretch empty", () => {
    const was = new Map<number, number>();
    manLine(men, posts, () => 1, was);
    expect(was.size).toBe(20);
    expect(new Set(was.values()).size).toBe(20);
    for (const s of stretches(posts)) expect(s.posts.some((p) => [...was.values()].includes(p))).toBe(true);
  });
  it("sends more where the enemy is thickest, and keeps some everywhere", () => {
    const was = new Map<number, number>();
    manLine(men, posts, () => 1, was);
    const before = count(was, 9, 30);
    manLine(men, posts, (z) => (z > 9 ? 50 : 1), was);
    expect(count(was, 9, 30)).toBeGreaterThan(before);
    expect(count(was, -30, 0)).toBeGreaterThanOrEqual(3);
  });
  it("moves nobody while nothing has changed", () => {
    const was = new Map<number, number>();
    manLine(men, posts, (z) => 1 + Math.abs(z) / 20, was);
    const before = [...was];
    manLine(men, posts, (z) => 1 + Math.abs(z) / 20, was);
    expect([...was]).toEqual(before);
  });
  it("leaves a player the place he has taken", () => {
    const was = new Map<number, number>();
    manLine(men, posts, () => 1, was);
    const { z } = posts[[...was.values()][0]];
    manLine(men, posts, () => 1, was, [{ x: 0.3, z }]);
    expect(was.size).toBe(20);
    for (const p of was.values()) expect(Math.abs(posts[p].z - z)).toBeGreaterThan(1.5);
  });
  it("fills a dead man's place from those left", () => {
    const was = new Map<number, number>();
    manLine(men, posts, () => 1, was);
    const left = men.slice(0, 12);
    manLine(left, posts, () => 1, was);
    expect(was.size).toBe(12);
    const filled = stretches(posts).filter((s) => s.posts.some((p) => [...was.values()].includes(p))).length;
    expect(filled).toBeGreaterThanOrEqual(stretches(posts).length - lineRules.short + 1);
  });
});
