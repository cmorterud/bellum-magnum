// URL switches for the cheap visual upgrades (PR 461), so one profile can be
// compared with and without them in the same sitting on the same machine:
//   ?visuals=0     every one off (old shaders, no clouds or blobs, full-res SSAO on High)
//   ?tonechunk=0   keep the engine's own tone map chunk
//   ?heightfog=0   keep the engine's own fog chunk
//   ?clouds=0      no cloud layer or cloud shadows
//   ?blobs=0       no contact blobs
//   ?ssaoscale=1   SSAO resolution scale on Medium/High (default 0.5)
const params = () => (typeof location === "undefined" ? undefined : new URLSearchParams(location.search));

export function visualSwitch(name: string) {
  const p = params();
  if (!p) return true;
  if (p.get("visuals") === "0") return false;
  return p.get(name) !== "0";
}

export function ssaoScaleFor(scale: number) {
  const p = params();
  const forced = Number(p?.get("ssaoscale"));
  if (forced > 0 && forced <= 1) return forced;
  return p?.get("visuals") === "0" ? 1 : scale;
}
