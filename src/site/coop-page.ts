// The co-op page: raise a squad or join one, on a page of its own. The four
// places of a squad lead it, the way the muster shows them before a battle.
import { flashWarningHTML } from "../flash-warning";
import { publicAsset } from "../public-assets";
import { isSquadRoom, listedCount, newSquadRoom, squadCode } from "../coop/squads";
import { squadInvite } from "../visit";
import { armyName, classMatters, coopSize, forces, sideIn, fieldById, fields, kitNames, modeOf, squadPlaces } from "./catalogue";
import { difficultyTiles, fieldRail, kitScreen, modeTiles, sideTiles, step } from "./controls";
import { escapeHTML, html, type Page, Stops } from "./dom";
import { filmReel } from "./film";
import { coverCard } from "./card";
import { squadQuery } from "./launch";
import { coopEndpoint, squadRowHTML, type Front } from "./online";
import { missionsTeaser } from "./missions-page";
import type { Site } from "./site";

const deeds: { clip: string; title: string; text: string }[] = [
  {
    clip: "wounded",
    title: "Save each other",
    text: "A friend is down? Bandage them, or drag them to safety first.",
  },
  {
    clip: "sidecar",
    title: "One drives, one shoots",
    text: "At Sawmill Valley, drive the motorcycle while a friend fires from the sidecar.",
  },
  {
    clip: "zerohour",
    title: "Attack together",
    text: "Mark enemies for each other. Whistle to call your friends to you.",
  },
];

const questions: [string, string][] = [
  ["Do we need accounts?", "No. Send the link and your friend is in."],
  ["What if there are only two of us?", "That's fine. So is one. Bots fill the rest, and friends can join late."],
  ["What if someone's connection drops?", "A bot takes over until they come back."],
  ["Can we fight each other?", "Yes. In the lobby, the leader can put players 2 and 4 on the other side."],
  ["What do we play next?", "The leader picks the next map. Everyone moves there together."],
];

function hero(site: Site, stops: Stops, invite: string | undefined) {
  const box = html(`<section class="s-hero coop-hero">
    <div class="hero-words">
      <div class="eyebrow">Co-op · up to 4 players</div>
      <h1>${invite ? "Your friend is waiting" : "Play with friends"}</h1>
      <p class="hero-pitch">${invite ? "Press Join." : "Play with up to 3 friends. Make a squad, send the link, play."}</p>
      <div class="hero-go">${invite ? `<button type="button" class="s-button deploy gold" id="join-invite"><b>Join</b><small data-invite>Squad ${escapeHTML(squadCode(invite) ?? "")}</small></button><a class="s-text" href="#raise">Make your own squad instead</a>` : `<a class="s-button deploy gold" href="#raise"><b>Make a squad</b><small>get a link to send</small></a><a class="s-text" href="#missions">Co-op missions</a><a class="s-text" href="#squads" data-count>See open squads</a>`}</div>
      ${flashWarningHTML}
    </div>
    <ol class="muster-places" aria-label="The four places in a squad">
      ${["You", "Friend", "Friend", "Friend"].map((who, i) => `<li class="${i ? "open" : "held"}"><i aria-hidden="true">${["I", "II", "III", "IV"][i]}</i><b>${who}</b><small ${i ? "" : "data-own-kit"}>${i ? "Waiting for your link" : ""}</small></li>`).join("")}
    </ol>
  </section>`);
  box.prepend(filmReel(["charge", "wounded", "sidecar", "zerohour", "spring"], stops));
  const kit = box.querySelector("[data-own-kit]")!;
  const say = () => {
    const c = site.choices.now;
    kit.textContent = classMatters(c.field, c.mode, false) ? kitNames[c.kit].name : "";
  };
  say();
  stops.add(site.choices.listen(say));
  return box;
}

