// The pause page (Escape in a battle): Resume, the music and the ways out on a
// rail that is always in view, and tabs for the battle so far, the squad or
// the players, the kit and the settings. Online the battle runs on behind it,
// so the page keeps itself up to date and says how your soldier is doing.
import { comicLook } from "../art-look";
import { agoText, reportAge, shownFlags } from "../flag-reports";
import { coopState } from "./coop-state";
import { bindInvite } from "../friend-invite";
import { addMatchOptions, bindMusic, bindSettings, graphicsHTML, musicHTML, type BriefingHost } from "./briefing";
import { matchFigures } from "./hud";
import { waveName } from "../hold-hud";
import { holdLeft } from "../hold-line";
import { inputNames } from "../input-names";
import { battlefieldInfo } from "../battlefield-info";
import { connectionText, linkQuality } from "../coop/hud";
import { reportControlsHTML, seatName } from "../coop/fair-play";
import { squadLeader, squadSeats, type Presence } from "../coop/protocol";
import { squadCode } from "../coop/squads";
import { hudScales, keyLabel, lookSpeedRange, type ControlAction, type ControlSettings, type HudScale } from "../controls";
import { keyActions } from "../controls-panel";
import { rankedName } from "../ranked-name";
import { jobLine } from "../job-view";
import { kitName } from "../loadout-picker";
import { classCounts } from "../missions/brief";
import type { MissionId } from "../missions/types";
import { factionFor, factions } from "../loadouts";
import { flagStatus, flagsTaken } from "../offensive";
import { flagJobLine, flagJobTask } from "../flag-jobs-view";
import { ordersLine } from "../orders-hud";
import { objectiveVerb } from "../objective-markers";
import { playerSquad } from "../player-squads";
import { publicAsset } from "../public-assets";
import { outOfReinforcements } from "../reinforcement-hud";
import { reinforcementsLeft } from "../reinforcements";
import { personalPoints } from "../scoreboard";
import { pads } from "../pads";
import { slowBattle } from "../slow-watch";
import { phoneVisit } from "../phone-visit";
import type { Soldier, Team } from "../sim-types";
import type { Game } from "../simulation";
import { spiesFull } from "../spy";
import { hue, ownThenEnemy, viewerOf } from "../team-colors";
import type { TrainingSession } from "../training";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const list = (items: readonly string[]) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : (items[0] ?? ""));

/** Alone against bots, the training camp, a squad's own room, or a public battle. */
export type PauseKind = "solo" | "training" | "squad" | "battle";
export type PauseTab = "battle" | "camp" | "squad" | "players" | "kit" | "match" | "settings";
const tabNames: Record<PauseTab, string> = {
  battle: "Battle",
  camp: "Camp",
  squad: "Squad",
  players: "Players",
  kit: "Class",
  match: "Change map",
  settings: "Settings",
};
export const pauseTabs: Record<PauseKind, readonly PauseTab[]> = {
  solo: ["battle", "kit", "settings", "match"],
  training: ["camp", "settings", "match"],
  squad: ["battle", "squad", "kit", "settings"],
  battle: ["battle", "players", "kit", "settings"],
};
/** No page for his class in a mission that hands out its own guns. */
export const tabsFor = (kind: PauseKind, mission: MissionId | undefined) =>
  classCounts(mission, kind === "solo") ? pauseTabs[kind] : pauseTabs[kind].filter((tab) => tab !== "kit");
/** A squad at the camp: the sergeant hands out the kit and there is no battle to read. */
export const campTabs: readonly PauseTab[] = ["squad", "settings"];

/** Someone hit this recently is still being shot at. */
const underFireTicks = 6 * 30;
/** Online: how the soldier you left standing is getting on. */
export function soldierState(g: Game, p: Soldier = g.localPlayer): { text: string; tone: "calm" | "danger" } {
  if (p.hp <= 0)
    return outOfReinforcements(g, p)
      ? { text: "You died, and your side has no lives left", tone: "danger" }
      : { text: `You died. Back in ${Math.max(0, Math.ceil((p.respawnAt - g.tick) / 30))}s`, tone: "danger" };
  if (p.downed) return { text: "You're down. Go back now", tone: "danger" };
  const health = `Health: ${Math.ceil(p.hp)}`;
  if (p.lastHit && g.tick - p.lastHit.tick < underFireTicks) return { text: `You are being hit. ${health}`, tone: "danger" };
  return { text: `You can still be hit. ${health}`, tone: "calm" };
}

