import { comicChoice, comicLook, novelLook } from "./engine/render/comic-look";
import { chosenLook } from "./look-choice";

// Which of the game's two looks this page draws: the comic, which everyone
// starts with, or the lithograph poster. The shaders are written for one of
// them, so a change shows once the page loads again. Whatever asks
// `comicLook` while it loads imports it from here, so the choice is in first.

comicChoice.on = chosenLook() === "comic";

/** The page's address without a look of its own, which would win over the player's choice. */
export function addressWithoutLook(href: string) {
  const url = new URL(href);
  url.searchParams.delete("style");
  return url.href;
}
export { comicLook, novelLook };
