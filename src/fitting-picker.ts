// The fittings of the gun he has, under his class in the menu: what each gives
// and takes, or how many kills it still needs (src/gun-fittings.ts). It looks
// as the class choices above it do (src/loadout-picker.css).
import { hasEarned, isFitted, killsWith, pickFitting, readFittings } from "./fitting-record";
import { fittingWords, gunTypeWords } from "./fitting-words";
import { fittingsFor, gunTypeOf, type FittingId } from "./gun-fittings";
import type { WeaponStats } from "./weapon-stats";

/** Fills the box for this gun, or hides it for one that takes none. */
export function fittingsBox(box: HTMLElement, gun: Pick<WeaponStats, "role"> | undefined, disabled: boolean, changed: () => void) {
  const type = gunTypeOf(gun);
  box.hidden = !type;
  if (!type) return box.replaceChildren();
  const record = readFittings(),
    { name: gunName, many } = gunTypeWords[type],
    had = document.activeElement !== null && box.contains(document.activeElement);
  const card = (id: FittingId | "", on: boolean, open: boolean, body: string) =>
    `<label class="mastery-card${on ? " selected" : ""}${open ? "" : " locked"}"><input type="radio" name="fitting" value="${id}"${on ? " checked" : ""}${open && !disabled ? "" : " disabled"}>${body}</label>`;
  const all = fittingsFor(type);
  box.innerHTML = `<h3>${gunName} <small>Fit one thing to it. Kills with ${many} earn more</small></h3><div>${card("", !all.some(({ id }) => isFitted(record, type, id)), true, "<b>Plain</b><span>As it was issued</span>")}${all
    .map(({ id, need }) => {
      const { name, gain, cost } = fittingWords(type, id),
        kills = Math.min(need, killsWith(record, type)),
        open = hasEarned(record, type, id);
      return card(
        id,
        isFitted(record, type, id),
        open,
        `<b>${name}</b><span class="mastery-gain">${gain}</span><span class="mastery-cost">${cost}</span>${open ? "" : `<span class="mastery-deed">${need} kills · ${kills} of ${need}</span><i class="mastery-bar" style="--done:${kills / need}"></i>`}`,
      );
    })
    .join("")}</div>`;
  for (const input of Array.from(box.querySelectorAll<HTMLInputElement>("input")))
    input.addEventListener("change", () => {
      if (!input.checked) return;
      pickFitting(type, (input.value || undefined) as FittingId | undefined);
      changed();
    });
  if (had) box.querySelector<HTMLInputElement>("input:checked")?.focus({ preventScroll: true });
}
