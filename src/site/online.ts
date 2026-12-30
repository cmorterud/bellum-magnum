// What is going on online right now: the open squads and public battles the
// co-op Worker's lobby lists (worker/squad-lobby.ts). One poll feeds whichever
// page is open; each room's ping is timed once, with its setup lookup, which
// the room object itself answers from wherever Cloudflare placed it.
import {
  battleTimeLabel,
  difficultyNames,
  isBattleRoom,
  listedCount,
  pickSquad,
  readSquadList,
  removedFromRooms,
  squadPhaseLabel,
  type BattleListing,
  type SquadListing,
} from "../coop/squads";
import type { Difficulty } from "../sim-types";
import { missionBriefs } from "../missions/brief";
import { boardAllowed } from "../war-tally";
import { armyName, fieldById, modeOf, squadPlaces, type Field, type ModeId, type Side } from "./catalogue";
import { escapeHTML } from "./dom";

const loopback = () => location.hostname === "localhost" || location.hostname === "127.0.0.1";
/** The co-op Worker's address, or undefined on a build without one. */
export const coopEndpoint = (): string | undefined =>
  import.meta.env.VITE_COOP_URL || (loopback() ? `http://${location.hostname}:8787` : undefined);

export interface Front {
  squads: SquadListing[];
  battles: BattleListing[];
  /** Milliseconds to add to this computer's clock for the server's. */
  skew: number;
  pings: ReadonlyMap<string, number | null>;
  state: "looking" | "live" | "unreachable";
}
// A squad someone just raised shows within about ten seconds.
const refreshMs = 10_000;
const pingedRooms = 6;

export class OnlineFront {
  private front: Front = { squads: [], battles: [], skew: 0, pings: new Map(), state: "looking" };
  private pings = new Map<string, number | null>();
  private listeners = new Set<(front: Front) => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private asking = false;
  constructor(
    readonly endpoint = coopEndpoint(),
    /** Automated browsers read no live board. */
    readonly allowed = boardAllowed({ endpoint, search: location.search, webdriver: navigator.webdriver === true }),
    private get: typeof fetch = (...a) => fetch(...a),
  ) {}

  /** Hears the front now and after every change, until the returned function is called. */
  watch(heard: (front: Front) => void): () => void {
    this.listeners.add(heard);
    heard(this.front);
    if (this.allowed && !this.asking && this.timer === undefined) void this.refresh();
    return () => {
      this.listeners.delete(heard);
      if (this.listeners.size) return;
      clearTimeout(this.timer);
      this.timer = undefined;
    };
  }

  private tell(next: Partial<Front>) {
    this.front = { ...this.front, ...next, pings: this.pings };
    for (const heard of [...this.listeners]) heard(this.front);
  }

  private async refresh() {
    this.asking = true;
    this.timer = undefined;
    if (!document.hidden)
      try {
        const response = await this.get(new URL("/coop-squads", this.endpoint), { cache: "no-store" });
        if (!response.ok) throw Error(String(response.status));
        const { squads, battles = [], at } = readSquadList(await response.json());
        this.tell({ squads, battles, skew: at ? at - Date.now() : this.front.skew, state: "live" });
        const fresh = [...squads.slice(0, pingedRooms), ...battles.slice(0, pingedRooms)].filter((s) => !this.pings.has(s.room));
        if (fresh.length) {
          await Promise.all(fresh.map((s) => this.ping(s.room)));
          this.tell({});
        }
      } catch {
        // The list stays as it was; before a first answer, say so instead of looking for ever.
        if (this.front.state === "looking") this.tell({ state: "unreachable" });
      }
    this.asking = false;
    if (this.listeners.size) this.timer = setTimeout(() => void this.refresh(), refreshMs);
  }

  private async ping(room: string) {
    this.pings.set(room, null);
    const started = performance.now();
    try {
      const response = await this.get(new URL(`/coop/${room}/setup`, this.endpoint), { cache: "no-store" });
      if (response.ok) this.pings.set(room, Math.round(performance.now() - started));
    } catch {
      /* no ping shown */
    }
  }

  /** What a squad's room is playing, so joining opens the right battle the first time. */
  async setupOf(room: string): Promise<{ field: Field; side: Side; mode: ModeId; versus: boolean } | undefined> {
    if (!this.endpoint) return;
    try {
      const response = await this.get(new URL(`/coop/${room}/setup`, this.endpoint), {
        cache: "no-store",
        signal: AbortSignal.timeout(2500),
      });
      const setup = response.ok ? ((await response.json()) as { setup?: Record<string, unknown> | null }).setup : undefined;
      const field = fieldById(typeof setup?.map === "string" ? setup.map : undefined);
      if (!field) return;
      return {
        field,
        side: setup!.side === "red" ? "red" : "blue",
        mode: modeOf(field, String(setup!.mode ?? "")).id,
        versus: setup!.versus === true,
      };
    } catch {
      return; // the room itself still says when the page joins
    }
  }

