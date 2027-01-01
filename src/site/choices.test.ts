import { beforeEach, describe, expect, it } from "vitest";
import { saveKeys } from "../save-store";
import { ChoiceStore, deployQuery } from "./choices";

const kept = new Map<string, string>();
const store = {
  get: (key: string) => kept.get(key) ?? null,
  set: (key: string, value: string) => (kept.set(key, value), true),
  flag: (key: string, fallback: boolean) => (kept.has(key) ? kept.get(key) !== "0" : fallback),
} as unknown as NonNullable<ConstructorParameters<typeof ChoiceStore>[1]>;
const open = (search = "") => new ChoiceStore(new URLSearchParams(search), store);

describe("what the visitor picks", () => {
  beforeEach(() => kept.clear());

  it("opens on the Spring Offensive, on the last battlefield, or on the one a link names", () => {
    expect(open().now.field.id).toBe("spring-offensive");
    kept.set(saveKeys.lastMap, "verdun");
    expect(open().now.field.id).toBe("verdun");
    expect(open("map=gallipoli&mode=domination&side=red").now).toMatchObject({ mode: "domination", side: "red", size: 50 });
    // A link to something the website doesn't offer falls back rather than breaking.
    kept.clear();
    expect(open("map=training").now.field.id).toBe("spring-offensive");
    expect(open("map=fort-vaux&mode=ctf").now.mode).toBe("default");
  });

  it("says when nobody picked the map, and only then lets a slow computer change it", () => {
    const fresh = open();
    expect(fresh.query().get("given")).toBe("1");
    fresh.lighterField();
    expect(fresh.now.field.id).toBe("railhead");
    expect(fresh.query().has("given")).toBe(false);
    const own = open();
    own.set({ field: "spring-offensive" });
    expect(own.query().has("given")).toBe(false);
    own.lighterField();
    expect(own.now.field.id).toBe("spring-offensive");
  });
  it("keeps the battle type and size to what each battlefield offers, and finds them again on the way back", () => {
    const choices = open("map=verdun");
    choices.set({ mode: "ctf", size: 12 });
    choices.set({ field: "gallipoli" });
    expect(choices.now).toMatchObject({ mode: "default", size: 40 });
    choices.set({ field: "verdun" });
    expect(choices.now).toMatchObject({ mode: "ctf", size: 12 });
    choices.set({ size: 999 });
    expect(choices.now.size).toBe(50);
  });

  it("starts each battle type at its own size until the visitor picks one", () => {
    const choices = open("map=verdun");
    expect(choices.now.size).toBe(40);
    choices.set({ mode: "domination" });
    expect(choices.now.size).toBe(50);
    expect(deployQuery(choices.now).has("teamSize")).toBe(false);
    choices.set({ size: 40 });
    expect(deployQuery(choices.now).get("teamSize")).toBe("40");
    choices.set({ mode: "default" });
    expect(choices.now.size).toBe(40);
    expect(deployQuery(choices.now).has("teamSize")).toBe(false);
  });

  it("tells listeners only what changed", () => {
    const choices = open("map=verdun"),
      heard: string[][] = [];
    const stop = choices.listen((changed) => heard.push([...changed]));
    choices.set({ kit: "support" });
    choices.set({ kit: "support" });
    choices.set({ field: "railhead" });
    stop();
    choices.set({ kit: "rifleman" });
    expect(heard).toEqual([["kit"], ["field", "size"]]);
  });

  it("remembers the side for each battlefield, the kit and the conditions under the game's own keys", () => {
    const choices = open("map=verdun");
    choices.set({ side: "red", kit: "medic", difficulty: "veteran", tanks: false });
    choices.set({ field: "trenches" });
    expect(choices.now.side).toBe("blue");
    const later = open("map=verdun");
    expect(later.now).toMatchObject({ side: "red", kit: "medic", difficulty: "veteran", tanks: false });
    expect(JSON.parse(kept.get(saveKeys.side)!)).toEqual({ verdun: "red" });
  });

  it("deploys with an address that says the whole battle", () => {
    const choices = open("map=verdun");
    expect(deployQuery(choices.now).toString()).toBe("map=verdun&play=1");
    choices.set({ mode: "ctf", size: 25 });
    expect(deployQuery(choices.now, new URLSearchParams("quality=low&rain=0&bots=0")).toString()).toBe(
      "map=verdun&mode=ctf&teamSize=25&quality=low&rain=0&play=1",
    );
    // A look on trial (docs/ART_STYLE.md) goes on into the battle.
    expect(deployQuery(open("map=verdun").now, new URLSearchParams("style=comic")).get("style")).toBe("comic");
    // So does what a link asks to try: Play once dropped it, and gave the ordinary battle (2026-12-30).
    expect(deployQuery(open("map=verdun").now, new URLSearchParams("alljobs=1")).toString()).toBe("map=verdun&alljobs=1&play=1");
  });
});
