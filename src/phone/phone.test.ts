import { afterEach, expect, it, vi } from "vitest";
import { onIPhone, phoneAsked, phoneFov, phoneMaps, phoneMapsFor, phoneMissions, phoneSizes, phoneVisit } from "../phone-visit";
import { difficultyNames } from "../coop/squads";
import { issuedKits } from "../issued-kits";
import { lightMachineGuns } from "../loadouts";
import { mapTraits } from "../map-traits";
import { armyName, armyOf, asKitMap, fieldById, lightSize, onlySide, roleOf } from "../site/catalogue";
import { ChoiceStore } from "../site/choices";
import { byClass, classOfLoadout, classRules } from "../soldier-classes";
import { nextBattles } from "../next-battle";
import { lightBattle } from "../light-battle";
import { inShort, type Setting, settingsFor } from "./settings";
import { lostBattle, phoneQuery } from "./start";
import { takeWholeScreen } from "./whole-screen";
import { ClimbAhead, comeRound, dragged, followRules, promptNames, push, thumbRules, turnFor } from "./thumbs";

afterEach(() => {
  phoneVisit.on = false;
  vi.unstubAllGlobals();
});

it("opens only for ?phone, whatever else the address asks for", () => {
  expect(phoneAsked(new URLSearchParams("phone=1"))).toBe(true);
  expect(phoneAsked(new URLSearchParams("map=verdun&play=1&desktop"))).toBe(false);
});

it("leaves the camera alone but on a phone held upright", () => {
  expect(phoneFov(70, 0.46)).toBe(70);
  phoneVisit.on = true;
  expect(phoneFov(70, 2.16)).toBe(70);
  expect(phoneFov(70, 0.46)).toBeGreaterThan(85);
  expect(phoneFov(70, 0.46)).toBeLessThan(95);
});

it("starts the small battle, and lets the address ask for another", () => {
  expect(Object.fromEntries(phoneQuery(new URLSearchParams("phone"), lightBattle))).toEqual({
    map: "railhead",
    difficulty: "recruit",
    quality: "low",
    phone: "1",
    play: "1",
  });
  expect(phoneQuery(new URLSearchParams("phone&map=trenches&teamSize=8"), lightBattle).toString()).toContain("map=trenches");
});

it("offers the battles a phone has the memory for, the lightest first, and never a bigger one", () => {
  expect(phoneMaps[0]).toBe(lightBattle.map);
  expect(phoneMaps).toHaveLength(7);
  // Measured (2027-01-01): more than the heaviest of these, at the start or after some minutes.
  for (const id of ["verdun", "trenches", "village", "spring-offensive"]) expect(phoneMaps).not.toContain(id);
});

it("offers a weak phone only the lighter battles, and after a heavy one never that one again", () => {
  expect(phoneMapsFor(false)).toBe(phoneMaps);
  const light = phoneMapsFor(true);
  expect(light).toEqual(["railhead", "zeppelin", "fort-vaux", "st-eloi"]);
  const fields = [...new Set([...light, ...phoneMissions])].map((id) => fieldById(id)!),
    field = fieldById("gallipoli")!;
  for (const won of [true, false]) {
    const offers = nextBattles({ fields, field, mode: field.modes[0], won, log: [{ map: field.id }], basic: true, tooMuch: true });
    expect(offers).toHaveLength(3);
    for (const offer of offers) expect(fields).toContain(offer.field);
  }
});

it("leaves Gallipoli off an iPhone, which closes the page for the memory it takes", () => {
  const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1";
  expect(onIPhone(safari)).toBe(true);
  expect(onIPhone("Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/142.0.0.0 Mobile Safari/537.36")).toBe(false);
  expect(phoneMapsFor(false, true)).toEqual(phoneMaps.filter((id) => id !== "gallipoli"));
  expect(phoneMapsFor(true, true)).toEqual(phoneMapsFor(true, false));
});

it("offers the phone's other battles after each of them", () => {
  const fields = [...new Set([...phoneMaps, ...phoneMissions])].map((id) => fieldById(id)!);
  for (const field of fields)
    for (const won of [true, false]) {
      const offers = nextBattles({ fields, field, mode: field.modes[0], won, log: [{ map: field.id }] });
      expect(offers).toHaveLength(4);
      expect(offers[0].field === field).toBe(!won);
    }
});

const settingTools = {
  difficultyNames,
  mapTraits,
  armyName,
  armyOf,
  lightMachineGuns,
  onlySide,
  roleOf,
  byClass,
  classOfLoadout,
  classRules,
  phoneSizes,
};
/** A phone's choices as its page makes them, with a store of its own. */
const phoneChoices = (map: string) => {
  const kept = new Map<string, string>(),
    choices = new ChoiceStore(new URLSearchParams({ map, difficulty: "recruit" }), {
      get: (key) => kept.get(key) ?? null,
      set: (key, value) => void kept.set(key, value),
      flag: (_key, fallback) => fallback,
    });
  choices.set({ light: true });
  return choices;
};

