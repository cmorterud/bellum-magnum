// Page functions that lower modules call before the module that defines them has loaded.
export const page = {} as {
  joinCoop: typeof import("./coop-host").joinCoop;
  clear: typeof import("./battle-flow").clear;
  start: typeof import("./battle-flow").start;
  settleTick: typeof import("./frame").settleTick;
  menu: typeof import("./briefing-host").menu;
  pauseHost: typeof import("./briefing-host").pauseHost;
  leaveFor: typeof import("./coop-page").leaveFor;
};
