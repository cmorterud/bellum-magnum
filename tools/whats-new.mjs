// What's new, for players: one small text file a change in whats-new/lines/,
// written in the pull request that makes the change, so a line reaches the
// website in the same release as what it tells of. The build reads them here
// once, for the line by Play, the home page and /whats-new/ (src/whats-new.ts).
// whats-new/README.md says how to write one.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const folder = fileURLToPath(new URL("../whats-new/lines/", import.meta.url));
/** The website carries this many, so the page never grows heavy. */
export const mostLines = 60;
export const longestLine = 110;
const named = /^(\d{4}-\d{2}-\d{2})-([01]\d|2[0-3])[0-5]\d-[a-z0-9]+(?:-[a-z0-9]+)*\.txt$/;

/** One file as a line. Throws on what the page can't show. */
export function lineFrom(name, content) {
  const wrong = (why) => Error(`whats-new/lines/${name}: ${why}`);
  const date = named.exec(name)?.[1];
  if (!date || new Date(`${date}T12:00:00Z`).toJSON()?.slice(0, 10) !== date) throw wrong("name it YYYY-MM-DD-HHMM-a-few-words.txt");
  const [text = "", asked, ...rest] = content.trim().split(/\r?\n/);
  if (!text || text.length > longestLine) throw wrong(`one line of at most ${longestLine} letters`);
  if (!/[.!]$/.test(text)) throw wrong("end the sentence with a full stop");
  if (asked !== undefined && !/^Asked by a player: \S.+/.test(asked))
    throw wrong('a second line can only be "Asked by a player: where they asked"');
  if (rest.length) throw wrong("too many lines");
  return { date, text, ...(asked ? { asked: true } : {}) };
}

/** The newest first. */
export function readWhatsNew(from = folder) {
  return readdirSync(from)
    .sort()
    .reverse()
    .slice(0, mostLines)
    .map((name) => lineFrom(name, readFileSync(join(from, name), "utf8")));
}

const escapeHTML = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** The lines as plain text for readers without scripts, in place of <!--whats-new--> in whats-new/index.html. */
export function plainLines(lines) {
  return [...new Set(lines.map((l) => l.date))]
    .map((date) => {
      const of = lines.filter((l) => l.date === date).map((l) => `<li>${escapeHTML(l.text)}</li>`);
      return `<h2>${date}</h2>\n      <ul>\n        ${of.join("\n        ")}\n      </ul>`;
    })
    .join("\n      ");
}

export const whatsNewPlugin = (lines) => ({
  name: "whats-new",
  transformIndexHtml: { order: "pre", handler: (html) => html.replace("<!--whats-new-->", () => plainLines(lines)) },
});
