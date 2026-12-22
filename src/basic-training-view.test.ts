import { describe, expect, it } from "vitest";
import type { BasicView } from "./basic-training";
import { basicCard, basicSteps, keycap, withKeys } from "./basic-training-view";
import { freshControls } from "./controls";

const view: BasicView = {
  act: 1,
  step: 2,
  steps: 5,
  line: "Squeeze, don't snatch.",
  label: "Drop three figures",
  keys: [{ key: "aim", hold: true }, { key: "reload" }],
  skippable: false,
  passed: false,
  actAge: 0,
};
describe("the Basic training prompt", () => {
  it("writes the player's own keys", () => {
    const settings = freshControls();
    settings.bindings.reload = "KeyT";
    const card = basicCard({ ...view, hint: "Press {reload}, hold {aim}." }, settings);
    expect(card).toContain("<kbd>T</kbd>");
    expect(card).toContain("Press <b>T</b>, hold <b>right mouse</b>.");
    expect(card).toContain("Squeeze, don&#39;t snatch.");
    expect(card).toContain("Right mouse button");
    expect(card).not.toContain("Enter");
    expect(basicCard({ ...view, hint: "x", skippable: true }, settings)).toContain("<b>Enter</b>");
  });
  it("says hold only where the key is held", () => {
    const settings = freshControls();
    expect(keycap({ key: "aim", hold: true }, settings)).toContain("HOLD");
    settings.toggleAim = true;
    expect(keycap({ key: "aim", hold: true }, settings)).not.toContain("HOLD");
    expect(keycap({ key: "melee" }, settings)).not.toContain("HOLD");
  });
  it("swaps the keys for a tick when the step is done, and fills the parts", () => {
    const settings = freshControls();
    const card = basicCard({ ...view, passed: true }, settings);
    expect(card).toContain("keycap done");
    expect(card).not.toContain("data-key");
    expect(basicSteps(view)).toContain("Part 2 of 7");
    expect(basicSteps(view)).toContain("width:40%");
    expect(withKeys("<{fire}>", settings)).toBe("&lt;<b>left mouse</b>&gt;");
  });
});
