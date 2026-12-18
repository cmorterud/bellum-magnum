// Builds the match analytics report from a folder of tools/match-analytics.ts
// results: one self-contained HTML page (heatmaps, flag holds, front line over
// time, lane use, kill zones) plus summary.json with the numbers behind it.
//   node tools/match-report.mjs <dir> [--html report.html] [--notes findings.html]
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const dir = process.argv[2] ?? "playtest-artifacts/match-analytics";
const htmlAt = process.argv.indexOf("--html");
const htmlFile = htmlAt >= 0 ? process.argv[htmlAt + 1] : join(dir, "report.html");
// --notes file.html: a findings section placed above the per-map sections.
const notesAt = process.argv.indexOf("--notes");
const notes = notesAt >= 0 ? readFileSync(process.argv[notesAt + 1], "utf8") : "";
const runs = readdirSync(dir)
  .filter((f) => /^[\w-]+\.\w+\.\d+\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
if (!runs.length) throw Error(`No match files in ${dir}`);

// Which army plays each side (src/armies.ts armyFor); "Blue"/"Red" elsewhere.
const SIDES = {
  trenches: { blue: "British", red: "German" },
  "spring-offensive": { blue: "British", red: "German" },
  gallipoli: { blue: "ANZAC", red: "Ottoman" },
  verdun: { blue: "French", red: "German" },
  village: { blue: "British", red: "German" },
};
const side = (map, team) => SIDES[map]?.[team] ?? (team === "blue" ? "Blue" : "Red");
const BLUE = [47, 111, 214],
  RED = [208, 74, 58];
const MAP_ORDER = ["spring-offensive", "trenches", "gallipoli"];
const MODE_NAME = { default: "Attack and defend", domination: "Domination", ctf: "Capture the flag" };

// ---------- PNG ----------
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = ~0;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return ~c >>> 0;
};
function png(w, h, rgba) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]).toString("base64");
}

// ---------- grids ----------
const sum = (grids) => grids[0].map((_, i) => grids.reduce((a, g) => a + g[i], 0));
function blur(g, cols, rows, radius = 1) {
  const out = new Array(g.length).fill(0);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      let s = 0,
        w = 0;
      for (let dr = -radius; dr <= radius; dr++)
        for (let dc = -radius; dc <= radius; dc++) {
          const rr = r + dr,
            cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
          const k = Math.exp(-(dr * dr + dc * dc) / (radius * radius + 0.5));
          s += g[rr * cols + cc] * k;
          w += k;
        }
      out[r * cols + c] = s / w;
    }
  return out;
}
const percentile = (xs, q) => {
  const s = xs.filter((v) => v > 0).sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : 1;
};

// Terrain plan in gray: height shaded, trenches dark, solid boxes darker.
function planPixels(plan, scale) {
  const w = plan.cols * scale,
    h = plan.rows * scale;
  const px = Buffer.alloc(w * h * 4);
  const hs = plan.heights;
  const lo = Math.min(...hs),
    hi = Math.max(...hs);
  const at = (c, r) => hs[Math.max(0, Math.min(plan.rows - 1, r)) * plan.cols + Math.max(0, Math.min(plan.cols - 1, c))];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = Math.floor(x / scale),
        r = Math.floor(y / scale);
      const v = at(c, r);
      const shade = (at(c - 1, r - 1) - at(c + 1, r + 1)) * 18;
      const base = 214 + ((v - lo) / Math.max(0.5, hi - lo)) * 30 - (v < -0.4 ? 60 : 0) + shade;
      const g = Math.max(90, Math.min(250, base));
      const i = (y * w + x) * 4;
      px[i] = g;
      px[i + 1] = g - 2;
      px[i + 2] = g - 8;
      px[i + 3] = 255;
    }
  return { w, h, px };
}
function paintBoxes(img, plan, grid, boxes, scale) {
  const ppm = scale / plan.cell;
  for (const [bx, bz, bw, bd] of boxes) {
    const x0 = Math.floor((bx - bw / 2 - grid.x0) * ppm),
      x1 = Math.ceil((bx + bw / 2 - grid.x0) * ppm);
    const y0 = Math.floor((bz - bd / 2 - grid.z0) * ppm),
      y1 = Math.ceil((bz + bd / 2 - grid.z0) * ppm);
    for (let y = Math.max(0, y0); y < Math.min(img.h, y1); y++)
      for (let x = Math.max(0, x0); x < Math.min(img.w, x1); x++) {
        const i = (y * img.w + x) * 4;
        img.px[i] = img.px[i + 1] = img.px[i + 2] = 120;
      }
  }
}
// Overlays a heat grid (4 m cells) on the plan with colour(i) -> [r,g,b,a 0..1].
function overlay(img, grid, scale, plan, colour) {
  const ppm = scale / plan.cell;
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      const gx = x / ppm / grid.cell,
        gy = y / ppm / grid.cell;
      const c = Math.min(grid.cols - 1, Math.floor(gx)),
        r = Math.min(grid.rows - 1, Math.floor(gy));
      const [cr, cg, cb, a] = colour(r * grid.cols + c);
      if (a <= 0) continue;
      const i = (y * img.w + x) * 4;
      img.px[i] = img.px[i] * (1 - a) + cr * a;
      img.px[i + 1] = img.px[i + 1] * (1 - a) + cg * a;
      img.px[i + 2] = img.px[i + 2] * (1 - a) + cb * a;
    }
}

