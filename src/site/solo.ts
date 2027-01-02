// The war room: everything a solo battle needs, on one screen. The map of the
// fronts or the rail of pictures picks the battlefield; battle, side, size,
// conditions and kit follow it in place, and the bar at the foot deploys.
import { mountFrontsMap } from "../fronts-map";
import { armyName, classMatters, fields, forces, kitNames, modeOf, roleOf, sideIn } from "./catalogue";
import { conditionSwitches, difficultyTiles, fieldRail, kitScreen, modeTiles, sideTiles, sizeTiles, step } from "./controls";
import { calmMotion, html, type Stops } from "./dom";
import { frontShown } from "../shared-front";
import type { Site } from "./site";

export function soloSection(site: Site, stops: Stops) {
  const { choices } = site;
  const section = html(`<section class="s-section solo" id="solo" aria-labelledby="solo-title">
    <div class="landing-section-head"><div class="eyebrow">SOLO</div><h2 id="solo-title">Pick a map</h2>
      <p>Pick a map. Press Play. The rest is optional.</p></div>
    <div class="solo-map"></div>
    <div class="solo-setup"></div>
    <div class="solo-kit"></div>
    <div class="deploy-strip"><div class="strip-what"><b data-strip="field"></b><span data-strip="how"></span></div><button type="button" class="s-button deploy" id="solo-deploy">Play</button></div>
  </section>`);
  const fronts = mountFrontsMap(fields, choices.now.field.id, (field) => choices.set({ field }));
  const map = section.querySelector(".solo-map")!;
  map.append(fronts.element, fieldRail(choices, stops));
  const setup = section.querySelector(".solo-setup")!;
  const conditions = step("Bots and conditions", difficultyTiles(choices, stops), conditionSwitches(choices, stops));
  setup.append(
    step("Game mode", modeTiles(choices, stops)),
    step("Your side", sideTiles(choices, stops)),
    step("Size", sizeTiles(choices, stops)),
    conditions,
  );
  section.querySelector(".solo-kit")!.append(kitScreen(choices, stops, true));
  const field = section.querySelector('[data-strip="field"]')!,
    how = section.querySelector('[data-strip="how"]')!;
  const say = () => {
    const c = choices.now;
    field.textContent = c.field.name;
    how.textContent = [
      modeOf(c.field, c.mode).name,
      [armyName(c.field, sideIn(c.field, c.mode, c.side)), roleOf(c.field, c.mode, c.side).toLowerCase()].filter(Boolean).join(" "),
      modeOf(c.field, c.mode).mission ? "alone" : forces(modeOf(c.field, c.mode), c.size),
      classMatters(c.field, c.mode, true) ? kitNames[c.kit].name : "",
    ]
      .filter(Boolean)
      .join(" · ");
  };
  say();
  stops.add(
    choices.listen((changed) => {
      say();
      if (changed.has("field")) fronts.show(choices.now.field.id);
    }),
  );
  section.querySelector<HTMLButtonElement>("#solo-deploy")!.onclick = () => site.deploy();
  const front = frontShown(site.params.toString());
  if (front === "demo" || (front && site.online.allowed))
    void import("./front-view").then((view) => view.showFront(front, site.online.endpoint, section, site, stops)).catch(() => {});
  return section;
}

/** Points the war room at a battlefield named elsewhere on the page. */
export function showInWarRoom(site: Site, field: string) {
  site.choices.set({ field });
  document.getElementById("solo")?.scrollIntoView({ behavior: calmMotion() ? "auto" : "smooth", block: "start" });
}
