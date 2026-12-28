// The first time the page shows its text, panels and flag marks over a battle,
// Chrome makes what it draws them with: soft shadows, greyed flags, faded marks.
// On a Tesla T4 that held the picture for 0.2 s, just after Start (2026-12-28).
// So a sample with the same styles stands over the loading cover for a few
// frames first, too faint to see. Covered things are never painted at all.

// Only classes the HUD's own styles use (src/style.css), never its ids.
export const hudSample = `
  <span class="mode-tag offensive-tag"><span class="objective-order defend">DEFEND A · B</span><small>0 OF 9 FLAGS</small></span>
  <span class="sector flag-sector blue open active">A<div class="bar"><i style="width:60%"></i></div></span>
  <span class="sector flag-sector red open active">B<div class="bar"><i class="redbar" style="width:60%"></i></div></span>
  <span class="sector flag-sector blue locked">C<div class="bar"><i style="width:60%"></i></div></span>
  <div class="objective active defend blue" style="left:30%;top:50%;filter:opacity(.5)"><span class="verb">DEFEND</span><span class="pin">A</span><small>119m</small></div>
  <div class="objective active attack red" style="left:50%;top:50%"><span class="verb">ATTACK</span><span class="pin">B</span><small>102m</small></div>
  <div class="objective blue locked" style="left:70%;top:50%;filter:opacity(.3)">C</div>`;

// Frames it stands there: one to lay it out, and the rest for Chrome to draw it, which it does behind the page.
export const sampleFrames = 6;

/** Shows the sample over the cover, and takes it away again. `corner`: the minimap's own place, which `draw` fills. */
export async function paintHudSample(root: HTMLElement, corner?: { place: HTMLElement; draw(now: number): void }) {
  // A hidden tab gets no frames.
  if (document.hidden) return;
  const sample = document.createElement("div");
  sample.className = "hud-sample";
  sample.setAttribute("aria-hidden", "true");
  sample.innerHTML = hudSample;
  root.append(sample);
  // The real one is lent out: what it lays down here it keeps for the battle.
  const home = document.createComment("minimap"),
    wasHidden = corner?.place.hidden;
  if (corner) {
    corner.place.replaceWith(home);
    corner.place.hidden = false;
    sample.append(corner.place);
  }
  let over = false;
  try {
    // The tab may be hidden while it waits.
    const late = new Promise<void>((done) => setTimeout(done, 1000)),
      frames = (async () => {
        for (let i = 0; i < sampleFrames && !over; i++) {
          corner?.draw(performance.now());
          await new Promise((done) => requestAnimationFrame(done));
        }
      })();
    await Promise.race([frames, late]);
  } finally {
    over = true;
    if (corner) {
      corner.place.hidden = !!wasHidden;
      home.replaceWith(corner.place);
    }
    sample.remove();
  }
}
