// What a basic computer (src/basic-computer.ts) hears before a battle too big
// for it, with a light one to play instead. Online battles are the size they are
// for everybody, and on a basic chip they ran at 2 to 22 frames a second; alone,
// the big maps ran at 8 to 15 (visits of 2026-12-29). Fetched only then. It
// imports nothing: what it shared with the website would be split off into files
// that every visitor pays for (1 KB), and the browser's own dialog keeps the
// focus by itself.

export interface LightOffer {
  title: string;
  text: string;
  /** The light battle's button, and which battle it is. */
  light: string;
  small: string;
  /** The button for what he asked for. */
  anyway: string;
}

/** `light` and `anyway` are the two ways on. Escape or a click beside it is neither. */
export function offerLight(words: LightOffer, light: () => void, anyway: () => void) {
  const dialog = document.createElement("dialog");
  dialog.id = "light-offer";
  dialog.setAttribute("aria-labelledby", "light-offer-title");
  dialog.innerHTML = `<h2 id="light-offer-title">${words.title}</h2>
    <p>${words.text}</p>
    <div class="hero-go"><button type="button" class="s-button deploy"><b>${words.light}</b><small>${words.small}</small></button>
    <button type="button" class="s-text">${words.anyway}</button></div>`;
  dialog.onclose = () => dialog.remove();
  dialog.onclick = (e) => {
    const button = (e.target as Element).closest("button"),
      box = dialog.getBoundingClientRect(),
      beside = e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom;
    if (!button) return void (beside && dialog.close());
    dialog.close();
    if (button.classList.contains("deploy")) light();
    else anyway();
  };
  document.getElementById("site")!.append(dialog);
  dialog.showModal();
}
