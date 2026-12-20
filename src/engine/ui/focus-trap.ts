// Keyboard focus for modal layers (the deploy sheet, the pause menu): Tab and
// Shift+Tab cycle through the layer's own controls instead of walking out into
// the page behind it (WCAG 2.1.2 / 2.4.3).

const focusable =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

type Candidate = Pick<HTMLElement, "tabIndex" | "closest" | "getClientRects"> & {
  type?: string;
  name?: string;
  checked?: boolean;
  form?: unknown;
};

const shown = (el: Candidate) => el.getClientRects().length > 0 && !el.closest("[inert],[hidden]");

/** The controls Tab stops on inside `root`, in document order. A radio group is one stop: its checked radio (or its first). */
export function tabStops<T extends HTMLElement>(root: { querySelectorAll(selector: string): ArrayLike<T> }): T[] {
  const all = Array.from(root.querySelectorAll(focusable)).filter((el) => el.tabIndex >= 0 && shown(el as Candidate));
  const groups = new Map<string, T[]>();
  for (const el of all) {
    const r = el as unknown as Candidate;
    if (r.type === "radio" && r.name) groups.set(r.name, [...(groups.get(r.name) ?? []), el]);
  }
  return all.filter((el) => {
    const r = el as unknown as Candidate;
    if (r.type !== "radio" || !r.name) return true;
    const group = groups.get(r.name)!;
    const checked = group.find((o) => (o as unknown as Candidate).checked);
    return el === (checked ?? group[0]);
  });
}

/**
 * Call from a keydown handler: on Tab, keeps focus inside `root`, wrapping from
 * the last stop to the first and back. Returns true when it moved focus itself.
 */
export function wrapTab(
  root: HTMLElement,
  event: Pick<KeyboardEvent, "key" | "shiftKey" | "preventDefault">,
  active: Element | null = document.activeElement,
): boolean {
  if (event.key !== "Tab") return false;
  const stops = tabStops<HTMLElement>(root);
  if (!stops.length) {
    event.preventDefault();
    return true;
  }
  const first = stops[0]!,
    last = stops[stops.length - 1]!;
  const inside = !!active && root.contains(active);
  const target = !inside
    ? event.shiftKey
      ? last
      : first
    : event.shiftKey && active === first
      ? last
      : !event.shiftKey && active === last
        ? first
        : null;
  if (!target) return false;
  event.preventDefault();
  target.focus({ preventScroll: false });
  return true;
}

/** Makes every sibling of `keep` under `parent` inert; returns the undo. */
export function inertOthers(parent: HTMLElement, keep: HTMLElement): () => void {
  const changed: HTMLElement[] = [];
  for (const child of Array.from(parent.children))
    if (child !== keep && child instanceof HTMLElement && !child.inert) {
      child.inert = true;
      changed.push(child);
    }
  return () => {
    for (const child of changed) child.inert = false;
  };
}
