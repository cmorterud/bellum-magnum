// The page carries a plain "about" article (index.html) that search engines and
// link readers see without running the game. Once the game starts it is taken
// out of the page and the landing briefing shows it, folded, as its last section,
// so the words people read and the words search engines index stay the same.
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
  about = { title, body };
  return about;
}

// The heading went in as text: it goes back as text.
const escapeHTML = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function aboutGameHTML(doc: Document = document) {
  const { title, body } = takeAboutGame(doc);
  return body ? `<details class="about-game"><summary><h2>${escapeHTML(title)}</h2></summary>${body}</details>` : "";
}
