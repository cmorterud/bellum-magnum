// The film behind a page's title: real clips of the game, cross-faded. It
// replaced a live battle fought behind the title, which cost the page seconds
// of frozen clicks while it was built. Posters stand in until a clip has
// loaded, and for good with reduced motion or Save-Data.
import { publicAsset } from "../public-assets";
import { calmMotion, html, savesData, type Stops } from "./dom";

const secondsEach = 8;
export function filmReel(names: readonly string[], stops: Stops) {
  const poster = (name: string) => publicAsset(`clips/${name}.jpg`);
  const reel = html(`<div class="film" aria-hidden="true"><img src="${poster(names[0])}" alt="" fetchpriority="high"></div>`);
  if (calmMotion() || savesData()) return reel;
  let at = 0,
    showing: HTMLVideoElement | undefined,
    timer: ReturnType<typeof setTimeout> | undefined,
    onScreen = true,
    stopped = false;
  const next = () => {
    clearTimeout(timer);
    if (stopped || !onScreen || document.hidden) return;
    const name = names[at++ % names.length];
    const video = document.createElement("video");
    Object.assign(video, {
      muted: true,
      playsInline: true,
      loop: true,
      preload: "auto",
      poster: poster(name),
      src: publicAsset(`clips/${name}.mp4`),
    });
    // The first clip waits for its frames; a clip that can't load is passed over.
    video.addEventListener(
      "canplay",
      () => {
        if (stopped) return;
        const before = showing;
        showing = video;
        void video.play().catch(() => {});
        requestAnimationFrame(() => video.classList.add("shown"));
        setTimeout(() => before?.remove(), 1800);
        timer = setTimeout(next, secondsEach * 1000);
      },
      { once: true },
    );
    video.addEventListener("error", () => {
      video.remove();
      if (!stopped) timer = setTimeout(next, 4000);
    });
    reel.append(video);
  };
  const watch = new IntersectionObserver(([entry]) => {
    const was = onScreen;
    onScreen = entry.isIntersecting;
    if (onScreen && !was) {
      if (showing) void showing.play().catch(() => {});
      timer = setTimeout(next, 2500);
    } else if (!onScreen) {
      clearTimeout(timer);
      showing?.pause();
    }
  });
  watch.observe(reel);
  const seen = () => !document.hidden && onScreen && next();
  document.addEventListener("visibilitychange", seen);
  // After the page itself has settled: the title never waits on a film.
  const first = () => (timer = setTimeout(next, 250));
  if (document.readyState === "complete") first();
  else addEventListener("load", first, { once: true });
  stops.add(() => {
    stopped = true;
    clearTimeout(timer);
    watch.disconnect();
    document.removeEventListener("visibilitychange", seen);
    removeEventListener("load", first);
    showing?.pause();
  });
  return reel;
}
