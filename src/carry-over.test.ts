import { describe, expect, it } from "vitest";
import { carriedKey, decodeCarry, takeCarry } from "./carry-over";
import { careerStorageKey, enterBattle, freshRecord, loadRecord, mergeRecords, type BattleReport } from "./career";
// The forward page's encoder, exactly as the old address runs it.
import { carryHash } from "../tools/old-address.mjs";

const memory = (entries: Record<string, string> = {}) => {
  const data = new Map(Object.entries(entries));
  return {
    data,
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
};
const battle = (b: Partial<BattleReport> = {}): BattleReport => ({
  map: "verdun",
  result: "victory",
  kills: 5,
  assists: 0,
  captures: 1,
  deaths: 1,
  points: 800,
  topOfSide: false,
  wounded: false,
  ...b,
});

describe("carrying the old address's storage over", () => {
  it("round-trips the forward page's hash, keeping only sector-control- entries", () => {
    const old = memory({ "sector-control-side": "red", "sector-control-callsign": "Tommy ü", "other-site": "x" });
    const hash = carryHash(old);
    expect(hash).toMatch(/^#carry=[A-Za-z0-9_-]+$/);
    expect(decodeCarry(hash)).toEqual({ "sector-control-side": "red", "sector-control-callsign": "Tommy ü" });
    expect(carryHash(memory({ "other-site": "x" }))).toBe("");
    expect(decodeCarry("#x")).toBeUndefined();
    expect(decodeCarry("#carry=!!")).toBeUndefined();
    expect(decodeCarry("#carry=" + btoa("[1]"))).toBeUndefined();
  });

  it("fills missing settings, folds the records together, and only once", () => {
    const oldRecord = enterBattle(
      enterBattle(freshRecord(new Date("2026-11-01")), battle()).record,
      battle({ map: "trenches", result: "defeat" }),
    ).record;
    const old = memory({ [careerStorageKey]: JSON.stringify(oldRecord), "sector-control-side": "red", "sector-control-quality": "low" });
    const hereRecord = enterBattle(freshRecord(), battle({ kills: 2, points: 200 })).record;
    const here = memory({ [careerStorageKey]: JSON.stringify(hereRecord), "sector-control-quality": "high" });
    expect(takeCarry(carryHash(old), here)).toBe(true);
    expect(here.getItem("sector-control-side")).toBe("red");
    expect(here.getItem("sector-control-quality")).toBe("high");
    const merged = loadRecord(here);
    expect(merged).toMatchObject({ battles: 3, victories: 2, kills: 12, merit: oldRecord.merit + hereRecord.merit });
    expect(merged.enlisted).toBe(oldRecord.enlisted);
    expect(merged.log).toHaveLength(3);
    expect(here.getItem(carriedKey)).toBeTruthy();
    // A second visit through the old address adds nothing.
    expect(takeCarry(carryHash(old), here)).toBe(true);
    expect(loadRecord(here).battles).toBe(3);
    // Any other hash is left alone.
    expect(takeCarry("#armory", memory())).toBe(false);
  });

  it("takes the old record whole into a fresh browser", () => {
    const oldRecord = enterBattle(freshRecord(), battle()).record;
    const here = memory();
    takeCarry(carryHash(memory({ [careerStorageKey]: JSON.stringify(oldRecord) })), here);
    expect(loadRecord(here)).toEqual(oldRecord);
    expect(mergeRecords(freshRecord(), oldRecord).battles).toBe(1);
  });
});
