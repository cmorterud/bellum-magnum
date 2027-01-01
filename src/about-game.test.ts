import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { mapCard } from "./maps/cards";

// index.html's static article is what search engines read without running the
// game: a new battlefield belongs in it too.
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const article = html.slice(html.indexOf('<article id="about-game"'), html.indexOf("</article>"));

describe("about the game article", () => {
  it("names every battlefield on the landing page", () => {
    for (const map of battlefields.filter((m) => !mapCard(m.id)?.phone)) expect(article, map.id).toContain(`<b>${map.name}</b>`);
  });
  it("has one h1 and section headings", () => {
    expect(article.match(/<h1>/g)?.length).toBe(1);
    expect(article.match(/<h2>/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });
});