/** What your side has to do, in a sentence. */
export function battleOrders(g: Game): string {
  if (g.mission) return g.mission.orders;
  if (g.hold) {
    const h = g.hold,
      brings = waveName(g).toLowerCase();
    return h.phase === "build"
      ? `Wave ${h.wave} of ${h.waves} is coming${brings ? ` with ${brings}` : ""}. Build and get ready.`
      : `Hold against wave ${h.wave} of ${h.waves}: ${holdLeft(g)} still to beat.`;
  }
  if (g.offensive) {
    const phases = g.offensive.phases.length,
      phase = Math.min(g.offensive.phase + 1, phases),
      open = g.sectors.filter((s) => flagStatus(g, s) === "open").map((s) => s.id);
    const job = `${viewerOf(g) === g.offensive.attacker ? "take" : "defend"} ${open.length > 1 ? "flags" : "flag"} ${list(open)}.`;
    return g.offensive.lanes
      ? `${flagsTaken(g.offensive)} of ${g.sectors.length} flags taken: ${job} ${flagJobLine(g)} ${jobLine(g)}`.replace(/ +/g, " ").trim()
      : `Part ${phase} of ${phases}: ${job}`;
  }
  if (g.orders) return ordersLine(g);
  if (g.ctf) return g.ctf.overtime ? "Overtime: the next capture wins." : `Carry their flags home. First to ${g.scoreLimit} captures wins.`;
  if (g.scoring === "domination") return `Take and hold the flags. First to ${g.scoreLimit} points wins.`;
  return "Beat the enemy in the trenches. Every kill counts.";
}

const sentence = (s: string) => `${s[0]}${s.slice(1).toLowerCase()}`;
type Row = { id: string; name: string; note: string; tone: string };
/** Every flag or job of the battle and how it stands. */
export function objectiveRows(g: Game): Row[] {
  const [own] = ownThenEnemy(g);
  if (g.mission)
    return g.mission.goals
      .filter((q) => !q.place && q.id !== "jump")
      .map((q) => ({
        id: q.done ? "✓" : "",
        name: q.label,
        note: q.done ? "Done" : q.until !== undefined ? "In progress" : q.open ? "To do" : "Later",
        tone: q.done ? "done" : q.open ? "open" : "shut",
      }));
  if (g.ctf)
    return g.ctf.flags.map((f) => ({
      id: f.id,
      name: `${factions[factionFor(g.map, f.team)].name}'s flag`,
      note: { home: "On its stand", carried: "Being carried", dropped: "Dropped", restocking: "On its way back" }[f.state],
      tone: hue(g, f.team),
    }));
  if (g.scoring === "eliminations") return [];
  return shownFlags(g).map((s, i) => {
    const status = flagStatus(g, i),
      verb = objectiveVerb(g, g.sectors[i]),
      age = reportAge(g, s);
    const held = s.contested ? "Both sides here" : !s.owner ? "Nobody's" : s.owner === own ? "Yours" : "Enemy";
    return {
      id: s.id,
      name: s.name ?? `Flag ${s.id}`,
      note:
        status === "locked"
          ? g.orders
            ? "Not in this order"
            : `${held} · opens later`
          : status === "taken"
            ? "Taken for good"
            : flagJobTask(g, i)
              ? `${held} · ${sentence(flagJobTask(g, i)!)}`
              : verb
                ? `${held} · ${sentence(verb)}`
                : age === undefined
                  ? held
                  : `${held} · seen ${agoText(age)}`,
      tone: `${s.contested && status === "open" ? "contested" : s.owner ? hue(g, s.owner) : "neutral"}${status === "open" ? "" : " shut"}`,
    };
  });
}

const figure = (label: string, value: string | number) => `<li><b>${value}</b><span>${label}</span></li>`;
/** Your own battle: kills, points and where that puts you on your side. */
export function ownFiguresHTML(g: Game, p: Soldier = g.localPlayer) {
  const points = personalPoints(g, p),
    side = g.players.filter((q) => q.team === p.team),
    place = side.filter((q) => personalPoints(g, q) > points).length + 1;
  return `<ul class="pause-figures">${figure("Kills", p.kills)}${figure("Assists", p.assists ?? 0)}${figure("Deaths", p.deaths)}${
    g.scoring === "eliminations" ? "" : figure("Captures", p.captures)
  }${figure("Points", points)}${figure(`of ${side.length} on your side`, `${place}${ordinal(place)}`)}</ul>`;
}
const ordinal = (n: number) => (n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));

