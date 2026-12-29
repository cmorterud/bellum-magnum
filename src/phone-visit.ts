// Playing on a phone: the address ?phone=1 opens it (src/phone/). The website
// tells every phone to play on a computer and offers this below, smaller
// (src/device-gate.ts). A computer's visit never loads any of it.
export const phoneVisit = { on: false };

export const phoneAsked = (params: URLSearchParams) => params.has("phone");

const degrees = Math.PI / 180;
/**
 * The camera's angle, up and down, on a phone. Held upright, the usual one
 * leaves a slit 36 degrees wide to look through, so there it sees half as much again.
 */
export function phoneFov(fov: number, aspect: number): number {
  if (!phoneVisit.on || aspect >= 1) return fov;
  return (2 * Math.atan(Math.tan((fov * degrees) / 2) * 1.45)) / degrees;
}
