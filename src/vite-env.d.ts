/// <reference types="vite/client" />

/** Short commit SHA, plus the PR number on previews; set by vite.config.ts. */
declare const __BUILD_VERSION__: string | undefined;
/** The latest release stamps for the landing page (tools/despatches.mjs). */
declare const __DESPATCHES__:
  | { tag: string; date: string; url: string; changes: { title: string; pr: number; url: string }[] }[]
  | undefined;

interface ImportMetaEnv {
  /** Co-op Worker URL for the production build. */
  readonly VITE_COOP_URL?: string;
  /** GoatCounter site code (the "abc" in abc.goatcounter.com); unset sends no counts. */
  readonly VITE_GOATCOUNTER_CODE?: string;
}
