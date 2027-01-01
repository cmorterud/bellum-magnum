import { coopMapNames, type CoopSetup } from "../src/coop/protocol";

/** What a player hears who comes to a room that fights another battle than his page has open. */
export const elsewhere = (room: CoopSetup, his: CoopSetup, map: string) =>
  room.map !== map
    ? `Your teammate is fighting at ${coopMapNames[room.map]}. Opening that battlefield…`
    : room.side !== his.side
      ? "Your teammate picked the other side. Joining them…"
      : "Your squad plays another mode here. Joining them…";
