import type { CoopSetup, Join, Seat } from "../src/coop/protocol";
import type { Loadout } from "../src/loadouts";
import type { PlayerLook } from "../src/player-look";

// What a room keeps on each socket, so that it outlives the room's sleep.

// name: the room's own name, kept on each socket so a room woken from
// hibernation still knows it (only open squads keep one); listed: this
// player chose "Open squad".
// ready: mustering for the first round, this player is ready; left: they
// pressed Leave, so their seat isn't held for them.
export type Claim = {
  seat: Seat;
  kit: Loadout;
  lobbyUntil: number;
  token: string;
  setup: CoopSetup;
  // How the player looks to the others (src/player-look.ts).
  look?: PlayerLook;
  name?: string;
  listed?: true;
  ready?: true;
  left?: true;
  // The leader moved the squad: this page is about to load the next battlefield.
  moving?: true;
  // A short code made from the player's address and the room's name with a
  // secret key (worker/player-codes.ts): a public battle keeps a player its
  // players voted out from coming straight back, and one address can't call
  // votes faster by taking another seat.
  address?: string;
  // A code made from the player's address alone, the same in every room: the
  // squad lobby counts how many running rooms one address leads (src/net/room-cap.ts).
  runner?: string;
};
/** Connected, and still to send its join. */
export type Pending = { joinBy: number; lobbyUntil: number; name?: string; address?: string; runner?: string };
export type Connection = Claim | Pending;
export const attached = (socket: WebSocket): Connection | null => socket.deserializeAttachment();

// The listing fields a new seat carries: the room's name and the player's choice.
export function listingClaim(state: { name?: string }, message: Join): Pick<Claim, "name" | "listed"> {
  return { ...(state.name ? { name: state.name } : {}), ...(message.listed ? { listed: true as const } : {}) };
}
