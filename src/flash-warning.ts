// The warning about flashing lights, in the same words wherever somebody is about
// to play: by Play on the website, on the phone version's first page, and on the
// loading cover, which every way into a battle passes (a friend's link too).
export const flashWarning = {
  head: "Flashing lights",
  text: "This game may trigger seizures in people with photosensitive epilepsy.",
} as const;

export const flashWarningHTML = `<p class="flash-warning"><b>${flashWarning.head}:</b> ${flashWarning.text}</p>`;
