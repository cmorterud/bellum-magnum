import { describe, expect, it } from "vitest";
import { WorldCollision } from "./collision-world";
import { ctfMap } from "./ctf";
import { DeathNext, deathNext } from "./death-next";
import { trenchMap } from "./ypres-map";
import { railheadMap } from "./railhead-map";
import type { MapDefinition } from "./map";
import { Game } from "./simulation";
import { valourRules } from "./valour";

const battle = (map: MapDefinition = railheadMap) => {
  const g = new Game(new WorldCollision(map), true, 10000, 5, undefined, { map, teamSize: 3, ambientArtillery: false });
  for (const s of g.sectors) Object.assign(s, { owner: null, control: 0, contested: false });
  return g;
};

describe("what a fallen player comes back for", () => {
  it("says nothing where nothing is near", () => {
    expect(deathNext(battle(), true)).toBe("");
  });

  it("names the flag his side is nearest to winning", () => {
    const g = battle();
    g.sectors[0].control = 0.4;
    g.sectors[1].control = 0.72;
    expect(deathNext(g, true)).toBe(`Flag ${g.sectors[1].id} is 72% yours. Come back and finish it.`);
  });

  it("goes by his own side, whichever it is", () => {
    const g = battle();
    g.localPlayer.team = "red";
    g.sectors[0].control = 0.9;
    expect(deathNext(g, true)).toBe("");
    g.sectors[0].control = -0.5;
    expect(deathNext(g, true)).toContain("50% yours");
  });

  it("warns of a flag that is being taken, but not of one his side holds firmly", () => {
    const g = battle();
    Object.assign(g.sectors[0], { owner: "blue", control: 1 });
    expect(deathNext(g, true)).toBe("");
    g.sectors[0].control = 0.6;
    expect(deathNext(g, true)).toBe(`They are taking flag ${g.sectors[0].id} from you. Come back and hold it.`);
  });

  it("counts what is left to the gun of the plane, for who sees that meter", () => {
    const g = battle();
    g.localPlayer.valour = valourRules.cost / 2 - 1;
    expect(deathNext(g, true)).toBe("");
    g.localPlayer.valour = valourRules.cost - 100;
    expect(deathNext(g, true)).toBe("2 more kills, or a flag, and you get the gun of a plane.");
    expect(deathNext(g, false)).toBe("");
    g.localPlayer.valour = valourRules.cost;
    expect(deathNext(g, true)).toContain("is ready");
  });

  it("tells of the flag being carried", () => {
    const g = battle(ctfMap(trenchMap));
    if (!g.ctf) throw new Error("no flags to carry");
    const theirs = g.ctf.flags.find((f) => f.team === "red")!;
    Object.assign(theirs, { state: "carried", carrier: 2 });
    expect(deathNext(g, true)).toContain("carrying their flag home");
    Object.assign(theirs, { state: "home", carrier: null });
    Object.assign(g.ctf.flags.find((f) => f.team === "blue")!, { state: "carried", carrier: 4 });
    expect(deathNext(g, true)).toContain("They have your flag");
  });

  it("keeps its line while he is down, and has a new one for the next death", () => {
    const g = battle(),
      next = new DeathNext();
    g.localPlayer.deaths = 1;
    g.sectors[0].control = 0.5;
    const line = next.of(g, true);
    g.sectors[0].control = 0.8;
    expect(next.of(g, true)).toBe(line);
    g.localPlayer.deaths = 2;
    expect(next.of(g, true)).toContain("80%");
  });
});
