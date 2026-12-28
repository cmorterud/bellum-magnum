/**
 * A normal map's pixels for a tile of heights whose edges meet. `strength`
 * scales the slope from one neighbour to the other; `alpha` is each texel's
 * fourth channel, 255 where it isn't given. `centred`: flat is a whole 128, for
 * polished surfaces that would show a lean of half a step.
 */
export function reliefNormals(heights: Float32Array, size: number, strength: number, alpha?: ArrayLike<number>, centred = false) {
  const normal = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const row = y * size,
      above = (y ? y - 1 : size - 1) * size,
      below = (y + 1 < size ? y + 1 : 0) * size;
    for (let x = 0; x < size; x++) {
      const dx = (heights[row + (x ? x - 1 : size - 1)] - heights[row + (x + 1 < size ? x + 1 : 0)]) * strength,
        dy = (heights[above + x] - heights[below + x]) * strength,
        length = Math.sqrt(dx * dx + dy * dy + 1),
        i = (row + x) * 4;
      normal[i] = centred ? Math.round(128 + (dx / length) * 127) : ((dx / length) * 0.5 + 0.5) * 255;
      normal[i + 1] = centred ? Math.round(128 + (dy / length) * 127) : ((dy / length) * 0.5 + 0.5) * 255;
      normal[i + 2] = centred ? Math.round(128 + 127 / length) : ((1 / length) * 0.5 + 0.5) * 255;
      normal[i + 3] = alpha ? alpha[row + x] : 255;
    }
  }
  return normal;
}
