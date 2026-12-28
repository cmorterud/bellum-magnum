import { newPartyId } from "../src/coop/party-id";
import { battleRotation, squadLeader, type CoopMapId, type RoomMessage, type Seat } from "../src/coop/protocol";
import type { LobbyEnv } from "./squad-lobby";

/**
 * A squad's leader takes everyone here into a public battle: the matchmaker
 * finds one with room for them all, and every page is sent there. Says why
 * when it can't be done; nothing when someone else asks.
 */
export async function goOnline(
  env: Pick<LobbyEnv, "SQUAD_LOBBY" | "COOP_SQUADS">,
  here: readonly Seat[],
  asks: Seat,
  now: number,
): Promise<RoomMessage | undefined> {
  if (squadLeader(Array.from({ length: Math.max(...here) + 1 }, (_, seat) => here.includes(seat))) !== asks) return undefined;
  if (env.COOP_SQUADS?.trim().toLowerCase() === "off") return { type: "notice", message: "Public battles are closed today" };
  try {
    const { room, map } = await env.SQUAD_LOBBY.getByName("lobby").match(now, [], here.length);
    if (!battleRotation.includes(map as CoopMapId)) throw Error(`No public battle on ${map}`);
    return { type: "online", room, map: map as CoopMapId, party: { id: newPartyId(), size: here.length } };
  } catch (error) {
    console.error("Squad could not go online", error);
    return { type: "notice", message: "No public battle could be found. Try again in a moment." };
  }
}
