/** Android's browser gives the battle the whole screen and turns it sideways. Never on an iPhone or iPad: there a
 * thumb dragged down, as when looking down, leaves the whole screen again. Call it from a finished touch. */
export function takeWholeScreen(doc: Document = document) {
  const apple = "standalone" in navigator;
  if (apple || doc.fullscreenElement || !doc.fullscreenEnabled) return;
  const sideways = () => (screen.orientation as { lock?(way: string): Promise<void> } | undefined)?.lock?.("landscape");
  const whole = doc.documentElement as { requestFullscreen?: Element["requestFullscreen"] };
  // Some browsers say they can and lack the call: Play must go on without it.
  whole
    .requestFullscreen?.({ navigationUI: "hide" })
    ?.then(sideways)
    .catch(() => {});
}
