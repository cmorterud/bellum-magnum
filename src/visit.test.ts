import { describe, expect, it } from "vitest";
import { deploysItself, isGameVisit, sitePage, sitePath, squadInvite } from "./visit";

const at = (search: string) => new URLSearchParams(search);
describe("what a visit opens", () => {
  it("opens the website for the plain address and shared battlefield links", () => {
    for (const search of ["", "map=verdun", "map=verdun&mode=domination", "mode=ctf&side=red", "utm_source=x", "view=first&map=trenches"])
      expect(isGameVisit(at(search)), search).toBe(false);
  });
  it("opens the game for a deployment, Training, co-op rooms and scripted runs", () => {
    for (const search of [
      "map=verdun&play=1",
      "map=training",
      "coop=pb-abcdefghjkmn&join=1",
      "coop=sq-abcdefghjkmn&join=1",
      "coop=friends-room",
      "coop=sq-abcdefghjkmn&coopReview=smoke",
      "autoplay&playtest",
      "map=railhead&bots=0",
      "map=verdun&pausetest=1",
    ])
      expect(isGameVisit(at(search)), search).toBe(true);
  });
  it("greets a squad's invite on the co-op page until its kit is picked", () => {
    expect(squadInvite(at("coop=sq-abcdefghjkmn&map=verdun"))).toBe("sq-abcdefghjkmn");
    expect(squadInvite(at("coop=sq-abcdefghjkmn&join=1"))).toBeUndefined();
    expect(squadInvite(at("coop=pb-abcdefghjkmn"))).toBeUndefined();
  });
  it("starts by itself only when asked to", () => {
    expect(deploysItself(at("map=verdun&play=1"))).toBe(true);
    expect(deploysItself(at("coop=sq-abcdefghjkmn&join=1"))).toBe(true);
    expect(deploysItself(at("map=training"))).toBe(false);
  });
  it("names the page a path stands for, at the root or under a preview", () => {
    expect(sitePage("/")).toBe("home");
    expect(sitePage("/co-op/")).toBe("co-op");
    expect(sitePage("/missions/")).toBe("missions");
    expect(sitePage("/whats-new/")).toBe("whats-new");
    expect(sitePage("/pvp")).toBe("pvp");
    expect(sitePage("/pvp/index.html")).toBe("pvp");
    expect(sitePage("/pr-preview/pr-9/co-op/", "/pr-preview/pr-9/")).toBe("co-op");
    expect(sitePage("/pr-preview/pr-9/", "/pr-preview/pr-9/")).toBe("home");
    expect(sitePath("pvp", "/pr-preview/pr-9/")).toBe("/pr-preview/pr-9/pvp/");
  });
});