  /** The open squad to join for company on a mission, asked for afresh so that two who press together meet. */
  async squadOn(map: string, difficulty: Difficulty): Promise<SquadListing | undefined> {
    try {
      const response = await this.get(new URL("/coop-squads", this.endpoint), { cache: "no-store", signal: AbortSignal.timeout(2500) });
      return response.ok ? pickSquad(readSquadList(await response.json()).squads, map, difficulty) : undefined;
    } catch {
      return; // he raises a squad of his own
    }
  }

  /** The matchmaker's pick: a public battle with a free place, or a new one. */
  async quickMatch(): Promise<{ room: string; field: Field }> {
    const url = new URL("/coop-battle", this.endpoint),
      avoid = removedFromRooms();
    if (avoid.length) url.searchParams.set("avoid", avoid.join(","));
    const response = await this.get(url, { cache: "no-store" });
    const match = response.ok ? ((await response.json()) as { room?: unknown; map?: unknown }) : undefined;
    const field = fieldById(typeof match?.map === "string" ? match.map : undefined);
    if (typeof match?.room !== "string" || !isBattleRoom(match.room) || !field) throw Error("No battle to join");
    return { room: match.room, field };
  }
}

const pingText = (ms: number | null | undefined) => (typeof ms === "number" ? `${ms} ms` : "");

export function squadRowHTML(squad: SquadListing, ping?: number | null) {
  const field = fieldById(squad.map);
  if (!field) return "";
  const seats = Array.from({ length: squadPlaces }, (_, i) => `<i class="${i < squad.players ? "taken" : ""}"></i>`).join("");
  const mission = squad.mission && field.modes.find((m) => m.mission)?.mission;
  return `<li class="live-row"><span class="live-where"><b>${escapeHTML(mission ? missionBriefs[mission.id].name : field.name)}</b><small>${escapeHTML(armyName(field, squad.side))} · ${difficultyNames[squad.difficulty ?? "regular"]} bots</small></span>
    <span class="live-seats" role="img" aria-label="${squad.players} of ${squadPlaces} soldiers">${seats}</span>
    <span class="live-when">${squadPhaseLabel(squad.phase)}</span><span class="live-ping">${pingText(ping)}</span>
    <button type="button" class="s-button small" data-join-squad="${escapeHTML(squad.room)}">Join</button></li>`;
}

export function battleRowHTML(battle: BattleListing, now: number, ping?: number | null) {
  const field = fieldById(battle.map);
  if (!field) return "";
  const full = battle.players >= battle.seats;
  return `<li class="live-row${full ? " full" : ""}"><span class="live-where"><b>${escapeHTML(field.name)}</b><small>${escapeHTML(armyName(field, "blue"))} against ${escapeHTML(armyName(field, "red"))}</small></span>
    <span class="live-count"><b>${battle.players}</b> of ${battle.seats} players<i style="--full:${(battle.players / Math.max(1, battle.seats)).toFixed(3)}"></i></span>
    <span class="live-when">${escapeHTML(battleTimeLabel(battle, now))}</span><span class="live-ping">${pingText(ping)}</span>
    ${full ? `<span class="live-full">Full</span>` : `<button type="button" class="s-button small" data-join-battle="${escapeHTML(battle.room)}">Join</button>`}</li>`;
}

/** "3 open squads now", for a door or a hero. */
export const squadsNow = (front: Front) =>
  front.squads.length
    ? `${listedCount(front.squads.length)} open squad${front.squads.length === 1 ? "" : "s"} now`
    : "Send a link and play";
/** The people somebody could fight beside or against this minute: those in battles and squads with a place free. */
export function company(front: Pick<Front, "squads" | "battles" | "state">): { people: number; page: "pvp" | "co-op" } {
  const count = (rooms: { players: number }[]) => rooms.reduce((sum, r) => sum + r.players, 0);
  const fighting = front.state === "live" ? count(front.battles.filter((b) => b.players < b.seats)) : 0,
    squads = front.state === "live" ? count(front.squads.filter((s) => s.players < squadPlaces)) : 0;
  return { people: fighting + squads, page: fighting || !squads ? "pvp" : "co-op" };
}
const people = (n: number) => (n === 1 ? "1 person is" : `${n} people are`);
/** "2 people are playing online now." Nothing while nobody is. */
export function onlineNow(front: Pick<Front, "squads" | "battles" | "state">) {
  const { people: n } = company(front);
  return n ? `${people(n)} playing online now.` : "";
}
/** The public battles' own count, for their door and their button. */
export function playersNow(front: Pick<Front, "battles">, nobody: string) {
  const players = front.battles.reduce((sum, b) => sum + b.players, 0);
  return players ? `${players} player${players === 1 ? "" : "s"} in battle now` : nobody;
}
