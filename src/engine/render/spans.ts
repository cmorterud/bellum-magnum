// Room in a buffer, handed out in stretches: the free ones, in order.
export type Span = { from: number; size: number };

/** The first free span with room, cut to size. */
export function take(free: Span[], size: number): Span | undefined {
  const at = free.findIndex((s) => s.size >= size);
  if (at < 0) return undefined;
  const span = free[at];
  if (span.size === size) free.splice(at, 1);
  else free[at] = { from: span.from + size, size: span.size - size };
  return { from: span.from, size };
}

/** Gives a span back, as one with the free ones it touches. */
export function give(free: Span[], span: Span) {
  if (!span.size) return;
  let at = free.findIndex((s) => s.from > span.from);
  if (at < 0) at = free.length;
  const before = free[at - 1],
    after = free[at];
  let { from, size } = span,
    first = at,
    gone = 0;
  if (before && before.from + before.size === from) {
    from = before.from;
    size += before.size;
    first--;
    gone++;
  }
  if (after && span.from + span.size === after.from) {
    size += after.size;
    gone++;
  }
  free.splice(first, gone, { from, size });
}
