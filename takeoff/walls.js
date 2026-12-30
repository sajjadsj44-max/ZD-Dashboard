/* ZD PDF Takeoff — the walls of a plan, as pure functions (no page, no project): numbers in, numbers out, so plain Node can test
   them (tools/test_takeoff_wallspaces.js). Loaded with takeoff.js's own ?v= — bump it in takeoff/index.html whenever this file changes.

   spaces()   which side of a wall is outside. The walls are barriers on a grid; what is left are the open spaces between them. A plan
              seldom closes: a corridor runs into a slit beside the stairs and so to the sheet's edge. One flood from the edge then takes
              the corridors and lobbies for the open, their walls for external ones, and a wall between two of them for a parapet.
              So two floods share the space, the widest passages first: "outside" from the sheet's edge and from the outside names
              (BALCONY, TERRACE …), "inside" from the room names (BED ROOM, CORRIDOR …). They meet in the narrow places between. */

/* the squared distance, in cells, from every open cell to the nearest barrier (Felzenszwalb and Huttenlocher, two passes) */
export function clearance(bar, W, H){
  const INF = 1e9, N = Math.max(W, H), f = new Float64Array(N), d = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1), D = new Float32Array(W * H);
  const line = n => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) { let s; for (;;) { const p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k] && k > 0) k--; else break; } if (s <= z[k]) { v[k] = q; z[k + 1] = INF; } else { k++; v[k] = q; z[k] = s; z[k + 1] = INF; } }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + f[p]; } };
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) f[y] = bar[y * W + x] ? 0 : INF; line(H); for (let y = 0; y < H; y++) D[y * W + x] = Math.min(d[y], INF); }
  for (let y = 0; y < H; y++) { const o = y * W; for (let x = 0; x < W; x++) f[x] = D[o + x]; line(W); for (let x = 0; x < W; x++) D[o + x] = d[x]; }
  return D;
}
/* bar: Uint8Array W × H, 1 = a wall; seeds: [{x, y, out, weak}] in cells -> Uint8Array: 0 a wall, 1 inside, 2 outside, 3 neither (no name in that
   space and no way out of it). edge: the grid's border is the sheet's (outside). Each cell goes to the flood that reaches it by the widest way */
export function spaces(bar, W, H, seeds, edge = true){
  const N = W * H, D = clearance(bar, W, H), st = new Uint8Array(N), CAP = 80, lv = new Uint8Array(N);   // (passages over 40 ft across are all as wide)
  for (let i = 0; i < N; i++) lv[i] = bar[i] ? 0 : Math.max(1, Math.min(CAP, Math.round(Math.sqrt(D[i]))));
  const B = Array.from({length: CAP + 1}, () => []), put = (i, s) => { st[i] = s; B[lv[i]].push(i); };
  /* a room's name is often written beside a wall, where it would start late and the open come in first by the window: it starts from the widest place uphill of it */
  const widest = i => { for (;;) { const x = i % W; let b = i; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * W + dx; if (x + dx >= 0 && x + dx < W && j >= 0 && j < N && D[j] > D[b]) b = j; } if (b === i) return i; i = b; } };
  if (edge) { for (let x = 0; x < W; x++) [x, (H - 1) * W + x].forEach(i => { if (!bar[i] && !st[i]) put(i, 2); }); for (let y = 0; y < H; y++) [y * W, y * W + W - 1].forEach(i => { if (!bar[i] && !st[i]) put(i, 2); }); }
  seeds.forEach(s => { if (s.weak) return; const x = Math.floor(s.x), y = Math.floor(s.y); if (x < 0 || y < 0 || x >= W || y >= H) return; let i = y * W + x; if (bar[i]) return; if (!s.out) i = widest(i); if (!st[i]) put(i, s.out ? 2 : 1); });
  /* widest first; within one width breadth first, so two floods in a passage of one width meet half-way */
  for (let L = CAP; L > 0;) { const q = B[L]; if (!q.length) { L--; continue; }
    let up = 0; const next = [];
    for (let h = 0; h < q.length; h++) { const i = q[h], x = i % W, s = st[i];
      const go = j => { if (bar[j] || st[j]) return; st[j] = s; const l = lv[j]; if (l === L) next.push(j); else if (l > L) { B[l].push(j); if (l > up) up = l; } else B[l].push(j); };
      if (x > 0) go(i - 1); if (x < W - 1) go(i + 1); if (i >= W) go(i - W); if (i < N - W) go(i + W); }
    B[L] = next; if (up > L) L = up; }   // (a wider place found behind a narrow one: filled first)
  /* a void or a double height is in the open only when nothing else reached it: an atrium with a lobby's name in it is inside */
  seeds.filter(s => s.weak).forEach(s => { const x = Math.floor(s.x), y = Math.floor(s.y); if (x < 0 || y < 0 || x >= W || y >= H) return; const i0 = y * W + x; if (bar[i0] || st[i0]) return;
    const q = [i0]; st[i0] = 2; for (let h = 0; h < q.length; h++) { const i = q[h], c = i % W; [c > 0 ? i - 1 : -1, c < W - 1 ? i + 1 : -1, i - W, i + W].forEach(j => { if (j >= 0 && j < N && !bar[j] && !st[j]) { st[j] = 2; q.push(j); } }); } });
  for (let i = 0; i < N; i++) if (!bar[i] && !st[i]) st[i] = 3;
  return st;
}
/* the walls as barriers: each run a wall's thickness and 0.3 ft wide, carried 1.5 ft on at both ends (corners and columns close).
   g: {W, H, px (page points a cell), X0, Y0}; runs: [{t ft, a, b}] in page points, k points a foot */
export function barriers(runs, k, g){
  const {W, H, px, X0, Y0} = g, bar = new Uint8Array(W * H);
  runs.forEach(r => { const L = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]) || 1, ux = (r.b[0] - r.a[0]) / L, uy = (r.b[1] - r.a[1]) / L, hw = (r.t * k + 0.3 * k) / 2 + 0.25 * px, e = 1.5 * k + hw;
    const ax = r.a[0] - ux * e, ay = r.a[1] - uy * e, bx = r.b[0] + ux * e, by = r.b[1] + uy * e, LL = L + 2 * e, ex = Math.abs(uy) * hw, ey = Math.abs(ux) * hw;
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - ex - X0) / px)), x1 = Math.min(W - 1, Math.floor((Math.max(ax, bx) + ex - X0) / px)), y0 = Math.max(0, Math.floor((Math.min(ay, by) - ey - Y0) / px)), y1 = Math.min(H - 1, Math.floor((Math.max(ay, by) + ey - Y0) / px));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const dx = X0 + (x + 0.5) * px - ax, dy = Y0 + (y + 0.5) * px - ay, t = dx * ux + dy * uy; if (t >= 0 && t <= LL && Math.abs(-dx * uy + dy * ux) <= hw) bar[y * W + x] = 1; } });
  return bar;
}
/* the spaces no flood reached (st 3), each on its own -> {id: Int32Array (−1: not one), info: [{n, x0, y0, x1, y1}]} */
export function lone(st, W, H){
  const N = W * H, id = new Int32Array(N).fill(-1), info = [], q = new Int32Array(N);
  for (let i0 = 0; i0 < N; i0++) { if (st[i0] !== 3 || id[i0] >= 0) continue; const k = info.length, o = {n: 0, x0: W, y0: H, x1: 0, y1: 0}; info.push(o); let top = 0; q[top++] = i0; id[i0] = k;
    while (top) { const i = q[--top], x = i % W, y = (i - x) / W; o.n++; if (x < o.x0) o.x0 = x; if (x > o.x1) o.x1 = x; if (y < o.y0) o.y0 = y; if (y > o.y1) o.y1 = y;
      if (x > 0 && st[i - 1] === 3 && id[i - 1] < 0) { id[i - 1] = k; q[top++] = i - 1; } if (x < W - 1 && st[i + 1] === 3 && id[i + 1] < 0) { id[i + 1] = k; q[top++] = i + 1; }
      if (y > 0 && st[i - W] === 3 && id[i - W] < 0) { id[i - W] = k; q[top++] = i - W; } if (y < H - 1 && st[i + W] === 3 && id[i + W] < 0) { id[i + W] = k; q[top++] = i + W; } } }
  return {id, info};
}
/* every parallel pair of lines a wall's thickness apart is offered as a wall, so one set of lines offers several: a double wall (two 4" walls with a
   gap, at a stair or a joint: lines at 0, 4, 8, 12) is three 4" walls, two 8" ones and a 12". A face belongs to one wall. At each place along a
   wall the walls kept are, the main thickness first, those whose bands do not lie in one another; but a set of walls that shares no face and
   accounts for more of them wins (the two 4" walls: four faces against three).
   runs: [{t ft, a, b}], the main thickness first; k points a foot; least: the shortest piece kept, ft -> [{…run, a, b}] */
