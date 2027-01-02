import { coopState } from "./coop-state";
import { fetchPresetShapes } from "./preset-shapes";
import { buttons } from "./buttons";
import type { MapDefinition } from "../map";
import { gunAim, mountedGun } from "../emplacements";
import { applyCoopDestruction, applyCoopSnapshot, CoopClient } from "../coop/client";
import { type CoopHud, mates } from "../coop/hud";
import { isSquadRoom, squadCode } from "../coop/squads";
import {
  coopMapNames,
  coopSeats,
  coopSetup,
  seatSide,
  seatSides,
  readDifficulty,
  readCoopMode,
  roomPattern,
  type CoopMapId,
  type CoopSetup,
  type Looks,
  type Presence,
  type RoomMessage,
} from "../coop/protocol";
import { showBallot, showBallotResult } from "../coop/ballot-view";
import {
  atCamp,
  musterCodeHTML,
  musterHTML,
  musterLeader,
  musterMatchHTML,
  musterSeatsHTML,
  musterSize,
  musterStatus,
  type MusterMap,
  type MusterView,
} from "../coop/muster";
import type { NetProfileRecorder } from "../coop/net-profile";
import { seatName, voteLine } from "../coop/fair-play";
import { inputNames, padVoteKeys } from "../input-names";
import { issueKit } from "../personal-kit";
import { type PlayerLook, rankedNames, ribbonsOf, wornOf } from "../player-look";
import { rankedName } from "../ranked-name";
import { rememberRemovedFrom } from "../coop/squads";
import type { CoopVoices } from "../coop/salute";
import { countEvent } from "../analytics";
import { battlePerformance } from "../engine/battle-performance";
import { factions, factionFor, type Loadout } from "../loadouts";
import { type LoadoutPicker, kitDetail } from "../loadout-picker";
import { classCounts } from "../missions/brief";
import { coverProgress, liftCoverToScreen } from "../loading-cover";
import type { Renderer } from "../rendering";
import { Game } from "../simulation";
import { ListenedCollision } from "../collision-world";
import { mantleLook } from "../movement";
import type { Event, Difficulty } from "../sim-types";
import { BattleAudio } from "../battle-audio";
import type { BattlefieldFeedback } from "../battlefield";
import type { HitFeel } from "./hit-feel";
import type { TrainingPack } from "../training-pack";
import type { RoundHonours } from "../round-honours";

// What these read and write of the page's state (src/main.ts).
export interface CoopSessionHost {
  accumulator: number;
  audio: BattleAudio | undefined;
  readonly autoJoin: boolean;
  readonly battlefield: BattlefieldFeedback;
  readonly bindMuster: () => void;
  chosenLoadout: Loadout;
  readonly clear: () => void;
  readonly hitFeel: Pick<HitFeel, "arrived" | "reset">;
  readonly coopEndpoint: string | undefined;
  readonly coopHud: CoopHud | undefined;
  readonly coopMapFor: (id: unknown) => MapDefinition | undefined;
  readonly coopRallyVoices: CoopVoices;
  readonly coopRoom: string | null;
  coopRoomSetup: CoopSetup | undefined;
  coopRoomTeamSize: number;
  readonly coopSaluteVoices: CoopVoices;
  readonly difficulty: Difficulty;
  readonly el: (id: string) => HTMLElement;
  game: Game;
  readonly handle: (e: Event) => void;
  readonly headquarters: () => string;
  readonly leaveFor: (query: URLSearchParams, eyebrow: string, replace?: boolean) => void;
  loadoutPicker: LoadoutPicker | undefined;
  readonly map: MapDefinition;
  readonly menu: (title: string, subtitle: string, button: string, action: () => void, extra?: string) => void;
  musterLast: MusterView | undefined;
  readonly musterMaps: () => MusterMap[];
  readonly netProfile: NetProfileRecorder | undefined;
  readonly netProfileAuto: boolean;
  nextPicking: boolean;
  readonly openCoopSetup: (
    mapId: string,
    side: "blue" | "red",
    message: string,
    mode?: import("../coop/protocol").CoopMode,
    versus?: boolean,
  ) => void;
  readonly pageCoopMode: import("../coop/protocol").CoopMode;
  readonly pageCoopSetup: () => CoopSetup;
  readonly pageVersus: boolean;
  readonly params: URLSearchParams;
  readonly party?: import("../coop/party-id").Party;
  paused: boolean;
  pitch: number;
  readonly ownLook: () => PlayerLook | undefined;
  readonly playerSide: () => "blue" | "red";
  readonly presentMatch: (operationStart: number | undefined, walkingKeys: readonly string[]) => void;
  readonly rainOn: boolean;
  readonly renderer: Renderer;
  readonly saveNetProfile: (reason: string) => void;
  onlineHonours: RoundHonours | undefined;
  readonly hearHorde: () => void;
  readonly showCoopDebrief: () => void;
  readonly sound: (freq: number, length?: number, volume?: number) => void;
  readonly squadOpen: () => boolean;
  readonly startNetProfile: () => void;
  started: boolean;
  readonly tanksOn: boolean;
  readonly trainingPack: TrainingPack | undefined;
  yaw: number;
}

