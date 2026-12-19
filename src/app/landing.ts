import type { MapDefinition } from "../map";
import type { CoopClient } from "../coop/client";
import {
  difficultyHints,
  difficultyNames,
  isSquadRoom,
  newSquadRoom,
  squadLink,
  type BattleListing,
  type SquadListing,
} from "../coop/squads";
import { battleHubHTML, bindCoopHub, coopHubHTML, runSquadBoard, type CoopHubMap } from "../coop/squad-board";
import { readDifficulty, readCoopMode, roomPattern } from "../coop/protocol";
import type { TallyClient, TallyCounts } from "../war-tally";
import { runWarOffice, warOfficeHTML } from "../war-office-board";
import type { TrainingSession, TrainingArrival } from "../training";
import { bindTrainingMenu, trainingMenu } from "../training-ui";
import { factions, factionFor, type Loadout } from "../loadouts";
import { battlefieldInfo } from "../battlefield-info";
import type { LoadoutPicker } from "../loadout-picker";
import { publicAsset } from "../public-assets";
import { featureRowsHTML, startFeatureRows } from "../landing-clips";
import { armiesHTML, armyFor, startArmies } from "../armies";
import type { LandingShowcase } from "../showcase";
import { arrangeLandingPage } from "../landing-page";
import { heroCoopHTML, heroPitch } from "../landing-shell";
import { LandingSoundscape } from "../landing-sound";
import wordmarkURL from "../../docs/brand/wordmark-light.svg?url";
import type { ControlsPanel } from "../controls-panel";
import type { Renderer } from "../rendering";
import type { Game } from "../simulation";
import { botSettingsFor } from "../bot-settings";
import { difficulties, type Difficulty } from "../sim-types";
import type { BattleAudio } from "../battle-audio";
import { AutoQuality, type Quality, type QualityChoice } from "../graphics-quality";
import { rainChoice, rainStorageKey, supportsRain } from "../weather";
import { supportsTanks } from "../tanks";
import { aboutGameHTML } from "../about-game";
import { tankChoice, tankStorageKey } from "../tank-hud";
import { mapTraits } from "../map-traits";
import { saveKeys, saveStore } from "../save-store";

// What these read and write of the page's state (src/main.ts).
export interface LandingHost {
  readonly activeQuality: () => Quality;
  readonly addLoadoutChoice: (chosen: Loadout, caption: string) => LoadoutPicker;
  readonly audio: BattleAudio | undefined;
  audioVolume: number;
  autoQuality: AutoQuality;
  autoQualityStored: boolean;
  readonly battlefieldReady: Promise<void>;
  readonly battleMode: boolean;
  readonly bots: boolean;
  cameraReactions: boolean;
  readonly chooseKit: (kit: Loadout) => void;
  chosenLoadout: Loadout;
  chosenSide: "blue" | "red";
  readonly controlsPanel: ControlsPanel;
  readonly coopClient: CoopClient | undefined;
  readonly coopEndpoint: string | undefined;
  readonly coopHubMaps: () => CoopHubMap[];
  readonly coopMapFor: (id: unknown) => MapDefinition | undefined;
  readonly coopMode: boolean;
  readonly coopRoom: string | null;
  coopRoomDifficulty: Difficulty | undefined;
  readonly defaultCoopMap: MapDefinition;
  readonly demo: boolean;
  difficulty: Difficulty;
  readonly el: (id: string) => HTMLElement;
  readonly escapeText: (text: string) => string;
  followedRoom: boolean;
  readonly game: Game;
  heroObserver: IntersectionObserver | undefined;
  heroVisible: boolean;
  readonly hubSquadRoom: string;
  landingSound: LandingSoundscape | undefined;
  readonly loadoutPicker: LoadoutPicker | undefined;
  readonly map: MapDefinition;
  readonly openCoopSetup: (
    mapId: string,
    side: "blue" | "red",
    message: string,
    mode?: "map" | "domination" | "ctf",
    versus?: boolean,
  ) => void;
  readonly pageCoopMode: "map" | "domination" | "ctf";
  pageVersus: boolean;
  readonly params: URLSearchParams;
  readonly playerSide: () => "blue" | "red";
  readonly playOnline: (button: HTMLButtonElement) => Promise<void>;
  qualityChoice: QualityChoice;
  readonly qualityLabel: (q: Quality) => string;
  rainOn: boolean;
  readonly renderer: Renderer;
  readonly resume: (fromEscape?: boolean) => void;
  readonly returningSoldier: boolean;
  readonly saveQuality: (value: string) => void;
  readonly showcase: LandingShowcase | undefined;
  readonly sideChoosable: () => boolean;
  readonly sideStorageKey: string;
  readonly squadOpen: () => boolean;
  readonly squadOpenKey: string;
  readonly start: (arrival?: TrainingArrival | undefined) => void;
  started: boolean;
  stopSquadBoard: (() => void) | undefined;
  readonly tallyAdded: TallyCounts | undefined;
  tanksOn: boolean;
  readonly teamSize: number;
  readonly trained: boolean;
  readonly training: TrainingSession | undefined;
  trainingReset: boolean;
  readonly updateBriefControls: () => void;
  readonly updateDeploySummary: () => void;
  readonly warOffice: TallyClient;
  readonly warOfficeBoard: boolean;
}

