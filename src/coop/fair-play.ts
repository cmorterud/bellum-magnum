// Fair play in public battles (pb- rooms), where strangers fight together
// and nobody signs in.
//
// The room runs the whole simulation: a page only sends what its player
// pressed (src/coop/protocol.ts readClientMessage), so how fast a soldier
// walks, how fast a rifle fires and whether a round struck are the server's
// own sums. What a page can still bend is how much it sends and when, and the
// tick it says its screen was drawing (src/lag-compensation.ts). The checks
// here keep those honest:
//
// - StepBudget: a walking step taken for a folded input (one that arrived
//   late, or a burst after a stall) is paid for by a tick that took none, so
//   flooding the room with inputs can't walk a soldier faster than the clock.
// - allowedRewind: the room judges a page's shots at most a little further
//   back than that page's own measured round trip, not a flat half second.
// - FairPlayStats: what each seat fired, struck and killed this life in the
//   room, flagged when it crosses a line no honest player does (team kills)
//   or few do (accuracy and head shots far beyond anyone's). Flags are logged
//   for review and a run of team kills calls a vote; they never remove anyone
//   by themselves.
// - VoteKick: any player can report another; a report calls a vote the whole
//   battle answers, and a vote that passes removes that player from the
//   battle (their address is kept out of the room for half an hour).

import { maxRewindTicks } from "../lag-compensation";
import type { Event, Team } from "../sim-types";

export const reportReasons = ["cheating", "teamKilling", "griefing"] as const;
export type ReportReason = (typeof reportReasons)[number];
export const isReportReason = (value: unknown): value is ReportReason => reportReasons.includes(value as ReportReason);
export const reportReasonLabels: Record<ReportReason, string> = {
  cheating: "Cheating",
  teamKilling: "Killing teammates",
  griefing: "Spoiling the game",
};

export const fairPlayRules = {
  // Steps a seat may have in hand: two seconds of ticks that took none.
  stepBurstTicks: 60,
  // A page's shots are judged at most its round trip plus this far back.
  rewindSlackMs: 250,
  voteMs: 30_000,
  // Share of the other players in the battle who must say yes, and never fewer than minYes.
  voteShare: 0.6,
  minYes: 2,
  // A caller waits this long before calling another vote; a player a vote
  // cleared can't be voted on again for targetCooldownMs.
  callerCooldownMs: 120_000,
  targetCooldownMs: 180_000,
  // How long a removed player's address is kept out of the room.
  removedMs: 30 * 60_000,
  // Team kills in one room that call a vote by themselves.
  teamKillVote: 5,
  // Accuracy this high, with this share of hits to the head, over this many shots.
  aim: { minShots: 60, hitShare: 0.7, headShare: 0.5 },
  // A page whose own folded steps were refused this many times.
  refusedSteps: 300,
};

/** Walking steps in hand: one earned per tick, one spent per step walked. */
export class StepBudget {
  private credit = 0;
  refused = 0;

  constructor(private readonly cap = fairPlayRules.stepBurstTicks) {}

  /** A tick passed without this seat walking a step of its own. */
  earn() {
    this.credit = Math.min(this.cap, this.credit + 1);
  }

  /** Whether one more step (a folded input's) may be walked now. */
  take() {
    if (this.credit < 1) {
      this.refused++;
      return false;
    }
    this.credit--;
    return true;
  }
}

/**
 * How many ticks back the room may judge a page's shots: its own input round
 * trip (src/coop/client.ts latencyMs, sent with every 15th input) plus slack
 * for the playout delay and jitter, never more than lag compensation allows.
 * A page that hasn't measured one yet gets the full allowance.
 */
export function allowedRewind(pingMs: number | undefined, tickRate: number) {
  if (pingMs === undefined || !Number.isFinite(pingMs)) return maxRewindTicks;
  return Math.min(maxRewindTicks, Math.ceil(((pingMs + fairPlayRules.rewindSlackMs) * tickRate) / 1000));
}

export type FairPlayFlag = "aim" | "teamKilling" | "speed" | "rewind";
export const fairPlayFlagLabels: Record<FairPlayFlag, string> = {
  aim: "accuracy and head shots far beyond any player's",
  teamKilling: "killing teammates",
  speed: "sending more inputs than the clock allows",
  rewind: "claiming more lag than their connection has",
};

/** One seat's record while one player holds it. */
export class FairPlayStats {
  shots = 0;
  hits = 0;
  heads = 0;
  kills = 0;
  teamKills = 0;
  rewindClamped = 0;
  // Flags already raised, so each is logged once.
  readonly raised = new Set<FairPlayFlag>();