export function joinCoop(host: CoopSessionHost) {
  if (coopState.client) return;
  const status = host.el("coop-status");
  const primary = host.el("primary") as HTMLButtonElement;
  const kit = host.loadoutPicker!;
  if (!host.coopEndpoint || !host.coopRoom || !roomPattern.test(host.coopRoom)) {
    liftCoverToScreen();
    status.textContent = "Open a configured co-op room.";
    return;
  }
  primary.disabled = true;
  kit.disabled = true;
  countEvent("coop/join");
  status.textContent = "Connecting to your squad…";
  coverProgress(1, "Joining the battle");
  host.audio ??= new BattleAudio();
  void host.audio.prepareCoopVoices();
  host.audio.resume();
  let url: URL;
  try {
    url = new URL(`/coop/${host.coopRoom}`, host.coopEndpoint);
  } catch {
    primary.disabled = false;
    kit.disabled = false;
    liftCoverToScreen();
    status.textContent = "The co-op server address is invalid.";
    return;
  }
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  const listed =
    isSquadRoom(host.coopRoom) && ((document.getElementById("squad-open") as HTMLInputElement | null)?.checked ?? host.squadOpen());
  let lobbySeated: Presence | undefined;
  const client = new CoopClient(
    url,
    host.chosenLoadout,
    {
      waiting: (seat) => {
        status.textContent = "Send your friends the link. Or press Ready to start now.";
        showBriefingMuster(host, "muster");
      },
      state: ({ state: snapshot, local, events, connected, pings, history, idle, vote, honours }, newRound) => {
        coopState.drill = snapshot.drill && new host.trainingPack!.SquadCourse(snapshot.drill, client.seat!);
        coopState.vote = snapshot.phase === "playing" ? vote : undefined;
        // From the snapshot: the first one comes before this page has a game.
        dressPlayers(snapshot.looks);
        const nameOf = (id: number) =>
          rankedName(
            host.map,
            snapshot.players.find((p) => p.id === id),
          );
        host.coopHud?.vote(
          coopState.vote &&
            voteLine(coopState.vote, seatName(coopState.vote.target, nameOf(coopState.vote.target)), inputNames.pad && padVoteKeys),
        );
        host.coopRoomSetup = snapshot.setup;
        host.coopRoomTeamSize = snapshot.teamSize;
        if (host.netProfileAuto && newRound && snapshot.phase === "playing" && !host.netProfile?.recording) host.startNetProfile();
        coopState.pings = pings ?? coopSeats.map(() => null);
        coopState.humans = snapshot.humans ?? coopSeats;
        coopState.rallies = snapshot.rallies;
        coopState.spots = snapshot.spots ?? [];
        coopState.rallyTicks = coopSeats.map((seat) => coopState.rallies[seat]?.tick ?? -1);
        if (newRound || !coopState.connected[client.seat!]) {
          host.coopSaluteVoices.reset(snapshot.salutes);
          host.coopRallyVoices.reset(coopState.rallyTicks);
        }
        coopState.connected = connected;
        coopState.salutes = snapshot.salutes;
        const away = mates(client.seat!, coopState.humans, connected, coopState.pings, nameOf).find((m) => !m.connected);
        host.coopHud?.status(
          performance.now() < coopState.noticeUntil
            ? coopState.notice
            : snapshot.phase !== "playing"
              ? ""
              : idle !== undefined
                ? `You seem to be away · A bot takes over your soldier in ${idle} s unless you move`
                : away
                  ? `${away.name} disconnected · Waiting for them to rejoin`
                  : "",
        );
        if (newRound) {
          if (snapshot.setup.presetWalls) void fetchPresetShapes(host.renderer);
          host.hitFeel.reset();
          if (host.autoJoin) {
            const url = new URL(location.href);
            url.searchParams.delete("squadNext");
            url.searchParams.delete("join");
            window.history.replaceState(window.history.state, "", url);
          }
          host.game = new Game(new ListenedCollision(host.map, [host.renderer]), true, snapshot.duration, 12345, undefined, {
            map: host.map,
            humanPlayerIds: [...coopState.humans],
            teamSize: snapshot.teamSize,
            tanks: snapshot.setup.tanks,
            rain: snapshot.setup.rain,
            presetWalls: snapshot.setup.presetWalls,
            humanTeam: snapshot.setup.side,
            humanSides: seatSides(snapshot.setup),
          });
          host.game.localPlayerId = client.seat!;
          applyCoopSnapshot(host.game, snapshot, local);
          host.presentMatch(battlePerformance.begin(), []);
        } else {
          host.renderer.remember(host.game);
          // Players join and leave mid-round; their soldiers change hands with bots.
          if (host.game.humanPlayerIds.join() !== coopState.humans.join())
            host.game.humanPlayerIds.splice(0, Infinity, ...coopState.humans);
          host.game.localPlayerId = client.seat!;
          applyCoopSnapshot(host.game, snapshot, local);
        }
        // Craters, cut wire, broken cover and fallen buildings, replayed on this
        // map in the server's order; a gap rejoins for the whole history.
        const changes = events.flatMap((e) => (e.type === "destruction" ? [e.change] : []));
        if (
          !applyCoopDestruction(host.game, history ? [...history, ...changes] : changes) ||
          host.game.map.destruction!.revision < snapshot.world
        )
          client.resync();
        const p = host.game.localPlayer,
          gun = mountedGun(host.game, p);
        // At a gun the mouse keeps its own look, held within the gun's arc.
        // Taking the server's (a round trip old) on every snapshot threw away
        // each move made since and the gun jerked back.
        if (gun?.field) client.fieldGun.keep(gun);
        if (gun) ({ yaw: host.yaw, pitch: host.pitch } = gunAim(gun, host.yaw, host.pitch));
        else if (p.mantle) host.yaw = mantleLook(p.mantle, host.yaw);
        if (p.hp <= 0) buttons.placingGun = false;
        // The debrief opens on the end event, so its honours come first.
        if (honours) host.onlineHonours = honours;
        host.game.events = events;
        for (const event of events) host.handle(event);
        if (snapshot.phase === "ended" && !document.getElementById("coop-rematch-status")) host.showCoopDebrief();
        host.battlefield.step(host.game);
        host.hearHorde();
      },
      rematch: (packet) => updateCoopRematch(host, packet, client.seat!),
      online: (packet) => followOnline(host, packet),
      notice: (message) => {
        const line = document.getElementById("coop-rematch-status") ?? document.getElementById("coop-status");
        if (line) line.textContent = message;
        else if (host.started) {
          // Mid-battle (a vote begun or decided, a report answered): the HUD's status line for a while.
          coopState.notice = message;
          coopState.noticeUntil = performance.now() + 8_000;
          host.coopHud?.status(message);
        }
      },
      removed: () => {
        if (host.coopRoom) rememberRemovedFrom(host.coopRoom);
      },
      squad: (packet) => {
        if (host.started || coopState.movingSquad) return;
        // The leader moved the squad before the first round: this page builds that battlefield.
        if (
          packet.setup.map !== host.map.id ||
          packet.setup.side !== host.playerSide() ||
          packet.setup.mode !== host.pageCoopMode ||
          !!packet.setup.versus !== host.pageVersus
        ) {
          followSquad(host, packet.setup);
          return;
        }
        if (!showBriefingMuster(host, "muster")) return;
        const seat = client.seat!,
          seated = packet.seated;
        // Each arrival and departure is said on the page, with a chime.
        const was = lobbySeated ?? coopSeats.map((id) => id === seat);
        const came = coopSeats.filter((id) => seated[id] && !was[id] && id !== seat);
        const went = coopSeats.filter((id) => !seated[id] && was[id]);
        lobbySeated = seated;
        if (came.length) [660, 880].forEach((f, i) => setTimeout(() => host.sound(f, 0.09, 0.05), i * 110));
        const view: MusterView = {
          phase: "muster",
          localSeat: seat,
          seated,
          ready: packet.ready,
          away: packet.away ?? coopSeats.map(() => false),
          kits: packet.kits.map((kit) => musterKitName(host, kit)),
          setup: packet.setup,
          listed: packet.listed,
          code: squadCode(host.coopRoom!),
          names: lobbyNames(host, packet.looks, packet.setup),
        };
        const before = host.musterLast?.names;
        renderMuster(host, view);
        const news = [
          ...came.map((id) => `${view.names?.[id] ?? `Player ${id + 1}`} joined the squad`),
          ...went.map((id) => `${before?.[id] ?? `Player ${id + 1}`} left`),
        ];
        status.textContent = news.length ? `${news.join(" · ")} · ${musterStatus(view)}` : musterStatus(view);
        if (news.length) {
          status.classList.remove("squad-arrival");
          void status.offsetWidth;
          status.classList.add("squad-arrival");
        }
        // Ready with the chosen kit, or stand down to change it.
        const ready = packet.ready[seat],
          button = host.el("primary") as HTMLButtonElement;
        if (host.loadoutPicker) host.loadoutPicker.disabled = ready;
        button.innerHTML = ready ? "Cancel ready" : "Ready <span>→</span>";
        button.disabled = false;
        button.onclick = () => {
          if (client.readyUp(ready ? null : host.chosenLoadout)) button.disabled = true;
        };
      },
      // Your round striking home is felt as soon as the server says so, a
      // playout delay before the world it lands in is drawn: the mark, its
      // sound, the puff and the man's flinch together.
      arrived: (events) => host.hitFeel.arrived(events, client.seat),
      reconnecting: () => {
        host.clear();
        host.accumulator = 0;
        coopState.connected = coopSeats.map(() => false);
        const rematch = document.getElementById("coop-rematch-status");
        if (rematch) {
          rematch.textContent = "Connection lost · Rejoining your seat…";
          (host.el("primary") as HTMLButtonElement).disabled = true;
        } else if (host.started) host.coopHud?.status("Connection lost · Rejoining your seat…");
        else {
          status.textContent = "Rejoining your seat…";
          coverProgress(1, "Connection lost, trying again");
        }
      },
      // The server was updated or reset under the squad: everyone lands in a
      // fresh round of the same battle instead of a "room closed" screen.
      restarted: (wasPlaying) => {
        coopState.notice = "The co-op server restarted · A fresh round is starting for the squad";
        coopState.noticeUntil = performance.now() + 10_000;
        if (wasPlaying) host.coopHud?.status(coopState.notice);
        else status.textContent = "The co-op server restarted · Rejoining the squad…";
      },
      error: (message, room) => {
        host.saveNetProfile(`room closed: ${message}`);
        coopState.client = undefined;
        // The room fights elsewhere or for the other side: open that briefing in the same room.
        if (
          room &&
          (room.map !== host.map.id || room.side !== host.playerSide() || readCoopMode(room.mode) !== host.pageCoopMode) &&
          host.coopMapFor(room.map) &&
          !host.started
        ) {
          host.openCoopSetup(room.map, room.side, message, readCoopMode(room.mode), room.versus === true);
          return;
        }
        liftCoverToScreen();
        host.coopHud?.status("");
        const rematch = document.getElementById("coop-rematch-status");
        if (rematch) {
          rematch.textContent = message;
          if (host.loadoutPicker) host.loadoutPicker.disabled = true;
          // The squad's room keeps its address, so anyone can open it again
          // from here (Leave squad goes back to headquarters). A public
          // battle has no muster to come back to.
          const button = host.el("primary") as HTMLButtonElement,
            squad = host.musterLast;
          button.textContent = squad ? "Rejoin the squad" : "Back to home page";
          button.disabled = false;
          button.onclick = () => (squad ? followSquad(host, squad.setup) : location.assign(host.headquarters()));
          return;
        }
        if (!host.started) {
          primary.disabled = false;
          kit.disabled = false;
          status.textContent = message;
          return;
        }
        host.paused = true;
        host.game.phase = "ended";
        host.clear();
        document.exitPointerLock();
        host.audio?.pause();
        host.menu(
          message.startsWith("You were idle") ? "Moved out for being idle" : "Co-op room closed",
          "Reload the invite link to join a new round.",
          "Back to home page",
          () => location.assign(host.headquarters()),
        );
        host.el("menu").querySelector("p")!.textContent = message;
      },
    },
    host.map,
    host.pageCoopSetup(),
    listed,
    host.ownLook,
    host.party,
  );
  coopState.client = client;
}