it("starts small and easy, and lets the player change the battle", () => {
  const choices = phoneChoices("railhead"),
    set = (id: Setting["id"], value: string) =>
      choices.set(
        settingsFor(choices.now, settingTools)
          .find((s) => s.id === id)!
          .options.find((o) => o.value === value)!.pick,
      );
  const short = () => inShort(settingsFor(choices.now, settingTools));
  expect(short()).toBe("Domination · Britain · Rifleman · Easy bots · 6 v 6");
  set("mode", "ctf");
  set("side", "red");
  set("class", "medic");
  set("bots", "veteran");
  set("size", "10");
  expect(short()).toBe("Capture the flag · Imperial Germany · Medic · Hard bots · 10 v 10");
  // His class and the bots go with him to the next map, which starts at its own smallest size.
  choices.set({ field: "fort-vaux" });
  expect(short()).toContain("Medic · Hard bots · 6 v 6");
});

it("gives a gunner the heavy gun where his army has no light one", () => {
  const choices = phoneChoices("railhead"),
    gunner = () =>
      settingsFor(choices.now, settingTools)
        .find((s) => s.id === "class")!
        .options.find((o) => o.value === "gunner")!;
  choices.set(gunner().pick);
  expect(choices.now.kit).toBe("support");
  choices.set({ field: "gallipoli" });
  expect(gunner().on).toBe(false);
  choices.set(gunner().pick);
  expect(choices.now.kit).toBe("emplacement");
  expect(gunner().on).toBe(true);
});

it("offers two missions, and asks of them only how hard", () => {
  for (const id of phoneMissions) {
    const field = fieldById(id)!,
      choices = phoneChoices(id);
    choices.set({ mode: field.modes.find((m) => m.mission)!.id });
    expect(inShort(settingsFor(choices.now, settingTools))).toBe("Easy");
    expect(settingsFor(choices.now, settingTools).map((s) => s.name)).toEqual(["How hard"]);
  }
  // The battle on the same field doesn't list its mission among its modes.
  expect(settingsFor(phoneChoices("zeppelin").now, settingTools).some((s) => s.id === "mode")).toBe(false);
});

it("offers a phone only classes that both armies issue, and no battle larger than its memory allows", () => {
  for (const id of phoneMaps) {
    const field = fieldById(id)!,
      settings = settingsFor(phoneChoices(id).now, settingTools);
    for (const side of ["blue", "red"] as const)
      for (const { pick } of settingsFor({ ...phoneChoices(id).now, side }, settingTools).find((s) => s.id === "class")!.options)
        if (pick?.kit) expect(issuedKits(asKitMap(field), armyOf(field, side)), `${id} ${side}`).toContain(pick.kit);
    expect(phoneSizes(field)).toContain(lightSize(field));
    for (const { options } of settings) expect(options.filter((o) => o.on)).toHaveLength(1);
  }
  expect(phoneSizes(fieldById("sawmill")!)).toEqual([8]);
  expect(phoneSizes(fieldById("gallipoli")!)).toEqual([16]);
  expect(phoneSizes(fieldById("souville")!)).toEqual([8]);
  expect(phoneSizes(fieldById("st-eloi")!)).toEqual([8, 12, 16]);
  expect(phoneSizes(fieldById("railhead")!)).toEqual([6, 10]);
});

it("says so when the last battle was closed by the browser", () => {
  expect(lostBattle(undefined)).toBe("");
  expect(lostBattle({})).toBe("");
  expect(lostBattle({ a: { stage: "loading", seconds: -1 } })).toContain("while the battle was loading");
  expect(lostBattle({ a: { stage: "battle", seconds: 41.6 } })).toContain("42 seconds into the battle");
});

it("walks where the left thumb pushes, and runs when it is pushed well forward", () => {
  const { reach } = thumbRules;
  expect(push(3, -3)).toEqual({ x: 0, z: 0, run: false });
  const ahead = push(0, -reach);
  expect(ahead.z).toBeCloseTo(1);
  expect(ahead.run).toBe(false);
  expect(push(0, -reach * 1.4)).toMatchObject({ z: 1, run: true });
  expect(push(0, reach * 1.4).run).toBe(false);
  const aside = push(reach * 2, -reach * 2);
  expect(Math.hypot(aside.x, aside.z)).toBeCloseTo(1);
});

