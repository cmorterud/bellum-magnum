// The button that saves a clip (clip-keeper.ts), on the results and the pause page.
import { countEvent, eventName } from "../analytics";
import { clipKeeper } from "./clip-keeper";
import { map } from "./page-map";

const button = (what: "best" | "last", text: string) => `<button type="button" class="secondary" data-save-clip="${what}">${text}</button>`;

/** `over`: the battle is done, so its best moment leads; paused, what just happened does. Nothing where nothing was recorded. */
export function clipHTML(over: boolean) {
  const offer = clipKeeper.offer;
  if (!offer) return "";
  const { best, last } = offer,
    seconds = best && Math.max(1, Math.round(best.within)),
    told = best ? `Your best moment: ${best.kills} kills in ${seconds} second${seconds === 1 ? "" : "s"}` : "Save the last 15 seconds";
  const buttons = best
    ? button("best", "Save that moment") + (over || !last ? "" : button("last", "Save the last 15 seconds"))
    : button("last", "Save the clip");
  return (
    `<section class="save-clip" aria-labelledby="save-clip-title"><div><h2 id="save-clip-title">${told}</h2>` +
    `<p>As a video on your own computer, to keep or share.</p></div><div class="save-clip-go">${buttons}</div>` +
    `<span data-clip-status role="status"></span></section>`
  );
}

export function bindClip(root: ParentNode = document) {
  const said = root.querySelector<HTMLElement>("[data-clip-status]"),
    buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-save-clip]")];
  for (const b of buttons)
    b.onclick = async () => {
      const what = b.dataset.saveClip as "best" | "last";
      for (const other of buttons) other.disabled = true;
      said!.textContent = "Making the video…";
      const clip = await clipKeeper.save(what);
      for (const other of buttons) other.disabled = false;
      if (!clip) {
        said!.textContent = "The video could not be made this time.";
        return;
      }
      const link = document.createElement("a"),
        url = URL.createObjectURL(clip.file);
      link.href = url;
      link.download = `bellum-magnum-${map.id}-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-")}.mp4`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      countEvent(eventName("clip", what));
      said!.textContent = `Saved to your downloads${clip.sound ? "" : ", without sound: this browser can't add it"}.`;
    };
}
