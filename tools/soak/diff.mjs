// node diff.mjs a.heapsnapshot b.heapsnapshot [minKB]
import { readFileSync } from "node:fs";
function load(file) {
  const buf = readFileSync(file); let s; try { s = JSON.parse(buf.toString("latin1")); } catch (e) { throw Error(file + " " + e.message); }
  const { meta } = s.snapshot, N = meta.node_fields.length, nf = Object.fromEntries(meta.node_fields.map((k, i) => [k, i])), ef = Object.fromEntries(meta.edge_fields.map((k, i) => [k, i])), M = meta.edge_fields.length;
  const nt = meta.node_types[0], et = meta.edge_types[0], { nodes, edges, strings } = s, n = nodes.length / N;
  const first = new Uint32Array(n + 1); for (let i = 0, e = 0; i < n; i++) { first[i] = e; e += nodes[i * N + nf.edge_count]; first[i + 1] = e; }
  const trie = [{ p: -1, label: "", size: 0, count: 0, kids: new Map() }], at = new Int32Array(n).fill(-1), depth = new Uint8Array(n); at[0] = 0; let q = [0];
  const classes = new Map();
  while (q.length) { const next = []; for (const i of q) { const t = at[i];
      for (let e = first[i]; e < first[i + 1]; e++) { const type = et[edges[e * M + ef.type]]; if (type === "weak") continue; const to = edges[e * M + ef.to_node] / N; if (at[to] >= 0) continue;
        const raw = edges[e * M + ef.name_or_index]; let label = type === "element" || type === "hidden" ? "[]" : strings[raw]; if (/^\d+$/.test(label)) label = "[]"; label = label.replace(/0x[0-9a-f]+/g, "").replace(/\d+ \/ part of key/,"k").replace(/^\d+ \/ /, "").replace(/^(k|.*part of key.*)\(?.*@\d+.*$/, (x) => x.replace(/@\d+/g, "@")).slice(0, 60);
        const cls = nt[nodes[to * N + nf.type]] === "object" ? ":" + strings[nodes[to * N + nf.name]].slice(0, 30) : "";
        const d = depth[i]; if (d >= 24) { at[to] = t; depth[to] = d; next.push(to); continue; }
        const key = label + (cls === ":Object" || cls === ":Array" ? "" : cls); let k = trie[t].kids.get(key); if (k === undefined) { k = trie.length; trie.push({ p: t, label: key, size: 0, count: 0, kids: new Map() }); trie[t].kids.set(key, k); }
        at[to] = k; depth[to] = d + 1; next.push(to); } } q = next; }
  for (let i = 0; i < n; i++) { const size = nodes[i * N + nf.self_size], ty = nt[nodes[i * N + nf.type]]; let nm = ty === "object" || ty === "native" ? strings[nodes[i * N + nf.name]].slice(0, 50) : "(" + ty + ")"; const c = classes.get(nm) ?? [0, 0]; c[0]++; c[1] += size; classes.set(nm, c); for (let t = at[i]; t >= 0; t = trie[t].p) { trie[t].size += size; } if (at[i] >= 0) trie[at[i]].count++; }
  return { trie, classes };
}
const A = load(process.argv[2]), B = load(process.argv[3]), min = Number(process.argv[4] ?? 300) * 1024, kb = (x) => Math.round(x / 1024);
console.log("== classes"); const rows = [...B.classes].map(([k, [c, s]]) => { const a = A.classes.get(k) ?? [0, 0]; return [k, c - a[0], s - a[1], c, s]; }).sort((a, b) => b[2] - a[2]);
for (const r of rows.slice(0, 22)) console.log(`${kb(r[2])} KB  +${r[1]} ${r[0]}  (now ${r[3]}, ${kb(r[4])} KB)`);
console.log("== paths (growth KB, now KB, +objects at the spot)");
(function walk(b, a, indent, prefix) { const kids = [...B.trie[b].kids].map(([k, i]) => { const j = a >= 0 ? A.trie[a].kids.get(k) ?? -1 : -1; return [k, i, j, B.trie[i].size - (j >= 0 ? A.trie[j].size : 0)]; }).filter((r) => r[3] >= min).sort((x, y) => y[3] - x[3]);
  for (const [k, i, j, g] of kids) { const more = [...B.trie[i].kids].map(([kk, ii]) => B.trie[ii].size - (j >= 0 && A.trie[j].kids.has(kk) ? A.trie[A.trie[j].kids.get(kk)].size : 0)).filter((x) => x >= min); const name = prefix + k;
    if (more.length === 1 && more[0] > g * 0.97) walk(i, j, indent, name + " > "); else { console.log(" ".repeat(indent) + `${kb(g)} (${kb(B.trie[i].size)}) +${B.trie[i].count - (j >= 0 ? A.trie[j].count : 0)} ${name}`); walk(i, j, indent + 1, ""); } } })(0, 0, 0, "");