it("keeps him running while the thumb wavers at the edge", () => {
  const { reach } = thumbRules;
  expect(push(0, -reach * 1.1).run).toBe(false);
  expect(push(0, -reach * 1.1, true).run).toBe(true);
  expect(push(reach * 0.9, -reach * 0.8, true).run).toBe(true);
  expect(push(0, -reach * 0.8, true).run).toBe(false);
  expect(push(reach * 1.3, 0, true).run).toBe(false);
});

it("brings the stick along behind a thumb that slides far", () => {
  const { reach, leash, runAt } = thumbRules,
    middle = { x: 100, y: 300 };
  // Running is within the leash, or he could never run.
  expect(leash).toBeGreaterThan(runAt);
  expect(dragged(middle, { x: 100 + reach, y: 300 })).toBe(middle);
  const after = dragged(middle, { x: 300, y: 300 });
  expect(after).toEqual({ x: 300 - reach * leash, y: 300 });
  // From there, turning back takes no longer than setting off did.
  expect(push(300 - 2 * reach * leash - after.x, 0).x).toBeCloseTo(-1);
});

it("climbs what he is pushed against, once, and only when it stops him", () => {
  const climb = new ClimbAhead(),
    { ms, rest } = thumbRules.climbing,
    ledge = vi.fn(() => true);
  expect(climb.step(0, 1, 4.5, ledge)).toBe(false);
  expect(climb.step(0, 0.3, 0, ledge)).toBe(false);
  expect(ledge).not.toHaveBeenCalled();
  expect(climb.step(100, 1, 0, ledge)).toBe(false);
  expect(climb.step(100 + ms, 1, 0, ledge)).toBe(true);
  expect(climb.step(200 + ms, 1, 0, ledge)).toBe(false);
  const later = 100 + ms + rest;
  expect(climb.step(later, 1, 0, ledge)).toBe(false);
  // Off the wall for a moment, it begins again.
  expect(climb.step(later + ms - 1, 1, 3, ledge)).toBe(false);
  expect(climb.step(later + ms, 1, 0, ledge)).toBe(false);
  expect(climb.step(later + 2 * ms, 1, 0, () => false)).toBe(false);
});

it("brings the view round to where he walks, the short way and without a jump", () => {
  expect(comeRound(followRules.free * 0.9, 1)).toBe(0);
  expect(comeRound(3, 1 / 60)).toBeCloseTo(followRules.most / 60);
  expect(comeRound(Math.PI * 2 - 1, 1 / 60)).toBeLessThan(0);
  // A slow frame doesn't carry it past.
  expect(comeRound(0.2, 5)).toBeCloseTo(0.2 - followRules.free);
});

it("turns the view with the right thumb, finer in the sights", () => {
  const hip = { aiming: false, scoped: false, steady: false, speed: 1, invert: false };
  const free = turnFor(100, -50, hip);
  expect(free.yaw).toBeGreaterThan(0);
  expect(free.pitch).toBeGreaterThan(0);
  expect(turnFor(100, 0, { ...hip, aiming: true }).yaw).toBeLessThan(free.yaw);
  expect(turnFor(100, 0, { ...hip, aiming: true, scoped: true }).yaw).toBeLessThan(turnFor(100, 0, { ...hip, aiming: true }).yaw);
  expect(turnFor(0, -50, { ...hip, invert: true }).pitch).toBeLessThan(0);
});

it("knows which button a prompt asks for", () => {
  expect(promptNames("USE · TAKE CLUB", "USE")).toBe(true);
  expect(promptNames("100\nHOLD USE · HEAL (ONCE)", "USE")).toBe(true);
  expect(promptNames("JUMP · CLIMB", "USE")).toBe(false);
  expect(promptNames("HOUSE · TAKEN", "USE")).toBe(false);
});

it("takes the whole screen sideways on Android, and never on an iPhone", async () => {
  const lock = vi.fn(async () => {}),
    requestFullscreen = vi.fn(async () => {}),
    page = (fullscreenElement: unknown = null) =>
      ({ fullscreenEnabled: true, fullscreenElement, documentElement: { requestFullscreen } }) as unknown as Document;
  vi.stubGlobal("screen", { orientation: { lock } });
  vi.stubGlobal("navigator", { standalone: false });
  takeWholeScreen(page());
  expect(requestFullscreen).not.toHaveBeenCalled();
  vi.stubGlobal("navigator", {});
  takeWholeScreen(page({}));
  expect(requestFullscreen).not.toHaveBeenCalled();
  expect(() => takeWholeScreen({ fullscreenEnabled: true, documentElement: {} } as unknown as Document)).not.toThrow();
  takeWholeScreen(page());
  await vi.waitFor(() => expect(lock).toHaveBeenCalledWith("landscape"));
});