// How long a public battle's players see which battlefield won the vote before
// every page goes there; the room waits for them (worker/coop.ts battleIntermissionMs).
const battleMoveMs = 3_000;
let battleMoveTimer: ReturnType<typeof setTimeout> | undefined;
export function updateCoopRematch(host: CoopSessionHost, packet: Extract<RoomMessage, { type: "rematch" }>, seat: number) {
  if (coopState.movingSquad) return;
  showBallot(packet.ballot, host.musterMaps(), host.map.id, (choice) => coopState.client?.ballot(choice));
  if (packet.setup.public && packet.ballot) {
    // Voting on the next battle: nobody goes anywhere, or gets ready, until it is decided.
    liftCoverToScreen();
    if (!document.getElementById("muster-ballot")) {
      const status = document.getElementById("coop-status");
      if (status) status.textContent = "This battle has just ended · Its players are voting on the next one";
    } else {
      host.el("coop-rematch-status").textContent = "The next battle starts by itself. You keep your side.";
      host.el("primary").textContent = "Next battle soon";
    }
    return;
  }
  // This page's battlefield and side: the last round's, or the briefing's.
  const side = host.started && host.coopRoomSetup ? host.coopRoomSetup.side : host.playerSide();
  if (
    packet.setup.map !== host.map.id ||
    packet.setup.side !== side ||
    packet.setup.mode !== host.pageCoopMode ||
    !!packet.setup.versus !== (host.started && host.coopRoomSetup ? !!host.coopRoomSetup.versus : host.pageVersus)
  ) {
    // The vote's result is up for a moment before every page moves on.
    if (packet.setup.public && host.started) {
      if (battleMoveTimer === undefined) {
        const status = document.getElementById("coop-rematch-status") ?? document.getElementById("coop-status");
        const shown = showBallotResult(packet.setup.map, coopMapNames[packet.setup.map], battleMoveMs / 1000);
        if (status && !shown) status.textContent = `Next battle: ${coopMapNames[packet.setup.map]} in ${battleMoveMs / 1000} seconds`;
        battleMoveTimer = setTimeout(() => followSquad(host, packet.setup), battleMoveMs);
      }
      return;
    }
    followSquad(host, packet.setup);
    return;
  }
  // A public battle moves on by itself: this page is back, so it is ready
  // with its kit, and the round starts when the break ends.
  if (packet.setup.public) {
    // Between battles the briefing shows, with the kit still to choose.
    liftCoverToScreen();
    const status = document.getElementById("coop-rematch-status") ?? document.getElementById("coop-status");
    if (status) status.textContent = `Next battle: ${coopMapNames[packet.setup.map]} · starting shortly`;
    if (!packet.ready[seat]) coopState.client?.rematch(packet.kit ?? host.chosenLoadout);
    return;
  }
  if (!document.getElementById("coop-rematch-status") && (host.started || !showBriefingMuster(host, "rematch"))) return;
  const names = lobbyNames(host, packet.looks, packet.setup);
  renderMuster(host, {
    phase: "rematch",
    localSeat: seat,
    seated: packet.seated,
    ready: packet.ready,
    away: coopSeats.map((id) => packet.seated[id] && !packet.connected[id]),
    kits: packet.kits.map((kit) => musterKitName(host, kit)),
    setup: packet.setup,
    listed: packet.listed,
    code: squadCode(host.coopRoom!),
    names,
  });
  const status = host.el("coop-rematch-status");
  const button = host.el("primary") as HTMLButtonElement;
  const select = host.loadoutPicker!;
  const ready = packet.ready[seat];
  const others = mates(
    seat,
    coopSeats.filter((id) => packet.seated?.[id] ?? id < 2),
    packet.connected,
    [],
    (id) => names[id],
  );
  const away = others.find((m) => !m.connected),
    waiting = others.filter((m) => !packet.ready[m.seat]);
  const solo = others.length === 1;
  status.textContent = away
    ? `${away.name} disconnected · Waiting for them to rejoin`
    : ready
      ? waiting.length
        ? `You’re ready · Waiting for ${solo ? "your teammate" : waiting.map((m) => m.name).join(", ")}`
        : "You’re ready"
      : others.length && !waiting.length
        ? solo
          ? "Your teammate is ready"
          : "Everyone else is ready"
        : solo
          ? "The next round starts when both players are ready."
          : !others.length
            ? "Press Ready for the next round."
            : "The next round starts when everyone is ready.";
  if (packet.kit) select.value = packet.kit;
  select.disabled = ready;
  button.textContent = ready ? "Cancel ready" : atCamp(packet.setup) ? "Ready to go again" : "Ready for rematch";
  button.disabled = false;
  button.onclick = () => {
    if (!ready) host.chosenLoadout = select.value as Loadout;
    if (coopState.client?.rematch(ready ? null : (select.value as Loadout))) button.disabled = true;
  };
}

