// Which link brought this visit, for the owner's health page: a link posted
// with a clip ends in ?from=ig-40-soldiers. The name stays with the tab, as the
// visit's number does (src/playing-now.ts), since the address of a battle or of
// another page no longer has it. Nothing is kept once the tab closes.
const key = "bellum-magnum.came-from";
export const fromPattern = /^[a-z0-9-]{0,40}$/;

/** The link's name as it is counted: small letters, digits and dashes. */
export const linkName = (text: string | null) =>
  (text ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40)
    .replace(/^-+|-+$/g, "");

/** The address's own name first: a second link opened in the same tab. "" for a visit that came another way. */
export function cameFrom(
  search = globalThis.location?.search ?? "",
  storage: () => Pick<Storage, "getItem" | "setItem"> = () => sessionStorage,
): string {
  const here = linkName(new URLSearchParams(search).get("from"));
  try {
    if (here) storage().setItem(key, here);
    return here || linkName(storage().getItem(key));
  } catch {
    return here;
  }
}
