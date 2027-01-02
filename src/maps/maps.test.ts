// What a new battlefield still needs, by name. Start here: docs/ADDING_A_MAP.md.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { everyField } from "../battlefields";
import { hordeForEverybody } from "../horde/offered";
import { mapCards } from "./cards";
import { mapScenes } from "./scenes";
import { traitsById } from "./traits";

const read = (path: string) => readFileSync(path, "utf8");
const folders = readdirSync("src/maps", { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

describe("every battlefield is complete", () => {
  it("has its folder's card and scene registered", () => {
    expect([...mapCards.map((card) => card.id), "test-yard"].sort()).toEqual([...folders].sort());
    expect(Object.keys(mapScenes).sort()).toEqual([...folders].sort());
    expect(Object.keys(traitsById).sort()).toEqual([...folders].sort());
  });

  it("goes by the same id and name on its card and on the ground", () => {
    for (const [i, map] of everyField.entries())
      expect({ id: map.id, name: map.name }).toEqual({ id: mapCards[i].id, name: mapCards[i].name });
  });

  const timings = JSON.parse(read("tools/render-timings.json")) as Record<string, number>;
  const about = read("index.html");
  it.each(mapCards.map((card) => [card.id, card] as const))("%s has all its files", (id, card) => {
    // A field with only a mission on it: no battle is laid out or rendered there.
    const mission = !!card.traits.missionOnly,
      // Nor is one made for phones named on a page for computers.
      phone = !!card.phone,
      // Nor is one still on trial behind a link.
      trial = "horde" in card.traits && !hordeForEverybody;
    const missing = [
      [`src/layouts/${id}.json`, mission || existsSync(`src/layouts/${id}.json`)],
      [
        `a line for layouts/${id}.json in src/map-layout-patch.ts`,
        mission || read("src/map-layout-patch.ts").includes(`./layouts/${id}.json`),
      ],
      [`public/previews/${id}.jpg (npm run previews)`, existsSync(`public/previews/${id}.jpg`)],
      [`public/covers/${id}.webp (npm run previews)`, existsSync(`public/covers/${id}.webp`)],
      [`a shot in tools/map-preview-shots.mjs`, new RegExp(`^  "?${id}"?: \\{`, "m").test(read("tools/map-preview-shots.mjs"))],
      [`a time in tools/render-timings.json`, mission || Object.keys(timings).some((entry) => entry.split(":")[0] === id)],
      ["a briefing in its scene", card.traits.practice || !!mapScenes[id].briefing],
      [`its name in index.html's list`, card.traits.practice || mission || phone || trial || about.includes(card.name)],
      [
        "a place, sizes and modes on its card",
        card.traits.practice || !!((card.place || phone) && card.sizes?.includes(card.size) && card.modes.length),
      ],
    ]
      .filter(([, there]) => !there)
      .map(([what]) => what);
    expect(missing).toEqual([]);
  });

  it("numbers places and public turns from one, without gaps", () => {
    for (const pick of ["place", "publicTurn"] as const) {
      const taken = mapCards.flatMap((card) => card[pick] ?? []).sort((a, b) => a - b);
      expect(taken, pick).toEqual(taken.map((_, i) => i + 1));
    }
  });
});