// The muster in the briefing: once a page has joined the squad (before the
// first round), and on a page the squad moved to between rounds (the last
// round was fought elsewhere, so there is nothing of it to show).
export function showBriefingMuster(host: CoopSessionHost, phase: "muster" | "rematch") {
  liftCoverToScreen();
  if (document.getElementById("coop-muster")) return true;
  const status = document.getElementById("coop-status"),
    hero = host.el("menu").querySelector(".briefing-hero");
  if (!status || !hero || !host.loadoutPicker) return false;
  for (const part of Array.from(
    host
      .el("menu")
      .querySelectorAll<HTMLElement>(
        ".side-choice, .match-setup, .coop-invite, .squad-open, .coop-battlefields, .mode-choice, .squad-code-line, .panel > .brief",
      ),
  ))
    part.hidden = true;
  hero.insertAdjacentHTML("afterend", musterHTML(phase === "muster" ? "muster-status" : "coop-rematch-status"));
  // Before the first round the briefing's own status line becomes the muster's.
  if (phase === "muster") host.el("muster-status").replaceWith(status);
  else status.hidden = true;
  host.el("coop-muster").after(host.el("kit-slot"));
  host.bindMuster();
  return true;
}

// Each seat's player by rank and name, as the army of his seat writes him.
const lobbyNames = (host: CoopSessionHost, looks: Looks, setup: CoopSetup) =>
  rankedNames(looks, (seat) => factionFor(host.map, seatSide(setup, seat)));

