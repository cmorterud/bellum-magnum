import { describe, expect, it } from "vitest";
import { cameFrom } from "./came-from";
import { bindInvite, friendLink } from "./friend-invite";
import { newSquadRoom } from "./coop/squads";
import { isGameVisit, squadInvite } from "./visit";

const parts = () => ({
  button: {} as HTMLButtonElement,
  field: { hidden: true, focus() {}, select() {} } as HTMLInputElement,
  said: {} as HTMLElement,
});
const press = (button: HTMLButtonElement) => (button.onclick as unknown as () => Promise<void>)();

describe("a friend's invite", () => {
  it("is counted as a friend's link, and still opens the squad's welcome", () => {
    const room = newSquadRoom(),
      { searchParams, search } = new URL(friendLink(`https://x.invalid/?coop=${room}&map=verdun&side=red`));
    expect(squadInvite(searchParams)).toBe(room);
    expect(isGameVisit(searchParams)).toBe(false);
    expect(searchParams.get("side")).toBe("red");
    expect(cameFrom(search, () => ({ getItem: () => null, setItem() {} }))).toBe("friend");
  });
  it("copies the link as it is at the click, or shows it where the browser refuses", async () => {
    const had = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    const copied: string[] = [];
    let refuse = false;
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { clipboard: { writeText: async (text: string) => (refuse ? Promise.reject(Error("no")) : void copied.push(text)) } },
    });
    try {
      const p = parts();
      let map = "verdun",
        done = 0;
      bindInvite({ ...p, link: () => `https://x.invalid/?map=${map}`, done: () => done++ });
      map = "railhead";
      await press(p.button);
      expect(copied).toEqual(["https://x.invalid/?map=railhead&from=friend"]);
      expect(p.said.textContent).toBe("Invite link copied.");
      refuse = true;
      await press(p.button);
      expect(p.field.hidden).toBe(false);
      expect(p.field.value).toContain("from=friend");
      expect(done).toBe(2);
    } finally {
      if (had) Object.defineProperty(globalThis, "navigator", had);
    }
  });
});
