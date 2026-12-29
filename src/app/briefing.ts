import { addressWithoutLook, comicLook } from "../art-look";
import { artLooks, saveLook, type ArtLook } from "../look-choice";
import { missionBriefs } from "../missions/brief";
import { coopState } from "./coop-state";
import type { MapDefinition } from "../map";
import { difficultyHints, difficultyNames, isSquadRoom } from "../coop/squads";
import { readDifficulty, readCoopMode, roomPattern } from "../coop/protocol";
import type { TallyClient, TallyCounts } from "../war-tally";
import { runWarOffice, warOfficeHTML } from "../war-office-board";
import type { TrainingSession, TrainingArrival } from "../training";
import type { TrainingPack } from "../training-pack";
import { factions, factionFor, type Loadout } from "../loadouts";
import { battlefieldInfo } from "../battlefield-info";
import type { LoadoutPicker } from "../loadout-picker";
import { publicAsset } from "../public-assets";
import type { ControlsPanel } from "../controls-panel";
import type { Renderer } from "../rendering";
import type { Game } from "../simulation";
import { botSettingsFor } from "../bot-settings";
import { difficulties, type Difficulty } from "../sim-types";
import type { BattleAudio } from "../battle-audio";
import { AutoQuality, type Quality, type QualityChoice } from "../graphics-quality";
import { rainChoice, rainStorageKey, supportsRain } from "../weather";
import { supportsTanks } from "../tanks";
import { tankChoice, tankStorageKey } from "../tank-hud";
import { mapTraits } from "../map-traits";
import { saveKeys, saveStore } from "../save-store";
import { freshControls } from "../controls";

// What these read and write of the page's state (src/main.ts).
export interface BriefingHost {
  readonly activeQuality: () => Quality;
  readonly addLoadoutChoice: (chosen: Loadout, caption: string) => LoadoutPicker;
  readonly audio: BattleAudio | undefined;
  audioVolume: number;
  autoQuality: AutoQuality;
  autoQualityStored: boolean;
  readonly battleMode: boolean;
  readonly bots: boolean;
  cameraReactions: boolean;
  readonly chooseKit: (kit: Loadout) => void;
  chosenLoadout: Loadout;
  chosenSide: "blue" | "red";
  readonly controlsPanel: ControlsPanel;
  readonly coopEndpoint: string | undefined;
  readonly coopMapFor: (id: unknown) => MapDefinition | undefined;
  readonly coopMode: boolean;
  readonly coopRoom: string | null;
  coopRoomDifficulty: Difficulty | undefined;
  readonly demo: boolean;
  difficulty: Difficulty;
  readonly el: (id: string) => HTMLElement;
  readonly escapeText: (text: string) => string;
  followedRoom: boolean;
  readonly game: Game;
  readonly loadoutPicker: LoadoutPicker | undefined;
  readonly map: MapDefinition;
  /** The score's level, 0..1 (Controls keeps the same one). `keep` saves it. */
  readonly musicVolume: number;
  readonly setMusic: (level: number, keep: boolean) => void;
  readonly openCoopSetup: (
    mapId: string,
    side: "blue" | "red",
    message: string,
    mode?: import("../coop/protocol").CoopMode,
    versus?: boolean,
  ) => void;
  readonly pageCoopMode: import("../coop/protocol").CoopMode;
  pageVersus: boolean;
  readonly params: URLSearchParams;
  readonly playerSide: () => "blue" | "red";
  qualityChoice: QualityChoice;
  readonly qualityLabel: (q: Quality) => string;
  rainOn: boolean;
  readonly renderer: Renderer;
  readonly resume: (fromEscape?: boolean) => void;
  readonly saveQuality: (value: string) => void;
  readonly sideChoosable: () => boolean;
  readonly sideStorageKey: string;
  readonly squadOpen: () => boolean;
  readonly squadOpenKey: string;
  readonly start: (arrival?: TrainingArrival | undefined) => void;
  started: boolean;
  readonly tallyAdded: TallyCounts | undefined;
  tanksOn: boolean;
  readonly teamSize: number;
  readonly trained: boolean;
  readonly training: TrainingSession | undefined;
  readonly trainingPack: TrainingPack | undefined;
  trainingReset: boolean;
  /** Basic training for two or more; nothing where there is no co-op server. */
  readonly trainWithFriend: (() => void) | undefined;
  readonly updateBriefControls: () => void;
  readonly updateDeploySummary: () => void;
  readonly warOffice: TallyClient;
  readonly warOfficeBoard: boolean;
}