export function oneFaceOnce(runs, k, least = 0.75){
  const D = runs.map((r, i) => { let ux = r.b[0] - r.a[0], uy = r.b[1] - r.a[1]; const L = Math.hypot(ux, uy) || 1; ux /= L; uy /= L; if (ux < -1e-6 || (Math.abs(ux) <= 1e-6 && uy < 0)) { ux = -ux; uy = -uy; } return {i, r, an: Math.atan2(uy, ux), L}; }).filter(d => d.L > 1e-6);
  /* one direction (0.6°) at a time, measured along and across its first run */
  const groups = []; D.forEach(d => { let G = groups.find(g => { const e = Math.abs(g.an - d.an); return Math.min(e, Math.PI - e) < 0.0105; }); if (!G) groups.push(G = {an: d.an, M: []}); G.M.push(d); });
  const keep = new Map();   // run index -> [[from, to] along the group]
  groups.forEach(G => { const u = [Math.cos(G.an), Math.sin(G.an)];
    const M = G.M.map(d => { const s = [d.r.a, d.r.b].map(p => p[0] * u[0] + p[1] * u[1]), o = [d.r.a, d.r.b].map(p => -p[0] * u[1] + p[1] * u[0]); return {i: d.i, t: d.r.t * k, s0: Math.min(...s), s1: Math.max(...s), o: (o[0] + o[1]) / 2}; }).sort((x, y) => x.o - y.o);
    const tMax = Math.max(...M.map(m => m.t)), nb = M.map(() => []);   // the runs beside each one: bands overlapping or touching, side by side for 0.05 ft or more
    for (let x = 0; x < M.length; x++) for (let y = x + 1; y < M.length && M[y].o - M[x].o <= tMax + 0.05 * k; y++) if (M[y].o - M[x].o <= (M[x].t + M[y].t) / 2 + 0.05 * k && Math.min(M[x].s1, M[y].s1) - Math.max(M[x].s0, M[y].s0) > 0.05 * k) { nb[x].push(y); nb[y].push(x); }
    const seen = new Set(); M.forEach((m, x0) => { if (seen.has(x0)) return; const C = [x0]; seen.add(x0); for (let h = 0; h < C.length; h++) nb[C[h]].forEach(y => { if (!seen.has(y)) { seen.add(y); C.push(y); } });
      if (C.length === 1) { keep.set(m.i, [[m.s0, m.s1]]); return; }
      const cuts = [...new Set(C.flatMap(x => [M[x].s0, M[x].s1]))].sort((a, b) => a - b);
      for (let c = 0; c + 1 < cuts.length; c++) { const a = cuts[c], b = cuts[c + 1]; if (b - a < 1e-9) continue; const on = C.filter(x => M[x].s0 <= a + 1e-9 && M[x].s1 >= b - 1e-9).sort((x, y) => M[x].i - M[y].i);
        pick(on.map(x => M[x]), k).forEach(q => { const K = keep.get(q.i) || keep.set(q.i, []).get(q.i), z = K[K.length - 1]; if (z && a - z[1] <= 0.02 * k) z[1] = b; else K.push([a, b]); }); } }); });
  const out = [];
  D.forEach(d => { const K = (keep.get(d.i) || []).filter(v => v[1] - v[0] >= Math.min(least * k, d.L - 1e-6)); if (!K.length) return; const g = groups.find(x => x.M.includes(d)), u = [Math.cos(g.an), Math.sin(g.an)], s = p => p[0] * u[0] + p[1] * u[1], sa = s(d.r.a), sb = s(d.r.b);
    K.forEach(([a, b]) => { if (a <= Math.min(sa, sb) + 0.03 * k && b >= Math.max(sa, sb) - 0.03 * k) { out.push(d.r); return; }
      const at = v => { const f = (v - sa) / ((sb - sa) || 1); return [d.r.a[0] + (d.r.b[0] - d.r.a[0]) * f, d.r.a[1] + (d.r.b[1] - d.r.a[1]) * f]; }; out.push(Object.assign({}, d.r, {a: at(a), b: at(b)})); }); });
  return out;
}
function pick(on, k){   // the walls kept of those side by side at one place, the main one first
  if (on.length < 2) return on;
  const gap = (p, q) => Math.abs(p.o - q.o) - (p.t + q.t) / 2, first = []; on.forEach(m => { if (first.every(q => gap(m, q) > -0.08 * k)) first.push(m); });
  if (on.length > 12) return first;
  const f = [], face = v => { if (!f.some(x => Math.abs(x - v) <= 0.06 * k)) f.push(v); }; first.forEach(m => { face(m.o - m.t / 2); face(m.o + m.t / 2); });
  let best = null; const go = (h, set) => { if (h === on.length) { if (set.length * 2 > f.length && (!best || set.length > best.length)) best = set; return; } if (set.every(q => gap(on[h], q) > 0.06 * k)) go(h + 1, set.concat([on[h]])); go(h + 1, set); }; go(0, []);
  return best || first;
}
/* one class a foot (null: nothing said there) -> [{c, from, to}] in feet, no stretch shorter than `least` but where the whole run is: a short one goes to
   the longer neighbour, a null to the one before it */
export function stretches(cls, least){
  const L = []; cls.forEach((c, i) => { const z = L[L.length - 1]; if (z && (c === null || z.c === c)) z.to = i + 1; else if (z && z.c === null) { z.c = c; z.to = i + 1; } else L.push({c, from: i, to: i + 1}); });
  while (L.length > 1) { let m = 0; L.forEach((z, i) => { if (z.to - z.from < L[m].to - L[m].from) m = i; }); if (L[m].to - L[m].from >= least) break;
    const p = L[m - 1], q = L[m + 1], into = !p ? q : !q ? p : p.to - p.from >= q.to - q.from ? p : q; into.from = Math.min(into.from, L[m].from); into.to = Math.max(into.to, L[m].to); L.splice(m, 1);
    for (let i = L.length - 1; i > 0; i--) if (L[i].c === L[i - 1].c) { L[i - 1].to = L[i].to; L.splice(i, 1); } }
  return L.map(z => ({c: z.c || 0, from: z.from, to: z.to}));
}
/* flights of stairs: six or more parallel lines of one length (2.5 to 12 ft), side by side at one going (8 to 14 inches) -> [[x, y]] the middle of each */
export function stairs(segs, k){
  const by = new Map(), out = [];
  segs.forEach(q => { let ux = q[2] - q[0], uy = q[3] - q[1]; const L = Math.hypot(ux, uy); if (L < 2.5 * k || L > 12 * k) return; ux /= L; uy /= L; if (ux < -1e-6 || (Math.abs(ux) <= 1e-6 && uy < 0)) { ux = -ux; uy = -uy; }
    const mx = (q[0] + q[2]) / 2, my = (q[1] + q[3]) / 2, s = mx * ux + my * uy, key = Math.round(Math.atan2(uy, ux) * 180 / Math.PI) + "," + Math.round(L / (0.25 * k)) + "," + Math.round(s / (0.5 * k)); (by.get(key) || by.set(key, []).get(key)).push([-mx * uy + my * ux, mx, my]); });
  by.forEach(M => { if (M.length < 6) return; M.sort((a, b) => a[0] - b[0]); const F = M.filter((m, i) => !i || m[0] - M[i - 1][0] > 0.05 * k); let i0 = 0;
    for (let i = 1; i <= F.length; i++) { const d = i < F.length ? F[i][0] - F[i - 1][0] : 0, d0 = i - 1 > i0 ? F[i0 + 1][0] - F[i0][0] : d; if (i < F.length && d >= 0.66 * k && d <= 1.17 * k && Math.abs(d - d0) < 0.08 * k) continue;
      if (i - i0 >= 6) { const m = F[(i0 + i - 1) >> 1]; out.push([m[1], m[2]]); } i0 = i < F.length && d >= 0.66 * k && d <= 1.17 * k ? i - 1 : i; } });
  return out;
}
/* walls with the open on both sides: a balcony's side wall goes from the building (or a column) to a free end, where the railing starts, with or without a
   short return there; a parapet is closed all round (no free end) and deeper than a pipe shaft, or long. Pieces joined end to end are judged together.
   open, solid: [{t ft, a, b, cont: a building's wall carried on in line, of any length}]; atColumn(p): the end stands at a column; reach: the longest side wall, ft -> {walls, parapets} */
