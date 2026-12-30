// Real Safari for the playable check and the browser unit tests, driven
// through Apple's safaridriver (W3C WebDriver) because Playwright's WebKit is
// not Safari. It offers just the page calls those tools use, shaped like
// Playwright's, so they stay one script for every browser.
//
// safaridriver ships with macOS; a runner turns it on once with
// `sudo safaridriver --enable`. WebDriver can't listen to the console, so the
// page's errors and console lines are collected in the page by a small hook
// put in after each load and read back on every call.
import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const element = "element-6066-11e4-a52e-4f735466cecf";

/** In the page: keep console lines and uncaught errors for the driver to read. */
const hook = `
if (!window.__driverLog) {
  window.__driverLog = [];
  const keep = (type, args) => {
    const text = args.map((a) => (a instanceof Error ? a.message + "\\n" + (a.stack || "") : typeof a === "object" ? (() => { try { return JSON.stringify(a); } catch { return String(a); } })() : String(a))).join(" ");
    window.__driverLog.push({ type, text: text.slice(0, 2000) });
  };
  for (const type of ["log", "info", "warn", "error"]) {
    const original = console[type].bind(console);
    console[type] = (...args) => { keep(type === "warn" ? "warning" : type, args); original(...args); };
  }
  addEventListener("error", (e) => window.__driverLog.push({ type: "pageerror", text: (e.error && e.error.message) || e.message }));
  addEventListener("unhandledrejection", (e) => window.__driverLog.push({ type: "pageerror", text: "unhandled rejection: " + ((e.reason && e.reason.message) || e.reason) }));
}`;

class SafariPage {
  constructor(browser) {
    this.browser = browser;
    this.listeners = { console: [], pageerror: [], worker: [] };
    this.mouse = { click: (x, y) => this.clickAt(x, y) };
    this.keyboard = { press: (key) => this.press(key) };
  }

  /** The page's address as of the last call (Playwright's page.url() is synchronous). */
  url() {
    return this.address ?? "";
  }

  mainFrame() {
    return this;
  }

  on(event, listener) {
    this.listeners[event]?.push(listener);
  }

  async goto(url, { timeout = 60_000 } = {}) {
    await this.browser.command("POST", "/url", { url }, timeout);
    await this.script(hook);
  }

  /** Runs `fn` in the page (sync or async) with one argument, like page.evaluate. */
  async evaluate(fn, arg) {
    const source = typeof fn === "function" ? `return (${fn})(arguments[0]);` : `return (${fn});`;
    const value = await this.browser.command("POST", "/execute/async", {
      script: `const done = arguments[arguments.length - 1];
        Promise.resolve().then(() => { ${source} }).then(
          (v) => done({ ok: v === undefined ? null : v }), (e) => done({ error: String(e && e.stack || e) }));`,
      args: [arg ?? null],
    });
    await this.drain();
    if (value?.error) throw Error(`evaluate failed in Safari: ${value.error}`);
    return value?.ok ?? undefined;
  }

  async script(source, args = []) {
    return this.browser.command("POST", "/execute/sync", { script: source, args });
  }

  /** Hands the page's collected console lines and errors to the listeners. */
  async drain() {
    this.address = await this.browser.command("GET", "/url").catch(() => this.address);
    let entries = [];
    try {
      entries = (await this.script("const l = window.__driverLog || []; window.__driverLog = []; return l;")) ?? [];
    } catch {
      return;
    }
    for (const { type, text } of entries) {
      if (type === "pageerror") for (const l of this.listeners.pageerror) l(Error(text));
      else for (const l of this.listeners.console) l({ type: () => type, text: () => text, args: () => [] });
    }
  }

  async waitForFunction(fn, _arg, { timeout = 30_000 } = {}) {
    const until = Date.now() + timeout;
    while (Date.now() < until) {
      if (await this.evaluate(fn).catch(() => false)) return;
      await delay(250);
    }
    throw Error(`Timed out after ${timeout} ms waiting for ${String(fn).slice(0, 80)}`);
  }

  async waitForSelector(selector, { timeout = 30_000 } = {}) {
    const until = Date.now() + timeout;
    while (Date.now() < until) {
      const found = await this.script("return document.querySelector(arguments[0]) !== null;", [selector]).catch(() => false);
      if (found) return;
      await delay(250);
    }
    await this.drain();
    throw Error(`Timed out after ${timeout} ms waiting for ${selector}`);
  }

  async clickElement(ref) {
    await this.browser.command("POST", `/element/${ref[element]}/click`, {});
    await this.drain();
  }

  async click(selector, { timeout = 30_000 } = {}) {
    await this.waitForSelector(selector, { timeout });
    const ref = await this.browser.command("POST", "/element", { using: "css selector", value: selector });
    await this.clickElement(ref);
  }

  /** getByRole("button", { name: /text/ }): the first shown button whose text matches. */
  getByRole(_role, { name }) {
    const find = () =>
      this.script(
        `const re = new RegExp(arguments[0], arguments[1]);
         return [...document.querySelectorAll("button")].find((b) => b.offsetParent && re.test(b.textContent || "")) || null;`,
        [name.source, name.flags],
      );
    return {
      click: async ({ timeout = 30_000 } = {}) => {
        const until = Date.now() + timeout;
        while (Date.now() < until) {
          const ref = await find().catch(() => null);
          if (ref) return this.clickElement(ref);
          await delay(250);
        }
        throw Error(`Timed out after ${timeout} ms waiting for a button named ${name}`);
      },
      isEnabled: async () => {
        const ref = await find();
        if (!ref) return false;
        return this.browser.command("GET", `/element/${ref[element]}/enabled`);
      },
    };
  }

