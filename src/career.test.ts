import { describe, expect, it } from "vitest";
import {
  careerStorageKey,
  fronts,
  clearOpenBattle,
  enterBattle,
  openBattleKey,
  saveOpenBattle,
  settleOpenBattle,
  freshRecord,
  insigniaFor,
  loadRecord,
  maxRank,
  meritRules,
  missionMerit,
  mergeRecords,
  nextRank,
  rankFor,
  rankTitle,
  saveRecord,
  type BattleReport,
} from "./career";
import { entryReport, recordCard } from "./career-ui";
import { insigniaParts } from "./career-insignia";
import { everyField } from "./battlefields";
import { soldierIdentity } from "./soldier-record";

const memory = () => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
};
const battle = (b: Partial<BattleReport> = {}): BattleReport => ({
  map: "verdun",
  result: "defeat",
  kills: 2,
  assists: 1,
  captures: 0,
  deaths: 3,
  points: 275,
  topOfSide: false,
  wounded: false,
  ...b,
});

describe("service record", () => {
  it("starts fresh, survives damaged or blocked storage and round-trips", () => {
    const store = memory();
    expect(loadRecord(store).battles).toBe(0);
    store.setItem(careerStorageKey, "{not json");
    expect(loadRecord(store).merit).toBe(0);
    store.setItem(careerStorageKey, JSON.stringify({ merit: -5, kills: "x", ribbons: ["a", 3, "a"], campaign: { results: ["victory"] } }));
    const odd = loadRecord(store);
    expect(odd.merit).toBe(0);
    expect(odd.kills).toBe(0);
    expect(odd.ribbons).toEqual(["a"]);
    expect(odd).not.toHaveProperty("campaign");
    const blocked = {
      getItem: () => {
        throw Error("blocked");
      },
      setItem: () => {
        throw Error("blocked");
      },
    };
    expect(loadRecord(blocked).battles).toBe(0);
    expect(() => saveRecord(freshRecord(), blocked)).not.toThrow();
    const entry = enterBattle(loadRecord(store), battle({ result: "victory", kills: 4 }));
    saveRecord(entry.record, store);
    expect(loadRecord(store)).toMatchObject({ battles: 1, victories: 1, kills: odd.kills + 4 });
  });

  it('writes a battle left early in as "left" with its points only', () => {
    const store = {
      ...memory(),
      removeItem(k: string) {
        this.data.delete(k);
      },
    };
    const open = { map: "verdun", kills: 3, assists: 0, captures: 1, deaths: 2, points: 600, wounded: true, seconds: 240 };
    saveOpenBattle(open, store);
    const r = settleOpenBattle(freshRecord(), store);
    expect(r).toMatchObject({ battles: 1, merit: 600, kills: 3, captures: 1, deaths: 2, wounds: 1, victories: 0 });
    expect(r.log[0]).toMatchObject({ map: "verdun", result: "left", merit: 600 });
    expect(r.ribbons).not.toContain("first-action");
    expect(r.ribbons).toContain("front:verdun");
    expect(store.data.has(openBattleKey)).toBe(false);
    // Settling twice adds nothing; a glance at the field adds nothing.
    expect(settleOpenBattle(r, store)).toBe(r);
    saveOpenBattle({ ...open, kills: 0, captures: 0, points: 0, seconds: 20 }, store);
    expect(settleOpenBattle(r, store)).toBe(r);
    saveOpenBattle(open, store);
    clearOpenBattle(store);
    expect(settleOpenBattle(r, store)).toBe(r);
    store.setItem(openBattleKey, "{bad");
    expect(settleOpenBattle(r, store)).toBe(r);
  });

  it("promotes from Private to Major and titles each army's ranks", () => {
    // The first four steps are the original ladder, so nobody lost a stripe.
    expect([0, 1999, 2000, 6000, 15000, 99999, 240000, 9e9].map(rankFor)).toEqual([0, 0, 1, 2, 3, 6, 9, 9]);
    expect(nextRank(1000)).toMatchObject({ rank: 1, name: "Lance Corporal", need: 1000, progress: 0.5 });
    expect(nextRank(15000)).toMatchObject({ name: "Colour Sergeant", need: 15000 });
    expect(nextRank(240000)).toBeUndefined();
    expect(rankTitle(9, "british")).toBe("Maj.");
    expect(rankTitle(6, "german")).toBe("Leutnant");
    expect(rankTitle(8, "ottoman")).toBe("Yüzbaşı");
    expect(rankTitle(5, "trainingBlue")).toBe("CSM");
    expect(rankTitle(42, "french")).toBe("Chef de bataillon");
    for (const faction of ["british", "anzac", "french", "german", "ottoman", "trainingBlue", "trainingRed"] as const)
      for (let rank = 0; rank <= maxRank; rank++) expect(rankTitle(rank, faction)).toMatch(/\S/);
    expect(rankTitle(3, "french")).toBe("Sergent");
    expect(rankTitle(2, "german")).toBe("Unteroffizier");
    expect(rankTitle(1, "ottoman")).toBe("Onbaşı");
    let r = freshRecord(),
      promoted: number[] = [];
    for (let i = 0; i < 12; i++) {
      const e = enterBattle(r, battle({ result: "victory", points: 1000, topOfSide: true }));
      if (e.promotedTo !== undefined) promoted.push(e.promotedTo);
      r = e.record;
    }
    expect(promoted).toEqual([1, 2, 3]);
    // The deploy slip wears the career rank instead of a random one, and the same man otherwise.
    const map = { id: "verdun", name: "Verdun" };
    const drawn = soldierIdentity(map, "blue", 7, 0),
      sergeant = soldierIdentity(map, "blue", 7, 0, 3),
      recruit = soldierIdentity(map, "blue", 7, 0, 0);
    expect(sergeant.rank).toBe("Sergent");
    expect(recruit.rank).toBe("Chasseur");
    expect(sergeant.name).toBe(drawn.name);
  });

  it("awards merit, mentions, ribbons, front ribbons with bars and wound stripes", () => {
    const first = enterBattle(freshRecord(), battle({ wounded: true }));
    expect(first.merit).toBe(275 + 200);
    expect(first.newRibbons).toEqual(expect.arrayContaining(["first-action", "front:verdun"]));
    expect(first.record.wounds).toBe(1);
    expect(first.newUnlocks).toEqual(["serviceChevrons", "woundStripes"]);
    const great = enterBattle(
      first.record,
      battle({ result: "victory", kills: 12, captures: 3, deaths: 0, points: 2200, topOfSide: true }),
    );
    expect(great.mentioned).toBe(true);
    expect(great.merit).toBe(2200 + 200 + 600 + 400);
    expect(great.newRibbons).toEqual(expect.arrayContaining(["mention", "marksman", "storming-party", "charmed-life"]));
    expect(great.newRibbons).not.toContain("front:verdun");
    expect(great.bar).toBe("verdun");
    expect(great.promotedTo).toBe(1);
    // No mention for top of the side in a defeat, and training never wins a front ribbon.
    const lost = enterBattle(great.record, battle({ map: "training", topOfSide: true }));
    expect(lost.mentioned).toBe(false);
    expect(lost.record.ribbons.some((r) => r === "front:training")).toBe(false);
    let r = lost.record;
    for (let i = 0; i < 30; i++) r = enterBattle(r, battle({ wounded: true })).record;
    expect(r.ribbons).toContain("old-sweat");
    expect(insigniaFor(r).woundStripes).toBe(5);
    expect(r.log.length).toBe(12);
  });

  it("pays merit for team work and keeps it when a battle is left early", () => {
    const e = enterBattle(freshRecord(), battle({ revives: 2, dressings: 3 }));
    expect(e.teamwork).toBe(2 * meritRules.revive + 3 * meritRules.dressing);
    expect(e.merit).toBe(275 + 200 + e.teamwork);
    expect(e.record).toMatchObject({ revives: 2, dressings: 3 });
    const store = {
      ...memory(),
      removeItem(k: string) {
        this.data.delete(k);
      },
    };
    // A short battle with nothing but a comrade saved still counts.
    saveOpenBattle(
      { map: "verdun", kills: 0, assists: 0, captures: 0, deaths: 0, points: 0, wounded: false, seconds: 30, revives: 1 },
      store,
    );
    expect(settleOpenBattle(freshRecord(), store)).toMatchObject({ revives: 1, merit: meritRules.revive });
  });
  it("pays a mission won by its level, twice for the first star, and a lost one nothing", () => {
    const go = (result: "victory" | "defeat", level: "recruit" | "regular" | "veteran", star: boolean) =>
      enterBattle(freshRecord(), battle({ result, points: 100, mission: { level, star } }));
    expect(go("victory", "regular", true).mission).toBe(2 * missionMerit.regular);
    expect(go("victory", "regular", false).merit).toBe(100 + 200 + 600 + missionMerit.regular);
    expect(go("victory", "veteran", false).mission).toBeGreaterThan(go("victory", "regular", true).mission);
    expect(go("defeat", "veteran", false).mission).toBe(0);
    expect(entryReport(go("victory", "veteran", true), "british", true)).toContain("+5,000 merit");
  });

  it("keeps one anonymous soldier id per browser, and the older one when records merge", () => {
    const store = memory();
    const a = freshRecord(new Date("2026-01-01"));
    expect(a.id).toMatch(/^[\w-]{8,64}$/);
    expect(freshRecord().id).not.toBe(a.id);
    saveRecord(a, store);
    expect(loadRecord(store).id).toBe(a.id);
    // A record from before ids gets one; a bad id is replaced.
    store.setItem(careerStorageKey, JSON.stringify({ merit: 10, id: "<script>" }));
    expect(loadRecord(store).id).toMatch(/^[\w-]{8,64}$/);
    const b = { ...freshRecord(new Date("2026-06-01")), stowed: ["whistle", "map-case"] };
    const merged = mergeRecords(b, { ...a, stowed: ["whistle"], revives: 2 });
    expect(merged.id).toBe(a.id);
    expect(merged.stowed).toEqual(["whistle"]);
    expect(merged.revives).toBe(2);
  });

  it("every front ribbon names a real battlefield and a year of the war", () => {
    const ids = everyField.map((b) => b.id);
    for (const f of fronts) {
      expect(ids).toContain(f.map);
      expect(f.name).toMatch(/\b191[4-8]\b/);
    }
  });

  it("earns a service chevron for each year of the war fought in", () => {
    let r = freshRecord();
    r = enterBattle(r, battle({ map: "gallipoli" })).record;
    expect(insigniaFor(r).serviceChevrons).toBe(1);
    r = enterBattle(r, battle({ map: "sawmill" })).record;
    expect(insigniaFor(r).serviceChevrons).toBe(1);
    const e = enterBattle(r, battle({ map: "verdun" }));
    expect(e.newUnlocks).toContain("serviceChevrons");
    expect(insigniaFor(e.record).serviceChevrons).toBe(2);
    expect(recordCard(e.record, "british", true)).not.toContain("The War");
  });
});

