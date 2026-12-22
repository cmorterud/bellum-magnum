// The PvP page: public battles with players on both sides. Its title is the
// field itself, your side in blue and theirs in red, with no man's land between.
import { rankNames } from "../career";
import type { Loadout } from "../loadouts";
import { publicAsset } from "../public-assets";
import { armyName, fieldById, fieldInfo, fieldPreview, kitNames, publicRotation, publicSeats } from "./catalogue";
import { kitChips, step } from "./controls";
import { faqHTML, playInView } from "./coop-page";
import { escapeHTML, html, type Page, Stops } from "./dom";
import { coverCard } from "./card";
import { squadQuery } from "./launch";
import { battleRowHTML, playersNow, type Front } from "./online";
import type { Site } from "./site";

const kits = (["rifleman", "marksman", "support", "medic", "sapper", "emplacement", "mortar", "antiTank"] as Loadout[]).map((id) => ({
  id,
  ...kitNames[id],
}));

const rules: { clip: string; title: string; text: string }[] = [
  {
    clip: "gameplay",
    title: "Walk in at any moment",
    text: "Battles never wait for a lobby. You take over a bot's place on the side that is short of players, and hand it back when you leave.",
  },
  {
    clip: "flares",
    title: "Fight as a squad of four",
    text: "You are put in a squad with players near you. Spot an enemy and your whole side sees him; stay close and you can save each other.",
  },
  {
    clip: "tanks",
    title: "Earn your rank",
    text: "Every battle counts toward your service record. Ten ranks, from Private to Major, each with a piece of period kit to wear.",
  },
];
const questions: [string, string][] = [
  [
    "What if few players are on?",
    "Bots fill every empty place in both armies, so the battle is always full size. As players join, they replace bots one for one.",
  ],
  ["Can I bring friends?", "Join the same battle from the list below. To be sure of the same side and squad, raise a co-op squad instead."],
  [
    "What happens after a battle?",
    "Everyone stays together. After a short break the whole battle moves to the next battlefield in the rotation.",
  ],
  [
    "What about cheats and troublemakers?",
    "The server decides every hit. You can report a player from the pause menu, and players can vote someone out.",
  ],
  ["Do I need an account?", "No. Your rank and record are kept in this browser."],
];

function hero(site: Site, stops: Stops) {
  const box = html(`<section class="s-hero pvp-hero">
    <div class="lines" aria-hidden="true"><div class="line ours"><video muted playsinline loop preload="none" poster="${publicAsset("clips/zerohour.jpg")}" data-src="${publicAsset("clips/zerohour.mp4")}"></video></div><div class="line theirs"><video muted playsinline loop preload="none" poster="${publicAsset("clips/gas.jpg")}" data-src="${publicAsset("clips/gas.mp4")}"></video></div><i class="wire"></i></div>
    <div class="hero-words">
      <div class="eyebrow">PvP multiplayer · up to ${publicSeats} players</div>
      <h1><span class="us">Your side.</span> <span class="them">Theirs.</span></h1>
      <p class="hero-pitch">Players on both sides of no man's land, with bots filling every empty place. One click puts you in the fullest battle with room.</p>
      <div class="hero-go"><button type="button" class="s-button deploy" id="quick-match"><b>Quick match</b><small data-now>One click into a battle</small></button><a class="s-text" href="#battles">Pick a battle yourself</a></div>
      <p class="hero-say" role="status"></p>
    </div>
  </section>`);
  playInView(box, stops);
  const button = box.querySelector<HTMLButtonElement>("#quick-match")!,
    label = button.querySelector("b")!,
    say = box.querySelector(".hero-say")!;
  stops.add(site.online.watch((front) => (button.querySelector("[data-now]")!.textContent = playersNow(front))));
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
      site.play(squadQuery({ room, field, side: "blue", mode: "default" }, site.params), coverCard("Joining the battle at", field));
    } catch {
      say.textContent = "No battle could be found just now. Try again in a moment, or play solo while you wait.";
    }
    label.textContent = "Quick match";
    button.disabled = false;
  };
  return box;
}

function battles(site: Site, stops: Stops) {
  const box = html(`<section class="s-section" id="battles" aria-labelledby="battles-title">
    <div class="landing-section-head"><div class="eyebrow">BATTLES NOW</div><h2 id="battles-title">Pick your battle</h2><p>Every public battle going on this minute. You join whichever side has fewer players.</p></div>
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
            ? "The battle list can't be reached right now. Quick match may still find you one."
            : "No public battle is running right now. Quick match starts one, and the next players to press it join you.";
    }),
  );
  list.addEventListener("click", (e) => {
    const room = (e.target as Element).closest<HTMLElement>("[data-join-battle]")?.dataset.joinBattle,
      battle = front?.battles.find((b) => b.room === room),
      field = fieldById(battle?.map);
    if (!battle || !field) return;
    site.play(
      squadQuery({ room: battle.room, field, side: "blue", mode: "default" }, site.params),
      coverCard("Joining the battle at", field),
    );
  });
  return box;
}

function rotation() {
  const stops = publicRotation.map((id, i) => {
    const field = fieldById(id)!;
    return `<li><img src="${fieldPreview(field)}" alt="" width="320" height="180" loading="lazy" decoding="async"><span>${i + 1}</span><b>${escapeHTML(field.name)}</b><small>${escapeHTML(fieldInfo(field).setting)}</small><small class="versus"><em class="us">${escapeHTML(armyName(field, "blue"))}</em> v <em class="them">${escapeHTML(armyName(field, "red"))}</em></small></li>`;
  });
  return html(
    `<section class="s-section" aria-labelledby="rotation-title"><div class="landing-section-head"><div class="eyebrow">THE ROTATION</div><h2 id="rotation-title">The battle moves on</h2><p>When a battle is won, everyone in it moves to the next front together, and round again.</p></div><ol class="rotation">${stops.join("")}</ol></section>`,
  );
}

export function pvpPage(site: Site): Page {
  const stops = new Stops();
  const element = html(`<div class="s-page pvp"></div>`);
  const kit = html(
    `<section class="s-section pvp-kit" aria-labelledby="pvp-kit-title"><div class="landing-section-head"><div class="eyebrow">BEFORE YOU GO</div><h2 id="pvp-kit-title">What will you carry?</h2><p>Your kit goes with you into any battle, in the equipment of whichever army you join. Where an army doesn't issue it, you get the rifle.</p></div></section>`,
  );
  kit.append(step("Your kit", kitChips(site.choices, stops, kits)));
  const how =
    html(`<section class="s-section" aria-labelledby="pvp-how-title"><div class="landing-section-head"><div class="eyebrow">HOW IT WORKS</div><h2 id="pvp-how-title">No lobbies, no waiting</h2></div>
    <div class="deeds">${rules.map((r) => `<article class="deed"><video muted playsinline loop preload="none" poster="${publicAsset(`clips/${r.clip}.jpg`)}" data-src="${publicAsset(`clips/${r.clip}.mp4`)}"></video><h3>${r.title}</h3><p>${r.text}</p></article>`).join("")}</div>
    <ol class="ranks" aria-label="Ranks">${rankNames.map((name) => `<li>${escapeHTML(name)}</li>`).join("")}</ol></section>`);
  playInView(how, stops);
  element.append(hero(site, stops), battles(site, stops), kit, how, rotation(), html(faqHTML("Good to know", questions)));
  return { element, stop: () => stops.run() };
}
