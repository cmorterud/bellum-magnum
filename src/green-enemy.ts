// What is made easier in somebody's first battles: who gets the greener enemy of src/bot-settings.ts greener,
// and how long the bots leave gas alone. Apart from src/newcomer.ts, which the website loads too.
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

/**
 * In a newcomer's first solo battles on Easy bots call no gas for this long, on any map: they send shells instead.
 * On Verdun the first gas fell 10 s after the whistle in every battle of 16, before anybody had told him of his
 * mask, and a scripted newcomer who never put it on died of it within 2 minutes in 9 of them (2026-12-31).
 */
export const newcomerGasTicks = 3 * 60 * 30;
export const gasHeldFor = (map: { mission?: unknown }, record: Pick<ServiceRecord, "battles">, difficulty: Difficulty) =>
  !map.mission && difficulty === "recruit" && record.battles < newcomerBattles ? newcomerGasTicks : 0;