export function scoreLineHTML(g: Game, training?: TrainingSession) {
  if (training) return "";
  const [own, enemy] = ownThenEnemy(g),
    { ours, theirs, clock } = matchFigures(g),
    name = (team: Team) => escape(factions[factionFor(g.map, team)].name);
  const labels = g.hold ? ["Waves beaten", "Still to beat"] : [name(own), name(enemy)];
  // A mission is one job against the clock: no score to show.
  if (g.mission) return `<div class="pause-score mission"><span class="pause-clock">${clock}</span></div>`;
  return `<div class="pause-score"><span class="side blue"><small>${labels[0]}</small><b>${ours}</b></span><span class="pause-clock">${clock}</span><span class="side red"><b>${theirs}</b><small>${labels[1]}</small></span></div>`;
}

export function battleHTML(g: Game, table: string) {
  const rows = objectiveRows(g);
  return `<div class="pause-orders"><small>Your orders</small><p>${escape(battleOrders(g))}</p></div>
    ${
      rows.length
        ? `<ul class="pause-flags" aria-label="${g.mission ? "Jobs" : "Flags"}">${rows
            .map((r) => `<li class="${r.tone}">${r.id ? `<b>${r.id}</b>` : ""}<span>${escape(r.name)}<small>${r.note}</small></span></li>`)
            .join("")}</ul>`
        : ""
    }
    <h2 class="pause-head">Your battle</h2>${ownFiguresHTML(g)}
    <h2 class="pause-head">Both sides</h2>${table}`;
}

type Link = { connected: Presence; pings: readonly (number | null)[] };
const playerState = (p: Soldier, connected: boolean) =>
  !connected ? "Reconnecting" : p.hp <= 0 ? "Killed" : p.downed ? "Down" : `${Math.ceil(p.hp)} health`;
const pingHTML = (ping: number | null | undefined, connected: boolean) =>
  ping == null || !connected ? "" : `<span class="pause-ping ${linkQuality(ping)}">${Math.round(ping)} ms</span>`;
const tallyHTML = (p: Soldier) =>
  `<span class="pause-tally" title="Kills / assists / deaths">${p.kills} / ${p.assists ?? 0} / ${p.deaths}</span>`;

const ownNameHTML = (g: Game, p: Soldier) => {
  const name = rankedName(g.map, p);
  return name ? `<span class="pause-name">${escape(name)}</span>` : "";
};

/** The squad's four places: who is in, how they are doing, and the ones still open. */
export function squadHTML(g: Game, mine: number, humans: readonly number[], link: Link) {
  const seated = squadSeats.map((seat) => humans.includes(seat)),
    leader = squadLeader(seated);
  const cards = squadSeats.map((seat) => {
    const p = g.players[seat];
    if (!seated[seat] || !p)
      return `<li class="empty" data-open="${seat}"><b>Open place</b><small>A bot fights here until someone joins</small></li>`;
    const connected = seat === mine || !!link.connected[seat];
    const tags = [seat === mine ? "you" : "", seat === leader ? "squad leader" : "", p.team === g.players[mine]?.team ? "" : "other side"];
    return `<li class="${seat === mine ? "you" : ""}${p.hp <= 0 || p.downed || !connected ? " out" : ""}" data-seat="${seat}"><b>Player ${seat + 1}</b>${ownNameHTML(g, p)}${tags
      .filter(Boolean)
      .map((tag) => `<span class="tag">${tag}</span>`)
      .join(
        "",
      )}<small>${p.loadout && classCounts(g.map.mission?.id, false) ? `${kitName(p.loadout)} · ` : ""}${playerState(p, connected)}</small>${tallyHTML(p)}${
      seat === mine ? "" : pingHTML(link.pings[seat], connected)
    }</li>`;
  });
  return `<ul class="pause-squad" id="coop-roster">${cards.join("")}</ul>`;
}

