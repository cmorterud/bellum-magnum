import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { factions } from "./loadouts";
import { mortarStats } from "./mortar-stats";
import { armoryFactions, issuedTo, weaponStats } from "./weapon-stats";

// The map guide and the Armory draw themselves from the game's data. Their pages
// also carry plain text that needs no scripts: it has to name everything too.
const page = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("text in the pages", () => {
  it("describes and links every battlefield in the map guide", () => {
    const html = page("map-guide/index.html");
    for (const map of battlefields) expect(html, map.id).toContain(`<a href="../?map=${map.id}">${map.name}</a>`);
  });

  it("lists every weapon under each army that carries it", () => {
    const html = page("armory/index.html");
    const everyArmy = html.slice(html.indexOf("Any soldier can also pick up"), html.indexOf('<div class="armies">'));
    for (const id of armoryFactions) {
      const from = html.indexOf(`<h3>${factions[id].name}</h3>`);
      expect(from, id).toBeGreaterThan(0);
      const list = everyArmy + html.slice(from, html.indexOf("</ul>", from));
      const names = [...weaponStats.filter((w) => issuedTo(w, id)), ...mortarStats.filter((m) => m.faction === id)].map((w) => w.name);
      for (const name of names) expect(list, `${id}: ${name}`).toContain(`<b>${name}</b>`);
    }
  });
});
