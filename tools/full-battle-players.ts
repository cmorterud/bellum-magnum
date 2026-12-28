// A process full of automatic players for tools/full-battle.mjs, which starts
// a few of these and tells each player when to come, go, drop out or reload.
// Every player has his own copy of the game's modules, maps included, as
// separate pages would (tools/coop-sim-side.ts says why).
import { Line, Player } from "./full-battle-player";

type Order =
  | { do: "enter"; id: number; map: string }
  | { do: "leave" | "quit" | "reload"; id: number }
  | { do: "cut" | "stall"; id: number; ms: number }
  | { do: "report" };

const { ids, sideUrl, port, room, route, loadMs } = JSON.parse(process.argv[2]) as {
  ids: number[];
  sideUrl: string;
  port: number;
  room: string;
  route: string[];
  loadMs: [number, number];
};
const pings = [20, 35, 50, 80, 110, 150, 200, 40];
const players = new Map<number, Player>();
const byPort = new Map<string, Player>();
/** The socket a page opens: its origin sent as a browser would, its messages as late as his line makes them, and counted. */
const NodeSocket = globalThis.WebSocket;
globalThis.WebSocket = class extends NodeSocket {
  private readonly line: Line;
  constructor(url: string | URL) {
    super(url, { headers: { Origin: "http://127.0.0.1:4173" } } as never);
    const at = new URL(url).port;
    this.line = Line.at(at)!;
    super.addEventListener("message", ({ data }) => this.line.down.add(() => byPort.get(at)?.heard(data as string)));
  }
  addEventListener(type: string, heard: never) {
    super.addEventListener(type, (event) => this.line.down.add(() => (heard as (event: Event) => void)(event)));
  }
  /** After what was sent before it, a goodbye perhaps. */
  close() {
    this.line.up.add(() => super.close());
  }
  send(data: string) {
    this.line.up.add(() => {
      if (this.readyState === NodeSocket.OPEN) super.send(data);
    });
  }
};
for (const id of ids) {
  const line = new Line(port, port + 20_000 + id, pings[id % pings.length] / 2);
  const side = await import(`${sideUrl}?player${id}`);
  const agree = (key: string, value: string) => process.send!({ agree: key, value, id });
  const player = new Player(id, side, line, room, (round) => route[round], agree, loadMs);
  await player.prepare([...new Set(route)]);
  players.set(id, player);
  byPort.set(String(line.port), player);
}
// How late this process runs its own frames: past a few ms the players are starved, and what they measure is this machine.
let late = 0,
  frames = 0,
  due = performance.now();
setInterval(() => {
  const now = performance.now();
  late += Math.max(0, now - due);
  frames++;
  due = now + 1000 / 60;
  for (const player of players.values()) player.frame(now);
}, 1000 / 60);

process.on("message", (order: Order) => {
  if (order.do === "report") {
    process.send!({
      reports: [...players.values()].map((p) => ({ ...p.report, state: p.state })),
      lateMs: late / Math.max(1, frames),
      heapMB: Math.round(process.memoryUsage().rss / 2 ** 20),
    });
    late = frames = 0;
    return;
  }
  const player = players.get(order.id)!;
  if (order.do === "enter") void player.enter(order.map as never);
  else if (order.do === "cut" || order.do === "stall") player[order.do](order.ms);
  else player[order.do]();
});
process.on("disconnect", () => process.exit(0));
process.send!({ ready: true });