export function openWalls(open, solid, k, atColumn, reach = 12){
  const len = r => Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]) / k, far = (p, r) => { const dx = r.b[0] - r.a[0], dy = r.b[1] - r.a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - r.a[0]) * dx + (p[1] - r.a[1]) * dy) / l2)); return Math.hypot(p[0] - r.a[0] - dx * t, p[1] - r.a[1] - dy * t); };
  const near = (p, r, q) => far(p, q) <= ((r.t + q.t) / 2 + 0.75) * k;
  const at = (e, r, q) => { const p = r[e], o = r[e === "a" ? "b" : "a"]; return far(p, q) <= ((r.t + q.t) / 2 + (far(p, q) <= far(o, q) ? 0.75 : 0.15)) * k; };   // this end stands at q (a short return: only its nearer end)
  const walls = [], parapets = [], seen = new Set();
  open.forEach((r0, i0) => { if (seen.has(i0)) return; const C = [i0]; seen.add(i0);
    for (let h = 0; h < C.length; h++) open.forEach((q, j) => { if (seen.has(j)) return; const r = open[C[h]]; if (near(r.a, r, q) || near(r.b, r, q) || near(q.a, q, r) || near(q.b, q, r)) { seen.add(j); C.push(j); } });
    let free = 0; C.forEach(i => ["a", "b"].forEach(e => { const r = open[i], p = r[e]; if (atColumn && atColumn(p) || solid.some(q => at(e, r, q))) return; if (!C.some(j => j !== i && at(e, r, open[j]))) free++; }));
    const u = [(open[i0].b[0] - open[i0].a[0]) / len(open[i0]) / k, (open[i0].b[1] - open[i0].a[1]) / len(open[i0]) / k], E = C.flatMap(i => [open[i].a, open[i].b]), wide = f => Math.max(...E.map(f)) - Math.min(...E.map(f));
    const shaft = C.length > 1 && Math.min(wide(p => p[0] * u[0] + p[1] * u[1]), wide(p => p[1] * u[0] - p[0] * u[1])) <= 3 * k;   // a closed box under 3 ft deep on an outside wall: pipes, not a balcony
    ((free || shaft) && C.every(i => open[i].cont || len(open[i]) <= reach) ? walls : parapets).push(...C.map(i => open[i])); });
  return {walls, parapets};
}
/* a page with no wall layer (a flat PDF, a drawing all on one layer) still has its pens: a CAD drawing is plotted with a colour and width for each layer, and the
   walls have theirs. A wall is a clean pair — two lines a wall's thickness apart, side by side for 2 ft or more, with nothing of that pen between them or within
   0.9 ft beside them (a railing, a window, a grille are three lines and more). When one pen holds half of all the clean pairs of the page or more, the walls' lines
   are that pen's and those of any pen half as clean. segs: [x0, y0, x1, y1, flags, sub, pen]; std: wall thicknesses, inches -> Set of pens, or null (none stands out) */
export function wallPens(segs, k, std){
  const P = new Map();
  segs.forEach(q => { if (q[4] & 27) return; let x = q[2] - q[0], y = q[3] - q[1]; const L = Math.hypot(x, y); if (L < k) return; x /= L; y /= L; if (x < -1e-6 || (Math.abs(x) <= 1e-6 && y < 0)) { x = -x; y = -y; }
    const an = Math.round(Math.atan2(y, x) * 360 / Math.PI), G = P.get(q[6]) || P.set(q[6], {ft: 0, clean: 0, dir: new Map()}).get(q[6]), c = Math.cos(an * Math.PI / 360), n = Math.sin(an * Math.PI / 360), s0 = q[0] * c + q[1] * n, s1 = q[2] * c + q[3] * n;
    G.ft += L / k; (G.dir.get(an) || G.dir.set(an, []).get(an)).push({o: (-(q[0] + q[2]) * n + (q[1] + q[3]) * c) / 2, a: Math.min(s0, s1), b: Math.max(s0, s1)}); });
  if (P.size < 2) return null;
  P.forEach(G => G.dir.forEach(L => { L.sort((p, q) => p.o - q.o); const n = L.length, iv = L.map(() => []), dMax = (Math.max(...std) + 0.26) / 12 * k, e = 0.04 * k;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n && L[j].o - L[i].o <= dMax; j++) { const d = (L[j].o - L[i].o) / k * 12; if (d < 3.7 || !std.some(t => Math.abs(d - t) <= 0.26)) continue;
      const a = Math.max(L[i].a, L[j].a), b = Math.min(L[i].b, L[j].b); if (b - a < 2 * k) continue; const beside = l => Math.min(b, l.b) - Math.max(a, l.a) > 0.3 * (b - a); let dirty = false;
      for (let h = i - 1; h >= 0 && !dirty && L[i].o - L[h].o <= 0.9 * k; h--) dirty = L[i].o - L[h].o > e && beside(L[h]);
      for (let h = i + 1; h < n && !dirty && L[h].o - L[j].o <= 0.9 * k; h++) dirty = h !== j && L[h].o - L[i].o > e && Math.abs(L[h].o - L[j].o) > e && beside(L[h]);
      if (!dirty) { iv[i].push([a, b]); iv[j].push([a, b]); } }
    iv.forEach(v => { v.sort((p, q) => p[0] - q[0]); let end = -Infinity; v.forEach(([a, b]) => { if (b > end) { G.clean += (b - Math.max(a, end)) / k; end = b; } }); }); }));
  const R = [...P.entries()].map(([pen, G]) => ({pen, clean: G.clean, rate: G.clean / G.ft})).sort((a, b) => b.clean - a.clean), all = R.reduce((a, r) => a + r.clean, 0), top = R[0];
  if (all < 100 || top.clean < 0.5 * all || top.rate < 0.3) return null;
  const keep = new Set(R.filter(r => r.rate >= 0.5 * top.rate).map(r => r.pen)); return keep.size < P.size ? keep : null;
}
/* every two parallel wall lines lo..hi ft apart that run beside each other for `least` ft or more, whatever the thickness: what the passes for the sheet's own
   thicknesses never try (a wall drawn 6 1/2" or 10" thick). G: [{u, n, L: [{o, t0, t1}]}], the lines by direction -> [{t ft, a, b, why: "width"}], centre lines */
export function loosePairs(G, k, lo = 0.25, hi = 0.95, least = 1.5){
  const out = [];
  const whole = L => { const M = [], B = new Map(), w = 0.03 * k; L.slice().sort((p, q) => p.t0 - q.t0).forEach(l => { const b = Math.floor(l.o / w); let m = -1; for (let i = b - 1; i <= b + 1; i++) for (const z of B.get(i) || []) if ((m < 0 || z < m) && Math.abs(M[z].o - l.o) < w && l.t0 - M[z].t1 < 0.15 * k) m = z;   // (by offset: a scan has thousands of lines to a direction)
    if (m >= 0) M[m].t1 = Math.max(M[m].t1, l.t1); else { if (!B.has(b)) B.set(b, []); B.get(b).push(M.length); M.push({o: l.o, t0: l.t0, t1: l.t1}); } }); return M; };   // a face drawn in pieces is one line
  G.forEach(g => { const L = whole(g.L).sort((p, q) => p.o - q.o), at = (o, t) => [g.u[0] * t + g.n[0] * o, g.u[1] * t + g.n[1] * o];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const d = L[j].o - L[i].o; if (d > hi * k) break; if (d < lo * k) continue;
      const t0 = Math.max(L[i].t0, L[j].t0), t1 = Math.min(L[i].t1, L[j].t1); if (t1 - t0 < least * k) continue; const o = (L[i].o + L[j].o) / 2; out.push({t: d / k, a: at(o, t0), b: at(o, t1), why: "width"}); } });
  return out;
}
/* the pairs of lines a wall's width apart that were not taken as walls, as a short list to look at: each place once (the longest there), only the part no wall taken
   already covers, `least` ft or longer, longest first. no: [{t ft, a, b, why}]; taken: [{t, a, b}] -> [{t, a, b, why, ft}] */
