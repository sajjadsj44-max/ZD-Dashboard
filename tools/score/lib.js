/* The comparisons of tools/score/score.js: plain geometry, no browser. Every point is in the drawing's own units; u = units in a foot
   (12 for a drawing in inches). Tested by tools/score/test_lib.js. */
const TOL_IN = 3;                       // "found": within 3 inches of the answer
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const area = P => { let s = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; s += p[0] * q[1] - q[0] * p[1]; } return Math.abs(s) / 2; };
const len = P => { let s = 0; for (let i = 1; i < P.length; i++) s += dist(P[i - 1], P[i]); return s; };

/* an AutoCAD bulge between a and b, as points (a left out) */
function bulge(a, b, f){
  if (!f) return [b]; const c = dist(a, b); if (!c) return [b];
  const th = 4 * Math.atan(f), r = c / 2 / Math.sin(th / 2), n = Math.max(2, Math.ceil(Math.abs(th) / (Math.PI / 36))), h = r * Math.cos(th / 2);
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, ux = (b[0] - a[0]) / c, uy = (b[1] - a[1]) / c, cx = mx - uy * h, cy = my + ux * h, a0 = Math.atan2(a[1] - cy, a[0] - cx), out = [];
  for (let i = 1; i <= n; i++) { const t = a0 + th * i / n; out.push(i === n ? b : [cx + Math.abs(r) * Math.cos(t), cy + Math.abs(r) * Math.sin(t)]); }
  return out;
}
/* ans.tsv (prep.lsp's Q:dump) -> [{id, type, layer, closed, pts}] */
function readAnswers(text){
  return text.split(/\r?\n/).filter(Boolean).map(l => { const [id, type, layer, closed, raw] = l.split("\t"), [vs, rad] = (raw || "").split("|"), V = vs.split(";").filter(Boolean).map(v => v.split(",").map(Number)); if (!V.length) return null;
    let pts = [V[0].slice(0, 2)], shut = closed === "1";
    if (type === "CIRCLE") { const r = +rad; pts = Array.from({length: 48}, (_, i) => [V[0][0] + r * Math.cos(i * Math.PI / 24), V[0][1] + r * Math.sin(i * Math.PI / 24)]); shut = true; }
    else { for (let i = 1; i < V.length; i++) pts.push(...bulge(V[i - 1].slice(0, 2), V[i].slice(0, 2), V[i - 1][2])); if (shut) { const e = V.length - 1, x = bulge(V[e].slice(0, 2), V[0].slice(0, 2), V[e][2]); pts.push(...x.slice(0, -1)); } }
    if (!shut && pts.length > 3 && dist(pts[0], pts[pts.length - 1]) < 1e-6) { pts.pop(); shut = true; }
    return {id, type, layer, closed: shut, pts}; }).filter(Boolean);
}
const segsOf = (P, closed) => { const o = []; for (let i = 1; i < P.length; i++) if (dist(P[i - 1], P[i]) > 1e-6) o.push([P[i - 1], P[i]]); if (closed && P.length > 2 && dist(P[P.length - 1], P[0]) > 1e-6) o.push([P[P.length - 1], P[0]]); return o; };

