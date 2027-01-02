import { expect, it } from "vitest";
import { everyField } from "../battlefields";
import { WorldCollision } from "../collision-world";
import { freshControls } from "../controls";
import { Game } from "../simulation";
import { missionBriefs } from "../missions/brief";
import {
  tabsFor,
  pauseTabs,
  battleHTML,
  battleOrders,
  keysHTML,
  objectiveRows,
  ownFiguresHTML,
  playersHTML,
  scoreLineHTML,
  soldierState,
  squadHTML,
} from "./pause-page";

const field = (id: string) => everyField.find((map) => map.id === id)!;
const battle = (id: string) =>
  new Game(new WorldCollision(field(id)), true, 14400, 12345, undefined, { map: field(id), teamSize: 6, ambientArtillery: false });

it("says what your side has to do in each kind of battle", () => {
  const domination = battle("railhead");
  expect(battleOrders(domination)).toBe(`Take and hold the flags. First to ${domination.scoreLimit} points wins.`);
  domination.sectors[0].owner = "red";
  domination.sectors[1].contested = true;
  expect(objectiveRows(domination).slice(0, 3)).toMatchObject([
    { note: "Enemy", tone: "red" },
    { note: "Both sides here", tone: "contested" },
    { note: "Nobody's", tone: "neutral" },
  ]);
  expect(battleOrders(battle("gallipoli"))).toMatch(/^Part 1 of \d+: (take|defend) \w/);
  // Where each lane advances on its own, by flags.
  const attack = battle("spring-offensive");
  expect(battleOrders(attack)).toMatch(/^0 of 9 flags taken: (take|defend) \w/);
  const notes = objectiveRows(attack).map((r) => r.note);
  expect(notes.some((note) => note.endsWith("opens later"))).toBe(true);
  const flags = battle("sawmill");
  expect(battleOrders(flags)).toContain("captures wins");
  expect(objectiveRows(flags).every((r) => r.note === "On its stand")).toBe(true);
});

it("counts your own battle and your place on your side", () => {
  const g = battle("railhead"),
    p = g.localPlayer,
    mate = g.players.find((q) => q.team === p.team && q !== p)!;
  p.kills = 2;
  mate.kills = 5;
  expect(ownFiguresHTML(g)).toContain("<b>2nd</b>");
  expect(ownFiguresHTML(g)).toContain("<b>200</b><span>Points</span>");
  expect(scoreLineHTML(g)).toContain("Imperial Germany");
  expect(battleHTML(g, "<table></table>")).toContain("<table></table>");
});

it("tells an online player how the soldier left standing is doing", () => {
  const g = battle("railhead"),
    p = g.localPlayer;
  g.tick = 900;
  expect(soldierState(g)).toMatchObject({ tone: "calm" });
  p.lastHit = { tick: 880 } as NonNullable<typeof p.lastHit>;
  p.hp = 41.2;
  expect(soldierState(g)).toEqual({ text: "You are being hit. Health: 42", tone: "danger" });
  p.hp = 0;
  p.respawnAt = 990;
  expect(soldierState(g).text).toContain("You died. Back in 3s");
});

it("lists the squad's seats, and the open ones", () => {
  const g = battle("railhead");
  const html = squadHTML(g, 1, [0, 1], { connected: [false, true, false, false], pings: [40, 62, null, null] });
  expect(html.match(/data-seat=/g)).toHaveLength(2);
  expect(html.match(/data-open=/g)).toHaveLength(2);
  expect(html).toMatch(/Player 1<\/b><span class="tag">squad leader<\/span><small>[^<]*Reconnecting/);
  expect(html).toMatch(/Player 2<\/b><span class="tag">you/);
  // Two aeroplanes have four between them.
  const aloft = squadHTML(battle("flanders-sky"), 0, [0], { connected: [true, false], pings: [] });
  expect(aloft.match(/data-(seat|open)=/g)).toHaveLength(4);
});

it("offers to report everyone in a public battle but yourself, once each", () => {
  const g = battle("railhead"),
    ally = g.players.find((p) => p.team === "blue" && p.id !== 0)!.id,
    enemy = g.players.find((p) => p.team === "red")!.id;
  const link = { connected: g.players.map(() => true), pings: [] };
  const html = playersHTML(g, 0, [0, ally, enemy], link, new Set([ally]));
  expect(new Set(Array.from(html.matchAll(/report-button" data-seat="(\d+)"/g), (m) => Number(m[1])))).toEqual(new Set([enemy]));
  expect(html).toContain("Reported");
  expect(html).toContain("4 bots fill the other places");
});

it("shows the keys as the player has bound them", () => {
  const settings = freshControls();
  settings.bindings.reload = "KeyP";
  expect(keysHTML(settings, false)).toContain("<kbd>P</kbd></dt><dd>Reload</dd>");
  expect(keysHTML(settings, false)).not.toContain("Co-op salute");
  expect(keysHTML(settings, true)).toContain("Co-op salute");
});

it("has no class page in a mission that hands out its own guns", () => {
  const withClass = (kind: "solo" | "squad") =>
    (Object.keys(missionBriefs) as (keyof typeof missionBriefs)[]).filter((id) => tabsFor(kind, id).includes("kit"));
  expect(withClass("solo")).toEqual(["airship", "lights-out", "charge"]);
  // With friends, those on foot in Eye in the Sky fight as the class they picked.
  expect(withClass("squad")).toEqual(["airship", "lights-out", "eye-in-the-sky", "charge"]);
  expect(tabsFor("solo", undefined)).toEqual(pauseTabs.solo);
});
