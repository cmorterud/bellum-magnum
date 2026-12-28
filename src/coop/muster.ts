import { coopCampIds, squadSeats, squadLeader as firstSeat, type CoopSetup, type Presence } from "./protocol";

// The squad's muster: one screen, before the first round and between rounds,
// that says at a glance who is in (each seat, its army, kit and whether they
// are ready, empty places held by bots), what the squad will fight (the
// battlefield with its picture, mode, army, bot difficulty, size, tanks and
// rain), the squad's code and listing, and what to do next.

/** A battlefield as the muster offers it. */
/** A battlefield the leader can pick: its armies, its co-op modes (its own first) and what it fields. */
export interface MusterMap {
  id: string;
  name: string;
  sides: { blue: string; red: string };
  preview: string;
  modes: { id: string; label: string }[];
  size: number;
  tanks: boolean;
  rain: boolean;
}
export type MusterView = {
  phase: "muster" | "rematch";
  localSeat: number;
  seated: Presence;
  ready: Presence;
  /** Seats whose player is reconnecting or reloading. */
  away: Presence;
  /** Each seat's kit, as its name in this army. */
  kits: (string | null)[];
  setup: CoopSetup;
  listed: boolean;
  code?: string;
  /** Each seat's player by rank and name (src/player-look.ts), where his page has said it. */
  names?: readonly (string | undefined)[];
};
/** The squad is at the camp, for Basic training: no sides, classes or bots to choose. */
export const atCamp = (setup: Pick<CoopSetup, "map">) => coopCampIds.includes(setup.map);
const nameIn = (v: Pick<MusterView, "names">, seat: number) => v.names?.[seat] ?? `Player ${seat + 1}`;
/** The squad leader: the first seat whose player is here, not one held for a reloading page. */
export const musterLeader = (v: Pick<MusterView, "seated" | "away">) => firstSeat(v.seated.map((on, seat) => on && !v.away[seat]));
const difficultyNames: Record<string, string> = { recruit: "Easy", regular: "Normal", veteran: "Hard" };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The frame; its parts fill in as the squad's news arrives. */
export function musterHTML(statusId: string, battle = false) {
  return `<section class="muster${battle ? " battle" : ""}" id="coop-muster" aria-label="Lobby">
    <header class="muster-head"><div class="muster-title"><div class="eyebrow">${battle ? "PVP BATTLE" : "CO-OP SQUAD"}</div><h2>${battle ? "Next battle" : "Lobby"}</h2></div>
      <div class="muster-code" id="muster-code"></div>
      <div class="muster-share"><button type="button" class="secondary" id="muster-invite">Copy invite link</button>
        <input id="muster-invite-url" type="text" aria-label="Squad invite link" readonly hidden><span id="muster-invite-status" role="status"></span></div>
      <label class="muster-listed"><input type="checkbox" id="muster-listed"> <span>Let anyone join</span></label>
    </header>
    <div class="muster-ballot" id="muster-ballot" hidden></div>
    <div class="muster-body"><div class="muster-seats" id="muster-seats"></div><aside class="muster-match" id="muster-match"></aside></div>
    <p class="muster-status" id="${statusId}" role="status"></p>
  </section>`;
}

/** The squad's code, which every member's page shows the same. */
export function musterCodeHTML(code?: string) {
  return code ? `Squad <b class="squad-code">${esc(code)}</b><small>Your squad's name</small>` : "";
}

/** Every seat: the players in it, or an open place a bot fills. */
export function musterSeatsHTML(v: MusterView, army: string | ((seat: number) => string)) {
  const armyName = (seat: number) => (typeof army === "string" ? army : army(seat));
  const leader = musterLeader(v),
    camp = atCamp(v.setup);
  const count = v.seated.filter(Boolean).length;
  const rows = squadSeats
    .map((seat) => {
      if (!v.seated[seat])
        return `<tr class="open" data-open="${seat}"><td class="mark"></td><th scope="row">Open place</th><td>${esc(armyName(seat))}</td><td>${camp ? "" : "Bot"}</td><td><span class="pill open">${camp ? "for a friend" : "a bot plays for now"}</span></td></tr>`;
      const tags = [seat === v.localSeat ? "you" : "", seat === leader ? "squad leader" : ""]
        .filter(Boolean)
        .map((t) => `<span class="tag">${t}</span>`)
        .join("");
      const state = v.away[seat]
        ? ["away", "reconnecting"]
        : v.ready[seat]
          ? ["ready", "ready"]
          : ["choosing", v.phase === "muster" ? "not ready" : "choosing"];
      return (
        `<tr class="${seat === v.localSeat ? "you" : ""}" data-seat="${seat}"><td class="mark" aria-hidden="true">${seat === leader ? "★" : ""}</td>` +
        `<th scope="row"><b>${esc(nameIn(v, seat))}</b>${tags}</th><td>${esc(armyName(seat))}</td><td>${camp ? "Recruit" : esc(v.kits[seat] ?? "")}</td>` +
        `<td><span class="pill ${state[0]}">${state[1]}</span></td></tr>`
      );
    })
    .join("");
  return (
    `<section class="squad-roster" id="coop-roster" aria-label="Your squad"><h3>Soldiers · <span class="squad-count">${count} of ${squadSeats.length}</span> in</h3>` +
    `<table class="muster-table"><thead><tr><th></th><th scope="col">Player</th><th scope="col">Army</th><th scope="col">Class</th><th scope="col">Status</th></tr></thead><tbody>${rows}</tbody></table>` +
    `<p class="muster-note">${camp ? "" : "Bots fill the open places. "}Friends can join at any time.</p>${
      // A squad's own room can go looking for strangers; a private test room can't.
      leader === v.localSeat && v.code
        ? `<div class="muster-online"><button type="button" class="secondary" id="coop-online">Fight online together</button><small>Takes everyone here into a battle against other players, all on one side.</small></div>`
        : ""
    }</section>`
  );
}