export function menu(host: LandingHost, title: string, subtitle: string, button: string, action: () => void, extra = "") {
  // The first briefing takes over from the landing shell (src/landing-shell.ts).
  host.el("menu").classList.remove("hidden", "landing-shell");
  host.el("menu").removeAttribute("aria-busy");
  // The briefing reads top to bottom as the steps to deploy: battlefield, kit,
  // match settings, then the orders; the deploy bar stays on screen.
  const info = (battlefieldInfo as Record<string, { setting: string; factions: string } | undefined>)[host.map.id];
  const facts =
    info && !host.coopMode
      ? `<ul class="hero-facts"><li>${info.setting}</li><li>${info.factions}</li>${!host.training && host.bots ? `<li>${host.teamSize} v ${host.teamSize}</li>` : ""}</ul>`
      : "";
  // Only the landing briefing shows the reel of in-game clips (src/landing-clips.ts).
  // The co-op lobby is an invite page: it leaves the reel out.
  const landing = !host.started && action === host.start && !host.coopMode && !host.training;
  const beginButton =
    host.renderer || action !== host.start
      ? `<button id="primary">${button} <span>→</span></button>`
      : `<button id="primary" disabled aria-busy="true" data-label="${button}">Preparing battlefield…</button>`;
  host.el("menu").innerHTML =
    `<section class="panel briefing${landing ? " landing-page" : ""}" style="--hero:url('${publicAsset(`previews/${host.map.id}.jpg`)}')">${landing ? landingHeroHTML(host, subtitle, facts) : `<div class="briefing-hero"><div class="hero-text"><div class="eyebrow">${host.battleMode ? "PUBLIC BATTLE" : host.coopMode ? "CO-OP SQUAD" : "LOCAL OPERATIONS"} / ${host.map.name.toUpperCase()}</div><h1>${title}</h1>${facts}<p>${subtitle}</p><div class="hero-links">${heroLinksHTML(host)}</div></div></div>`}${landing ? landingClipsHTML(host) + armiesHTML(armyFor(host.map, host.playerSide())) : ""}${host.training ? "" : warOfficeHTML(host.tallyAdded)}${landing && host.coopEndpoint ? battleHubHTML(host.warOfficeBoard) + coopHubHTML(coopHubOptions(host)) : ""}${extra}${host.training ? trainingMenu(host.training, host.started) : ""}${host.started ? "" : sideChoiceHTML(host)}<div id="kit-slot"></div><section class="match-setup"><h2 class="step-head"><span class="step" aria-hidden="true"></span> Set up the match</h2><div class="match-options" id="match-options"></div></section><div class="briefing-settings"><button class="secondary" id="controls-settings">Controls</button><div class="audio-settings"><label>Battlefield volume <input id="volume" type="range" min="0" max="100" value="${Math.round(host.audioVolume * 100)}"></label><label><input id="camera-reactions" type="checkbox" ${host.cameraReactions ? "checked" : ""}> Blast camera motion</label><label>Graphics <select id="quality"><option value="auto">Auto · ${host.qualityLabel(host.autoQuality.quality)}${host.autoQuality.done ? "" : ", testing"}</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label></div></div><div class="fine">DESKTOP · HEADPHONES RECOMMENDED · WEBGL 2</div>${landing ? aboutGameHTML() : ""}<div class="deploy-bar"><div class="deploy-summary" id="deploy-summary"></div>${beginButton}</div></section>`;
  host.el("menu").classList.toggle("landing", landing);
  if (landing) {
    startFeatureRows(host.el("menu"), host.battlefieldReady);
    startArmies(host.el("menu"), host.battlefieldReady);
  }
  if (!host.training && host.warOfficeBoard) runWarOffice(document, host.warOffice);
  host.stopSquadBoard?.();
  if (landing && host.coopEndpoint) {
    bindCoopHub(host.el("menu"), host.coopHubMaps(), {
      link: (id, side, level, mode) => squadLink(location.pathname, host.hubSquadRoom, id, side, level, mode, true),
      chose: ({ difficulty: level, open }) => {
        try {
          saveStore.setItem(host.squadOpenKey, open ? "1" : "0");
          saveStore.setItem(saveKeys.difficulty, level);
        } catch {
          /* this visit only */
        }
      },
    });
    if (host.warOfficeBoard)
      host.stopSquadBoard = runSquadBoard(
        host.el("menu"),
        host.coopEndpoint,
        (...a: Parameters<typeof squadNames> extends [unknown, ...infer R] ? R : never) => squadNames(host, ...a),
        (...a: Parameters<typeof countOpenSquads> extends [unknown, ...infer R] ? R : never) => countOpenSquads(host, ...a),
        (battle) => battleNames(host, battle),
      );
    const quick = host.el("menu").querySelector<HTMLButtonElement>("#battle-quick");
    if (quick) quick.onclick = () => void host.playOnline(quick);
  }
  // The orders follow the choices.
  const orders = host.el("menu").querySelector(".panel > .brief");
  if (orders) host.el("menu").querySelector(".match-setup")!.after(orders);
  host.updateDeploySummary();
  if (host.coopEndpoint && host.coopRoom && roomPattern.test(host.coopRoom) && document.getElementById("coop-status")) {
    host.el("coop-status").insertAdjacentHTML(
      "afterend",
      `
      <div class="coop-invite">
        <button type="button" class="secondary" id="coop-copy-invite">Copy invite link</button>
        <input id="coop-invite-url" type="text" aria-label="Room invite link" readonly hidden>
        <span id="coop-invite-status" role="status"></span>
      </div>`,
    );
    if (isSquadRoom(host.coopRoom)) {
      host
        .el("coop-copy-invite")
        .closest(".coop-invite")!
        .insertAdjacentHTML(
          "afterend",
          `
      <label class="squad-open"><input type="checkbox" id="squad-open" ${host.squadOpen() ? "checked" : ""}> Open squad: list it under Join a squad on the front page so anyone can drop in. The first player to join decides.</label>`,
        );
      (host.el("squad-open") as HTMLInputElement).onchange = (e) => {
        try {
          saveStore.setItem(host.squadOpenKey, (e.target as HTMLInputElement).checked ? "1" : "0");
        } catch {
          /* this visit only */
        }
      };
    }
    bindCoopInvite(host, host.coopRoom);
    followCoopRoom(host, host.coopRoom);
  }
  const training = host.training;
  if (training) {
    bindTrainingMenu(host.el("menu"), training, {
      changed: () => {
        host.trainingReset = true;
      },
      refill: () => {
        if (host.trainingReset || host.game.localPlayer.hp <= 0) host.start();
        else {
          training.resupply(host.game);
          host.resume();
        }
      },
      restart: () => host.start(),
    });
  } else if (!host.coopMode || !host.started) {
    const select = host.addLoadoutChoice(
      host.chosenLoadout,
      host.started ? "Changes apply on your next spawn" : "Choose before deployment",
    );
    host.chosenLoadout = select.value as Loadout;
    // Picking a side re-issues the kits in that army's equipment.
    for (const input of Array.from(host.el("menu").querySelectorAll<HTMLInputElement>('input[name="side"]')))
      input.onchange = () => {
        if (!input.checked) return;
        saveSide(host, input.value === "red" ? "red" : "blue");
        for (const tile of Array.from(host.el("menu").querySelectorAll<HTMLElement>(".side-tile")))
          tile.classList.toggle("selected", tile.dataset.side === host.chosenSide);
        select.setFaction(factionFor(host.map, host.chosenSide));
        host.updateDeploySummary();
      };
    // A split squad: the choice rides in the address, so the invite link carries it.
    const versusBox = document.getElementById("coop-versus") as HTMLInputElement | null;
    if (versusBox)
      versusBox.onchange = () => {
        host.pageVersus = versusBox.checked;
        const url = new URL(location.href);
        if (host.pageVersus) url.searchParams.set("versus", "1");
        else url.searchParams.delete("versus");
        window.history.replaceState(window.history.state, "", url);
      };
    if (supportsTanks(host.map)) {
      const armour = document.createElement("div");
      armour.className = "loadout-choice";
      armour.innerHTML =
        tankChoice(host.map, host.tanksOn) + (host.started ? "<small>Takes effect when you restart the match</small>" : "");
      host.el("match-options").append(armour);
      (host.el("tanks") as HTMLInputElement).onchange = (e) => {
        host.tanksOn = (e.target as HTMLInputElement).checked;
        // The anti-tank kit is only issued where tanks fight.
        select.setTanks(host.tanksOn);
        try {
          saveStore.setItem(tankStorageKey, host.tanksOn ? "1" : "0");
        } catch {
          /* per-viewer convenience only */
        }
      };
    }
    if (supportsRain(host.map)) {
      const weather = document.createElement("div");
      weather.className = "loadout-choice";
      weather.innerHTML = rainChoice(host.rainOn) + (host.started ? "<small>Takes effect when you restart the match</small>" : "");
      host.el("match-options").append(weather);
      (host.el("rain") as HTMLInputElement).onchange = (e) => {
        host.rainOn = (e.target as HTMLInputElement).checked;
        try {
          saveStore.setItem(rainStorageKey, host.rainOn ? "1" : "0");
        } catch {
          /* per-viewer convenience only */
        }
      };
    }
    select.onchange = () => host.chooseKit(select.value);
    // In co-op the room's first soldier sets it for the whole squad; anyone
    // joining a room that already has one sees it fixed (followCoopRoom).
    if (host.bots && (!host.coopMode || !host.started)) {
      const skill = document.createElement("div");
      skill.className = "loadout-choice difficulty-choice";
      skill.innerHTML = `<label>Bot difficulty <select id="difficulty">${difficultyOptionsHTML(host)}</select></label><small id="difficulty-note">${host.coopMode ? "Set by the first soldier in the squad, for every bot in both armies" : "Both teams' soldiers: reaction, aim, grenades and squad coordination"}</small>`;
      host.el("match-options").append(skill);
      const pick = host.el("difficulty") as HTMLSelectElement;
      pick.value = host.difficulty;
      pick.onchange = () => {
        host.difficulty = pick.value as Difficulty;
        try {
          saveStore.setItem(saveKeys.difficulty, host.difficulty);
        } catch {
          /* per-viewer convenience only */
        }
        if (host.game && !host.coopMode) Object.assign(host.game.botSettings, botSettingsFor(host.game.map, host.difficulty));
      };
      if (host.coopRoomDifficulty) fixCoopDifficulty(host, host.coopRoomDifficulty);
    }
  }
  host.updateBriefControls();
  host.el("primary").onclick = () => action();
  host.el("controls-settings").onclick = () => host.controlsPanel.show(host.el("controls-settings"));
  host.el("volume").oninput = (e) => {
    host.audioVolume = Number((e.target as HTMLInputElement).value) / 100;
    host.audio?.volume(host.audioVolume);
    host.landingSound?.volume(host.audioVolume);
  };
  const quality = host.el("quality") as HTMLSelectElement;
  quality.value = host.qualityChoice;
  quality.onchange = () => {
    host.qualityChoice = quality.value as QualityChoice;
    if (host.qualityChoice === "auto") {
      host.autoQuality = new AutoQuality();
      host.autoQualityStored = false;
    }
    host.saveQuality(host.qualityChoice);
    host.renderer?.setQuality(host.activeQuality());
  };
  host.el("camera-reactions").onchange = (e) => (host.cameraReactions = (e.target as HTMLInputElement).checked);
  if (landing) wireLandingHero(host);
}

