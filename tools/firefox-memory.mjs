// What a battle asks of Firefox's memory: plays the build in dist/ in the
// installed Firefox through geckodriver, and prints about:memory's own account
// of each process, which no page can read.
//
//   node tools/firefox-memory.mjs [dist folder's project]
//   MEMORY_MAP=spring-offensive MEMORY_QUALITY=medium MEMORY_SECONDS=60 MEMORY_AHEAD=1
//   MEMORY_EVERY=250 with MEMORY_SECONDS=1900 plays battle after battle and reports every so many seconds.
//   FIREFOX=path GECKODRIVER=path; Windows' runners have both.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { gunzipSync } from "node:zlib";

const project = resolve(process.argv[2] ?? "."),
  env = process.env,
  map = env.MEMORY_MAP ?? "spring-offensive",
  quality = env.MEMORY_QUALITY ?? "medium",
  seconds = Number(env.MEMORY_SECONDS ?? 60),
  // Battles in a row, the player's soldier led by the game's own bot, with a report every so many seconds.
  every = Number(env.MEMORY_EVERY ?? 0),
  long = every > 0,
  ahead = !long && env.MEMORY_AHEAD !== "0",
  windows = process.platform === "win32",
  mb = (bytes) => Math.round(bytes / 2 ** 20),
  out = mkdtempSync(join(tmpdir(), "memory-")),
  port = 4187,
  driverPort = 4444;
const preview = spawn(
  process.execPath,
  [join(project, "node_modules/vite/bin/vite.js"), "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort", "--base", "/"],
  { cwd: project, stdio: "ignore" },
);
const driverPath =
  env.GECKODRIVER ?? (env.GECKOWEBDRIVER ? join(env.GECKOWEBDRIVER, windows ? "geckodriver.exe" : "geckodriver") : "geckodriver");
const driver = spawn(driverPath, ["--port", String(driverPort), "--allow-system-access"], { stdio: ["ignore", "ignore", "inherit"] });

// A computer short of memory: Windows then refuses the browser, all its processes together, more than so many MB.
if (env.MEMORY_MOST)
  execFileSync(
    "powershell",
    [
      "-NoProfile",
      "-Command",
      `Add-Type @"
using System; using System.Runtime.InteropServices;
public static class Jobs {
  [StructLayout(LayoutKind.Sequential)] struct Limits { public long a, b; public uint flags; public UIntPtr c, d; public uint e; public UIntPtr f; public uint g, h; public ulong i, j, k, l, m, n; public UIntPtr process, job, peakProcess, peakJob; }
  [DllImport("kernel32.dll")] static extern IntPtr CreateJobObject(IntPtr a, string name);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int kind, ref Limits limits, int size);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
  public static string Hold(IntPtr process, long bytes) {
    var job = CreateJobObject(IntPtr.Zero, null);
    var limits = new Limits { flags = 0x200, job = (UIntPtr)bytes };
    return SetInformationJobObject(job, 9, ref limits, Marshal.SizeOf(limits)) && AssignProcessToJobObject(job, process) ? "held" : "failed " + Marshal.GetLastWin32Error();
  }
}
"@
[Jobs]::Hold((Get-Process -Id ${driver.pid}).Handle, ${Number(env.MEMORY_MOST)} * 1MB)`,
    ],
    { stdio: "inherit" },
  );

