// Who gets the greener enemy of src/bot-settings.ts greener. Apart from src/newcomer.ts, which the website loads too.
import type { ServiceRecord } from "./career";
import { mapTraits } from "./map-traits";
import { newcomerBattles } from "./newcomer";
import type { Difficulty } from "./sim-types";

/**
 * On a map with MapTraits.gentleStart the enemy is greener than Easy for as many battles, whatever he
 * takes in them: of eight battles left unfinished on Railhead, five ended within 5 s of a death (2026-12-29).
 * On Spring Offensive a scripted newcomer's battle ran 12 to 15 minutes, and one who took his time lost most
 * of them on the clock; with this it is won in 7 or 8 (2026-12-31). A mission keeps the enemy it was made with.
 * Somebody who asked for harder bots gets them.
 */
export const greenEnemy = (map: { id: string; mission?: unknown }, record: Pick<ServiceRecord, "battles">, difficulty: Difficulty) =>
  !!mapTraits(map).gentleStart && !map.mission && difficulty === "recruit" && record.battles < newcomerBattles;