/** A public battle's players: your side, then the enemy, each with a way to report them. */
export function playersHTML(g: Game, mine: number, humans: readonly number[], link: Link, reported: ReadonlySet<number>) {
  const own = g.players[mine]?.team ?? "blue";
  const row = (seat: number) => {
    const p = g.players[seat],
      connected = seat === mine || !!link.connected[seat];
    const tag = seat === mine ? "you" : p.team === own && playerSquad(seat) === playerSquad(mine) ? "your squad" : "";
    return `<li data-seat="${seat}"${seat === mine ? ' class="you"' : ""}><b>Player ${seat + 1}</b>${ownNameHTML(g, p)}${tag ? `<span class="tag">${tag}</span>` : ""}${tallyHTML(p)}${
      seat === mine ? "" : pingHTML(link.pings[seat], connected) + reportControlsHTML(seat, seatName(seat, p.name), reported.has(seat))
    }</li>`;
  };
  const side = (team: Team) => {
    const seats = humans.filter((seat) => g.players[seat]?.team === team);
    const bots = g.players.filter((p) => p.team === team).length - seats.length;
    return `<section class="${hue(g, team)}"><h2 class="pause-head">${escape(factions[factionFor(g.map, team)].name)} <small>${team === own ? "your side" : "the enemy"}</small></h2><ul>${
      seats.map(row).join("") || '<li class="empty">No players yet</li>'
    }</ul><p class="pause-bots">${bots} ${bots === 1 ? "bot fills" : "bots fill"} the other places</p></section>`;
  };
  return `<div class="pause-players">${ownThenEnemy(g).map(side).join("")}</div>`;
}

const sliders = [
  ["battleVolume", "Guns and explosions", 0, 1, 0.01],
  ["ambienceVolume", "Weather and distant front", 0, 1, 0.01],
  ["lookSpeed", phoneVisit.on ? "Look speed" : "Mouse look speed", lookSpeedRange.min, lookSpeedRange.max, lookSpeedRange.step],
  ["posterLook", "Poster strength", 0, 1, 0.01],
] as const;
const switches = [
  ["toggleAim", "Click once to aim, again to lower"],
  ["invertY", phoneVisit.on ? "Swap up and down" : "Invert mouse up and down"],
  ["toggleSprint", "Press once to keep sprinting"],
  ["soundCues", "Show sounds on screen"],
  ["killcam", "Show the killcam after a death"],
] as const;
const percent = (value: number) => `${Math.round(value * 100)}%`;
const slider = ([key, label, min, max, step]: (typeof sliders)[number], settings: ControlSettings) =>
  `<label class="pause-slider">${label}<input type="range" data-setting="${key}" min="${min}" max="${max}" step="${step}" value="${settings[key]}"><output>${percent(settings[key])}</output></label>`;
const check = ([key, label]: (typeof switches)[number], settings: ControlSettings) =>
  `<label class="pause-check"><input type="checkbox" data-setting="${key}"${settings[key] ? " checked" : ""}> ${label}</label>`;
/** The keys worth a glance in the middle of a battle. */
const shownKeys: readonly ControlAction[] = [
  "sprint",
  "crouch",
  "prone",
  "mantle",
  "reload",
  "melee",
  "grenade",
  "smoke",
  "interact",
  "emplace",
  "tactical",
  "glasses",
  "whistle",
  "order",
  "valour",
  "mask",
  "spot",
  "view",
  "scoreboard",
];
const onlineKeys: readonly ControlAction[] = ["salute", "rally"];
export const keysHTML = (settings: ControlSettings, online: boolean) =>
  `<dl class="pause-keys" id="pause-keys">${[...shownKeys, ...(online ? onlineKeys : [])]
    .map((action) => `<div><dt><kbd>${escape(keyLabel(settings.bindings[action]))}</kbd></dt><dd>${keyActions[action]}</dd></div>`)
    .join("")}</dl>`;

function settingsHTML(host: PauseHost) {
  const { briefing, settings } = host;
  return `<div class="pause-settings">
    <section><h2 class="pause-head">Sound</h2>
      <label class="pause-slider">Overall volume<input id="volume" type="range" min="0" max="100" value="${Math.round(briefing.audioVolume * 100)}"><output id="volume-level">${percent(briefing.audioVolume)}</output></label>
      ${slider(sliders[0], settings)}${slider(sliders[1], settings)}${check(switches[3], settings)}</section>
    <section><h2 class="pause-head">${phoneVisit.on ? "Looking around" : "Mouse and movement"}</h2>
      ${slider(sliders[2], settings)}${check(switches[0], settings)}${check(switches[1], settings)}${check(switches[2], settings)}</section>
    <section><h2 class="pause-head">Picture</h2>
      ${graphicsHTML(briefing)}
      ${comicLook() ? "" : slider(sliders[3], settings)}
      <label class="pause-select">HUD text size <select id="pause-hud-scale">${hudScales
        .map((s) => `<option value="${s}"${s === settings.hudScale ? " selected" : ""}>${s === 1 ? "Standard" : percent(s)}</option>`)
        .join("")}</select></label>
      ${check(switches[4], settings)}</section>
    <section class="wide"><h2 class="pause-head">Keys <button type="button" class="secondary" id="controls-settings">Change keys and more settings</button></h2>
      ${keysHTML(settings, host.kind === "squad" || host.kind === "battle")}</section>
  </div>`;
}

