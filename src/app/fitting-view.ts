// Gun fittings in battle (src/gun-fittings.ts): each kill with a gun is counted
// as it happens, a line says when it earned something, the death card says when
// the next one is near, and the results show how far he is.
import { masteryOffered } from "../class-mastery";
import { addKill, hasEarned, killsWith, nextFitting, readFittings } from "../fitting-record";
import { fittingNames, fittingWords, gunTypeWords } from "../fitting-words";
import { fittingsFor, type FittingId, type GunType } from "../gun-fittings";
import { gunKill, gunTypeNamed } from "../gun-kill";
import type { Event, Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { game, setResupplyNoticeText, setResupplyNoticeUntil } from "./battle-state";
import { training } from "./page-map";
import { serviceCounts } from "./soldier";

let moved: { of?: Game; types: Set<GunType>; earned: [GunType, FittingId][] } = { types: new Set(), earned: [] };
const counts = () => serviceCounts && !training && masteryOffered(game.map);

export function countGunKill(e: Event) {
  if (e.type !== "death" || !counts()) return;
  const type = gunKill(game.players, e, game.localPlayerId);
  if (!type || !nextFitting(readFittings(), type)) return;
  if (moved.of !== game) moved = { of: game, types: new Set(), earned: [] };
  moved.types.add(type);
  const earned = addKill(type);
  if (!earned) return;
  moved.earned.push([type, earned]);
  setResupplyNoticeUntil(performance.now() + 5000);
  setResupplyNoticeText(`${fittingNames[earned].toUpperCase()} EARNED · FIT IT WHERE YOU PICK YOUR CLASS`);
}

/** How near the next one must be for the death card to speak of it, in kills. */
const near = 3;
/** On the death card, where nothing in the battle is nearer. */
export function fittingNear(p: Soldier): string {
  if (!counts()) return "";
  const type = gunTypeNamed(p.inventory?.primary.id),
    record = readFittings(),
    next = type && nextFitting(record, type);
  if (!type || !next) return "";
  const left = next.need - killsWith(record, type);
  if (left > near) return "";
  const { name } = gunTypeWords[type];
  return `${left === 1 ? "One more kill" : `${left} more kills`} with a ${name.toLowerCase()} and you earn the ${fittingNames[next.id].toLowerCase()} for it.`;
}

/** On the results: each type of gun he got nearer with in this battle. */
export function fittingReport() {
  if (!counts() || moved.of !== game || !moved.types.size) return "";
  const record = readFittings();
  const earned = moved.earned.map(([type, id]) => {
    const { name, gain, cost } = fittingWords(type, id);
    return `<li class="earned"><b>Earned: ${name}</b> (${gunTypeWords[type].name}) · ${gain}. ${cost}. Fit it where you pick your class.</li>`;
  });
  const ahead = [...moved.types].flatMap((type) => {
    const next = fittingsFor(type).find(({ id }) => !hasEarned(record, type, id));
    if (!next) return [];
    const done = killsWith(record, type);
    return [
      `<li><b>${fittingNames[next.id]}</b> (${gunTypeWords[type].name}) · ${done} of ${next.need} kills<i class="mastery-bar" style="--done:${done / next.need}"></i></li>`,
    ];
  });
  return `<section class="service-entry mastery-entry" aria-label="Your guns"><small>YOUR GUNS</small><ul>${[...earned, ...ahead].join("")}</ul></section>`;
}