  async bringToFront() {
    await this.browser.command("POST", "/window", { handle: await this.browser.command("GET", "/window") });
  }

  async clickAt(x, y) {
    await this.browser.command("POST", "/actions", {
      actions: [
        {
          type: "pointer",
          id: "mouse",
          parameters: { pointerType: "mouse" },
          actions: [
            { type: "pointerMove", x: Math.round(x), y: Math.round(y), origin: "viewport" },
            { type: "pointerDown", button: 0 },
            { type: "pointerUp", button: 0 },
          ],
        },
      ],
    });
    await this.browser.command("DELETE", "/actions").catch(() => {});
  }

  /** Playwright key names: "KeyK" -> "k". */
  async press(key) {
    const value = /^Key[A-Z]$/.test(key) ? key.slice(3).toLowerCase() : /^Digit\d$/.test(key) ? key.slice(5) : key;
    await this.browser.command("POST", "/actions", {
      actions: [
        {
          type: "key",
          id: "keyboard",
          actions: [
            { type: "keyDown", value },
            { type: "pause", duration: 60 },
            { type: "keyUp", value },
          ],
        },
      ],
    });
    await this.browser.command("DELETE", "/actions").catch(() => {});
  }

  async screenshot({ path }) {
    const png = await this.browser.command("GET", "/screenshot");
    await writeFile(path, Buffer.from(png, "base64"));
  }

  context() {
    throw Error("Safari has no DevTools protocol session here");
  }
}

class SafariBrowser {
  constructor(driver, endpoint, session) {
    this.driver = driver;
    this.endpoint = endpoint;
    this.session = session;
  }

  async command(method, path, body, timeout = 120_000) {
    const res = await fetch(`${this.endpoint}/session/${this.session}${path}`, {
      method,
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.value?.error)
      throw Error(`safaridriver ${method} ${path}: ${json.value?.error ?? res.status} ${json.value?.message ?? ""}`.trim());
    return json.value;
  }

  async newPage({ viewport } = {}) {
    if (viewport) {
      // The window also holds Safari's toolbar: grow it until the page itself is the asked size.
      await this.command("POST", "/window/rect", { x: 0, y: 0, width: viewport.width, height: viewport.height + 100 });
      const inner = await this.command("POST", "/execute/sync", { script: "return [innerWidth, innerHeight];", args: [] });
      const rect = await this.command("GET", "/window/rect");
      await this.command("POST", "/window/rect", {
        width: rect.width + viewport.width - inner[0],
        height: rect.height + viewport.height - inner[1],
      });
    }
    return new SafariPage(this);
  }

  async close() {
    await fetch(`${this.endpoint}/session/${this.session}`, { method: "DELETE" }).catch(() => {});
    this.driver.kill();
  }
}

/** Starts safaridriver and a Safari session; `wanted` asks for more, such as an iPhone's simulator. */
export async function launchSafari(wanted = {}) {
  const port = 4440 + Math.floor(Math.random() * 400);
  const driver = spawn("safaridriver", ["--port", String(port)], { stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  for (const s of [driver.stdout, driver.stderr]) s.on("data", (c) => (log = (log + c).slice(-2000)));
  const endpoint = `http://127.0.0.1:${port}`;
  // A Mac that has just started a simulator is slow to start anything else.
  const until = Date.now() + (wanted["safari:useSimulator"] ? 150_000 : 30_000);
  for (;;) {
    try {
      if ((await fetch(`${endpoint}/status`)).ok) break;
    } catch {
      /* starting */
    }
    if (Date.now() > until) {
      driver.kill();
      throw Error(`safaridriver never answered (is it enabled? sudo safaridriver --enable)\n${log}`);
    }
    await delay(250);
  }
  // On a busy CI machine Safari can take longer to start than safaridriver
  // waits for it ("timed out while connecting"). No page is open yet, so asking
  // again hides nothing about the game.
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${endpoint}/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ capabilities: { alwaysMatch: { browserName: "safari", ...wanted } } }),
    });
    const json = await res.json();
    if (res.ok && json.value?.sessionId) {
      const browser = new SafariBrowser(driver, endpoint, json.value.sessionId);
      // A script gets 30 s unless told otherwise, which every map's fingerprint in one call
      // (tools/browser-units.mjs) all but filled: a slow Mac failed a release on it. Now a little less than command() waits.
      await browser.command("POST", "/timeouts", { script: 110_000 });
      return browser;
    }
    const why = JSON.stringify(json.value).slice(0, 500);
    if (attempt === (wanted["safari:useSimulator"] ? 8 : 3)) {
      driver.kill();
      throw Error(`Safari would not start a session in ${attempt} tries: ${why}\n${log}`);
    }
    console.log(`Safari did not start (try ${attempt}): ${why}`);
    await delay(3000);
  }
}