export interface PauseHost {
  readonly kind: PauseKind;
  readonly briefing: BriefingHost;
  readonly settings: ControlSettings;
  readonly saveSettings: () => void;
  readonly game: Game;
  readonly training: TrainingSession | undefined;
  /** This page's seat online. */
  readonly seat: number;
  readonly room: string | null;
  readonly reported: Set<number>;
  readonly report: (seat: number, reason: string) => boolean;
  readonly invite: () => string;
  /** Saves what just happened as a video (clip-view.ts). */
  readonly clip?: { html: () => string; bind: (page: ParentNode) => void };
  readonly table: () => string;
  readonly battlefields: () => string;
  readonly kitCaption: string;
  readonly resume: () => void;
  readonly redeploy: () => void;
  readonly restart: () => void;
  readonly restartCourse: () => void;
  readonly leave: () => void;
  /** Leaving goes back to the lobby of the squad this player came with. */
  readonly homeSquad?: boolean;
  /** An F9 recording of an online battle. On a Mac the key alone may never reach the page. */
  readonly recording?: { on: () => boolean; save: () => void };
  /** A squad at Basic training (src/coop/drill.ts). */
  readonly drill?: boolean;
}

const refreshMs = 500;
/** Asked twice, a way out says what it costs the first time. */
const confirmMs = 5000;

let current: { page: HTMLElement; host: PauseHost; timer?: ReturnType<typeof setInterval> } | undefined;
let openTab: PauseTab | undefined;

/** Resumed or replaced: the next pause opens on the battle again. */
export function closePause() {
  if (current?.timer) clearInterval(current.timer);
  current = undefined;
  openTab = undefined;
}

/** Whether the battle is behind this page now. */
export const pausePageOpen = () => !!current?.page.isConnected;

