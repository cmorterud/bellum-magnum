// The worker that runs a solo battle's simulation off the page's thread
// (?simworker). The page sends each frame's inputs; this steps the battle
// and posts back the events and the state to draw (src/sim-worker/battle.ts).
import { loadCoopBattle } from "../coop/maps";
import { coopMapRevision } from "../coop/protocol";
import { WorkerBattle } from "./battle";
import type { PageMessage, WorkerMessage } from "./protocol";

const scope = self as unknown as { postMessage(message: WorkerMessage): void; onmessage: ((e: MessageEvent<PageMessage>) => void) | null };
let battle: WorkerBattle | undefined;
// Messages that arrive while the battlefield loads wait for it.
let loading: Promise<void> | undefined;

scope.onmessage = (e) => {
  const message = e.data;
  if (message.type === "start") {
    battle = undefined;
    loading = (async () => {
      try {
        const { map } = await loadCoopBattle(message.battle.map, message.battle.mode);
        const revision = coopMapRevision(map);
        if (revision !== message.battle.revision) {
          scope.postMessage({
            type: "ready",
            ok: false,
            reason: `map ${message.battle.map} is ${revision}, the page's is ${message.battle.revision}`,
          });
          return;
        }
        battle = new WorkerBattle(message.battle, map);
        scope.postMessage({ type: "ready", ok: true, ...battle.snapshot() });
      } catch (error) {
        scope.postMessage({ type: "ready", ok: false, reason: String(error) });
      }
    })();
    return;
  }
  void (loading ?? Promise.resolve()).then(() => {
    if (!battle) return;
    try {
      if (message.type === "step") scope.postMessage({ type: "result", ...battle.step(message.inputs) });
      else battle.apply(message);
    } catch (error) {
      scope.postMessage({ type: "error", message: error instanceof Error ? (error.stack ?? error.message) : String(error) });
    }
  });
};
