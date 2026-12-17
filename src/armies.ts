// "The armies": each army the game fields, as a soldier filmed all the way
// round (tools/readme-set-pieces.mjs, army-*), with the kit it carries and
// where it fights. Drag the soldier to turn him; he turns slowly by himself
// while on screen. Static markup from the game's own tables.
import { battlefields } from "./battlefields";
import { factions, factionFor, type FactionId } from "./loadouts";
import { publicAsset } from "./public-assets";
import { mapTraits } from "./map-traits";

export type ArmyId = "british" | "french" | "german" | "anzac" | "ottoman";
export const armyIds: readonly ArmyId[] = ["british", "french", "german", "anzac", "ottoman"];

const blurbs: Record<ArmyId, string> = {
  british:
    "Khaki serge, the Brodie steel helmet and webbing heavy with ammunition. With the SMLE's ten-round magazine, a trained British rifleman could fire fifteen aimed rounds a minute.",
  french:
    "Horizon blue cloth and the Adrian helmet with its crest. The poilu held Verdun for ten months, under the heaviest shelling the world had seen.",
  german:
    "Field grey and the Stahlhelm, a helmet so well made that its shape outlived the war. Storm troops led the great offensives of 1918.",
  anzac:
    "Sun-faded khaki drill and the slouch hat. Australians and New Zealanders came ashore at Anzac Cove in April 1915 and held on through eight months of summer heat and winter cold.",
  ottoman:
    "Khaki-brown wool and the cloth kabalak. The Ottoman Army held the heights over Anzac Cove, and won back Chunuk Bair two days after losing it.",
};

export const armyClip = (army: ArmyId) => publicAsset(`clips/army-${army}.mp4`);
export const armyPoster = (army: ArmyId) => publicAsset(`clips/army-${army}.jpg`);

/** The offered battlefields an army fights on. */
export function armyFields(army: ArmyId) {
  return battlefields.filter((map) => !mapTraits(map).practice && (factionFor(map, "blue") === army || factionFor(map, "red") === army));
}

