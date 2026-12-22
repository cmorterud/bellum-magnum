// The co-op page: raise a squad or join one, on a page of its own. The four
// places of a squad lead it, the way the muster shows them before a battle.
import { publicAsset } from "../public-assets";
import { isSquadRoom, newSquadRoom, squadCode } from "../coop/squads";
import { squadInvite } from "../visit";
import { armyName, coopSize, forces, sideIn, fieldById, fields, kitNames, modeOf, squadPlaces } from "./catalogue";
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
    title: "Bring each other home",
    text: "A friend who goes down can be bandaged, or dragged into cover first. Nobody has to bleed out in a shell hole alone.",
  },
  {
    clip: "sidecar",
    title: "Drive, and man the gun",
    text: "One of you takes the motorcycle at Sawmill Valley while another works the machine gun in the sidecar.",
  },
  {
    clip: "zerohour",
    title: "Go over together",
    text: "Mark targets for each other, hold on to a flag shoulder to shoulder, and call “On me” with a whistle when it is time to move.",
  },
];

const questions: [string, string][] = [
  ["Does everyone need an account?", "No. Send the link, and your friend is in your squad as soon as their browser has loaded the battle."],
  [
    "What if there are only two of us?",
    "That is fine, and so is one. Bots fill every other place in both armies, and a friend who arrives late takes over a bot's place mid-battle.",
  ],
  [
    "What if someone's connection drops?",
    "Their soldier is handed to a bot, and their place in the squad is held for them to come back to.",
  ],
  [
    "Can we fight each other?",
    "Yes. In the squad's muster, before the battle, the leader can split the squad so Players 2 and 4 take the other side. For strangers on both sides, use PvP.",
  ],
  [
    "What does the squad play next?",
    "After each battle the leader picks the next battlefield and the whole squad moves there together, with the same link.",
  ],
];

function hero(site: Site, stops: Stops, invite: string | undefined) {
  const box = html(`<section class="s-hero coop-hero">
    <div class="hero-words">
      <div class="eyebrow">Co-op · up to four players</div>
      <h1>${invite ? "You are wanted at the front" : "Fight beside your friends"}</h1>
      <p class="hero-pitch">${invite ? "A friend is holding a place for you in their squad. Pick your kit and join them." : "Raise a squad, send the link, and go over the top together. Up to four of you on one side, with bots filling every other place in both armies."}</p>
      <div class="hero-go">${invite ? `<button type="button" class="s-button deploy gold" id="join-invite"><b>Join the squad</b><small data-invite>Squad ${escapeHTML(squadCode(invite) ?? "")}</small></button><a class="s-text" href="#raise">Raise one of your own instead</a>` : `<a class="s-button deploy gold" href="#raise"><b>Raise a squad</b><small>and invite up to three friends</small></a><a class="s-text" href="#missions">Co-op missions</a><a class="s-text" href="#squads" data-count>See open squads</a>`}</div>
    </div>
    <ol class="muster-places" aria-label="The four places in a squad">
      ${["You", "Friend", "Friend", "Friend"].map((who, i) => `<li class="${i ? "open" : "held"}"><i aria-hidden="true">${["I", "II", "III", "IV"][i]}</i><b>${who}</b><small ${i ? "" : "data-own-kit"}>${i ? "Waiting for your link" : ""}</small></li>`).join("")}
    </ol>
  </section>`);
  box.prepend(filmReel(["wounded", "sidecar", "zerohour", "spring"], stops));
  const kit = box.querySelector("[data-own-kit]")!;
  const say = () => (kit.textContent = kitNames[site.choices.now.kit].name);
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
    <div class="landing-section-head"><div class="eyebrow">RAISE A SQUAD</div><h2 id="raise-title">Where are you taking them?</h2><p>You lead: the battlefield, the side and how hard the bots fight are yours to pick. You get the invite link the moment your squad forms.</p></div>
    <div class="raise-fields"></div>
    <div class="solo-setup raise-setup"></div>
    <div class="solo-kit"></div>
    <div class="deploy-strip gold"><div class="strip-what"><b data-strip="field"></b><span data-strip="how"></span></div>
      <label class="switch"><input type="checkbox" id="squad-listed"><span class="switch-track" aria-hidden="true"></span><span><b>Open squad</b><small>Listed below, so anyone can fill a place</small></span></label>
      <button type="button" class="s-button deploy gold" id="raise-squad">Raise squad</button></div>
  </section>`);
  box.querySelector(".raise-fields")!.append(fieldRail(choices, stops, "coop-field"));
  box
    .querySelector(".raise-setup")!
    .append(
      step("Battle", modeTiles(choices, stops, "coop-mode")),
      step("Your side", sideTiles(choices, stops, "coop-side")),
      step("Bots", difficultyTiles(choices, stops, "coop-difficulty")),
    );
  box.querySelector(".solo-kit")!.append(kitScreen(choices, stops));
  const listed = box.querySelector<HTMLInputElement>("#squad-listed")!;
  listed.onchange = () => choices.set({ open: listed.checked });
  const say = () => {
    const c = choices.now;
    listed.checked = c.open;
    box.querySelector('[data-strip="field"]')!.textContent = c.field.name;
    box.querySelector('[data-strip="how"]')!.textContent =
      `${modeOf(c.field, c.mode).name} · ${armyName(c.field, sideIn(c.field, c.mode, c.side))} · ${forces(modeOf(c.field, c.mode), coopSize(c.field))}`;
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
      coverCard("Raising your squad at", c.field, c.mode, c.side, coopSize(c.field)),
    );
  };
  return box;
}

function openSquads(site: Site, stops: Stops, count: HTMLElement | null) {
  const box = html(`<section class="s-section" id="squads" aria-labelledby="squads-title">
    <div class="landing-section-head"><div class="eyebrow">OPEN SQUADS</div><h2 id="squads-title">Fill a place</h2><p>These squads have room for one more. Join and you fight on their side at once, even if the battle has begun.</p></div>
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
            ? "The squad list can't be reached right now. You can still raise a squad and send its link."
            : "Nobody is waiting for a squadmate right now. Raise an open squad above and it shows here for others to join.";
      if (count && now.state === "live")
        count.textContent = now.squads.length ? `Join one of ${now.squads.length} open squads` : "See open squads";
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
  html(`<section class="s-section" aria-labelledby="deeds-title"><div class="landing-section-head"><div class="eyebrow">WHAT A SQUAD DOES</div><h2 id="deeds-title">Better with someone you trust</h2></div>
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
        `<section class="s-section" id="raise"><p class="live-empty">This build has no co-op server, so squads can't be raised here.</p></section>`,
      ),
    );
  const deedsSection = story();
  element.append(
    deedsSection,
    html(`<section class="s-section muster-steps" aria-labelledby="steps-title"><div class="landing-section-head"><div class="eyebrow">HOW IT WORKS</div><h2 id="steps-title">From link to trench in a minute</h2></div>
      <ol class="steps"><li><b>Raise</b><p>Pick one of ${fields.length} battlefields and press Raise squad. The battlefield loads and your squad musters.</p></li><li><b>Invite</b><p>Copy the link from the muster and send it to up to ${squadPlaces - 1} friends. No accounts, no downloads.</p></li><li><b>Ready</b><p>Everyone picks a kit and presses Ready. Friends who are late can drop in while the battle is on.</p></li></ol></section>`),
    html(faqHTML("Good to know", questions)),
  );
  playInView(deedsSection, stops);
  return { element, stop: () => stops.run() };
}