export function missedWalls(no, taken, k, least = 2){
  const dir = r => { let x = r.b[0] - r.a[0], y = r.b[1] - r.a[1]; const L = Math.hypot(x, y) || 1; return {x: x / L, y: y / L, L}; }, out = [];
  const T = taken.map(r => ({r, d: dir(r)}));
  const left = (r, d, S) => {   // the stretches of r (pt along it) with none of S beside it: parallel, their bands touching
    let iv = [[0, d.L]]; S.forEach(({r: q, d: e}) => { if (Math.abs(d.x * e.y - d.y * e.x) > 0.035) return; const p = v => [(v[0] - r.a[0]) * d.x + (v[1] - r.a[1]) * d.y, (v[1] - r.a[1]) * d.x - (v[0] - r.a[0]) * d.y], A = p(q.a), B = p(q.b);
      if (Math.min(Math.abs(A[1]), Math.abs(B[1])) > ((r.t + q.t) / 2 + (r.why === "width" ? 0.06 : -0.04)) * k) return;   // (two lines with a wall's own face for one of them are the space beside that wall)
      const lo = Math.min(A[0], B[0]) - 0.1 * k, hi = Math.max(A[0], B[0]) + 0.1 * k; iv = iv.flatMap(([a, b]) => hi <= a || lo >= b ? [[a, b]] : [[a, Math.min(b, lo)], [Math.max(a, hi), b]].filter(z => z[1] - z[0] > 1e-6)); }); return iv; };
  no.map(r => ({r, d: dir(r)})).sort((p, q) => (p.r.why === "width") - (q.r.why === "width") || q.d.L - p.d.L).forEach(({r, d}) => left(r, d, T).forEach(([a, b]) => { if (b - a < least * k) return; const at = v => [r.a[0] + d.x * v, r.a[1] + d.y * v], m = {t: r.t, a: at(a), b: at(b), why: r.why, ft: (b - a) / k}; out.push(m); T.push({r: m, d: dir(m)}); }));
  return out.sort((p, q) => q.ft - p.ft);
}
/* lintels: one over every opening a wall runs through. Length = the opening's width + its bearing on both sides (1.5 ft each unless typed); width = the
   wall; depth by the length: 0.75 ft up to 4 ft long, 1.00 up to 8, 1.25 up to 15, over that to be given (0). ops: [{mark, w, t, nos}] -> rows [{mark, w, t, nos, L, D, cft}],
   openings of one mark, width and wall together, the thickest wall and widest opening first */
export const lintelDepth = L => L <= 4 ? 0.75 : L <= 8 ? 1 : L <= 15 ? 1.25 : 0;
export function lintelRows(ops, bearing = 1.5){
  const M = new Map(), r2 = v => Math.round(v * 100) / 100;
  ops.forEach(o => { if (!(o.w > 0) || !(o.t > 0)) return; const w = r2(o.w), t = r2(o.t), key = (o.mark || "") + "|" + w + "|" + t, m = M.get(key) || {mark: o.mark || "", w, t, nos: 0, of: []}; m.nos += o.nos > 0 ? o.nos : 1; if (o.id) m.of.push(o.id); M.set(key, m); });
  return [...M.values()].map(m => { const L = r2(m.w + 2 * bearing), D = lintelDepth(L); return Object.assign(m, {L, D, cft: Math.round(m.nos * L * m.t * D * 1000) / 1000}); }).sort((a, b) => b.t - a.t || b.w - a.w || (a.mark < b.mark ? -1 : 1));
}
/* the pen of the hatch in a box, or null: three lines or more at a slant to its sides, or eight specks (under 0.12 ft: concrete's dots and stones).
   Lines square to the sides are something else: the inner face of a duct's own walls, a cupboard. lines: [[x0, y0, x1, y1, , , pen]] inside P */
export function hatchPen(lines, P, k){
  const far = P.map((p, i) => { const q = P[(i + 1) % P.length]; return [Math.hypot(q[0] - p[0], q[1] - p[1]), Math.atan2(q[1] - p[1], q[0] - p[0])]; }).sort((a, b) => b[0] - a[0])[0][1], sl = [], sp = [], q = Math.PI / 2;
  lines.forEach(s => { const l = Math.hypot(s[2] - s[0], s[3] - s[1]) / k; if (l < 0.12) { sp.push(s[6]); return; } const a = (((Math.atan2(s[3] - s[1], s[2] - s[0]) - far) % q) + q) % q; if (a > 0.1 && a < q - 0.1) sl.push(s[6]); });
  const L = sl.length >= 3 ? sl : sp.length >= 8 ? sp : null; if (!L) return null; const n = new Map(); L.forEach(x => n.set(x, (n.get(x) || 0) + 1)); return [...n].sort((a, b) => b[1] - a[1])[0][0];
}
/* the concrete a wall stops at. boxes: closed outlines [{P, mn, mx (sides), how: "solid" | "hatched" | "outline", look, lay: true on a column / RCC layer}].
   A masonry wall may be filled or hatched too, so a fill or a hatch is concrete only when it is the columns' own: at least `least` boxes of a column's
   shape (11" or more, no longer than 4 times that) carry it. An empty outline is concrete when it has that shape itself (cutAt then asks that it be
   wider than the wall: a short wall closed at both ends is a box as well) */
export function concrete(boxes, k, least = 3){
  const col = b => b.mn >= 11 / 12 * k && b.mx <= 4 * b.mn, n = new Map();
  boxes.forEach(b => { if (b.look && col(b)) n.set(b.look, (n.get(b.look) || 0) + 1); });
  return boxes.filter(b => b.lay || (b.look ? n.get(b.look) >= least : col(b))).map(b => { const xs = b.P.map(p => p[0]), ys = b.P.map(p => p[1]); return Object.assign({}, b, {x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys)}); });
}
/* the pieces of a run (its centre line a → b, t ft thick) outside the concrete it is drawn through -> [{a, b}], those of `least` ft and more;
   the run itself, untouched, when it meets none */
export function cutAt(r, conc, k, least = 0.5){
  const dx = r.b[0] - r.a[0], dy = r.b[1] - r.a[1], L = Math.hypot(dx, dy); if (!(L > 0)) return [];
  const x0 = Math.min(r.a[0], r.b[0]), x1 = Math.max(r.a[0], r.b[0]), y0 = Math.min(r.a[1], r.b[1]), y1 = Math.max(r.a[1], r.b[1]), iv = [];
  conc.forEach(c => { if (c.x1 < x0 || c.x0 > x1 || c.y1 < y0 || c.y0 > y1) return;
    if (c.how === "outline" && !c.lay) { const o = c.P.map(p => ((p[1] - r.a[1]) * dx - (p[0] - r.a[0]) * dy) / L); if (Math.max(...o) - Math.min(...o) < (r.t + 0.15) * k) return; }
    const T = []; c.P.forEach((p, i) => { const q = c.P[(i + 1) % c.P.length], s1 = (p[1] - r.a[1]) * dx - (p[0] - r.a[0]) * dy, s2 = (q[1] - r.a[1]) * dx - (q[0] - r.a[0]) * dy; if ((s1 > 0) === (s2 > 0)) return;
      const f = s1 / (s1 - s2), x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f; T.push(((x - r.a[0]) * dx + (y - r.a[1]) * dy) / (L * L)); });
    T.sort((a, b) => a - b); for (let i = 0; i + 1 < T.length; i += 2) if (T[i + 1] > 0 && T[i] < 1) iv.push([Math.max(0, T[i]), Math.min(1, T[i + 1])]); });
  if (!iv.length) return [{a: r.a, b: r.b}];
  iv.sort((a, b) => a[0] - b[0]); const at = f => [r.a[0] + dx * f, r.a[1] + dy * f], out = []; let u = 0;
  iv.concat([[1, 1]]).forEach(([a, b]) => { if ((a - u) * L >= least * k) out.push({a: at(u), b: at(a)}); u = Math.max(u, b); });
  return out;
}
/* the same for walls joined end to end (pts, closed: the last joined to the first): the lines left between the concrete -> [{pts, closed}].
   All of it in concrete (an RCC wall picked on purpose): the line as it is */
export function cutChain(pts, closed, t, conc, k){
  const n = closed ? pts.length : pts.length - 1, same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6 * k, out = []; let cut = false;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], P = cutAt({t, a, b}, conc, k); if (P.length !== 1 || !same(P[0].a, a) || !same(P[0].b, b)) cut = true;
    P.forEach(p => { const l = out[out.length - 1]; if (l && same(l[l.length - 1], p.a) && same(p.a, a)) l.push(p.b); else out.push([p.a, p.b]); }); }
  if (!cut || !out.length) return [{pts, closed: !!closed}];
  if (closed && out.length > 1 && same(out[0][0], pts[0]) && same(out[out.length - 1][out[out.length - 1].length - 1], pts[0])) { const l = out.pop(); out[0] = l.concat(out[0].slice(1)); }
  return out.map(p => ({pts: p, closed: false}));
}
/* one wall picked by a click. runAt: the run whose band (t ft wide, a little more) holds p and which p stands beside, the nearest -> its index, or -1.
   connected: that run and the walls joined to it end to end, round every corner (the straightest way where several start), both ways; it stops where an end
   meets the side of another wall. The corners are where the centre lines cross -> {pts, closed, of: [index]} */
