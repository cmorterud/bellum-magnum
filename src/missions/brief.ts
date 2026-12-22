// A mission's words and its record: the name and orders the briefing shows,
// and the stars and best times kept in this browser. Free of the simulation,
// so the website can read it too.
import { saveKeys, saveStore } from "../save-store";
import type { MissionId } from "./types";

export interface MissionBrief {
  name: string;
  /** One line for the menus. */
  line: string;
  /** Read before setting out: what, how, and what the hardest level adds. */
  intention: string;
  method: string;
  veteran: string;
  players: string;
  won: string;
}
export const missionBriefs: Record<MissionId, MissionBrief> = {
  airship: {
    name: "Burn the Airship",
    line: "Board a Zeppelin, set three charges and jump before she burns.",
    intention:
      "You have come down on the stern of a German naval airship. Set a charge at her aft engines, her bomb bay and her forward engines, in any order you like, then get off her.",
    method:
      "Each charge has to be guarded until its clockwork catches: leave it alone with the crew and they pull it out. The last one sets her alight from the far end. Run ahead of the fire to the end of the top walk and jump.",
    veteran: "On Veteran, every shot you fire among the gas cells lets gas out, and she burns faster for it.",
    players: "1 to 4 players",
    won: "The crews who saw it from the ground counted the parachutes.",
  },
  "lights-out": {
    name: "Lights Out",
    line: "Cross no man's land in the dark, steal the plans and be gone before anyone knows.",
    intention:
      "It is night at Ypres. Go over from your sap, get through the German wire, cut their telephone line and take the plans from the dugout off the support trench, in either order, then bring them home. With the line dead, help comes slowly.",
    method:
      "Sentries see badly in the dark and hear well. Stay low, stay out of the lamplight, and cut the wire where nobody is looking: every man carries cutters. From behind, the knife makes no noise. A shot, or a body found, wakes them all.",
    veteran: "On Veteran, the alarm ends it: nobody may ever raise it.",
    players: "1 to 4 players",
    won: "The plans were at headquarters before breakfast.",
  },
  "eye-in-the-sky": {
    name: "Eye in the Sky",
    line: "One of you flies with a machine gun and bombs. The rest fetch two downed airmen from between the lines.",
    intention:
      "Two of our airmen are down between the lines, one of them stuck in his machine. One of you goes up in the observer's seat of a two-seater with a Lewis gun and eight bombs. The others go out on foot, cut him loose, carry him in and go back for the other.",
    method:
      "Whoever has a man on his back is slow and has only a pistol, so he lives by the gun overhead. Up there, watch for machine guns shooting at you, and mind where you drop your bombs: they don't know friend from enemy. The seats change hands each time you go. Alone, you fly and one of our men makes the run.",
    veteran: "On Veteran, a German scout comes for the aeroplane.",
    players: "1 to 4 players",
    won: "Both were back in the air by the summer.",
  },
  "dawn-patrol": {
    name: "Dawn Patrol",
    line: "Two of you in one Bristol Fighter: a pilot, and a gunner in the back. Burn three balloons, bomb a train and get home.",
    intention:
      "Take off at first light and cross the lines. Three balloons are watching for the enemy's guns: burn them. Then bomb the ammunition train at the railhead, and bring the machine home to the aerodrome.",
    method:
      "The pilot flies where he looks, opens the throttle with W and shuts it with S, and has a gun that fires straight ahead. The gunner stands behind him with a Lewis gun: he keeps the scouts off the tail, drops the bombs and plugs the petrol tank when it is hit. Aim ahead of a machine that is crossing you. Alone, you fly and a gunner of ours sits behind you, and you can change seats with him: 1 is the stick, 2 is the rear gun.",
    veteran: "On Veteran there are more scouts, and one spare machine.",
    players: "1 or 2 players",
    won: "The balloons were not up again for a week.",
  },
};

export type Level = "recruit" | "regular" | "veteran";
export const levels: readonly Level[] = ["recruit", "regular", "veteran"];
export const levelNames: Record<Level, string> = { recruit: "Recruit", regular: "Regular", veteran: "Veteran" };
/** The best time at each level, in seconds; a level never beaten has none. */
export type MissionRecord = Partial<Record<Level, number>>;
type Store = Pick<typeof saveStore, "getItem" | "setItem">;

export function missionRecords(store: Store = saveStore): Partial<Record<MissionId, MissionRecord>> {
  try {
    const all = JSON.parse(store.getItem(saveKeys.missions) ?? "{}") as Record<string, Record<string, unknown>>;
    const read: Partial<Record<MissionId, MissionRecord>> = {};
    for (const id of Object.keys(missionBriefs) as MissionId[])
      for (const level of levels) {
        const time = all?.[id]?.[level];
        if (typeof time === "number" && time > 0 && Number.isFinite(time)) (read[id] ??= {})[level] = time;
      }
    return read;
  } catch {
    return {};
  }
}
/** Writes a win into the record. */
export function recordMission(id: MissionId, level: Level, seconds: number, store: Store = saveStore) {
  const all = missionRecords(store),
    before = all[id]?.[level];
  const best = before === undefined || seconds < before;
  if (best) {
    all[id] = { ...all[id], [level]: Math.round(seconds * 10) / 10 };
    store.setItem(saveKeys.missions, JSON.stringify(all));
  }
  return { star: before === undefined, best, before };
}
export const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** Three stars, one for each level beaten, with the times under them. */
export function starsHTML(record: MissionRecord | undefined, now?: Level) {
  return `<div class="mission-stars" role="list" aria-label="Stars">${levels
    .map((level) => {
      const time = record?.[level];
      return `<span role="listitem" class="${time === undefined ? "" : "won"}${now === level ? " now" : ""}"><b aria-hidden="true">${time === undefined ? "☆" : "★"}</b><strong>${levelNames[level]}</strong><small>${time === undefined ? "not beaten" : `best ${clockText(time)}`}</small></span>`;
    })
    .join("")}</div>`;
}
/** The orders in the briefing. */
export const missionOrders = (id: MissionId) => {
  const b = missionBriefs[id];
  return `<p>${b.intention}</p><p>${b.method}</p><p>Nobody comes up behind you: a downed player waits for a friend to bandage them, and anyone who bleeds out is back once the next job is done. With nobody left standing you can drag yourself up, a few times in a mission; after that, everyone down means starting again. ${b.veteran}</p>`;
};
