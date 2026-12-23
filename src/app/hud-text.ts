// Writes the HUD only where it changed. Setting even the same text replaces
// the text node, and Chrome lays out and paints that part of the page again.
export function setText(el: { textContent: string | null }, text: string) {
  if (el.textContent !== text) el.textContent = text;
}

type MarkElement = Pick<HTMLElement, "outerHTML" | "setAttribute" | "remove">;
interface MarkRoot {
  readonly children: ArrayLike<Element>;
  insertAdjacentHTML(where: "beforeend", html: string): void;
}

const place = / style="([^"]*)"/;

// Marks over the battlefield (flags, jobs, men). They move whenever the view
// turns, so a mark that only moved keeps its element and gets its new place.
export class MarkLayer {
  private shown: { body: string; at: string }[] = [];
  write(root: MarkRoot, marks: readonly string[]) {
    const wanted = marks.filter(Boolean);
    // From the end, so removing one leaves the others' numbers alone.
    for (let i = root.children.length - 1; i >= wanted.length; i--) root.children[i].remove();
    this.shown.length = Math.min(this.shown.length, wanted.length);
    wanted.forEach((mark, i) => {
      const at = place.exec(mark)?.[1] ?? "",
        body = mark.replace(place, ""),
        was = this.shown[i];
      this.shown[i] = { body, at };
      const el = root.children[i] as MarkElement | undefined;
      if (!el) root.insertAdjacentHTML("beforeend", mark);
      else if (was?.body !== body) el.outerHTML = mark;
      else if (was.at !== at) el.setAttribute("style", at);
    });
  }
}
