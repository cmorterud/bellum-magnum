import { attached, listingClaim, type Claim, type Pending } from "./claim";
import { closeRules } from "../src/battle-close";
import { DurableObject } from "cloudflare:workers";
import { elsewhere } from "./elsewhere";
import type { AccessEnv } from "./access";
import { InputRate } from "../src/net/input-rate";
import { CoopRoom } from "../src/coop/room";
import type { RelayView } from "../src/coop/soldier-relay";
import { standToSeconds } from "../src/stand-to";
import { RoomStatsWindow, summarizeWindows } from "../src/coop/room-stats";
import { dropOtherMaps, foughtOn } from "../src/coop/maps";
import { loadRoomBattle, prepareRoomBattle } from "../src/coop/room-battle";
import type { MapDefinition } from "../src/map";
import {
  coopBattleSeats,
  coopSquadSeats,
  squadSeats,
  coopTeamSize,
  roomSeats,
  trimSeats,
  coopMapRevision,
  encodeState,
  withSoldiers,
  coopProtocol,
  coopIdleKickMs,
  coopIdleWarnMs,
  coopSeats,
  coopTickRate,
  coopStepTicks,
  readClientMessage,
  reconnectMs,
  wireEvents,
  wireSnapshot,
  allCopies,
  type CoopSetup,
  type Join,
  type MusterReady,
  type Pings,
  squadLeader,
  type Presence,
  type Rematch,
  type RoomMessage,
  type RoomStats,
  type Seat,
} from "../src/coop/protocol";
import type { Loadout } from "../src/loadouts";
import { resumeOf } from "../src/missions/flow";
import type { MissionResume } from "../src/missions/types";
import { Ballot, ballotRules, battleChoices, squadChoices } from "../src/coop/ballot";
import { battleSeatCount, newSeats, seatsEverybody } from "../src/coop/battle-seats";
import { PartySeats } from "../src/coop/party";
import type { Party } from "../src/coop/party-id";
import { stepsPerSecond } from "../src/engine/tick";
import { fairPlayFlagLabels, RemovedList, reportReasonLabels, VoteKick, type ReportReason, type VoteOutcome } from "../src/coop/fair-play";
import type { BoardEnv } from "./leaderboard";
import type { WarOfficeEnv } from "./war-office";
import { RoomFaults, type FaultsEnv } from "./server-faults";
import { answer } from "./routes";
import type { HealthEnv } from "./health";
import type { SurveyEnv } from "./survey";
import type { VisitsEnv } from "./visits";
import type { PlayingEnv } from "./playing-now";
import { countsTotal, emptyCounts, reportEveryMs, tallyEvent } from "../src/war-tally";
export { TrainingBoard } from "./leaderboard";
export { WarOffice } from "./war-office";
export { PlayingNow } from "./playing-now";
export { ErrorWatch } from "./error-watch";
export { PlayerAnswers } from "./survey";
export { SquadLobby } from "./squad-lobby";
import type { SquadLobby } from "./squad-lobby";
import type { LobbyEnv } from "./squad-lobby";
import { goOnline } from "./go-online";
import type { BattlePlaceEnv } from "./battle-place";
import { maxPending, RoomSockets } from "./room-sockets";
import { PlayerClock } from "./player-clock";
import { steadyTimer, type SteadyTimer } from "./steady-timer";
import { battleEnds } from "./battle-ends";
import { codesOf } from "./player-codes";
import { fairPlayPoint, statsPoint } from "./room-points";
import { holdSeat, nextHeldChange, reseat, seatBesideHeld, shownSeats, stillHeld, type HeldSeat } from "./held-seats";
import { runRenewMs, runRefusal, type RunVerdict } from "../src/net/room-cap";
import { isBattleRoom, isSquadRoom, squadHeartbeatMs, type BattleListing, type SquadListing } from "../src/coop/squads";

export interface Env
  extends BoardEnv,
    WarOfficeEnv,
    AccessEnv,
    LobbyEnv,
    FaultsEnv,
    PlayingEnv,
    VisitsEnv,
    SurveyEnv,
    HealthEnv,
    BattlePlaceEnv {
  COOP_ROOMS: DurableObjectNamespace<FortVauxRoom>;
  COOP_TEST_SECONDS?: string;
  // "30" runs rounds at 30 steps a second instead of 60 (src/engine/tick.ts StepTicks).
  COOP_TICK_RATE?: string;
  // Local test rooms only: how long a dropped seat is held (default a minute).
  COOP_TEST_RETURN_SECONDS?: string;
  // Local test rooms only: seconds of doing nothing before a bot takes over
  // (default 90; the warning comes at two thirds of it).
  COOP_TEST_IDLE_SECONDS?: string;
  // Local test rooms only: how long the rematch lobby stays open (default 5 min).
  COOP_TEST_REMATCH_SECONDS?: string;
  // Workers Analytics Engine dataset coop_room_stats: every room's
  // per-minute and round-end stats, kept three months (Workers Logs keeps
  // them only days). Read with tools/coop-rooms.mjs.
  COOP_STATS?: AnalyticsEngineDataset;
  // Where this room's own server runs (worker/battles/inside.ts); missing in the live Worker.
  SERVER_PLACE?: string;
}
// A player gone this long from a round has a bot fight for them until they are
// back; their seat stays theirs the whole minute (reconnectMs).
const standInMs = 5_000;
// Tries at building a round before the squad hears it failed.
const launchAttempts = 3;
// history: the next state for this player carries the round's destruction so
// far; slack: how many more queued bytes that large message may leave behind;
// profileUntil: the player is recording a profile, so gets the room's stats.
// missed: events from snapshots skipped while this player's socket was backed
// up; their next snapshot carries them, with every copy.
type PlayerSession = {
  claim: Claim;
  rate: InputRate;
  socket?: WebSocket;
  returnBy?: number;
  // When the player dropped, and once a bot fights for them, the kit they had.
  droppedAt?: number;
  standIn?: Loadout;
  ping?: number;
  history?: boolean;
  slack?: number;
  profileUntil?: number;
  missed?: ReturnType<typeof wireEvents>;
  // The soldiers' copies this page holds of relayRoom's round (src/coop/soldier-relay.ts).
  relay?: RelayView;
  relayRoom?: CoopRoom;
  // Who is in and their pings, as last sent to this page, and when.
  connected?: string;
  pings?: string;
  pingsAt?: number;
};
// Pings wander all the time and are only shown: a page hears them this often.
const pingsEveryMs = 500;
// A recording client says so every half second; a stopped one soon gets plain snapshots again.
const profileHoldMs = 3_000;
// The stats endpoint keeps five minutes of one-second windows; the log gets a line a minute.
const keptWindows = 300,
  logEveryWindows = 60;
// A new connection must send its join within this. A busy page (a slow
// machine still building the battlefield and drawing its first frames) can
// hold the socket's open event for several seconds before the join goes out,
// so this is generous; maxPending and the join rate limit bound idle sockets.
const joinTimeoutMs = 20_000;
const lobbyTimeoutMs = 15 * 60 * 1000;
// The squad reads the scores, talks and picks the next battlefield in this
// time. At one minute the room closed under leaders who were still choosing
// (Cody's friend, 2026-12-23).
const rematchTimeoutMs = 5 * 60_000;
// How long a player's page has to build the battlefield the squad moved to.
const movedReturnMs = 90_000;
// A public battle's break once the vote has named the next battlefield: pages
// build it, and whoever is back and ready when it ends starts the round.
const battleIntermissionMs = 36_000;
/** Two rounds of the same mission at the same level. */
const missionKey = (s: CoopSetup) => `${s.map} ${s.mode} ${s.difficulty}`;
// State messages sent on each socket, numbered so a client can tell one never came.
const stateCount = new WeakMap<WebSocket, number>();
const maxQueuedBytes = 512 * 1024;
// Snapshots go out every tick (30 a second), and each one makes the last
// stale. A player whose socket still holds this much (a couple of snapshots)
// is skipped until it drains: a slow link shows a short freeze, never seconds
// of queued past (2026-12-13: one link queued 2 MB, three seconds behind).
// The next snapshot they get carries every copy and the events they missed.
const skipQueuedBytes = 48 * 1024;
const maxMissedEvents = 4_000;

export default { fetch: answer } satisfies ExportedHandler<Env>;

export class FortVauxRoom extends DurableObject<Env> {
  private readonly sockets = new RoomSockets(this.ctx, {
    message: (socket, data) => {
      // His input is also how a late room finds out (worker/steady-timer.ts).
      this.timer?.wake();
      return this.webSocketMessage(socket, data).catch((error) => this.countError("message", error));
    },
    closed: (socket, code) => this.webSocketClose(socket, code).catch((error) => this.countError("close", error)),
  });
  private readonly faults = new RoomFaults(this.env, this.ctx.storage, (work) => this.ctx.waitUntil(work));
  private room?: CoopRoom;
  private stats = new RoomStatsWindow(Date.now());
  // Since this room object last started (Cloudflare may restart it when idle).
  private recent: (RoomStats & { at: string })[] = [];
  private windowCount = 0;
  private totals = {
    since: new Date().toISOString(),
    joins: 0,
    rounds: 0,
    publishes: 0,
    fellBehind: 0,
    skipped: 0,
    rejects: {} as Record<string, number>,
    errors: {} as Record<string, number>,
  };
  // Battlefields this room has loaded, by id.
  private maps: Record<string, { map: MapDefinition; mode: CoopSetup["mode"] }> = {};
  // One per seat while a round or its rematch lobby runs; an empty seat's
  // soldier is a bot.
  private sessions?: (PlayerSession | undefined)[];
  private timer?: SteadyTimer;
  private clock?: PlayerClock;
  private rematchTimer?: ReturnType<typeof setTimeout>;
  private rematchUntil = 0;
  private nextKits: (Loadout | null)[] = coopSeats.map(() => null);
  // Where the squad leader moved the next round, while a round's lobby runs.
  private nextSetup?: CoopSetup;
  // The last big step of a mission the squad has just lost: it starts again from there while it plays the same one.
  private missionFrom?: { from: MissionResume; of: string };
  private ballot?: Ballot;
  private parties = new PartySeats();
  private wentOnlineAt = 0;
  private round = 0;
  // A start is loading its battlefield; a second one waits for it.
  private starting = false;
  private startedAt = 0;
  private tally = emptyCounts();
  private tallySentAt = Date.now();
  // What this room last told the quick-join list, and when. Unknown after a
  // wake from hibernation, so the first look always reports (a squad whose
  // last player left while it slept still comes off the list).
  private listing?: string;
  private listingAt = 0;
  private listingSaid = 0;
  private name?: string;
  // Public battles: the vote on removing a player, and addresses voted out
  // (kept in storage, so a room woken from hibernation still knows them).
  private votes = new VoteKick();
  private removed?: RemovedList;

