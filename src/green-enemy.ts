// Who gets the greener enemy of src/bot-settings.ts greener. Apart from src/newcomer.ts, which the website loads too.
import type { ServiceRecord } from "./career";
import { mapTraits } from "./map-traits";
import { newcomerBattles } from "./newcomer";
import type { Difficulty } from "./sim-types";

/**
 * On a map with MapTraits.gentleStart the enemy is greener than Easy for as many battles, whatever he
 * takes in them: of eight battles left unfinished on Railhead, five ended within 5 s of a death (2026-12-29).
 * Somebody who asked for harder bots gets them.
 */
export const greenEnemy = (map: { id: string }, record: Pick<ServiceRecord, "battles">, difficulty: Difficulty) =>
  !!mapTraits(map).gentleStart && difficulty === "recruit" && record.battles < newcomerBattles;