// ---------- SVG helpers ----------
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function mapPanel(run, kind, grids, title, caption) {
  const { plan, grid } = run;
  const scale = Math.max(2, Math.round(420 / plan.cols));
  const img = planPixels(plan, scale);
  paintBoxes(img, plan, grid, plan.boxes, scale);
  if (kind === "presence") {
    const b = blur(grids.blue, grid.cols, grid.rows),
      r = blur(grids.red, grid.cols, grid.rows);
    const nb = percentile(b, 0.98),
      nr = percentile(r, 0.98);
    overlay(img, grid, scale, plan, (i) => {
      const vb = Math.min(1, Math.sqrt(b[i] / nb)),
        vr = Math.min(1, Math.sqrt(r[i] / nr));
      const a = Math.max(vb, vr) * 0.85;
      if (a < 0.04) return [0, 0, 0, 0];
      const t = vb + vr;
      return [(BLUE[0] * vb + RED[0] * vr) / t, (BLUE[1] * vb + RED[1] * vr) / t, (BLUE[2] * vb + RED[2] * vr) / t, a];
    });
  } else {
    const d = blur(grids.total, grid.cols, grid.rows);
    const n = percentile(d, 0.99);
    overlay(img, grid, scale, plan, (i) => {
      const v = Math.min(1, d[i] / n);
      if (v < 0.03) return [0, 0, 0, 0];
      // Sequential: light amber to deep red-brown.
      return [255 - 90 * v, 196 - 170 * v, 80 - 60 * v, 0.25 + 0.7 * v];
    });
  }
  const W = img.w,
    H = img.h,
    ppm = scale / plan.cell;
  const X = (x) => (x - grid.x0) * ppm,
    Y = (z) => (z - grid.z0) * ppm;
  const flags = run.sectors
    .map((s) => {
      const own = s.owned.blue > s.owned.red ? BLUE : RED;
      return `<g><title>${esc(s.name)} (${s.id})</title><circle cx="${X(s.x).toFixed(1)}" cy="${Y(s.z).toFixed(1)}" r="${(run.captureRadius * ppm).toFixed(1)}" fill="none" stroke="#1d1d1f" stroke-width="1.5" stroke-dasharray="3 2"/>
      <text x="${X(s.x).toFixed(1)}" y="${(Y(s.z) + 4).toFixed(1)}" text-anchor="middle" class="flag" style="--own:rgb(${own})">${esc(s.id)}</text></g>`;
    })
    .join("");
  // Attack and defend moves the spawns with each phase: number them.
  const spawnList = run.offensive?.phaseSpawns?.length
    ? run.offensive.phaseSpawns
        .flatMap((sp, i) =>
          ["blue", "red"].map((t) => ({ t, at: sp[t], label: String(i + 1), title: `${side(run.map, t)} spawn, phase ${i + 1}` })),
        )
        .filter((s, i, all) => all.findIndex((q) => q.t === s.t && q.at.x === s.at.x && q.at.z === s.at.z) === i)
    : ["blue", "red"].map((t) => ({ t, at: run.spawn[t], label: "", title: `${side(run.map, t)} spawn` }));
  const spawns = spawnList
    .map(
      (s) =>
        `<g><title>${esc(s.title)}</title><rect x="${X(s.at.x) - 6}" y="${Y(s.at.z) - 6}" width="12" height="12" rx="2" fill="rgb(${s.t === "blue" ? BLUE : RED})" stroke="#fff" stroke-width="2"/>${s.label ? `<text x="${X(s.at.x)}" y="${Y(s.at.z) + 3.5}" text-anchor="middle" class="spawn">${s.label}</text>` : ""}</g>`,
    )
    .join("");
  const ctf = run.ctf
    ? [
        ...run.ctf.pickups.map(
          (p) =>
            `<g><title>CTF pickup ${esc(p.id)} (${side(run.map, p.team)})</title><path d="M${X(p.x)} ${Y(p.z) - 7} l6 10 h-12z" fill="rgb(${p.team === "blue" ? BLUE : RED})" stroke="#fff" stroke-width="1.5"/></g>`,
        ),
        ...Object.entries(run.ctf.drops).map(
          ([t, d]) =>
            `<g><title>CTF drop (${side(run.map, t)}): ${esc(d.name)}</title><circle cx="${X(d.x)}" cy="${Y(d.z)}" r="6" fill="#fff" stroke="rgb(${t === "blue" ? BLUE : RED})" stroke-width="3"/></g>`,
        ),
      ].join("")
    : "";
  return `<figure class="panel"><figcaption><b>${esc(title)}</b><span>${esc(caption)}</span></figcaption>
  <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}"><image href="data:image/png;base64,${png(W, H, img.px)}" width="${W}" height="${H}"/>${ctf}${flags}${spawns}</svg></figure>`;
}

