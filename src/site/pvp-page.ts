// The PvP page: public battles with players on both sides. Its title is the
// field itself, your side in blue and theirs in red, with no man's land between.
import { rankNames } from "../career";
import { unanswered } from "../coop/squads";
import { touchVisit } from "../device-gate";
import { lightBattle } from "../light-battle";
import type { Loadout } from "../loadouts";
import { flashWarningHTML } from "../flash-warning";
import { publicAsset } from "../public-assets";
import { saveKeys, saveStore } from "../save-store";
import {
  armyName,
  type Field,
  fieldById,
  fieldInfo,
  fieldPreview,
  forces,
  kitNames,
  lightSize,
  publicRotation,
  publicSeats,
} from "./catalogue";
import { kitChips, step } from "./controls";
import { faqHTML, playInView } from "./coop-page";
import { escapeHTML, html, type Page, Stops } from "./dom";
import { coverCard } from "./card";
import { squadQuery } from "./launch";
import { battleRowHTML, company, playersNow, type Front } from "./online";
import { sitePath } from "../visit";
import type { Site } from "./site";

const kits = (
  ["rifleman", "assault", "marksman", "support", "medic", "sapper", "emplacement", "mortar", "antiTank", "spy"] as Loadout[]
).map((id) => ({
  id,
  ...kitNames[id],
}));

const rules: { clip: string; title: string; text: string }[] = [
  {
    clip: "gameplay",
    title: "Join any time",
    text: "No waiting. You replace a bot, and leave when you like.",
  },
  {
    clip: "flares",
    title: "Play in a squad of 4",
    text: "Mark an enemy and your whole side sees them. Stay close and save each other.",
  },
  {
    clip: "tanks",
    title: "Earn your rank",
    text: "Every battle counts. Ten ranks, each with something new to wear.",
  },
];
const questions: [string, string][] = [
  ["What if few people are playing?", "Bots fill the empty places, so battles are always full."],
  ["Can I bring friends?", "Pick the same battle from the list. To be sure you're on the same side, play co-op."],
  ["What happens after a battle?", "After a short break, everyone moves to the next map."],
  ["What about cheaters?", "The server decides every hit. You can report a player from the pause page, or vote them out."],
  ["Do I need an account?", "No. Your rank is saved in this browser."],
];

/** Into a public battle; a basic computer is offered the light one first, until he has chosen to go online all the same. */
async function join(site: Site, room: string, field: Field) {
  const go = () =>
      site.play(squadQuery({ room, field, side: "blue", mode: "default" }, site.params), coverCard("Joining the battle at", field)),
    small = fieldById(lightBattle.map)!;
  // A phone hears that it needs a computer instead.
  if (!site.choices.now.light || touchVisit.notice || field === small || saveStore.get(saveKeys.onlineAnyway)) return go();
  const offer = await import("./light-offer").catch(() => undefined);
  if (!offer) return go();
  offer.offerLight(
    {
      title: "Online battles are big",
      text: "They may run slowly on this computer. A small battle against bots runs much better.",
      light: "Play a small battle",
      small: `${small.name} · ${forces(small.modes[0], lightSize(small))}`,
      anyway: "Play online anyway",
    },
    () => {
      site.choices.set({ field: small.id });
      site.deploy();
    },
    () => {
      saveStore.set(saveKeys.onlineAnyway, "1");
      go();
    },
  );
}

function hero(site: Site, stops: Stops) {
  const box = html(`<section class="s-hero pvp-hero">
    <div class="lines" aria-hidden="true"><div class="line ours"><video muted playsinline loop preload="none" poster="${publicAsset("clips/zerohour.jpg")}" data-src="${publicAsset("clips/zerohour.mp4")}"></video></div><div class="line theirs"><video muted playsinline loop preload="none" poster="${publicAsset("clips/gas.jpg")}" data-src="${publicAsset("clips/gas.mp4")}"></video></div><i class="wire"></i></div>
    <div class="hero-words">
      <div class="eyebrow">PvP multiplayer · up to ${publicSeats} players</div>
      <h1><span class="us">Your side.</span> <span class="them">Theirs.</span></h1>
      <p class="hero-pitch">Fight real players. One click and you're in.</p>
      <div class="hero-go"><button type="button" class="s-button deploy" id="quick-match"><b>Quick match</b><small data-now>One click into a battle</small></button><a class="s-text" href="#battles">Or pick a battle</a></div>
      ${flashWarningHTML}
      <p class="hero-quiet" hidden>Nobody is online right now, so you would fight bots until someone joins. <a data-page="home" data-hash="solo" href="${sitePath("home", import.meta.env.BASE_URL)}#solo">Solo runs more smoothly</a></p>
      <p class="hero-say" role="status"></p>
    </div>
  </section>`);
  playInView(box, stops);
  const button = box.querySelector<HTMLButtonElement>("#quick-match")!,
    label = button.querySelector("b")!,
    quiet = box.querySelector<HTMLElement>(".hero-quiet")!,
    say = box.querySelector(".hero-say")!;
  stops.add(
    site.online.watch((front) => (button.querySelector("[data-now]")!.textContent = playersNow(front, "Bots fill the empty places"))),
  );
  stops.add(
    site.online.watch((front) => {
      quiet.hidden = front.state !== "live" || company(front).people > 0;
    }),
  );
  if (!site.online.endpoint) {
    button.disabled = true;
    say.textContent = "This build has no multiplayer server.";
  }
  button.onclick = async () => {
    button.disabled = true;
    label.textContent = "Finding a battle…";
    say.textContent = "";
    try {
      const { room, field } = await site.online.quickMatch();
      if (!box.isConnected) return;
      await join(site, room, field);
    } catch {
      say.textContent = unanswered.match;
    }
    label.textContent = "Quick match";
    button.disabled = false;
  };
  return box;
}

