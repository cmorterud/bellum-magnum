import { describe, expect, it } from "vitest";
import { enterBattle, freshRecord, maxRank, rankMerit, type BattleReport } from "./career";
import { entryReport, kitLocker } from "./career-ui";
import { cuffRankParts } from "./career-insignia";
import { earnedKit, kitBetween, kitFor, kitName, kitUnlocks, toggleKit, wornKit } from "./kit-unlocks";
import { dress, earnedKitParts, issuedRank, issueKit, personalKit, personalKitSig, rankParts } from "./personal-kit";
import { kitFactions } from "./soldier-kit";

const at = (merit: number) => ({ ...freshRecord(), merit });

describe("kit earned with rank", () => {
  it("earns one item for every step up the ladder", () => {
    expect(kitUnlocks.map((u) => u.rank)).toEqual(Array.from({ length: maxRank }, (_, i) => i + 1));
    expect(new Set(kitUnlocks.map((u) => u.id)).size).toBe(kitUnlocks.length);
    expect(earnedKit(at(0))).toEqual([]);
    expect(earnedKit(at(rankMerit[3])).map((u) => u.id)).toEqual(["unit-patch", "sandbag-cover", "whistle"]);
    expect(earnedKit(at(rankMerit[maxRank]))).toHaveLength(kitUnlocks.length);
    expect(kitBetween(2, 4).map((u) => u.id)).toEqual(["whistle", "painted-helmet"]);
  });

  it("wears what is earned until the soldier takes it off", () => {
    let r = at(rankMerit[2]);
    expect(wornKit(r)).toEqual(["unit-patch", "sandbag-cover"]);
    r = toggleKit(r, "sandbag-cover");
    expect(wornKit(r)).toEqual(["unit-patch"]);
    r = toggleKit(r, "sandbag-cover");
    expect(wornKit(r)).toEqual(["unit-patch", "sandbag-cover"]);
    // Nothing unearned can be put on.
    expect(toggleKit(r, "map-case")).toBe(r);
  });

  it("names each army's own form of an item", () => {
    const patch = kitUnlocks.find((u) => u.id === "unit-patch")!;
    expect(kitName(patch, "british")).toBe("Battle patch");
    expect(kitName(patch, "french")).toBe("Fourragère");
    expect(kitName(patch, "trainingRed")).toBe("Collar Litzen");
    for (const u of kitUnlocks) for (const f of kitFactions) expect(kitFor(u, f)).toBe(true);
  });

  it("shows earned items as buttons and the rest with the rank that earns them", () => {
    const html = kitLocker(toggleKit(at(rankMerit[3]), "whistle"), "british");
    expect(html).toContain('data-kit="unit-patch" aria-pressed="true"');
    expect(html).toContain('data-kit="whistle" aria-pressed="false"');
    expect(html).not.toContain('data-kit="painted-helmet"');
    expect(html).toContain("Colour Sergeant");
    expect(html).toContain("RANK 4 OF 10");
  });

  it("lists new kit under the battle that brought a promotion", () => {
    const report: BattleReport = {
      map: "verdun",
      result: "victory",
      kills: 10,
      assists: 0,
      captures: 0,
      deaths: 0,
      points: 6000,
      topOfSide: false,
      wounded: false,
    };
    const e = enterBattle(at(1500), report);
    expect(e.promotedTo).toBe(2);
    const html = entryReport(e, "french", true);
    expect(html).toContain("New gear: Fourragère");
    expect(html).toContain("New gear: Sandbag helmet cover");
  });
});

describe("personal kit on the model", () => {
  it("marks each player's soldier once his model is built", () => {
    issueKit(3, { rank: 2, worn: ["unit-patch"], ribbons: [] });
    // Issued, and named by his rank at once; worn from the next time his model is built.
    expect(issuedRank(3)).toBe(2);
    expect(personalKitSig({ id: 3 })).toBe("");
    dress(3);
    expect(personalKitSig({ id: 3 })).toMatch(/^r2\./);
    expect(personalKit({ id: 3 })?.worn).toEqual(["unit-patch"]);
    expect(personalKitSig({ id: 0 })).toBe("");
    // Two players of one look share a model; other ribbons make another.
    issueKit(5, { rank: 2, worn: ["unit-patch"], ribbons: [] });
    issueKit(6, { rank: 2, worn: ["unit-patch"], ribbons: [["#fff"]] });
    [5, 6].forEach(dress);
    expect(personalKitSig({ id: 5 })).toBe(personalKitSig({ id: 3 }));
    expect(personalKitSig({ id: 6 })).not.toBe(personalKitSig({ id: 3 }));
    issueKit(3, { rank: 0, worn: [], ribbons: [] });
    dress(3);
    expect(personalKitSig({ id: 3 })).toBe("");
    expect(issuedRank(3)).toBe(0);
    for (const id of [3, 5, 6]) {
      issueKit(id, undefined);
      dress(id);
    }
  });

  it("draws every item for every army, and nothing when nothing is worn", () => {
    const all = kitUnlocks.map((u) => u.id);
    for (const f of kitFactions) {
      expect(earnedKitParts(f, "rifleman", false, [])).toEqual([]);
      const parts = earnedKitParts(f, "rifleman", false, all, [["#111", "#222", "#333"]]);
      for (const p of parts) for (const v of [...p.at, ...p.size]) expect(Number.isFinite(v)).toBe(true);
      expect(parts.some((p) => p.name === "trench whistle")).toBe(true);
      expect(parts.filter((p) => p.name === "medal ribbon").length).toBeGreaterThanOrEqual(6);
      // Two helmet items: the painted one shows.
      expect(parts.some((p) => p.name === "painted helmet")).toBe(true);
      expect(parts.some((p) => p.name === "sandbag helmet cover")).toBe(false);
    }
    // A hat has no shell to cover, and the sniper keeps his own hood.
    expect(earnedKitParts("anzac", "rifleman", true, ["sandbag-cover"])).toEqual([]);
    expect(earnedKitParts("german", "sniper", false, ["sandbag-cover"])).toEqual([]);
  });

  it("wears each army's rank where it wore it", () => {
    expect(rankParts("british", 0)).toEqual([]);
    expect(rankParts("british", 3).filter((p) => p.name === "rank chevron")).toHaveLength(6);
    expect(rankParts("british", 5).filter((p) => p.name === "rank chevron")).toHaveLength(0);
    expect(rankParts("british", 7).filter((p) => p.name === "rank pip")).toHaveLength(4);
    expect(rankParts("german", 2).some((p) => p.name === "collar Tresse")).toBe(true);
    expect(rankParts("german", 6).some((p) => p.name === "shoulder board")).toBe(true);
    expect(cuffRankParts("french", 2).filter((p) => p.name === "cuff galon")).toHaveLength(2);
    expect(cuffRankParts("french", 8).filter((p) => p.name === "cuff galon")).toHaveLength(3);
    expect(cuffRankParts("british", 8).filter((p) => p.name === "cuff pip")).toHaveLength(3);
    expect(cuffRankParts("british", 3)).toEqual([]);
    expect(cuffRankParts("german", 9)).toEqual([]);
    // Cuff rank sits low on the forearm, where first person sees it.
    for (const p of [...cuffRankParts("french", 5), ...cuffRankParts("british", 9)]) expect(p.at[1]).toBeLessThan(0.15);
  });
});