// Front line over time: the most advanced quarter of each side along the attack axis.
function frontChart(runs) {
  const W = 440,
    H = 200,
    L = 44,
    R = 12,
    T = 12,
    B = 28;
  const all = runs.flatMap((r) => r.timeline);
  if (!all.length) return "";
  const tmax = Math.max(...all.map((p) => p.t));
  const vals = all.flatMap((p) => [p.front.blue, p.front.red]).filter((v) => v !== null);
  const r0 = runs[0];
  const lim = ((r0.axis === "x" ? r0.plan.cols : r0.plan.rows) * r0.plan.cell) / 2;
  const vmin = Math.min(-lim, ...vals),
    vmax = Math.max(lim, ...vals);
  // Plot blue's direction upward.
  const sx = (t) => L + (t / tmax) * (W - L - R);
  const sy = (v) => T + (1 - (v * r0.blueSign - (r0.blueSign > 0 ? vmin : -vmax)) / (vmax - vmin)) * (H - T - B);
  const lines = runs
    .flatMap((run) =>
      ["blue", "red"].map((team) => {
        const pts = run.timeline
          .filter((p) => p.front[team] !== null)
          .map((p) => `${sx(p.t).toFixed(1)},${sy(p.front[team]).toFixed(1)}`)
          .join(" ");
        return `<polyline points="${pts}" fill="none" stroke="rgb(${team === "blue" ? BLUE : RED})" stroke-width="2" stroke-opacity="0.55"><title>${side(run.map, team)} front, seed ${run.seed}</title></polyline>`;
      }),
    )
    .join("");
  // Flags level with each other along the axis share one line and label.
  const rowsAt = [];
  for (const s of r0.sectors) {
    const y = sy(r0.axis === "x" ? s.x : s.z);
    const row = rowsAt.find((q) => Math.abs(q.y - y) < 9);
    if (row) row.ids.push(s.id);
    else rowsAt.push({ y, ids: [s.id] });
  }
  const flags = rowsAt
    .map(
      (q) =>
        `<g><line x1="${L}" x2="${W - R}" y1="${q.y}" y2="${q.y}" stroke="#bbb" stroke-dasharray="2 3"/><text x="${L - 6}" y="${q.y + 3}" text-anchor="end" class="tick">${esc(q.ids.join(""))}</text></g>`,
    )
    .join("");
  const ticks = [0, 0.25, 0.5, 0.75, 1]
    .map(
      (f) => `<text x="${sx(f * tmax)}" y="${H - 10}" text-anchor="middle" class="tick">${Math.round(((f * tmax) / 60) * 10) / 10}m</text>`,
    )
    .join("");
  return `<figure class="panel chart"><figcaption><b>Front line over time</b><span>Most advanced quarter of each side, one line per match. ${side(r0.map, "blue")} advance is up; dashed lines are flags.</span></figcaption>
  <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Front line over time">${flags}${lines}${ticks}</svg></figure>`;
}