/** An invite's squad: where it is fighting, from the room itself, and the way in. */
function followInvite(site: Site, box: HTMLElement, room: string, stops: Stops) {
  const note = box.querySelector("[data-invite]")!;
  let gone = false;
  stops.add(() => (gone = true));
  const asked = site.online.setupOf(room).then((setup) => {
    if (!setup || gone) return setup;
    site.choices.set({ field: setup.field.id, side: setup.side, mode: setup.mode });
    note.textContent = `${setup.field.name} · ${modeOf(setup.field, setup.mode).mission ? modeOf(setup.field, setup.mode).name : armyName(setup.field, setup.side)}`;
    return setup;
  });
  const join = box.querySelector<HTMLButtonElement>("#join-invite")!;
  join.onclick = async () => {
    join.disabled = true;
    const { field, side, mode } = site.choices.now,
      setup = (await asked) ?? { field, side, mode };
    site.play(squadQuery({ room, ...setup }, site.params), coverCard("Joining your squad at", setup.field, setup.mode, setup.side));
  };
}

function raiseCard(site: Site, stops: Stops) {
  const { choices } = site;
  const box = html(`<section class="s-section raise" id="raise" aria-labelledby="raise-title">
    <div class="landing-section-head"><div class="eyebrow">MAKE A SQUAD</div><h2 id="raise-title">Pick a map</h2><p>Then press Make squad. You get a link to send.</p></div>
    <div class="raise-fields"></div>
    <div class="solo-setup raise-setup"></div>
    <div class="solo-kit"></div>
    <div class="deploy-strip gold"><div class="strip-what"><b data-strip="field"></b><span data-strip="how"></span></div>
      <label class="switch"><input type="checkbox" id="squad-listed"><span class="switch-track" aria-hidden="true"></span><span><b>Let anyone join</b><small>Not only people with the link</small></span></label>
      <button type="button" class="s-button deploy gold" id="raise-squad">Make squad</button></div>
  </section>`);
  box.querySelector(".raise-fields")!.append(fieldRail(choices, stops, "coop-field"));
  box
    .querySelector(".raise-setup")!
    .append(
      step("Game mode", modeTiles(choices, stops, "coop-mode")),
      step("Your side", sideTiles(choices, stops, "coop-side")),
      step("Bots", difficultyTiles(choices, stops, "coop-difficulty")),
    );
  box.querySelector(".solo-kit")!.append(kitScreen(choices, stops, false));
  const listed = box.querySelector<HTMLInputElement>("#squad-listed")!;
  listed.onchange = () => choices.set({ open: listed.checked });
  const say = () => {
    const c = choices.now;
    listed.checked = c.open;
    box.querySelector('[data-strip="field"]')!.textContent = c.field.name;
    box.querySelector('[data-strip="how"]')!.textContent =
      `${modeOf(c.field, c.mode).name} · ${armyName(c.field, sideIn(c.field, c.mode, c.side))} · ${forces(modeOf(c.field, c.mode), coopSize(c.field, c.mode))}`;
  };
  say();
  stops.add(choices.listen(say));
  const go = box.querySelector<HTMLButtonElement>("#raise-squad")!;
  go.onclick = () => {
    const c = choices.now;
    site.play(
      squadQuery(
        { room: newSquadRoom(), field: c.field, side: sideIn(c.field, c.mode, c.side), mode: c.mode, difficulty: c.difficulty },
        site.params,
      ),
      coverCard("Making your squad at", c.field, c.mode, c.side, coopSize(c.field, c.mode)),
    );
  };
  return box;
}