export function saveSide(host: LandingHost, side: "blue" | "red") {
  host.chosenSide = side;
  try {
    const all = JSON.parse(saveStore.getItem(host.sideStorageKey) ?? "{}") as Record<string, string>;
    if (side === "blue") delete all[host.map.id];
    else all[host.map.id] = side;
    saveStore.setItem(host.sideStorageKey, JSON.stringify(all));
  } catch {
    /* per-viewer convenience only */
  }
}

// Two tiles, one per army; attack and defend names each side's role.
export function sideChoiceHTML(host: LandingHost) {
  if (!host.sideChoosable()) return "";
  const tile = (team: "blue" | "red") => {
    const army = factions[factionFor(host.map, team)];
    const role = host.map.offensive ? (host.map.offensive.attacker === team ? "Attacking" : "Defending") : "";
    return `<label class="side-tile${team === host.chosenSide ? " selected" : ""}" data-side="${team}"><input type="radio" name="side" value="${team}"${team === host.chosenSide ? " checked" : ""}><i class="side-swatch" style="background:${army.shirt}" aria-hidden="true"></i><span class="side-name">${army.name}</span><span class="side-role">${[role, team === "blue" ? "Default" : ""].filter(Boolean).join(" · ")}</span></label>`;
  };
  const note = host.coopMode
    ? `<p class="side-note">The room's first player picks the side; the invite link brings your teammate to it.</p>`
    : "";
  const split =
    host.coopMode && !host.battleMode
      ? `<label class="side-split"><input type="checkbox" id="coop-versus"${host.pageVersus ? " checked" : ""}> Split the squad: Players 2 and 4 fight on the other side, against you</label>`
      : "";
  return `<section class="side-choice" aria-labelledby="side-title"><h2 class="step-head" id="side-title"><span class="step" aria-hidden="true"></span> Choose your side</h2>${note}<div class="side-list" role="radiogroup" aria-label="Side">${tile("blue")}${tile("red")}</div>${split}</section>`;
}

