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
  /** It hands out its own guns, so the class picked changes nothing: to everybody, or only to a player alone. */
  ownKit?: "always" | "alone";
  won: string;
  /** What to do better, after a failed try. */
  lost: string;
}
export const missionBriefs: Record<MissionId, MissionBrief> = {
  airship: {
    name: "Burn the Airship",
    line: "Ram one Zeppelin into another. Jump before it burns.",
    intention:
      "You fly in on the wing of an aeroplane and jump down onto a German airship. Blow off an engine car, pull the two levers that drop her bombs, and do two more jobs that change every time. Then an aeroplane crashes into her and tears a hole in the decks: drop through it and go to the control car at the front, tie the wheel and steer into the next airship.",
    method:
      "Do the jobs in any order, and split up if you like. Get back inside before the engine car falls. If you burn the fuel, the lower deck is on fire for a while, so go round by the deck above. The crew try to cut the wheel free, so guard it. She turns faster if a player holds it, but someone may have to leave it to start an engine or free the rudder. If the other airship shoots at you, crouch. When the airships hit, run from the fire to the back of the top deck, jump, and pull the cord.",
    veteran: "On Hard, the fire runs almost as fast as you do. Shots inside the airship let gas out, and the fire starts nearer.",
    players: "1 to 4 players",
    won: "Every parachute was seen from the ground.",
    lost: "Shoot the crew from cover before you start on a job.",
  },
  "lights-out": {
    name: "Lights Out",
    line: "Sneak in at night. Steal the plans. Get out.",
    intention:
      "Cross to the German trench and cut through the wire. Steal the plans from the dugout and run home. They always find out, then our guns cover you. Cut their phone line first and they find out later.",
    method:
      "Cut the wire, or crawl under it through a drain at either end. Guards see badly in the dark but hear well. When a flare goes up, stand still. Stay low, and let the patrol pass. A knife from behind is silent. Drag the body away, or the next guard finds it. Throw a tin to make a guard look the other way. Stop their generator and every light goes out, so they see half as far. If a guard shouts, one man runs for the gong. Stop him, or they all wake up. Better, take the gong down first. If two of you light both fuses at the shell store, half their trench blows up and the guards run to look.",
    veteran: "On Hard, they burn the plans one minute after the gong sounds.",
    players: "1 to 4 players",
    won: "The plans were on the general's desk before breakfast.",
    lost: "Crouch on the way over, and stand still while a flare burns.",
  },
  "eye-in-the-sky": {
    name: "Eye in the Sky",
    line: "One guards from a plane. The rest rescue two pilots.",
    intention:
      "Two pilots have crashed in no man's land. One of you guards from a plane, with a machine gun and 8 bombs. The others cut the first pilot out of his wreck and carry him to the ruined church. Then stop the guards who are taking the second pilot away. When the fog lifts, hold the church against a big attack until a car comes, and drive everyone home.",
    method:
      "From the plane, look at an enemy and your friends see him through the fog. Press E to circle where you look, W for a low pass, S to climb away from ground fire. If the plane burns, hold E to put it out. Bombs hurt friends too, so watch the ring, and never bomb the guards. Only your bombs can stop the tank. You swap jobs each time you play. Alone, press 2 to go on foot and 1 for the plane's gun, and a bot does the other job.",
    veteran: "On Hard, up to three machine guns fire at your plane, the guards need only a minute, and two tanks come.",
    players: "1 to 4 players",
    // Alone he goes between the plane's gun and the man on foot, who has a rifle.
    ownKit: "alone",
    won: "Both were back in the air by the summer.",
    lost: "Keep looking at the enemy from the plane, so your friends see him too.",
  },
  "dawn-patrol": {
    name: "Dawn Patrol",
    line: "One flies, one shoots. Burn the balloons, then bomb a train or an airfield.",
    intention:
      "Take off with the squadron and cross the front together. Then shoot down the enemy balloons, bomb a train or an airfield, win the dogfight on the way back, put out the fire in your engine, and glide home.",
    method:
      "The plane goes where the pilot looks. W is faster, S is slower. The gunner shoots enemy planes, drops the bombs and fixes fuel leaks. Aim ahead of a moving plane. If an enemy is behind one of our planes, help him. If the engine burns, the gunner holds E to climb out and put it out, and the pilot flies straight. The gunner can press 4 to mark a plane for the pilot. Alone, a bot takes the other seat. Press 1 to fly or 2 for the rear gun. With 3 or 4 players there are two planes: stay together, and keep the enemy off each other.",
    veteran: "On Hard there are more enemy fighters, and only one spare plane.",
    players: "1 to 4 players",
    ownKit: "always",
    won: "The balloons were not up again for a week.",
    lost: "Aim ahead of a moving plane, and turn back for one that is on your tail.",
  },
  charge: {
    name: "The Last Charge",
    line: "Ride with a hundred horses. Jump the trenches. Save the wells.",
    intention:
      "Ride in the front line of a cavalry charge at Beersheba. Gallop over a kilometre of open ground and jump the trenches. Then stop the machine guns, save the wells before the enemy blows them up, and hold them until help comes.",
    method:
      "W goes faster, one press at a time, and S slows down. The horse turns where you look. Hold fire to use your sabre. Jump over trenches, and spur him on with Shift. Stay with the line: our own shells land ahead of it. If your horse is hit, another one comes for you. Ride slowly past a friend who is down and use the interact key to pull him up behind you. The same key gets you on or off.",
    veteran: "On Hard there are more machine guns, and less time to save the wells.",
    players: "1 to 4 players",
    won: "The horses drank for the first time in two days.",
    lost: "Stay with the line: our own shells land ahead of it.",
  },
};

