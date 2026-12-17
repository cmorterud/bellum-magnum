// "What a battle feels like": the landing page's feature rows, each a short
// scripted clip filmed in the game by tools/readme-media.mjs (the README's set
// pieces) beside two lines on what it shows. Muted MP4s with a poster; a clip
// loads as its row comes near and plays only while it is on screen. With
// reduced motion or Save-Data each row shows its poster and waits for a tap.
import { publicAsset } from "./public-assets";

export interface LandingClip {
  name: string;
  eyebrow: string;
  title: string;
  text: string;
}
export const landingClips: readonly LandingClip[] = [
  {
    name: "zerohour",
    eyebrow: "ZERO HOUR",
    title: "The barrage, then the whistle",
    text: "On the great offensives the guns open first and walk their fire onto the enemy line. When the whistles blow you go over behind it, or wait on the fire step for it to lift.",
  },
  {
    name: "rain",
    eyebrow: "YPRES, 1917",
    title: "Mud to the knee",
    text: "Showers sweep the salient and the trenches fill as the match goes on. Soldiers wade, slip and slow in the water, and every crater becomes a pond.",
  },
  {
    name: "collapse",
    eyebrow: "DESTRUCTION",
    title: "No cover lasts for long",
    text: "Shells and grenades break walls, timber and whole buildings. Knock out a wing's bearing walls and the rest leans, topples and comes down in dust.",
  },
  {
    name: "gas",
    eyebrow: "GAS",
    title: "Masks on",
    text: "Gas shells burst and the cloud drifts with the wind. Inside the mask your breath is loud and the eyepieces fog, and without one the cloud kills.",
  },
  {
    name: "wounded",
    eyebrow: "THE WOUNDED",
    title: "Nobody is left out there",
    text: "Badly hit, you go down and bleed: crawl, fire your pistol and wait for a comrade. Bandage the fallen, drag them into cover, and stretcher bearers carry them back.",
  },
  {
    name: "tanks",
    eyebrow: "ARMOUR",
    title: "Steel on the tank lane",
    text: "Mark IVs and A7Vs grind across no man's land on the battlefields that field them. Take command of one, or stop it with an anti-tank rifle.",
  },
];
export const clipSource = (clip: LandingClip) => publicAsset(`clips/${clip.name}.mp4`);
export const clipPoster = (clip: LandingClip) => publicAsset(`clips/${clip.name}.jpg`);

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export function featureRowsHTML(clips: readonly LandingClip[] = landingClips) {
  return `<section class="landing-features" id="landing-briefing" aria-labelledby="landing-features-title">
    <div class="landing-section-head"><h2 id="landing-features-title">What a battle feels like</h2></div>
    <div class="feature-rows">${clips
      .map(
        (clip, i) => `<article class="feature-row" aria-labelledby="feature-${clip.name}">
      <figure class="feature-clip"><video muted playsinline loop preload="none" poster="${clipPoster(clip)}" data-src="${clipSource(clip)}" aria-label="${escape(clip.title)}"></video>
        <button type="button" class="clip-play" hidden aria-label="Play: ${escape(clip.title)}"><span aria-hidden="true">▶</span></button></figure>
      <div class="feature-text"><div class="feature-number" aria-hidden="true">${["I", "II", "III", "IV", "V", "VI", "VII", "VIII"][i] ?? i + 1}</div><div class="eyebrow">${escape(clip.eyebrow)}</div><h3 id="feature-${clip.name}">${escape(clip.title)}</h3><p>${escape(clip.text)}</p></div>
    </article>`,
      )
      .join("")}</div>
  </section>`;
}

/** Starts the rows in `root`: each clip loads as it nears the screen and plays while on it. */
// Playback waits for `ready` (the battlefield build): decoding video while the
// map builds slows the load, most of all on a busy CPU. The posters show meanwhile.
export function startFeatureRows(root: ParentNode, ready: Promise<unknown> = Promise.resolve()) {
  const rows = Array.from(root.querySelectorAll<HTMLElement>(".feature-row"));
  if (!rows.length) return;
  const still =
    matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
    (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  let built = false;
  const visible = new Set<HTMLVideoElement>();
  const load = (video: HTMLVideoElement) => {
    if (!video.src && video.dataset.src) {
      video.preload = "auto";
      video.src = video.dataset.src;
    }
  };
  const play = (video: HTMLVideoElement) => {
    const button = video.parentElement!.querySelector<HTMLButtonElement>(".clip-play")!;
    load(video);
    video.play().then(
      () => {
        button.hidden = true;
      },
      () => {
        button.hidden = false;
      },
    );
  };
  for (const row of rows) {
    const video = row.querySelector("video")!,
      button = row.querySelector<HTMLButtonElement>(".clip-play")!;
    button.onclick = () => play(video);
    // A clip that can't load keeps its poster rather than a black frame.
    video.addEventListener("error", () => {
      video.removeAttribute("src");
      video.load();
      button.hidden = true;
    });
    if (still) button.hidden = false;
  }
  if (still || typeof IntersectionObserver !== "function") {
    for (const row of rows) row.classList.add("seen");
    return;
  }
  const near = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting && built) {
          load(entry.target.querySelector("video")!);
          near.unobserve(entry.target);
        }
    },
    { rootMargin: "300px 0px" },
  );
  const onScreen = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const video = entry.target.querySelector("video")!;
        entry.target.classList.toggle("in-view", entry.isIntersecting);
        if (entry.isIntersecting) entry.target.classList.add("seen");
        if (entry.isIntersecting) {
          visible.add(video);
          if (built) play(video);
        } else {
          visible.delete(video);
          video.pause();
        }
      }
    },
    { threshold: 0.35 },
  );
  for (const row of rows) {
    near.observe(row);
    onScreen.observe(row);
  }
  void ready.then(() => {
    built = true;
    for (const row of rows) {
      near.unobserve(row);
      near.observe(row);
    }
    for (const video of visible) play(video);
  });
}
