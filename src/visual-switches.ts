// URL switches for the cheap visual upgrades (PR 461), so one profile can be
// compared with and without them in the same sitting on the same machine:
//   ?visuals=0     every one off (old shaders, no clouds or blobs, full-res SSAO on High)
//   ?tonechunk=0   keep the engine's own tone map chunk
//   ?heightfog=0   keep the engine's own fog chunk
//   ?clouds=0      no cloud layer or cloud shadows
//   ?blobs=0       no contact blobs
//   ?burstlight=0  shell bursts throw no light on what is round them
//   ?ssaoscale=1   SSAO resolution scale on Medium/High (default 0.5)
// And for finding where the GPU's time goes (npm run profile -- --ab):
//   ?msaa=1        multisample count on Medium/High (1, 2 or 4); turns TAA off
//   ?taa=0         multisampling instead of temporal anti-aliasing
//   ?ssao=0        no ambient occlusion
//   ?shaftsteps=0  every pixel of the light shafts takes the full count of steps
//   ?shortbloom=0  the glow in the engine's 15 passes instead of 6
//   ?shadows=0     no sun shadows
//   ?cascades=1    sun shadow cascades (1 to 3)
//   ?pcf=3         sun shadow filter: 1, 3 or 5 (High's default 5, Medium's 3)
//   ?shadowres=1024  sun shadow map size per cascade
//   ?earlysubmit=1 hand the graphics driver each frame in parts (WebGL, for Macs)
//   ?pixels=50     the 3D canvas at a fixed percent of CSS pixels (no automatic resolution)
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

// A whole-number page option within [min, max], or the default.
export function numberSwitch(name: string, fallback: number, min: number, max: number) {
  const v = Number(params()?.get(name));
  return Number.isInteger(v) && v >= min && v <= max ? v : fallback;
}

// Off only when the page says name=0 (unlike visualSwitch, ?visuals=0 leaves it on).
export function onUnlessOff(name: string) {
  return params()?.get(name) !== "0";
}

// Whether the page names the option at all.
export function hasSwitch(name: string) {
  return !!params()?.has(name);
}