/** Whether the class a player picks changes anything: always in a battle, not in every mission. */
export function classCounts(mission: MissionId | undefined, alone: boolean) {
  const own = mission && missionBriefs[mission].ownKit;
  return !(own === "always" || (own === "alone" && alone));
}

export type Level = "recruit" | "regular" | "veteran";
export const levels: readonly Level[] = ["recruit", "regular", "veteran"];
export const levelNames: Record<Level, string> = { recruit: "Easy", regular: "Normal", veteran: "Hard" };
/** The best time at each level, in seconds; a level never beaten has none. */
export type MissionRecord = Partial<Record<Level, number>> & {
  /** Levels where the dugout was robbed without a guard being sure of anyone (Lights Out). */
  unseen?: Level[];
};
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
    for (const id of Object.keys(read) as MissionId[]) {
      const unseen = all[id].unseen;
      if (Array.isArray(unseen)) read[id]!.unseen = levels.filter((level) => unseen.includes(level));
    }
    return read;
  } catch {
    return {};
  }
}
/** Writes a win into the record. */
export function recordMission(id: MissionId, level: Level, seconds: number, store: Store = saveStore, unseen = false) {
  const all = missionRecords(store),
    before = all[id]?.[level];
  const best = before === undefined || seconds < before;
  const marked = all[id]?.unseen ?? [],
    mark = unseen && !marked.includes(level);
  if (best || mark) {
    all[id] = { ...all[id], ...(best ? { [level]: Math.round(seconds * 10) / 10 } : {}), ...(mark ? { unseen: [...marked, level] } : {}) };
    store.setItem(saveKeys.missions, JSON.stringify(all));
  }
  return { star: before === undefined, best, before, mark };
}
/** The ride in to the airship plays in full the first time; after that it may be skipped. */
export const flownIn = (store: Store = saveStore) => store.getItem(saveKeys.flownIn) === "1";
export const recordFlight = (store: Store = saveStore) => {
  if (!flownIn(store)) store.setItem(saveKeys.flownIn, "1");
};
export const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** Three stars, one for each level beaten, with the times under them. */
export function starsHTML(record: MissionRecord | undefined, now?: Level) {
  return `<div class="mission-stars" role="list" aria-label="Stars">${levels
    .map((level) => {
      const time = record?.[level];
      return `<span role="listitem" class="${time === undefined ? "" : "won"}${now === level ? " now" : ""}"><b aria-hidden="true">${time === undefined ? "☆" : "★"}</b><strong>${levelNames[level]}${record?.unseen?.includes(level) ? ' <i title="In and out of the dugout unseen">◆</i>' : ""}</strong><small>${time === undefined ? "not beaten" : `best ${clockText(time)}`}</small></span>`;
    })
    .join("")}</div>`;
}
/** The orders in the briefing. */
export const missionOrders = (id: MissionId) => {
  const b = missionBriefs[id];
  return `<p>${b.intention}</p><p>${b.method}</p><p>If you go down, a friend can save you. If nobody does, you come back when the next job is done. If everyone is down, you can get up by yourself, a few times in a mission; after that, everyone down means starting again. ${b.veteran}</p>`;
};
