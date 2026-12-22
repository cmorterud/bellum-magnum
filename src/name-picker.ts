// Choosing the player's name at the top of the deploy sheet: the name the
// player deploys as, and a quiet "Change name" link that opens five generated names (src/soldier-name.ts)
// and a button for five more. Nothing is typed. src/app/soldier.ts wires the clicks
// ([data-name-change], [data-name-seed], [data-name-more]).
import type { FactionId } from "./loadouts";
import { nameChoices, playerName, playerNameLine } from "./soldier-name";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** "YOUR SOLDIER": the full title deployed as (rank, number, name), the link, and the closed picker. */
export function nameControlHTML(title: string) {
  return `<div class="soldier-name"><div class="deploy-sheet-label">YOUR SOLDIER</div><p class="soldier-name-line"><b data-soldier-name>${escape(title)}</b> <button type="button" class="name-change" data-name-change aria-expanded="false" aria-controls="name-picker">Change name</button></p><div id="name-picker" class="name-picker" hidden></div></div>`;
}

/** The open picker: five names as this army writes them, the current one marked. */
export function namePickerHTML(current: number, faction: FactionId, choices?: number[]) {
  const mine = playerName(current, faction).name.split(" ").at(-1);
  const others = (choices ?? nameChoices(10, faction)).filter((s) => playerName(s, faction).name.split(" ").at(-1) !== mine);
  const options = [current, ...others].slice(0, 6);
  const items = options
    .map((seed) => {
      const on = seed === current;
      return `<li><button type="button" class="name-choice${on ? " chosen" : ""}" data-name-seed="${seed}" aria-pressed="${on}">${escape(playerNameLine(seed, faction))}</button></li>`;
    })
    .join("");
  return `<small>CHOOSE YOUR NAME</small><p>It goes with you to every front, written the way each army would.</p><ul aria-label="Names to choose from">${items}</ul><button type="button" class="name-more" data-name-more>Five more names</button>`;
}
