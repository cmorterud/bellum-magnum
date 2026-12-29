import { buildVersionLabel } from "./build-version";
import { openVisit } from "./visits";

const loopback = ["localhost", "127.0.0.1"].includes(location.hostname);
/** The visit this page belongs to. boot.ts installs it; the game adds to it. */
export const thisVisit = openVisit(
  import.meta.env.VITE_COOP_URL || (loopback ? `http://${location.hostname}:8787` : undefined),
  (buildVersionLabel() || "dev").slice(0, 64),
);
