// The Chrome flags that pick what draws WebGL in the browser checks. GitHub's
// Linux runners have no GPU, so the default is Chrome's software renderer,
// where one frame of a battle takes about a second. Their Macs have one:
// BROWSER_GPU=1 draws there through Metal.
export const glArgs = () =>
  process.env.BROWSER_GPU === "1"
    ? ["--use-angle=metal", "--ignore-gpu-blocklist"]
    : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