  /** The battlefield, tanks, rain and side of the round or of the player waiting in the lobby. */
  currentSetup(): CoopSetup | null {
    return (
      this.nextSetup ??
      this.room?.setup ??
      this.lobbySockets(Date.now()).flatMap(({ state }) => ("seat" in state && state.setup ? [state.setup] : []))[0] ??
      null
    );
  }

  /** Whether anyone is here, or has a seat kept for them. */
  async inUse(): Promise<boolean> {
    return !!this.room || this.sockets.all().length > 0 || (await this.heldSeats(Date.now())).length > 0;
  }

  async fetch(request: Request) {
    if (new URL(request.url).pathname.endsWith("/stats")) return Response.json(this.report(), { headers: { "Cache-Control": "no-store" } });
    void this.faults.lookBack();
    const room = new URL(request.url).pathname.match(/^\/coop\/([^/]+)$/)?.[1];
    if (room && (isSquadRoom(room) || isBattleRoom(room))) this.name = room;
    const [client, server] = Object.values(new WebSocketPair());
    const now = Date.now();
    const lobby = this.lobbySockets(now);
    const pending = lobby.filter(({ state }) => "joinBy" in state).length;
    const full = !this.room && lobby.length - pending >= (this.battleRoom() ? coopBattleSeats : coopSquadSeats);
    if (full) {
      server.accept();
      this.reject(server, "This squad is full.");
    } else if (pending >= maxPending(this.battleRoom())) {
      this.totals.rejects.busy = (this.totals.rejects.busy ?? 0) + 1;
      server.accept();
      server.close(1013, "Try again shortly");
    } else {
      this.sockets.accept(server);
      const lobbyUntil = lobby[0]?.state.lobbyUntil ?? now + lobbyTimeoutMs;
      server.serializeAttachment({
        joinBy: now + joinTimeoutMs,
        lobbyUntil,
        ...(this.name ? { name: this.name } : {}),
        ...codesOf(request),
      } satisfies Pending);
      await this.scheduleLobbyAlarm(now);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket: WebSocket, data: string | ArrayBuffer) {
    const session = this.room && this.sessions?.find((player) => player?.socket === socket);
    if (this.room && session) return this.fromPlayer(this.room, session, data);
    await this.handleMessage(socket, data);
    this.reportListing(Date.now());
  }

  /** What a player who is in the round, or reading its result, sends. */
  private async fromPlayer(room: CoopRoom, session: PlayerSession, data: string | ArrayBuffer) {
    const { socket } = session,
      { seat } = session.claim,
      now = Date.now();
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    const verdict = session.rate.take(now);
    if (verdict === "flood") {
      this.release(seat, "This connection exceeded the squad's input limit.");
      return;
    }
    const input = readClientMessage(data);
    if (input?.type === "input") {
      // Only inputs are too many: a Ready or a vote behind a burst of them still counts.
      if (verdict === "drop") return;
      if (input.ping !== undefined) session.ping = input.ping;
      if (input.profile) session.profileUntil = now + profileHoldMs;
      if (room.game.phase !== "ended" && input.round === this.round) {
        this.clock?.input(seat, input.sequence, now);
        room.input(seat, input, now);
      }
      // Nearly all there is, 60 a second from each player, and nothing the lobby lists.
      return;
    } else if (input?.type === "rematch") {
      if (room.game.phase === "ended" && input.round === this.round) this.readyForRematch(seat, input, now);
      // A public battle's round began while this page was still building it:
      // the player takes their soldier back from its bot.
      else if (room.setup.public && room.game.phase !== "ended" && input.kit && !room.game.humanPlayerIds.includes(seat)) {
        room.join(seat, input.kit, session.claim.look);
        room.markActive(seat, now);
        session.history = true;
      }
    } else if (input?.type === "next") {
      if (room.game.phase === "ended" && input.round === this.round && !room.setup.public) await this.moveSquad(seat, input.setup, now);
    } else if (input?.type === "online") {
      if (room.game.phase === "ended") await this.takeOnline(seat, now);
    } else if (input?.type === "ballot") {
      if (room.game.phase === "ended" && input.round === this.round && this.ballot?.cast(seat, input.choice)) this.tryRematch(now);
    } else if (input?.type === "listed") {
      if (room.setup.public) return;
      const here = this.connected(),
        lead = squadLeader(coopSeats.map((id) => !!this.sessions?.[id] && here[id]));
      if (lead === seat) {
        if (input.listed) session.claim.listed = true;
        else delete session.claim.listed;
        socket.serializeAttachment(session.claim);
        if (room.game.phase === "ended" && this.rematchUntil) this.publishRematch();
      }
    } else if (input?.type === "report") {
      if (room.setup.public) this.reportPlayer(session.claim, input.seat, input.reason, now);
    } else if (input?.type === "vote") {
      if (room.setup.public) {
        this.votes.cast(seat, input.yes);
        this.settleVote(now);
      }
    } else if (input?.type === "leave") this.release(seat);
    // "ready" and "start" can still be on their way as the battle begins.
    else if (input?.type !== "ready" && input?.type !== "start") this.reject(socket, "Invalid input for the squad.");
    this.reportListing(now);
  }

  private async handleMessage(socket: WebSocket, data: string | ArrayBuffer) {
    if (socket.readyState !== WebSocket.OPEN) return;
    const now = Date.now();
    const current = attached(socket);
    if (!current || !Number.isFinite(current.lobbyUntil)) {
      this.reject(socket, "This squad's server restarted. Open the invite link again.");
      return;
    }
    if ("seat" in current) {
      const room = this.room;
      if (!room) {
        const message = readClientMessage(data);
        if (message?.type === "leave") {
          socket.serializeAttachment({ ...current, left: true } satisfies Claim);
          socket.close(1000, "Left room");
        }
        // "Start now": the round begins with whoever is waiting, one player included.
        else if (message?.type === "start") await this.startFromLobby(now);
        // A public battle has no muster and no leader.
        else if (
          this.battleRoom() &&
          (message?.type === "ready" || message?.type === "next" || message?.type === "listed" || message?.type === "online")
        )
          return;
        else if (message?.type === "ready") await this.musterReady(socket, current, message, now);
        else if (message?.type === "next") await this.musterMove(current, message.setup, now);
        else if (message?.type === "listed") this.musterListed(current, message.listed, now);
        else if (message?.type === "online") await this.takeOnline(current.seat, now);
        else if (message?.type !== "input") this.reject(socket, "Wait for the squad to muster before sending input.");
        return;
      }
      return;
    }
    if (now >= current.lobbyUntil || now >= current.joinBy) {
      this.reject(socket, "The join timed out. Open the test link again.");
      return;
    }
    const message = readClientMessage(data);
    if (message?.type !== "join") {
      this.reject(socket, "A valid join is required before joining the squad.");
      return;
    }
    if (message.version !== coopProtocol) {
      this.reject(socket, "This client has a different game version. Refresh both tabs.");
      return;
    }
    const map = await this.battle(message.setup);
    if (socket.readyState !== WebSocket.OPEN) return;
    if (message.mapRevision !== coopMapRevision(map)) {
      this.reject(socket, "This client has a different game version. Refresh both tabs.");
      return;
    }
    // A public battle's link opens a public battle, and a squad's a squad.
    if (!!message.setup.public !== this.battleRoom()) {
      this.reject(
        socket,
        this.battleRoom() ? "This is a public battle. Use Play to join it." : "This is a squad's room, not a public battle.",
      );
      return;
    }
    if (this.battleRoom() && (await this.removedList()).has(current.address, now)) {
      this.totals.rejects.removed = (this.totals.rejects.removed ?? 0) + 1;
      this.send(socket, {
        type: "error",
        removed: true,
        message: "The players of this battle voted you out of it. Press Play online to find another battle.",
      });
      socket.close(1008, "Room policy");
      return;
    }
    // Read before anything is looked at: from here to the seat nothing may wait.
    // Until 2027-01-01 it was read in between. Two who joined at once got the same
    // seat, or the battle began meanwhile, and one of them heard nothing more.
    const heldSeats = await this.heldSeats(now);
    if (socket.readyState !== WebSocket.OPEN) return;
    // Everyone in a room fights on the battlefield and side its first player chose.
    // In a public battle the side is the seat's, so a page's own choice doesn't matter.
    const roomSetup = this.currentSetup();
    if (roomSetup?.public && message.setup.public) message.setup.side = roomSetup.side;
    if (roomSetup && (roomSetup.map !== map.id || roomSetup.side !== message.setup.side || roomSetup.mode !== message.setup.mode)) {
      this.send(socket, {
        type: "error",
        setup: roomSetup,
        message: elsewhere(roomSetup, message.setup, map.id),
      });
      socket.close(1008, "Room policy");
      return;
    }
    // A player whose seat was emptied while they were away joins as a newcomer.
    // So does one whose room restarted and forgot every seat (a Cloudflare
    // reset): they take a seat in the lobby below and, if they were fighting,
    // a fresh round starts for them while their squadmates drop back in.
    const held = !!this.room && this.sessions?.some((p) => p?.claim.token === message.resume);
    if (message.resume !== undefined && held) {
      this.rejoin(socket, message, now);
      await this.scheduleLobbyAlarm(now);
      return;
    }
    if (this.room) {
      this.dropIn(socket, message, current.lobbyUntil, now);
      await this.scheduleLobbyAlarm(now);
      return;
    }
    const lobby = this.lobbySockets(now);
    let players = lobby.flatMap(({ socket, state }) => ("seat" in state ? [{ socket, claim: state }] : []));
    // A page that reloaded can arrive before the room hears its old socket
    // close: it takes its seat back from that socket, which is let go
    // without holding anything.
    const stale = message.resume !== undefined ? players.find((p) => p.claim.token === message.resume && p.socket !== socket) : undefined;
    if (stale) {
      stale.socket.serializeAttachment({ ...stale.claim, left: true } satisfies Claim);
      try {
        stale.socket.close(1000, "Rejoined");
      } catch {
        /* already closing */
      }
      players = players.filter((p) => p !== stale);
    }
    // A player coming back from a reload takes the seat held for them; a
    // newcomer takes the first seat nobody holds.
    const mine = stale
      ? holdSeat(stale.claim.token, stale.claim.seat, stale.claim.kit, false, now)
      : heldSeats.find((h) => h.token === message.resume && !players.some((p) => p.claim.seat === h.seat));
    const seat =
      mine?.seat ??
      seatBesideHeld(
        heldSeats,
        (id) => players.some((player) => player.claim.seat === id),
        (taken) => this.freeSeat(message.setup, map, taken, message.party, now),
      );
    if (seat === undefined) {
      this.reject(socket, "This squad is full.");
      return;
    }
    // The first player in decides the listing; one coming back keeps the squad's.
    const lead = [...players].sort((a, b) => a.claim.seat - b.claim.seat)[0]?.claim;
    const listing = lead
      ? { ...(current.name ? { name: current.name } : {}), ...(lead.listed ? { listed: true as const } : {}) }
      : listingClaim(current, message);
    const player = {
      seat,
      kit: message.kit,
      lobbyUntil: current.lobbyUntil,
      token: mine?.token ?? crypto.randomUUID(),
      setup: players[0]?.claim.setup ?? message.setup,
      look: message.look,
      ...listing,
      ...(current.address ? { address: current.address } : {}),
      ...(current.runner ? { runner: current.runner } : {}),
    } satisfies Claim;
    socket.serializeAttachment(player);
    this.send(socket, { type: "waiting", seat, token: player.token, ack: 0, server: this.env.SERVER_PLACE });
    // Theirs again, or given away because there was no other place.
    if (heldSeats.some((h) => h.seat === seat))
      await this.ctx.storage.put(
        "held",
        heldSeats.filter((h) => h.seat !== seat),
      );
    this.totals.joins++;
    players.push({ socket, claim: player });
    await this.musterChanged(now);
    // A player who was mid-round when the room restarted doesn't wait for anyone,
    // nor does anyone opening a public battle; otherwise the squad musters and
    // the round starts once everyone is ready.
    if (message.playing || message.setup.public) await this.startFromLobby(now);
    await this.scheduleLobbyAlarm(now);
  }

  private lobbyPlayers(now: number, closing?: WebSocket) {
    return this.lobbySockets(now).flatMap(({ socket, state }) => ("seat" in state && socket !== closing ? [{ socket, claim: state }] : []));
  }

  private async heldSeats(now: number) {
    return stillHeld((await this.ctx.storage.get<HeldSeat[]>("held")) ?? [], now);
  }

  // Everyone mustering for the first round hears who is in, their kits and
  // readiness, the match and whether the squad is listed.
  private publishSquad(players: { socket: WebSocket; claim: Claim }[], held: HeldSeat[] = []) {
    if (!players.length) return;
    const seats = this.seatList();
    const bySeat = seats.map((seat) => players.find((p) => p.claim.seat === seat)?.claim);
    const away = seats.map((seat) => (!bySeat[seat] ? held.find((h) => h.seat === seat) : undefined));
    const lead = bySeat.find(Boolean)!;
    const message = {
      type: "squad" as const,
      seated: seats.map((seat) => !!bySeat[seat] || !!away[seat]),
      ready: bySeat.map((c) => !!c?.ready),
      kits: seats.map((seat) => bySeat[seat]?.kit ?? away[seat]?.kit ?? null),
      looks: bySeat.map((c) => c?.look ?? null),
      setup: lead.setup,
      listed: !!lead.listed,
      away: away.map(Boolean),
    };
    for (const { socket } of players) this.send(socket, message);
  }

  // The muster's state after a change: told to everyone, and the round
  // starts once all are in and ready.
  private async musterChanged(now: number, closing?: WebSocket) {
    if (this.room) return;
    const players = this.lobbyPlayers(now, closing),
      held = shownSeats(await this.heldSeats(now), now).filter((h) => !players.some((p) => p.claim.seat === h.seat));
    this.publishSquad(players, held);
    // A seat held for a reloading page doesn't hold the others back: that
    // player drops into the running round when their page is back.
    if (players.length && players.every((p) => p.claim.ready)) await this.startFromLobby(now);
  }

  private async musterReady(socket: WebSocket, claim: Claim, { kit, look = claim.look }: MusterReady, now: number) {
    const next: Claim = { ...claim, look, ...(kit ? { kit, ready: true as const } : {}) };
    delete next.moving;
    if (!kit) delete next.ready;
    socket.serializeAttachment(next);
    // Everyone in and ready, nobody still on their way back from a reload.
    await this.musterChanged(now);
  }

  // The leader moves the squad before the first round: every page rebuilds
  // that battlefield and comes back to its held seat; everyone readies again.
  private async musterMove(claim: Claim, setup: CoopSetup, now: number) {
    const players = this.lobbyPlayers(now);
    if (squadLeader(coopSeats.map((id) => players.some((p) => p.claim.seat === id))) !== claim.seat) return;
    try {
      await this.battle(setup);
    } catch (error) {
      this.countError("next map", error);
      return;
    }
    if (this.room) return;
    const fresh = this.lobbyPlayers(Date.now());
    for (const p of fresh) {
      const next: Claim = { ...p.claim, setup, moving: true };
      delete next.ready;
      p.socket.serializeAttachment(next);
      p.claim = next;
    }
    await this.musterChanged(Date.now());
  }

  private musterListed(claim: Claim, listed: boolean, now: number) {
    const players = this.lobbyPlayers(now);
    if (squadLeader(coopSeats.map((id) => players.some((p) => p.claim.seat === id))) !== claim.seat) return;
    for (const p of players)
      if (p.claim.seat === claim.seat) {
        const next: Claim = { ...p.claim, ...(listed ? { listed: true as const } : {}) };
        if (!listed) delete next.listed;
        p.socket.serializeAttachment(next);
        p.claim = next;
      }
    void this.musterChanged(now);
    this.reportListing(now);
  }

  private async startFromLobby(now: number) {
    if (this.room || this.starting) return;
    const players = this.lobbyPlayers(now);
    if (!players.length) return;
    this.starting = true;
    try {
      const bySeat = coopSeats.map((id) => players.find((p) => p.claim.seat === id));
      this.sessions = bySeat.map((p) => p && { ...p, rate: new InputRate(now) });
      const started = await this.launch(
        bySeat.map((p) => p?.claim.kit ?? null),
        bySeat.find(Boolean)!.claim.setup,
        "start",
      );
      if (started === true) {
        this.letLatecomersIn();
        // Seats held for reloading players end with the muster; they drop in.
        void this.ctx.storage.delete("held");
        return;
      }
      // Still mustering: everyone stays in, readies again and may try once more.
      this.sessions = undefined;
      const left = this.lobbyPlayers(Date.now());
      for (const p of left) {
        const next: Claim = { ...p.claim };
        delete next.ready;
        p.socket.serializeAttachment(next);
      }
      await this.musterChanged(Date.now());
      // After the squad's news, so the muster's status line keeps it.
      const why = started === false ? "The battle didn't start after three tries. Press Ready to try again." : runRefusal(started);
      for (const p of left) this.send(p.socket, { type: "notice", message: why });
    } catch (error) {
      this.countError("start", error);
    } finally {
      this.starting = false;
    }
  }

  async webSocketClose(socket: WebSocket, code?: number) {
    const session = this.sessions?.find((player) => player?.socket === socket);
    if (session) this.drop(session);
    else if (!this.room) {
      const now = Date.now(),
        claim = attached(socket);
      // A mustering player whose page reloaded or navigated (1001) or whose
      // connection dropped (1006) keeps their seat a while. One the page
      // closed itself (a join that never completed, a Leave) frees it at once.
      if (claim && "seat" in claim && claim.token && !claim.left && now < claim.lobbyUntil && (code === 1001 || code === 1006)) {
        const held = (await this.heldSeats(now)).filter((h) => h.token !== claim.token && h.seat !== claim.seat);
        held.push(holdSeat(claim.token, claim.seat, claim.kit, !!claim.moving, now));
        await this.ctx.storage.put("held", held);
      }
      await this.musterChanged(now, socket);
      await this.scheduleLobbyAlarm(now);
    }
    // Left out by hand, in case the closing socket still reads as open here.
    this.reportListing(Date.now(), socket);
  }

  async webSocketError(socket: WebSocket) {
    await this.webSocketClose(socket);
  }

  async alarm() {
    await this.endBans(Date.now());
    // A held seat whose player didn't come back opens up again.
    await this.musterChanged(Date.now());
    await this.scheduleLobbyAlarm(Date.now());
    this.reportListing(Date.now());
  }

  private rejoin(socket: WebSocket, message: Join, now: number) {
    const room = this.room;
    const session = this.sessions?.find((player) => player?.claim.token === message.resume);
    if (session) session.history = true;
    if (!room || !session || (session.returnBy !== undefined && now >= session.returnBy)) {
      this.reject(socket, message.resume ? "Your previous match is no longer available." : "This squad is already fighting.");
      return;
    }
    const previous = session.socket;
    session.socket = socket;
    session.returnBy = session.droppedAt = undefined;
    session.ping = undefined;
    if (message.look) session.claim.look = message.look;
    const { seat, token } = session.claim;
    // A public battle's round may have started without this player (back too
    // late from building the battlefield): their soldier is a bot until now.
    if (room.game.phase !== "ended" && !room.game.humanPlayerIds.includes(seat)) {
      if (session.standIn) room.takeBack(seat, session.standIn, session.claim.look);
      else room.join(seat, message.kit, session.claim.look);
    }
    session.standIn = undefined;
    room.clearInput(seat);
    room.markActive(seat, now);
    socket.serializeAttachment(session.claim);
    if (previous?.readyState === WebSocket.OPEN) this.reject(previous, "You rejoined this seat in another connection.");
    this.send(socket, { type: "waiting", seat, token, ack: room.ack(seat), server: this.env.SERVER_PLACE });
    if (room.game.phase === "ended") {
      session.history = false;
      // The squad moved: this page has built the next battlefield, not the last one.
      if (this.moved()) {
        this.readyForRematch(seat, { type: "rematch", round: this.round, kit: this.nextKits[seat] }, now);
        return;
      }
      const snapshot = room.snapshot();
      // Sent apart from the snapshots that follow, which then start from whole copies again.
      session.relayRoom = undefined;
      this.send(socket, {
        type: "state",
        round: this.round,
        state: wireSnapshot(snapshot),
        copies: allCopies(snapshot),
        local: room.localSnapshot(seat),
        ack: room.ack(seat),
        connected: this.connected(),
        pings: this.pings(),
        events: [],
        history: room.history(),
        honours: room.honours(),
        n: this.count(socket),
      });
      this.readyForRematch(seat, { type: "rematch", round: this.round, kit: this.nextKits[seat] }, now);
    }
  }

  // A player arriving while a round (or its rematch lobby) runs takes the
  // first empty seat: that bot's soldier, where it stands.
  private dropIn(socket: WebSocket, message: Join, lobbyUntil: number, now: number) {
    const room = this.room!,
      sessions = this.sessions!,
      setup = this.nextSetup ?? room.setup;
    const map = this.maps[`${setup.map}:${setup.mode}`]?.map;
    const seat = map && this.freeSeat(setup, map, (id) => !!sessions[id], message.party, now);
    if (seat === undefined || !map) {
      this.reject(
        socket,
        setup.public
          ? "This battle is full. Press Play to find another."
          : `This room is full: ${coopSquadSeats} players are already fighting.`,
      );
      return;
    }
    const claim = {
      seat,
      kit: message.kit,
      lobbyUntil,
      token: crypto.randomUUID(),
      setup: this.nextSetup ?? room.setup,
      look: message.look,
      ...listingClaim(attached(socket) ?? {}, message),
      ...((attached(socket) as Pending | null)?.address ? { address: (attached(socket) as Pending).address } : {}),
      ...((attached(socket) as Pending | null)?.runner ? { runner: (attached(socket) as Pending).runner } : {}),
    } satisfies Claim;
    socket.serializeAttachment(claim);
    const session: PlayerSession = { claim, rate: new InputRate(now), socket, history: true };
    sessions[seat] = session;
    this.nextKits[seat] = null;
    room.join(seat, message.kit, claim.look);
    room.markActive(seat, now);
    this.totals.joins++;
    this.send(socket, { type: "waiting", seat, token: claim.token, ack: room.ack(seat), server: this.env.SERVER_PLACE });
    if (room.game.phase === "ended") {
      session.history = false;
      const snapshot = room.snapshot();
      session.relayRoom = undefined;
      if (!this.moved())
        this.send(socket, {
          type: "state",
          round: this.round,
          state: wireSnapshot(snapshot),
          copies: allCopies(snapshot),
          local: room.localSnapshot(seat),
          ack: room.ack(seat),
          connected: this.connected(),
          pings: this.pings(),
          events: [],
          history: room.history(),
          honours: room.honours(),
          n: this.count(socket),
        });
      if (this.rematchUntil) {
        this.publishRematch();
        this.scheduleRematchExpiry();
      }
    }
  }

  // Whoever took a seat in the lobby while the battle was being built, one whose player was gone by then included.
  private letLatecomersIn() {
    const now = Date.now(),
      { room, sessions } = this;
    if (!room || !sessions) return;
    for (const socket of this.sockets.all()) {
      const claim = attached(socket);
      if (socket.readyState !== WebSocket.OPEN || !claim || !("seat" in claim) || !claim.token || claim.left) continue;
      if (sessions[claim.seat]?.socket?.readyState === WebSocket.OPEN) continue;
      sessions[claim.seat] = { claim, rate: new InputRate(now), socket, history: true };
      room.join(claim.seat, claim.kit, claim.look);
      room.markActive(claim.seat, now);
    }
  }

  // Empties a seat for good: its soldier goes back to its bot and the seat is
  // free for someone else. The room closes once nobody is left in it.
  private release(seat: Seat, message?: string) {
    const session = this.sessions?.[seat];
    if (!session) return;
    this.sessions![seat] = undefined;
    this.nextKits[seat] = null;
    this.room?.leave(seat);
    this.votes.cancel(seat);
    this.ballot?.forget(seat);
    const socket = session.socket;
    if (socket?.readyState === WebSocket.OPEN) {
      if (message) this.reject(socket, message);
      else socket.close(1000, "Left room");
    }
    if (!this.sessions!.some(Boolean)) {
      this.stop(message ?? "Everyone left the squad.");
      return;
    }
    if (this.room?.game.phase === "ended" && this.rematchUntil) this.tryRematch(Date.now());
    this.reportListing(Date.now());
  }

  private drop(session: PlayerSession) {
    session.socket = undefined;
    session.ping = undefined;
    // Moved to another battlefield, each page rebuilds it before it comes back.
    session.returnBy = Date.now() + (this.moved() ? Math.max(movedReturnMs, this.returnMs()) : this.returnMs());
    session.droppedAt = Date.now();
    this.room?.clearInput(session.claim.seat);
    if (this.room?.game.phase === "ended" && this.rematchUntil && !this.settleBallot(Date.now())) {
      this.publishRematch();
      this.scheduleRematchExpiry();
    }
  }

  // A software-rendered CI browser can take longer than a minute to rebuild a big
  // battlefield after a tab reload, so a local test room may hold the seat longer.
  private returnMs() {
    const seconds = Number(this.env.COOP_TEST_RETURN_SECONDS);
    return !this.env.COOP_ORIGIN && Number.isInteger(seconds) && seconds >= 30 && seconds <= 180 ? seconds * 1000 : reconnectMs;
  }

  /** The seats of the round (or of the room about to start one). */
  private seatList(): readonly Seat[] {
    return this.room?.seats ?? (this.battleRoom() ? coopSeats : squadSeats);
  }

  private connected(): Presence {
    return trimSeats(coopSeats.map((seat) => this.sessions?.[seat]?.socket?.readyState === WebSocket.OPEN));
  }

  private pings(): Pings {
    return trimSeats(coopSeats.map((seat) => this.sessions?.[seat]?.ping ?? null));
  }

  /** Whether this is a public battle's room (pb-): known from its name, which survives a sleep. */
  private battleRoom() {
    const name = this.roomName();
    return !!name && isBattleRoom(name);
  }

  /**
   * The seat a newcomer takes, or undefined when the room is full. A squad
   * fills its four seats in order; a public battle puts each newcomer on the
   * side with fewer players (seats alternate sides, src/coop/protocol.ts seatSide).
   */
  private freeSeat(setup: CoopSetup, map: MapDefinition, taken: (seat: number) => boolean, party: Party | undefined, now: number) {
    const seats = coopSeats.slice(0, roomSeats(setup, coopTeamSize(map)));
    return setup.public ? this.parties.seat(setup, seats, taken, party, now) : seats.find((seat) => !taken(seat));
  }

  /** The leader takes the squad into a public battle (worker/go-online.ts). */
  private async takeOnline(seat: Seat, now: number) {
    const name = this.roomName();
    if (!name || !isSquadRoom(name) || !this.env.SQUAD_LOBBY || now - this.wentOnlineAt < 5_000) return;
    this.wentOnlineAt = now;
    const here = () => (this.room ? this.players() : this.lobbyPlayers(Date.now())).filter((p) => p.socket?.readyState === WebSocket.OPEN);
    const answer = await goOnline(
      this.env,
      here().map((p) => p.claim.seat),
      seat,
      now,
    );
    // Someone who doesn't lead asked: the leader needn't wait.
    if (!answer) this.wentOnlineAt = 0;
    else for (const { socket } of here()) this.send(socket!, answer);
  }

  private players() {
    return (this.sessions ?? []).filter((p): p is PlayerSession => !!p);
  }

  // A dropped player's soldier would stand where he was, an easy kill, so a
  // bot fights for him until his player is back.
  private standIn(room: CoopRoom, now: number) {
    for (const session of this.players()) {
      const { seat } = session.claim;
      if (session.droppedAt === undefined || now - session.droppedAt < standInMs || !room.game.humanPlayerIds.includes(seat)) continue;
      const { name, loadout, pendingLoadout } = room.game.players[seat];
      session.standIn = pendingLoadout ?? loadout;
      room.leave(seat);
      this.notifyAll(`${name ?? `Player ${seat + 1}`} dropped out · A bot fights for them · Their place is kept for a minute`);
    }
  }

  // Seats whose player missed the minute to come back are emptied.
  private releaseExpired(now: number) {
    for (const player of this.players()) if (player.returnBy !== undefined && now >= player.returnBy) this.release(player.claim.seat);
  }

  // A slow test machine reloading a big battlefield's briefing mid-lobby can
  // take most of a minute, so local test rooms may hold the lobby longer.
  private rematchTimeout() {
    const seconds = Number(this.env.COOP_TEST_REMATCH_SECONDS);
    if (this.env.COOP_ORIGIN || !Number.isInteger(seconds) || seconds < 10 || seconds > 600) return rematchTimeoutMs;
    return seconds * 1000;
  }

  private idleLimits() {
    const seconds = Number(this.env.COOP_TEST_IDLE_SECONDS);
    if (this.env.COOP_ORIGIN || !Number.isInteger(seconds) || seconds < 6 || seconds > 900)
      return { warn: coopIdleWarnMs, kick: coopIdleKickMs };
    return { warn: (seconds * 2000) / 3, kick: seconds * 1000 };
  }

  // Idle detection: a connected player who has done nothing for the limit
  // gives their soldier back to its bot, as if they had left. (A dropped
  // connection has its own minute to come back.)
  private releaseIdle(room: CoopRoom, now: number) {
    if (room.game.phase !== "playing") return;
    const { kick } = this.idleLimits();
    for (const player of this.players())
      if (player.socket?.readyState === WebSocket.OPEN && room.idleMs(player.claim.seat, now) >= kick)
        this.release(
          player.claim.seat,
          `You were idle for ${Math.round(kick / 1000)} seconds, so a bot took over your soldier. Open the invite again to rejoin.`,
        );
  }

  private publishRematch() {
    const connected = this.connected();
    const seats = this.seatList();
    const ready: Presence = seats.map((seat) => !!this.sessions?.[seat] && this.nextKits[seat] !== null);
    const seated: Presence = seats.map((seat) => !!this.sessions?.[seat]);
    const setup = this.nextSetup ?? this.room!.setup;
    const kits = seats.map((seat) => this.nextKits[seat] ?? this.sessions?.[seat]?.claim.kit ?? null);
    const here = this.voters(),
      now = Date.now();
    const lead = this.sessions?.[squadLeader(seated.map((on, seat) => on && connected[seat])) ?? 0]?.claim;
    for (const player of this.players())
      if (player.socket) {
        this.send(player.socket, {
          type: "rematch",
          round: this.round,
          connected,
          ready,
          seated,
          kit: this.nextKits[player.claim.seat],
          setup,
          kits,
          looks: seats.map((seat) => this.sessions?.[seat]?.claim.look ?? null),
          listed: !!lead?.listed,
          ...(this.ballot?.open(here) ? { ballot: this.ballot.view(player.claim.seat, here, now) } : {}),
        });
      }
  }

  /** Counts the vote on where to fight next (src/coop/ballot.ts); true once it has moved the players on. */
  private settleBallot(now: number) {
    const ballot = this.ballot,
      last = this.nextSetup ?? this.room!.setup,
      next = ballot?.decided(this.voters(), now, (choice) => !choice.public || seatsEverybody(choice.map, this.seated()));
    // A squad staying where it is only has to press Ready.
    if (this.starting || !ballot || !next || next === (last.public ? undefined : ballot.choices[0])) return false;
    this.ballot = undefined;
    if (last.public) {
      this.nextSetup = next;
      reseat(this.sessions!, this.nextKits, newSeats(next, battleSeatCount(next.map), this.seated()));
      this.rematchUntil = now + battleIntermissionMs;
      this.publishRematch();
      this.scheduleRematchExpiry();
      // The leader may have changed how good the bots are since the vote opened.
    } else void this.moveTo({ ...next, difficulty: last.difficulty });
    return true;
  }

  private seated(): Seat[] {
    return this.players().map((p) => p.claim.seat);
  }

  /** The squad leader moved the next round to another battlefield or side. */
  private moved() {
    const next = this.nextSetup,
      last = this.room?.setup;
    return !!next && !!last && (next.map !== last.map || next.side !== last.side || next.mode !== last.mode);
  }

  // The battlefield laid out for the setup's mode, loaded once per room; the
  // setup's mode is settled to what the map can play.
  private async battle(setup: CoopSetup) {
    const key = `${setup.map}:${setup.mode}`;
    const battle = (this.maps[key] ??= await loadRoomBattle(setup.map, setup.mode));
    // Fingerprinted while untouched by any battle (src/coop/protocol.ts coopMapRevision).
    coopMapRevision(battle.map);
    setup.mode = battle.mode;
    this.maps[`${setup.map}:${battle.mode}`] = battle;
    return battle.map;
  }

  // The squad leader picks where the squad fights next. Everyone readies up
  // again (kits differ by army), and the lobby clock starts over, since each
  // page builds the new battlefield before it comes back.
  private async moveSquad(seat: Seat, setup: CoopSetup, now: number) {
    // The leader is the first seat whose player is here (src/coop/muster.ts musterLeader).
    if (squadLeader(this.connected()) === seat && this.rematchUntil && now < this.rematchUntil) await this.moveTo(setup);
  }

  private async moveTo(setup: CoopSetup) {
    const current = this.nextSetup ?? this.room!.setup;
    if (JSON.stringify(current) === JSON.stringify(setup)) return;
    try {
      await this.battle(setup);
    } catch (error) {
      this.countError("next map", error);
      return;
    }
    const room = this.room;
    if (!room || room.game.phase !== "ended" || !this.rematchUntil) return;
    // A split squad changes sides for Players 2 and 4: their kits go too.
    const placeChanged =
      current.map !== setup.map || current.side !== setup.side || current.mode !== setup.mode || !!current.versus !== !!setup.versus;
    this.nextSetup = JSON.stringify(setup) === JSON.stringify(room.setup) ? undefined : setup;
    if (placeChanged) {
      this.ballot = undefined;
      this.nextKits = coopSeats.map(() => null);
      this.rematchUntil = Date.now() + this.rematchTimeout() + movedReturnMs;
    }
    for (const player of this.players()) player.claim.setup = this.nextSetup ?? room.setup;
    this.publishRematch();
    this.scheduleRematchExpiry();
  }

  private readyForRematch(seat: Seat, { kit }: Rematch, now: number) {
    if (now >= this.rematchUntil && !this.room?.setup.public) {
      this.stop("The squad's room closed after waiting too long. Press Rejoin the squad to open it again.");
      return;
    }
    this.nextKits[seat] = kit;
    this.releaseExpired(now);
    if (this.room) this.tryRematch(now);
  }

  // The next round starts once every player still in the room is back and ready.
  private tryRematch(now: number) {
    const battle = !!this.room?.setup.public;
    if (now >= this.rematchUntil && !battle) {
      this.stop("The squad's room closed after waiting too long. Press Rejoin the squad to open it again.");
      return;
    }
    if (this.settleBallot(now)) return;
    // Whoever dropped a while ago doesn't hold the others up: a bot has their
    // soldier until they are back (rejoin). After a move every page is away
    // building the battlefield, so there everyone is waited for.
    const players = this.players().filter((p) => this.moved() || p.droppedAt === undefined || now - p.droppedAt < standInMs),
      connected = this.connected();
    // A public battle's break ends on time: whoever is ready fights, and the
    // rest come in as their pages arrive (rejoin), their soldiers bots till then.
    const due = battle && now >= this.rematchUntil,
      voting = battle && !!this.ballot;
    if (due && !players.some((p) => this.nextKits[p.claim.seat])) {
      this.stop("Nobody came back for the next battle.");
      return;
    }
    if (due || (!voting && players.length && players.every((p) => this.nextKits[p.claim.seat] && connected[p.claim.seat]))) {
      if (this.starting) return;
      this.starting = true;
      const kits = coopSeats.map((seat) => (this.sessions?.[seat] ? this.nextKits[seat] : null)),
        setup = this.nextSetup ?? this.room!.setup;
      void this.launch(kits, setup, "rematch start")
        .then((started) => {
          if (started === false) this.stop("The rematch could not start after three tries. Open the invite again.");
          else if (started !== true) this.stop(runRefusal(started));
        })
        .finally(() => {
          this.starting = false;
        });
    } else {
      this.publishRematch();
      this.scheduleRematchExpiry();
    }
  }

  private scheduleRematchExpiry() {
    clearTimeout(this.rematchTimer);
    const now = Date.now();
    const deadline = Math.min(
      this.rematchUntil,
      this.ballot?.closesAt(this.voters()) ?? Infinity,
      ...this.players().map((p) => p.returnBy ?? Infinity),
      ...this.players().flatMap((p) => (p.droppedAt !== undefined && p.droppedAt + standInMs > now ? [p.droppedAt + standInMs] : [])),
    );
    // The private room keeps the final score and seat tokens in memory for this
    // bounded intermission. No simulation steps or periodic snapshots run here.
    this.rematchTimer = setTimeout(
      () => {
        const now = Date.now();
        if (now >= this.rematchUntil && !this.room?.setup.public)
          this.stop("The squad's room closed after waiting too long. Press Rejoin the squad to open it again.");
        else {
          // A seat whose player didn't come back is emptied; the rest may now all be ready.
          this.releaseExpired(now);
          if (this.room && this.rematchUntil) this.tryRematch(now);
        }
      },
      Math.max(0, deadline - Date.now()),
    );
  }

  private lobbySockets(now: number) {
    return this.sockets.all().flatMap((socket) => {
      if (socket.readyState !== WebSocket.OPEN) return [];
      const state = attached(socket);
      if (!state || !Number.isFinite(state.lobbyUntil) || ("seat" in state && !state.token)) {
        this.reject(socket, "This squad's server restarted. Open the invite link again.");
      } else if ("seat" in state && this.room) {
        return [];
      } else if (now >= state.lobbyUntil) {
        this.reject(socket, "The waiting room expired. Open the test link again.");
      } else if ("joinBy" in state && now >= state.joinBy) {
        this.reject(socket, "The join timed out. Open the test link again.");
      } else {
        return [{ socket, state }];
      }
      return [];
    });
  }

  private async scheduleLobbyAlarm(now: number) {
    const next = Math.min(
      ...this.lobbySockets(now).map(({ state }) => ("joinBy" in state ? Math.min(state.joinBy, state.lobbyUntil) : state.lobbyUntil)),
    );
    // A listed squad waiting for players wakes once a minute to stay on the list.
    const heartbeat = !this.room && this.listingState(now) ? now + squadHeartbeatMs : Infinity;
    // A held seat's expiry, so the muster can go on without that player.
    const held = this.room ? Infinity : nextHeldChange(await this.heldSeats(now), now);
    const at = Math.min(next, heartbeat, held, (await this.removedList()).next(now));
    if (Number.isFinite(at)) await this.ctx.storage.setAlarm(at);
    else await this.ctx.storage.deleteAlarm();
  }

  // Starts a round, loading its battlefield first: the loaded battlefields
  // live only in memory, and a room that slept or restarted has forgotten
  // them. A failure is retried (a fresh load each time) before the squad is
  // told; the lobby or rematch state is untouched until a round is built.
  private async launch(kits: readonly (Loadout | null)[], setup: CoopSetup, what: string): Promise<boolean | Exclude<RunVerdict, "ok">> {
    if (!(this.room && this.room.game.phase !== "ended")) {
      const verdict = await this.claimRun();
      if (verdict !== "ok") {
        this.totals.rejects[`run-${verdict}`] = (this.totals.rejects[`run-${verdict}`] ?? 0) + 1;
        return verdict;
      }
    }
    for (let attempt = 0; attempt < launchAttempts; attempt++) {
      try {
        prepareRoomBattle(await this.battle(setup));
        if (this.room && this.room.game.phase !== "ended") return true;
        this.start(kits, setup);
        return true;
      } catch (error) {
        this.countError(what, error);
        delete this.maps[`${setup.map}:${setup.mode}`];
        await new Promise((resolve) => setTimeout(resolve, 200 * (attempt + 1)));
      }
    }
    return false;
  }

  private start(kits: readonly (Loadout | null)[], setup: CoopSetup) {
    const seconds = Number(this.env.COOP_TEST_SECONDS);
    const shortLocalRound = !this.env.COOP_ORIGIN && Number.isInteger(seconds) && seconds >= 10 && seconds <= 480;
    // Every player sees the match intro together while the round stands to;
    // the short rounds of local browser tests start at once.
    const map = this.maps[`${setup.map}:${setup.mode}`]?.map;
    if (!map) throw Error(`${setup.map} (${setup.mode}) is not loaded`);
    const from = this.missionFrom?.of === missionKey(setup) ? this.missionFrom.from : undefined;
    // Built before anything changes, so a failed build leaves the lobby as it was.
    const room = new CoopRoom(
      kits,
      shortLocalRound ? seconds : undefined,
      setup,
      map,
      shortLocalRound || from ? 0 : standToSeconds(map) * coopTickRate,
      this.env.COOP_TICK_RATE === "30" ? 1 : coopStepTicks,
      this.round,
      // A mission sets its guards afresh each time.
      map.mission ? 1 + Math.floor(Math.random() * 1e6) : undefined,
      from,
    );
    room.game.closingTicks = shortLocalRound ? closeRules.ticks / 4 : closeRules.ticks;
    const rate = stepsPerSecond(room.stepTicks);
    clearTimeout(this.rematchTimer);
    this.rematchUntil = 0;
    this.nextSetup = this.ballot = undefined;
    this.nextKits = coopSeats.map(() => null);
    this.round++;
    this.totals.rounds++;
    this.room = room;
    this.faults.battleBegins(map.id);
    dropOtherMaps(this.maps, map);
    this.startedAt = Date.now();
    for (const player of this.players()) {
      player.standIn = undefined;
      room.looks[player.claim.seat] = player.claim.look ?? null;
      this.room.markActive(player.claim.seat, this.startedAt);
    }
    this.stats = new RoomStatsWindow(this.startedAt, room.seats.length, room.stepTicks);
    this.publish(this.room);
    const clock = (this.clock = new PlayerClock(1000 / rate));
    const beat = () => {
      try {
        const room = this.room!;
        const now = Date.now();
        clock.update(now);
        this.releaseExpired(now);
        if (this.room === room) this.releaseIdle(room, now);
        if (this.room === room) this.standIn(room, now);
        if (this.room !== room) return;
        const { steps, lost } = clock.steps(now, this.startedAt, room.game.tick, room.stepTicks);
        this.stats.timer(now, steps, lost, clock.correction);
        // After two steps the snapshot goes out once, after the last.
        let publishDue = false;
        for (let i = 0; i < steps; i++) {
          room.step(now);
          if (room.game.phase === "ended") this.publish(room);
          else publishDue = true;
          if (room.game.tick % ((runRenewMs / 1000) * coopTickRate) === 0) this.renewRun();
          if (room.game.tick % coopTickRate === 0) {
            this.reportListing(now);
            if (room.setup.public) this.checkFairPlay(room, now);
          }
          if (room.game.phase === "ended") {
            this.roundEnded(room);
            break;
          }
        }
        if (publishDue && this.room === room && room.game.phase !== "ended") this.publish(room);
      } catch (error) {
        this.countError("tick", error);
        this.stop("The battle was interrupted.");
      }
    };
    this.timer = steadyTimer(1000 / rate, beat, (hidden) => this.stats.look(hidden), clock.time);
  }

  // The round is over: the timer stops and the squad's lobby opens, or a
  // public battle names its next battlefield.
  private roundEnded(room: CoopRoom) {
    this.faults.battleEnds();
    this.timer?.stop();
    this.timer = undefined;
    const from = resumeOf(room.game.mission);
    this.missionFrom = from && { from, of: missionKey(room.setup) };
    this.sendTally();
    this.logStats({ coopRoom: this.status(), roundEnded: summarizeWindows(this.recent), totals: this.totals });
    if (room.setup.public) {
      // A public battle moves on by itself: its players vote on where, every page
      // builds that battlefield, and the round starts with whoever is back in time.
      this.ballot = new Ballot(battleChoices(room.setup, this.seated(), foughtOn), Date.now(), true);
      this.nextKits = coopSeats.map(() => null);
      this.rematchUntil = Date.now() + ballotRules.publicMs + battleIntermissionMs;
    } else {
      this.ballot = new Ballot(squadChoices(room.setup), Date.now(), false);
      this.rematchUntil = Date.now() + this.rematchTimeout();
    }
    this.publishRematch();
    this.scheduleRematchExpiry();
  }

  private publish(room: CoopRoom) {
    const sessions = this.players();
    for (const session of sessions) {
      const socket = session.socket;
      if (socket?.readyState === WebSocket.OPEN && socket.bufferedAmount > maxQueuedBytes + (session.slack ?? 0)) {
        this.drop(session);
        this.totals.fellBehind++;
        socket.close(1013, "Connection fell behind");
      }
    }
    // Between whole ticks only what moved goes out, with no whole snapshot to copy from.
    const { snapshot: state, wire } = room.publish();
    const events = room.takeEvents();
    try {
      if (!room.drill) for (const e of events) tallyEvent(this.tally, e);
    } catch {
      /* The tally never stops a match. */
    }
    if (Date.now() - this.tallySentAt >= reportEveryMs) this.sendTally();
    const connected = JSON.stringify(this.connected()),
      pings = JSON.stringify(this.pings());
    // Serialize the common presentation state once. Only the owner receives
    // their private movement and HUD details and input acknowledgement.
    const stateJson = encodeState(wire),
      eventsWire = wireEvents(events);
    // Each page's own soldiers go into the room's snapshot (near ones every tick, far ones less often).
    const head = '{"type":"state","round":' + this.round + ',"state":',
      tail = ',"events":' + JSON.stringify(eventsWire);
    const now = Date.now();
    // Once a second, the room's stats ride along to players recording a profile.
    let stats = "";
    if (this.stats.due(now)) {
      const window = this.stats.take(
        now,
        [...room.seats.map((seat) => room.inputCounts(seat))],
        room.game.players.length,
        room.game.projectiles.length,
      );
      this.keep(window, now);
      if (sessions.some((session) => (session.profileUntil ?? 0) > now)) stats = ',"server":' + JSON.stringify(window);
    }
    const honours = room.game.phase === "ended" ? ',"honours":' + JSON.stringify(room.honours()) : "";
    const voters = room.setup.public && this.votes.running !== undefined ? this.voters() : undefined;
    let historyBytes = 0,
      // The biggest snapshot a page got: they differ by the soldiers near each.
      bytes = head.length + stateJson.length + tail.length;
    for (const session of sessions) {
      const {
        claim: { seat },
        socket,
      } = session;
      if (socket?.readyState === WebSocket.OPEN) {
        this.stats.buffered(seat, socket.bufferedAmount);
        // A rejoin's history may leave its own size queued for a while.
        if (socket.bufferedAmount <= skipQueuedBytes) session.slack = 0;
        // A page owed every copy waits for the next whole tick's.
        if (!state && session.history) continue;
        if (!session.history && (socket.bufferedAmount > skipQueuedBytes + (session.slack ?? 0) || (!state && session.missed))) {
          // Still sending older snapshots: keep only what this one adds that
          // a later snapshot cannot (its events).
          const missed = (session.missed ??= []);
          missed.push(...eventsWire);
          if (state) this.totals.skipped++;
          if (missed.length > maxMissedEvents) {
            this.drop(session);
            this.totals.fellBehind++;
            socket.close(1013, "Connection fell behind");
          }
          continue;
        }
        // A new round's room: the page holds none of its soldiers yet, so each goes whole.
        if (session.relayRoom !== room) {
          session.relay = { sent: new Map() };
          session.relayRoom = room;
        }
        const view = session.relay!;
        const all = !!(session.missed || session.history);
        // A page sent every copy holds every soldier as of this snapshot.
        if (all) room.holdsAll(view);
        let lead = head + withSoldiers(stateJson, room.soldiersFor(seat, view)) + tail;
        bytes = Math.max(bytes, lead.length);
        if (session.missed) {
          lead =
            head +
            withSoldiers(stateJson, "") +
            ',"events":' +
            JSON.stringify([...session.missed, ...eventsWire]) +
            ',"copies":' +
            encodeState(allCopies(state!));
          session.missed = undefined;
        }
        let history = "";
        if (session.history) {
          history = ',"history":' + room.historyJson() + ',"copies":' + encodeState(allCopies(state!));
          session.history = false;
          session.slack = history.length;
          historyBytes += history.length;
        }
        let extra = (session.profileUntil ?? 0) > now ? stats : "";
        if (all || session.connected !== connected) extra += ',"connected":' + (session.connected = connected);
        if (all || (session.pings !== pings && now - (session.pingsAt ?? 0) >= pingsEveryMs)) {
          extra += ',"pings":' + (session.pings = pings);
          session.pingsAt = now;
        }
        // Only an idle player hears how long they have left.
        const idle = room.game.phase === "playing" ? room.idleMs(seat, now) : 0,
          limits = this.idleLimits();
        if (idle >= limits.warn) extra += ',"idle":' + Math.max(0, Math.ceil((limits.kick - idle) / 1000));
        const vote = voters && this.votes.view(seat, voters, now);
        if (vote) extra += ',"vote":' + JSON.stringify(vote);
        if (honours) extra += honours;
        socket.send(
          lead +
            history +
            extra +
            ',"local":' +
            room.localFor(seat, view) +
            ',"ack":' +
            room.ack(seat) +
            ',"n":' +
            this.count(socket) +
            "}",
        );
      }
    }
    this.stats.publish(bytes, events.length, historyBytes);
    this.totals.publishes++;
  }

  private count(socket: WebSocket) {
    const n = (stateCount.get(socket) ?? 0) + 1;
    stateCount.set(socket, n);
    return n;
  }

  // Fair play in public battles (src/coop/fair-play.ts).

  /** The players who may vote: every seated player with a page in the room. */
  private voters(): Seat[] {
    return this.players()
      .filter((p) => p.socket?.readyState === WebSocket.OPEN)
      .map((p) => p.claim.seat);
  }

  private async removedList() {
    this.removed ??= new RemovedList((await this.ctx.storage.get<[string, number][]>("bans")) ?? []);
    return this.removed;
  }

  /** Forgets the players whose ban is over. */
  private async endBans(now: number) {
    const bans = (await this.ctx.storage.get<[string, number][]>("bans")) ?? [],
      left = bans.filter(([, until]) => until > now);
    if (left.length === bans.length) return;
    if (left.length) await this.ctx.storage.put("bans", left);
    else await this.ctx.storage.delete("bans");
  }

  /** Bans from before the codes had a key (worker/old-codes.ts): over long ago, and never deleted. Says whether there were any. */
  async clearOldBans(): Promise<boolean> {
    return await this.ctx.storage.delete("removed");
  }

  private notifyAll(message: string, except?: Seat) {
    for (const p of this.players()) if (p.socket && p.claim.seat !== except) this.send(p.socket, { type: "notice", message });
  }

  private reportPlayer(caller: Claim, target: Seat, reason: ReportReason, now: number) {
    const room = this.room!;
    const result = this.votes.report(caller.seat, caller.address ?? `seat ${caller.seat}`, target, reason, this.voters(), now);
    const socket = this.sessions?.[caller.seat]?.socket;
    if (result === "invalid") return;
    const { stats, refusedSteps } = room.fairPlay(target);
    this.logFairPlay({ fairPlay: "report", target, reason, result, record: { ...stats.summary(), refusedSteps } });
    const name = `Player ${target + 1}`;
    const answers: Record<Exclude<typeof result, "invalid" | "started" | "counted">, string> = {
      busy: `Thank you · Your report on ${name} is kept · Another vote is running`,
      callerCooldown: `Thank you · Your report on ${name} is kept · You can call another vote in a couple of minutes`,
      targetCooldown: `Thank you · Your report on ${name} is kept · A vote on them just ended`,
      tooFew: `Thank you · Your report on ${name} is kept · Too few players here to vote`,
    };
    if (result === "started")
      this.notifyAll(`A vote to remove ${name} has begun · ${reportReasonLabels[reason]} · Answer it on screen`, target);
    else if (result !== "counted" && socket) this.send(socket, { type: "notice", message: answers[result] });
    this.settleVote(now);
  }

  private settleVote(now: number) {
    const outcome = this.votes.settle(this.voters(), now);
    if (outcome) this.voteSettled(outcome, now);
  }

  private voteSettled(outcome: VoteOutcome, now: number) {
    const name = `Player ${outcome.target + 1}`;
    const session = this.sessions?.[outcome.target];
    this.logFairPlay({
      fairPlay: "vote",
      ...outcome,
      record: this.room ? { ...this.room.fairPlay(outcome.target).stats.summary() } : null,
    });
    if (!outcome.passed) {
      this.notifyAll(`The vote on ${name} did not pass (${outcome.yes} of ${outcome.needed} yes)`);
      return;
    }
    this.totals.rejects.votedOut = (this.totals.rejects.votedOut ?? 0) + 1;
    if (session?.claim.address) {
      const removed = this.removed ?? new RemovedList();
      this.removed = removed;
      removed.add(session.claim.address, now);
      void this.ctx.storage.put("bans", removed.entries(now));
      void this.scheduleLobbyAlarm(now);
    }
    if (session?.socket)
      this.send(session.socket, {
        type: "error",
        removed: true,
        message: `The players of this battle voted you out of it (${reportReasonLabels[outcome.reason].toLowerCase()}). Press Play online to find another battle.`,
      });
    this.notifyAll(`${name} was removed by a vote of the battle (${outcome.yes} yes) · A bot takes their soldier`, outcome.target);
    this.release(outcome.target);
  }

  /** Once a second in a public battle: decide a vote that ran out, and look at each player's record. */
  private checkFairPlay(room: CoopRoom, now: number) {
    this.settleVote(now);
    for (const seat of room.game.humanPlayerIds) {
      const { stats, refusedSteps } = room.fairPlay(seat);
      for (const flag of stats.newFlags(refusedSteps)) {
        this.logFairPlay({ fairPlay: "flag", seat, flag, record: { ...stats.summary(), refusedSteps } });
        // A run of team kills puts the question to the battle; the other flags are for review only.
        if (flag === "teamKilling" && this.votes.callVote(seat, "teamKilling", this.voters(), now))
          this.notifyAll(
            `Player ${seat + 1} has been ${fairPlayFlagLabels.teamKilling} · The battle votes on removing them · Answer it on screen`,
            seat,
          );
      }
    }
  }

  // A report, a vote's end or a flag: one line to the log and Analytics Engine
  // (kind "fairPlay"; tools/coop-rooms.mjs lists them). Seats only, no names
  // or addresses.
  private logFairPlay(line: Record<string, unknown>) {
    const json = JSON.stringify({
      ...line,
      room: this.ctx.id.toString().slice(0, 16),
      map: this.room?.setup.map ?? null,
      tick: this.room?.game.tick ?? 0,
    });
    console.log(json);
    try {
      this.env.COOP_STATS?.writeDataPoint(
        fairPlayPoint(this.ctx.id.toString(), this.roomName(), json, this.room?.setup.map, this.room?.game, this.voters().length),
      );
    } catch (error) {
      this.countError("fairPlay", error);
    }
  }

  private send(socket: WebSocket, message: RoomMessage) {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }

  private reject(socket: WebSocket, message: string) {
    this.totals.rejects[message] = (this.totals.rejects[message] ?? 0) + 1;
    this.send(socket, { type: "error", message });
    socket.close(1008, "Room policy");
  }

  private countError(where: string, error: unknown) {
    console.error(`Co-op room ${where} failed`, error);
    this.faults.keep(where, error, { map: this.room?.setup.map, tick: this.room?.game.tick });
    const key = `${where}: ${String(error).slice(0, 120)}`;
    this.totals.errors[key] = (this.totals.errors[key] ?? 0) + 1;
  }

  // A second of the room's numbers: kept for /stats, and a minute's summary
  // goes to the Worker's log (wrangler tail, or Workers Logs in the dashboard).
  private keep(window: RoomStats, now: number) {
    this.recent.push({ at: new Date(now).toISOString(), ...window });
    if (this.recent.length > keptWindows) this.recent.shift();
    if (++this.windowCount % logEveryWindows === 0)
      this.logStats({ coopRoom: this.status(), lastMinute: summarizeWindows(this.recent.slice(-logEveryWindows)) });
  }

  // One stats line: to the Worker's log, and kept for months in Analytics
  // Engine. The room is named by a short piece of its Durable Object id, not
  // its code (a private room's code is its key); open squads add their name.
  private logStats(line: { coopRoom: ReturnType<FortVauxRoom["status"]> } & Record<string, unknown>) {
    const json = JSON.stringify(line);
    console.log(json);
    try {
      this.env.COOP_STATS?.writeDataPoint(statsPoint(this.ctx.id.toString(), this.roomName(), json, line));
    } catch (error) {
      this.countError("stats", error);
    }
  }

  private status() {
    const room = this.room;
    return {
      round: this.round,
      map: room?.setup.map ?? null,
      side: room?.setup.side ?? null,
      phase: room?.game.phase ?? "lobby",
      tick: room?.game.tick ?? 0,
      teamSize: room?.game.teamSize ?? 0,
      playersConnected: this.sessions ? this.connected().filter(Boolean).length : 0,
      playersSeated: this.players().length,
      pings: this.pings(),
      profiling: trimSeats(coopSeats.map((seat) => (this.sessions?.[seat]?.profileUntil ?? 0) > Date.now())),
    };
  }

  private report() {
    return {
      now: new Date().toISOString(),
      ...this.status(),
      lastMinute: summarizeWindows(this.recent.slice(-logEveryWindows)),
      lastFiveMinutes: summarizeWindows(this.recent),
      totals: this.totals,
      note: "One-second windows from this room's Worker. Its clock stands still while code runs, and stops at the next beat while its timer waits, so only what a player's input found late shows here (worker/steady-timer.ts). Time a room from outside with tools/coop-line.ts. CPU time per request is on the Cloudflare dashboard (Workers > sector-control-coop > Metrics).",
      windows: this.recent,
    };
  }

  // The room ran this battle itself, so it reports to the War Office
  // (worker/war-office.ts) for its players: guests' browsers don't.
  // A missing binding, an outage or a slow War Office drops the counts and
  // never reaches the match: nothing here throws or is awaited.
  // An open squad's name: known since its first request, or read back from
  // any of its sockets (closing ones too) after a wake from hibernation.
  private roomName() {
    this.name ??= this.sockets
      .all()
      .map((socket) => attached(socket)?.name)
      .find(Boolean);
    return this.name;
  }

  /** This room as the quick-join list shows it, or null when it isn't listed. */
  private listingState(now: number, closing?: WebSocket): SquadListing | null {
    const claims = this.room
      ? this.players().map((p) => p.claim)
      : this.lobbySockets(now).flatMap(({ socket, state }) => ("seat" in state && socket !== closing ? [state] : []));
    const name = this.roomName();
    if (!name || !claims.length) return null;
    // The player in the lowest seat speaks for the room (the first, while they stay).
    const lead = [...claims].sort((a, b) => a.seat - b.seat)[0];
    if (!lead.listed || claims.length >= coopSquadSeats || isBattleRoom(name)) return null;
    const setup = this.nextSetup ?? this.room?.setup ?? lead.setup;
    const phase = !this.room ? "waiting" : this.room.game.phase === "ended" ? "ended" : "playing";
    const mission = setup.mode === "mission" ? { mission: true as const } : {};
    return {
      room: name,
      map: setup.map,
      side: setup.side,
      players: claims.length,
      phase,
      difficulty: setup.difficulty ?? "regular",
      ...mission,
    };
  }

  // Tells the lobby about a change at once, and repeats it once a minute.
  /** A public battle as the Play button's matchmaker sees it, or null when nobody is in it. */
  private battleState(now: number, closing?: WebSocket): BattleListing | null {
    const name = this.roomName();
    if (!name || !isBattleRoom(name)) return null;
    const players = this.room
      ? this.players().length
      : this.lobbySockets(now).filter(({ socket, state }) => "seat" in state && socket !== closing).length;
    const setup = this.currentSetup();
    if (!players || !setup) return null;
    // Friends on their way count, so that the matchmaker gives nobody else their places.
    const coming = this.parties.waiting((seat) => !!this.sessions?.[seat], now).length;
    const map = this.maps[`${setup.map}:${setup.mode}`]?.map;
    const phase = !this.room ? "waiting" : this.room.game.phase === "ended" ? "ended" : "playing";
    return {
      room: name,
      map: setup.map,
      players: players + coming,
      seats: map ? roomSeats(setup, coopTeamSize(map)) : coopBattleSeats,
      phase,
      ...(this.room ? battleEnds(this.room.game, phase, this.rematchUntil, now) : {}),
    };
  }

  // The cap on rooms running at once (src/net/room-cap.ts), kept by the
  // squad lobby. Only open squads and public battles count: the private test
  // rooms and local rooms have no name here. Any failure lets the round
  // start, so a lobby outage never stops a battle.
  private async claimRun(): Promise<RunVerdict> {
    const name = this.roomName();
    if (!name || !this.env.SQUAD_LOBBY) return "ok";
    const lead = this.sessions?.find((s) => s?.claim.runner)?.claim.runner ?? "";
    try {
      return await this.env.SQUAD_LOBBY.getByName("lobby").claimRun(name, lead);
    } catch (error) {
      console.warn("Room cap check skipped", error);
      return "ok";
    }
  }

  private renewRun() {
    this.tellLobby((lobby, name) => lobby.renewRun(name), "Room cap renewal dropped");
  }

  private endRun() {
    this.tellLobby((lobby, name) => lobby.endRun(name), "Room cap release dropped");
  }

  private tellLobby(call: (lobby: DurableObjectStub<SquadLobby>, name: string) => unknown, failure: string) {
    const name = this.roomName();
    if (!name || !this.env.SQUAD_LOBBY) return;
    try {
      this.ctx.waitUntil(
        Promise.resolve(call(this.env.SQUAD_LOBBY.getByName("lobby"), name)).catch((error) => console.warn(failure, error)),
      );
    } catch (error) {
      console.warn(failure, error);
    }
  }

  private reportListing(now: number, closing?: WebSocket) {
    if (this.battleRoom()) {
      let battle: BattleListing | null;
      try {
        battle = this.battleState(now, closing);
      } catch {
        return;
      }
      const key = JSON.stringify(battle);
      if (key === this.listing && (battle === null || now - this.listingAt < squadHeartbeatMs)) return;
      this.listing = key;
      this.listingAt = now;
      const name = this.roomName();
      if (!name || !this.env.SQUAD_LOBBY) return;
      // Reports can overtake each other, and several may fall in one millisecond.
      const said = Math.max(now, this.listingSaid + 1);
      this.listingSaid = said;
      try {
        this.ctx.waitUntil(
          Promise.resolve(this.env.SQUAD_LOBBY.getByName("lobby").reportBattle(name, battle, said)).catch((error) =>
            console.warn("Battle report dropped", error),
          ),
        );
      } catch (error) {
        console.warn("Battle report dropped", error);
      }
      return;
    }
    let listing: SquadListing | null;
    try {
      listing = this.listingState(now, closing);
    } catch {
      return;
    }
    const key = JSON.stringify(listing);
    if (key === this.listing && (listing === null || now - this.listingAt < squadHeartbeatMs)) return;
    const name = listing?.room ?? this.roomName();
    this.listing = key;
    this.listingAt = now;
    if (!name || !this.env.SQUAD_LOBBY) return;
    try {
      this.ctx.waitUntil(
        Promise.resolve(this.env.SQUAD_LOBBY.getByName("lobby").report(name, listing)).catch((error) =>
          console.warn("Squad list report dropped", error),
        ),
      );
    } catch (error) {
      console.warn("Squad list report dropped", error);
    }
  }

  private sendTally() {
    this.tallySentAt = Date.now();
    if (countsTotal(this.tally) === 0) return;
    const counts = this.tally;
    this.tally = emptyCounts();
    try {
      this.ctx.waitUntil(
        Promise.resolve(this.env.WAR_OFFICE?.getByName("war").addFromRoom(counts)).catch((error) =>
          console.warn("War Office report dropped", error),
        ),
      );
    } catch (error) {
      console.warn("War Office report dropped", error);
    }
  }

  private stop(message?: string) {
    this.faults.battleEnds();
    this.endRun();
    this.sendTally();
    this.timer?.stop();
    this.timer = undefined;
    clearTimeout(this.rematchTimer);
    this.rematchUntil = 0;
    this.nextSetup = this.ballot = undefined;
    this.round = 0;
    this.room = undefined;
    this.sessions = undefined;
    for (const socket of this.sockets.all()) {
      if (socket.readyState !== WebSocket.OPEN) continue;
      if (message) this.send(socket, { type: "error", message });
      socket.close(1000, "Room closed");
    }
    this.reportListing(Date.now());
  }
}
