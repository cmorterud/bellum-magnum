// Bellum Magnum is played with a keyboard and a captured mouse. Phones and
// tablets without a mouse get the briefing with a notice, and no battlefield
// is built behind it: building a 50v50 battlefield can exhaust a phone's
// memory, and there is no way to play once it does.

export interface InputSupport {
  /** Some connected pointer can hover and point precisely: a mouse or trackpad. */
  finePointer: boolean;
  /** The primary pointer is a finger. */
  coarsePointer: boolean;
  /** Touch points the device reports; above zero on touchscreens. */
  touchPoints: number;
  /** The browser implements the Pointer Lock API. */
  pointerLock: boolean;
}

/** Diagnostic and automated runs bypass the notice; so does `?desktop`. */
export const gateBypassParams = ["desktop", "demo", "autoplay", "playtest"] as const;

export function needsDesktopNotice(input: InputSupport, params: URLSearchParams): boolean {
  if (gateBypassParams.some((p) => params.has(p))) return false;
  // Without pointer lock the mouse cannot be captured, so nothing is playable.
  if (!input.pointerLock) return true;
  // A touchscreen laptop or an iPad with a trackpad reports a fine pointer
  // as well; only devices with no mouse at all get the notice.
  return !input.finePointer && (input.coarsePointer || input.touchPoints > 0);
}

export function readInputSupport(): InputSupport {
  const query = (q: string) => typeof matchMedia === "function" && matchMedia(q).matches;
  return {
    finePointer: query("(any-pointer: fine)"),
    coarsePointer: query("(pointer: coarse)"),
    touchPoints: navigator.maxTouchPoints ?? 0,
    pointerLock: typeof Element !== "undefined" && "requestPointerLock" in Element.prototype,
  };
}

// Phones and touch tablets still get the whole briefing: maps, kits, match
// setup, the service record and the Armory all work by touch. Only the battle
// needs a computer, so the briefing carries the notice above and the
// battlefield is not built (that is what runs out of memory) unless the
// player asks to try anyway.
export const touchVisit = { notice: false };

export function phoneNoticeHTML(canShare: boolean): string {
  return `<div class="phone-notice" role="note">
  <div><b>Optimized for PC · play on a computer</b>
  <p>Bellum Magnum needs a keyboard and mouse. You aim by moving the mouse and use about twenty keys, so it can't be played on a touchscreen. Look around here, pick your battlefield and kit, then open this page in a desktop browser to deploy.</p>
  <p class="device-gate-status" id="phone-notice-status" role="status"></p></div>
  <div class="phone-notice-actions"><button type="button" id="phone-notice-link">${canShare ? "Share link" : "Copy link"} <span>→</span></button>
  <button type="button" class="device-gate-anyway" id="phone-notice-anyway">Try anyway</button></div>
</div>`;
}

/** Wires the notice's buttons in `root`; resolves when the player chooses to load the battle anyway. */
export function bindPhoneNotice(root: ParentNode): Promise<void> {
  const canShare = typeof navigator.share === "function";
  const status = root.querySelector<HTMLElement>("#phone-notice-status")!;
  const share = async () => {
    const url = location.href.split("#")[0];
    try {
      if (canShare) {
        await navigator.share({ title: "Bellum Magnum", url });
        return;
      }
      await navigator.clipboard.writeText(url);
      status.textContent = "Link copied. Open it on your computer.";
    } catch (error) {
      if ((error as Error)?.name === "AbortError") return;
      status.textContent = url;
    }
  };
  root.querySelector<HTMLButtonElement>("#phone-notice-link")!.onclick = share;
  return new Promise((resolve) => {
    root.querySelector<HTMLButtonElement>("#phone-notice-anyway")!.onclick = () => resolve();
  });
}
