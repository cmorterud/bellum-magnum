import { describe, expect, it } from "vitest";
import { freshRecord, loadRecord, mergeRecords, nameIsStored, saveRecord } from "./career";
import { namePickerHTML } from "./name-picker";
import { boardName, isNameSeed, nameChoices, newNameSeed, playerName, playerNameLine, surnameRows } from "./soldier-name";
import { casualtyNote, deployNotice, soldierIdentity } from "./soldier-record";

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
};

describe("the player's own name", () => {
  it("writes one seed as the same man in each army", () => {
    const seed = 30 + 32 * 2; // the Hartley row, third initial
    expect(playerName(seed, "british")).toEqual({ name: "J. Hartley", number: "1000" });
    expect(playerName(seed, "german").name).toBe("H. Hartmann");
    expect(playerName(seed, "french").name).toBe("L. Hardy");
    expect(playerName(seed, "german").number).toBeUndefined();
    expect(playerName(seed, "ottoman").name).toMatch(/^\S+ oğlu \S+$/);
    expect(playerNameLine(seed, "anzac")).toMatch(/^\d{4,5} [A-Z]\. Hartley$/);
    expect(boardName(seed)).toBe("J. Hartley 1000");
  });
  it("never names an Ottoman soldier as his own father's son of the same name", () => {
    for (let seed = 0; seed < 2000; seed++) {
      const [father, , own] = playerName(seed, "ottoman").name.split(" ");
      expect(father).not.toBe(own);
    }
  });
  it("keeps every surname row complete and distinct", () => {
    for (const lang of [0, 1, 2]) expect(new Set(surnameRows.map((r) => r[lang])).size).toBe(surnameRows.length);
  });
  it("offers five different surnames, all valid seeds", () => {
    let n = 0;
    const random = () => ((n = (n * 9301 + 49297) % 233280), n / 233280);
    const choices = nameChoices(5, "british", random);
    expect(choices).toHaveLength(5);
    expect(choices.every(isNameSeed)).toBe(true);
    expect(new Set(choices.map((s) => playerName(s, "british").name.split(" ")[1])).size).toBe(5);
    // Ottoman names repeat sooner (25 given names); the offer still never does.
    for (let i = 0; i < 20; i++) {
      const own = nameChoices(5, "ottoman", random).map((s) => playerName(s, "ottoman").name.split(" ").at(-1));
      expect(new Set(own).size).toBe(5);
    }
    expect(isNameSeed(newNameSeed())).toBe(true);
    for (const bad of [-1, 1.5, 2 ** 31, "7", null]) expect(isNameSeed(bad)).toBe(false);
  });
  it("lists the current name first in the picker, marked, with no text box", () => {
    const html = namePickerHTML(94, "german", [94, 1, 2, 3, 4, 5, 6]);
    expect(html.match(/data-name-seed=/g)).toHaveLength(6);
    expect(html).toMatch(/class="name-choice chosen" data-name-seed="94" aria-pressed="true">H\. Hartmann/);
    expect(html).toContain("data-name-more");
    expect(html).not.toMatch(/<input|<textarea/);
  });
});

describe("the name in the service record", () => {
  it("is drawn at enlistment, kept on reload and replaced only when damaged", () => {
    const store = memory();
    expect(nameIsStored(store)).toBe(false);
    const record = loadRecord(store);
    expect(isNameSeed(record.name)).toBe(true);
    saveRecord(record, store);
    expect(nameIsStored(store)).toBe(true);
    expect(loadRecord(store).name).toBe(record.name);
    store.setItem("sector-control-career", JSON.stringify({ ...record, name: "Tommy" }));
    expect(nameIsStored(store)).toBe(false);
    expect(isNameSeed(loadRecord(store).name)).toBe(true);
  });
  it("keeps the longer-serving soldier's name when two records merge", () => {
    const older = { ...freshRecord(new Date("2026-01-01")), name: 11 },
      newer = { ...freshRecord(new Date("2026-06-01")), name: 22 };
    expect(mergeRecords(newer, older).name).toBe(11);
    expect(mergeRecords(older, newer).name).toBe(11);
  });
});

describe("the name on paper", () => {
  const map = { id: "spring-offensive", name: "Spring Offensive" };
  it("stays the player's own on every life and in one unit for the action", () => {
    const lives = [0, 1, 2].map((life) => soldierIdentity(map, "blue", 77, life, 0, 94));
    for (const s of lives) {
      expect(s.name).toBe("J. Hartley");
      expect(s.number).toBe("1000");
      expect(s.own).toBe(true);
      expect(s.unit).toBe(lives[0].unit);
    }
    expect(deployNotice(lives[1])).toContain("BACK TO THE LINE");
    expect(casualtyNote({ ...lives[0], fate: { kind: "killed", place: "flag B" } }, map)).toContain("Carried back");
  });
  it("still draws a fresh man per life without a name", () => {
    const a = soldierIdentity(map, "blue", 77, 0),
      b = soldierIdentity(map, "blue", 77, 1);
    expect(a.own).toBeUndefined();
    expect(deployNotice(b)).toContain("REPLACEMENT");
  });
});
