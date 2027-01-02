// Playing on a phone: the address ?phone=1 opens it (src/phone/). The website
// tells every phone to play on a computer and offers this below, smaller
// (src/device-gate.ts). A computer's visit never loads any of it.
export const phoneVisit = { on: false };

/** The battlefields a phone is offered, the lightest first (the first two take the same memory); each at its smallest size until he picks another. Verdun, Ypres and Mons take far more. */
export const phoneMaps: readonly string[] = ["railhead", "zeppelin", "fort-vaux", "st-eloi", "sawmill", "gallipoli", "souville"];
/**
 * Too much for a weak phone (`weakPhone` in src/basic-computer.ts), which isn't offered them. Drawn as it draws,
 * they cost the most of all a phone gets (2027-01-01); real weak phones ran Gallipoli at 8 to 28 frames a second.
 */
const heavyForPhones: readonly string[] = ["sawmill", "gallipoli", "souville"];
/**
 * An iPhone closes a page that holds too much memory, without a word. Most likely it did so in all
 * three battles played on Gallipoli there (2026-12-31 to 2027-01-01), which still climbs to 1,430 MB in Safari.
 */
const notForIPhones: readonly string[] = ["gallipoli"];
export const onIPhone = (agent = navigator.userAgent) => /iPhone|iPod/.test(agent);
export const phoneMapsFor = (weak: boolean, iPhone = onIPhone()) =>
  weak || iPhone ? phoneMaps.filter((id) => !(weak && heavyForPhones.includes(id)) && !(iPhone && notForIPhones.includes(id))) : phoneMaps;
/** The battlefields whose mission a phone is offered. The other missions take more memory than any battle a phone gets. */
export const phoneMissions: readonly string[] = ["zeppelin", "flanders-sky"];
/** The most a side a phone is offered, where the battlefield's own largest battle takes more memory than any other a phone gets. */
const phoneLargest: Readonly<Record<string, number>> = { sawmill: 8, gallipoli: 16, souville: 8 };
export const phoneSizes = (field: { id: string; sizes: readonly number[] }) =>
  field.sizes.filter((n) => n <= (phoneLargest[field.id] ?? Infinity));
/** In the address of the battle picked on the results: it starts without the phone's page. Gone once it has, so that a reload stops there. */
export const straightOn = "next";

export const phoneAsked = (params: URLSearchParams) => params.has("phone");

/** In the address: the "Auto move" switch starts on, as he left it in the battle before. Otherwise it starts off (Cody, 2026-12-30). */
export const autoMoveKey = "automove";
export const autoMoveAsked = (params: URLSearchParams) => params.has(autoMoveKey);

const degrees = Math.PI / 180;
/**
 * The camera's angle, up and down, on a phone. Held upright, the usual one
 * leaves a slit 36 degrees wide to look through, so there it sees half as much again.
 */
export function phoneFov(fov: number, aspect: number): number {
  if (!phoneVisit.on || aspect >= 1) return fov;
  return (2 * Math.atan(Math.tan((fov * degrees) / 2) * 1.45)) / degrees;
}
