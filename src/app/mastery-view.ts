// The player's class choices in battle: what earns them is counted as it
// happens, a line says when one is his, and the results show how far he is.
import { masteryOffered, masteryRules, type MasteryId } from "../class-mastery";
import { DeedWatch } from "../mastery-deeds";
import { addDeeds, deedsDone, isEarned, readMastery } from "../mastery-record";
import { masteryWords } from "../mastery-words";
import type { Event } from "../sim-types";
import type { Game } from "../simulation";
import { classRules } from "../soldier-classes";
import { game, setResupplyNoticeText, setResupplyNoticeUntil } from "./battle-state";
import { training } from "./page-map";
import { serviceCounts } from "./soldier";

const watch = new DeedWatch();
/** What moved this battle, for its results. */
let moved: { of?: Game; ids: Set<MasteryId>; earned: Set<MasteryId> } = { ids: new Set(), earned: new Set() };
const counts = () => serviceCounts && !training && masteryOffered(game.map);

export function countDeeds(e: Event) {
  if (!counts()) return;
  for (const { id, count } of watch.event(game, e, game.localPlayerId)) {
    if (isEarned(readMastery(), id)) continue;
    if (moved.of !== game) moved = { of: game, ids: new Set(), earned: new Set() };
    moved.ids.add(id);
    if (!addDeeds(id, count)) continue;
    moved.earned.add(id);
    setResupplyNoticeUntil(performance.now() + 5000);
    setResupplyNoticeText(`${masteryWords[id].name.toUpperCase()} EARNED · PICK IT WITH YOUR CLASS`);
  }
}

/** On the results: each choice he worked towards or earned in this battle. */
export function masteryReport() {
  if (!counts() || moved.of !== game || !moved.ids.size) return "";
  const record = readMastery();
  const line = (id: MasteryId) => {
    const { name, gain, cost, deed } = masteryWords[id],
      { need, soldierClass } = masteryRules[id],
      cls = classRules[soldierClass].name;
    if (moved.earned.has(id)) return `<li class="earned"><b>Earned: ${name}</b> (${cls}) · ${gain}. ${cost}. Pick it with your class.</li>`;
    const done = deedsDone(record, id);
    return `<li><b>${name}</b> (${cls}) · ${deed} · ${done} of ${need}<i class="mastery-bar" style="--done:${done / need}"></i></li>`;
  };
  return `<section class="service-entry mastery-entry" aria-label="Class mastery"><small>CLASS MASTERY</small><ul>${[...moved.ids].map(line).join("")}</ul></section>`;
}