export function menu(host: BriefingHost, title: string, subtitle: string, button: string, action: () => void, extra = "") {
  host.el("menu").classList.remove("hidden");
  // The briefing reads top to bottom as the steps to deploy: battlefield, kit,
  // match settings, then the orders; the deploy bar stays on screen.
  const info = (battlefieldInfo as Record<string, { setting: string; factions: string } | undefined>)[host.map.id];
  const facts =
    info && !host.coopMode
      ? `<ul class="hero-facts"><li>${info.setting}</li><li>${info.factions}</li>${!host.training && host.bots ? `<li>${host.map.mission ? missionBriefs[host.map.mission.id].players : host.map.hold ? "10 men v ten waves" : `${host.teamSize} v ${host.teamSize}`}</li>` : ""}</ul>`
      : "";
  const beginButton =
    host.renderer || action !== host.start
      ? `<button id="primary">${button} <span>→</span></button>`
      : `<button id="primary" disabled aria-busy="true" data-label="${button}">Loading the map…</button>`;
  host.el("menu").innerHTML =
    `<section class="panel briefing" style="--hero:url('${publicAsset(`covers/${host.map.id}.webp`)}')"><div class="briefing-hero"><div class="hero-text"><div class="eyebrow">${host.battleMode ? "PVP BATTLE" : host.coopMode ? "CO-OP SQUAD" : "SOLO BATTLE"} / ${host.map.name.toUpperCase()}</div><h1>${title}</h1>${facts}<p>${subtitle}</p><div class="hero-links">${heroLinksHTML(host)}</div></div></div>${host.training ? "" : warOfficeHTML(host.tallyAdded)}${extra}${host.training ? host.trainingPack!.trainingMenu(host.training, host.started) : ""}${host.started ? "" : sideChoiceHTML(host)}<div id="kit-slot"></div><section class="match-setup"><h2 class="step-head"><span class="step" aria-hidden="true"></span> Set up the match</h2><div class="match-options" id="match-options"></div></section><div class="briefing-settings"><button class="secondary" id="controls-settings">Controls</button><div class="audio-settings"><label>Battlefield volume <input id="volume" type="range" min="0" max="100" value="${Math.round(host.audioVolume * 100)}"></label>${graphicsHTML(host)}</div></div><div class="fine">DESKTOP · HEADPHONES RECOMMENDED · WEBGL 2</div><div class="deploy-bar"><div class="deploy-summary" id="deploy-summary"></div>${host.training ? "" : musicHTML}${beginButton}</div></section>`;
  if (!host.training && host.warOfficeBoard) runWarOffice(document, host.warOffice);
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
      <label class="squad-open"><input type="checkbox" id="squad-open" ${host.squadOpen() ? "checked" : ""}> Open squad: list it on the co-op page so anyone can drop in. The first player to join decides.</label>`,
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
    host.trainingPack!.bindTrainingMenu(host.el("menu"), training, {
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
      friend: host.trainWithFriend,
    });
  } else if (!host.coopMode || !host.started) {
    const select = host.addLoadoutChoice(host.chosenLoadout, host.started ? "You change class when you next come back" : "Pick your class");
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
    select.onchange = () => host.chooseKit(select.value);
    addMatchOptions(host, select);
  }
  host.updateBriefControls();
  host.el("primary").onclick = () => action();
  bindSettings(host);
  if (!host.training) bindMusic(host);
}

/** Tanks, rain and the bots' difficulty, on the briefing and the pause page (#match-options). */
export function addMatchOptions(host: BriefingHost, select: LoadoutPicker) {
  // Hold the Line brings its own tank, whatever is chosen here.
  if (supportsTanks(host.map) && !host.map.hold) {
    const armour = document.createElement("div");
    armour.className = "loadout-choice";
    armour.innerHTML = tankChoice(host.map, host.tanksOn) + (host.started ? "<small>Takes effect when you restart the match</small>" : "");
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
  // In co-op the room's first soldier sets it for the whole squad; anyone
  // joining a room that already has one sees it fixed (followCoopRoom).
  if (host.bots && (!host.coopMode || !host.started)) {
    const skill = document.createElement("div");
    skill.className = "loadout-choice difficulty-choice";
    skill.innerHTML = `<label>Bot difficulty <select id="difficulty">${difficultyOptionsHTML(host)}</select></label><small id="difficulty-note">${host.coopMode ? "The squad leader sets this" : "How good the bots are, on both sides"}</small>`;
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

/** The picture settings, on the briefing and the pause page. */
export const graphicsHTML = (host: BriefingHost) =>
  `<label><input id="camera-reactions" type="checkbox" ${host.cameraReactions ? "checked" : ""}> Blast camera motion</label><label>Graphics <select id="quality"><option value="auto">Auto · ${host.qualityLabel(host.autoQuality.quality)}${host.autoQuality.done ? "" : ", testing"}</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label><label>Look <select id="look">${Object.entries(
    artLooks,
  )
    .map(([look, name]) => `<option value="${look}">${name}</option>`)
    .join(
      "",
    )}</select></label><button type="button" class="secondary" id="look-now" hidden>${host.started && !host.coopMode ? "Restart battle to see it" : "Load again to see it"}</button>`;
/** Overall volume, the picture and the way to Controls. */
export function bindSettings(host: BriefingHost) {
  host.el("controls-settings").onclick = () => host.controlsPanel.show(host.el("controls-settings"));
  host.el("volume").oninput = (e) => {
    host.audioVolume = Number((e.target as HTMLInputElement).value) / 100;
    host.audio?.volume(host.audioVolume);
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
  const look = host.el("look") as HTMLSelectElement,
    now = host.el("look-now"),
    drawn: ArtLook = comicLook() ? "comic" : "poster";
  look.value = drawn;
  look.onchange = () => {
    saveLook(look.value as ArtLook);
    now.hidden = look.value === drawn;
  };
  now.onclick = () => location.replace(addressWithoutLook(location.href));
  host.el("camera-reactions").onchange = (e) => (host.cameraReactions = (e.target as HTMLInputElement).checked);
}

// On the bar that is always in reach. Training has no score, and so no switch.
export const musicHTML = `<div class="music-setting" role="group" aria-label="Music"><label class="music-switch"><input id="music-on" type="checkbox"> <b>♪ Music</b></label><input id="music-volume" type="range" min="0" max="100" aria-label="Music volume"><output id="music-level"></output></div>`;
// The level the switch brings back after the music was turned off.
let musicBefore = freshControls().musicVolume;
export function bindMusic(host: BriefingHost) {
  const range = host.el("music-volume") as HTMLInputElement,
    on = host.el("music-on") as HTMLInputElement;
  range.oninput = () => {
    host.setMusic(Number(range.value) / 100, false);
    showMusic(host.musicVolume);
  };
  range.onchange = () => host.setMusic(Number(range.value) / 100, true);
  on.onchange = () => {
    host.setMusic(on.checked ? musicBefore : 0, true);
    showMusic(host.musicVolume);
  };
  showMusic(host.musicVolume);
}
/** Puts the music's level on the menu, where one is showing. */
export function showMusic(level: number) {
  if (level > 0) musicBefore = level;
  const range = document.getElementById("music-volume") as HTMLInputElement | null,
    on = document.getElementById("music-on") as HTMLInputElement | null,
    said = document.getElementById("music-level");
  if (!range || !on || !said) return;
  range.value = String(Math.round(level * 100));
  on.checked = level > 0;
  said.textContent = level > 0 ? `${range.value}%` : "Off";
  range.setAttribute("aria-valuetext", said.textContent);
}

export function saveSide(host: BriefingHost, side: "blue" | "red") {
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
export function sideChoiceHTML(host: BriefingHost) {
  // One side only holds the line.
  if (!host.sideChoosable() || host.map.hold) return "";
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

export function followCoopRoom(host: BriefingHost, room: string) {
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
      if (host.started || coopState.client || !setup || !host.coopMapFor(setup.map)) return;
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

export function fixCoopDifficulty(host: BriefingHost, room: Difficulty) {
  host.coopRoomDifficulty = room;
  host.difficulty = room;
  const pick = document.getElementById("difficulty") as HTMLSelectElement | null;
  if (!pick) return;
  pick.value = room;
  pick.disabled = true;
  const note = document.getElementById("difficulty-note");
  if (note) note.textContent = `This squad fights at ${difficultyNames[room]}, chosen by its first soldier`;
}

export function difficultyOptionsHTML(host: BriefingHost) {
  return difficulties
    .map((d) => `<option value="${d}">${difficultyNames[d]}${difficultyHints[d] ? ` · ${difficultyHints[d]}` : ""}</option>`)
    .join("");
}

export function bindCoopInvite(host: BriefingHost, room: string) {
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

// The way to the drill ground, to the weapons and back to the website.
export function heroLinksHTML(host: BriefingHost) {
  const training =
    mapTraits(host.map).practice || host.coopMode
      ? ""
      : `<a class="secondary training-link${host.trained || host.started ? "" : " recommended"}" href="?map=training">${host.trained ? "Training Grounds" : "New? Learn to play in 7 minutes"}</a>`;
  return `${training}<a class="secondary armory-link" href="${publicAsset("armory/")}" target="_blank" rel="noopener">Weapons</a>${host.started ? "" : `<a class="secondary headquarters-link" href="${publicAsset(host.battleMode ? "pvp/" : host.coopMode ? "co-op/" : "")}">Back to home page</a>`}`;
}
