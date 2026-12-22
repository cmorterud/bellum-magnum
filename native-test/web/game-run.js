// Added to the game's own page: starts the hands-off Verdun battle once it is
// ready, measures it with the game's own profiler, and sends the frames back.
(async () => {
  const seconds = Number(new URLSearchParams(location.search).get("seconds") ?? 30),
    label = "game",
    wait = async (ready, ms) => {
      const end = performance.now() + ms;
      while (!ready() && performance.now() < end) await new Promise((r) => setTimeout(r, 200));
      return ready();
    };
  try {
    if (!(await wait(() => document.querySelector("#primary")?.disabled === false, 120000))) throw Error("The game did not become ready");
    await wait(() => window.sectorProfile?.warmedUp(), 60000);
    window.sectorProfile.start();
    document.querySelector("#primary").click();
    if (!(await wait(() => window.sectorProfile.started(), 60000))) throw Error("The battle did not start");
    await new Promise((r) => setTimeout(r, seconds * 1000));
    const { columns, rows } = window.sectorProfile.stop(),
      at = (name) => columns.indexOf(name),
      play = rows.filter((r) => r[at("tick")] > 0);
    const mean = (name) => play.reduce((a, r) => a + r[at(name)], 0) / play.length;
    await fetch("/result", {
      method: "POST",
      body: JSON.stringify({
        label,
        errors: [],
        restarts: [],
        starts: play.map((r) => r[at("t")] - play[0][at("t")]),
        work: [],
        draws: mean("drawCalls"),
        triangles: mean("triangles"),
        scale: mean("renderScalePct"),
        canvas: window.sectorProfile.info().canvas,
        window: [innerWidth, innerHeight, devicePixelRatio],
      }),
    });
  } catch (e) {
    await fetch("/result", { method: "POST", body: JSON.stringify({ label, errors: [String(e)] }) });
  }
})();