export function pausePage(host: PauseHost) {
  const { briefing, kind, game: g } = host;
  const online = kind === "squad" || kind === "battle",
    training = host.training,
    map = g.map,
    tabs = host.drill ? campTabs : tabsFor(kind, map.mission?.id);
  // Losing focus pauses again over an open page: keep the player's place.
  const tab = openTab && tabs.includes(openTab) ? openTab : tabs[0];
  if (current?.timer) clearInterval(current.timer);
  const redeployable = g.localPlayer.hp > 0 && reinforcementsLeft(g, g.localPlayer.team);
  const info = (battlefieldInfo as Record<string, { setting: string } | undefined>)[map.id];
  const eyebrow = { solo: "Solo battle", training: "Training", squad: host.drill ? "Training" : "Co-op squad", battle: "Public battle" }[
    kind
  ];
  const note = host.drill
    ? "The others wait for you at the next step."
    : online
      ? "The battle goes on. You can still be hit."
      : training
        ? training.basic || training.shoot
          ? "Carry on, or pick something else to do."
          : "Carry on with your exercise, or pick another."
        : "The battle is stopped.";
  const action = (id: string, label: string, confirm = "", attributes = "") =>
    `<button type="button" class="secondary" id="${id}"${confirm ? ` data-confirm="${confirm}"` : ""}${attributes}>${label}</button>`;
  const actions = training
    ? action("restart", training.basic ? "Start again" : training.shoot ? "Run it again" : "Restart exercise") +
      (training.shoot ? "" : action("restart-trial", "Run the shoot house")) +
      action("headquarters", "Leave training")
    : online
      ? action("save-recording", "Save recording", "", " hidden") +
        action(
          "leave-room",
          host.homeSquad ? "Back to your squad" : kind === "battle" ? "Leave battle" : "Leave squad",
          "Leave now? Press again",
        )
      : action(
          "redeploy",
          "Start over from base",
          "",
          redeployable
            ? ' title="You die and come back at your base in a few seconds"'
            : ` disabled title="${g.localPlayer.hp <= 0 ? "You are already on your way back" : "Your side has no lives left"}"`,
        ) +
        action("restart", "Restart battle", "Lose this battle? Press again") +
        action("headquarters", "Leave battle", "Leave now? Press again");
  const panels: Partial<Record<PauseTab, () => string>> = {
    battle: () => `${host.clip?.html() ?? ""}<div data-live="battle">${battleHTML(g, host.table())}</div>`,
    camp: () => briefing.trainingPack!.trainingMenu(training!, true),
    squad: () => `${inviteHTML(host, "Your squad", "Send the link to a friend. They join you right away.")}<div data-live="squad"></div>`,
    players: () =>
      `${inviteHTML(host, "Players in this battle", "Send the link to a friend to bring them into this battle, if there is room.")}<div data-live="players"></div>
      <p class="pause-fine">A report asks everyone in the battle to vote. If enough say yes, that player is removed from this battle.</p>`,
    kit: () =>
      `<div id="kit-slot"></div><p class="pause-fine"><a href="${publicAsset("armory/")}" target="_blank" rel="noopener">See every weapon ↗</a></p>`,
    settings: () => settingsHTML(host),
    match: () =>
      `${training ? "" : '<h2 class="pause-head">This battle</h2><div class="match-options" id="match-options"></div>'}
      <h2 class="pause-head">Change map <small>Picking a map ends this ${training ? "exercise" : "battle"}</small></h2>${host.battlefields()}`,
  };
  const menu = briefing.el("menu");
  menu.classList.remove("hidden");
  menu.innerHTML = `<section class="panel pause-page ${kind}" role="dialog" aria-modal="true" aria-labelledby="pause-title" style="--hero:url('${publicAsset(`covers/${map.id}.webp`)}')">
    <div class="pause-rail">
      <div class="pause-title"><span class="eyebrow">${eyebrow}</span><h1 id="pause-title" tabindex="-1">${online ? "Menu" : "Paused"}</h1><p>${note}</p></div>
      <button id="primary"><b>Resume</b> <kbd>${inputNames.pad?.pause ?? "Esc"}</kbd></button>
      ${training ? "" : musicHTML}
      <div class="pause-tabs" role="tablist" aria-label="Pause page" aria-orientation="vertical">${tabs
        .map(
          (id) =>
            `<button type="button" role="tab" id="pause-tab-${id}" data-tab="${id}" aria-controls="pause-panel-${id}">${training && id === "match" ? "Go to a battle" : tabNames[id]}</button>`,
        )
        .join("")}</div>
      <div class="pause-actions">${actions}</div>
    </div>
    <div class="pause-main">
      <div class="pause-top"><div class="pause-where"><b>${escape(map.name)}</b>${info ? `<small>${info.setting}</small>` : ""}</div><div data-live="score"></div>${
        online
          ? '<div class="pause-online"><p class="pause-live" data-live="soldier" role="status"></p><p class="pause-link"></p></div>'
          : ""
      }</div>
      ${slowBattle.html}
      ${tabs
        .map(
          (id) =>
            `<div class="pause-panel" role="tabpanel" id="pause-panel-${id}" aria-labelledby="pause-tab-${id}" tabindex="0">${panels[id]!()}</div>`,
        )
        .join("")}
    </div>
  </section>`;
  const page = menu.querySelector<HTMLElement>(".pause-page")!;
  current = { page, host };
  bindTabs(page, tab);
  bindActions(page, host);
  host.clip?.bind(page);
  bindSettings(briefing);
  bindOwnSettings(page, host);
  if (training) {
    briefing.trainingPack!.bindTrainingMenu(page, training, {
      changed: () => {
        briefing.trainingReset = true;
        page.querySelector("#primary b")!.textContent = "Start";
      },
      refill: () => {
        if (briefing.trainingReset || g.localPlayer.hp <= 0) briefing.start();
        else {
          training.resupply(g);
          briefing.resume();
        }
      },
      restart: () => briefing.start(),
      friend: briefing.trainWithFriend,
    });
  } else {
    bindMusic(briefing);
  }
  if (!training && !host.drill) {
    const picker = briefing.addLoadoutChoice(briefing.chosenLoadout, host.kitCaption);
    picker.onchange = () => briefing.chooseKit(picker.value);
    if (online) picker.setTanks(g.tanks.enabled);
    if (online) picker.setSpies(spiesFull(g, g.localPlayer));
    else {
      briefing.chosenLoadout = picker.value;
      addMatchOptions(briefing, picker);
    }
  }
  if (online) {
    bindPauseInvite(page, host);
    page.addEventListener("click", (e) => {
      const button = (e.target as Element).closest<HTMLButtonElement>(".report-button");
      if (!button || !host.report(Number(button.dataset.seat), button.dataset.reason ?? "")) return;
      button.closest("details")!.open = false;
      refreshPause();
    });
    current.timer = setInterval(refreshPause, refreshMs);
  }
  refreshPause();
  // On a controller one press of its first button goes straight back.
  page.querySelector<HTMLElement>(pads.active ? "#primary" : "#pause-title")!.focus({ preventScroll: true });
}

