/* Two issues of one sheet: lined up by their grid, and what was not touched between them.
   Plain geometry, no page and no DOM, so tools/test_takeoff_revise.js runs it in Node.

   gridOf(texts, segs, W, H)    the grid read off a sheet: {x: [{n, v}], y: [{n, v}]}, a grid's number or letter beside the end of
                                a long line; x the lines that run up the sheet, y the ones that run across it
   lineUp(A, B)                 the move that lays sheet A on sheet B: {k, rot, dx, dy, by: "grid" | "words", n, moved, err} or null
   apply(T, p), back(T, p)      a point of A on B, and the other way round
   linesIx(segs, cell)          lines put in cells, to look near a place quickly
   sameUnder(paths, o)          is the drawing under and round a measurement the same on both sheets: {same, off, all, ink} in ft
   hatchOf(paths, o)            the hatch in a wall on both sheets, in ft: [was, now]
   tagSame(p, r, TA, TB, T)     does the tag written by a mark read the same on both: {same, was, now}

   texts: [{s, x, y, w, h, r}] with x, y the left end of the writing's base line, y down (as pageTexts gives them)
   segs:  [[x0, y0, x1, y1, …]] */

const RX_GRID = /^(?:[A-Z]{1,2}|\d{1,2})(?:['’.]?\d?|[-/][A-Z0-9]{1,2})$/;
const clean = s => String(s == null ? "" : s).trim().toUpperCase().replace(/[’`´]/g, "'").replace(/^[([{]\s*|\s*[)\]}]$/g, "");
export const mid = t => { const r = t.r || 0, c = Math.cos(r), s = Math.sin(r), a = (t.w || 0) / 2, b = (t.h || 0) * 0.36; return [t.x + a * c + b * s, t.y + a * s - b * c]; };

/* the grid of a sheet: a grid's number or letter with a long straight line whose end points at it */
export function gridOf(texts, segs, W, H){
  const L = (texts || []).map(t => ({n: clean(t.s), h: t.h || 6, m: mid(t)})).filter(t => t.n.length <= 5 && RX_GRID.test(t.n));
  const out = {x: [], y: []}; if (L.length < 2) return out;
  const V = [], Z = [];   // the long lines up the sheet and across it, broken (dash-dot) ones put together
  (segs || []).forEach(s => { const dx = Math.abs(s[2] - s[0]), dy = Math.abs(s[3] - s[1]); if (dx <= 0.35 && dy > 1) V.push([(s[0] + s[2]) / 2, Math.min(s[1], s[3]), Math.max(s[1], s[3])]); else if (dy <= 0.35 && dx > 1) Z.push([(s[1] + s[3]) / 2, Math.min(s[0], s[2]), Math.max(s[0], s[2])]); });
  const join = (Q, gap) => { const by = new Map(); Q.forEach(q => { const k = Math.round(q[0] * 2); (by.get(k) || by.set(k, []).get(k)).push(q); }); const o = [];
    by.forEach(R => { R.sort((a, b) => a[1] - b[1]); let c = null; R.forEach(q => { if (c && q[1] - c[2] <= gap) c[2] = Math.max(c[2], q[2]); else { c = q.slice(); o.push(c); } }); }); return o; };
  const cellOf = (Q, least) => { const m = new Map(); Q.forEach(q => { if (q[2] - q[1] < least) return; const k = Math.floor(q[0] / 8); (m.get(k) || m.set(k, []).get(k)).push(q); }); return m; };
  const VC = cellOf(join(V, 14), 0.12 * H), ZC = cellOf(join(Z, 14), 0.12 * W);
  const find = (C, at, along, h) => { let best = null; for (let k = Math.floor((at - h) / 8); k <= Math.floor((at + h) / 8); k++) (C.get(k) || []).forEach(q => { const off = Math.abs(q[0] - at); if (off > 0.75 * h) return;
      const gap = along < q[1] ? q[1] - along : along > q[2] ? along - q[2] : Math.min(along - q[1], q[2] - along); if (gap > 5 * h) return; const c = off + 0.05 * gap; if (!best || c < best.c) best = {c, v: q[0]}; }); return best; };
  L.forEach(t => { const a = find(VC, t.m[0], t.m[1], t.h), b = find(ZC, t.m[1], t.m[0], t.h); if (a && (!b || a.c <= b.c)) out.x.push({n: t.n, v: a.v}); else if (b) out.y.push({n: t.n, v: b.v}); });
  ["x", "y"].forEach(ax => { const seen = []; out[ax].sort((p, q) => p.v - q.v).forEach(g => { if (!seen.some(s => s.n === g.n && Math.abs(s.v - g.v) < 1.5)) seen.push(g); }); out[ax] = seen; });
  return out;
}

/* a sheet turned by a quarter, a half or three quarters (clockwise, y down), about its corner: (x, y) -> (c·x − s·y, s·x + c·y) */
const QT = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const turnP = (p, r) => { const [c, s] = QT[r]; return [c * p[0] - s * p[1], s * p[0] + c * p[1]]; };
const turnG = (g, r) => { const m = (L, f) => L.map(q => ({n: q.n, v: f * q.v})); return r === 0 ? g : r === 1 ? {x: m(g.y, -1), y: m(g.x, 1)} : r === 2 ? {x: m(g.x, -1), y: m(g.y, -1)} : {x: m(g.y, 1), y: m(g.x, -1)}; };
export const apply = (T, p) => { const q = turnP(p, T.rot || 0); return [T.k * q[0] + T.dx, T.k * q[1] + T.dy]; };
export const back = (T, p) => turnP([(p[0] - T.dx) / T.k, (p[1] - T.dy) / T.k], (4 - (T.rot || 0)) % 4);

const pairs = (A, B) => { const m = new Map(), o = []; B.forEach(b => (m.get(b.n) || m.set(b.n, []).get(b.n)).push(b)); A.forEach(a => (m.get(a.n) || []).forEach(b => o.push({n: a.n, a: a.v, b: b.v}))); return o; };
/* one axis at a given size: the shift most grid lines agree on -> {d, hit: [names], all} */
function shiftOf(PR, k, tol){
  const D = PR.map(p => ({n: p.n, d: p.b - k * p.a})).sort((p, q) => p.d - q.d); let best = {d: 0, hit: new Set()};
  for (let i = 0, j = 0; i < D.length; i++) { while (D[i].d - D[j].d > 2 * tol) j++; const S = new Set(); for (let q = j; q <= i; q++) S.add(D[q].n); if (S.size > best.hit.size) { const M = D.slice(j, i + 1).map(x => x.d); best = {d: M[M.length >> 1], hit: S}; } }
  return best;
}
function sizes(PR){   // the sizes (B over A) any two grid lines of one axis give, the same size first
  const o = [1]; for (let i = 0; i < PR.length && o.length < 4000; i++) for (let j = i + 1; j < PR.length; j++) { if (PR[i].n === PR[j].n) continue; const da = PR[j].a - PR[i].a; if (Math.abs(da) < 20) continue; const k = (PR[j].b - PR[i].b) / da; if (k > 0.2 && k < 5) o.push(k); } return o;
}
/* the words written once on both sheets (room names, notes, dimensions): the same vote, on both axes at once */
function byWords(TA, TB, tol){
  const once = T => { const m = new Map(); (T || []).forEach(t => { const s = clean(t.s); if (s.length < 3) return; m.set(s, m.has(s) ? null : mid(t)); }); return m; };
  const a = once(TA), b = once(TB), Q = []; a.forEach((p, s) => { const q = b.get(s); if (p && q) Q.push({n: s, p, q}); }); if (Q.length < 4) return null;
  let best = null; const step = Math.max(1, Math.floor(Q.length / 60)), R = Q.filter((_, i) => i % step === 0);
  for (let rot = 0; rot < 4; rot++) { const P = R.map(q => ({p: turnP(q.p, rot), q: q.q}));
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const u = [P[j].p[0] - P[i].p[0], P[j].p[1] - P[i].p[1]], v = [P[j].q[0] - P[i].q[0], P[j].q[1] - P[i].q[1]], l = Math.hypot(...u); if (l < 60) continue;
      const k = Math.hypot(...v) / l; if (!(k > 0.2 && k < 5) || Math.hypot(v[0] - k * u[0], v[1] - k * u[1]) > 2 * tol) continue;
      const dx = P[i].q[0] - k * P[i].p[0], dy = P[i].q[1] - k * P[i].p[1]; let n = 0; P.forEach(o => { if (Math.abs(k * o.p[0] + dx - o.q[0]) <= tol && Math.abs(k * o.p[1] + dy - o.q[1]) <= tol) n++; }); if (!best || n > best.n) best = {n, k, dx, dy, rot}; } }
  if (!best) return null;
  /* all the words now, the middle of what they say */
  const F = Q.map(q => ({p: turnP(q.p, best.rot), q: q.q})).filter(o => Math.abs(best.k * o.p[0] + best.dx - o.q[0]) <= tol && Math.abs(best.k * o.p[1] + best.dy - o.q[1]) <= tol);
  if (F.length < 4 || F.length < 0.4 * Q.length) return null;
  const f = fit(F.map(o => [o.p[0], o.q[0]]), F.map(o => [o.p[1], o.q[1]]), best.k); return Object.assign(f, {rot: best.rot, by: "words", n: F.length, of: Q.length, moved: []});
}
/* the size and shift by least squares over the pairs kept; a size within 1 in 2,000 of the same size is the same size */
function fit(X, Y, k0){
  const c = L => L.length ? [L.reduce((a, p) => a + p[0], 0) / L.length, L.reduce((a, p) => a + p[1], 0) / L.length] : [0, 0], cx = c(X), cy = c(Y); let n = 0, d = 0;
  [[X, cx], [Y, cy]].forEach(([L, m]) => L.forEach(p => { n += (p[0] - m[0]) * (p[1] - m[1]); d += (p[0] - m[0]) ** 2; })); let k = d > 100 ? n / d : k0; if (Math.abs(k - 1) < 5e-4) k = 1;
  const med = L => { const s = L.map(p => p[1] - k * p[0]).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
  return {k, dx: med(X), dy: med(Y)};
}
/* sheet A laid on sheet B. A, B: {grid, texts}; o.k: the size the two sheets' own scales give (B over A), when both have one.
   By the grid: at the same size, or that one, four lines and half of the grid agreeing (three when a sheet has no more); at any
   other size six and seven in ten, as two lines always fit some size. Else by the words both carry. Else null: not lined up */
export function lineUp(A, B, o){
  const tol = (o && o.tol) || 1.2; let best = null;
  if (A.grid && B.grid) for (let rot = 0; rot < 4; rot++) {
    const G = turnG(A.grid, rot), X = pairs(G.x, B.grid.x), Y = pairs(G.y, B.grid.y); if (!X.length || !Y.length) continue;
    const seen = new Set();
    for (const k of (o && o.k > 0 ? [o.k] : []).concat(sizes(X), sizes(Y))) { const kk = Math.round(k * 2000); if (seen.has(kk)) continue; seen.add(kk);
      const sx = shiftOf(X, k, tol), sy = shiftOf(Y, k, tol), n = sx.hit.size + sy.hit.size, sure = Math.abs(k - 1) < 1e-3 || (o && o.k > 0 && Math.abs(k / o.k - 1) < 2e-3); if (sx.hit.size < 1 || sy.hit.size < 1 || (sure ? n < 4 && !(n === 3 && X.length + Y.length <= 4) : n < 6)) continue;
      if (!best || n > best.n || (n === best.n && sure && !best.sure)) best = {n, k, rot, sx, sy, X, Y, sure}; } }
  if (best) { const near = (P, s) => P.filter(p => Math.abs(p.b - best.k * p.a - s.d) <= tol), nx = near(best.X, best.sx), ny = near(best.Y, best.sy), f = fit(nx.map(p => [p.a, p.b]), ny.map(p => [p.a, p.b]), best.k);
    /* a grid line both sheets have, at another place on the new one: it was moved */
    const mv = []; [["x", best.X, best.sx, f.dx], ["y", best.Y, best.sy, f.dy]].forEach(([ax, P, s, d]) => { const N = new Map(); P.forEach(p => { if (s.hit.has(p.n)) return; const e = p.b - f.k * p.a - d; if (!N.has(p.n) || Math.abs(e) < Math.abs(N.get(p.n))) N.set(p.n, e); }); N.forEach((e, n) => mv.push({n, ax, by: e})); });
    const names = new Set(best.X.map(p => "x" + p.n).concat(best.Y.map(p => "y" + p.n))).size;
    if (best.n >= (best.sure ? 0.5 : 0.7) * names) return Object.assign(f, {rot: best.rot, by: "grid", n: best.n, of: names, moved: mv}); }
  return byWords(A.texts, B.texts, tol * 1.5);
}

/* ------------------------------------------------------------------ is the drawing under a measurement the same? */
export function linesIx(segs, cell){
  /* every cell a line passes through, the corners a slanting one only clips too: column by column, the rows it crosses there */
  const c = cell || 12, m = new Map(); (segs || []).forEach((s, i) => { if (s[4] & 8) return; const [xa, ya, xb, yb] = s[0] <= s[2] ? s : [s[2], s[3], s[0], s[1]], d = xb - xa, i0 = Math.floor(xa / c), i1 = Math.floor(xb / c);
    for (let q = i0; q <= i1; q++) { const y0 = q === i0 || !d ? ya : ya + (yb - ya) * (q * c - xa) / d, y1 = q === i1 || !d ? yb : ya + (yb - ya) * ((q + 1) * c - xa) / d;
      for (let j = Math.floor(Math.min(y0, y1) / c); j <= Math.floor(Math.max(y0, y1) / c); j++) { const k = q + "," + j, a = m.get(k); if (a) a.push(i); else m.set(k, [i]); } } });
  return {segs, c, m};
}
const dSeg = (p, s) => { const dx = s[2] - s[0], dy = s[3] - s[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - s[0]) * dx + (p[1] - s[1]) * dy) / l)) : 0; return Math.hypot(p[0] - s[0] - t * dx, p[1] - s[1] - t * dy); };
function nearLine(ix, p, u, tol){   // a line of ix through p, running the same way (u), within tol
  const c = ix.c; for (let i = Math.floor((p[0] - tol) / c); i <= Math.floor((p[0] + tol) / c); i++) for (let j = Math.floor((p[1] - tol) / c); j <= Math.floor((p[1] + tol) / c); j++) { const L = ix.m.get(i + "," + j); if (!L) continue;
    for (const q of L) { const s = ix.segs[q], l = Math.hypot(s[2] - s[0], s[3] - s[1]); if (!l) continue; if (l > 2 * tol && Math.abs((s[2] - s[0]) * u[1] - (s[3] - s[1]) * u[0]) / l > 0.26) continue; if (dSeg(p, s) <= tol) return true; } }
  return false;
}
/* the length of ix's lines within r of the paths, and how much of it the other sheet does not have.
   to: a point of this sheet on the other one, with its direction. step, tol in this sheet's points / the other's */
function missing(ix, paths, r, other, to, tol, step, along){   // along: only the lines that run with the path (a partition that meets a wall is not the wall)
  const seen = new Set(), c = ix.c; let all = 0, off = 0; const where = [];
  const cells = new Set(); paths.forEach(P => { for (let j = 0; j < Math.max(1, P.length - 1); j++) { const a = P[j], b = P[Math.min(j + 1, P.length - 1)], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (c * 0.5)));
    for (let q = 0; q < n; q++) { const x = a[0] + (b[0] - a[0]) * q / n, y = a[1] + (b[1] - a[1]) * q / n, X = a[0] + (b[0] - a[0]) * (q + 1) / n, Y = a[1] + (b[1] - a[1]) * (q + 1) / n;
      for (let i = Math.floor((Math.min(x, X) - r) / c); i <= Math.floor((Math.max(x, X) + r) / c); i++) for (let m = Math.floor((Math.min(y, Y) - r) / c); m <= Math.floor((Math.max(y, Y) + r) / c); m++) cells.add(i + "," + m); } } });
  const legs = []; paths.forEach(P => { if (P.length === 1) legs.push([P[0][0], P[0][1], P[0][0], P[0][1]]); else for (let j = 0; j + 1 < P.length; j++) legs.push([P[j][0], P[j][1], P[j + 1][0], P[j + 1][1]]); });
  cells.forEach(k => (ix.m.get(k) || []).forEach(i => seen.add(i)));
  seen.forEach(i => { const s = ix.segs[i], l = Math.hypot(s[2] - s[0], s[3] - s[1]); if (l < 0.05) return; const n = Math.max(1, Math.round(l / step)), u = [(s[2] - s[0]) / l, (s[3] - s[1]) / l], w = l / n;
    for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, p = [s[0] + (s[2] - s[0]) * t, s[1] + (s[3] - s[1]) * t]; let nr = false; for (const g of legs) if (dSeg(p, g) <= r && (!along || Math.abs((g[2] - g[0]) * u[1] - (g[3] - g[1]) * u[0]) <= 0.26 * Math.hypot(g[2] - g[0], g[3] - g[1]))) { nr = true; break; } if (!nr) continue;
      all += w; const q = to(p, u); if (!nearLine(other, q.p, q.u, tol)) { off += w; if (where.length < 400) where.push(q.on); } } });
  return {all, off, where};
}
/* paths: the measurement's own lines on the old sheet ([[p, p, …], …], a lone point for a count). o: {old, neu: linesIx, T, r: how far
   round it matters (old pts), tol: how far a line may be off (new pts), k: points in a foot on the old sheet, slack: ft let pass,
   along: a run (only the lines that run with it are looked at),
   inside: an outline (old pts) whose middle is looked at too: a column, a duct or a partition drawn in it since}.
   -> {same, off: ft of line that differ, all: ft looked at, was: of them on the old sheet, ink: false when nothing is drawn there on the old sheet, inOff: ft that
   differ inside, where} */
const inPoly = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
function insideOff(ix, P, away, other, to, tol, step){   // ft (points) of ix's lines inside the outline P, more than `away` from it, that the other sheet does not have
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]), c = ix.c, seen = new Set(), where = []; let off = 0;
  for (let i = Math.floor(Math.min(...xs) / c); i <= Math.floor(Math.max(...xs) / c); i++) for (let j = Math.floor(Math.min(...ys) / c); j <= Math.floor(Math.max(...ys) / c); j++) (ix.m.get(i + "," + j) || []).forEach(q => seen.add(q));
  seen.forEach(i => { const s = ix.segs[i], l = Math.hypot(s[2] - s[0], s[3] - s[1]); if (l < 0.05) return; const n = Math.max(1, Math.round(l / step)), u = [(s[2] - s[0]) / l, (s[3] - s[1]) / l], w = l / n;
    for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, p = [s[0] + (s[2] - s[0]) * t, s[1] + (s[3] - s[1]) * t], q = to(p, u); if (nearLine(other, q.p, q.u, tol) || !inPoly(p, P)) continue;
      let by = false; for (let e = 0; e < P.length && !by; e++) { const a = P[e], b = P[(e + 1) % P.length]; by = dSeg(p, [a[0], a[1], b[0], b[1]]) <= away; } if (by) continue; off += w; if (where.length < 400) where.push(q.on); } });
  return {off, where};
}
/* the ft of hatch in the band round the paths on the old sheet and on the new one: a block wall made concrete keeps its lines */
export function hatchOf(paths, o){
  const none = {segs: [], c: 12, m: new Map()}, f = p => ({p, u: [1, 0], on: p}), st = Math.max(0.6, o.k * 0.1);
  return [missing(o.old, paths, o.r, none, f, 1, st).all / o.k, missing(o.neu, paths.map(P => P.map(p => apply(o.T, p))), o.r * o.T.k, none, f, 1, st * o.T.k).all / (o.k * o.T.k)];
}
export function sameUnder(paths, o){
  const T = o.T, dir = (u, f) => { const a = f([0, 0]), b = f(u), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, fw = p => apply(T, p), bw = p => back(T, p), step = Math.max(0.6, o.k * 0.1);
  const a = missing(o.old, paths, o.r, o.neu, (p, u) => ({p: fw(p), u: dir(u, fw), on: fw(p)}), o.tol, step, o.along);
  const b = missing(o.neu, paths.map(P => P.map(fw)), o.r * T.k, o.old, (p, u) => ({p: bw(p), u: dir(u, bw), on: p}), o.tol / T.k, step * T.k, o.along);
  const off = (a.off + b.off / T.k) / o.k, all = (a.all + b.all / T.k) / o.k, ink = a.all / o.k > 0.5;
  const lim = o.slack == null ? 0.35 : o.slack, out = {same: ink && off <= lim, off, all, was: a.all / o.k, ink, inOff: 0, where: a.where.concat(b.where)};
  if (o.inside && ink) { const c = insideOff(o.old, o.inside, o.r, o.neu, (p, u) => ({p: fw(p), u: dir(u, fw), on: fw(p)}), o.tol, step), d = insideOff(o.neu, o.inside.map(fw), o.r * T.k, o.old, (p, u) => ({p: bw(p), u: dir(u, bw), on: p}), o.tol / T.k, step * T.k);
    out.inOff = (c.off + d.off / T.k) / o.k; if (out.inOff > 2 * lim) { out.same = false; out.where = out.where.concat(c.where, d.where); } }
  return out;
}
/* the tag by a mark (a door's D1 beside its count): the nearest short word with a letter in it within r of p on the old sheet, and
   what is written at the same place on the new one */
export function tagSame(p, r, TA, TB, T){
  const isTag = t => { const s = clean(t.s); return s.length <= 8 && /[A-Z]/.test(s) && !/['"]\s*-?\s*\d|\bX\b/.test(s); };
  const near = (L, at, lim) => { let b = null; L.forEach(t => { if (!isTag(t)) return; const m = mid(t), d = Math.hypot(m[0] - at[0], m[1] - at[1]); if (d <= lim && (!b || d < b.d)) b = {t, m, d}; }); return b; };
  const a = near(TA, p, r); if (!a) { const b0 = near(TB, apply(T, p), 0.6 * r * T.k); return b0 ? {same: false, was: "", now: b0.t.s} : {same: true}; }
  const at = apply(T, a.m), want = clean(a.t.s), lim = Math.max(1.5 * (a.t.h || 6) * T.k, 0.3 * r * T.k), L = TB.filter(t => { const m = mid(t); return Math.hypot(m[0] - at[0], m[1] - at[1]) <= lim; });
  if (L.some(t => clean(t.s) === want)) return {same: true, was: a.t.s, now: a.t.s};
  const b = near(TB, at, lim); return {same: false, was: a.t.s, now: b ? b.t.s : ""};
}
/* a measurement's own name (BED ROOM) still written inside its outline: null when it was not written there before */
export function nameSame(label, P, TA, TB, T){
  const w = clean(label).split(/[^A-Z0-9]+/).filter(x => /[A-Z]{3}/.test(x)); if (!w.length) return null;
  const txt = (L, O) => " " + L.filter(t => inPoly(mid(t), O)).map(t => clean(t.s)).join(" ") + " ", has = s => w.every(x => s.includes(x)), a = txt(TA, P); if (!has(a)) return null; const b = txt(TB, P.map(p => apply(T, p)));
  return {same: has(b), now: b.trim().split(/\s+/).filter(x => /[A-Z]{3}/.test(x)).slice(0, 4).join(" ")};
}
