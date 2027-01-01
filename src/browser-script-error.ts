// Chrome and the Google app on an iPhone or iPad put scripts of their own into
// every page (translation among them). One of them calls itself until the stack
// is full, and Safari's engine reports it to us as the page's own error, at a
// line our page doesn't have ("(page):199:39", 1 January 2027). Other sites
// meet the same. It breaks nothing of ours, so our reports leave it out.

const googleOnApple = /(?:iPhone|iPad|iPod|Macintosh).*\b(?:CriOS|GSA)\//;
const scriptFile = /\.m?js\b/;

/**
 * Whether an error is that one. One with a script file of ours in it never is,
 * nor is any in Safari itself: the game running in circles must still be told of.
 */
export function browserScriptError(
  { message, filename, error }: { message?: string; filename?: string; error?: unknown },
  userAgent = globalThis.navigator?.userAgent ?? "",
): boolean {
  const stack = error instanceof Error ? (error.stack ?? "") : "";
  return (
    googleOnApple.test(userAgent) &&
    /Maximum call stack size exceeded/.test(message || String(error)) &&
    !scriptFile.test(filename ?? "") &&
    !scriptFile.test(stack)
  );
}
