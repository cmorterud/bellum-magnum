import { DurableObject } from "cloudflare:workers";
import { roomPattern } from "../../src/coop/protocol";

// The way in to the trial (docs/ROOM_TRIAL.md): each room gets a container of
// its own, running the game's own Worker, and its players' sockets are passed
// straight on to it. Only whoever holds the key gets in; with no key set, nobody.
interface TrialEnv {
  BATTLES: DurableObjectNamespace<BattleServer>;
  TRIAL_KEY?: string;
}
const port = 8080,
  // What server.capnp has the room answer to.
  origin = "https://room-trial.invalid",
  idleMs = 60_000,
  startWithinMs = 30_000,
  // A whole processor: at half of one a room ran late. Processor time is charged
  // as used and memory by the size asked for, so it is memory that is kept small.
  size = { vcpu: 1, memoryMib: 1024, diskMb: 2000 };

export default {
  async fetch(request, env) {
    const room = new URL(request.url).pathname.match(/^\/coop\/([^/]+)(\/stats)?$/)?.[1];
    if (!env.TRIAL_KEY || request.headers.get("X-Trial-Key") !== env.TRIAL_KEY) return new Response("Not found", { status: 404 });
    if (!room || !roomPattern.test(room)) return new Response("Room not found", { status: 404 });
    return env.BATTLES.getByName(room).fetch(request);
  },
} satisfies ExportedHandler<TrialEnv>;

export class BattleServer extends DurableObject<TrialEnv> {
  private starting?: Promise<void>;

  async fetch(request: Request) {
    // Players who arrive together wait for the same start.
    this.starting ??= this.start().finally(() => (this.starting = undefined));
    await this.starting;
    const headers = new Headers(request.headers);
    headers.delete("X-Trial-Key");
    headers.set("Origin", origin);
    const { pathname } = new URL(request.url);
    return this.ctx.container!.getTcpPort(port).fetch(new Request(`http://server${pathname}`, { method: request.method, headers }));
  }

  private async start() {
    const container = this.ctx.container!;
    if (!container.running) container.start({ image: container.images.battle, instance: size, enableInternet: false });
    await container.setInactivityTimeout(idleMs);
    const until = Date.now() + startWithinMs;
    for (;;) {
      try {
        // Any answer will do: the runtime is up.
        await (await container.getTcpPort(port).fetch("http://server/coop/ready")).body?.cancel();
        return;
      } catch (error) {
        if (Date.now() > until) throw error;
        await new Promise((done) => setTimeout(done, 200));
      }
    }
  }
}