function battles(site: Site, stops: Stops) {
  const box = html(`<section class="s-section" id="battles" aria-labelledby="battles-title">
    <div class="landing-section-head"><div class="eyebrow">BATTLES NOW</div><h2 id="battles-title">Pick a battle</h2><p>Battles happening now. Pick one to join.</p></div>
    <ul class="live-list"></ul><p class="live-empty" role="status">Looking for battles…</p></section>`);
  const list = box.querySelector(".live-list")!,
    empty = box.querySelector<HTMLElement>(".live-empty")!;
  let front: Front | undefined;
  stops.add(
    site.online.watch((now) => {
      front = now;
      list.innerHTML = now.battles.map((b) => battleRowHTML(b, Date.now() + now.skew, now.pings.get(b.room))).join("");
      empty.hidden = !!list.childElementCount;
      empty.textContent =
        now.state === "looking"
          ? site.online.allowed
            ? "Looking for battles…"
            : "The live list isn't shown here."
          : now.state === "unreachable"
            ? "The list isn't loading: online play may be full for today. You can still play solo."
            : "No battles right now. Press Quick match to start one.";
    }),
  );
  list.addEventListener("click", (e) => {
    const room = (e.target as Element).closest<HTMLElement>("[data-join-battle]")?.dataset.joinBattle,
      battle = front?.battles.find((b) => b.room === room),
      field = fieldById(battle?.map);
    if (!battle || !field) return;
    void join(site, battle.room, field);
  });
  return box;
}

function rotation() {
  const stops = publicRotation.map((id, i) => {
    const field = fieldById(id)!;
    return `<li><img src="${fieldPreview(field)}" alt="" width="320" height="180" loading="lazy" decoding="async"><span>${i + 1}</span><b>${escapeHTML(field.name)}</b><small>${escapeHTML(fieldInfo(field).setting)}</small><small class="versus"><em class="us">${escapeHTML(armyName(field, "blue"))}</em> v <em class="them">${escapeHTML(armyName(field, "red"))}</em></small></li>`;
  });
  return html(
    `<section class="s-section" aria-labelledby="rotation-title"><div class="landing-section-head"><div class="eyebrow">NEXT MAP</div><h2 id="rotation-title">What comes next</h2><p>After each battle, everyone moves to the next map.</p></div><ol class="rotation">${stops.join("")}</ol></section>`,
  );
}

export function pvpPage(site: Site): Page {
  const stops = new Stops();
  const element = html(`<div class="s-page pvp"></div>`);
  const kit = html(
    `<section class="s-section pvp-kit" aria-labelledby="pvp-kit-title"><div class="landing-section-head"><div class="eyebrow">BEFORE YOU GO</div><h2 id="pvp-kit-title">Pick your class</h2><p>You can change it any time you die.</p></div></section>`,
  );
  kit.append(step("Your class", kitChips(site.choices, stops, kits)));
  const how =
    html(`<section class="s-section" aria-labelledby="pvp-how-title"><div class="landing-section-head"><div class="eyebrow">HOW IT WORKS</div><h2 id="pvp-how-title">No waiting</h2></div>
    <div class="deeds">${rules.map((r) => `<article class="deed"><video muted playsinline loop preload="none" poster="${publicAsset(`clips/${r.clip}.jpg`)}" data-src="${publicAsset(`clips/${r.clip}.mp4`)}"></video><h3>${r.title}</h3><p>${r.text}</p></article>`).join("")}</div>
    <ol class="ranks" aria-label="Ranks">${rankNames.map((name) => `<li>${escapeHTML(name)}</li>`).join("")}</ol></section>`);
  playInView(how, stops);
  element.append(hero(site, stops), battles(site, stops), kit, how, rotation(), html(faqHTML("Questions", questions)));
  return { element, stop: () => stops.run() };
}