describe("sleeve insignia", () => {
  it("wears chevrons and wound stripes on the visible left forearm", () => {
    const parts = insigniaParts({ woundStripes: 3, serviceChevrons: 2, crossedRifles: 0 });
    expect(parts.filter((p) => p.name === "wound stripe")).toHaveLength(3);
    expect(parts.filter((p) => p.name === "service chevron")).toHaveLength(4);
    // On the top of the sleeve, toward the camera, and clear of each other up the arm.
    for (const p of parts) expect(p.at[0]).toBeGreaterThan(0.04);
    expect(insigniaParts({ woundStripes: 0, serviceChevrons: 0, crossedRifles: 0 })).toEqual([]);
  });
  it("leaves the bare ANZAC forearm unmarked, with no cloth to sew a badge to", () => {
    const earned = { woundStripes: 3, serviceChevrons: 2, crossedRifles: 1 };
    expect(insigniaParts(earned, "anzac")).toEqual([]);
    for (const cut of ["british", "french", "german", "ottoman"] as const) expect(insigniaParts(earned, cut)).not.toEqual([]);
  });
  it("keeps the crossed rifles low enough to be seen, below any chevrons", () => {
    const parts = insigniaParts({ woundStripes: 2, serviceChevrons: 3, crossedRifles: 1 });
    const rifles = parts.filter((p) => p.name.startsWith("crossed rifles"));
    expect(rifles).toHaveLength(4);
    // The forearm leaves the screen about 15 cm up from the wrist.
    for (const p of rifles) expect(p.at[1] + p.size[1] / 2).toBeLessThan(0.15);
    const lowestChevron = Math.min(...parts.filter((p) => p.name === "service chevron").map((p) => p.at[1]));
    expect(lowestChevron).toBeGreaterThan(Math.max(...rifles.map((p) => p.at[1])) + 0.02);
    const lowestStripe = Math.min(...parts.filter((p) => p.name === "wound stripe").map((p) => p.at[1]));
    expect(lowestStripe).toBeGreaterThan(lowestChevron + 2 * 0.016);
  });
});

describe("course gold badge", () => {
  it("unlocks the crossed rifles once and keeps them across reloads", async () => {
    const { awardCourseGold } = await import("./career");
    const first = awardCourseGold(freshRecord());
    expect(first.unlocked).toBe(true);
    expect(insigniaFor(first.record).crossedRifles).toBe(1);
    expect(awardCourseGold(first.record).unlocked).toBe(false);
    const store = new Map<string, string>(),
      storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    saveRecord(first.record, storage);
    expect(loadRecord(storage).courseGold).toBe(true);
    expect(insigniaParts(insigniaFor(first.record)).filter((p) => p.name === "crossed rifles")).toHaveLength(2);
    expect(insigniaFor(freshRecord()).crossedRifles).toBe(0);
  });
});
