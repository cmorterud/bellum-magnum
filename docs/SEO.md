# Search visibility

- Page names, addresses, the description and structured data come from `tools/site.mjs`;
  `tools/seo-plugin.mjs` fills `{{site.*}}` placeholders and the `<!--seo:head-->` slot in
  every page at build time. A rebrand: set `BRAND_NAME` and
  `SITE_URL` for the build and for `npm run brand`.
- `index.html` carries a plain "about" article (h1, battlefields, weapons, requirements) that
  search engines read without running the game. The landing briefing shows the same text,
  folded, as its last section (`src/about-game.ts`). A new battlefield belongs in it
  (`src/about-game.test.ts` checks).
- The map guide and the Armory draw themselves with scripts, so `map-guide/index.html` and
  `armory/index.html` also carry plain text naming every battlefield and weapon
  (`src/page-text.test.ts` checks). Page titles start with what people search for ("WW1
  co-op shooter"), not the game's name; `src/site/site.ts` repeats them for page changes
  without a load.
- `battles/` holds a page each for Verdun, Ypres, Gallipoli and the Spring Offensive: the history with its
  sources, how the map plays, and what the game changes. When a map's flags or phases change, its page changes
  too (`src/page-text.test.ts` checks the flags' names, not their order). A new page needs a line in `pages`
  (`tools/seo-plugin.mjs`) and in `vite.config.ts`.
- Builds under `/pr-preview/` say `noindex`, so only the production site is listed.
- The build writes `sitemap.xml` (every page, build date as `lastmod`), and `robots.txt` points to it.

## By hand (site owner)

1. Google Search Console: add the Domain property `bellummagnum.com` (DNS TXT record at Cloudflare), then submit
   `https://bellummagnum.com/sitemap.xml`. Do the same in Bing Webmaster Tools
   (it can import from Search Console).
2. `robots.txt` is built with the site now that it owns the domain root: it lists the sitemap
   and keeps `/pr-preview/` out of search. Nothing to do by hand.
3. Link to the game from the codymorterud.com home page and the repository's About box: links
   from other pages are what search engines rank on most.
