import type { Box } from "./map";

/** How felled timber lies in its box: each log's middle across the pile, its height, and its girth. */
export function logsIn(b: Pick<Box, "w" | "d">, h: number) {
  const length = Math.max(b.w, b.d),
    across = Math.min(b.w, b.d);
  const logs: { c: number; y: number; dia: number }[] = [];
  // (Beams and posts stay single.)
  const lying = h < length * 0.6 && across < length * 0.6;
  if (lying && across > 2 * h && h < 0.5) {
    // A roof of logs, side by side.
    const n = Math.round(across / (h * 1.3));
    for (let i = 0; i < n; i++) logs.push({ c: ((i + 0.5) / n - 0.5) * across, y: h / 2, dia: across / n });
  } else if (lying && h > 1.5 * across) {
    // A wall of logs, one on another.
    const n = Math.round(h / across);
    for (let i = 0; i < n; i++) logs.push({ c: 0, y: ((i + 0.5) / n) * h, dia: h / n });
  } else if (lying && h >= 0.5 && length > 2.4 * Math.min(across, h)) {
    const n = Math.max(2, Math.min(4, Math.round(across / (h * 0.55)))),
      dia = Math.min(across / n, h * 0.56);
    for (let i = 0; i < n; i++) logs.push({ c: (i - (n - 1) / 2) * dia, y: dia / 2, dia });
    for (let i = 0; i < n - 1; i++) logs.push({ c: (i - (n - 2) / 2) * dia, y: dia / 2 + dia * 0.84, dia });
  } else logs.push({ c: 0, y: h / 2, dia: lying ? Math.min(across, h) : across });
  return { logs, lying };
}
