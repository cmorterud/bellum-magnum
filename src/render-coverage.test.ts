import { expect, it } from "vitest";
import timings from "../tools/render-timings.json";
import { fastEntries, fastGroupCount, renderGroups } from "../tools/render-groups.mjs";
import { reviewViews } from "../tools/review-views.mjs";
import { battlefields } from "./battlefields";

type Matrix = { include: { maps: string }[] };
// The entries are tools/render-timings.json's keys: `<map>` (both scenarios
// and every detail viewpoint in one job), `<map>:overview` / `<map>:ground`
// (one scenario, so a long map's halves run in parallel jobs), and
// `<map>:views` or `<map>:views-K-of-N` (the ground view's detail viewpoints,
// which `<map>:ground` leaves out). CI splits them into jobs by measured time.
const entries = Object.keys(timings);
const ids = battlefields.map((map) => map.id);

/** Each map's scenarios and viewpoints, as the listed entries render them. */
function rendered(list: string[]) {
  return list
    .flatMap((entry) => {
      const [map, part] = entry.split(":");
      const views = reviewViews[map] ?? [];
      if (!part) return [`${map}:overview`, `${map}:ground`, ...views.map((view) => `${map}@${view}`)];
      const share = part.match(/^views(?:-(\d)-of-(\d))?$/);
      if (!share) return [entry];
      const [k, n] = share[1] ? [Number(share[1]), Number(share[2])] : [1, 1];
      return views.filter((_, i) => i % n === k - 1).map((view) => `${map}@${view}`);
    })
    .sort();
}
const expected = ids.flatMap((id) => [`${id}:overview`, `${id}:ground`, ...(reviewViews[id] ?? []).map((view) => `${id}@${view}`)]).sort();

it("renders both scenarios and every detail viewpoint of every battlefield exactly once", () => {
  expect(rendered(entries)).toEqual(expected);
});

it("splits a map's viewpoints into whole shares only (views, or views-1-of-N to views-N-of-N)", () => {
  for (const entry of entries.filter((entry) => entry.includes(":views-"))) {
    const [, k, n] = entry.match(/:views-(\d)-of-(\d)$/)!;
    const map = entry.split(":")[0];
    for (let i = 1; i <= Number(n); i++) expect(entries).toContain(`${map}:views-${i}-of-${n}`);
    expect(Number(k)).toBeLessThanOrEqual(Number(n));
  }
});

it("keeps the combat and Armory checks' map in one job, where its overview opens the briefing", () => {
  expect(entries.filter((entry) => entry.startsWith("railhead"))).toEqual(["railhead"]);
});

it("schedules every entry in exactly one render job, whatever the measured times", () => {
  const skewed = Object.fromEntries(entries.map((entry, i) => [entry, (i * 37) % 11]));
  for (const measured of [{}, skewed]) {
    const matrix: Matrix = renderGroups(timings, measured);
    expect(rendered(matrix.include.flatMap((group) => group.maps.split(/\s+/)))).toEqual(expected);
  }
});

it("runs both scenarios of every battlefield in a PR's fast checks, without the detail viewpoints' pictures", () => {
  const fast: Matrix = renderGroups(fastEntries(timings), {}, fastGroupCount);
  expect(fast.include).toHaveLength(fastGroupCount);
  const scenarios = rendered(fast.include.flatMap((group) => group.maps.split(/\s+/))).filter((entry) => !entry.includes("@"));
  expect(scenarios).toEqual(ids.flatMap((id) => [`${id}:overview`, `${id}:ground`]).sort());
});
