// The game's public name and address, shared by the page head (tools/seo-plugin.mjs),
// the sitemap and the link preview images (tools/brand-images.mjs).
// A rebrand needs no code change:
//   BRAND_NAME="Bellum Magnum" SITE_URL=https://bellummagnum.com/ npm run build
// BRAND_URL (the address printed on the preview image) follows SITE_URL unless set.
export function siteConfig(env = process.env) {
  const name = env.BRAND_NAME || "Bellum Magnum";
  const url = new URL(env.SITE_URL || "https://bellummagnum.com/");
  if (url.protocol !== "https:" || url.search || url.hash) throw Error(`SITE_URL must be a plain https address: ${url.href}`);
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  return {
    name,
    url: url.href,
    // What the address bar shows, for the preview image: bellummagnum.com
    displayUrl: env.BRAND_URL || (url.host + url.pathname).replace(/\/$/, ""),
    // Search results show about 60 characters of title and 155 of description.
    title: `${name}: WW1 trench shooter in your browser`,
    description:
      "A free First World War shooter in your browser. Go over the top at Verdun, Ypres and Gallipoli in big battles with artillery, gas, tanks and stretcher bearers.",
    image: new URL("social-preview.png", url).href,
    imageAlt: `${name}: storm troops waiting for zero hour under the barrage, with Verdun, Ypres, Gallipoli and stretcher bearers below`,
    repository: "https://github.com/cmorterud/sector-control",
  };
}