/* the parts of a-b that a line of L runs along: parallel within 4°, within tol of it -> [[from, to]] along a-b, joined */
function covers(a, b, L, tol){
  const n = dist(a, b), ux = (b[0] - a[0]) / n, uy = (b[1] - a[1]) / n, iv = [];
  for (const [p, q] of L) { const m = dist(p, q), vx = (q[0] - p[0]) / m, vy = (q[1] - p[1]) / m; if (Math.abs(ux * vy - uy * vx) > 0.07) continue;
    let s0 = (p[0] - a[0]) * ux + (p[1] - a[1]) * uy, s1 = (q[0] - a[0]) * ux + (q[1] - a[1]) * uy, d0 = (p[1] - a[1]) * ux - (p[0] - a[0]) * uy, d1 = (q[1] - a[1]) * ux - (q[0] - a[0]) * uy;
    if (s0 > s1) { [s0, s1] = [s1, s0]; [d0, d1] = [d1, d0]; } let lo = Math.max(0, s0), hi = Math.min(n, s1); if (hi - lo <= 1e-9) continue;
    const at = s => d0 + (d1 - d0) * (s1 > s0 ? (s - s0) / (s1 - s0) : 0); if (Math.min(Math.abs(at(lo)), Math.abs(at(hi))) > tol) continue;
    if (Math.abs(at(lo)) > tol || Math.abs(at(hi)) > tol) { const st = Math.max(1e-6, (hi - lo) / 64); while (lo < hi && Math.abs(at(lo)) > tol) lo += st; while (hi > lo && Math.abs(at(hi)) > tol) hi -= st; }
    if (hi > lo) iv.push([lo, hi]); }
  iv.sort((x, y) => x[0] - y[0]); const out = []; iv.forEach(v => { const e = out[out.length - 1]; if (e && v[0] <= e[1] + 1e-6) e[1] = Math.max(e[1], v[1]); else out.push(v.slice()); }); return out;
}
/* a grid of lines, so a big plan compares in seconds */
function lineGrid(L, cell){
  const g = new Map(), key = (i, j) => i * 100003 + j;
  L.forEach((s, n) => { const [p, q] = s, x0 = Math.floor((Math.min(p[0], q[0])) / cell) - 1, x1 = Math.floor((Math.max(p[0], q[0])) / cell) + 1, y0 = Math.floor((Math.min(p[1], q[1])) / cell) - 1, y1 = Math.floor((Math.max(p[1], q[1])) / cell) + 1, m = dist(p, q) || 1;
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const cx = (i + 0.5) * cell, cy = (j + 0.5) * cell, t = Math.max(0, Math.min(1, ((cx - p[0]) * (q[0] - p[0]) + (cy - p[1]) * (q[1] - p[1])) / m / m)); if (Math.hypot(cx - p[0] - t * (q[0] - p[0]), cy - p[1] - t * (q[1] - p[1])) > cell * 1.6) continue; const k = key(i, j); (g.get(k) || g.set(k, []).get(k)).push(n); } });
  return (a, b) => { const S = new Set(), n = Math.max(1, Math.ceil(dist(a, b) / cell)); for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n; (g.get(key(Math.floor(x / cell), Math.floor(y / cell))) || []).forEach(v => S.add(v)); } return [...S].map(i => L[i]); };
}
/* how much of A's length B runs along. A, B: [{a, b, t}]; same(x, y): may y stand for x (its thickness). -> {len, hit, miss: [{…x, from, to}]} (units) */
function coverage(A, B, tol, same){
  const by = new Map(); let L = 0, hit = 0; const miss = [];
  const near = lineGrid(B.map(b => [b.a, b.b]), 60), ix = new Map(B.map(b => [b.a, b])); void by;
  for (const x of A) { const n = dist(x.a, x.b); if (n < 1e-6) continue; L += n; const iv = covers(x.a, x.b, near(x.a, x.b).filter(s => !same || same(x, ix.get(s[0]))), tol); let c = 0, e = 0;
    iv.forEach(([p, q]) => { c += q - p; if (p - e > 1e-6) miss.push(Object.assign({}, x, {from: e, to: p})); e = q; }); if (n - e > 1e-6) miss.push(Object.assign({}, x, {from: e, to: n})); hit += c; }
  return {len: L, hit, miss};
}
/* spans with both ends in place, each answer and each run once, the nearest first. -> [[i of A, j of B, worst end]] */
function pairEnds(A, B, tol, same){
  const c = []; A.forEach((x, i) => B.forEach((y, j) => { if (same && !same(x, y)) return; const d = Math.min(Math.max(dist(x.a, y.a), dist(x.b, y.b)), Math.max(dist(x.a, y.b), dist(x.b, y.a))); if (d <= tol) c.push([i, j, d]); }));
  c.sort((x, y) => x[2] - y[2]); const ua = new Set(), ub = new Set(); return c.filter(([i, j]) => { if (ua.has(i) || ub.has(j)) return false; ua.add(i); ub.add(j); return true; });
}
/* two shapes: what they share. Counted on a grid of at least 240 rows, each row's edges exact, so a 1.5 ft duct is as true as a slab */
function rows(P, ys){ return ys.map(y => { const X = []; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; if ((p[1] > y) !== (q[1] > y)) X.push(p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1])); } return X.sort((a, b) => a - b); }); }
const box = P => P.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e99, 1e99, -1e99, -1e99]);
function shared(P, Q, n){
  const a = box(P), b = box(Q), y0 = Math.max(a[1], b[1]), y1 = Math.min(a[3], b[3]); if (y1 <= y0 || Math.min(a[2], b[2]) <= Math.max(a[0], b[0])) return 0;
  n = n || 240; const h = (y1 - y0) / n, ys = Array.from({length: n}, (_, i) => y0 + (i + 0.5) * h), A = rows(P, ys), B = rows(Q, ys); let s = 0;
  for (let r = 0; r < n; r++) for (let i = 0; i + 1 < A[r].length; i += 2) for (let j = 0; j + 1 < B[r].length; j += 2) s += Math.max(0, Math.min(A[r][i + 1], B[r][j + 1]) - Math.max(A[r][i], B[r][j]));
  return s * h;
}
/* each answer shape with the traced shape that shares most of the larger of the two. -> [{i, j, share, da (traced less answer)}] */
function pairShapes(A, B, least){
  const bb = B.map(box), c = [];
  A.forEach((P, i) => { const a = box(P), ar = area(P); B.forEach((Q, j) => { const b = bb[j]; if (a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1]) return; const br = area(Q), m = Math.max(ar, br); if (Math.min(ar, br) / m < (least || 0)) return; const s = shared(P, Q) / m; if (s > 0.02 && s >= (least || 0)) c.push({i, j, share: s, da: br - ar}); }); });
  c.sort((x, y) => y.share - x.share); const ua = new Set(), ub = new Set(); return c.filter(x => { if (ua.has(x.i) || ub.has(x.j)) return false; ua.add(x.i); ub.add(x.j); return true; });
}
/* a point well inside a shape: the middle of the widest gap across it, on the row that has the widest */
function inside(P){ const b = box(P); let best = null; for (let i = 1; i < 24; i++) { const y = b[1] + (b[3] - b[1]) * i / 24, X = rows(P, [y])[0], up = Math.min(y - b[1], b[3] - y); for (let j = 0; j + 1 < X.length; j += 2) { const w = Math.min(X[j + 1] - X[j], 2.5 * up); if (!best || w > best.w) best = {w, p: [(X[j] + X[j + 1]) / 2, y]}; } } return best ? best.p : P[0]; }
/* a run less its openings (each a stretch of it): the pieces left */
function cutRun(a, b, cuts, tol){
  const n = dist(a, b); if (n < 1e-6) return []; const iv = covers(a, b, cuts.filter(c => dist(c[0], c[1]) > 1e-6), tol), out = []; let e = 0; const at = s => [a[0] + (b[0] - a[0]) * s / n, a[1] + (b[1] - a[1]) * s / n];
  iv.forEach(([p, q]) => { if (p - e > 1e-6) out.push([at(e), at(p)]); e = Math.max(e, q); }); if (n - e > 1e-6) out.push([at(e), b]); return out;
}
/* of the stretches E a run went on through with no answer there, those that cross an opening: the answer's lines stop at each door and
   window, so both ends meet an answer line (or a column) and none runs alongside. The rest are false. E: [{…, a, b, from, to}] */