export function runAt(runs, p, t, k){
  let best = -1, bd = Infinity;
  runs.forEach((r, i) => { const L = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]); if (!(L > 0)) return; const u = [(r.b[0] - r.a[0]) / L, (r.b[1] - r.a[1]) / L], s = (p[0] - r.a[0]) * u[0] + (p[1] - r.a[1]) * u[1], d = Math.abs((p[1] - r.a[1]) * u[0] - (p[0] - r.a[0]) * u[1]);
    if (s < -(t / 2 + 0.1) * k || s > L + (t / 2 + 0.1) * k || d > (t / 2 + 0.15) * k) return; const e = d + Math.max(0, -s, s - L); if (e < bd) { bd = e; best = i; } });
  return best;
}
export function connected(runs, i0, t, k){
  const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), un = (a, b) => { const l = D(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, used = new Set([i0]), reach = (t + 0.3) * k;
  const cross = (a, u, b, v) => { const det = u[0] * v[1] - u[1] * v[0]; if (Math.abs(det) < 0.05) return null; const s = ((b[0] - a[0]) * v[1] - (b[1] - a[1]) * v[0]) / det; return [a[0] + u[0] * s, a[1] + u[1] * s]; };
  let closed = false;
  const walk = (from, end) => { const pts = [end]; let a = from, b = end;   // on from the end b of the leg a → b
    for (let n = 0; n < 2000; n++) { const u = un(a, b); let best = null;
      runs.forEach((q, i) => { if (used.has(i) && i !== i0) return; [["a", "b"], ["b", "a"]].forEach(([e, f]) => { if (i === i0 && (n === 0 || D(q[e], first) > 1e-6)) return; if (D(q[e], b) > reach) return; const v = un(q[e], q[f]), c = u[0] * v[0] + u[1] * v[1]; if (c < -0.95) return; if (!best || c > best.c) best = {i, e, f, c, v}; }); });
      if (!best) break; const q = runs[best.i], x = cross(a, u, q[best.e], best.v) || q[best.e]; pts[pts.length - 1] = x; if (best.i === i0) { closed = true; return {pts, x}; } used.add(best.i); pts.push(q[best.f]); a = x; b = q[best.f]; }
    return {pts}; };
  const r = runs[i0]; let first = r.a; const fw = walk(r.a, r.b); if (closed) return {pts: [fw.x].concat(fw.pts.slice(0, -1)), closed: true, of: [...used]};
  first = [NaN, NaN]; const bw = walk(r.b, r.a); return {pts: bw.pts.slice().reverse().concat(fw.pts), closed: false, of: [...used]};
}
/* what the drawing says its walls are made of. masonrySaid: the written lines (legend, notes) that call a wall brick or block, with the thickness in the
   same line -> [{mat: "brick" | "block", t_in: inches or 0, s, l: the line}]. Paving, ballast, facing tiles and "BLOCK A" are not walls */
export function masonrySaid(lines){
  const brick = /\bbricks?\s*-?\s*(work|walls?|masonry|partitions?)\b|["”']\s*(thk\.?|thick)?\s*(burnt\s+(clay\s+)?|clay\s+|first\s+class\s+|1st\s+class\s+)?bricks?\b(?!\s*(ballast|sol+ing|pav\w*|tiles?|flat|on\s+(edge|end)|floor\w*|facing|cladding|bats?))/i;
  const block = /\bblock\s*-?\s*(work|walls?|masonry|partitions?)\b|\b(solid|hollow|concrete|conc\.?|cement|c\.?c\.?|aac|cellular|light\s*-?\s*weight)\s+(concrete\s+|cement\s+)?blocks?\b(?!\s*(pav\w*|floor\w*|tiles?))|["”']\s*(thk\.?|thick)?\s*blocks?\b(?!\s*(pav\w*|floor\w*|tiles?|[a-z0-9]\b))/i;
  return lines.flatMap(l => { const s = String(l.s || ""), a = brick.test(s), b = block.test(s), two = /\bbricks?\b/i.test(s) && /\bblocks?\b(?!\s*-?\s*[a-z0-9]\b)/i.test(s); return a === b || two ? [] : [{mat: a ? "brick" : "block", t_in: inchesSaid(s), s: s.trim(), l}]; });
}
export function inchesSaid(s){   // the first wall thickness written in a line: 9", 4½", 4 1/2", 4.5 inch, 230 mm -> inches, 0 when none (3" to 18")
  for (const m of String(s).matchAll(/(\d+(?:\.\d+)?)(?:\s*(½|¼|¾)|[\s-]+([13])\/([24]))?\s*(?:("|”|''|in\b|inch(?:es)?\b)|(mm)\b)/gi)) { const v = (+m[1] + (m[2] ? {"½": 0.5, "¼": 0.25, "¾": 0.75}[m[2]] : m[3] ? +m[3] / +m[4] : 0)) / (m[6] ? 25.4 : 1); if (v >= 3 && v <= 18) return Math.round(v * 4) / 4; }
  return 0;
}
/* said: masonrySaid, each with the look of the swatch beside it ("" an empty box, not given when there is no swatch); drawn: [[inches, ft]] of the walls -> {mat, why, s, of(t ft, look)}.
   why "said": one material named, or two told apart by their thickness or their swatch; "drawn": nothing said, but the walls are drawn at brick sizes
   (4½", 9", 13½") or at block sizes (4", 6", 8") for 80 % of their length: to be checked; "": not known, to be asked */
export function masonryOf(said, drawn){
  const mats = [...new Set(said.map(x => x.mat))], one = m => ({mat: m, of: () => m});
  if (mats.length === 1) return Object.assign(one(mats[0]), {why: "said", s: said[0].s});
  if (mats.length === 2) { const only = (key, L) => { const M = new Map(); L.forEach(x => { const v = key(x); if (v) M.set(v, M.has(v) && M.get(v) !== x.mat ? null : x.mat); }); return M; }, L = only(x => x.look == null ? null : x.look || "empty", said), T = only(x => x.t_in, said);
    const n = m => said.filter(x => x.mat === m).length, more = n("brick") > n("block") ? "brick" : "block", okL = new Set([...L.values()].filter(Boolean)).size === 2, okT = new Set([...T.values()].filter(Boolean)).size === 2;
    if (okL || okT) return {mat: "both", why: "said", s: said.filter((x, i) => said.findIndex(y => y.mat === x.mat) === i).map(x => x.s).join(" / "), of: (t, look) => { if (okL && look != null && L.get(look || "empty")) return L.get(look || "empty"); if (okT) { const c = [...T].filter(([v, m]) => m && Math.abs(v - t * 12) <= 0.5).sort((a, b) => Math.abs(a[0] - t * 12) - Math.abs(b[0] - t * 12))[0]; if (c) return c[1]; } return more; }};
    return Object.assign(one(more), {why: "", s: "both brick and block are named"}); }
  const near = L => drawn.reduce((a, [v, ft]) => a + (L.some(x => Math.abs(x - v) <= 0.2) ? ft : 0), 0), br = near([4.5, 9, 13.5]), bl = near([4, 6, 8]), all = drawn.reduce((a, d) => a + d[1], 0);
  return Object.assign(one(br > bl ? "brick" : "block"), {why: all > 0 && Math.max(br, bl) >= 0.8 * all ? "drawn" : "", s: ""});
}
/* the look of a box: the pen of its fill ("s…") or of its hatch ("h…"), "" when it is empty. lines: those in it, P: its corners */
export function lookOf(lines, P, k){ const f = lines.find(s => s[4] & 4); if (f) return "s" + f[6]; const h = hatchPen(lines, P, k); return h == null ? "" : "h" + h; }
/* the wall thicknesses of a scan. Its lines are known to a pixel, an inch or so on the plan, so one thickness is spread over many quarter-inch bins and none of
   them stands out: the bins within `half` of each other are added up, and a thickness is a place well above the ordinary (furniture gives every spacing alike).
   H: Map quarter inches -> ft of pairs -> [thickness, quarter inches (the middle of the peak), strongest first] */
export function scanPeaks(H, half = 3){
  const lo = 14, hi = 96, h = b => H.get(b) || 0, tot = [...H.values()].reduce((a, v) => a + v, 0), W = []; for (let b = lo; b <= hi; b++) { let s = 0; for (let i = -half; i <= half; i++) s += h(b + i); W.push(s); }
  const base = W.slice().sort((a, b) => a - b)[W.length >> 1], out = [], gone = new Set();
  for (;;) { let m = -1; W.forEach((v, i) => { if (!gone.has(i) && (m < 0 || v > W[m])) m = i; }); if (m < 0 || W[m] < Math.max(1.6 * base, 0.04 * tot, 6)) return out;
    let c = 0; for (let i = -half; i <= half; i++) c += (m + lo + i) * h(m + lo + i); out.push({b: c / W[m], len: W[m]}); for (let i = -2 * half; i <= 2 * half; i++) gone.add(m + i); }
}
/* on a scan nothing tells a wall's lines from a cupboard's (no layers, no pens): the pieces that are most likely furniture. A piece under 10 ft standing along
   a longer wall, within 2.5 ft of it, and not joined to a wall at both ends; and one under 3 ft joined to nothing -> Set of indexes. runs: [{a, b, t}] */
export function looseOnScan(runs, k){
  const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), U = runs.map(r => { const l = D(r.a, r.b) || 1; return [(r.b[0] - r.a[0]) / l, (r.b[1] - r.a[1]) / l, l / k]; }), out = new Set(), C = 12 * k, grid = new Map();
  runs.forEach((r, i) => { for (let x = Math.floor((Math.min(r.a[0], r.b[0]) - 3 * k) / C); x <= Math.floor((Math.max(r.a[0], r.b[0]) + 3 * k) / C); x++) for (let y = Math.floor((Math.min(r.a[1], r.b[1]) - 3 * k) / C); y <= Math.floor((Math.max(r.a[1], r.b[1]) + 3 * k) / C); y++) { const g = x + "," + y; let L = grid.get(g); if (!L) grid.set(g, L = []); L.push(i); } });
  const at = p => grid.get(Math.floor(p[0] / C) + "," + Math.floor(p[1] / C)) || [], sin = (i, j) => Math.abs(U[i][0] * U[j][1] - U[i][1] * U[j][0]);
  const seg = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l)) : 0; return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y); };
  runs.forEach((r, i) => { if (U[i][2] >= 10) return;
    const joined = [r.a, r.b].filter(e => at(e).some(j => { if (j === i || U[j][2] < 1) return false; const q = runs[j], turn = sin(i, j) > 0.4; return (turn || Math.abs(q.t - r.t) < 0.05) && seg(e, q.a, q.b) <= ((turn ? (r.t + q.t) / 2 : 0) + 0.35) * k; })).length;
    if (joined === 2) return; if (joined === 0 && U[i][2] < 3) { out.add(i); return; }
    const m = [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2]; if ([r.a, m, r.b].some(p => at(p).some(j => { if (j === i || U[j][2] <= 1.3 * U[i][2] || sin(i, j) >= 0.05) return false; const q = runs[j], u = U[j], off = Math.abs((m[1] - q.a[1]) * u[0] - (m[0] - q.a[0]) * u[1]) / k; if (off < 0.35 || off > 2.5) return false;
      const s = [r.a, r.b].map(z => ((z[0] - q.a[0]) * u[0] + (z[1] - q.a[1]) * u[1]) / k).sort((x, y) => x - y); return Math.min(s[1], u[2]) - Math.max(s[0], 0) >= 0.5 * U[i][2]; }))) out.add(i); });
  return out;
}
/* a pergola (a trellis, a row of roof beams over a terrace): each member is two lines a few inches apart, as a thin wall is. Told by its pattern: a rail crossed right
   through, 0.4 ft or more on both sides, by five or more members standing square to it at one spacing of 1 to 5 ft, or by four at any spacing up to 5 ft that all run through the same three rails (a lattice); walls end against a wall and rooms are wider.
   Then every member that crosses two of those, or a rail so found, and a rail near the members' ends (four crossed, 0.1 ft past it: into a wall they only run up to its face). A rail comes in pieces, one from member to member: they are put together first
   -> Set of indexes. runs: [{a, b, t}] */
export function pergolas(all, k){
  const N = all.length, up = all.map((_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, D = all.map(r => { const x = r.b[0] - r.a[0], y = r.b[1] - r.a[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; });
  const C = 2 * k, grid = new Map(); all.forEach((r, i) => [r.a, r.b].forEach(p => { const g = Math.floor(p[0] / C) + "," + Math.floor(p[1] / C); let L = grid.get(g); if (!L) grid.set(g, L = []); L.push([i, p]); }));
  all.forEach((r, i) => [r.a, r.b].forEach(p => { const X = Math.floor(p[0] / C), Y = Math.floor(p[1] / C); for (let x = X - 1; x <= X + 1; x++) for (let y = Y - 1; y <= Y + 1; y++) (grid.get(x + "," + y) || []).forEach(([j, q]) => { if (j <= i || Math.abs(all[j].t - r.t) > 0.05 || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.9 * k || Math.abs(D[i][0] * D[j][1] - D[i][1] * D[j][0]) > 0.03) return;
    const m = [(all[j].a[0] + all[j].b[0]) / 2, (all[j].a[1] + all[j].b[1]) / 2]; if (Math.abs((m[0] - p[0]) * D[i][1] - (m[1] - p[1]) * D[i][0]) < 0.15 * k) up[top(j)] = top(i); }); }));
  const by = new Map(); for (let i = 0; i < N; i++) { const h = top(i); if (!by.has(h)) by.set(h, []); by.get(h).push(i); }
  const of = [...by.values()], runs = of.map(L => { const r = all[L[0]], u = D[L[0]]; let lo = Infinity, hi = -Infinity; L.forEach(i => [all[i].a, all[i].b].forEach(p => { const s = (p[0] - r.a[0]) * u[0] + (p[1] - r.a[1]) * u[1]; lo = Math.min(lo, s); hi = Math.max(hi, s); })); return {t: r.t, a: [r.a[0] + u[0] * lo, r.a[1] + u[1] * lo], b: [r.a[0] + u[0] * hi, r.a[1] + u[1] * hi]}; });
  const U = runs.map(r => { const x = r.b[0] - r.a[0], y = r.b[1] - r.a[1], l = Math.hypot(x, y) || 1; return [x / l, y / l, l / k]; }), out = new Set(), X = runs.map(() => []), near = runs.map(() => []);
  const over = 0.4, least = 0.1, box = runs.map(r => [Math.min(r.a[0], r.b[0]), Math.min(r.a[1], r.b[1]), Math.max(r.a[0], r.b[0]), Math.max(r.a[1], r.b[1])]);
  runs.forEach((r, i) => { const u = U[i], B = box[i]; for (let j = i + 1; j < runs.length; j++) { const C = box[j]; if (C[0] > B[2] || C[2] < B[0] || C[1] > B[3] || C[3] < B[1]) continue; const v = U[j]; if (Math.abs(u[0] * v[0] + u[1] * v[1]) > 0.1) continue;
    const q = runs[j], s = ((q.a[0] - r.a[0]) * u[0] + (q.a[1] - r.a[1]) * u[1]) / k, t = ((r.a[0] - q.a[0]) * v[0] + (r.a[1] - q.a[1]) * v[1]) / k; const d = Math.min(s, u[2] - s, t, v[2] - t); if (d < least) continue; near[i].push(j); near[j].push(i); if (d >= over) { X[i].push([s, j]); X[j].push([t, i]); } } });
  const rows = L => {   // the members in a row at one spacing: [[s, index]] along the rail -> the indexes, or none
    const P = L.slice().sort((a, b) => a[0] - b[0]), M = []; P.forEach(p => { const m = M[M.length - 1]; if (m && p[0] - m.s < 0.5) m.of.push(p[1]); else M.push({s: p[0], of: [p[1]]}); }); let best = [];
    for (let i = 0; i + 1 < M.length; i++) { const d = M[i + 1].s - M[i].s; if (d < 1 || d > 5) continue; const row = [M[i], M[i + 1]]; for (let j = i + 2; j < M.length; j++) { const g = M[j].s - row[row.length - 1].s, n = Math.round(g / d); if (n > 2) break; if (n >= 1 && Math.abs(g - n * d) <= 0.15 * d) row.push(M[j]); } if (row.length > best.length) best = row; }
    if (best.length >= 5) return best.flatMap(m => m.of);
    for (let i = 0; i + 3 < M.length; i++) { const W = M.slice(i, i + 4); if (W.some((m, j) => j && (m.s - W[j - 1].s < 1 || m.s - W[j - 1].s > 5))) continue;
      const c = W.map(m => new Map(m.of.flatMap(j => X[j].map(q => [q[1], q[0]])))), at = [...c[0]].filter(([r]) => c.every(m => m.has(r))).map(q => q[1]).sort((a, b) => a - b); if (at.filter((v, j) => !j || v - at[j - 1] > 0.5).length >= 3) return W.flatMap(m => m.of); }
    return []; };
  const rail = new Set(); X.forEach((L, i) => { if (L.length < 4) return; const R = rows(L); if (R.length) { rail.add(i); out.add(i); R.forEach(j => out.add(j)); } });
  for (let more = out.size > 0; more;) { more = false; X.forEach((L, i) => { if (out.has(i)) return; if (L.some(([, j]) => rail.has(j)) || L.filter(([, j]) => out.has(j)).length >= 2 || near[i].filter(j => out.has(j) && !rail.has(j)).length >= 4) { out.add(i); more = true; } }); }
  return new Set([...out].flatMap(i => of[i]));
}
/* the columns and RCC walls of a structural plan from the lines of their own layers. rccFaces: every closed outline those lines make, whoever drew it —
   one polyline, four loose lines, walls sharing a side, a lift core with its shafts inside it -> [{P: outline, holes: [outline], A (plan area), per (all its
   sides), T (its thickness: the plan area over its centre line's length)}], page units. Lines drawn twice count once; a line that closes nothing is left out
   (open: their length). tol: how far apart two ends may be and still meet */
export function rccFaces(segs, k, tol){
  const tv = Math.max(tol || 0, 0.02 * k), V = [], grid = new Map(), cell = 4 * tv, D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const vert = p => { const cx = Math.floor(p[0] / cell), cy = Math.floor(p[1] / cell); let best = -1, bd = tv; for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) (grid.get(x + "," + y) || []).forEach(i => { const d = D(V[i], p); if (d <= bd) { bd = d; best = i; } });
    if (best < 0) { best = V.length; V.push([p[0], p[1]]); const q = cx + "," + cy; if (!grid.has(q)) grid.set(q, []); grid.get(q).push(best); } return best; };
  const S0 = segs.map(s => [vert([s[0], s[1]]), vert([s[2], s[3]])]).filter(e => e[0] !== e[1]).map(e => ({e, x0: Math.min(V[e[0]][0], V[e[1]][0]) - tv, x1: Math.max(V[e[0]][0], V[e[1]][0]) + tv, y0: Math.min(V[e[0]][1], V[e[1]][1]) - tv, y1: Math.max(V[e[0]][1], V[e[1]][1]) + tv, on: []})).sort((a, b) => a.x0 - b.x0);
  for (let i = 0; i < S0.length; i++) for (let j = i + 1; j < S0.length && S0[j].x0 <= S0[i].x1; j++) { const a = S0[i], b = S0[j]; if (a.y1 < b.y0 || b.y1 < a.y0) continue;   // where two lines cross
    const [p, q] = a.e.map(v => V[v]), [r, s] = b.e.map(v => V[v]), d1 = [q[0] - p[0], q[1] - p[1]], d2 = [s[0] - r[0], s[1] - r[1]], det = d1[0] * d2[1] - d1[1] * d2[0]; if (Math.abs(det) < 1e-3 * D(p, q) * D(r, s)) continue;
    const t = ((r[0] - p[0]) * d2[1] - (r[1] - p[1]) * d2[0]) / det, u = ((r[0] - p[0]) * d1[1] - (r[1] - p[1]) * d1[0]) / det, et = tv / D(p, q), eu = tv / D(r, s); if (t < -et || t > 1 + et || u < -eu || u > 1 + eu) continue;
    const v = vert([p[0] + d1[0] * t, p[1] + d1[1] * t]); a.on.push(v); b.on.push(v); }
  const E = new Set(), VX = V.map((_, i) => i).sort((a, b) => V[a][0] - V[b][0]);
  S0.forEach(o => { const [a, b] = o.e, A = V[a], B = V[b], L = D(A, B), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], on = [[0, a], [L, b]];   // every corner lying on a line cuts it: a line drawn over another becomes the same piece
    const near = new Set(o.on); let lo = 0, hi = VX.length; while (lo < hi) { const m = (lo + hi) >> 1; if (V[VX[m]][0] < o.x0) lo = m + 1; else hi = m; } for (; lo < VX.length && V[VX[lo]][0] <= o.x1; lo++) { const p = V[VX[lo]]; if (p[1] >= o.y0 && p[1] <= o.y1) near.add(VX[lo]); }
    near.forEach(i => { if (i === a || i === b) return; const p = V[i], t = (p[0] - A[0]) * u[0] + (p[1] - A[1]) * u[1], d = Math.abs((p[1] - A[1]) * u[0] - (p[0] - A[0]) * u[1]); if (t > 0 && t < L && d <= tv) on.push([t, i]); });
    on.sort((x, y) => x[0] - y[0]); for (let i = 1; i < on.length; i++) { const x = on[i - 1][1], y = on[i][1]; if (x !== y) E.add(Math.min(x, y) + "," + Math.max(x, y)); } });
  const adj = V.map(() => new Set()); let open = 0; E.forEach(e => { const [a, b] = e.split(",").map(Number); adj[a].add(b); adj[b].add(a); });
  const q = []; adj.forEach((s, i) => { if (s.size === 1) q.push(i); }); while (q.length) { const i = q.pop(); if (adj[i].size !== 1) continue; const j = [...adj[i]][0]; open += D(V[i], V[j]); adj[i].clear(); adj[j].delete(i); if (adj[j].size === 1) q.push(j); }
  const ring = adj.map((s, i) => [...s].map(j => [Math.atan2(V[j][1] - V[i][1], V[j][0] - V[i][0]), j]).sort((a, b) => a[0] - b[0]).map(x => x[1])), seen = new Set(), loops = [];
  ring.forEach((R, i) => R.forEach(j => { if (seen.has(i + "," + j)) return; const L = []; let a = i, b = j; for (let n = 0; n < 1e5 && !seen.has(a + "," + b); n++) { seen.add(a + "," + b); L.push(a); const r = ring[b], c = r[(r.indexOf(a) + r.length - 1) % r.length]; a = b; b = c; } if (L.length > 2) loops.push(L); }));
  const area = P => { let s = 0; P.forEach((p, i) => { const r = P[(i + 1) % P.length]; s += p[0] * r[1] - r[0] * p[1]; }); return s / 2; }, per = P => P.reduce((s, p, i) => s + D(p, P[(i + 1) % P.length]), 0);
  const inP = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const clean = P => { for (let ch = true; ch && P.length > 3;) { ch = false; for (let i = 0; i < P.length; i++) { const a = P[(i + P.length - 1) % P.length], b = P[i], c = P[(i + 1) % P.length], L = D(a, c); if (L > 0 && Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / L <= 0.25 * tv && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) > 0) { P = P.filter((_, j) => j !== i); ch = true; break; } } } return P; };   // (corners on a straight side)
  const F = [], out = []; loops.forEach(L => { const P = L.map(i => V[i]), a = area(P); if (a > 1e-4 * k * k) F.push({P, V: new Set(L), A0: a, holes: []}); else if (a < -1e-4 * k * k) out.push({P: P.slice().reverse(), V: new Set(L), A0: -a}); });
  out.forEach(o => { let best = null; F.forEach(f => { if (f.A0 <= o.A0 || o.P.some((_, i) => i < 1 && !inP(o.P[0], f.P)) || [...o.V].some(v => f.V.has(v))) return; if (!best || f.A0 < best.A0) best = f; }); if (best) best.holes.push(o.P); });   // (what stands inside an outline, touching none of its sides, is a hole in it)
  const mid = P => { const c = P.reduce((s, p) => [s[0] + p[0] / P.length, s[1] + p[1] / P.length], [0, 0]); return c; };
  return Object.assign(F.map(f => { const P = clean(f.P), holes = f.holes.map(clean), A = f.A0 - holes.reduce((s, h) => s + area(h), 0), pr = per(P) + holes.reduce((s, h) => s + per(h), 0), h = holes.length, B = pr / 2;
    const T = h === 1 ? A / B : h ? (-B + Math.sqrt(B * B + 4 * (h - 1) * A)) / (2 * (h - 1)) : (B - Math.sqrt(Math.max(0, B * B - 4 * A))) / 2; return {P, holes, A, per: pr, T, at: mid(P)}; }), {open});
}
/* the centre lines of a wall's plan (one of rccFaces): the strips between its two faces, one through every junction and round every corner, so that length ×
   thickness is its plan area -> [{a, b, t}], page units; least: the shortest one kept */
export function rccRuns(f, k, max = 3){
  const E = [], D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); [f.P, ...f.holes.map(h => h.slice().reverse())].forEach(P => P.forEach((p, i) => { const q = P[(i + 1) % P.length], L = D(p, q); if (L > 1e-9) E.push({p, q, L, u: [(q[0] - p[0]) / L, (q[1] - p[1]) / L]}); }));   // (the concrete on the left of every side)
  const S = []; E.forEach((a, i) => { for (let j = i + 1; j < E.length; j++) { const b = E[j]; if (a.u[0] * b.u[0] + a.u[1] * b.u[1] > -0.9995) continue; const n = [-a.u[1], a.u[0]], d = (b.p[0] - a.p[0]) * n[0] + (b.p[1] - a.p[1]) * n[1]; if (!(d > 0.2 * k && d <= max * k)) continue;
    const s0 = (b.q[0] - a.p[0]) * a.u[0] + (b.q[1] - a.p[1]) * a.u[1], s1 = (b.p[0] - a.p[0]) * a.u[0] + (b.p[1] - a.p[1]) * a.u[1], t0 = Math.max(0, s0), t1 = Math.min(a.L, s1); if (t1 - t0 < 0.05 * k) continue; const at = s => [a.p[0] + a.u[0] * s + n[0] * d / 2, a.p[1] + a.u[1] * s + n[1] * d / 2]; S.push({a: at(t0), b: at(t1), t: d, u: a.u, L: t1 - t0}); } });
  const inside = p => { const inP = P => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }; return inP(f.P) && !f.holes.some(inP); };
  S.sort((a, b) => a.t - b.t || b.L - a.L); const R = [], n = u => [-u[1], u[0]], loc = (r, p) => [(p[0] - r.a[0]) * r.u[0] + (p[1] - r.a[1]) * r.u[1], (p[0] - r.a[0]) * n(r.u)[0] + (p[1] - r.a[1]) * n(r.u)[1]];
  S.forEach(s => { if (s.L < 0.999 * s.t && S.some(o => o !== s && o.t < s.t - 1e-6 && Math.abs(o.u[0] * s.u[0] + o.u[1] * s.u[1]) < 0.1)) { const m = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2]; if (S.some(o => { if (o === s || o.L <= s.L) return false; const [x, y] = loc(o, m); return x > -1e-6 && x < o.L + 1e-6 && Math.abs(y) < o.t / 2; })) return; }   // (a strip across another, longer one)
    R.push(s); });
  for (let ch = true; ch;) { ch = false; for (let i = 0; i < R.length && !ch; i++) for (let j = 0; j < R.length && !ch; j++) { if (i === j) continue; const a = R[i], b = R[j]; if (Math.abs(a.t - b.t) > 0.03 * k || Math.abs(a.u[0] * b.u[1] - a.u[1] * b.u[0]) > 0.02) continue;   // through a junction: the wall goes on in line, and the gap is its own concrete
    const L = [b.a, b.b].map(p => loc(a, p)).sort((x, y) => x[0] - y[0]); if (Math.abs(L[0][1]) > 0.05 * k || L[0][0] < a.L - 1e-6 || L[0][0] - a.L > max * k) continue; const g = a.L + (L[0][0] - a.L) / 2; if (L[0][0] - a.L > 1e-6 && ![-0.4, 0, 0.4].every(o => inside([a.a[0] + a.u[0] * g + n(a.u)[0] * o * a.t, a.a[1] + a.u[1] * g + n(a.u)[1] * o * a.t]))) continue;
    const e = L[1][0]; R[i] = {a: a.a, b: [a.a[0] + a.u[0] * e, a.a[1] + a.u[1] * e], t: a.t, u: a.u, L: e}; R.splice(j, 1); ch = true; } }
  R.sort((a, b) => b.L - a.L); const cov = p => R.some(r => { const [x, y] = loc(r, p); return x > 1e-6 && x < r.L - 1e-6 && Math.abs(y) < r.t / 2 - 1e-6; });
  R.forEach(r => [[-1, "a"], [1, "b"]].forEach(([sg, e]) => { let w = 0; R.forEach(o => { if (o !== r && Math.abs(o.u[0] * r.u[0] + o.u[1] * r.u[1]) < 0.9) w = Math.max(w, o.t / Math.max(0.3, Math.abs(o.u[0] * r.u[1] - o.u[1] * r.u[0]))); }); if (!w) return;   // round a corner: the longer of the two takes its square
    const at = d => [r[e][0] + sg * r.u[0] * d, r[e][1] + sg * r.u[1] * d]; if (![-0.4, 0, 0.4].every(o => { const m = at(w / 2), p = [m[0] + n(r.u)[0] * o * r.t, m[1] + n(r.u)[1] * o * r.t]; return inside(p) && !cov(p); }) || inside(at(w + 0.05 * k))) return;
    const m = at(w); r[e] = m; r.L += w; if (e === "a") r.a = m; }));
  return R.map(r => ({a: r.a, b: r.b, t: r.t, L: r.L})).filter(r => r.L >= 0.05 * k);
}
/* a framing plan laid over a floor plan by the columns both show. A, B: [{x, y, a, b}] (ft; a ≤ b the column's sides) -> {dx, dy, n: columns that meet, of: the fewer of
   the two, next: how many the best other position brings together, sized} — B = A + (dx, dy), or null when nothing lines up. Columns stand on a grid, so a plan moved
   by one bay meets many of them too: sure only when the best position is well ahead of the next (planSure) */
