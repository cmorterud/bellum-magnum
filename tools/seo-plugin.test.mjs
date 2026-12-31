import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { siteConfig } from "./site.mjs";
import { fillTemplate, headTags, sitemap, structuredData, pages, robots } from "./seo-plugin.mjs";

const site = siteConfig({});

test("defaults point at the production site and fit search result lengths", () => {
  assert.equal(site.url, "https://bellummagnum.com/");
  assert.equal(site.displayUrl, "bellummagnum.com");
  assert.ok(site.title.length <= 60, site.title);
  assert.ok(site.description.length >= 120 && site.description.length <= 160, String(site.description.length));
});

test("a rebrand changes the name and address everywhere", () => {
  const next = siteConfig({ BRAND_NAME: "Over the Bags", SITE_URL: "https://overthebags.com" });
  assert.equal(next.url, "https://overthebags.com/");
  assert.equal(next.displayUrl, "overthebags.com");
  assert.equal(next.image, "https://overthebags.com/social-preview.png");
  assert.match(next.title, /^Over the Bags:/);
  const xml = sitemap(next, new Date("2026-12-06T12:00:00Z"));
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
  assert.deepEqual(
    [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]),
    [
      "https://overthebags.com/",
      "https://overthebags.com/co-op/",
      "https://overthebags.com/missions/",
      "https://overthebags.com/pvp/",
      "https://overthebags.com/whats-new/",
      "https://overthebags.com/armory/",
      "https://overthebags.com/map-guide/",
      "https://overthebags.com/battles/verdun/",
      "https://overthebags.com/battles/ypres/",
      "https://overthebags.com/battles/gallipoli/",
      "https://overthebags.com/battles/spring-offensive/",
      "https://overthebags.com/engineering/co-op/",
      "https://overthebags.com/privacy/",
    ],
  );
  assert.equal([...xml.matchAll(/<lastmod>2026-12-06<\/lastmod>/g)].length, 13);
  assert.throws(() => siteConfig({ SITE_URL: "http://example.com/" }));
});

test("placeholders are escaped and unknown ones fail the build", () => {
  const odd = { ...site, name: 'A "B" <C> & D' };
  assert.equal(fillTemplate('<meta content="{{site.name}}">', odd), '<meta content="A &quot;B&quot; &lt;C&gt; &amp; D">');
  assert.throws(() => fillTemplate("{{site.nope}}", site), /Unknown page placeholder/);
});

test("only the production build may be indexed", () => {
  assert.match(headTags(site, "/sector-control/", "index.html"), /content="index, follow, max-image-preview:large"/);
  assert.match(headTags(site, "/sector-control/pr-preview/pr-42/", "index.html"), /content="noindex, nofollow"/);
  assert.doesNotMatch(headTags(site, "/sector-control/", "armory/index.html"), /ld\+json/);
});

test("structured data describes a free browser game and cannot close its script tag", () => {
  const data = structuredData({ ...site, description: "</script><b>" });
  const game = data["@graph"].find((n) => n["@type"] === "VideoGame");
  assert.equal(game.offers.price, "0");
  assert.equal(game.isAccessibleForFree, true);
  assert.ok(game.screenshot.every((u) => u.startsWith(site.url + "previews/")));
  const tag = headTags({ ...site, description: "</script><b>" }, "/sector-control/", "index.html");
  assert.equal(tag.match(/<\/script>/g).length, 1);
});

test("every page template uses only known placeholders and the head slot", async () => {
  for (const page of pages) {
    const html = await readFile(page.file, "utf8");
    assert.ok(html.includes("<!--seo:head-->"), page.file);
    assert.doesNotThrow(() => fillTemplate(html, site));
    assert.match(html, /<link rel="canonical" href="\{\{site\.url\}\}/);
  }
});

test("the website keeps each page's own title when it changes page without a load", async () => {
  const source = await readFile("src/site/site.ts", "utf8");
  for (const path of ["index.html", "co-op/index.html", "missions/index.html", "pvp/index.html", "whats-new/index.html"]) {
    const title = fillTemplate((await readFile(path, "utf8")).match(/<title>([^<]+)<\/title>/)[1], site);
    assert.ok(title.length <= 60, title);
    assert.match(title, /WW1/);
    assert.ok(source.includes(`"${title}"`), title);
  }
});

test("robots.txt keeps previews out and points at the sitemap", () => {
  assert.equal(robots(site), "User-agent: *\nDisallow: /pr-preview/\n\nSitemap: https://bellummagnum.com/sitemap.xml\n");
});
