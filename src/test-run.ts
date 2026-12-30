// Which pages are our own tests, so that they are never counted as players.
//
// Tests hide `navigator.webdriver` to see what a real player's page sends, and
// catch it on its way out. The last word of a closing page slips past that
// (2026-12-29: two "players" who left while loading were ours).

/** A build made by hand or for a pull request, which no player ever gets (tools/build-version.ts). */
export const isTestBuild = (build: string) => build === "dev" || build.endsWith(" · local") || build.includes(" · PR ");

/** A browser without a window, or a page that isn't the released game. */
export const isTestRun = (userAgent: string, build = "") => userAgent.includes("Headless") || isTestBuild(build);

/** A Linux machine drawing with Chrome's software, as every test container does. A player's Windows PC may draw so too, and counts. */
export const isTestMachine = (os: string, gpu: string) => os === "linux" && gpu.includes("SwiftShader");
