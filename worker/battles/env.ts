import type { ErrorWatch } from "../error-watch";
import type { SquadLobby } from "../squad-lobby";
import type { WarOffice } from "../war-office";
import type { BattleServer } from "./battle-server";
import type { ServerBook } from "./server-book";

export interface BattlesEnv {
  SERVERS: DurableObjectNamespace<BattleServer>;
  SERVER_BOOK: DurableObjectNamespace<ServerBook>;
  SQUAD_LOBBY: DurableObjectNamespace<SquadLobby>;
  WAR_OFFICE: DurableObjectNamespace<WarOffice>;
  ERROR_WATCH: DurableObjectNamespace<ErrorWatch>;
  COOP_STATS?: AnalyticsEngineDataset;
  FIELD_REPORTS?: AnalyticsEngineDataset;
  // The commit this was deployed from. Pages of another build keep to the live Worker's own rooms.
  BUILD?: string;
  // As the live Worker's (worker/wrangler.jsonc, docs/DEPLOY.md).
  COOP_SQUADS?: string;
  COOP_TICK_RATE?: string;
  // Servers at once, and server hours a month (server-book.ts).
  COOP_MAX_SERVERS?: string;
  COOP_SERVER_HOURS?: string;
  // Processors a server may use (battle-server.ts), to time another number.
  COOP_SERVER_CPUS?: string;
  // Servers started for a battle, of which the nearest is kept (battle-server.ts); one unless told otherwise.
  COOP_SERVER_TRIES?: string;
  // Local tests only, as in worker/coop.ts: battles cut to this.
  COOP_TEST_SECONDS?: string;
  // Timing tests only (.github/workflows/room-trial.yml): opens the door to whoever holds it.
  TRIAL_KEY?: string;
}