function openSquads(site: Site, stops: Stops, count: HTMLElement | null) {
  const box = html(`<section class="s-section" id="squads" aria-labelledby="squads-title">
    <div class="landing-section-head"><div class="eyebrow">OPEN SQUADS</div><h2 id="squads-title">Join a squad</h2><p>You start playing right away.</p></div>
    <ul class="live-list"></ul><p class="live-empty" role="status">Looking for open squads…</p></section>`);
  const list = box.querySelector(".live-list")!,
    empty = box.querySelector<HTMLElement>(".live-empty")!;
  let front: Front | undefined;
  stops.add(
    site.online.watch((now) => {
      front = now;
      list.innerHTML = now.squads.map((s) => squadRowHTML(s, now.pings.get(s.room))).join("");
      empty.hidden = !!list.childElementCount;
      empty.textContent =
        now.state === "looking"
          ? site.online.allowed
            ? "Looking for open squads…"
            : "The live list isn't shown here."
          : now.state === "unreachable"
            ? "The list isn't loading: online play may be full for today. You can still play solo."
            : "No open squads right now. Make one above and turn on “Let anyone join”.";
      if (count && now.state === "live")
        count.textContent = now.squads.length ? `Join one of ${listedCount(now.squads.length)} open squads` : "See open squads";
    }),
  );
  list.addEventListener("click", async (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("[data-join-squad]"),
      room = button?.dataset.joinSquad,
      squad = front?.squads.find((s) => s.room === room),
      field = fieldById(squad?.map);
    if (!button || !squad || !field || !isSquadRoom(squad.room)) return;
    button.disabled = true;
    button.textContent = "Joining…";
    const setup = (await site.online.setupOf(squad.room)) ?? { field, side: squad.side, mode: "default" as const };
    if (box.isConnected)
      site.play(
        squadQuery({ room: squad.room, ...setup }, site.params),
        coverCard("Joining a squad at", setup.field, setup.mode, setup.side),
      );
  });
  return box;
}

const story = () =>
  html(`<section class="s-section" aria-labelledby="deeds-title"><div class="landing-section-head"><div class="eyebrow">WHAT YOU CAN DO</div><h2 id="deeds-title">Better together</h2></div>
    <div class="deeds">${deeds.map((d) => `<article class="deed"><video muted playsinline loop preload="none" poster="${publicAsset(`clips/${d.clip}.jpg`)}" data-src="${publicAsset(`clips/${d.clip}.mp4`)}"></video><h3>${d.title}</h3><p>${d.text}</p></article>`).join("")}</div></section>`);

/** Clips in a row: each plays while it is on screen. */
export function playInView(root: ParentNode, stops: Stops) {
  const watch = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const video = target as HTMLVideoElement;
        if (!isIntersecting) video.pause();
        else {
          if (!video.src) video.src = video.dataset.src!;
          void video.play().catch(() => {});
        }
      }
    },
    { threshold: 0.3 },
  );
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
    for (const video of Array.from(root.querySelectorAll("video[data-src]"))) watch.observe(video);
  stops.add(() => watch.disconnect());
}

export const faqHTML = (title: string, items: [string, string][]) =>
  `<section class="s-section faq" aria-label="${escapeHTML(title)}"><div class="landing-section-head"><h2>${escapeHTML(title)}</h2></div><div class="faq-list">${items.map(([q, a]) => `<details><summary>${escapeHTML(q)}</summary><p>${escapeHTML(a)}</p></details>`).join("")}</div></section>`;

export function coopPage(site: Site): Page {
  const stops = new Stops(),
    invite = squadInvite(site.params);
  const element = html(`<div class="s-page coop"></div>`);
  const top = hero(site, stops, invite);
  if (invite) followInvite(site, top, invite, stops);
  element.append(top, missionsTeaser());
  if (coopEndpoint()) {
    const squads = openSquads(site, stops, top.querySelector("[data-count]"));
    element.append(raiseCard(site, stops), squads);
  } else
    element.append(
      html(
        `<section class="s-section" id="raise"><p class="live-empty">This build has no co-op server, so you can't make a squad here.</p></section>`,
      ),
    );
  const deedsSection = story();
  element.append(
    deedsSection,
    html(`<section class="s-section muster-steps" aria-labelledby="steps-title"><div class="landing-section-head"><div class="eyebrow">HOW IT WORKS</div><h2 id="steps-title">Playing in a minute</h2></div>
      <ol class="steps"><li><b>Make a squad</b><p>Pick one of ${fields.length} maps and press Make squad.</p></li><li><b>Send the link</b><p>Up to ${squadPlaces - 1} friends can join. No accounts, no downloads.</p></li><li><b>Press Ready</b><p>Pick your class and go. Friends can join late.</p></li></ol></section>`),
    html(faqHTML("Questions", questions)),
  );
  playInView(deedsSection, stops);
  return { element, stop: () => stops.run() };
}
