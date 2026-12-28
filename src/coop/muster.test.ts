import { describe, expect, it } from "vitest";
import { musterLeader, musterMatchHTML, musterSeatsHTML, musterStatus, type MusterMap, type MusterView } from "./muster";
import { coopSetup, readClientMessage } from "./protocol";

const setup = { map: "verdun", tanks: false, rain: true, side: "blue", difficulty: "veteran", mode: "map" } as const;
const view = (over: Partial<MusterView> = {}): MusterView => ({
  phase: "muster",
  localSeat: 1,
  seated: [true, true, false, false],
  ready: [true, false, false, false],
  away: [false, false, false, false],
  kits: ["Rifleman", "Marksman", null, null],
  setup,
  listed: true,
  code: "ABCD-EFGH-JKMN",
  ...over,
});
const maps: MusterMap[] = [
  {
    id: "verdun",
    name: "Verdun",
    preview: "v.jpg",
    sides: { blue: "France", red: "Germany" },
    modes: [
      { id: "map", label: "Attack and defend" },
      { id: "domination", label: "Domination" },
    ],
    size: 32,
    tanks: false,
    rain: true,
  },
];

describe("squad muster", () => {
  it("offers every battlefield to a squad of four, the air too", () => {
    const both = [...maps, { ...maps[0], id: "flanders-sky", name: "Flanders" }];
    expect(musterMatchHTML(view({ seated: [true, true, true, true] }), both, true)).toContain('value="flanders-sky"');
    expect(musterSeatsHTML(view({ setup: { ...setup, map: "flanders-sky", mode: "mission" } }), "Britain")).toContain("2 of 4");
  });
  it("lists every seat: who leads, kits, ready or not, and open places as bots", () => {
    const html = musterSeatsHTML(view(), "France");
    expect(html).toContain("2 of 4");
    expect(html.match(/<tr class="open"/g)).toHaveLength(2);
    expect(html).toMatch(/Player 1<\/b><span class="tag">squad leader/);
    expect(html).toMatch(/Player 2<\/b><span class="tag">you/);
    expect(html).toContain('pill ready">ready');
    expect(html).toContain('pill choosing">not ready');
    expect(html).toContain("Marksman");
    expect(musterSeatsHTML(view({ away: [true, false, false, false] }), "France")).toContain("reconnecting");
  });
  it("shows the leader the match choices and everyone else what was chosen", () => {
    const leader = musterMatchHTML(view({ localSeat: 0 }), maps, true);
    expect(leader).toContain('id="coop-next-map"');
    expect(leader).toContain('<option value="veteran" selected>');
    expect(leader).toContain("32 v 32");
    const other = musterMatchHTML(view(), maps, false);
    expect(other).not.toContain("<select");
    expect(other).toContain("Attack and defend");
    expect(other).toContain("Player 1 is the leader");
  });
  it("names players by rank and name once their pages have said them", () => {
    const named = view({ names: ["Sgt. J. Hartley", undefined], ready: [false, true, false, false] });
    expect(musterSeatsHTML(named, "British")).toMatch(/Sgt\. J\. Hartley<\/b>/);
    expect(musterSeatsHTML(named, "British")).toContain("Player 2</b>");
    expect(musterStatus(named)).toBe("You’re ready · Waiting for Sgt. J. Hartley");
  });
  it("says what the squad waits for", () => {
    expect(musterStatus(view())).toMatch(/Everyone else is ready/);
    expect(musterStatus(view({ ready: [false, true, false, false] }))).toBe("You’re ready · Waiting for Player 1");
    expect(musterStatus(view({ seated: [false, true, false, false], ready: [false, false, false, false] }))).toMatch(
      /^Send your friends the link/,
    );
    // A seat held for a reloading page neither blocks the start nor leads.
    expect(musterStatus(view({ away: [true, false, false, false], ready: [false, true, false, false] }))).toMatch(
      /^Everyone here is ready. Starting\. Player 1 can join later/,
    );
    expect(musterLeader(view({ away: [true, false, false, false] }))).toBe(1);
    expect(musterMatchHTML(view({ away: [true, false, false, false] }), maps, true)).toContain("You are the leader");
  });
  it("has nothing of a battle to choose at the camp, until the leader picks one", () => {
    const camp = view({ localSeat: 0, setup: coopSetup("training", false, false) }),
      both = [...maps, { ...maps[0], id: "training", name: "Training grounds", modes: [{ id: "map", label: "Basic training" }] }];
    const seats = musterSeatsHTML(camp, "Britain");
    expect(seats).toContain("for a friend");
    expect(seats).not.toMatch(/bot|Rifleman/i);
    expect(musterStatus({ ...camp, ready: [false, false, false, false] })).not.toContain("class");
    const match = musterMatchHTML(camp, both, true);
    expect(match).toContain('class="muster-fields camp"');
    expect(match).toContain("Basic training");
    // Hidden there by the class, back with the next map.
    expect(match.match(/battle-only/g)).toHaveLength(6);
    expect(musterMatchHTML(view({ localSeat: 0 }), both, true)).toContain('class="muster-fields"');
  });
  it("reads ready-up and listing messages", () => {
    expect(readClientMessage(JSON.stringify({ type: "ready", kit: "marksman" }))).toEqual({ type: "ready", kit: "marksman" });
    expect(readClientMessage(JSON.stringify({ type: "ready", kit: null }))).toEqual({ type: "ready", kit: null });
    expect(readClientMessage(JSON.stringify({ type: "ready", kit: "nope" }))).toBeUndefined();
    expect(readClientMessage(JSON.stringify({ type: "listed", listed: false }))).toEqual({ type: "listed", listed: false });
    expect(readClientMessage(JSON.stringify({ type: "listed", listed: "no" }))).toBeUndefined();
  });
});
