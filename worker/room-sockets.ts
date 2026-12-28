import { coopBattleSeats, coopSquadSeats } from "../src/coop/protocol";

// A room's connections: ordinary sockets, for a squad as for a public battle.
//
// Cloudflare also has sockets that let a room sleep while they stay open, and
// a squad's were those until 2026-12-28, for its lobby can wait a quarter of
// an hour. But each message on one starts an event of its own. In workerd 32
// players sending 60 inputs a second took 76% of a processor core before the
// game had done anything with them, against 4% on ordinary sockets
// (tools/full-battle.mjs). With four players on a busy Mac the events fell
// behind the inputs: after 13 minutes of Eye in the Sky 13,000 of each
// player's were still waiting, over three minutes of them, and so was his
// "Ready for rematch" (tools/play-together.mjs).
export type SocketHandlers = {
  message(socket: WebSocket, data: string | ArrayBuffer): unknown;
  closed(socket: WebSocket, code?: number): unknown;
};

export class RoomSockets {
  private readonly ordinary = new Set<WebSocket>();
  constructor(
    private readonly ctx: Pick<DurableObjectState, "getWebSockets">,
    private readonly handlers: SocketHandlers,
  ) {}

  accept(socket: WebSocket) {
    socket.accept();
    this.ordinary.add(socket);
    // One at a time from each page: a Leave right behind a Join must not
    // overtake it while the room is still reading a battlefield for him.
    let last: Promise<unknown> = Promise.resolve();
    const after = (next: () => unknown) => (last = last.then(next, next));
    socket.addEventListener("message", ({ data }) => void after(() => this.handlers.message(socket, data as string | ArrayBuffer)));
    // A connection that fails may say so with an error, a close or both.
    const gone = (code?: number) => {
      if (this.ordinary.delete(socket)) void after(() => this.handlers.closed(socket, code));
    };
    socket.addEventListener("close", ({ code }) => gone(code));
    socket.addEventListener("error", () => gone());
  }

  /** With any that a room asleep when this changed still holds. */
  all(): WebSocket[] {
    return [...this.ctx.getWebSockets(), ...this.ordinary];
  }
}

/**
 * How many connections may be waiting to say who they are. A room whose players
 * all lost it at once has every one of them back in the same moment, with room
 * for a few strangers beside them: at 6 of 32, a two-second cut put 18 players
 * out for good (2026-12-28, tools/full-battle.mjs). One too many is closed with
 * no error: a page told of an error gives up, and one that is only cut off
 * tries again.
 */
export const maxPending = (battle: boolean) => (battle ? coopBattleSeats + 8 : coopSquadSeats + 2);
