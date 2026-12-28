import type { Box } from "../map";

/** Just off a wall's broad face: a charge set inside a wall is shielded by it and does nothing. */
export const againstWall = (b: Box) => {
  const y = (b.baseY ?? 0) + b.h / 2;
  return b.w < b.d ? { x: b.x - b.w / 2 - 0.005, y, z: b.z } : { x: b.x, y, z: b.z - b.d / 2 - 0.005 };
};