export function followCoopRoom(host: LandingHost, room: string) {
  if (host.followedRoom || !host.coopEndpoint) return;
  host.followedRoom = true;
  let url: URL;
  try {
    url = new URL(`/coop/${room}/setup`, host.coopEndpoint);
  } catch {
    return;
  }
  void fetch(url, { cache: "no-store" })
    .then((response) => (response.ok ? response.json() : null))
    .then((answer) => {
      const setup = answer?.setup as
        | { map?: string; side?: string; difficulty?: string; mode?: string; versus?: boolean }
        | null
        | undefined;
      if (host.started || host.coopClient || !setup || !host.coopMapFor(setup.map)) return;
      fixCoopDifficulty(host, readDifficulty(setup.difficulty));
      const mode = readCoopMode(setup.mode),
        side = (setup.side ?? "blue") === host.playerSide();
      if (setup.map === host.map.id && side && mode === host.pageCoopMode && !!setup.versus === host.pageVersus) return;
      host.openCoopSetup(
        setup.map!,
        setup.side === "red" ? "red" : "blue",
        setup.map !== host.map.id
          ? `Your teammate is fighting at ${host.coopMapFor(setup.map)!.name}. Opening that battlefield…`
          : !side
            ? "Your teammate picked the other side. Joining them…"
            : "Your squad plays another mode here. Joining them…",
        mode,
        setup.versus === true,
      );
    })
    .catch(() => {
      /* the join still checks */
    });
}