async function call(method, path, body) {
  const answer = await fetch(`http://127.0.0.1:${driverPort}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const { value } = await answer.json();
  if (value?.error) throw Error(`${path}: ${value.message}`);
  return value;
}
const until = async (what, limitMs, ask) => {
  for (const by = Date.now() + limitMs; Date.now() < by; await delay(1000)) {
    const answer = await ask().catch(() => undefined);
    if (answer) return answer;
  }
  throw Error(`Waited in vain for ${what}`);
};

/** about:memory of every process: what is at least `least` MB, as a tree. */
function tell(file, least = 12) {
  const { reports } = JSON.parse(gunzipSync(readFileSync(file)));
  for (const process of new Set(reports.map((r) => r.process))) {
    const own = reports.filter((r) => r.process === process),
      other = Object.fromEntries(own.filter((r) => !r.path.startsWith("explicit/") && r.units === 0).map((r) => [r.path, r.amount])),
      sums = new Map();
    if ((other.private ?? other["resident-unique"] ?? 0) < 80 * 2 ** 20) continue;
    let heap = 0;
    for (const r of own.filter((r) => r.path.startsWith("explicit/") && r.units === 0)) {
      if (r.kind === 1) heap += r.amount;
      const parts = r.path.split("/");
      for (let n = 1; n <= Math.min(parts.length, 9); n++) {
        const path = parts.slice(0, n).join("/");
        sums.set(path, (sums.get(path) ?? 0) + r.amount);
      }
    }
    console.log(`  == ${process.replace(/\(.*?pid/, "(pid")}`);
    for (const [path, amount] of Object.entries(other))
      if (mb(amount) >= least && !/^(address-space|window-objects)/.test(path)) console.log(`     ${mb(amount)} MB ${path.slice(0, 120)}`);
    console.log(`     ${mb((other["heap-allocated"] ?? 0) - heap)} MB heap nobody claims`);
    for (const [path, amount] of [...sums].sort(([a], [b]) => (a < b ? -1 : 1)))
      if (mb(amount) >= least)
        console.log(`     ${"  ".repeat(path.split("/").length - 1)}${mb(amount)} ${path.split("/").pop().slice(0, 110)}`);
  }
}
let session;
/** Each Firefox process's private memory, and what Windows has promised in all. */
function processes() {
  if (process.platform === "linux")
    return execFileSync("sh", [
      "-c",
      "for p in $(pgrep -f firefox); do awk -v n=$(cat /proc/$p/comm | tr ' ' _) '/^Private|^SwapPss/{s+=$2} END{if(s>102400) printf \"%s %d, \", n, s/1024}' /proc/$p/smaps_rollup; done 2>/dev/null; true",
    ]).toString();
  if (!windows) return "";
  try {
    return measured();
  } catch {
    return "no memory left to ask with";
  }
}
function measured() {
  const said = execFileSync("powershell", [
    "-NoProfile",
    "-Command",
    `$p = Get-CimInstance Win32_Process -Filter "name='firefox.exe'" | Sort-Object PrivatePageCount -Descending | Select-Object -First 5 | ForEach-Object { "$(($_.CommandLine -split ' ')[-1]) $([math]::Round($_.PrivatePageCount/1MB))" }; $o = Get-CimInstance Win32_OperatingSystem; "$($p -join ', ') | promised $([math]::Round(($o.TotalVirtualMemorySize-$o.FreeVirtualMemory)/1KB)) of $([math]::Round($o.TotalVirtualMemorySize/1KB)) MB"`,
  ])
    .toString()
    .trim();
  return said;
}

/** What the page's and the graphics process's private memory is made of, by the size of its pieces: much of it is in no report of Firefox's. */
function pieces() {
  if (!windows) return;
  const said = execFileSync("powershell", [
    "-NoProfile",
    "-Command",
    `Add-Type @"
using System; using System.Collections.Generic; using System.Linq; using System.Runtime.InteropServices;
public static class Pieces {
  [StructLayout(LayoutKind.Sequential)] struct Region { public ulong at, from; public uint first, a; public ulong size; public uint state, protect, type, b; }
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, int id);
  [DllImport("kernel32.dll")] static extern IntPtr VirtualQueryEx(IntPtr process, IntPtr at, out Region region, IntPtr size);
  public static string Of(int id) {
    var process = OpenProcess(0x400, false, id);
    var held = new Dictionary<ulong, long[]>();
    Region r; ulong at = 0;
    while (VirtualQueryEx(process, (IntPtr)at, out r, (IntPtr)48) != IntPtr.Zero) {
      if (r.state == 0x1000 && r.type == 0x20000) {
        long[] h; if (!held.TryGetValue(r.from, out h)) held[r.from] = h = new long[2];
        h[0] += (long)r.size; if ((r.protect & 0xf0) != 0) h[1] += (long)r.size;
      }
      at = r.at + r.size;
    }
    var all = held.Values.ToList();
    long[] steps = { 0, 1, 2, 4, 8, 16, 32, 64, 128, 4096 };
    var text = "in all " + (all.Sum(h => h[0]) >> 20) + " MB, code " + (all.Sum(h => h[1]) >> 20) + " MB\\n";
    for (int i = 1; i < steps.Length; i++) {
      var some = all.Where(h => h[0] > steps[i - 1] << 20 && h[0] <= steps[i] << 20).ToList();
      if (some.Count > 0) text += "     " + (some.Sum(h => h[0]) >> 20) + " MB in " + some.Count + " of up to " + steps[i] + " MB\\n";
    }
    return text + "     largest " + string.Join(" ", all.OrderByDescending(h => h[0]).Take(40).Select(h => (h[0] / 1048576.0).ToString("0.0")));
  }
}
"@
Get-CimInstance Win32_Process -Filter "name='firefox.exe'" | Sort-Object PrivatePageCount -Descending | Select-Object -First 2 | ForEach-Object { "  == $(($_.CommandLine -split ' ')[-1]): $([Pieces]::Of($_.ProcessId)), threads $($_.ThreadCount)" }`,
  ]);
  console.log(said.toString());
}

try {
  await until("the preview", 60_000, async () => (await fetch(`http://127.0.0.1:${port}/`)).ok);
  await until("geckodriver", 30_000, async () => (await call("GET", "/status")).ready);
  const prefs = {
    "webgl.force-enabled": true,
    "media.autoplay.default": 0,
    "dom.max_script_run_time": 0,
    "security.sandbox.content.level": 0,
  };
  const firefoxOptions = {
    prefs,
    ...(env.FIREFOX ? { binary: env.FIREFOX } : {}),
    args: [...(process.platform === "linux" ? ["-headless"] : []), "--width=800", "--height=600"],
  };
  const made = await call("POST", "/session", { capabilities: { alwaysMatch: { "moz:firefoxOptions": firefoxOptions } } });
  session = `/session/${made.sessionId}`;
  await call("POST", `${session}/timeouts`, { script: 120_000, pageLoad: 120_000 });
  const run = (script, ...args) => call("POST", `${session}/execute/sync`, { script, args });
  let taken = 0;
  const report = async (when, tidied = false) => {
    const file = join(out, `${taken++}.json.gz`);
    await call("POST", `${session}/moz/context`, { context: "chrome" });
    await call("POST", `${session}/execute/async`, {
      script: `const [file, tidied, done] = arguments; Cc["@mozilla.org/memory-info-dumper;1"].getService(Ci.nsIMemoryInfoDumper).dumpMemoryReportsToNamedFile(file, () => done(1), null, false, tidied);`,
      args: [file, tidied],
    });
    await call("POST", `${session}/moz/context`, { context: "content" });
    console.log(`\n### ${when}`);
    tell(file);
    pieces();
  };
  const began = Date.now(),
    at = () => `${Math.round((Date.now() - began) / 1000)} s`;
  const query = new URLSearchParams({ map, quality, ...(ahead ? { ahead: "1" } : {}), ...(long ? { autoplay: "1", play: "1" } : {}) });
  console.log(`Firefox ${made.capabilities.browserVersion}, ${map}, ${quality}`);
  await call("POST", `${session}/url`, { url: `http://127.0.0.1:${port}/?${query}` });
  const click = async (css, inFrame) => {
    if (inFrame)
      await call("POST", `${session}/frame`, {
        id: await call("POST", `${session}/element`, { using: "css selector", value: "iframe.battle-ahead" }),
      });
    try {
      const element = await call("POST", `${session}/element`, { using: "css selector", value: css });
      await call("POST", `${session}/element/${Object.values(element)[0]}/click`, {});
    } finally {
      if (inFrame) await call("POST", `${session}/frame`, { id: null });
    }
  };
  if (!long) {
    await until("Play", 60_000, () =>
      run(`dispatchEvent(new PointerEvent("pointermove")); return !!document.querySelector("#hero-deploy:not([disabled])")`),
    );
    await delay(5000);
    await click("#hero-deploy");
  }
  const state = () =>
    run(`const f = document.querySelector("iframe.battle-ahead:not([inert])"), w = f ? f.contentWindow : window, d = w.document;
      const go = d.querySelector(".cover-go:not([hidden])");
      return { framed: !!f, go: !!go, ...w.__matchState?.(), errors: (w.__errors ??= (w.addEventListener("error", (e) => w.__errors.push(String(e.message))), [])) }`).catch(
      (e) => ({ failed: e.message }),
    );
  let now,
    lines = 0;
  for (const by = Date.now() + 400_000; Date.now() < by; await delay(2000)) {
    now = await state();
    if (lines++ % 5 === 0) console.log(at(), processes());
    if (now.started) break;
    if (now.go) await click(".cover-go", now.framed).catch((e) => console.log(e.message));
  }
  console.log(at(), JSON.stringify(now));
  await report(`the battle open, ${at()}`);
  // Without a graphics chip a frame takes half a second, and the battle with it. Everything but the drawing goes on at a player's speed.
  await run(`const f = document.querySelector("iframe.battle-ahead:not([inert])"), w = f ? f.contentWindow : window;
    for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced", "drawRangeElements"${long ? ', "clear", "clearBufferfv", "blitFramebuffer", "generateMipmap", "bindBufferBase", "invalidateFramebuffer", "bindFramebuffer", "texSubImage2D"' : ""}]) w.WebGL2RenderingContext.prototype[name] = () => {};`);
  let told = Date.now(),
    battles = 1,
    fought = 0,
    was = (await state()).tick;
  for (const by = Date.now() + seconds * 1000; Date.now() < by; await delay(long ? 15_000 : 3000)) {
    const at15 = await state();
    if (at15.tick > was) fought += (at15.tick - was) / 30;
    was = at15.tick;
    // On to the next battle where a player starts it: the closing page, with this battlefield picked.
    if (at15.phase === "ended") {
      await delay(5000);
      await run(`const f = document.querySelector("iframe.battle-ahead:not([inert])"), d = f ? f.contentDocument : document;
        d.querySelector('#next-battle [data-field="${map}"]')?.click(); d.querySelector("#primary").click();`);
      battles++;
      await delay(5000);
      was = (await state()).tick;
    }
    if (long && Date.now() - told > every * 1000) {
      told = Date.now();
      await report(`battle ${battles}, ${Math.round(fought)} s fought, ${at()}`);
    }
    console.log(
      at(),
      processes(),
      ((n) =>
        `tick ${n.tick} frames ${n.frames} vram ${mb(n.vram ?? 0)} errors ${[...new Set(n.errors)].join(" | ").slice(0, 300)} ${n.failed ?? ""}`)(
        await state(),
      ),
    );
  }
  now = await state();
  console.log(at(), JSON.stringify(now));
  await report(`after ${seconds} s more, ${at()}`);
  if (long) {
    await report(`the same, with everything Firefox can spare given back, ${at()}`, true);
    console.log(at(), processes());
  }
} catch (error) {
  console.log(`FAILED ${error.stack}`, processes());
  process.exitCode = 1;
} finally {
  if (session) await call("DELETE", session).catch(() => {});
  driver.kill();
  preview.kill();
}