function splitOpenings(E, A, cols, u){
  const S = A.map(s => [s.a, s.b]).concat(cols || []), near = lineGrid(S, 5 * u), toSeg = (p, [a, b]) => { const m = dist(a, b) || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / m / m)); return Math.hypot(p[0] - a[0] - t * (b[0] - a[0]), p[1] - a[1] - t * (b[1] - a[1])); };
  const walls = lineGrid(A.map(s => [s.a, s.b]), 5 * u), open = [], rest = [];
  E.forEach(e => { const n = dist(e.a, e.b), at = s => [e.a[0] + (e.b[0] - e.a[0]) * s / n, e.a[1] + (e.b[1] - e.a[1]) * s / n], p = at(e.from), q = at(e.to), m = dist(p, q);
    const meets = v => near(v, v).some(s => toSeg(v, s) <= 0.75 * u), beside = m > 1e-6 ? covers(p, q, walls(p, q), 1.5 * u).reduce((a, i) => a + i[1] - i[0], 0) : 0;
    (m <= 20 * u && meets(p) && meets(q) && beside <= 0.3 * m ? open : rest).push(e); });
  return {open, rest};
}
module.exports = {splitOpenings, TOL_IN, dist, area, len, bulge, readAnswers, segsOf, covers, coverage, pairEnds, shared, pairShapes, inside, cutRun, box, lineGrid};