  /** Counts this tick's events where the seat was the shooter. */
  count(seat: number, events: readonly Event[], teamOf: (id: number) => Team | undefined) {
    const team = teamOf(seat);
    for (const e of events) {
      if (e.type === "fire" && e.actor === seat && e.emplacement === undefined) this.shots++;
      else if (e.type === "impact" && e.actor === seat && e.hit && e.target !== null && teamOf(e.target) !== team) this.hits++;
      else if (e.type === "damage" && e.source === seat && e.zone === "head" && e.kind !== "melee" && teamOf(e.actor) !== team)
        this.heads++;
      else if (e.type === "death" && e.killer === seat && e.actor !== seat) {
        if (teamOf(e.actor) === team) this.teamKills++;
        else this.kills++;
      }
    }
  }

  /** Flags this record has crossed that weren't raised before; marks them raised. */
  newFlags(refusedSteps: number): FairPlayFlag[] {
    const { aim } = fairPlayRules;
    const crossed: FairPlayFlag[] = [];
    if (this.teamKills >= fairPlayRules.teamKillVote) crossed.push("teamKilling");
    if (this.shots >= aim.minShots && this.hits / this.shots >= aim.hitShare && this.heads / Math.max(1, this.hits) >= aim.headShare)
      crossed.push("aim");
    if (refusedSteps >= fairPlayRules.refusedSteps) crossed.push("speed");
    if (this.rewindClamped >= 300) crossed.push("rewind");
    const fresh = crossed.filter((flag) => !this.raised.has(flag));
    for (const flag of fresh) this.raised.add(flag);
    return fresh;
  }

  summary() {
    return {
      shots: this.shots,
      hits: this.hits,
      heads: this.heads,
      kills: this.kills,
      teamKills: this.teamKills,
      rewindClamped: this.rewindClamped,
      flags: [...this.raised],
    };
  }
}

// A vote as each page sees it. mine: how this page voted (null: not yet; a
// page that can't vote, the target's, gets no field). server: the room called
// it itself (a run of team kills).
export type VoteView = {
  target: number;
  reason: ReportReason;
  yes: number;
  no: number;
  needed: number;
  seconds: number;
  mine?: boolean | null;
  server?: true;
};

type Vote = {
  target: number;
  reason: ReportReason;
  caller: number | "server";
  endsAt: number;
  yes: Set<number>;
  no: Set<number>;
};

export type ReportResult =
  // A vote began (the caller's yes counted), or the report counted in the running vote.
  | "started"
  | "counted"
  // Another vote is running; the report is kept for review only.
  | "busy"
  | "callerCooldown"
  | "targetCooldown"
  // Not enough other players in the battle for a vote to mean anything.
  | "tooFew"
  | "invalid";
export type VoteOutcome = {
  target: number;
  reason: ReportReason;
  passed: boolean;
  yes: number;
  no: number;
  needed: number;
  server: boolean;
};

/** Yes votes a vote needs with this many players able to vote. */
export const votesNeeded = (voters: number) => Math.max(fairPlayRules.minYes, Math.ceil(voters * fairPlayRules.voteShare));

/**
 * Reports and the one vote a battle may have running. Seats come in from the
 * room; callers are known by a key that outlives a seat (the address), so a
 * player can't rejoin to call votes faster.
 */
export class VoteKick {
  private vote?: Vote;
  private callerUntil = new Map<string, number>();
  private targetUntil = new Map<number, number>();

  /** voters: every seated player in the battle, the target included. */
  report(caller: number, callerKey: string, target: number, reason: ReportReason, voters: readonly number[], now: number): ReportResult {
    if (caller === target || !voters.includes(target) || !voters.includes(caller)) return "invalid";
    const running = this.vote;
    if (running) {
      if (running.target !== target) return "busy";
      this.cast(caller, true);
      return "counted";
    }
    if ((this.callerUntil.get(callerKey) ?? 0) > now) return "callerCooldown";
    if ((this.targetUntil.get(target) ?? 0) > now) return "targetCooldown";
    if (voters.length - 1 < fairPlayRules.minYes) return "tooFew";
    this.vote = { target, reason, caller, endsAt: now + fairPlayRules.voteMs, yes: new Set([caller]), no: new Set() };
    this.callerUntil.set(callerKey, now + fairPlayRules.callerCooldownMs);
    return "started";
  }

  /** The room calls a vote itself (a run of team kills); false when one can't start. */
  callVote(target: number, reason: ReportReason, voters: readonly number[], now: number) {
    if (this.vote || (this.targetUntil.get(target) ?? 0) > now || voters.length - 1 < fairPlayRules.minYes) return false;
    this.vote = { target, reason, caller: "server", endsAt: now + fairPlayRules.voteMs, yes: new Set(), no: new Set() };
    return true;
  }

  cast(seat: number, yes: boolean) {
    const vote = this.vote;
    if (!vote || seat === vote.target) return;
    (yes ? vote.yes : vote.no).add(seat);
    (yes ? vote.no : vote.yes).delete(seat);
  }

