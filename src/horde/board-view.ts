// The board of longest runs, as the results show it. Strings only.
import type { BoardReply } from "../board-client";
import { saidTime } from "./plan";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The place for it, with the button that puts his time there; `late` says that he came too late for it to count. */
export const hordeBoardSlot = (name: string, late: boolean) =>
  `<section class="horde-board" id="horde-board" aria-live="polite"><h2>Longest anybody has held out</h2>${
    late
      ? "<p>You joined after the first rush, so this time can't go on the board.</p>"
      : `<form class="leaderboard-form"><p class="leaderboard-name">Posts as <b>${escape(name)}</b></p><button class="secondary">Put my time on the board</button></form>`
  }<div class="horde-times"><small>Loading the board…</small></div></section>`;

const company = (players: number) => (players > 1 ? `Squad of ${players}` : "Alone");

export function hordeTimes(reply: BoardReply, mine?: string) {
  if (!reply.entries.length) return "<small>Nobody is on the board yet. Be the first.</small>";
  const rows = reply.entries.map(
      (e, i) =>
        `<li class="${e.name === mine && e.ticks === reply.best ? "latest" : ""}"><span>${i + 1}. ${escape(e.name)}<small>${company(e.splits[1] ?? 1)}</small></span><b>${saidTime(e.ticks)}</b></li>`,
    ),
    rank =
      reply.rank && reply.best !== undefined
        ? `<small>Your longest on the board: ${saidTime(reply.best)}, number ${reply.rank}.</small>`
        : "";
  return `<ol class="training-board">${rows.join("")}</ol>${rank}`;
}