/** Hold the Line is a handful against waves; every other mode has two equal sides. */
export const musterSize = (mode: string, size: number) => (mode === "hold" ? "10 men v ten waves" : `${size} v ${size}`);

/** The match: the leader's choices, or what the leader chose. */
export function musterMatchHTML(v: MusterView, maps: MusterMap[], leads: boolean) {
  const map = maps.find((m) => m.id === v.setup.map) ?? maps[0];
  const mode = map.modes.find((m) => m.id === v.setup.mode) ?? map.modes[0];
  // Modes the whole squad plays from one side.
  const only = mode.id === "hold" || mode.id === "mission";
  const leader = Number(musterLeader(v) ?? v.localSeat) || 0;
  const options = <T extends { id: string; label: string }>(list: T[], chosen: string) =>
    list.map((o) => `<option value="${esc(o.id)}"${o.id === chosen ? " selected" : ""}>${esc(o.label)}</option>`).join("");
  const field = (label: string, value: string, control: string, battle = true) =>
    `<div class="muster-field${battle ? " battle-only" : ""}"><dt>${label}</dt><dd>${leads ? control : esc(value)}</dd></div>`;
  const sides = [
    { id: "blue", label: map.sides.blue },
    { id: "red", label: map.sides.red },
  ];
  const levels = Object.entries(difficultyNames).map(([id, label]) => ({ id, label }));
  const yesNo = (on: boolean, offered: boolean) => (offered ? (on ? "On" : "Off") : "Not here");
  return (
    `<div class="muster-preview" style="--preview:url('${esc(encodeURI(map.preview))}')" role="img" aria-label="${esc(map.name)}"></div>` +
    `<h3>The match</h3><dl id="coop-next-fields" class="muster-fields${atCamp(v.setup) ? " camp" : ""}">` +
    field(
      "Map",
      map.name,
      `<select id="coop-next-map">${options(
        maps.map((m) => ({ id: m.id, label: m.name })),
        map.id,
      )}</select>`,
      false,
    ) +
    field(
      "Mode",
      mode.label,
      `<select id="coop-next-mode"${map.modes.length < 2 ? " disabled" : ""}>${options(map.modes, mode.id)}</select>`,
      false,
    ) +
    field(
      v.setup.versus ? "Player 1's army" : "Your army",
      v.setup.side === "red" ? map.sides.red : map.sides.blue,
      `<select id="coop-next-side"${only ? " disabled" : ""}>${options(sides, v.setup.side)}</select>`,
    ) +
    field(
      "Squad",
      v.setup.versus ? "Split: players 2 and 4 fight you" : "Together",
      `<select id="coop-next-split"${only ? " disabled" : ""}>${options(
        [
          { id: "together", label: "Together" },
          { id: "split", label: "Split: players 2 and 4 fight you" },
        ],
        v.setup.versus ? "split" : "together",
      )}</select>`,
    ) +
    field(
      "Bot difficulty",
      (levels.find((l) => l.id === v.setup.difficulty) ?? levels[1]).label,
      `<select id="coop-next-difficulty">${options(levels, v.setup.difficulty)}</select>`,
    ) +
    `<div class="muster-field battle-only"><dt>Size</dt><dd id="coop-next-size">${musterSize(mode.id, map.size)}</dd></div>` +
    `<div class="muster-field battle-only"><dt>Tanks</dt><dd>${yesNo(v.setup.tanks, map.tanks)}</dd></div>` +
    `<div class="muster-field battle-only"><dt>Rain</dt><dd>${yesNo(v.setup.rain, map.rain)}</dd></div></dl>` +
    (leads ? `<button type="button" class="secondary" id="coop-next-go" hidden>Go there</button>` : "") +
    `<small id="coop-next-note">${leads ? `You are the leader. Change anything, then take everyone there.` : `${esc(nameIn(v, leader))} is the leader and picks the match.`}</small>`
  );
}

/** What the squad is waiting for, in one line. */
export function musterStatus(v: MusterView) {
  const others = squadSeats.filter((s) => v.seated[s] && s !== v.localSeat);
  const away = others.filter((s) => v.away[s]);
  const unready = squadSeats.filter((s) => v.seated[s] && !v.away[s] && !v.ready[s]);
  if (!v.ready[v.localSeat]) {
    if (!others.length)
      return v.phase === "muster"
        ? "Send your friends the link. Or press Ready to start now. They can join later."
        : "Press Ready for the next round.";
    return unready.length === 1
      ? "Everyone else is ready. Press Ready to start."
      : atCamp(v.setup)
        ? "Press Ready when you are."
        : "Pick your class, then press Ready.";
  }
  if (unready.length) return `You’re ready · Waiting for ${unready.map((s) => nameIn(v, s)).join(", ")}`;
  // A seat held for a reloading page doesn't hold the start: they drop in.
  return away.length
    ? `Everyone here is ready. Starting. ${away.map((s) => nameIn(v, s)).join(", ")} can join later…`
    : "Everyone is ready. Starting…";
}
