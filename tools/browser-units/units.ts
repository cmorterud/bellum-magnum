// Checks that must give the same answer in every browser engine as in the
// co-op Worker (V8). tools/browser-units.mjs runs them in node, Chrome,
// Firefox and WebKit and compares. Each returns plain data, never throws on
// a difference: the runner compares engines against node.
import { loadCoopBattle } from "../../src/coop/maps";
import { coopMapIds, coopMapRevision, coopModes, encodeState, ReceivedCopies } from "../../src/coop/protocol";

/** Every battlefield and mode's map fingerprint, which the co-op join compares with the Worker's. */
export async function mapRevisions(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const id of coopMapIds)
    for (const mode of coopModes) {
      try {
        out[`${id}/${mode}`] = coopMapRevision((await loadCoopBattle(id, mode)).map);
      } catch (error) {
        out[`${id}/${mode}`] = `error: ${error instanceof Error ? error.message : String(error)}`;
      }
    }
  return out;
}

/**
 * A run of real snapshot packets, sent as the Worker sends them, read back
 * as a page reads them: the state each one rebuilds, encoded again.
 */
export function readPackets(packets: readonly string[]): string[] {
  const copies = new ReceivedCopies();
  return packets.map((packet) => {
    const shown = copies.read(JSON.parse(packet));
    return shown ? encodeState(shown) : "missing";
  });
}

/** Numbers the wire and the maps lean on, as this engine computes and prints them. */
export function numberPrinting(): string[] {
  const values = [0.1 + 0.2, 1 / 3, 2 ** -30, 1e21, 123456789.125, -0, Math.round(2.5), Math.round(-2.5), Math.fround(0.1)];
  return [...values.map((v) => JSON.stringify(v)), (12.3456789).toFixed(3), (0.000001234).toPrecision(3)];
}

/** Snapshot packets from a real room on Sawmill Valley (made in node, read in every engine). */
export async function makePackets(seconds = 6): Promise<string[]> {
  const { CoopRoom } = await import("../../src/coop/room");
  const { coopSetup } = await import("../../src/coop/protocol");
  const { map } = await loadCoopBattle("sawmill", "map");
  const room = new CoopRoom(["rifleman", "rifleman"], 480, coopSetup("sawmill", false, false), map);
  const everyTick = { sent: new Map<number, number>(), everyTick: true };
  const packets: string[] = [];
  let now = 0;
  for (let tick = 0; tick < seconds * 30; tick++) {
    now += 1000 / 30;
    room.step(now);
    if (!room.updateDue()) continue;
    room.takeEvents();
    const { wire } = room.publishSnapshot();
    packets.push(encodeState(room.wireFor(wire, 0, everyTick)));
  }
  return packets;
}