// ---------- analysis ----------
const fmt = (s) => (s === null || s === undefined ? "–" : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};

// How far each side's carriers got toward their drop, 0..1: the sampled reach,
// or where dropped flags fell for files that predate carrier sampling.
function ctfReach(r) {
  const reach = { ...r.ctf.reach };
  for (const e of r.ctf.events) {
    if (e.action !== "drop" || e.x === undefined) continue;
    const team = e.team === "blue" ? "red" : "blue";
    const home = r.ctf.pickups.find((p) => p.id === e.flag),
      drop = r.ctf.drops[team];
    if (!home || !drop) continue;
    const total = Math.hypot(home.x - drop.x, home.z - drop.z);
    reach[team] = Math.max(reach[team], +(1 - Math.hypot(e.x - drop.x, e.z - drop.z) / total).toFixed(2));
  }
  for (const e of r.ctf.events) if (e.action === "capture") reach[e.team === "blue" ? "red" : "blue"] = 1;
  return reach;
}

function analyse(group) {
  const r0 = group[0];
  const wins = { blue: 0, red: 0, draw: 0 };
  for (const r of group) wins[r.winner ?? "draw"] = (wins[r.winner ?? "draw"] ?? 0) + 1;
  const deaths = group.flatMap((r) => r.deaths);
  const minutes = group.reduce((a, r) => a + r.seconds / 60, 0);
  // Longest spell with no flag changing hands, per match.
  const stalls = group.map((r) => {
    const ts = [0, ...r.sectors.flatMap((s) => s.changes.map((c) => c.t)).sort((a, b) => a - b), r.seconds];
    let best = 0,
      at = 0;
    for (let i = 1; i < ts.length; i++)
      if (ts[i] - ts[i - 1] > best) {
        best = ts[i] - ts[i - 1];
        at = ts[i - 1];
      }
    return { best, at };
  });
  const firstChange = group.map((r) => Math.min(...r.sectors.flatMap((s) => s.changes.map((c) => c.t)), Infinity)).filter(Number.isFinite);
  const flags = r0.sectors.map((s, i) => {
    const tot = group.reduce((a, r) => a + r.samples, 0) || 1;
    const blue = group.reduce((a, r) => a + r.sectors[i].owned.blue, 0) / tot;
    const red = group.reduce((a, r) => a + r.sectors[i].owned.red, 0) / tot;
    const contested = group.reduce((a, r) => a + r.sectors[i].contested, 0) / tot;
    const changes = group.reduce((a, r) => a + r.sectors[i].changes.length, 0) / group.length;
    const near = deaths.filter((d) => Math.hypot(d.x - s.x, d.z - s.z) <= 15).length / group.length;
    return {
      id: s.id,
      name: s.name,
      home: s.home,
      blue,
      red,
      none: Math.max(0, 1 - blue - red),
      contested,
      changes,
      deathsWithin15m: near,
    };
  });
  // Kill zones: deaths gathered in 12 m squares, the top five.
  const zones = new Map();
  for (const d of deaths) {
    const k = `${Math.floor(d.x / 12)},${Math.floor(d.z / 12)}`;
    zones.set(k, (zones.get(k) ?? 0) + 1);
  }
  const killZones = [...zones.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([k, n]) => {
      const [cx, cz] = k.split(",").map(Number);
      const x = cx * 12 + 6,
        z = cz * 12 + 6;
      const near = [...r0.sectors].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
      const spawnsAt = r0.offensive?.phaseSpawns?.length
        ? r0.offensive.phaseSpawns.flatMap((sp, i) => ["blue", "red"].map((t) => ({ t, at: sp[t], phase: i + 1 })))
        : ["blue", "red"].map((t) => ({ t, at: r0.spawn[t] }));
      const sp = spawnsAt.map((q) => ({ ...q, m: Math.round(Math.hypot(q.at.x - x, q.at.z - z)) })).sort((a, b) => a.m - b.m)[0];
      const byVictim = { blue: 0, red: 0 };
      for (const d of deaths) if (Math.floor(d.x / 12) === cx && Math.floor(d.z / 12) === cz) byVictim[d.team]++;
      return {
        x,
        z,
        share: n / Math.max(1, deaths.length),
        perMatch: n / group.length,
        nearest: near.id,
        nearestName: near.name,
        metres: Math.round(Math.hypot(near.x - x, near.z - z)),
        spawn: sp.m <= 25 ? { team: sp.t, phase: sp.phase ?? null, metres: sp.m } : null,
        victims: byVictim,
      };
    });
  // Lane use: soldiers standing in the middle 40% of the front axis, by lateral band.
  const g = r0.grid,
    bands = 8;
  const lane = new Array(bands).fill(0),
    laneDeaths = new Array(bands).fill(0);
  const pres = sum(group.map((r) => sum([r.heat.presence.blue, r.heat.presence.red])));
  const along = r0.axis === "x" ? g.cols : g.rows,
    across = r0.axis === "x" ? g.rows : g.cols;
  for (let r = 0; r < g.rows; r++)
    for (let c = 0; c < g.cols; c++) {
      const a = r0.axis === "x" ? c : r,
        b = r0.axis === "x" ? r : c;
      if (a < along * 0.3 || a >= along * 0.7) continue;
      lane[Math.floor((b / across) * bands)] += pres[r * g.cols + c];
    }
  const mid = (v) => {
    const lo = r0.axis === "x" ? g.x0 : g.z0,
      span = along * g.cell;
    return v >= lo + span * 0.3 && v < lo + span * 0.7;
  };
  for (const d of deaths)
    if (mid(r0.axis === "x" ? d.x : d.z)) {
      const b = r0.axis === "x" ? (d.z - g.z0) / (g.rows * g.cell) : (d.x - g.x0) / (g.cols * g.cell);
      laneDeaths[Math.max(0, Math.min(bands - 1, Math.floor(b * bands)))]++;
    }
  const laneTotal = lane.reduce((a, b) => a + b, 0) || 1;
  // Dead ground: share of the play area no soldier stood in during any match.
  const empty = pres.filter((v) => v === 0).length / pres.length;
  const kinds = {};
  for (const d of deaths) {
    const k = d.kind === "none" ? "other" : d.kind;
    kinds[k] = (kinds[k] ?? 0) + 1;
  }
  const ranges = deaths.filter((d) => d.kx !== undefined).map((d) => Math.hypot(d.x - d.kx, d.z - d.kz));
  const off = r0.offensive
    ? {
        attacker: r0.offensive.attacker,
        attackerWins: group.filter((r) => r.winner === r0.offensive.attacker).length,
        phasesTotal: r0.offensive.phasesTotal,
        phasesTaken: group.map((r) => r.offensive.phasesTaken),
        phaseTimes: r0.offensive.phaseFlags.map((flags, i) => ({ flags, times: group.map((r) => r.offensive.phaseTimes[i] ?? null) })),
      }
    : null;
  const ctf = r0.ctf
    ? {
        caps: group.map((r) => r.scores),
        takes: group.map((r) => r.ctf.takes),
        reach: group.map(ctfReach),
        pickups: group.map((r) => r.ctf.events.filter((e) => e.action === "take" || e.action === "pickup").length),
      }
    : null;
  return {
    map: r0.map,
    mapName: r0.mapName,
    mode: r0.mode,
    matches: group.length,
    seeds: group.map((r) => r.seed),
    teamSize: r0.teamSize,
    wins,
    length: {
      mean: mean(group.map((r) => r.seconds)),
      min: Math.min(...group.map((r) => r.seconds)),
      max: Math.max(...group.map((r) => r.seconds)),
    },
    deathsPerMin: deaths.length / Math.max(1, minutes),
    deathsBySide: {
      blue: deaths.filter((d) => d.team === "blue").length / group.length,
      red: deaths.filter((d) => d.team === "red").length / group.length,
    },
    killRangeMedian: median(ranges),
    firstFlagChange: median(firstChange),
    longestStall: { median: median(stalls.map((s) => s.best)), max: Math.max(...stalls.map((s) => s.best)) },
    flags,
    killZones,
    lanes: lane.map((v) => v / laneTotal),
    laneDeaths,
    deadGround: empty,
    kinds,
    offensive: off,
    ctf,
    scores: group.map((r) => r.scores),
  };
}

