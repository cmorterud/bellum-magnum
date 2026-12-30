// What the page and the server agree on for the safety copy of progress (src/safe-copy.ts, worker/safe-copy.ts).
export const safeCopyPath = "/safe-copy";
/** A browser drops a cookie over 4,096 bytes, and the copy grows by a third on its way into one. */
export const maxCopyBytes = 2900;
