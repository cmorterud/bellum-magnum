// The horde on its way to a screen: everybody on his feet in one string, nine
// bytes each as base 64. A soldier is a record of a hundred fields; three
// hundred of those, fifteen times a second, would be more than all the rest of
// an online battle together.
import type { Crowd } from "./crowd";

const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const value = new Uint8Array(128);
for (let i = 0; i < 64; i++) value[letters.charCodeAt(i)] = i;

// To half a centimetre across the field, and a centimetre up from well below it.
const flat = 180;
const wide = 65535 / (flat * 2);
const deep = 20;

/** One of them as a page has him. */
export interface Seen {
  /** His row, and who of all those that have had it. */
  row: number;
  who: number;
  state: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** The tick it is of, then everybody. Nine bytes: row (9 bits), state (3), who (4), x, z, y (16 each), yaw (8). */
export function packCrowd(c: Crowd, tick: number): string {
  let out = `${Math.round(tick * 2).toString(36)}:`;
  const bytes = new Uint8Array(9);
  for (let i = 0; i < c.top; i++) {
    if (!c.state[i]) continue;
    const x = Math.round((c.x[i] + flat) * wide),
      z = Math.round((c.z[i] + flat) * wide),
      y = Math.max(0, Math.round((c.y[i] + deep) * 100)),
      turn = Math.round((c.yaw[i] / (Math.PI * 2)) * 256) & 255;
    bytes[0] = i & 255;
    bytes[1] = (i >> 8) | (c.state[i] << 1) | ((c.who[i] & 15) << 4);
    bytes[2] = x & 255;
    bytes[3] = x >> 8;
    bytes[4] = z & 255;
    bytes[5] = z >> 8;
    bytes[6] = y & 255;
    bytes[7] = y >> 8;
    bytes[8] = turn;
    for (let k = 0; k < 9; k += 3) {
      const v = bytes[k] | (bytes[k + 1] << 8) | (bytes[k + 2] << 16);
      out += letters[v & 63] + letters[(v >> 6) & 63] + letters[(v >> 12) & 63] + letters[v >> 18];
    }
  }
  return out;
}

export function unpackCrowd(text: string): { tick: number; all: Seen[] } {
  const colon = text.indexOf(":");
  if (colon < 0) return { tick: 0, all: [] };
  const all: Seen[] = [],
    bytes = new Uint8Array(9);
  for (let at = colon + 1; at + 12 <= text.length; at += 12) {
    for (let k = 0; k < 3; k++) {
      const o = at + k * 4,
        v =
          value[text.charCodeAt(o) & 127] |
          (value[text.charCodeAt(o + 1) & 127] << 6) |
          (value[text.charCodeAt(o + 2) & 127] << 12) |
          (value[text.charCodeAt(o + 3) & 127] << 18);
      bytes[k * 3] = v & 255;
      bytes[k * 3 + 1] = (v >> 8) & 255;
      bytes[k * 3 + 2] = v >> 16;
    }
    all.push({
      row: bytes[0] | ((bytes[1] & 1) << 8),
      state: (bytes[1] >> 1) & 7,
      who: bytes[1] >> 4,
      x: (bytes[2] | (bytes[3] << 8)) / wide - flat,
      z: (bytes[4] | (bytes[5] << 8)) / wide - flat,
      y: (bytes[6] | (bytes[7] << 8)) / 100 - deep,
      yaw: (bytes[8] / 256) * Math.PI * 2,
    });
  }
  return { tick: Number.parseInt(text.slice(0, colon), 36) / 2, all };
}