/** Each kit line of an army, from the game's own tables. */
export function armyKit(army: ArmyId) {
  const f = factions[army as FactionId] as {
    rifle: string;
    scoped: string;
    support?: string;
    antiTank?: string;
    periscope?: string;
    pistol: string;
    carbine?: string;
  };
  return [
    ["Service rifle", f.rifle],
    ...(f.carbine ? [["Carbine", f.carbine]] : []),
    ["Marksman", f.scoped],
    ...(f.support ? [["Machine gun", f.support]] : []),
    ...(f.periscope ? [["Periscope rifle", f.periscope]] : []),
    ...(f.antiTank ? [["Anti-tank", f.antiTank]] : []),
    ["Sidearm", f.pistol],
  ] as [string, string][];
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function armiesHTML(selected: ArmyId) {
  const tabs = armyIds
    .map(
      (army) =>
        `<button type="button" role="tab" class="army-tab" data-army="${army}" aria-selected="${army === selected}">${escape(factions[army].name)}</button>`,
    )
    .join("");
  const files = armyIds
    .map(
      (army) => `<div class="army-file" data-army="${army}"${army === selected ? "" : " hidden"}>
      <div class="eyebrow">FIGHTS AT ${escape(
        armyFields(army)
          .map((m) => m.name.toUpperCase())
          .join(" · "),
      )}</div>
      <h3>${escape(factions[army].name)}</h3>
      <p>${escape(blurbs[army])}</p>
      <dl>${armyKit(army)
        .map(([k, v]) => `<div><dt>${escape(k)}</dt><dd>${escape(v)}</dd></div>`)
        .join("")}</dl>
    </div>`,
    )
    .join("");
  return `<section class="landing-armies" id="landing-armies" aria-labelledby="landing-armies-title">
    <div class="landing-section-head"><div class="eyebrow">THE ARMIES</div><h2 id="landing-armies-title">Five armies, as they fought</h2><p>Every army wears its own uniform and carries its own rifles, machine guns and pistols, each with its own handling. Drag a soldier to turn him round.</p></div>
    <div class="armies">
      <div class="army-tabs" role="tablist" aria-label="Army">${tabs}</div>
      <div class="army-stage">
        <figure class="army-turntable"><video muted playsinline loop preload="none" poster="${armyPoster(selected)}" data-src="${armyClip(selected)}" aria-label="A soldier of ${escape(factions[selected].name)}, turning"></video><span class="army-drag" aria-hidden="true">⟲ DRAG TO TURN</span></figure>
        <div class="army-files">${files}</div>
      </div>
    </div>
  </section>`;
}

/** Tabs, the slow turn while on screen, and drag to turn. */
export function startArmies(root: ParentNode, ready: Promise<unknown> = Promise.resolve()) {
  const section = root.querySelector<HTMLElement>(".landing-armies");
  const video = section?.querySelector("video");
  if (!section || !video) return;
  const still =
    matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
    (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  let visible = false,
    built = false,
    dragging: { x: number; at: number } | null = null;
  const load = () => {
    if (!video.src && video.dataset.src) {
      video.preload = "auto";
      video.src = video.dataset.src;
    }
  };
  const play = () => {
    if (!still && visible && built && !dragging) {
      load();
      void video.play().catch(() => {});
    }
  };
  const pick = (army: ArmyId) => {
    for (const tab of Array.from(section.querySelectorAll<HTMLElement>(".army-tab")))
      tab.setAttribute("aria-selected", String(tab.dataset.army === army));
    for (const file of Array.from(section.querySelectorAll<HTMLElement>(".army-file"))) file.hidden = file.dataset.army !== army;
    const keep = video.currentTime;
    video.poster = armyPoster(army);
    video.dataset.src = armyClip(army);
    video.setAttribute("aria-label", `A soldier of ${factions[army].name}, turning`);
    if (video.src || still) {
      video.src = video.dataset.src;
      // Carry on from the same angle.
      video.addEventListener(
        "loadedmetadata",
        () => {
          video.currentTime = keep;
          play();
        },
        { once: true },
      );
    }
  };
  section.querySelector(".army-tabs")!.addEventListener("click", (e) => {
    const tab = (e.target as Element).closest<HTMLElement>(".army-tab");
    if (tab) pick(tab.dataset.army as ArmyId);
  });
  section.querySelector(".army-tabs")!.addEventListener("keydown", (e) => {
    const key = (e as KeyboardEvent).key;
    if (key !== "ArrowRight" && key !== "ArrowLeft") return;
    const tabs = Array.from(section.querySelectorAll<HTMLElement>(".army-tab"));
    const at = tabs.findIndex((t) => t.getAttribute("aria-selected") === "true");
    const next = tabs[(at + (key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    next.focus();
    pick(next.dataset.army as ArmyId);
  });
  // Drag across the soldier to turn him: a full width is a full turn.
  const figure = section.querySelector<HTMLElement>(".army-turntable")!;
  figure.addEventListener("pointerdown", (e) => {
    load();
    dragging = { x: e.clientX, at: video.currentTime };
    figure.setPointerCapture(e.pointerId);
    figure.classList.add("turning");
    video.pause();
  });
  figure.addEventListener("pointermove", (e) => {
    if (!dragging || !video.duration) return;
    const turn = (e.clientX - dragging.x) / figure.clientWidth;
    video.currentTime = (((dragging.at - turn * video.duration) % video.duration) + video.duration) % video.duration;
  });
  const release = () => {
    dragging = null;
    figure.classList.remove("turning");
    play();
  };
  figure.addEventListener("pointerup", release);
  figure.addEventListener("pointercancel", release);
  if (typeof IntersectionObserver === "function")
    new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        if (visible) play();
        else video.pause();
      },
      { threshold: 0.3 },
    ).observe(figure);
  void ready.then(() => {
    built = true;
    play();
  });
}

/** The army a visitor would fight as here, for the section's first tab. */
export function armyFor(map: { id: string }, team: "blue" | "red"): ArmyId {
  const army = factionFor(map, team);
  return (armyIds as readonly string[]).includes(army) ? (army as ArmyId) : "british";
}