const written = new WeakMap<Element, string>();
function write(page: HTMLElement, name: string, html: string) {
  const at = page.querySelector<HTMLElement>(`[data-live="${name}"]`);
  if (!at || written.get(at) === html) return;
  written.set(at, html);
  const next = document.createElement("div");
  next.innerHTML = html;
  patchChildren(at, next);
}
// Changes only what differs, so a button half pressed or in focus stays where
// it is while the numbers around it move.
function patchChildren(now: Node, next: Node) {
  const from = Array.from(now.childNodes),
    to = Array.from(next.childNodes);
  to.forEach((node, i) => {
    const old = from[i];
    if (!old) now.appendChild(node);
    else if (old.nodeType !== node.nodeType || old.nodeName !== node.nodeName) now.replaceChild(node, old);
    else if (old instanceof Element && node instanceof Element) {
      for (const { name } of Array.from(old.attributes)) if (!node.hasAttribute(name)) old.removeAttribute(name);
      for (const { name, value } of Array.from(node.attributes)) if (old.getAttribute(name) !== value) old.setAttribute(name, value);
      patchChildren(old, node);
    } else if (old.nodeValue !== node.nodeValue) old.nodeValue = node.nodeValue;
  });
  for (const old of from.slice(to.length)) now.removeChild(old);
}
/** Brings what the page shows of the battle up to date; a solo battle stands still behind it. */
export function refreshPause() {
  if (!current) return;
  const { page, host } = current,
    { game: g, kind } = host;
  if (!page.isConnected) {
    closePause();
    return;
  }
  write(page, "score", host.drill ? "" : scoreLineHTML(g, host.training));
  if (kind === "solo" || host.training) return;
  page.querySelector<HTMLElement>("#save-recording")!.hidden = !host.recording?.on();
  const state = soldierState(g),
    live = page.querySelector<HTMLElement>('[data-live="soldier"]')!;
  live.classList.toggle("danger", state.tone === "danger");
  if (live.textContent !== state.text) live.textContent = state.text;
  const stats = coopState.client?.connection(performance.now()),
    line = stats && connectionText(stats, []),
    shown = page.querySelector<HTMLElement>(".pause-link")!;
  shown.dataset.quality = line?.quality ?? "";
  const said = line?.warning || (stats?.latencyMs === undefined ? "" : `Connection ${Math.round(stats.latencyMs)} ms`);
  if (shown.textContent !== said) shown.textContent = said;
  if (tabOpen(page, "battle")) write(page, "battle", battleHTML(g, host.table()));
  const link = { connected: coopState.connected, pings: coopState.pings };
  if (tabOpen(page, "squad")) write(page, "squad", squadHTML(g, host.seat, coopState.humans, link));
  // Half way through a report the list stands still, so the player in question stays put.
  if (tabOpen(page, "players") && !page.querySelector(".report-player[open]"))
    write(page, "players", playersHTML(g, host.seat, coopState.humans, link, host.reported));
}
const tabOpen = (page: HTMLElement, id: PauseTab) => page.querySelector<HTMLElement>(`#pause-panel-${id}`)?.hidden === false;

function bindTabs(page: HTMLElement, first: PauseTab) {
  const tabs = Array.from(page.querySelectorAll<HTMLButtonElement>("[role=tab]"));
  const show = (id: PauseTab, focus = false) => {
    openTab = id;
    for (const tab of tabs) {
      const on = tab.dataset.tab === id;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      page.querySelector<HTMLElement>(`#pause-panel-${tab.dataset.tab}`)!.hidden = !on;
      if (on && focus) tab.focus();
    }
    refreshPause();
  };
  tabs.forEach((tab, i) => {
    tab.onclick = () => show(tab.dataset.tab as PauseTab);
    tab.onkeydown = (e) => {
      const to = (
        { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 } as Record<
          string,
          number | undefined
        >
      )[e.key];
      if (to === undefined) return;
      e.preventDefault();
      show(tabs[(to + tabs.length) % tabs.length].dataset.tab as PauseTab, true);
    };
  });
  show(first);
}

