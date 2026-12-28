import { coopBattleSeats, coopSquadSeats } from "../src/coop/protocol";

// A room's connections, kept one of two ways.
//
// A squad may wait in its lobby for a quarter of an hour, so its sockets are
// Cloudflare's hibernating ones: the room can sleep while they stay open. But
// each message on such a socket starts an event of its own, and in workerd 32
// players sending 60 inputs a second took 76% of a processor core before the
// game had done anything with them; on ordinary sockets the same messages took
// 4% (2026-12-28, tools/full-battle.mjs: a full Spring Offensive stopped
// answering). A public battle fights from its first player to its last and
// never sleeps, so its sockets are ordinary ones.
export type SocketHandlers = {
  message(socket: WebSocket, data: string | ArrayBuffer): unknown;
  closed(socket: WebSocket, code?: number): unknown;
};

export class RoomSockets {
  private readonly ordinary = new Set<WebSocket>();
  constructor(
    private readonly ctx: Pick<DurableObjectState, "acceptWebSocket" | "getWebSockets">,
    private readonly handlers: SocketHandlers,
  ) {}

  /** Takes a new connection; sleeps: the room may hibernate while it is open. */
  accept(socket: WebSocket, sleeps: boolean) {
    if (sleeps) {
      this.ctx.acceptWebSocket(socket);
      return;
    }
    socket.accept();
    this.ordinary.add(socket);
    socket.addEventListener("message", ({ data }) => void this.handlers.message(socket, data as string | ArrayBuffer));
    // A connection that fails may say so with an error, a close or both.
    const gone = (code?: number) => {
      if (this.ordinary.delete(socket)) void this.handlers.closed(socket, code);
    };
    socket.addEventListener("close", ({ code }) => gone(code));
    socket.addEventListener("error", () => gone());
  }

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
