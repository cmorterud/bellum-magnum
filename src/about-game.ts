// The page carries a plain "about" article (index.html) that search engines and
// link readers see without running the game. The website takes it out of the
// page and shows it as its last section (src/site/home.ts), so the words people
// read and the words search engines index stay the same.
let about: { title: string; body: string } | undefined;

export function takeAboutGame(doc: Document = document) {
  if (about) return about;
  const article = doc.getElementById("about-game");
  const heading = article?.querySelector("h1");
  const title = heading?.textContent?.trim() ?? "";
  heading?.remove();
  // One level down: the briefing already has its own h1.
  const body = (article?.innerHTML ?? "").trim().replace(/<(\/?)h2\b/g, "<$1h3");
  article?.remove();
  const taken = { title, body };
  // A page without the article (co-op, PvP) leaves it to be fetched later.
  if (body) about = taken;
  return taken;
}