function bindActions(page: HTMLElement, host: PauseHost) {
  const on = (id: string, act: () => void) => {
    const button = page.querySelector<HTMLButtonElement>(`#${id}`);
    if (!button) return;
    const label = button.textContent!,
      ask = button.dataset.confirm;
    let timer: ReturnType<typeof setTimeout> | undefined;
    button.onclick = () => {
      if (!ask || button.classList.contains("asking")) {
        act();
        return;
      }
      button.classList.add("asking");
      button.textContent = ask;
      clearTimeout(timer);
      timer = setTimeout(() => {
        button.classList.remove("asking");
        button.textContent = label;
      }, confirmMs);
    };
  };
  on("primary", host.resume);
  on("redeploy", host.redeploy);
  on("restart", host.restart);
  on("restart-trial", host.restartCourse);
  on("headquarters", host.leave);
  on("leave-room", host.leave);
  on("save-recording", () => {
    host.recording?.save();
    refreshPause();
  });
}

const inviteHTML = (host: PauseHost, title: string, about: string) =>
  `<div class="pause-invite"><div><h2 class="pause-head">${title}${host.kind === "squad" ? ` <small>${escape(squadCode(host.room ?? "") ?? "")}</small>` : ""}</h2><p>${about}</p></div>
    <button type="button" id="pause-invite">Invite a friend</button><input id="pause-invite-url" type="text" aria-label="Invite link" readonly hidden><span id="pause-invite-status" role="status"></span></div>`;
const bindPauseInvite = (page: HTMLElement, host: PauseHost) =>
  bindInvite({
    button: page.querySelector<HTMLButtonElement>("#pause-invite")!,
    field: page.querySelector<HTMLInputElement>("#pause-invite-url")!,
    said: page.querySelector<HTMLElement>("#pause-invite-status")!,
    link: host.invite,
  });

/** How long the battle stays in view after an arrow key moves the slider. */
const lookMs = 900;
/** The picture changes as the slider moves, with the rest of the page out of its way. */
function showLook(page: HTMLElement, input: HTMLInputElement, save: () => void) {
  let held = false,
    timer: ReturnType<typeof setTimeout> | undefined;
  const hide = () => {
    held = false;
    clearTimeout(timer);
    page.classList.remove("looking");
  };
  const look = () => {
    page.classList.add("looking");
    clearTimeout(timer);
    if (!held) timer = setTimeout(hide, lookMs);
  };
  input.addEventListener("pointerdown", () => {
    held = true;
    look();
  });
  for (const end of ["pointerup", "pointercancel", "blur"]) input.addEventListener(end, hide);
  input.addEventListener("input", () => {
    look();
    save();
  });
}
function bindOwnSettings(page: HTMLElement, host: PauseHost) {
  const { settings } = host;
  const volume = page.querySelector<HTMLInputElement>("#volume")!;
  volume.addEventListener("input", () => {
    page.querySelector("#volume-level")!.textContent = `${volume.value}%`;
  });
  for (const input of Array.from(page.querySelectorAll<HTMLInputElement>("input[data-setting]"))) {
    if (input.type === "checkbox") {
      const key = input.dataset.setting as (typeof switches)[number][0];
      input.onchange = () => {
        settings[key] = input.checked;
        host.saveSettings();
      };
      continue;
    }
    const key = input.dataset.setting as (typeof sliders)[number][0];
    input.oninput = () => {
      settings[key] = Number(input.value);
      (input.nextElementSibling as HTMLElement).textContent = percent(settings[key]);
    };
    input.onchange = () => host.saveSettings();
    if (key === "posterLook") showLook(page, input, host.saveSettings);
  }
  const scale = page.querySelector<HTMLSelectElement>("#pause-hud-scale")!;
  scale.onchange = () => {
    settings.hudScale = Number(scale.value) as HudScale;
    host.saveSettings();
  };
}
/** The settings changed elsewhere (the Controls panel): the page follows. */
export function syncPauseSettings() {
  if (!current) return;
  const { page, host } = current,
    { settings } = host;
  for (const input of Array.from(page.querySelectorAll<HTMLInputElement>("input[data-setting]"))) {
    if (input.type === "checkbox") input.checked = settings[input.dataset.setting as (typeof switches)[number][0]];
    else {
      const value = settings[input.dataset.setting as (typeof sliders)[number][0]];
      input.value = String(value);
      (input.nextElementSibling as HTMLElement).textContent = percent(value);
    }
  }
  const scale = page.querySelector<HTMLSelectElement>("#pause-hud-scale");
  if (scale) scale.value = String(settings.hudScale);
  const keys = page.querySelector("#pause-keys");
  if (keys) keys.outerHTML = keysHTML(settings, host.kind === "squad" || host.kind === "battle");
}
