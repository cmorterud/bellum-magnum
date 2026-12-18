// "Despatches from the front": the latest release stamps on the landing page,
// each with its date and what changed. The build reads them once
// (tools/despatches.mjs); a build without them shows no section.

export interface Despatch {
  tag: string;
  /** YYYY-MM-DD, the day it went live. */
  date: string;
  url: string;
  changes: { title: string; pr: number; url: string }[];
}

export const builtDespatches = (): Despatch[] =>
  typeof __DESPATCHES__ !== "undefined" && Array.isArray(__DESPATCHES__) ? __DESPATCHES__ : [];

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "Today", "Yesterday", or "7 December 2026". */
export function despatchDay(date: string, now = new Date()) {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return date;
  const day = Date.UTC(y, m - 1, d),
    today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const ago = Math.round((today - day) / 864e5);
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  return `${d} ${months[m - 1]} ${y}`;
}

/** The section's cards, built as DOM so release titles stay text. */
export function despatchCards(despatches: Despatch[], now = new Date()) {
  const list = document.createElement("div");
  list.className = "despatches";
  despatches.forEach((d, i) => {
    const card = document.createElement("article");
    card.className = "despatch";
    card.style.setProperty("--tilt", `${[-1.2, 0.8, -0.4][i % 3]}deg`);
    const stamp = document.createElement("div");
    stamp.className = "despatch-stamp";
    stamp.setAttribute("aria-hidden", "true");
    stamp.textContent = d.tag;
    const when = document.createElement("div");
    when.className = "eyebrow";
    when.textContent = `${i === 0 ? "LATEST" : "DESPATCH"} · ${despatchDay(d.date, now).toUpperCase()}`;
    const title = document.createElement("h3");
    title.textContent = d.changes[0]?.title ?? d.tag;
    card.append(stamp, when, title);
    if (d.changes.length > 1) {
      const more = document.createElement("ul");
      more.className = "despatch-more";
      for (const change of d.changes.slice(1, 3)) {
        const li = document.createElement("li");
        li.textContent = change.title;
        more.append(li);
      }
      card.append(more);
    }
    const link = document.createElement("a");
    link.className = "despatch-go";
    link.href = d.url;
    link.rel = "noopener";
    link.textContent = `Release ${d.tag} →`;
    card.append(link);
    list.append(card);
  });
  return list;
}
