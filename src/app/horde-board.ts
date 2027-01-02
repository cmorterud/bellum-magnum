// The shared board of Last Trench on the results page (src/horde/board.ts).
import { BoardClient, leaderboardPlayer, type BoardReply } from "../board-client";
import { hordeBoard, hordeBoardRevision, type HordeRun } from "../horde/board";
import { hordeBoardSlot, hordeTimes } from "../horde/board-view";
import { hordeTicks } from "../horde/plan";
import { boardName } from "../soldier-name";
import { game } from "./battle-state";
import { coopState } from "./coop-state";
import { browserStorage, coopEndpoint, demo } from "./params";
import { career } from "./soldier";

// A time counts for those who were there from about the first rush.
const graceTicks = 60 * 30;
let came: { of: typeof game; tick: number } | undefined;
/** Each tick of a run: notes when he came to it. */
export function countHordeTime() {
  if (came?.of !== game || game.tick < came.tick) came = { of: game, tick: game.tick };
}

export function hordeBoardHTML() {
  if (!game.horde || !coopEndpoint || demo) return "";
  const began = game.horde.began ?? game.tick;
  return hordeBoardSlot(boardName(career.name), !came || came.of !== game || came.tick > began + graceTicks);
}

/** Once the results are on the page. */
export function bindHordeBoard() {
  const box = document.getElementById("horde-board"),
    h = game.horde;
  if (!box || !h) return;
  const client = new BoardClient<HordeRun>(hordeBoard, coopEndpoint),
    player = leaderboardPlayer(browserStorage),
    times = box.querySelector<HTMLElement>(".horde-times")!,
    form = box.querySelector("form"),
    button = form?.querySelector("button"),
    run: HordeRun = {
      revision: hordeBoardRevision,
      player,
      nameSeed: career.name,
      ticks: Math.round(hordeTicks(h, game.tick)),
      rush: h.rush,
      players: Math.max(1, coopState.humans.length),
    };
  const show = (reply: BoardReply) => {
    times.innerHTML = hordeTimes(reply, boardName(career.name));
  };
  const fail = (words: string) => {
    times.innerHTML = `<small class="leaderboard-error"></small>`;
    times.firstElementChild!.textContent = words;
  };
  client.top(player).then(show, () => fail("The board can't be reached right now."));
  if (!form || !button) return;
  // Nothing to post from a run that ended before the first rush.
  form.hidden = !!hordeBoard.problem(run);
  form.onsubmit = (event) => {
    event.preventDefault();
    button.disabled = true;
    button.textContent = "Sending…";
    client.submit(run).then(
      (reply) => {
        show(reply);
        button.textContent = "On the board";
      },
      (error) => {
        fail(error instanceof Error ? error.message : "That didn't work.");
        button.disabled = false;
        button.textContent = "Try again";
      },
    );
  };
}