// What the room says each player wears (src/personal-kit.ts), when it changes.
let worn: Looks = [];
function dressPlayers(looks: Looks = []) {
  for (let seat = 0; seat < Math.max(looks.length, worn.length); seat++) {
    const look = looks[seat],
      was = worn[seat];
    if (look?.rank === was?.rank && look?.worn === was?.worn && look?.ribbons === was?.ribbons) continue;
    issueKit(seat, look ? { rank: look.rank, worn: wornOf(look), ribbons: ribbonsOf(look) } : undefined);
  }
  worn = looks;
}

// A kit's name in this army.
export function musterKitName(host: CoopSessionHost, kit: Loadout | null | undefined) {
  if (!kit) return null;
  if (!classCounts(host.map.mission?.id, false)) return "Airman";
  try {
    return kitDetail(host.map, kit, host.tanksOn, factionFor(host.map, host.musterLast?.setup.side ?? host.playerSide())).name;
  } catch {
    return kit;
  }
}

// Fills the muster from the squad's latest news. The leader's half-made
// choices of the next match stay while they pick.
export function renderMuster(host: CoopSessionHost, v: MusterView) {
  const was = host.musterLast;
  host.musterLast = v;
  const seats = document.getElementById("muster-seats");
  if (!seats) return;
  seats.innerHTML = musterSeatsHTML(v, (seat) => factions[factionFor(host.map, seatSide(v.setup, seat))].name);
  // With a place still open, the way to fill it stands out.
  document.getElementById("muster-invite")?.classList.toggle("wanted", v.seated.includes(false));
  const online = document.getElementById("coop-online") as HTMLButtonElement | null;
  if (online)
    online.onclick = () => {
      online.disabled = !!coopState.client?.goOnline();
      // Still here after a while: no battle was found, and the leader can ask again.
      setTimeout(() => (online.disabled = false), 6_000);
    };
  host.el("muster-code").innerHTML = musterCodeHTML(v.code);
  const leads = musterLeader(v) === v.localSeat;
  const listed = host.el("muster-listed") as HTMLInputElement;
  listed.checked = v.listed;
  listed.disabled = !leads;
  listed.title = leads ? "" : "The squad leader decides";
  const same = JSON.stringify(was?.setup) === JSON.stringify(v.setup);
  if (leads && host.nextPicking && same && document.getElementById("coop-next-map")) return;
  host.nextPicking = false;
  host.el("muster-match").innerHTML = musterMatchHTML(v, host.musterMaps(), leads);
  if (leads) bindMatch(host);
}

