// Search and link-preview tags for the site's pages, filled from tools/site.mjs so a
// rebrand or a new address changes every tag at once.
//   - {{site.name}}, {{site.url}}, {{site.title}}, {{site.description}},
//     {{site.image}}, {{site.imageAlt}} in index.html, armory/index.html and map-guide/index.html
//   - <!--seo:head--> becomes the robots tag and structured data (JSON-LD)
//   - sitemap.xml lists every page, with the build date as lastmod
//   - robots.txt at the root points crawlers at it and keeps PR previews out
// PR previews (base under /pr-preview/) say noindex, so search engines only
// ever list the production site.
import { siteConfig } from "./site.mjs";

const escapeHTML = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// JSON inside <script> must not close the tag.
const scriptJSON = (value) => JSON.stringify(value).replace(/</g, "\\u003c");

export const pages = [
  { path: "", file: "index.html" },
  { path: "co-op/", file: "co-op/index.html" },
  { path: "missions/", file: "missions/index.html" },
  { path: "pvp/", file: "pvp/index.html" },
  { path: "whats-new/", file: "whats-new/index.html" },
  { path: "armory/", file: "armory/index.html" },
  { path: "map-guide/", file: "map-guide/index.html" },
  { path: "battles/verdun/", file: "battles/verdun/index.html" },
  { path: "battles/ypres/", file: "battles/ypres/index.html" },
  { path: "battles/gallipoli/", file: "battles/gallipoli/index.html" },
  { path: "battles/spring-offensive/", file: "battles/spring-offensive/index.html" },
  { path: "engineering/co-op/", file: "engineering/co-op/index.html" },
  { path: "privacy/", file: "privacy/index.html" },
];

// Pictures of real play, for search engines' image results.
const screenshots = ["spring-offensive", "verdun", "trenches", "gallipoli", "fort-vaux"];

export function structuredData(site) {
  const game = `${site.url}#game`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", "@id": `${site.url}#website`, name: site.name, url: site.url, inLanguage: "en", about: { "@id": game } },
      {
        "@type": "VideoGame",
        "@id": game,
        name: site.name,
        url: site.url,
        description: site.description,
        image: site.image,
        screenshot: screenshots.map((id) => new URL(`previews/${id}.jpg`, site.url).href),
        genre: ["First-person shooter", "Third-person shooter", "War game", "Historical"],
        keywords: "WW1 game, First World War, trench warfare, browser shooter, Verdun, Ypres, Gallipoli, free online game",
        gamePlatform: "Web browser",
        applicationCategory: "Game",
        operatingSystem: "Any (desktop browser with WebGL 2)",
        playMode: ["SinglePlayer", "CoOp", "MultiPlayer"],
        numberOfPlayers: { "@type": "QuantitativeValue", minValue: 1, maxValue: 32 },
        inLanguage: "en",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD", availability: "https://schema.org/InStock", url: site.url },
        gameLocation: ["Verdun", "Ypres", "Gallipoli", "St. Quentin", "Fort Vaux"].map((name) => ({ "@type": "Place", name })),
        temporalCoverage: "1915/1918",
        codeRepository: site.repository,
        license: "https://www.gnu.org/licenses/gpl-3.0.html",
      },
    ],
  };
}

export function fillTemplate(html, site) {
  return html.replace(/\{\{site\.(\w+)\}\}/g, (match, key) => {
    if (!(key in site)) throw Error(`Unknown page placeholder ${match}`);
    return escapeHTML(site[key]);
  });
}

export function headTags(site, base, page) {
  const preview = base.includes("/pr-preview/");
  const robots = preview ? "noindex, nofollow" : "index, follow, max-image-preview:large";
  const tags = [`<meta name="robots" content="${robots}" />`];
  if (page === "index.html") tags.push(`<script type="application/ld+json">${scriptJSON(structuredData(site))}</script>`);
  return tags.join("\n    ");
}

// A standard XML sitemap (sitemaps.org 0.9). Each deploy is a new build, so
// the build date is an honest lastmod for every page.
export function sitemap(site, date = new Date()) {
  const day = date.toISOString().slice(0, 10);
  const urls = pages.map(
    (p) => `  <url>\n    <loc>${new URL(p.path, site.url).href.replace(/&/g, "&amp;")}</loc>\n    <lastmod>${day}</lastmod>\n  </url>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

// robots.txt counts only at the domain root, which the site owns on its own domain.
// PR previews stay out of search (they also carry noindex).
export function robots(site) {
  return `User-agent: *\nDisallow: ${new URL("pr-preview/", site.url).pathname}\n\nSitemap: ${new URL("sitemap.xml", site.url).href}\n`;
}

export function seoPlugin(env = process.env) {
  const site = siteConfig(env);
  let base = "/";
  return {
    name: "sector-seo",
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        const page = ctx.path.replace(/^\//, "");
        return fillTemplate(html, site).replace("<!--seo:head-->", headTags(site, base, page));
      },
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemap(site) });
      // A preview build lives under /pr-preview/, never the root, so only the site build writes robots.txt.
      if (!base.includes("/pr-preview/")) this.emitFile({ type: "asset", fileName: "robots.txt", source: robots(site) });
    },
  };
}
