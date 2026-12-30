import type { TroubleKind } from "../src/error-pattern";
import type { ErrorWatch } from "./error-watch";
import type { JoinMailEnv } from "./join-mail";

/** An error, crashed page or server error, as worker/error-watch.ts looks at it. */
export type Trouble = { kind: TroubleKind; message: string; location: string; stack: string; map: string; browser: string; build: string };
export interface ErrorWatchEnv extends JoinMailEnv {
  /** The release this Worker is, by the first letters of its commit. */
  BUILD?: string;
  ANALYTICS_SQL?: AnalyticsSQLBinding;
  ERROR_WATCH?: DurableObjectNamespace<ErrorWatch>;
}
/** Work that may outlast the answer (ExecutionContext.waitUntil). */
export type Later = (work: Promise<unknown>) => void;

/** Has the watch look at it, when there is someone to email. Never throws. */
export function tellWatch(env: ErrorWatchEnv, trouble: Trouble, later: Later) {
  if (!env.ERROR_WATCH || !env.OWNER_EMAIL) return;
  try {
    later(Promise.resolve(env.ERROR_WATCH.getByName("errors").note(trouble)).catch((error) => console.warn("Error watch not told", error)));
  } catch {
    /* the report itself is kept */
  }
}

let told = false;
/** Has the watch start on this release (worker/release-watch.ts); each copy of the Worker says so once. Never throws. */
export function tellRelease(env: ErrorWatchEnv, later: Later) {
  if (told || !env.BUILD || !env.ERROR_WATCH || !env.OWNER_EMAIL) return;
  told = true;
  try {
    later(
      Promise.resolve(env.ERROR_WATCH.getByName("errors").release(env.BUILD)).catch((error) => {
        told = false;
        console.warn("Release watch not told", error);
      }),
    );
  } catch {
    told = false;
  }
}
