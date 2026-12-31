/// <reference types="vite/client" />

/** Short commit SHA, plus the PR number on previews; set by vite.config.ts. */
declare const __BUILD_VERSION__: string | undefined;
/** What's new for players, the newest first (tools/whats-new.mjs). */
declare const __WHATS_NEW__: import("./whats-new").NewLine[] | undefined;

interface ImportMetaEnv {
  /** Co-op Worker URL for the production build. */
  readonly VITE_COOP_URL?: string;
  /** GoatCounter site code (the "abc" in abc.goatcounter.com); unset sends no counts. */
  readonly VITE_GOATCOUNTER_CODE?: string;
}
