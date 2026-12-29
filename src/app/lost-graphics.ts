import "./lost-graphics.css";
import { fieldReports } from "./reports";

// The browser takes the graphics card away from a page when its driver stops:
// on a Windows laptop a loading stood still for 39 s, and then the battle ran
// on with nothing drawn but the HUD (2026-12-28). Mostly it is back within a
// second and the engine draws on. When it isn't, the player is told, and one
// button loads the battle again at Low, which asks the least of the driver.

/** How long the graphics may be gone, on a page he can see, before he is told. */
export const patienceMs = 4000;

interface Device {
  on(name: "devicelost" | "devicerestored", heard: () => void): unknown;
}

/** Where the battle is loaded again: the same one, at Low. */
export function lighterAddress(href: string) {
  const url = new URL(href);
  url.searchParams.set("quality", "low");
  return url.href;
}

export function watchGraphics(device: Device, page: Document = document) {
  let timer: ReturnType<typeof setTimeout> | undefined,
    notice: HTMLElement | undefined,
    gone = false;
  const wait = () => {
    clearTimeout(timer);
    if (!gone || notice) return;
    timer = setTimeout(() => {
      // Nothing is drawn in a hidden tab anyway: he is told once he is back.
      if (page.hidden) return;
      notice = tell(page);
      fieldReports.error("The graphics driver stopped and did not come back", "graphics");
    }, patienceMs);
  };
  device.on("devicelost", () => {
    gone = true;
    wait();
  });
  device.on("devicerestored", () => {
    gone = false;
    clearTimeout(timer);
    notice?.remove();
    notice = undefined;
  });
  page.addEventListener("visibilitychange", wait);
}

function tell(page: Document) {
  // Gives him his mouse, and pauses a solo battle.
  page.exitPointerLock?.();
  const notice = page.createElement("div");
  notice.className = "lost-graphics";
  notice.setAttribute("role", "alertdialog");
  notice.setAttribute("aria-labelledby", "lost-graphics-title");
  notice.innerHTML = `<div><h2 id="lost-graphics-title">Your graphics stopped working</h2>
    <p>Your computer's graphics driver crashed, so the game can't draw. Load the battle again on Low graphics. If it still doesn't work, restart your browser.</p>
    <button type="button">Load again</button></div>`;
  page.body.append(notice);
  const again = notice.querySelector("button")!;
  again.onclick = () => location.replace(lighterAddress(location.href));
  again.focus({ preventScroll: true });
  return notice;
}