export function fixCoopDifficulty(host: LandingHost, room: Difficulty) {
  host.coopRoomDifficulty = room;
  host.difficulty = room;
  const pick = document.getElementById("difficulty") as HTMLSelectElement | null;
  if (!pick) return;
  pick.value = room;
  pick.disabled = true;
  const note = document.getElementById("difficulty-note");
  if (note) note.textContent = `This squad fights at ${difficultyNames[room]}, chosen by its first soldier`;
}

export function difficultyOptionsHTML(host: LandingHost) {
  return difficulties
    .map((d) => `<option value="${d}">${difficultyNames[d]}${difficultyHints[d] ? ` · ${difficultyHints[d]}` : ""}</option>`)
    .join("");
}

export function bindCoopInvite(host: LandingHost, room: string) {
  // The side is read when the link is copied: it may change on the briefing.
  const link = () => {
    const invite = new URL(location.origin);
    invite.pathname = location.pathname;
    invite.searchParams.set("coop", room);
    invite.searchParams.set("map", host.map.id);
    invite.searchParams.set("side", host.playerSide());
    if (host.pageVersus) invite.searchParams.set("versus", "1");
    return invite;
  };
  const copy = host.el("coop-copy-invite") as HTMLButtonElement;
  const field = host.el("coop-invite-url") as HTMLInputElement;
  const status = host.el("coop-invite-status");
  field.value = link().href;
  copy.onclick = async () => {
    const invite = link();
    field.value = invite.href;
    try {
      await navigator.clipboard.writeText(invite.href);
      field.hidden = true;
      status.textContent = "Invite link copied.";
    } catch {
      field.hidden = false;
      field.focus();
      field.select();
      status.textContent = "Copy the selected link to share it.";
    }
  };
}