export function planShift(A, B, tol = 0.35){
  if (A.length < 3 || B.length < 3) return null;
  const run = sized => { const same = (p, q) => !sized || (Math.abs(p.a - q.a) <= 0.17 && Math.abs(p.b - q.b) <= 0.17), H = new Map(), key = (x, y) => Math.round(x / tol) + "," + Math.round(y / tol);
    A.forEach(p => B.forEach(q => { if (same(p, q)) { const kk = key(q.x - p.x, q.y - p.y); H.set(kk, (H.get(kk) || 0) + 1); } }));
    const cell = new Map(); B.forEach(q => { const kk = Math.floor(q.x) + "," + Math.floor(q.y); if (!cell.has(kk)) cell.set(kk, []); cell.get(kk).push(q); });
    const meet = (dx, dy) => { const m = [], used = new Set(); A.forEach(p => { const x = p.x + dx, y = p.y + dy; let best = null, bd = tol; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) (cell.get((Math.floor(x) + i) + "," + (Math.floor(y) + j)) || []).forEach(q => { const d = Math.hypot(q.x - x, q.y - y); if (d <= bd && !used.has(q) && same(p, q)) { bd = d; best = q; } }); if (best) { used.add(best); m.push([best.x - p.x, best.y - p.y]); } }); return m; };
    const med = L => { const s = L.slice().sort((a, b) => a - b); return s[s.length >> 1]; }, T = [...H.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([kk]) => { let [dx, dy] = kk.split(",").map(v => v * tol), m = meet(dx, dy); for (let i = 0; i < 2 && m.length; i++) { dx = med(m.map(v => v[0])); dy = med(m.map(v => v[1])); m = meet(dx, dy); } return {dx, dy, n: m.length}; }).sort((a, b) => b.n - a.n);
    const t = T[0]; if (!t || t.n < 3) return null; const o = T.find(q => Math.hypot(q.dx - t.dx, q.dy - t.dy) > 1.5); return {dx: t.dx, dy: t.dy, n: t.n, of: Math.min(A.length, B.length), next: o ? o.n : 0, sized}; };
  const s = run(true); return s && s.n >= 0.6 * s.of ? s : run(false) || s;
}
export const planSure = s => !!s && s.n >= 4 && s.n >= 0.6 * s.of && s.n - s.next >= Math.max(2, 0.1 * s.n);
/* the lengths of the walls that stand under beams. walls: [{a, b, t}], beams: [{a, b, w, d}] (ft, one plan) -> [{i: wall, j: beam, from, to (ft along the wall), L}]: a beam running along the wall,
   the wall's centre line within its width; where two cover one place, the deeper */
