import { describe, expect, it } from "vitest";
import { isNewcomer, welcomeNewcomer } from "./newcomer";
import { SaveStore, saveKeys } from "./save-store";
import { fields, roleOf } from "./site/catalogue";
import { ChoiceStore } from "./site/choices";

const browser = (entries: Record<string, string> = {}) => {
  const kept = new Map(Object.entries(entries));
  return new SaveStore(() => ({
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  }));
};

describe("a first battle", () => {
  it("attacks, against easy bots, on every battlefield with an attack", () => {
    const store = browser();
    expect(isNewcomer(store)).toBe(true);
    expect(welcomeNewcomer(store)).toBe(true);
    const choices = new ChoiceStore(new URLSearchParams(), store);
    expect(choices.now).toMatchObject({ side: "red", difficulty: "recruit" });
    for (const field of fields.filter((f) => f.attacker)) {
      choices.set({ field: field.id });
      expect(roleOf(field, "default", choices.now.side), field.id).toBe("Attacking");
    }
  });

  it("leaves a choice alone, once made", () => {
    const store = browser();
    welcomeNewcomer(store);
    new ChoiceStore(new URLSearchParams(), store).set({ side: "blue", difficulty: "veteran" });
    expect(welcomeNewcomer(store)).toBe(false);
    expect(new ChoiceStore(new URLSearchParams(), store).now).toMatchObject({ side: "blue", difficulty: "veteran" });
  });

  it("is over for anyone who has fought, chosen or timed something here", () => {
    const known: Record<string, string>[] = [
      { [saveKeys.career]: JSON.stringify({ battles: 3 }) },
      { [saveKeys.lastMap]: "verdun" },
      { [saveKeys.loadout]: "medic" },
    ];
    for (const entries of known) {
      const store = browser(entries);
      expect(welcomeNewcomer(store)).toBe(false);
      expect(store.get(saveKeys.side)).toBeNull();
    }
  });

  it("leaves scripted runs on the game's own defaults, and greets a shared battle link", () => {
    expect(welcomeNewcomer(browser(), new URLSearchParams("map=verdun&autoplay&playtest"))).toBe(false);
    expect(welcomeNewcomer(browser(), new URLSearchParams("map=verdun&play=1"))).toBe(true);
  });
});
