import { expect, it } from "vitest";
import { dropKeptBattles } from "./leave-memory";

it("sends one message, which has the browser drop the battles it kept for the Back button", () => {
  const sent: string[] = [];
  class Channel {
    constructor(private name: string) {}
    postMessage(text: string) {
      sent.push(`${this.name}: ${text}`);
    }
  }
  const made = Channel as unknown as typeof BroadcastChannel;
  dropKeptBattles(made);
  dropKeptBattles(made);
  expect(sent).toEqual(["bellum-magnum.battles: begins"]);
});
