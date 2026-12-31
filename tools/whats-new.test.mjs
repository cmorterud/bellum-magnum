import test from "node:test";
import assert from "node:assert/strict";
import { lineFrom, plainLines, readWhatsNew } from "./whats-new.mjs";

test("every line written so far can be shown, the newest first", () => {
  const lines = readWhatsNew();
  assert.ok(lines.length);
  assert.deepEqual(
    lines.map((l) => l.date),
    lines.map((l) => l.date).sort((a, b) => b.localeCompare(a)),
  );
});

test("a line says when, what, and whether a player asked", () => {
  const name = "2026-12-30-1556-artillery-smoke.txt";
  assert.deepEqual(lineFrom(name, "Smoke clears sooner.\n"), { date: "2026-12-30", text: "Smoke clears sooner." });
  // Where they asked stays in the repository.
  assert.deepEqual(lineFrom(name, "Smoke clears sooner.\nAsked by a player: playtest, 25 December\n"), {
    date: "2026-12-30",
    text: "Smoke clears sooner.",
    asked: true,
  });
});

test("a line the page can't show stops the build", () => {
  const good = "2026-12-30-1556-smoke.txt";
  assert.throws(() => lineFrom("smoke.txt", "Smoke clears sooner."), /name it/);
  assert.throws(() => lineFrom("2026-02-30-1556-smoke.txt", "Smoke clears sooner."), /name it/);
  assert.throws(() => lineFrom(good, ""), /one line/);
  assert.throws(() => lineFrom(good, `${"long ".repeat(40)}.`), /one line/);
  assert.throws(() => lineFrom(good, "Smoke clears sooner"), /full stop/);
  assert.throws(() => lineFrom(good, "Smoke clears sooner.\nAsked by a player:"), /second line/);
  assert.throws(() => lineFrom(good, "Smoke clears sooner.\nAnd mud."), /second line/);
});

test("readers without scripts get the same lines", () => {
  const text = plainLines([
    { date: "2026-12-30", text: "Smoke & mud." },
    { date: "2026-12-30", text: "Rain." },
    { date: "2026-12-29", text: "Wind." },
  ]);
  assert.equal(text.match(/<h2>/g).length, 2);
  assert.match(text, /<li>Smoke &amp; mud\.<\/li>/);
});
