// Where the battle HUD's passing messages stand (src/style.css, "HUD columns").
// Everything that comes and goes sits in one of a few columns that stack what
// they hold, so two messages can never be drawn over each other. A new message
// goes into one of them, never onto the screen at a place of its own.
// tools/hud-overlap.mjs brings the HUD up in the real game and checks it.
export interface HudColumns {
  /** Under the score: news and warnings, the most urgent first. Only the first two show (one on a short screen). */
  news: HTMLElement;
  /** Just under the crosshair: what your last shot did. */
  feedback: HTMLElement;
  /** Below that: what you can do here, and what is called out around you. */
  prompts: HTMLElement;
  /** Bottom middle, in place of the controls strip. */
  foot: HTMLElement;
  /** Bottom right, over the weapon card. */
  corner: HTMLElement;
}

/** The columns are part of the HUD's own markup (src/app/page-shell.ts). */
export const hudColumns = (hud: HTMLElement): HudColumns => {
  const column = (name: string) => hud.querySelector<HTMLElement>(`.hud-${name}`)!;
  return { news: column("news"), feedback: column("feedback"), prompts: column("prompts"), foot: column("foot"), corner: column("corner") };
};

export const hudLayoutRules = {
  /** A window shorter or narrower than this, in HUD pixels (after the text size), gets the compact HUD. */
  compactHeight: 640,
  compactWidth: 1160,
  /** The full list of keys leaves the screen this far into a battle; those of the moment stay. */
  keyListTicks: 45 * 30,
};

/** Whether the HUD has too little room for everything at this text size. */
export const compactHud = (width: number, height: number, scale: number) =>
  height / scale < hudLayoutRules.compactHeight || width / scale < hudLayoutRules.compactWidth;