export function beamsOnWalls(walls, beams, least = 0.5){
  const out = [], un = r => { const L = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]); return {L, u: [(r.b[0] - r.a[0]) / L, (r.b[1] - r.a[1]) / L]}; }, BU = beams.map(un);
  walls.forEach((w, i) => { const {L, u} = un(w); if (!(L > 0)) return; const iv = []; beams.forEach((b, j) => { const v = BU[j]; if (!(v.L > 0) || Math.abs(u[0] * v.u[1] - u[1] * v.u[0]) > 0.05) return;
      const at = p => [(p[0] - w.a[0]) * u[0] + (p[1] - w.a[1]) * u[1], (p[1] - w.a[1]) * u[0] - (p[0] - w.a[0]) * u[1]], p = at(b.a), q = at(b.b), f = Math.max(0, Math.min(p[0], q[0])), t = Math.min(L, Math.max(p[0], q[0])); if (t - f < 0.01) return;
      const m = (f + t) / 2, o = p[1] + (q[1] - p[1]) * (m - p[0]) / ((q[0] - p[0]) || 1e-9); if (Math.abs(o) <= b.w / 2 + 0.02) iv.push({j, f, t, d: b.d}); });
    iv.sort((x, y) => y.d - x.d || x.f - y.f); const took = []; iv.forEach(v => { let P = [[v.f, v.t]]; took.forEach(([f, t]) => { P = P.flatMap(([a, b]) => t <= a || f >= b ? [[a, b]] : [[a, f], [t, b]].filter(q => q[1] - q[0] > 1e-6)); }); P.forEach(([f, t]) => { took.push([f, t]); if (t - f >= least) out.push({i, j: v.j, from: f, to: t, L: t - f}); }); }); });
  return out;
}