export function coopHubOptions(host: LandingHost) {
  return {
    maps: host.coopHubMaps(),
    map: (host.coopMapFor(host.map.id) ?? host.defaultCoopMap).id,
    side: host.playerSide(),
    difficulty: host.difficulty,
    board: host.warOfficeBoard,
    open: host.squadOpen(),
  };
}

// The hero's Co-op button says how many squads have room right now.
export function countOpenSquads(host: LandingHost, open: number) {
  const count = document.getElementById("hero-coop-count");
  if (count) count.textContent = open ? `${open} open squad${open === 1 ? "" : "s"} now` : "Raise a squad with friends";
}

// A public battle on the landing's battle list: the room seats newcomers on
// the side with fewer players, so the link's side is only a starting guess.
export function battleNames(host: LandingHost, battle: BattleListing) {
  const battlefield = host.coopMapFor(battle.map);
  if (!battlefield) return undefined;
  return { map: battlefield.name, href: squadLink(location.pathname, battle.room, battle.map, "blue", undefined, undefined, true) };
}

export function squadNames(host: LandingHost, listing: SquadListing) {
  const battlefield = host.coopMapFor(listing.map);
  if (!battlefield) return undefined;
  return {
    map: battlefield.name,
    side: factions[factionFor(battlefield, listing.side)].name,
    href: squadLink(location.pathname, listing.room, listing.map, listing.side, undefined, undefined, true),
  };
}

// The landing page's first screen: the name, what the game is, one button to
// deploy, and the battlefield itself fighting behind it (src/showcase.ts).
// Until the live battle starts, and wherever it can't (phones, reduced motion),
// the battlefield's own picture stands in.
export function landingHeroHTML(host: LandingHost, subtitle: string, facts: string) {
  return `<div class="briefing-hero landing-hero">
    <div class="hero-dip" aria-hidden="true"></div>
    <div class="hero-live-tag" hidden><span>LIVE</span> ${host.teamSize} v ${host.teamSize} · bots fighting in your browser right now</div>
    <div class="hero-text">
      <h1 class="hero-wordmark"><img src="${wordmarkURL}" alt="Bellum Magnum" width="1413" height="234"></h1>
      <div class="hero-pitch">${heroPitch}</div>
      <div class="hero-actions"><button type="button" class="hero-deploy" id="hero-deploy" disabled>Preparing battlefield…</button>${host.coopEndpoint ? heroCoopHTML() : ""}<div class="hero-links">${heroLinksHTML(host, true)}</div></div>
    </div>
    <aside class="hero-now" aria-label="Your battlefield">
      <div class="eyebrow">${host.returningSoldier ? "WHERE YOU LEFT OFF" : "YOUR BATTLEFIELD"}</div>
      <h2>${host.map.name}</h2>
      ${facts}
      <p>${subtitle}</p>
      <a class="hero-change" href="#landing-fields">Choose another battlefield</a>
    </aside>
    <a class="hero-scroll" href="#landing-briefing" aria-label="Read the briefing">Briefing</a>
  </div>`;
}

// "What a battle feels like": filmed clips beside what they show (src/landing-clips.ts).
export function landingClipsHTML(host: LandingHost) {
  return featureRowsHTML();
}

