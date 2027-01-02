// The shared front drawn on the website's map (src/fronts-map.ts): the line
// where it stands now, the ground each side has gained since Monday, where the
// week began, and a plate for every part. Strings only.
import { eastSheet, westSheet } from "./fronts-geography";
import { frontLine, inset, project } from "./fronts-map";
import { dayOfWeek, partNames, partStands } from "./front-words";
import { frontParts, type FrontLine, type FrontPart, type FrontReply } from "./shared-front";

type Point = readonly [number, number];
type WestPart = Exclude<FrontPart, "east">;
const unit = ([x, y]: Point): Point => [x / Math.hypot(x, y), y / Math.hypot(x, y)];

/** Where each part of the line ends, as a place among frontLine's points, and which way the Allies push there (x east, y south). */
const western: Record<WestPart, { to: number; push: Point }> = {
  flanders: { to: 4, push: unit([1, -0.1]) },
  artois: { to: 8, push: unit([1, 0]) },
  somme: { to: 13, push: unit([1, -0.45]) },
  champagne: { to: 19, push: unit([0.15, -1]) },
  verdun: { to: 25, push: unit([0.5, -0.9]) },
  vosges: { to: 32, push: unit([1, -0.15]) },
};
const westParts = Object.keys(western) as WestPart[];
/** Where the plates stand, by their upper left corner, clear of the pins and names (front-map.test.ts). */
export const plateHeight = 34;
/** As wide as its name needs, and wider once the part is taken. */
export const plateWide = (part: FrontPart, taken: boolean) => Math.max(104, 16 + (partNames[part].plate.length + (taken ? 8 : 0)) * 7.6);
export const plates: Record<FrontPart, Point> = {
  flanders: [466, 92],
  artois: [541, 272],
  somme: [392, 463],
  champagne: [526, 478],
  verdun: [700, 566],
  vosges: [736, 652],
  east: [inset.x + 146, inset.y + 186],
};

const kmUnits = westSheet.scale / 111.2,
  n = (v: number) => Math.round(v * 10) / 10,
  path = (points: readonly Point[]) => points.map(([x, y], i) => `${i ? "L" : "M"}${n(x)} ${n(y)}`).join(""),
  smooth = (t: number) => {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  };

/** The line as the week began, in even steps, and how much of each step belongs to each part. */
const { start, weights } = (() => {
  const corners = frontLine.map(([lon, lat]) => project(westSheet, lon, lat)),
    along = [0];
  for (let i = 1; i < corners.length; i++)
    along.push(along[i - 1] + Math.hypot(corners[i][0] - corners[i - 1][0], corners[i][1] - corners[i - 1][1]));
  const whole = along.at(-1)!,
    steps = 240,
    start: Point[] = [],
    weights: number[][] = [];
  let at = 0;
  for (let i = 0; i <= steps; i++) {
    const s = (whole * i) / steps;
    while (at < corners.length - 2 && along[at + 1] < s) at++;
    const t = (s - along[at]) / (along[at + 1] - along[at]);
    start.push([corners[at][0] + (corners[at + 1][0] - corners[at][0]) * t, corners[at][1] + (corners[at + 1][1] - corners[at][1]) * t]);
    // One part runs into the next over a stretch of both; at the sea and at Switzerland the line stays put.
    const blend = 22,
      after = (corner: number) => smooth((s - along[corner] + blend) / (2 * blend)),
      ends = smooth(s / 30) * smooth((whole - s) / 30);
    weights.push(
      westParts.map(
        (part, p) => ends * ((p ? after(western[westParts[p - 1]].to) : 1) - (p < westParts.length - 1 ? after(western[part].to) : 0)),
      ),
    );
  }
  return { start, weights };
})();

/** The line where it stands now, point for point with where it began. */
export function lineNow(line: FrontLine): readonly Point[] {
  return start.map(([x, y], i) => {
    let dx = 0,
      dy = 0;
    westParts.forEach((part, p) => {
      const reach = weights[i][p] * line[part].km * kmUnits;
      dx += western[part].push[0] * reach;
      dy += western[part].push[1] * reach;
    });
    return [x + dx, y + dy];
  });
}

/** The ground between the two lines, each side's in its own colour. */
function gained(now: readonly Point[], line: FrontLine): string {
  const side = (i: number) => Math.sign(westParts.reduce((sum, part, p) => sum + weights[i][p] * line[part].km, 0));
  let out = "";
  for (let from = 0; from < start.length - 1; ) {
    const whose = side(from);
    let to = from + 1;
    while (to < start.length - 1 && side(to) === whose) to++;
    if (whose)
      out += `<path class="fm-gain ${whose > 0 ? "allies" : "germany"}" d="${path([...start.slice(from, to + 1), ...now.slice(from, to + 1).reverse()])}Z"/>`;
    from = to;
  }
  return out;
}

export function westFrontSVG(line: FrontLine): string {
  const now = path(lineNow(line));
  return `${gained(lineNow(line), line)}<path class="fm-began" d="${path(start)}"/><path class="fm-front-wash" d="${now}"/><path class="fm-front now" d="${now}"/>`;
}

// Gallipoli's own line, across the neck above Anzac Cove. The inset is drawn far larger than the big map, so ground there is shown at a smaller scale.
const anzac: readonly Point[] = [
  [26.268, 40.205],
  [26.292, 40.222],
  [26.302, 40.245],
  [26.296, 40.272],
  [26.276, 40.293],
];
export function eastFrontSVG({ east }: FrontLine): string {
  const began = anzac.map(([lon, lat]) => project(eastSheet, lon, lat)),
    far = east.km * (eastSheet.scale / 900),
    now = began.map(([x, y], i): Point => {
      const bulge = Math.sin((Math.PI * (i + 0.6)) / (began.length + 0.2));
      return [x + far * 0.85 * bulge, y + far * 0.5 * bulge];
    });
  const ground = east.km
    ? `<path class="fm-gain ${east.km > 0 ? "allies" : "germany"}" d="${path([...began, ...[...now].reverse()])}Z"/>`
    : "";
  return `${ground}<path class="fm-began" d="${path(began)}"/><path class="fm-front-wash" d="${path(now)}"/><path class="fm-front now" d="${path(now)}"/>`;
}

export function platesSVG({ line, push }: Pick<FrontReply, "line" | "push">): string {
  return frontParts
    .map((part) => {
      const [x, y] = plates[part],
        { km, owner } = line[part],
        wide = n(plateWide(part, !!owner)),
        ahead = owner ?? (Math.abs(km) < 0.05 ? "" : km > 0 ? "allies" : "germany");
      return `<g class="fm-plate ${ahead}${part === push ? " push" : ""}" transform="translate(${x} ${y})"><rect width="${wide}" height="${plateHeight}"/><text class="fm-plate-name" x="8" y="14">${partNames[part].plate}${owner ? " · taken" : ""}</text><text class="fm-plate-km" x="8" y="27">${partStands(part, line[part])}</text>${part === push ? `<text class="fm-plate-push" x="${wide - 7}" y="27" text-anchor="end">×2</text>` : ""}</g>`;
    })
    .join("");
}

/** The map's legend while the line moves; the towns, the pins and the scale below it stay. */
export const frontLegend = (now: number) => ({
  title: "THE FRONT TODAY",
  sub: `DAY ${dayOfWeek(now)} OF 7`,
  line: "The line now",
});
