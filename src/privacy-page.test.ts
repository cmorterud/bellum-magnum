import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { leftPages, savedPictures, saveKeys, savePrefixes } from "./save-store";

// privacy/index.html says what the game keeps in the browser. A new stored key
// fails here until it is sorted into a heading below and the page says so.
const html = readFileSync(new URL("../privacy/index.html", import.meta.url), "utf8");
const described: Record<string, readonly string[]> = {
  "<b>Settings:</b>": [
    "controls",
    "quality",
    "look",
    "difficulty",
    "loadout",
    "side",
    "tanks",
    "rain",
    "lastMap",
    "landingSound",
    "squadOpen",
    "chip",
    "phone",
    "processor",
    "onlineAnyway",
    "heavyAnyway",
    "uncounted",
    "callsign",
  ],
  "<b>Your service record:</b>": ["career", "careerOpen", "carried", "mastery", "fittings", "safeCopy"],
  "<b>Your section:</b>": ["section"],
  "<b>Hold the Line:</b>": ["holdBest"],
  "<b>Co-op missions:</b>": ["missions", "flownIn"],
  "<b>Training:</b>": ["trainingDone", "trainingTimes", "shootHouseTimes", "leaderboardPlayer"],
  "<b>Public battle removals:</b>": ["removedFrom"],
  "<b>Map editor drafts</b>": ["editorDraft"],
  "<b>Your place online:</b>": ["keptSeat"],
  "<b>Crash check:</b>": ["openPages"],
  "<b>Last Trench:</b>": ["lastTrench"],
  "<b>The shared front:</b>": ["front"],
  "<b>Last visit:</b>": ["lastHere", "lastPlayed"],
  "<b>The question after a battle:</b>": ["survey"],
  "": ["saveVersion"],
};

describe("privacy page", () => {
  it("describes every key the game stores", () => {
    const listed = Object.values(described).flat().sort();
    expect(listed).toEqual([...Object.keys(saveKeys), ...Object.keys(savePrefixes)].sort());
    for (const heading of Object.keys(described)) expect(html).toContain(heading);
  });

  it("says that drawn textures and marks of left pages are kept", () => {
    expect(savedPictures).toBeTruthy();
    expect(html).toContain("<b>Map graphics:</b>");
    expect(leftPages).toBeTruthy();
    expect(html).toContain("a random number for each page you left");
  });

  it("tells of blocked content and of the error notes anyone can read", () => {
    expect(html).toContain("<b>Blocked content:</b>");
    expect(html).toContain('id="public"');
  });

  it("leads every link within the page somewhere", () => {
    for (const [, id] of html.matchAll(/href="#([\w-]+)"/g)) expect(html).toContain(`id="${id}"`);
    // The question after a battle links here (src/app/survey-view.ts).
    expect(html).toContain('id="survey"');
  });

  it("gives the contact alias and nothing personal", () => {
    expect(html).toContain('href="mailto:contact@bellummagnum.com"');
    expect(html.match(/[\w.+-]+@[\w-]+\.[\w.]+/g)?.every((a) => a === "contact@bellummagnum.com")).toBe(true);
  });
});
