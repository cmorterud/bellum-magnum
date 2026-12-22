// A page opened in the seconds after a deploy can name a file that Cloudflare doesn't have everywhere yet. Wait for it, then load again.
(() => {
  const failed = (event) => {
    const { nodeName, src, href } = event.target;
    const tries = history.state?.bootRetry ?? 0;
    if (!/^(SCRIPT|LINK)$/.test(nodeName) || !(src || href)?.includes("/assets/") || tries > 2) return;
    removeEventListener("error", failed, true);
    const giveUp = Date.now() + 60000;
    const look = async () => {
      const files = [...document.querySelectorAll("script[src],link[rel=modulepreload],link[rel=stylesheet]")]
        .map((e) => e.src || e.href)
        .filter((url) => url.includes("/assets/"));
      const there = await Promise.all(
        files.map((url) =>
          fetch(url, { cache: "reload" }).then(
            (r) => r.ok,
            () => false,
          ),
        ),
      );
      if (there.every(Boolean)) {
        history.replaceState({ ...history.state, bootRetry: tries + 1 }, "");
        location.reload();
      } else if (Date.now() < giveUp) setTimeout(look, 2000);
    };
    setTimeout(look, 1000);
  };
  addEventListener("error", failed, true);
  // Later on, a file that fails is the game's to handle: never reload a battle.
  addEventListener("load", () => removeEventListener("error", failed, true));
})();
