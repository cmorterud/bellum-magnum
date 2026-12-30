import { describe, expect, it } from "vitest";
import { SaveStore } from "./save-store";
import { askNoMore, cleanAnswer, countAsk, longestAnswer, mayAsk, mostAsks, surveyProblem } from "./survey";

const answer = { v: 1, text: "More tanks", map: "verdun", mode: "attack-defend", result: "victory", build: "abc1234" };
function store() {
  const kept = new Map<string, string>();
  return new SaveStore(() => ({
    getItem: (k) => kept.get(k) ?? null,
    setItem: (k, v) => void kept.set(k, v),
    removeItem: (k) => void kept.delete(k),
  }));
}

const takeAsk = (s: SaveStore) => {
  const may = mayAsk(s);
  countAsk(s);
  return may;
};

describe("when it asks", () => {
  it("asks after a few battles and then never again", () => {
    const s = store();
    expect(Array.from({ length: mostAsks + 2 }, () => takeAsk(s))).toEqual([true, true, true, false, false]);
  });
  it("stays away after an answer, and where it can't remember having asked", () => {
    const s = store();
    expect(takeAsk(s)).toBe(true);
    askNoMore(s);
    expect(takeAsk(s)).toBe(false);
    expect(takeAsk(new SaveStore(() => undefined))).toBe(false);
  });
});

describe("what is sent", () => {
  it("takes out what could tell who wrote it", () => {
    expect(cleanAnswer("  Write me: jo.b+x@mail.example.org or +1 (313) 555-0100,\n see https://a.example/x?y=1 ")).toBe(
      "Write me: [email] or [number], see [link]",
    );
    expect(cleanAnswer("evil\u202e txt\u0007")).toBe("evil txt");
    expect(cleanAnswer("60 fps on 1 map, 1914-18, at 1920x1080")).toBe("60 fps on 1 map, 1914-18, at 1920x1080");
    expect(cleanAnswer("a".repeat(900))).toHaveLength(longestAnswer);
  });
  it("refuses what is no answer", () => {
    expect(surveyProblem(answer)).toBeNull();
    // As the page names itself: src/build-version.ts.
    for (const build of ["", "dev", "df7b4f2+ · local"]) expect(surveyProblem({ ...answer, build })).toBeNull();
    expect(surveyProblem({ ...answer, text: "もっと戦車" })).toBeNull();
    for (const bad of [
      null,
      { ...answer, v: 2 },
      { ...answer, text: " ?? " },
      { ...answer, text: "a".repeat(longestAnswer + 1) },
      { ...answer, map: "<b>" },
      { ...answer, build: "<script>" },
      { ...answer, result: 4 },
    ])
      expect(surveyProblem(bad)).not.toBeNull();
  });
});
