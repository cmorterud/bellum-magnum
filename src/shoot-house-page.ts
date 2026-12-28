// The shoot house on the page, but for its clock (src/shoot-house-view.ts):
// its sounds, starting again, and the card at the end of a run with the medal,
// the splits and the shared leaderboard. It comes with the camp
// (src/training-pack.ts), so all it needs of the page is handed to it.
import type { ShootHouse, HouseResult } from "./shoot-house";
import { ShootHouseView } from "./shoot-house-view";
import type { Game } from "./simulation";
import type { TrainingSession } from "./training";
import { onlineBoardHTML, trialResultHTML } from "./training-debrief";
import { LeaderboardClient, leaderboardPlayer, trainingCourseRevision, type BoardReply } from "./training-leaderboard";
import { medalFor, recordTrialTime, trialTimes } from "./training-trial";

type Store = Pick<Storage, "getItem" | "setItem">;
export interface ShootHouseHost {
  root: HTMLElement;
  el(id: string): HTMLElement;
  storage: Store | undefined;
  /** The co-op Worker, which keeps the shared board. */
  endpoint: string | undefined;
  game(): Game;
  /** The battle is on screen, with no map or menu over it. */
  showing(): boolean;
  sound(frequency: number, length: number, volume: number): void;
  whistle(): void;
  /** Turns the player's view to where his soldier looks. */
  face(): void;
  /** Stops the game for a card. */
  stop(): void;
  start(): void;
  /** Counts the finished run. */
  count(): void;
  /** Puts a gold run on his record; what to say if it is his first. */
  gold(): string;
  /** His name on the board, and its number. */
  name(): { text: string; seed: number };
  battlefields(): string;
}
export class ShootHousePage {
  private view: ShootHouseView;
  private best;
  constructor(private host: ShootHouseHost) {
    this.view = new ShootHouseView(host.root);
    this.best = trialTimes(host.storage)[0];
  }
  draw(house: ShootHouse | undefined) {
    this.view.update(house, this.host.game(), this.host.showing(), this.best);
  }
  private chime(notes: readonly number[], gap: number, length = 0.12, volume = 0.05, wait = 0) {
    notes.forEach((f, i) => setTimeout(() => this.host.sound(f, length, volume), wait + i * gap));
  }
  /** After each tick of a run: its sounds, a fresh start, and the card once the bell has rung. */
  follow(session: TrainingSession, house: ShootHouse, cardOpen: boolean) {
    for (const cue of house.sounds.splice(0)) {
      if (cue === "raise") this.host.sound(210, 0.05, 0.05);
      else if (cue === "fell") this.chime([340, 170], 55, 0.05, 0.08);
      else if (cue === "position") this.host.sound(660, 0.06, 0.04);
      else if (cue === "whistle") this.host.whistle();
      else if (cue === "wrong") this.chime([190, 150], 120, 0.14, 0.08);
      else this.chime([1180, 1180, 1180], 210, 0.5, 0.07);
    }
    if (house.released) {
      house.released = false;
      this.host.face();
    }
    if (house.done && house.result && !cardOpen) this.card(session, house, house.result);
  }
  /** Back up the tower on the spot: as quick as he can press the key. */
  again(house: ShootHouse) {
    const g = this.host.game();
    if (g.localPlayer.hp > 0) house.begin(g);
  }
  private card(session: TrainingSession, house: ShootHouse, result: HouseResult) {
    const { host } = this,
      { el } = host;
    const leaderboard = new LeaderboardClient(host.endpoint);
    host.stop();
    this.draw(house);
    host.count();
    const previous = this.best?.splits;
    const saved = recordTrialTime(result.ticks, host.storage, new Date(), result.splits);
    this.best = saved.times[0];
    const medal = medalFor(result.ticks)?.id,
      award = medal === "gold" ? host.gold() : "";
    this.chime(
      medal === "gold" ? [523, 659, 784, 1047] : medal === "silver" ? [523, 659, 784] : medal ? [523, 659] : [330],
      140,
      0.16,
      0.05,
      350,
    );
    const overlay = el("menu"),
      name = host.name();
    overlay.innerHTML = `<section class="panel training-debrief" aria-labelledby="house-title">
    <h1 id="house-title">The shoot house</h1>
    ${trialResultHTML(result, saved, previous, leaderboard.available, name.text)}${award}
    <div class="training-actions">
      <button id="house-again" class="house-again">Run it again</button>
      <button id="house-stations" class="secondary">Ten exercises</button>
      <button id="house-practice" class="secondary">Free practice</button>
    </div>
    <details class="training-settings"><summary>Pick a map</summary>${host.battlefields()}</details>
  </section>`;
    overlay.classList.remove("hidden");
    const go = (id: string, choose: () => void) => {
      el(id).onclick = () => {
        choose();
        host.start();
      };
    };
    go("house-again", () => session.startShoot());
    go("house-stations", () => session.restartCourse());
    go("house-practice", () => {
      session.practice = true;
      session.lesson = 0;
    });
    // Enter runs it again.
    el("house-again").focus();
    if (!leaderboard.available) return;
    const board = el("leaderboard-board"),
      form = el("leaderboard-form") as HTMLFormElement,
      post = el("leaderboard-post") as HTMLButtonElement,
      player = leaderboardPlayer(host.storage);
    const show = (reply: BoardReply) => {
      board.innerHTML = onlineBoardHTML(reply, name.text);
    };
    const fail = (e: unknown) => {
      board.innerHTML = `<small class="leaderboard-error">${String(e instanceof Error ? e.message : e).replace(/[<>&]/g, "")}</small>`;
    };
    leaderboard.top(player).then(show, () => fail("The leaderboard can't be reached right now."));
    form.onsubmit = (event) => {
      event.preventDefault();
      post.disabled = true;
      post.textContent = "Posting…";
      leaderboard
        .submit({ revision: trainingCourseRevision, player, nameSeed: name.seed, ticks: result.ticks, splits: result.splits })
        .then(
          (reply) => {
            show(reply);
            post.textContent = "Posted";
          },
          (e) => {
            fail(e);
            post.disabled = false;
            post.textContent = "Post this time";
          },
        );
    };
  }
}