  /** The target left the battle: the vote has nothing left to decide. */
  cancel(target: number) {
    if (this.vote?.target === target) this.vote = undefined;
  }

  /** The running vote's outcome once it is decided (passed, lost or out of time), else undefined. */
  settle(voters: readonly number[], now: number): VoteOutcome | undefined {
    const vote = this.vote;
    if (!vote) return;
    if (!voters.includes(vote.target)) {
      this.vote = undefined;
      return;
    }
    const able = voters.filter((seat) => seat !== vote.target);
    for (const box of [vote.yes, vote.no]) for (const seat of box) if (!able.includes(seat)) box.delete(seat);
    const needed = votesNeeded(able.length),
      yes = vote.yes.size,
      no = vote.no.size;
    const passed = yes >= needed;
    // Lost: out of time, or too many said no for the rest to carry it.
    if (!passed && now < vote.endsAt && able.length - no >= needed) return;
    this.vote = undefined;
    if (!passed) this.targetUntil.set(vote.target, now + fairPlayRules.targetCooldownMs);
    return { target: vote.target, reason: vote.reason, passed, yes, no, needed, server: vote.caller === "server" };
  }

  /** The running vote for one seat's page, or undefined. */
  view(seat: number, voters: readonly number[], now: number): VoteView | undefined {
    const vote = this.vote;
    if (!vote) return;
    const able = voters.filter((id) => id !== vote.target);
    const view: VoteView = {
      target: vote.target,
      reason: vote.reason,
      yes: vote.yes.size,
      no: vote.no.size,
      needed: votesNeeded(able.length),
      seconds: Math.max(0, Math.ceil((vote.endsAt - now) / 1000)),
    };
    if (seat !== vote.target) view.mine = vote.yes.has(seat) ? true : vote.no.has(seat) ? false : null;
    if (vote.caller === "server") view.server = true;
    return view;
  }

  get running() {
    return this.vote?.target;
  }
}

/** Keeps removed players' addresses out of a room for a while. Addresses are hashed before they get here. */
export class RemovedList {
  private until = new Map<string, number>();

  constructor(entries: readonly [string, number][] = []) {
    for (const [key, at] of entries) this.until.set(key, at);
  }

  add(key: string, now: number) {
    this.until.set(key, now + fairPlayRules.removedMs);
  }

  has(key: string | undefined, now: number) {
    if (!key) return false;
    const at = this.until.get(key);
    if (at === undefined) return false;
    if (at <= now) {
      this.until.delete(key);
      return false;
    }
    return true;
  }

  /** When the next entry runs out, Infinity for none. */
  next(now: number) {
    return Math.min(...[...this.until.values()].filter((at) => at > now));
  }

  /** What to keep in storage: the entries still running. */
  entries(now: number): [string, number][] {
    return [...this.until].filter(([, at]) => at > now);
  }
}

/** A short code for a player's address in a room. Without the secret it can't be traced back to the address (worker/player-codes.ts). */
export async function addressKey(address: string, room: string, secret: string) {
  const text = new TextEncoder(),
    key = await crypto.subtle.importKey("raw", text.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, text.encode(`${room}\n${address}`)));
  return [...bytes.slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** A player as a vote or report names them: "J. Hartley (Player 5)", so that he can be found in the list. */
export const seatName = (seat: number, name?: string) => (name ? `${name} (Player ${seat + 1})` : `Player ${seat + 1}`);
/** The line a vote shows on every page. */
export function voteLine(view: VoteView, name: string, keys = { yes: "F1", no: "F2" }) {
  const what = `${view.server ? "The battle asks: remove" : "Vote to remove"} ${name} · ${reportReasonLabels[view.reason]}`;
  const count = `${view.yes} of ${view.needed} yes · ${view.seconds} s`;
  if (view.mine === undefined) return `Players are voting on removing you · ${reportReasonLabels[view.reason]} · ${count}`;
  if (view.mine === null) return `${what} · ${keys.yes} yes · ${keys.no} no · ${count}`;
  return `${what} · You voted ${view.mine ? "yes" : "no"} · ${count}`;
}

/** The pause page's way to report one player in a public battle: a button per reason, or that it is done. */
export function reportControlsHTML(seat: number, name: string, reported: boolean) {
  if (reported) return '<span class="report-done">Reported · thank you</span>';
  return `<details class="report-player"><summary aria-label="Report ${escapeHtml(name)}">Report</summary><div>${reportReasons
    .map(
      (reason) =>
        `<button type="button" class="secondary report-button" data-seat="${seat}" data-reason="${reason}">${reportReasonLabels[reason]}</button>`,
    )
    .join("")}</div></details>`;
}
const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