// The squad goes into a public battle together: this page gives up its seat
// here and joins there beside the others (src/coop/party.ts).
function followOnline(host: CoopSessionHost, { room, map, party }: Extract<RoomMessage, { type: "online" }>) {
  if (coopState.movingSquad) return;
  coopState.movingSquad = true;
  coopState.client?.leave();
  const next = new URLSearchParams(host.params);
  for (const key of ["mode", "versus", "difficulty", "squadNext"]) next.delete(key);
  for (const [key, value] of Object.entries({
    coop: room,
    map,
    side: "blue",
    join: "1",
    party: party.id,
    size: `${party.size}`,
    squad: host.coopRoom!,
  }))
    next.set(key, value);
  host.leaveFor(next, "Joining the battle at");
}

// The leader's match choices: the squad moves when they press the button.
export function bindMatch(host: CoopSessionHost) {
  const mapPick = host.el("coop-next-map") as HTMLSelectElement,
    modePick = host.el("coop-next-mode") as HTMLSelectElement;
  const sidePick = host.el("coop-next-side") as HTMLSelectElement,
    levelPick = host.el("coop-next-difficulty") as HTMLSelectElement;
  const splitPick = host.el("coop-next-split") as HTMLSelectElement;
  const go = host.el("coop-next-go") as HTMLButtonElement,
    picks = [mapPick, modePick, sidePick, levelPick, splitPick];
  const chosen = () => {
    const last = host.musterLast!.setup,
      battlefield = host.coopMapFor(mapPick.value);
    if (!battlefield) return undefined;
    // Tanks and rain stay as they were on the same battlefield, and follow
    // the leader's own briefing choices on another.
    const here = battlefield.id === last.map;
    return coopSetup(
      battlefield.id as CoopMapId,
      here ? last.tanks : host.tanksOn,
      here ? last.rain : host.rainOn,
      sidePick.value === "red" ? "red" : "blue",
      readDifficulty(levelPick.value),
      readCoopMode(modePick.value),
      splitPick.value === "split",
      last.presetWalls,
    );
  };
  const offer = () => {
    const next = chosen();
    // Hold the Line and missions are played by the whole squad, from one side.
    const only = next?.mode === "hold" || next?.mode === "mission";
    if (only) {
      sidePick.value = next.side;
      splitPick.value = "together";
    }
    sidePick.disabled = splitPick.disabled = only;
    // The camp has no sides, levels or sizes to choose.
    host.el("coop-next-fields").classList.toggle("camp", !!next && atCamp(next));
    host.el("coop-next-size").textContent = musterSize(modePick.value, host.musterMaps().find((m) => m.id === mapPick.value)!.size);
    go.hidden = !next || JSON.stringify(next) === JSON.stringify(host.musterLast!.setup);
    go.disabled = false;
    go.textContent = next && next.map !== host.musterLast!.setup.map ? `Go to ${coopMapNames[next.map]}` : "Go there";
  };
  mapPick.onchange = () => {
    // Another battlefield: its armies, its modes (a mode it also plays stays) and its picture.
    host.nextPicking = true;
    const m = host.musterMaps().find((x) => x.id === mapPick.value)!,
      mode = modePick.value;
    modePick.innerHTML = m.modes.map((o) => `<option value="${o.id}">${o.label}</option>`).join("");
    modePick.value = (m.modes.find((o) => o.id === mode) ?? m.modes.find((o) => o.id === "map") ?? m.modes[0]).id;
    modePick.disabled = m.modes.length < 2;
    for (const option of Array.from(sidePick.options)) option.textContent = m.sides[option.value as "blue" | "red"];
    host
      .el("muster-match")
      .querySelector<HTMLElement>(".muster-preview")!
      .style.setProperty("--preview", `url('${m.preview.replace(/'/g, "%27")}')`);
    offer();
  };
  modePick.onchange =
    sidePick.onchange =
    levelPick.onchange =
    splitPick.onchange =
      () => {
        host.nextPicking = true;
        offer();
      };
  go.onclick = () => {
    const next = chosen();
    if (!next) return;
    // The room closed while the leader was choosing: they open it again on the
    // new battlefield, and the others follow when they rejoin.
    if (!coopState.client) return followSquad(host, next);
    const told = coopState.client.next(next);
    if (told) {
      for (const pick of picks) pick.disabled = true;
      go.disabled = true;
    }
    host.el("coop-next-note").textContent = told ? "Telling the squad…" : "Not connected to the squad just now. Try again in a moment.";
  };
  offer();
}

// Everyone's page rebuilds the battlefield the leader picked and rejoins its
// seat there; the seat and the squad's invite link stay the same.
export function followSquad(host: CoopSessionHost, setup: CoopSetup) {
  if (coopState.movingSquad) return;
  coopState.movingSquad = true;
  const status = document.getElementById("coop-rematch-status") ?? document.getElementById("coop-status");
  if (status) status.textContent = `Moving the squad to ${coopMapNames[setup.map]}…`;
  (host.el("primary") as HTMLButtonElement).disabled = true;
  const next = new URLSearchParams(host.params);
  next.set("map", setup.map);
  next.set("side", setup.side);
  if (setup.versus) next.set("versus", "1");
  else next.delete("versus");
  next.set("difficulty", setup.difficulty);
  if (setup.mode === "map") next.delete("mode");
  else next.set("mode", setup.mode);
  next.delete("join");
  next.set("squadNext", "1");
  host.leaveFor(next, "Moving up to", true);
}
