import type { BallotView } from "./protocol";
import type { MusterMap } from "./muster";

// The vote on where to fight next (src/coop/ballot.ts) as the lobby shows it:
// a row of battlefields to click, each with its picture and its votes.
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The line under the pictures: how long is left, or what the vote waits for. */
export function ballotStatus(v: BallotView, left = v.left) {
  const voted = v.mine !== null;
  if (left !== undefined) {
    const time = `${Math.max(0, Math.ceil(left / 1000))} s left`;
    return voted ? `Your vote is in · ${time}` : `Pick one · ${time}`;
  }
  return voted
    ? "Your vote is in. You can change it until everyone has voted."
    : "You go there once everyone has voted. A tie goes to the leader’s pick.";
}
const count = (votes: number) => (votes === 1 ? "1 vote" : `${votes} votes`);

export function ballotHTML(v: BallotView, maps: readonly MusterMap[], here: string) {
  const choices = v.choices
    .map((choice, i) => {
      const map = maps.find((m) => m.id === choice.map),
        mode = map?.modes.find((m) => m.id === choice.mode) ?? map?.modes[0],
        again = v.left === undefined && choice.map === here;
      return (
        `<button type="button" class="ballot-choice" data-choice="${i}" aria-pressed="${v.mine === i}">` +
        `<span class="ballot-picture" style="--preview:url('${esc(encodeURI(map?.preview ?? ""))}')"></span>` +
        `<b>${esc(map?.name ?? choice.map)}</b><small>${again ? "Play here again" : esc(mode?.label ?? "")}</small>` +
        `<span class="ballot-votes">${count(v.votes[i])}</span></button>`
      );
    })
    .join("");
  return `<h3>Vote for the next battle</h3><div class="ballot-choices">${choices}</div><p class="ballot-status" role="status">${ballotStatus(v)}</p>`;
}

let shown = "",
  clock: ReturnType<typeof setInterval> | undefined;
/** Draws the vote in the lobby, or takes it away. A vote already drawn only changes its numbers, so a click or the focus is never lost. */
export function showBallot(v: BallotView | undefined, maps: readonly MusterMap[], here: string, cast: (choice: number) => void) {
  clearInterval(clock);
  const place = document.getElementById("muster-ballot");
  if (!place) return;
  place.hidden = !v;
  if (!v) return;
  const key = JSON.stringify(v.choices);
  if (key !== shown || !place.firstChild) {
    shown = key;
    place.innerHTML = ballotHTML(v, maps, here);
    for (const button of place.querySelectorAll<HTMLButtonElement>(".ballot-choice"))
      button.onclick = () => cast(Number(button.dataset.choice));
  }
  place.querySelectorAll<HTMLButtonElement>(".ballot-choice").forEach((button, i) => {
    button.setAttribute("aria-pressed", String(v.mine === i));
    button.querySelector(".ballot-votes")!.textContent = count(v.votes[i]);
  });
  const status = place.querySelector(".ballot-status")!;
  status.textContent = ballotStatus(v);
  if (v.left === undefined) return;
  const ends = performance.now() + v.left;
  clock = setInterval(() => {
    const left = ends - performance.now();
    status.textContent = ballotStatus(v, left);
    if (left <= 0) clearInterval(clock);
  }, 500);
}

/** The vote is over: the battlefield it chose stands out until the page moves there. False when no vote was on this page. */
export function showBallotResult(map: string, name: string, seconds: number) {
  clearInterval(clock);
  const place = document.getElementById("muster-ballot");
  if (!place?.firstChild) return false;
  place.hidden = false;
  const choices = shown ? (JSON.parse(shown) as BallotView["choices"]) : [];
  place.querySelectorAll<HTMLButtonElement>(".ballot-choice").forEach((button, i) => {
    button.disabled = true;
    button.classList.toggle("won", choices[i]?.map === map);
  });
  place.querySelector(".ballot-status")!.textContent = `Next battle: ${name} in ${seconds} seconds`;
  return true;
}
