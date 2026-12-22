// The gas mask from inside, one per army, and the breathing that goes with it.
//
// Each army wore a different respirator, and each looked, fogged and sounded
// different from inside:
//
// - British (and Dominion) small box respirator, 1916-18: a rubberised khaki
//   facepiece with two round glass eyepieces in crimped metal rims, a wire
//   nose clip pinching the nostrils shut, and a rubber mouthpiece gripped in
//   the teeth. Air came up a corrugated hose from the box on the chest and went
//   out through a rubber flutter valve. No air washed the glass, so it misted
//   badly; soldiers rubbed it clear through the fabric.
// - German Gummimaske 1915-16 and Lederschutzmaske 1917: rubberised cotton,
//   then oiled leather, with smaller round eyepieces. Inside each sat a
//   gelatine "Klarscheibe" anti-fog disc held by a spring ring. The filter drum
//   screwed straight onto the front: in and out through it, with no valve.
// - French M2, 1916-18: layers of chemically soaked gauze under a waterproof
//   cover, no canister at all: you breathed through the pad. The eyepieces were
//   treated celluloid sewn into the cloth, slightly yellow and soft-edged.
//
// Everything here is plain data and SVG strings, so it is cheap: the facepiece
// is drawn once, and only whole layers' opacity and transform change per frame.
import type { FactionId } from "./loadouts";

export type MaskKind = "sbr" | "gummimaske" | "m2";
export interface MaskStyle {
  kind: MaskKind;
  name: string;
  // Eyepieces, in a 160 x 90 view box: horizontal and vertical radius, centre
  // height and the two centres. With both eyes open the two views join, so the
  // facepiece never crosses the aim point: it only comes down between them to
  // `brow` above their centre line, and up to `nose` below it.
  lens: { rx: number; ry: number; cy: number; left: number; right: number; brow: number; nose: number };
  face: [string, string, string];
  // The glass's own colour, and how much of it.
  glass: string;
  glassTint: number;
  // How hard each breath out mists the glass (0..1), and the condensation
  // that gathers over a few minutes of wear.
  breathFog: number;
  droplets: number;
  // Breathing sound: bandpass centre and Q of the breath in and out, and the
  // exhale valve's flutter in Hz (0 = none).
  inhale: [number, number, number];
  exhale: [number, number, number];
  flutter: number;
}

export const maskStyles: Record<MaskKind, MaskStyle> = {
  sbr: {
    kind: "sbr",
    name: "small box respirator",
    lens: { rx: 39.5, ry: 39.5, cy: 44, left: 40, right: 120, brow: 20, nose: 17 },
    face: ["#3c3826", "#1c1a10", "#070604"],
    glass: "#b9c4a0",
    glassTint: 0.09,
    breathFog: 0.5,
    droplets: 1,
    inhale: [560, 1.3, 0.03],
    exhale: [300, 0.8, 0.036],
    flutter: 34,
  },
  gummimaske: {
    kind: "gummimaske",
    name: "Gummimaske",
    lens: { rx: 36, ry: 36, cy: 43.5, left: 43.5, right: 116.5, brow: 17, nose: 15 },
    face: ["#33271a", "#18110a", "#050302"],
    glass: "#d2c48e",
    glassTint: 0.12,
    breathFog: 0.24,
    droplets: 0.7,
    inhale: [920, 1.1, 0.03],
    exhale: [430, 0.9, 0.032],
    flutter: 0,
  },
  m2: {
    kind: "m2",
    name: "M2",
    lens: { rx: 40, ry: 37.5, cy: 44.5, left: 39.5, right: 120.5, brow: 18, nose: 14 },
    face: ["#3e4234", "#1d1f16", "#070806"],
    glass: "#d9c06a",
    glassTint: 0.17,
    breathFog: 0.32,
    droplets: 0.85,
    inhale: [460, 0.55, 0.021],
    exhale: [300, 0.5, 0.025],
    flutter: 0,
  },
};

// Which respirator a soldier of this army wore. Training uses the British
// drill mask for the blue side and the German one for red.
export function maskKindFor(faction: FactionId | string | undefined, team?: "blue" | "red"): MaskKind {
  if (faction === "german" || faction === "ottoman" || faction === "trainingRed") return "gummimaske";
  if (faction === "french") return "m2";
  if (faction === "british" || faction === "anzac" || faction === "trainingBlue") return "sbr";
  return team === "red" ? "gummimaske" : "sbr";
}

