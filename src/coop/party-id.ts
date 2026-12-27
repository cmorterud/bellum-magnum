import { squadSize } from "../player-squads";

/** A squad going into a public battle together (src/coop/party.ts): a passing id, never its room's name, and how many they are. */
export type Party = { id: string; size: number };
const partyId = /^[a-z0-9]{12}$/;
export const newPartyId = () => crypto.randomUUID().replaceAll("-", "").slice(0, 12);
/** A party off the wire or an address, or undefined. */
export function readParty(value: unknown): Party | undefined {
  const { id, size } = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return typeof id === "string" && partyId.test(id) && Number.isInteger(size) && (size as number) >= 1 && (size as number) <= squadSize
    ? { id, size: size as number }
    : undefined;
}
