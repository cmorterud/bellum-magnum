// Bellum Magnum is played with a keyboard and a captured mouse. Phones and
// tablets without a mouse get the briefing with a notice, and no battlefield
// is built behind it: building a 50v50 battlefield can exhaust a phone's
// memory, and there is no way to play once it does.
import { cameFrom } from "./came-from";

export interface InputSupport {
  /** Some connected pointer can hover and point precisely: a mouse or trackpad. */
  finePointer: boolean;
  /** The primary pointer is a finger. */
  coarsePointer: boolean;
  /** Touch points the device reports; above zero on touchscreens. */
  touchPoints: number;
  /** The browser implements the Pointer Lock API. */
  pointerLock: boolean;
  /** An Android phone or tablet. */
  android?: boolean;
}

/** Diagnostic and automated runs bypass the notice; so does `?desktop`. */
export const gateBypassParams = ["desktop", "demo", "autoplay", "playtest"] as const;

export function needsDesktopNotice(input: InputSupport, params: URLSearchParams): boolean {
  if (gateBypassParams.some((p) => params.has(p))) return false;
  // Without pointer lock the mouse cannot be captured, so nothing is playable.
  if (!input.pointerLock) return true;
  // An Android phone with a pen, and some without, says it has a fine pointer
  // too, and then got the computer's battle with no way to move (ten phones in
  // the last days of 2026). A real mouse takes the notice away as it moves (src/site/site.ts).
  if (input.android && input.coarsePointer) return true;
  // A touchscreen laptop or an iPad with a trackpad reports a fine pointer
  // as well; only devices with no mouse at all get the notice.
  return !input.finePointer && (input.coarsePointer || input.touchPoints > 0);
}

/** A Windows computer, tablet mode and all: it has the memory for a battle, and maybe a mouse the browser missed. */
export const windowsComputer = (agent: string) => /Windows NT/.test(agent);
/** In the address of a battle played from here all the same, and of the ones that follow it. */
export const playsAnyway = gateBypassParams[0];

export function readInputSupport(): InputSupport {
  const query = (q: string) => typeof matchMedia === "function" && matchMedia(q).matches;
  return {
    finePointer: query("(any-pointer: fine)"),
    coarsePointer: query("(pointer: coarse)"),
    touchPoints: navigator.maxTouchPoints ?? 0,
    pointerLock: typeof Element !== "undefined" && "requestPointerLock" in Element.prototype,
    android: /Android/.test(navigator.userAgent),
  };
}

// Phones and touch tablets still get the whole briefing: maps, kits, match
// setup, the service record and the Armory all work by touch. Only the battle
// needs a computer, so the briefing carries the notice above and the
// battlefield is not built (that is what runs out of memory) unless the
// player asks to try anyway.
export const touchVisit = { notice: false };

const onComputer = "Play this on a desktop or laptop";
const needs = "Bellum Magnum is made for a keyboard and mouse, or a controller.";
/** The small battle with touch controls (src/phone/), offered below the warning and never in its place. */
export const phoneVersion = `${import.meta.env.BASE_URL}?phone=1`;
const tryIt = `<a class="phone-try" href="${phoneVersion}">Try the phone version</a>`;

/** The first thing on every page of the website on a phone, before anything says Play. */
export function phoneBannerHTML(canShare: boolean, touch: boolean): string {
  return `<div class="phone-banner" role="note">
  <b>${onComputer}</b>
  <p>${needs}</p>
  <button type="button" class="s-button" data-send-link>${canShare ? "Send the link to my computer" : "Copy the link for later"}</button>
  ${touch ? `${tryIt}<p class="phone-try-note">Small battles and missions with touch controls. They are clumsy.</p>` : ""}
  <p class="device-gate-status" role="status"></p>
</div>`;
}

export function bindPhoneBanner(banner: HTMLElement) {
  const status = banner.querySelector<HTMLElement>(".device-gate-status")!;
  banner.querySelector<HTMLButtonElement>("[data-send-link]")!.onclick = () => void sendLink(status);
}

/** `touch`: offers the phone version. `anyway`: the battle itself, for whoever has a controller, or a mouse the browser missed. */
export function phoneNoticeHTML(canShare: boolean, touch = false, anyway = !touch): string {
  return `<div class="phone-notice" role="note">
  <div><b>${onComputer}</b>
  <p>${needs} Send yourself the link and open it there.</p>
  <p class="device-gate-status" id="phone-notice-status" role="status"></p></div>
  <div class="phone-notice-actions"><button type="button" id="phone-notice-link">${canShare ? "Share link" : "Copy link"} <span>→</span></button>
  ${anyway ? `<button type="button" class="device-gate-anyway" id="phone-notice-anyway">Try anyway</button>` : ""}${touch ? tryIt : ""}</div>
</div>`;
}

/** Shares this page's address, or copies it, or at worst writes it out in `status`. */
async function sendLink(status: HTMLElement) {
  // His computer's visit is the same link's.
  const address = new URL(location.href),
    from = cameFrom();
  address.hash = "";
  if (from) address.searchParams.set("from", from);
  const url = address.href;
  try {
    if (typeof navigator.share === "function") {
      await navigator.share({ title: "Bellum Magnum", url });
      return;
    }
    await navigator.clipboard.writeText(url);
    status.textContent = "Link copied. Open it on your computer.";
  } catch (error) {
    if ((error as Error)?.name === "AbortError") return;
    status.textContent = url;
  }
}

/** Wires the notice's buttons in `root`; resolves when the player chooses to load the battle anyway. */
export function bindPhoneNotice(root: ParentNode): Promise<void> {
  const status = root.querySelector<HTMLElement>("#phone-notice-status")!;
  root.querySelector<HTMLButtonElement>("#phone-notice-link")!.onclick = () => void sendLink(status);
  return new Promise((resolve) => {
    const anyway = root.querySelector<HTMLButtonElement>("#phone-notice-anyway");
    if (anyway) anyway.onclick = () => resolve();
  });
}