// ---------- page ----------
const groups = new Map();
for (const r of runs) {
  const k = `${r.map}|${r.mode}`;
  if (!groups.has(k)) groups.set(k, []);
  groups.get(k).push(r);
}
const keys = [...groups.keys()].sort((a, b) => {
  const [ma, oa] = a.split("|"),
    [mb, ob] = b.split("|");
  const ia = MAP_ORDER.indexOf(ma),
    ib = MAP_ORDER.indexOf(mb);
  return (
    (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) ||
    ma.localeCompare(mb) ||
    Object.keys(MODE_NAME).indexOf(oa) - Object.keys(MODE_NAME).indexOf(ob)
  );
});
const summary = [];
let body = "";
for (const k of keys) {
  const group = groups.get(k).sort((a, b) => a.seed - b.seed);
  const a = analyse(group);
  summary.push(a);
  const r0 = group[0];
  const B = side(a.map, "blue"),
    R = side(a.map, "red");
  const presence = { blue: sum(group.map((r) => r.heat.presence.blue)), red: sum(group.map((r) => r.heat.presence.red)) };
  const total = sum(group.flatMap((r) => [r.heat.deaths.blue, r.heat.deaths.red]));
  const winLine = a.offensive
    ? `${side(a.map, a.offensive.attacker)} attack won <b>${a.offensive.attackerWins} of ${a.matches}</b>`
    : `${B} <b>${a.wins.blue}</b> · ${R} <b>${a.wins.red}</b>${a.wins.draw ? ` · draws <b>${a.wins.draw}</b>` : ""}`;
  const tiles = [
    ["Result", winLine],
    ["Match length", `${fmt(a.length.mean)} <small>(${fmt(a.length.min)}–${fmt(a.length.max)})</small>`],
    ["Deaths a minute", a.deathsPerMin.toFixed(1)],
    ["First flag change", fmt(a.firstFlagChange)],
    ["Longest stall", `${fmt(a.longestStall.median)} <small>median, max ${fmt(a.longestStall.max)}</small>`],
    ["Median kill range", a.killRangeMedian === null ? "–" : `${a.killRangeMedian.toFixed(0)} m`],
    ["Dead ground", `${Math.round(a.deadGround * 100)}% <small>of play area never stood on</small>`],
  ]
    .map(([l, v]) => `<div class="tile"><span>${l}</span><b>${v}</b></div>`)
    .join("");
  const flagRows = a.flags
    .map(
      (f) => `<tr><th>${esc(f.id)}</th><td>${esc(f.name)}${f.home ? ` <small>(${side(a.map, f.home)} home)</small>` : ""}</td>
    <td><div class="bar" title="${B} ${Math.round(f.blue * 100)}%, ${R} ${Math.round(f.red * 100)}%, neutral ${Math.round(f.none * 100)}%"><i style="width:${f.blue * 100}%;background:rgb(${BLUE})"></i><i style="width:${f.none * 100}%;background:#d7d4cc"></i><i style="width:${f.red * 100}%;background:rgb(${RED})"></i></div></td>
    <td>${Math.round(f.blue * 100)} / ${Math.round(f.red * 100)}</td><td>${Math.round(f.contested * 100)}%</td><td>${f.changes.toFixed(1)}</td><td>${f.deathsWithin15m.toFixed(0)}</td></tr>`,
    )
    .join("");
  const phaseRows = a.offensive
    ? a.offensive.phaseTimes
        .map((p, i) => {
          const fell = p.times.filter((t) => t !== null);
          return `<tr><th>Phase ${i + 1}</th><td>${p.flags.join(" ")}</td><td>${fell.length} of ${a.matches}</td><td>${fell.length ? fmt(median(fell)) : "–"}</td></tr>`;
        })
        .join("")
    : "";
  const ctfBlock = a.ctf
    ? `<p class="note">Captures per match: ${a.ctf.caps.map((s) => `${s.blue}–${s.red}`).join(", ")}. Flag takes (blue/red): ${a.ctf.takes.map((t) => `${t.blue}/${t.red}`).join(", ")}. Farthest a carrier got toward home, 0 to 1 (blue/red): ${a.ctf.reach.map((t) => `${t.blue}/${t.red}`).join(", ")}.</p>`
    : "";
  const laneMax = Math.max(...a.lanes, 0.01);
  const lanes = `<div class="lanes">${a.lanes.map((v, i) => `<div title="Band ${i + 1}: ${Math.round(v * 100)}% of soldier-seconds, ${a.laneDeaths[i]} deaths"><i style="height:${(v / laneMax) * 100}%"></i><span>${Math.round(v * 100)}%</span></div>`).join("")}</div>`;
  const zones = a.killZones
    .map(
      (z) =>
        `<li><b>${Math.round(z.share * 100)}%</b> of deaths (${z.perMatch.toFixed(0)} a match; ${Math.round((z.victims.blue / Math.max(1, z.victims.blue + z.victims.red)) * 100)}% ${B}) in the 12 m square at (${z.x}, ${z.z}), ${z.metres} m from ${esc(z.nearest)} ${esc(z.nearestName)}${z.spawn ? `, <b>${z.spawn.metres} m from the ${side(a.map, z.spawn.team)} spawn${z.spawn.phase ? ` of phase ${z.spawn.phase}` : ""}</b>` : ""}</li>`,
    )
    .join("");
  const kinds = Object.entries(a.kinds)
    .sort((x, y) => y[1] - x[1])
    .slice(0, 6)
    .map(
      ([kk, n]) =>
        `${esc(kk)} ${Math.round(
          (n /
            Math.max(
              1,
              Object.values(a.kinds).reduce((s, v) => s + v, 0),
            )) *
            100,
        )}%`,
    )
    .join(" · ");
  body += `<section id="${a.map}-${a.mode}"><h2>${esc(a.mapName)} <span>${MODE_NAME[a.mode] ?? a.mode}</span></h2>
  <p class="meta">${a.matches} matches (seeds ${a.seeds.join(", ")}), ${a.teamSize} a side, ${B} blue vs ${R} red. Causes of death: ${kinds}.</p>
  <div class="tiles">${tiles}</div>
  <div class="panels">
    ${mapPanel(r0, "presence", presence, "Where soldiers stand", `${B} blue, ${R} red, purple where both mix. Squares are spawns, dashed rings are flags.`)}
    ${mapPanel(r0, "deaths", { total }, "Where soldiers die", "Death density across all matches, light to dark.")}
    ${frontChart(group)}
  </div>
  <div class="cols">
    <div>${a.ctf ? "<h3>Capture the flag</h3>" : `<h3>Flags</h3><table><thead><tr><th></th><th>Flag</th><th>Held (${B} · neutral · ${R})</th><th>% ${B}/${R}</th><th>Contested</th><th>Changes a match</th><th>Deaths within 15 m</th></tr></thead><tbody>${flagRows}</tbody></table>`}
    ${a.offensive ? `<h3>Attack phases</h3><table><thead><tr><th></th><th>Flags</th><th>Fell</th><th>Median time</th></tr></thead><tbody>${phaseRows}</tbody></table>` : ""}${ctfBlock}</div>
    <div><h3>Kill zones</h3><ol>${zones}</ol><h3>Lane use across no man's land</h3><p class="note">Soldier time in the middle 40% of the map, in eight bands from one flank to the other.</p>${lanes}</div>
  </div></section>`;
}
const nav = keys
  .map((k) => {
    const [m, o] = k.split("|");
    return `<a href="#${m}-${o}">${esc(groups.get(k)[0].mapName)} · ${MODE_NAME[o] ?? o}</a>`;
  })
  .join("");
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bot match analytics</title><meta name="claude:search" content="A report of many simulated all-bot matches per map and mode. It shows heatmaps of where soldiers stand and die, flag hold times, front lines over time, kill zones and win rates, to guide map balance and layout changes."><style>
:root{--ink:#1d1d1f;--muted:#6b6a66;--line:#e2dfd8;--surface:#fbfaf7}
body{margin:0;font:14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);background:var(--surface)}
header,section{max-width:1380px;margin:0 auto;padding:20px 28px}
h1{font-size:26px;margin:8px 0 4px}h2{font-size:21px;margin:8px 0 2px}h2 span{color:var(--muted);font-weight:500}h3{font-size:14px;margin:18px 0 6px}
section{border-top:1px solid var(--line)}nav{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:10px}nav a{color:var(--ink)}
.meta,.note,small,figcaption span{color:var(--muted)}.note{font-size:13px}
.tiles{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}.tile{background:#fff;border:1px solid var(--line);border-radius:8px;padding:8px 12px;min-width:120px}
.tile span{display:block;color:var(--muted);font-size:12px}.tile b{font-size:16px;font-weight:600}
.panels{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start}.panel{margin:0;background:#fff;border:1px solid var(--line);border-radius:8px;padding:10px}
.panel svg{display:block;max-width:100%;height:auto}figcaption{display:flex;flex-direction:column;margin-bottom:6px;max-width:440px}
.flag{font:700 11px system-ui;fill:#fff;paint-order:stroke;stroke:var(--own);stroke-width:4px}.tick{font:11px system-ui;fill:var(--muted)}.spawn{font:700 9px system-ui;fill:#fff}
.cols{display:grid;grid-template-columns:1.4fr 1fr;gap:28px}@media(max-width:900px){.cols{grid-template-columns:1fr}}
table{border-collapse:collapse;width:100%}td,th{padding:3px 8px 3px 0;text-align:left;border-bottom:1px solid var(--line);font-size:13px;vertical-align:middle}
.bar{display:flex;gap:2px;width:160px;height:12px}.bar i{display:block;height:100%;border-radius:2px}
.lanes{display:flex;gap:4px;height:110px;align-items:flex-end;max-width:420px}.lanes div{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center}
.lanes i{display:block;width:100%;background:#8a8579;border-radius:4px 4px 0 0}.lanes span{font-size:11px;color:var(--muted)}
ol{padding-left:18px;margin:0}li{margin:3px 0}
.notes{font-size:15px}.notes ol>li{margin:10px 0}.notes p{max-width:900px}
</style></head><body><header><h1>Bot match analytics</h1>
<p class="meta">${runs.length} all-bot matches, generated ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC by <code>tools/match-report.mjs</code>. Bots show where a layout funnels soldiers and how balanced it is; they do not show what is fun.</p><nav>${nav}</nav></header>${notes ? `<section class="notes">${notes}</section>` : ""}${body}</body></html>`;
writeFileSync(htmlFile, html);
writeFileSync(join(dir, "summary.json"), JSON.stringify(summary, null, 1));
console.log(`Report: ${htmlFile} (${(html.length / 1024).toFixed(0)} KB), summary: ${join(dir, "summary.json")}`);
