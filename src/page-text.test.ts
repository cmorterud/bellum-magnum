import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { mapCard } from "./maps/cards";
import { factions } from "./loadouts";
import { mortarStats } from "./mortar-stats";
import { armoryFactions, issuedTo, weaponStats } from "./weapon-stats";

// The map guide and the Armory draw themselves from the game's data. Their pages
// also carry plain text that needs no scripts: it has to name everything too.
const page = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("text in the pages", () => {
  it("describes and links every battlefield in the map guide", () => {
    const html = page("map-guide/index.html");
    for (const map of battlefields.filter((m) => !mapCard(m.id)?.phone))
      expect(html, map.id).toContain(`<a href="../?map=${map.id}">${map.name}</a>`);
  });

  it("names every flag of the attack on its battle's page", () => {
    const battles = { verdun: "verdun", trenches: "ypres", gallipoli: "gallipoli", "spring-offensive": "spring-offensive" };
    for (const [id, folder] of Object.entries(battles)) {
      const html = page(`battles/${folder}/index.html`),
        map = battlefields.find((m) => m.id === id)!;
      expect(html).toContain(`href="../../?map=${id}"`);
      for (const flag of map.offensive!.phases.flatMap((p) => p.flags))
        expect(html, `${id} ${flag}`).toContain(map.sectors.find((s) => s.id === flag)!.name);
    }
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