export function wireLandingHero(host: LandingHost) {
  const panel = host.el("menu").querySelector<HTMLElement>(".panel.landing-page"),
    hero = panel?.querySelector<HTMLElement>(".landing-hero"),
    deploy = document.getElementById("hero-deploy") as HTMLButtonElement | null,
    primary = document.getElementById("primary") as HTMLButtonElement | null;
  if (!panel || !hero || !deploy || !primary) return;
  const battle = document.getElementById("hero-battle") as HTMLButtonElement | null;
  if (battle) battle.onclick = () => void host.playOnline(battle);
  const page = arrangeLandingPage(panel, {
    returning: host.returningSoldier,
    battlefieldName: host.map.name,
    monogram: publicAsset("favicon.svg"),
    kitName: () => host.loadoutPicker?.selected?.name,
  });
  // bellummagnum.com/#coop opens on the co-op hub: the page to share for co-op.
  if (location.hash === "#coop") requestAnimationFrame(() => panel.querySelector("#coop")?.scrollIntoView({ block: "start" }));
  // A returning soldier carries on with one click as the kit they chose last;
  // anyone else opens the deploy sheet to choose a side and kit first.
  const carryOn = host.returningSoldier && !panel.classList.contains("phone");
  if (carryOn) {
    deploy.insertAdjacentHTML("afterend", `<button type="button" class="hero-sheet-link">Change side or kit</button>`);
    hero.querySelector<HTMLButtonElement>(".hero-sheet-link")!.onclick = (e) => page?.open(e.currentTarget as HTMLElement);
  }
  const mirror = () => {
    const busy = primary.disabled || primary.hasAttribute("aria-busy");
    const text = (primary.textContent ?? "").replace("→", "").trim();
    if (!carryOn) {
      deploy.disabled = false;
      deploy.classList.remove("busy");
      deploy.innerHTML = `Deploy <span aria-hidden="true">→</span>`;
      return;
    }
    // Begin reads "Continue as <kit>" here; anything else it says (the
    // build's progress) is said here too.
    deploy.disabled = busy;
    deploy.classList.toggle("busy", busy);
    const kit = host.loadoutPicker?.selected?.name;
    if (!busy && /^begin operation$/i.test(text))
      deploy.innerHTML = `${kit ? `Continue as ${host.escapeText(kit)}` : "Deploy"} <span aria-hidden="true">→</span>`;
    else deploy.textContent = text || "Preparing battlefield…";
  };
  mirror();
  new MutationObserver(mirror).observe(primary, { attributes: true, childList: true, characterData: true, subtree: true });
  host.loadoutPicker?.element.addEventListener("kitchange", mirror);
  deploy.onclick = () => (carryOn ? primary.click() : page?.open(deploy));
  host.landingSound ??= new LandingSoundscape(
    !navigator.webdriver && !host.demo && !host.params.has("playtest") && !host.params.has("renderReview"),
  );
  host.landingSound.volume(host.audioVolume);
  hero.append(host.landingSound.button("hero-sound"));
  page?.nav.querySelector(".landing-nav-deploy")?.before(host.landingSound.button("nav-sound"));
  host.landingSound.listen(panel);
  // The page's own colour starts where the hero ends.
  const measure = () => panel.style.setProperty("--hero-h", `${hero.offsetHeight}px`);
  measure();
  new ResizeObserver(measure).observe(hero);
  host.heroObserver?.disconnect();
  host.heroObserver = new IntersectionObserver(
    ([entry]) => {
      host.heroVisible = entry.isIntersecting;
      panel.classList.toggle("hero-in-view", entry.intersectionRatio > 0.35);
      host.showcase?.show(host.heroVisible && !document.hidden);
      host.landingSound?.scene(Math.min(1, entry.intersectionRatio / 0.6));
    },
    { root: panel, threshold: [0, 0.2, 0.35, 0.6] },
  );
  host.heroObserver.observe(hero);
  for (const link of Array.from(panel.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')))
    link.addEventListener("click", (e: MouseEvent) => {
      if (link.hasAttribute("data-close")) return;
      const target = panel.querySelector(link.getAttribute("href")!);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    });
}

export function heroLinksHTML(host: LandingHost, landing = false) {
  return `${trainingLink(host)}${squadLinkHTML(host, landing)}<a class="secondary armory-link" href="armory/" target="_blank" rel="noopener">Armory</a>`;
}

export function squadLinkHTML(host: LandingHost, landing = false) {
  if (landing || host.coopMode || !host.coopEndpoint || mapTraits(host.map).practice) return "";
  return `<a class="secondary squad-link" href="${raiseSquadHref(host)}" title="Play this battle with up to three friends">Raise a co-op squad</a>`;
}

// Everyone lands on the briefing with its clips; the Training Grounds are offered
// from the hero, called out until this browser finishes the guided course.
export function trainingLink(host: LandingHost) {
  if (mapTraits(host.map).practice || host.coopMode) return "";
  return `<a class="secondary training-link${host.trained ? "" : " recommended"}" href="?map=training">${host.trained ? "Training Grounds" : "New here? Start in the Training Grounds"}</a>`;
}

// Raise a co-op squad: a fresh room on this battlefield (or Fort Vaux where
// co-op doesn't fight) and side, whose briefing has the invite link to share.
export function raiseSquadHref(host: LandingHost) {
  const battlefield = host.coopMapFor(host.map.id) ?? host.defaultCoopMap;
  return squadLink(location.pathname, newSquadRoom(), battlefield.id, host.playerSide());
}
