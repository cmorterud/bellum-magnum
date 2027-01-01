import { describe, expect, it } from "vitest";
import { freshControls, keyLabel, moveLabel } from "./controls";
import { isNewcomer, newcomerBattles, stillNew, welcomeNewcomer } from "./newcomer";
import { SaveStore, saveKeys } from "./save-store";
import { fields, roleOf } from "./site/catalogue";
import { ChoiceStore } from "./site/choices";
import { firstCover, firstKeys } from "./site/first-cover";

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

  it("gets help until a flag is taken, in the first few battles", () => {
    expect(stillNew({ battles: 0, captures: 0 })).toBe(true);
    expect(stillNew({ battles: 1, captures: 2 })).toBe(false);
    expect(stillNew({ battles: newcomerBattles, captures: 0 })).toBe(false);
  });

  it("tells him on the loading screen what he is there to do, and the keys", () => {
    const field = fields.find((f) => f.attacker === "red")!;
    const first = firstCover(browser(), field, "default", "red")!;
    expect(first.goal).toContain("attacks");
    expect(firstCover(browser(), field, "default", "blue")!.goal).toContain("defends");
    expect(firstCover(browser(), fields.find((f) => f.id === "railhead")!, "default", "blue")!.goal).toContain("Run to a flag");
    const { bindings } = freshControls();
    expect(first.keys).toBe(firstKeys);
    expect(first.keys.filter(([key]) => !key.includes("click")).map(([key]) => key.toUpperCase())).toEqual(
      [moveLabel({ bindings }), ...[bindings.sprint, bindings.reload, bindings.crouch].map(keyLabel)].map((k) => k.toUpperCase()),
    );
    // A mission is told in its own line, with the keys of what he starts on.
    const mission = (id: string) => firstCover(browser(), fields.find((f) => f.id === id)!, "mission", "blue")!;
    expect(mission("night-raid")).toEqual({ goal: "Sneak in at night. Steal the plans. Get out.", keys: firstKeys });
    expect(mission("beersheba").keys).toContainEqual(["Space", "Jump"]);
    const veteran = browser({ [saveKeys.career]: JSON.stringify({ battles: 9, captures: 4 }) });
    expect(firstCover(veteran, field, "default", "red")).toBeUndefined();
  });
});
