// The simulation worker's message handling (the worker itself is
// sim.worker.ts, which loads this). The page sends each frame's inputs; this
// steps the battle and posts back the events and the state to draw
// (src/sim-worker/battle.ts).
import { loadCoopBattle } from "../coop/maps";
import { isCoopMap, type CoopMapId, type CoopMode } from "../coop/protocol";
import { loadoutIds, type Loadout } from "../loadouts";
import { withGunCars } from "../gun-cars";
import { prepareNavigation } from "../navigation";
import { WorkerBattle } from "./battle";
import { SoldierPacker } from "./packed-soldiers";
import type { BattleTrials, PageMessage, SimResult, WorkerMessage } from "./protocol";

const scope = self as unknown as { postMessage(message: WorkerMessage, transfer?: Transferable[]): void };
let battle: WorkerBattle | undefined,
  packer = new SoldierPacker();
// Messages that arrive while the battlefield loads wait for it.
let loading: Promise<void> | undefined;
// The battlefield laid out ahead of the start that will name it.
let prepared: { map: CoopMapId; mode: CoopMode; trials: BattleTrials | undefined; laidOut: ReturnType<typeof loadCoopBattle> } | undefined;

// Only this game's page talks to the worker, but what names a map, a kit or
// a weapon slot is still checked before it picks code or a property to use.
const isKit = (kit: unknown): kit is Loadout => loadoutIds.includes(kit as Loadout);
function checked(message: PageMessage): PageMessage | undefined {
  if (message.type === "start") return isCoopMap(message.battle.map) && isKit(message.battle.loadout) ? message : undefined;
  if (message.type === "prepare" || message.type === "survey") return isCoopMap(message.map) ? message : undefined;
  if (message.type === "loadout") return isKit(message.kit) ? message : undefined;
  if (message.type === "step")
    for (const { command } of message.inputs) {
      if (command.equip !== undefined && command.equip !== "primary" && command.equip !== "sidearm") delete command.equip;
      if (command.loadout !== undefined && !isKit(command.loadout)) delete command.loadout;
    }
  return message;
}

function report({ snapshot, ...result }: SimResult) {
  const players = snapshot && packer.pack(snapshot.players);
  scope.postMessage({ type: "result", ...result, snapshot: players && { ...snapshot!, players } }, players ? [players.at.buffer] : []);
}

async function layOut(id: CoopMapId, mode: CoopMode, trials?: BattleTrials) {
  const battle = await loadCoopBattle(id, mode, trials?.wideFlags ? (await import("../wide-flags")).wideFlagsOf : undefined);
  return trials?.gunCars ? { ...battle, map: withGunCars(battle.map) } : battle;
}

/** Lays a battlefield out as a battle on it would, to tell what its ground is made from. */
async function survey(id: CoopMapId, mode: CoopMode) {
  const [{ map }, { surveyField, patchJobs }, { terrainPatchKeys }] = await Promise.all([
    loadCoopBattle(id, mode),
    import("../field-survey"),
    import("../terrain-geometry"),
  ]);
  scope.postMessage({ type: "surveyed", field: surveyField(map), patches: patchJobs(terrainPatchKeys(map), () => undefined, true) });
}

export function handle(e: MessageEvent<PageMessage>) {
  const message = checked(e.data);
  if (!message) {
    if (e.data.type === "start") scope.postMessage({ type: "ready", ok: false, reason: "not a battle this worker runs" });
    return;
  }
  if (message.type === "prepare") {
    const { map, mode, trials } = message,
      laidOut = layOut(map, mode, trials);
    prepared = { map, mode, trials, laidOut };
    laidOut.then(
      ({ map }) => prepareNavigation(map),
      // The start asks again, and says what is wrong.
      () => (prepared = undefined),
    );
    return;
  }
  if (message.type === "survey") {
    void survey(message.map, message.mode);
    return;
  }
  if (message.type === "start") {
    battle = undefined;
    scope.postMessage({ type: "building" });
    loading = (async () => {
      try {
        const { map: id, mode, trials } = message.battle,
          same =
            prepared?.map === id &&
            prepared.mode === mode &&
            prepared.trials?.gunCars === trials?.gunCars &&
            prepared.trials?.wideFlags === trials?.wideFlags,
          ready = same ? prepared!.laidOut : undefined;
        // Once only: a second battle starts from fresh ground.
        prepared = undefined;
        const { map } = await (ready ?? layOut(id, mode, trials));
        battle = new WorkerBattle(message.battle, map);
        packer = new SoldierPacker();
        scope.postMessage({ type: "ready", ok: true, ...battle.snapshot() });
      } catch (error) {
        scope.postMessage({ type: "ready", ok: false, reason: String(error) });
      }
    })();
    return;
  }
  void (loading ?? Promise.resolve()).then(() => {
    if (!battle) {
      // Never drop a tick quietly: the page waits on every one it sent.
      if (message.type === "step") scope.postMessage({ type: "error", message: "a tick arrived with no battle to step" });
      return;
    }
    try {
      if (message.type === "step") report(battle.step(message.inputs));
      else battle.apply(message);
    } catch (error) {
      scope.postMessage({ type: "error", message: error instanceof Error ? (error.stack ?? error.message) : String(error) });
    }
  });
}