const hash = (n: number) => {
  n = Math.imul(n ^ (n >>> 15), 2246822519);
  n = Math.imul(n ^ (n >>> 13), 3266489917);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const f = (n: number) => +n.toFixed(2);
const svg = (body: string) => `<svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice">${body}</svg>`;
const lenses = (s: MaskStyle) => [s.lens.left, s.lens.right];

// The edge of what both eyes see together: round each eyepiece's outer side,
// then a smooth dip at the brow and a rise at the nose between them.
export function viewOutline(s: MaskStyle, grow = 0) {
  const { cy, left, right } = s.lens,
    rx = s.lens.rx + grow,
    ry = s.lens.ry + grow;
  // Where a dip leaves the eyepiece (a point on its inner side) and the curve's
  // control point, on the eyepiece's own tangent there so the join is smooth.
  const dip = (depth: number) => {
    const a = Math.asin(Math.min(0.95, (depth + grow) / ry + 0.18));
    const x = Math.cos(a) * rx,
      y = Math.sin(a) * ry;
    const run = ((y - depth - grow) * Math.sin(a) * rx) / (Math.cos(a) * ry);
    return { x, y, turn: Math.min(80 - left, x + run), depth: depth + grow };
  };
  const brow = dip(s.lens.brow),
    nose = dip(s.lens.nose);
  const round = `A${f(rx)} ${f(ry)} 0 1`;
  return (
    `M${f(left + brow.x)} ${f(cy - brow.y)} Q${f(left + brow.turn)} ${f(cy - brow.depth)} 80 ${f(cy - brow.depth)}` +
    ` Q${f(right - brow.turn)} ${f(cy - brow.depth)} ${f(right - brow.x)} ${f(cy - brow.y)}` +
    ` ${round} 1 ${f(right - nose.x)} ${f(cy + nose.y)}` +
    ` Q${f(right - nose.turn)} ${f(cy + nose.depth)} 80 ${f(cy + nose.depth)}` +
    ` Q${f(left + nose.turn)} ${f(cy + nose.depth)} ${f(left + nose.x)} ${f(cy + nose.y)}` +
    ` ${round} 1 ${f(left + brow.x)} ${f(cy - brow.y)} Z`
  );
}
const outline = (s: MaskStyle, grow: number, extra: string) => `<path d="${viewOutline(s, grow)}" ${extra}/>`;
// Whether a point lies between the eyes, where nothing may clutter the aim.
const betweenEyes = (s: MaskStyle, x: number, y: number) =>
  Math.abs(x - 80) < 16 && y > s.lens.cy - s.lens.brow - 1 && y < s.lens.cy + s.lens.nose + 1;

// Fine scratches and scuffs in the glass: a few per eyepiece, the same every
// time for a given army so the view does not shimmer.
function scratches(s: MaskStyle, cx: number, seed: number) {
  let out = "";
  for (let i = 0; i < 6; i++) {
    const a = hash(seed * 31 + i) * Math.PI * 2,
      d = Math.sqrt(hash(seed * 17 + i * 7)) * s.lens.rx * 0.8;
    const x = cx + Math.cos(a) * d,
      y = s.lens.cy + Math.sin(a) * d * (s.lens.ry / s.lens.rx);
    if (betweenEyes(s, x, y)) continue;
    const len = 2 + hash(seed + i * 13) * 6,
      turn = hash(seed * 3 + i) * Math.PI;
    out += `<path d="M${f(x)} ${f(y)} q${f(Math.cos(turn) * len * 0.5)} ${f(Math.sin(turn) * len * 0.5 + 0.6)} ${f(Math.cos(turn) * len)} ${f(Math.sin(turn) * len)}"/>`;
  }
  return `<g fill="none" stroke="#eef0de" stroke-opacity=".11" stroke-width=".22" stroke-linecap="round">${out}</g>`;
}

// The facepiece, rims and glass: drawn once per army and only moved after.
export function faceLayer(s: MaskStyle) {
  const id = (name: string) => `gm-${s.kind}-${name}`,
    url = (name: string) => `url(#${id(name)})`;
  const { lens } = s;
  const rim = () => {
    if (s.kind === "m2")
      return `
  <g filter="${url("soft")}">
    ${outline(s, 0.6, `fill="none" stroke="#1c1d15" stroke-width="2.4"`)}
    ${outline(s, 1.8, `fill="none" stroke="#4a4c3c" stroke-opacity=".7" stroke-width="1.3"`)}
    ${outline(s, 3.6, `fill="none" stroke="#8a8a70" stroke-opacity=".28" stroke-width=".35" stroke-dasharray="1.1 .9"`)}
  </g>`;
    // Pressed metal rims: a bright upper-left edge, a dark lower-right one,
    // and the crimp that held glass and fabric together.
    const crimp = lenses(s)
      .flatMap((cx) =>
        Array.from({ length: 18 }, (_, i) => {
          const a = (i / 18) * Math.PI * 2,
            x = cx + Math.cos(a) * (lens.rx + 2.6),
            y = lens.cy + Math.sin(a) * (lens.ry + 2.6);
          return Math.abs(x - 80) < 12 ? "" : `M${f(x)} ${f(y)} l${f(Math.cos(a) * 0.9)} ${f(Math.sin(a) * 0.9)}`;
        }),
      )
      .join("");
    const inner =
      s.kind === "gummimaske"
        ? // The Klarscheibe's celluloid edge and its spring ring's two ends.
          `${outline(s, -2.6, `fill="none" stroke="#d8d2a8" stroke-opacity=".22" stroke-width=".55"`)}
${lenses(s)
  .flatMap((cx) => [cx - 4, cx + 4])
  .map((x) => `<circle cx="${f(x)}" cy="${f(lens.cy + lens.ry - 2.4)}" r=".7" fill="#5a5444"/>`)
  .join("")}`
        : "";
    return `
  <g filter="${url("soft")}">
    ${outline(s, -1.3, `fill="none" stroke="#080705" stroke-width="1.6"`)}
    ${outline(s, 1, `fill="none" stroke="${url("rim")}" stroke-width="${s.kind === "sbr" ? 3.6 : 3}"`)}
    ${outline(s, 3, `fill="none" stroke="#0b0a07" stroke-opacity=".85" stroke-width="1"`)}
    <path d="${crimp}" stroke="#14120c" stroke-opacity=".6" stroke-width=".45"/>
    ${inner}
  </g>`;
  };
  const glass = (cx: number, seed: number) => {
    const k = lens.rx / 25,
      at = (dx: number, dy: number) => `${f(cx + dx * k)} ${f(lens.cy + dy * k)}`;
    return `
  <path d="M${at(-17, -13)} A${f(21 * k)} ${f(21 * k)} 0 0 1 ${at(2, -21)}" fill="none" stroke="#f4f6e6" stroke-opacity=".15" stroke-width="${f(2.2 * k)}" stroke-linecap="round" filter="${url("soft")}"/>
  <path d="M${at(14, 15)} A${f(20 * k)} ${f(20 * k)} 0 0 0 ${at(20, 6)}" fill="none" stroke="#f4f6e6" stroke-opacity=".08" stroke-width="${f(1.4 * k)}" stroke-linecap="round" filter="${url("soft")}"/>
  ${scratches(s, cx, seed)}`;
  };
  // Army details on the facepiece itself.
  let detail = "";
  if (s.kind === "sbr") {
    // The nose clip: two rubber pads on a sprung wire, pinching the nostrils,
    // out of focus at the bottom of the view; and the stitched seam where the
    // fabric folds under each rim.
    detail = `
  <g filter="${url("blur")}" opacity=".95">
    <path d="M71 90 Q72 74 80 71 Q88 74 89 90" fill="none" stroke="#4d4a3c" stroke-width="2.2"/>
    <ellipse cx="73.5" cy="83" rx="4.2" ry="6.5" fill="#1e1c15"/><ellipse cx="86.5" cy="83" rx="4.2" ry="6.5" fill="#1e1c15"/>
    <ellipse cx="73" cy="80.5" rx="1.6" ry="3" fill="#57523f" opacity=".5"/><ellipse cx="86" cy="80.5" rx="1.6" ry="3" fill="#57523f" opacity=".5"/>
  </g>
  ${outline(s, 4.6, `fill="none" stroke="#a49d78" stroke-opacity=".06" stroke-width=".35" stroke-dasharray="1.4 1"`)}
  <path d="M80 4 Q78 22 80 34" fill="none" stroke="#5e5840" stroke-opacity=".35" stroke-width="1.6" filter="${url("blur")}"/>`;
  } else if (s.kind === "gummimaske") {
    // Leather panels sewn down the middle, and the dark mouth of the filter
    // drum's threaded mount below.
    detail = `
  <path d="M80 -2 Q81 18 80 36" fill="none" stroke="#a08560" stroke-opacity=".16" stroke-width=".45" stroke-dasharray="1.2 1"/>
  <path d="M10 70 Q40 62 58 72 M150 70 Q120 62 102 72" fill="none" stroke="#9c815c" stroke-opacity=".13" stroke-width=".5" stroke-dasharray="1.2 1"/>
  <g filter="${url("blur")}">
    <circle cx="80" cy="104" r="26" fill="#020101"/>
    <circle cx="80" cy="104" r="26" fill="none" stroke="#6b6250" stroke-opacity=".45" stroke-width="2.4"/>
    <circle cx="80" cy="104" r="21" fill="none" stroke="#24201a" stroke-width="1.6"/>
  </g>
  <ellipse cx="60" cy="20" rx="30" ry="9" fill="#a88a5e" opacity=".05" filter="${url("blur")}"/>`;
  } else {
    // The soaked gauze pad bunched below the eyes, its cover's folds and
    // the tape binding round each eyepiece.
    detail = `
  <g filter="${url("blur")}">
    <ellipse cx="80" cy="96" rx="46" ry="22" fill="#121309"/>
    <path d="M38 84 Q60 72 80 76 Q100 72 122 84" fill="none" stroke="#5a5c48" stroke-opacity=".3" stroke-width="1.6"/>
    <path d="M30 18 Q44 8 62 10 M130 18 Q116 8 98 10" fill="none" stroke="#5d5f4a" stroke-opacity=".22" stroke-width="1.2"/>
  </g>`;
  }
  return svg(`<defs>
  <mask id="${id("eyes")}"><rect x="-80" y="-1" width="320" height="131" fill="#fff"/>${outline(s, 0, `fill="#000"`)}</mask>
  <filter id="${id("soft")}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation=".45"/></filter>
  <filter id="${id("blur")}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.4"/></filter>
  <filter id="${id("weave")}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${s.kind === "m2" ? 1.4 : s.kind === "gummimaske" ? 0.5 : 0.9}" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 .16  0 0 0 0 .15  0 0 0 0 .1  0 0 0 ${s.kind === "gummimaske" ? 0.16 : 0.24} 0"/><feGaussianBlur stdDeviation=".25"/><feComposite in2="SourceGraphic" operator="in"/></filter>
  <radialGradient id="${id("face")}" cx="50%" cy="46%" r="62%"><stop offset=".3" stop-color="${s.face[0]}"/><stop offset=".75" stop-color="${s.face[1]}"/><stop offset="1" stop-color="${s.face[2]}"/></radialGradient>
  <radialGradient id="${id("bridge")}" cx="50%" cy="30%" r="50%"><stop offset="0" stop-color="${s.face[0]}" stop-opacity=".9"/><stop offset="1" stop-color="${s.face[0]}" stop-opacity="0"/></radialGradient>
  <linearGradient id="${id("rim")}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8f876a"/><stop offset=".35" stop-color="#4c4632"/><stop offset=".6" stop-color="#211e16"/><stop offset="1" stop-color="#5e5741"/></linearGradient>
  <radialGradient id="${id("glass")}"><stop offset="0" stop-color="${s.glass}" stop-opacity="${f(s.glassTint * 0.5)}"/><stop offset="1" stop-color="${s.glass}" stop-opacity="${f(s.glassTint)}"/></radialGradient>
  <linearGradient id="${id("chin")}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".7"/></linearGradient>
  <radialGradient id="${id("vignette")}" cx="50%" cy="50%" r="75%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".75"/></radialGradient>
</defs>
<g mask="url(#${id("eyes")})">
  <rect x="-80" y="-1" width="320" height="131" fill="${url("face")}"/>
  <rect x="-80" y="-1" width="320" height="131" fill="#000" filter="${url("weave")}"/>
  <ellipse cx="80" cy="40" rx="5" ry="26" fill="${url("bridge")}"/>
  <rect x="-80" y="62" width="320" height="68" fill="${url("chin")}"/>
  ${detail}
  <rect x="-80" y="-1" width="320" height="131" fill="${url("vignette")}"/>
</g>
${outline(s, 0, `fill="${url("glass")}"`)}
${outline(s, 0, `fill="none" stroke="#0e0f0a" stroke-opacity=".6" stroke-width="7" filter="${url("blur")}"`)}
${lenses(s)
  .map((cx, i) => glass(cx, i + 1))
  .join("")}${rim()}`);
}

// Mist on the inside of the glass, thickest from the bottom of each eyepiece
// where the breath rises, and thin at the height of the aim point. One drawing;
// the breath, the seal and long wear all set its opacity.
export function fogLayer(s: MaskStyle) {
  const id = (side: number) => `gm-${s.kind}-fog-${side}`,
    { lens } = s;
  return svg(`<defs>${lenses(s)
    .map(
      (cx, side) =>
        `<radialGradient id="${id(side)}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${f(lens.cy + lens.ry * 0.95)}" r="${f(lens.ry * 1.7)}"><stop offset="0" stop-color="#e9ecdf" stop-opacity=".85"/><stop offset=".4" stop-color="#e2e6d6" stop-opacity=".45"/><stop offset="1" stop-color="#dde2d0" stop-opacity="0"/></radialGradient>`,
    )
    .join("")}</defs>
${lenses(s)
  .map((_, side) => outline(s, 0, `fill="url(#${id(side)})"`))
  .join("")}`);
}

// Beads of condensation round the lower rim, and one or two that have run.
export function dropletLayer(s: MaskStyle) {
  let out = "";
  lenses(s).forEach((cx, side) => {
    const count = Math.round(44 * s.droplets);
    for (let i = 0; i < count; i++) {
      const seed = side * 101 + i;
      const a = Math.PI * (0.1 + 0.8 * hash(seed * 7 + 1)),
        edge = 0.8 + 0.19 * Math.sqrt(hash(seed * 5 + 3));
      const x = cx + Math.cos(a) * s.lens.rx * edge,
        y = s.lens.cy + Math.sin(a) * s.lens.ry * edge;
      if (betweenEyes(s, x, y)) continue;
      const r = 0.18 + hash(seed * 11) ** 2 * 0.62;
      out += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#dfe4d6" fill-opacity=".16"/>`;
      if (r > 0.4) out += `<circle cx="${f(x - r * 0.3)}" cy="${f(y - r * 0.35)}" r="${f(r * 0.3)}" fill="#fbfcf2" fill-opacity=".3"/>`;
    }
    // A bead or two that has grown heavy and run down to the rim.
    for (let i = 0; i < 2; i++) {
      const x = cx + (hash(side * 9 + i) - 0.5) * s.lens.rx;
      const bottom = s.lens.cy + Math.sqrt(Math.max(0, 1 - ((x - cx) / s.lens.rx) ** 2)) * s.lens.ry * 0.96;
      const top = bottom - s.lens.ry * (0.18 + 0.15 * hash(side * 3 + i * 5));
      out += `<path d="M${f(x)} ${f(top)} Q${f(x + 0.4)} ${f((top + bottom) / 2)} ${f(x + 0.15)} ${f(bottom)}" stroke="#e8ecdf" stroke-opacity=".1" stroke-width=".4" stroke-linecap="round" fill="none"/><circle cx="${f(x + 0.15)}" cy="${f(bottom - 0.5)}" r=".55" fill="#eef1e4" fill-opacity=".22"/>`;
    }
  });
  return svg(out);
}

// A film of gas on the outside of the glass, creeping in from the rim:
// yellow for mustard, pale for phosgene. Its colour comes from --gas-film.
export function filmLayer(s: MaskStyle) {
  const id = `gm-${s.kind}-film`;
  const band = (width: number, opacity: number) =>
    outline(s, 0, `fill="none" style="stroke:var(--gas-film,#c3bd52)" stroke-opacity="${opacity}" stroke-width="${width}"`);
  return svg(`<defs><clipPath id="${id}-view">${outline(s, 0, "")}</clipPath><filter id="${id}-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.2"/></filter></defs>
<g clip-path="url(#${id}-view)"><g filter="url(#${id}-soft)">${band(22, 0.35)}${band(9, 0.6)}</g></g>`);
}

// Your own hands at the facepiece's lower edge while it goes on or comes off,
// out of focus this close to the eye. Their colour comes from --gas-skin.
export function handsLayer() {
  // Fingertips curled round the facepiece's upper sides, the thumb below:
  // the grip that stretches it over the chin and pulls the straps back.
  const hand = (flip: number) => {
    const x = flip > 0 ? 4 : 156;
    const fingers = [0, 1, 2, 3]
      .map((i) => {
        const y = 14 + i * 7.5,
          len = 22 - Math.abs(i - 1.3) * 2.5;
        return `<rect x="${f(flip > 0 ? x : x - len)}" y="${f(y)}" width="${f(len)}" height="6.4" rx="3.2" transform="rotate(${flip * (-10 + i * 7)} ${x} ${f(y + 3)})"/>`;
      })
      .join("");
    return `<g>${fingers}<rect x="${f(flip > 0 ? x : x - 20)}" y="48" width="20" height="7.5" rx="3.7" transform="rotate(${flip * 24} ${x} 52)"/><ellipse cx="${x}" cy="40" rx="13" ry="30"/></g>`;
  };
  return svg(`<defs><filter id="gm-hands-blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.8"/></filter>
<linearGradient id="gm-hands-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient></defs>
<g filter="url(#gm-hands-blur)">
  <g style="fill:var(--gas-skin,#bba185)">${hand(1)}${hand(-1)}</g>
  <g fill="url(#gm-hands-shade)">${hand(1)}${hand(-1)}</g>
</g>`);
}

const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
// How the mask goes on: up from under the chin over most of the second, then
// the hands pull the straps back over the head and the facepiece snugs down.
export const donning = { onFace: 0.78, rise: 115, tilt: -7, close: 0.25, snug: 1.6, offDrop: 120, offTilt: 6 };
export function maskPose(progress: number, worn: boolean) {
  if (progress <= 0) return { y: 0, rotate: 0, scale: 1, hands: 0, spread: 0 };
  if (!worn) {
    // Off: a hand at the chin pulls it down and away.
    const t = smooth(1 - progress);
    return {
      y: t * donning.offDrop,
      rotate: t * donning.offTilt,
      scale: 1 + t * 0.15,
      hands: progress < 1 ? 1 - smooth((1 - progress - 0.6) / 0.4) : 0,
      spread: 0,
    };
  }
  const body = smooth(progress / donning.onFace),
    strap = smooth((progress - donning.onFace) / (1 - donning.onFace));
  const snug = strap > 0 && strap < 1 ? Math.sin(strap * Math.PI) * donning.snug : 0;
  return {
    y: (1 - body) * donning.rise + snug,
    rotate: (1 - body) * donning.tilt,
    scale: 1 + (1 - body) * donning.close,
    hands: progress < 1 ? 1 - strap : 0,
    spread: strap,
  };
}
// --- Breathing ------------------------------------------------------------
// One clock drives both the sound of each breath and the mist it leaves on
// the glass, so the two never drift apart. Breaths come faster and harder
// after running and when hurt, and settle back over a few seconds.
export const breathing = {
  restPeriod: 3.7,
  hardPeriod: 1.7,
  // Share of a breath spent drawing in; breathing out starts after a pause.
  inhale: 0.36,
  exhaleAt: 0.42,
  exhale: 0.34,
  // Seconds for the breathing rate to follow a change in effort.
  settle: 3,
};
export class BreathClock {
  phase = 0;
  cycle = 0;
  effort = 0;
  period = breathing.restPeriod;
  // Advance by dt seconds at a target effort (0 at rest, 1 flat out).
  advance(dt: number, effort: number) {
    dt = Math.max(0, Math.min(0.25, dt));
    this.effort += (Math.max(0, Math.min(1, effort)) - this.effort) * (1 - Math.exp(-dt / breathing.settle));
    this.period = breathing.restPeriod + (breathing.hardPeriod - breathing.restPeriod) * this.effort;
    this.phase += dt / this.period;
    while (this.phase >= 1) {
      this.phase -= 1;
      this.cycle++;
    }
  }
  reset() {
    this.phase = 0;
    this.effort = 0;
    this.period = breathing.restPeriod;
  }
  // How misted the glass is from breathing, 0..1: rises as you breathe out,
  // then clears slowly while you draw in the next.
  mist() {
    const { exhaleAt, exhale } = breathing,
      t = this.phase;
    if (t >= exhaleAt && t < exhaleAt + exhale) return Math.sin(((t - exhaleAt) / exhale) * Math.PI * 0.5);
    const since = (t >= exhaleAt + exhale ? t - exhaleAt - exhale : t + 1 - exhaleAt - exhale) * this.period;
    return Math.exp(-since / 0.9);
  }
}
