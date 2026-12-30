// The link a player sends to a friend. It carries a name of its own
// (src/came-from.ts), so the owner's health page counts who came through one
// apart from the links posted with clips.

/** What the health page calls every link a player sent to a friend. */
export const friendLinkName = "friend";

/** The same address, marked as sent by a player. */
export function friendLink(address: string | URL): string {
  const url = new URL(address);
  url.searchParams.set("from", friendLinkName);
  return url.href;
}

/** "Invite a friend": the link goes on the clipboard, or is shown picked out where the browser won't have that. */
export function bindInvite(parts: {
  button: HTMLButtonElement;
  field: HTMLInputElement;
  said: HTMLElement;
  /** Read at the click: the match may have changed since the button was drawn. */
  link: () => string;
  copied?: string;
  done?: () => void;
}) {
  const { button, field, said, link } = parts;
  button.onclick = async () => {
    field.value = friendLink(link());
    try {
      await navigator.clipboard.writeText(field.value);
      field.hidden = true;
      said.textContent = parts.copied ?? "Invite link copied.";
    } catch {
      field.hidden = false;
      field.focus();
      field.select();
      said.textContent = "Copy the selected link to share it.";
    }
    parts.done?.();
  };
}
