/* ZD PDF Takeoff — measurement engine: the deterministic geometry and QS formulas, no DOM and no app state, so every function
   can be unit-tested in Node (tools/test_takeoff_measure.js). Loaded by takeoff.js with its own ?v= (as cad.js and trace.js).

   Units. Geometry comes in page points (pt) with the page's scale k in pt per ft; results are in feet: ft (Rft), Sft, Cft. Metric
   and weight units are converted with exact factors (NIST SP 811). Nothing is rounded here — rounding is for display only (fmt).

   Rules. A formula never assumes an input: a wall finish without a height, a volume without a thickness, an opening without a size
   is not worked out — the result lists what is missing (missing: [...]) and its value is null. Deductions at or under the
   threshold are listed but not deducted, saying so (the house rule: masonry and plaster 1.00 Sft, formwork 5.00 Sft, concrete
   0.50 cft). Every result carries its formula as printed, its inputs and its unit, for the measurement sheet's audit trail.
   An outline that is not a valid boundary (validatePolygon: sides crossing or touching, no area) gives no area and no volume —
   value null, the fault in missing — never a figure that looks like a quantity. */

export const FT_M = 0.3048, SFT_M2 = 0.09290304, CFT_M3 = 0.028316846592, KG_TON = 1000;   // exact; "ton" = metric tonne (Pakistan steel)
export const UNITS = {
  ft: {to: "m", f: FT_M}, Rft: {to: "m", f: FT_M}, Sft: {to: "m2", f: SFT_M2}, Cft: {to: "m3", f: CFT_M3}, cft: {to: "m3", f: CFT_M3},
  m: {to: "ft", f: 1 / FT_M}, m2: {to: "Sft", f: 1 / SFT_M2}, m3: {to: "Cft", f: 1 / CFT_M3}, kg: {to: "ton", f: 1 / KG_TON}, ton: {to: "kg", f: KG_TON}, No: {to: "No", f: 1}, Nos: {to: "Nos", f: 1}};
/* v in unit `from` -> unit `to` (ft/Rft ↔ m, Sft ↔ m2, Cft ↔ m3, kg ↔ ton, mm / cm / in ↔ ft); throws on an unknown pair rather than guess */
export function convert(v, from, to){
  if (from === to) return v;
  const LEN = {ft: 1, Rft: 1, m: 1 / FT_M, mm: 1 / 304.8, cm: 1 / 30.48, in: 1 / 12}, AREA = {Sft: 1, m2: 1 / SFT_M2}, VOL = {Cft: 1, cft: 1, m3: 1 / CFT_M3}, MASS = {kg: 1, ton: KG_TON};
  for (const T of [LEN, AREA, VOL, MASS]) if (from in T && to in T) return v * T[from] / T[to];
  throw new Error("no conversion from " + from + " to " + to);
}
/* display rounding only: dp decimals (3 for ft / Sft / Cft as the sheet prints, 0 for Nos) */
export const fmt = (v, dp = 3) => v == null || !isFinite(v) ? "—" : (Math.round(v * 10 ** dp) / 10 ** dp).toFixed(dp);

/* ------------------------------------------------------------------ geometry (page points) */
export const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export function signedArea(P){ let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
export const polyArea = P => Math.abs(signedArea(P));
export const perimeter = P => P.reduce((s, p, i) => s + dist(p, P[(i + 1) % P.length]), 0);
export const polylineLength = P => P.slice(1).reduce((s, p, i) => s + dist(P[i], p), 0);
/* a polygon cut along a drawn line (two points or more) -> its pieces, or [the polygon] when the line does not go right across it.
   An end left inside is carried on, up to `reach` (pt), to the side in front of it; what the line does outside the polygon does not
   matter. The pieces add up to the polygon: the cut takes nothing */
export function splitRing(P, line, reach = 0){
  const E = 1e-7, inP = (p, Q) => { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) { const a = Q[i], b = Q[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const L = (line || []).filter((p, i) => !i || dist(p, line[i - 1]) > 1e-6).map(p => [p[0], p[1]]); if (L.length < 2 || !P || P.length < 3) return [P];
  const on = p => P.some((a, i) => { const b = P[(i + 1) % P.length], l = dist(a, b); if (l < E) return false; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l / l)); return Math.hypot(a[0] + t * (b[0] - a[0]) - p[0], a[1] + t * (b[1] - a[1]) - p[1]) < 1e-4; });
  const carry = (e, prev) => { if (!(reach > 0) || !inP(e, P) || on(e)) return e; const l = dist(prev, e), u = [(e[0] - prev[0]) / l, (e[1] - prev[1]) / l]; let best = null;
    P.forEach((a, i) => { const b = P[(i + 1) % P.length], v = [b[0] - a[0], b[1] - a[1]], d = u[0] * v[1] - u[1] * v[0]; if (Math.abs(d) < 1e-12) return; const t = ((a[0] - e[0]) * v[1] - (a[1] - e[1]) * v[0]) / d, w = ((a[0] - e[0]) * u[1] - (a[1] - e[1]) * u[0]) / d; if (t > 0 && t <= reach && w >= -E && w <= 1 + E && (best == null || t < best)) best = t; });
    return best == null ? e : [e[0] + u[0] * (best + 1e-3), e[1] + u[1] * (best + 1e-3)]; };
  const M = L.map(p => p.slice()); M[0] = carry(L[0], L[1]); M[M.length - 1] = carry(L[L.length - 1], L[L.length - 2]);
  const X = []; for (let i = 0; i + 1 < M.length; i++) { const a = M[i], b = M[i + 1], u = [b[0] - a[0], b[1] - a[1]];
    P.forEach((p, j) => { const q = P[(j + 1) % P.length], v = [q[0] - p[0], q[1] - p[1]], d = u[0] * v[1] - u[1] * v[0]; if (Math.abs(d) < 1e-12) return; const t = ((p[0] - a[0]) * v[1] - (p[1] - a[1]) * v[0]) / d, w = ((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]) / d;
      if (t >= -E && t <= 1 + E && w >= -E && w <= 1 + E) X.push({s: i + t, j, w: Math.max(0, Math.min(1, w)), p: [a[0] + t * u[0], a[1] + t * u[1]]}); }); }
  X.sort((a, b) => a.s - b.s); const K = X.filter((x, i) => !i || dist(x.p, X[i - 1].p) > 1e-5);
  const at = s0 => { const i = Math.min(M.length - 2, Math.floor(s0)), t = s0 - i; return [M[i][0] + t * (M[i + 1][0] - M[i][0]), M[i][1] + t * (M[i + 1][1] - M[i][1])]; };
  for (let n = 0; n + 1 < K.length; n++) { const a = K[n], b = K[n + 1], bends = []; for (let i = Math.floor(a.s) + 1; i < b.s - E; i++) if (i > a.s + E) bends.push(i);
    const st = [a.s, ...bends, b.s], mids = st.slice(1).map((v, i) => at((v + st[i]) / 2)); if (!mids.every(m => inP(m, P) && !on(m))) continue;   // (outside, or along a side: no cut)
    const mid = bends.map(at), walk = (f, g) => { const out = []; let j = f.j, first = true; if (f.j === g.j && g.w > f.w) return out; for (let q = 0; q <= P.length; q++) { if (!first && j === g.j) break; first = false; j = (j + 1) % P.length; out.push(P[j]); if (j === g.j) break; } return out; };
    const tidy = Q => Q.filter((p, i) => dist(p, Q[(i + 1) % Q.length]) > 1e-5), A = tidy([a.p, ...walk(a, b), b.p, ...mid.slice().reverse()]), B = tidy([b.p, ...walk(b, a), a.p, ...mid]);
    if (A.length < 3 || B.length < 3 || polyArea(A) < 1e-6 || polyArea(B) < 1e-6) continue;
    return splitRing(A, line, reach).concat(splitRing(B, line, reach)); }
  return [P];
}
/* each side's length (closed: n sides; open: n - 1 legs) */
export const sides = (P, closed) => (closed ? P : P.slice(0, -1)).map((p, i) => dist(p, P[(i + 1) % P.length]));
function segInter(a, b, c, d, eps){   // -> "cross" (proper), "touch" (an end on the other, or collinear overlap), or null
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const on = (p, q, r) => Math.min(p[0], q[0]) - eps <= r[0] && r[0] <= Math.max(p[0], q[0]) + eps && Math.min(p[1], q[1]) - eps <= r[1] && r[1] <= Math.max(p[1], q[1]) + eps;
  const L = Math.max(dist(a, b), dist(c, d), 1e-12), d1 = o(c, d, a) / L, d2 = o(c, d, b) / L, d3 = o(a, b, c) / L, d4 = o(a, b, d) / L;
  if (((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) && ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))) return "cross";
  if ((Math.abs(d1) <= eps && on(c, d, a)) || (Math.abs(d2) <= eps && on(c, d, b)) || (Math.abs(d3) <= eps && on(a, b, c)) || (Math.abs(d4) <= eps && on(a, b, d))) return "touch";
  return null;
}
/* a closed outline checked as a room boundary: at least 3 corners, a real area, no side crossing or touching another (a figure
   of eight, a side doubling back on itself), no repeated corner, no zero-length side. eps: page units treated as one point.
   -> {ok, issues: [{type, at, why}]} */
export function validatePolygon(P, eps = 1e-6){
  const issues = [], n = P ? P.length : 0;
  if (n < 3) return {ok: false, issues: [{type: "open", at: null, why: "fewer than 3 corners — not a closed outline"}]};
  if (polyArea(P) <= eps * eps) issues.push({type: "degenerate", at: null, why: "no area — the corners lie on one line"});
  for (let i = 0; i < n; i++) if (dist(P[i], P[(i + 1) % n]) <= eps) issues.push({type: "repeat", at: i, why: "corner " + (i + 1) + " repeats the next one"});
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (j === i + 1 || (i === 0 && j === n - 1)) continue;   // neighbouring sides share a corner
    const r = segInter(P[i], P[(i + 1) % n], P[j], P[(j + 1) % n], eps);
    if (r) issues.push({type: r === "cross" ? "self-cross" : "self-touch", at: [i, j], why: "side " + (i + 1) + " " + (r === "cross" ? "crosses" : "touches") + " side " + (j + 1)});
  }
  return {ok: !issues.length, issues};
}
/* an outline as worked: a corner on top of the one before it (a double click, the first corner clicked again to close it) is
   dropped — it changes no area — so what validatePolygon then finds is a fault of the outline itself */
export function dropRepeats(P, eps = 1e-6){
  const out = []; (P || []).forEach(p => { if (!out.length || dist(out[out.length - 1], p) > eps) out.push(p); });
  while (out.length > 1 && dist(out[0], out[out.length - 1]) <= eps) out.pop();
  return out;
}
/* what an outline that is not a valid boundary needs, as a result's missing list says it */
function geomNeeds(what, v){
  const t = new Set(v.issues.map(x => x.type)), cr = v.issues.filter(x => x.type === "self-cross" || x.type === "self-touch");
  return [t.has("open") ? what + " with 3 corners or more" : "", t.has("degenerate") ? what + " with an area (its corners lie on one line)" : "",
    cr.length ? what + " whose sides do not cross or touch (" + cr.slice(0, 3).map(x => x.why).join("; ") + (cr.length > 3 ? "; …" : "") + ")" : ""].filter(Boolean);
}
const inPoly = (q, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const segDist = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L)) : 0; return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy); };
/* the outline H lies inside O (on its sides counts: a shaft against the wall): every corner in or on O, and no side of H crossing one of O */
function within(H, O, eps){
  const on = q => O.some((a, i) => segDist(q, a, O[(i + 1) % O.length]) <= eps);
  return H.every(q => on(q) || inPoly(q, O)) && !H.some((a, i) => O.some((c, j) => segInter(a, H[(i + 1) % H.length], c, O[(j + 1) % O.length], eps) === "cross"));
}
/* the turn at each corner, in degrees off the nearest of 0 / 90 / 180: a square room has 0 everywhere */
export function cornerDeviation(P){
  const n = P.length; return P.map((p, j) => { const a = P[(j + n - 1) % n], b = P[(j + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]];
    const t = Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) * 180 / Math.PI); return Math.min(Math.abs(t - 90), t, Math.abs(t - 180)); });
}
/* two straight pieces lying on one another (within tolDist page units and tolDeg degrees): the length they share, else 0 —
   a wall run measured twice */
export function collinearOverlap(a, b, c, d, tolDist, tolDeg = 1){
  const La = dist(a, b), Lc = dist(c, d); if (!La || !Lc) return 0;
  const u = [(b[0] - a[0]) / La, (b[1] - a[1]) / La], w = [(d[0] - c[0]) / Lc, (d[1] - c[1]) / Lc];
  if (Math.abs(u[0] * w[1] - u[1] * w[0]) > Math.sin(tolDeg * Math.PI / 180)) return 0;
  const off = p => Math.abs((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]); if (off(c) > tolDist || off(d) > tolDist) return 0;
  const t = p => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1], t0 = Math.max(0, Math.min(t(c), t(d))), t1 = Math.min(La, Math.max(t(c), t(d)));
  return Math.max(0, t1 - t0);
}
/* runs (polylines, page units) that lie on one another: [{i, j, shared}] with shared in page units over tol */
export function runOverlaps(runs, tolDist, minShared){
  const out = [], segs = runs.map(r => r.slice(1).map((p, k) => [r[k], p]));
  for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) { let s = 0;
    segs[i].forEach(([a, b]) => segs[j].forEach(([c, d]) => { s += collinearOverlap(a, b, c, d, tolDist); }));
    if (s > minShared) out.push({i, j, shared: s}); }
  return out;
}
/* count points closer than tol to one already counted: the same object marked twice */
export function duplicatePoints(pts, tol){ const dup = []; pts.forEach((p, i) => { for (let j = 0; j < i; j++) if (dist(p, pts[j]) < tol) { dup.push([j, i]); break; } }); return dup; }

/* ------------------------------------------------------------------ scale */
/* two clicked points (pt) and the length they span on the ground -> pt per ft. unit: ft | in | m | mm | cm. A span shorter than
   72 pt (1 inch of paper) or under 4 ft on the ground magnifies the click error: warned, not refused */
export function calibrate(p, q, length, unit = "ft"){
  const d = dist(p, q), ft = convert(+length, unit, "ft");
  if (!(d > 0) || !(ft > 0)) return {err: "two different points and a length above zero are needed"};
  const warn = [];
  if (d < 72) warn.push("the two points are under 1 inch apart on the paper — a click off by one screen pixel changes the scale by over 1 %; calibrate on a longer dimension");
  if (ft < 4) warn.push("the known length is under 4 ft — use the longest dimension you can find");
  return {ptPerFt: d / ft, spanPt: d, lengthFt: ft, warn};
}
/* a scale checked against more known dimensions: each [{pt, ft}] measured at k; the worst disagreement in % and whether it is
   within tolPct (1 % — Bluebeam's own advice is to check a second dimension after calibrating) */
export function checkScale(k, dims, tolPct = 1){
  const rows = dims.map(d => { const got = d.pt / k, err = 100 * (got - d.ft) / d.ft; return {ref: d.ft, got, errPct: err, ok: Math.abs(err) <= tolPct}; });
  const worst = rows.reduce((m, r) => Math.max(m, Math.abs(r.errPct)), 0);
  return {ok: rows.length > 0 && rows.every(r => r.ok), worstPct: worst, rows, tolPct};
}

/* ------------------------------------------------------------------ QS quantities (feet in, feet out) */
const need = (o, keys) => keys.filter(k => !(o[k] > 0));
const res = (value, unit, formula, inputs, extra) => Object.assign({value, unit, formula, inputs, missing: []}, extra || {});
const miss = (unit, formula, inputs, missing) => ({value: null, unit, formula, inputs, missing});
/* openings / deductions [{w, h, nos, name}] in ft against a threshold (Sft each): those at or under it are listed, not deducted */
function deduct(list, threshold, factor){
  const rows = (list || []).map(o => { const nos = +o.nos || 1, a = (+o.w || 0) * (+o.h || 0), below = a <= threshold;
    return {name: o.name || "", nos, w: +o.w || 0, h: +o.h || 0, each: a * (factor || 1), qty: below ? 0 : nos * a * (factor || 1), below, why: below ? "at or under " + threshold + " Sft — not deducted (house rule)" : ""}; });
  const bad = rows.filter(r => !(r.w > 0) || !(r.h > 0)).map(r => "opening size (" + (r.name || "unnamed") + ")");
  return {rows, total: rows.reduce((s, r) => s + r.qty, 0), bad};
}
/* room floor area: the outline (pt) at k pt per ft, less voids (outlines inside it). An outline that is not a valid boundary —
   open, no area, its sides crossing or touching — gives no area (value null, what it needs in missing), never a figure: by
   coordinates a figure of eight is the difference of its two halves, not their sum. The same for a void that is not a valid
   boundary or not inside the room. A corner repeating the one before it is dropped first (it changes no area). */
export function roomArea(outline, k, voids = []){
  const f = "Σ(xᵢ·yᵢ₊₁ − xᵢ₊₁·yᵢ) ÷ 2 ÷ k²" + (voids.length ? " − voids" : "");
  if (!(k > 0)) return miss("Sft", "area by coordinates ÷ k²", {k}, ["page scale"]);
  const eps = 1e-6 * k, O = dropRepeats(outline, eps), v = validatePolygon(O, eps), H = (voids || []).map(h => dropRepeats(h, eps)), hv = H.map(h => validatePolygon(h, eps));
  const bad = geomNeeds("an outline", v);
  hv.forEach((x, i) => bad.push(...geomNeeds("void " + (i + 1), x)));
  if (v.ok) H.forEach((h, i) => { if (hv[i].ok && !within(h, O, eps)) bad.push("void " + (i + 1) + " inside the room's outline"); });
  if (bad.length) return Object.assign(miss("Sft", f, {k, corners: O.length}, bad), {valid: v, voidsValid: hv});
  const gross = polyArea(O) / k / k, ded = H.reduce((s, h) => s + polyArea(h) / k / k, 0);
  return res(gross - ded, "Sft", f, {k, corners: O.length}, {gross, deductions: ded, perimeter: perimeter(O) / k, valid: v});
}
/* a wall's length on the sheet: the sum of its legs (pt) at k */
export function wallLength(runs, k){
  if (!(k > 0)) return miss("ft", "Σ legs ÷ k", {k}, ["page scale"]);
  const legs = runs.flatMap(r => sides(r, false).map(d => d / k)); return res(legs.reduce((s, v) => s + v, 0), "ft", "Σ legs ÷ k", {k, legs: legs.length}, {legs});
}
/* wall finish (plaster / paint): face length × height × faces, less openings over the threshold (1.00 Sft) */
export function wallFinishArea(o){
  const m = need(o, ["length", "height"]); if (m.length) return miss("Sft", "faces × L × H − openings", o, m.map(x => x === "height" ? "wall height H (never assumed)" : "face length"));
  const faces = +o.faces || 1, gross = faces * o.length * o.height, d = deduct(o.openings, o.threshold == null ? 1 : +o.threshold, faces);
  if (d.bad.length) return miss("Sft", "faces × L × H − openings", o, d.bad);
  return res(gross - d.total, "Sft", `${faces} × ${fmt(o.length)} × ${fmt(o.height)} − openings`, o, {gross, deductions: d.total, openings: d.rows});
}
/* masonry: length × height × thickness, less openings (w × h × thickness) over the threshold (1.00 Sft of face) */
export function masonryVolume(o){
  const m = need(o, ["length", "height", "thickness"]); if (m.length) return miss("Cft", "L × H × T − openings × T", o, m.map(x => x === "height" ? "wall height H (never assumed)" : x === "thickness" ? "wall thickness T (never assumed)" : "length"));
  const gross = o.length * o.height * o.thickness, d = deduct(o.openings, o.threshold == null ? 1 : +o.threshold, o.thickness);
  if (d.bad.length) return miss("Cft", "L × H × T − openings × T", o, d.bad);
  return res(gross - d.total, "Cft", `${fmt(o.length)} × ${fmt(o.height)} × ${fmt(o.thickness)} − openings`, o, {gross, deductions: d.total, openings: d.rows});
}
/* slab: its outline's area less the openings through it the user has CONFIRMED (shafts, stair voids) — an unconfirmed opening is
   listed, never deducted. Areas in Sft; thickness gives Cft (never assumed) */
export function slabArea(o){
  const conf = (o.openings || []).filter(x => x.confirmed), unconf = (o.openings || []).filter(x => !x.confirmed), thr = o.threshold == null ? 0 : +o.threshold;
  if (!(o.area > 0)) return miss("Sft", "slab outline − confirmed openings", o, ["slab outline"]);
  const rows = conf.map(x => ({name: x.name || "", area: +x.area || 0, below: (+x.area || 0) <= thr})), ded = rows.reduce((s, r) => s + (r.below ? 0 : r.area), 0);
  const out = res(o.area - ded, "Sft", "slab outline − confirmed openings", o, {gross: o.area, deductions: ded, openings: rows, unconfirmed: unconf.map(x => x.name || "opening")});
  if (o.thickness > 0) { out.volume = out.value * o.thickness; out.volumeUnit = "Cft"; } else out.volumeMissing = "slab thickness T (never assumed)";
  return out;
}
/* concrete: plan area × depth, or section (b × d, ft) × length; openings over 0.50 cft deducted */
export function concreteVolume(o){
  if (o.area != null) { const m = need(o, ["area", "depth"]); if (m.length) return miss("Cft", "A × D", o, m.map(x => x === "depth" ? "depth / thickness (never assumed)" : "plan area"));
    return res(o.area * o.depth, "Cft", `${fmt(o.area)} × ${fmt(o.depth)}`, o); }
  const m = need(o, ["b", "d", "length"]); if (m.length) return miss("Cft", "b × d × L", o, m.map(x => x === "length" ? "member length" : "section size " + x + " (never assumed)"));
  return res(o.b * o.d * o.length, "Cft", `${fmt(o.b)} × ${fmt(o.d)} × ${fmt(o.length)}`, o);
}
/* formwork of a slab: soffit area + edge (perimeter × depth); openings in the soffit over 5.00 Sft deducted (house rule) */
export function slabFormwork(o){
  const m = need(o, ["area", "perimeter", "depth"]); if (m.length) return miss("Sft", "soffit + perimeter × D", o, m.map(x => x === "depth" ? "slab depth D (never assumed)" : x));
  const d = (o.openings || []).map(x => ({name: x.name || "", area: +x.area || 0})).map(x => Object.assign(x, {below: x.area <= 5})), ded = d.reduce((s, x) => s + (x.below ? 0 : x.area), 0);
  return res(o.area - ded + o.perimeter * o.depth, "Sft", `${fmt(o.area)} − openings + ${fmt(o.perimeter)} × ${fmt(o.depth)}`, o, {soffit: o.area - ded, edges: o.perimeter * o.depth, openings: d});
}
/* ------------------------------------------------------------------ earthworks: cut and fill from spot levels */
/* Delaunay triangles of points [[x, y], …] (Bowyer–Watson) -> [[i, j, k], …]; fewer than 3 points, or all on one line, give [] */
export function delaunay(P){
  const n = P.length; if (n < 3) return [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; P.forEach(p => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
  const d = Math.max(x1 - x0, y1 - y0) || 1, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const V = P.map(p => [p[0] - mx, p[1] - my]).concat([[-20 * d, -d], [0, 20 * d], [20 * d, -d]]);   // (worked about the middle: smaller numbers, less rounding)
  const circ = v => { const [A, B, C] = v.map(i => V[i]), D = 2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1]));
    if (Math.abs(D) < 1e-12 * d * d) return {x: 0, y: 0, r2: Infinity};   // three points on a line: always replaced
    const a2 = A[0] * A[0] + A[1] * A[1], b2 = B[0] * B[0] + B[1] * B[1], c2 = C[0] * C[0] + C[1] * C[1];
    const x = (a2 * (B[1] - C[1]) + b2 * (C[1] - A[1]) + c2 * (A[1] - B[1])) / D, y = (a2 * (C[0] - B[0]) + b2 * (A[0] - C[0]) + c2 * (B[0] - A[0])) / D;
    return {x, y, r2: (A[0] - x) ** 2 + (A[1] - y) ** 2}; };
  let T = [{v: [n, n + 1, n + 2]}]; T[0].c = circ(T[0].v);
  for (let i = 0; i < n; i++) {
    const p = V[i], bad = [], keep = [];
    T.forEach(t => ((p[0] - t.c.x) ** 2 + (p[1] - t.c.y) ** 2 < t.c.r2 ? bad : keep).push(t));
    const E = new Map();   // the hole's edges: those of one bad triangle only
    bad.forEach(t => [[0, 1], [1, 2], [2, 0]].forEach(([a, b]) => { const u = t.v[a], w = t.v[b], key = u < w ? u + "," + w : w + "," + u; if (E.has(key)) E.get(key).n++; else E.set(key, {u, w, n: 1}); }));
    T = keep; E.forEach(e => { if (e.n === 1) { const t = {v: [e.u, e.w, i]}; t.c = circ(t.v); T.push(t); } });
  }
  const area2 = v => { const [A, B, C] = v.map(i => V[i]); return (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); };
  return T.filter(t => t.v.every(i => i < n) && Math.abs(area2(t.v)) > 1e-12 * d * d).map(t => t.v);
}
/* the ground level at q from spot levels P (points) with levels Z and their triangles T: the plane through the triangle q is
   in, else (outside the outermost levels) the levels weighted by 1 / distance² -> {z, out} */
export function groundAt(q, P, Z, T){
  for (const [a, b, c] of T) {
    const A = P[a], B = P[b], C = P[c], D = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]); if (!D) continue;
    const u = ((B[1] - C[1]) * (q[0] - C[0]) + (C[0] - B[0]) * (q[1] - C[1])) / D, v = ((C[1] - A[1]) * (q[0] - C[0]) + (A[0] - C[0]) * (q[1] - C[1])) / D, w = 1 - u - v;
    if (u >= -1e-9 && v >= -1e-9 && w >= -1e-9) return {z: u * Z[a] + v * Z[b] + w * Z[c], out: false};
  }
  let s = 0, sw = 0; for (let i = 0; i < P.length; i++) { const d2 = (P[i][0] - q[0]) ** 2 + (P[i][1] - q[1]) ** 2; if (d2 < 1e-18) return {z: Z[i], out: true}; s += Z[i] / d2; sw += 1 / d2; }
  return {z: s / sw, out: true};
}
/* cut and fill over an outline: o = {outline (pt), levels: [{p: [x, y] (pt), z (ft)}], formation (ft), k (pt per ft), cells}.
   The ground between the spot levels is the plane of each triangle of their Delaunay triangulation (a TIN, as a level sheet is
   worked by hand); outside the outermost levels the nearest ones decide, and the share of the area lying there is reported
   (outside). The outline is worked in cells (about 62,500 over its box): cut = Σ (ground − formation) where the ground is above
   the formation, fill = Σ (formation − ground) where it is below, each cell carrying the outline's exact area ÷ the cells. The
   formation level is never assumed. value = cut − fill (Cft). An outline that is not a valid boundary (its sides crossing or
   touching, no area) gives no volume: a figure of eight's area by coordinates is the difference of its halves, its cells both */
export function cutFill(o){
  const k = +o.k, F = o.formation === "" || o.formation == null ? NaN : +o.formation, L = (o.levels || []).filter(l => l && Array.isArray(l.p) && isFinite(+l.z));
  const miss2 = []; if (!(k > 0)) miss2.push("page scale"); if (!(o.outline && o.outline.length >= 3)) miss2.push("the outline");
  if (L.length < 3) miss2.push("3 spot levels or more (" + L.length + " given)"); if (!isFinite(F)) miss2.push("formation level (never assumed)");
  const inputs = {k, levels: L.length, formation: F};
  if (miss2.length) return miss("Cft", "Σ cells (ground − formation) × cell area", inputs, miss2);
  const Oc = dropRepeats(o.outline, 1e-6 * k), v = validatePolygon(Oc, 1e-6 * k);
  if (!v.ok) return Object.assign(miss("Cft", "Σ cells (ground − formation) × cell area", inputs, geomNeeds("an outline", v)), {valid: v});
  const ft = p => [p[0] / k, p[1] / k], O = Oc.map(ft), Pt = [], Z = [];
  L.forEach(l => { const q = ft(l.p); if (Pt.some(x => Math.hypot(x[0] - q[0], x[1] - q[1]) < 1e-6)) return; Pt.push(q); Z.push(+l.z); });   // two levels on one point: the first
  const T = delaunay(Pt); if (!T.length) return miss("Cft", "Σ cells (ground − formation) × cell area", inputs, ["spot levels not all on one line"]);
  const A = polyArea(O); let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity; O.forEach(p => { bx0 = Math.min(bx0, p[0]); by0 = Math.min(by0, p[1]); bx1 = Math.max(bx1, p[0]); by1 = Math.max(by1, p[1]); });
  const s = Math.max(Math.sqrt((bx1 - bx0) * (by1 - by0) / (+o.cells || 62500)), 1e-3), nx = Math.max(1, Math.ceil((bx1 - bx0) / s)), ny = Math.max(1, Math.ceil((by1 - by0) / s));
  const sx = (bx1 - bx0) / nx, sy = (by1 - by0) / ny;   // a whole number of cells across the box each way: a plane comes out exact
  let cut = 0, fill = 0, n = 0, out = 0, zl = Infinity, zh = -Infinity;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = bx0 + (i + 0.5) * sx, y = by0 + (j + 0.5) * sy;
    if (!inPoly([x, y], O)) continue; n++; const g = groundAt([x, y], Pt, Z, T); if (g.out) out++;
    zl = Math.min(zl, g.z); zh = Math.max(zh, g.z); const d = g.z - F; if (d > 0) cut += d; else fill -= d;
  }
  if (!n) return miss("Cft", "Σ cells (ground − formation) × cell area", inputs, ["an outline larger than one cell"]);
  cut *= A / n; fill *= A / n;
  return res(cut - fill, "Cft", "Σ cells (ground − formation) × cell area, ground from the TIN of the spot levels", inputs,
    {cut, fill, area: A, cells: n, cell: [sx, sy], outside: out / n, triangles: T.length, ground: [zl, zh], depthCut: cut / A, depthFill: fill / A});
}
/* objects counted: distinct points (marks closer than tol are one), the reviewed ones apart. found 0 is "none found", not a
   verified zero — that needs the user to confirm the page was looked over */
export function countObjects(pts, tol, reviewed){
  const dup = duplicatePoints(pts, tol), n = pts.length - dup.length;
  return {value: n, unit: "No", duplicates: dup, reviewed: reviewed ? Math.min(+reviewed, n) : 0, verifiedZero: false, status: n ? "counted" : "none found (not a verified zero)"};
}

/* ---- beam labels ----
   beamLabel("B1 (9"x18")") -> {mark: "B1", names: ["B1"], size: [9, 18]} | {mark: "", size} for a size by itself | null.
   size is in inches, as written (which figure is the width is for the drawing to say); mm: true when it was in millimetres.
   Read: B1 12x24 · B1-12x18 · B1 [12x24] · B1 (1'-0"x2'-0") · B1 (300x600) · RB-1 · 2B1 · 1B-02 · B1/B2 · B3 9"x18") with a bracket
   missing · words that say nothing of the mark after it (TYP, INVERTED, RCC …). A column's, a door's, a wall's or a lift's mark (C1, D1,
   W1, V1, LIFT-1) is no beam's: the letters end in B, BM or BEAM, or are G — others only with a size, and never those. */
const NOT_BEAM = /^(c|sc|rc|cc|d|dd|sd|fd|w|cw|sw|rw|lw|sh|v|vt|f|cf|p|pc|s|st|l|lift|t|el|e|r|a|m|n|u|x|k|h|i|j|q|y|z|o)$/i, IS_BEAM = /(^|[a-z])(b|bm|beam)$|^g$/i;
const LN = "\\d+\\s*'\\s*-?\\s*(?:\\d+(?:\\.\\d+)?)?(?:\\s*-?\\s*\\d+/\\d+)?\\s*\"?|\\d+(?:\\.\\d+)?(?:\\s*-?\\s*\\d+/\\d+)?\\s*(?:\"|mm|in(?:ch)?\\b|ft\\b|')?", SZ = "(" + LN + ")\\s*[x×*]\\s*(" + LN + ")";
const LABEL_RX = new RegExp("^(?:rcc\\s+)?((?:\\d{0,2}\\s*[a-z]{1,4}\\s*[-.]?\\s*\\d{1,4}\\s*[a-z]?'?)(?:\\s*[/&,+]\\s*(?:\\d{0,2}[a-z]{1,4}\\s*[-.]?\\s*)?\\d{1,4}\\s*[a-z]?'?){0,5})(?:\\s*[-:=@(\\[]*\\s*" + SZ + "\\s*[)\\]]*)?(?:\\s*[(\\[]?\\s*(?:typ(?:ical)?|inv(?:erted)?|upstand|up|hidden|concealed|flush|rcc|beam|deep)\\b\\.?\\s*[)\\]]?)*$", "i");
const SIZE_RX = new RegExp("^(?:size\\s*[:=]?\\s*)?[(\\[]*\\s*" + SZ + "\\s*[)\\]]*$", "i"), MARK1 = /^(\d{0,2})\s*([a-z]{1,4})\s*[-.]?\s*(\d{1,4}\s*[a-z]?'?)$/i;
function inchesOf(s){   // -> {v, u: "" when no unit is written}
  s = s.trim(); const fr = t => { const m = /^(\d+(?:\.\d+)?)?(?:\s*-?\s*(\d+)\/(\d+))?$/.exec(t.trim()); return m ? (+m[1] || 0) + (m[2] ? m[2] / m[3] : 0) : 0; };
  let m = /^(\d+(?:\.\d+)?)\s*(?:'|ft)\s*-?\s*(.*?)"?$/i.exec(s); if (m) return {v: m[1] * 12 + fr(m[2] || ""), u: "ft"};
  m = /^(.*?)\s*mm$/i.exec(s); if (m) return {v: fr(m[1]) / 25.4, u: "mm"}; m = /^(.*?)\s*("|in(?:ch)?)$/i.exec(s); if (m) return {v: fr(m[1]), u: "in"}; return {v: fr(s), u: ""};
}
function sizeOf(a, b){   // no unit on either: 100 and over is mm, 4 and under feet, else inches; a unit on one is the other's too
  let p = inchesOf(a), q = inchesOf(b), mm = p.u === "mm" || q.u === "mm";
  if (!p.u && !q.u) { if (Math.max(p.v, q.v) >= 100) { mm = true; p.v /= 25.4; q.v /= 25.4; } else if (Math.max(p.v, q.v) <= 4) { p.v *= 12; q.v *= 12; } }
  else [[p, q], [q, p]].forEach(([x, y]) => { if (!x.u) x.v = y.u === "mm" ? x.v / 25.4 : y.u === "ft" && x.v <= 4 ? x.v * 12 : x.v; });
  const s = [p.v, q.v]; return Math.min(...s) >= 2 && Math.min(...s) <= 60 && Math.max(...s) <= 120 ? {size: s, mm} : null;
}
export function beamLabel(s0){
  const s = String(s0 || "").replace(/%%[uo]/gi, "").replace(/[’′`‘]/g, "'").replace(/[”“″]|''/g, "\"").replace(/\s+/g, " ").trim(); if (!s || s.length > 60) return null;
  let m = SIZE_RX.exec(s); if (m) { const z = sizeOf(m[1], m[2]); return z && Math.min(...z.size) <= 36 && Math.max(...z.size) <= 84 ? Object.assign({mark: "", names: []}, z) : null; }   // (3'-6"x8'-0" by itself is a door)
  m = LABEL_RX.exec(s); if (!m) return null; let pre = ""; const names = [];
  for (const q0 of m[1].split(/[/&,+]/)) { const q = q0.trim(), a = MARK1.exec(q); if (a) { pre = a[2]; names.push((a[1] + a[2]).toUpperCase() + (/-/.test(q) ? "-" : "") + a[3].replace(/\s+/g, "").toUpperCase()); } else if (pre && /^\d/.test(q)) names.push(pre.toUpperCase() + q.replace(/\s+/g, "").toUpperCase()); else return null; }
  const lt = names.map(n => /^\d*([A-Z]+)/.exec(n)[1]), z = m[2] ? sizeOf(m[2], m[3]) : null; if (m[2] && !z) return null;
  if (!lt.every(l => IS_BEAM.test(l) || (z && !NOT_BEAM.test(l)))) return null;
  return Object.assign({mark: names.join("/"), names}, z || {size: null});
}
/* a beam schedule on the sheet: three or more marks one under the other (two under a heading "BEAM SCHEDULE"), each with its size on the same line to the right — written as
   one ("12x24"), or as two figures under WIDTH and DEPTH. texts: [{s, x, y, w, h}], x at the text's left, y its line.
   -> {sizes: Map mark -> [w, d] inches (a mark given two sizes: left out), used: Set of the texts read} */
export function beamSchedule(texts){
  const L = texts.map(t => ({t, b: beamLabel(t.s)})), marks = L.filter(q => q.b && q.b.mark && !q.b.size), sizes = new Map(), used = new Set(), bad = new Set(), h0 = t => t.h || 6;
  const head = rx => texts.filter(t => rx.test(String(t.s || "").trim())), WD = head(/^(width|b|w|breadth)\b\.?(\s*\(?.{0,8}\)?)?$/i), DP = head(/^(depth|d|h|height)\b\.?(\s*\(?.{0,8}\)?)?$/i), cx = t => t.x + (t.w || 0) / 2;
  const col = []; marks.slice().sort((a, b) => a.t.x - b.t.x).forEach(q => { const c = col.find(c => Math.abs(c.x - q.t.x) <= 1.2 * h0(q.t) || Math.abs(c.cx - cx(q.t)) <= 0.8 * h0(q.t)); if (c) c.q.push(q); else col.push({x: q.t.x, cx: cx(q.t), q: [q]}); });
  const HD = head(/^(RCC\s+|R\.C\.C\.?\s+)?(BEAMS?\s+(SIZE\s+)?SCHEDULE|SCHEDULE\s+OF\s+(THE\s+)?(RCC\s+|R\.C\.C\.?\s+)?BEAMS?)\b/i), dn = marks.length > 1 && HD.length;
  col.forEach(c => { const t0 = c.q.reduce((a, q) => q.t.y < a.y ? q.t : a, c.q[0].t), least = dn && HD.some(t => t0.y > t.y && t0.y - t.y < 12 * h0(t0) && t0.x + 60 * h0(t0) > t.x && t0.x < t.x + (t.w || 0) + 10 * h0(t0)) ? 2 : 3; if (c.q.length < least) return; const rows = c.q.map(q => { const h = h0(q.t), right = L.filter(z => z.t !== q.t && z.t.x > q.t.x && z.t.x - q.t.x < 60 * h && Math.abs(z.t.y - q.t.y) <= 0.7 * h).sort((a, b) => a.t.x - b.t.x), one = right.find(z => z.b && z.b.size && !z.b.mark), stop = right.findIndex(z => z.b && z.b.mark), cells = stop < 0 ? right : right.slice(0, stop);
      if (one && cells.includes(one)) return {q, size: one.b.size, by: [one.t], dx: one.t.x - q.t.x};
      const under = H => cells.find(z => /^\d+(\.\d+)?\s*("|mm|')?$/.test(String(z.t.s).trim()) && H.some(t => Math.abs(cx(t) - cx(z.t)) <= Math.max(2.5 * h, (t.w || 0) / 2))), w = under(WD), d = under(DP); if (w && d && w !== d) { const z = sizeOf(String(w.t.s), String(d.t.s)); if (z) return {q, size: z.size, by: [w.t, d.t], dx: w.t.x - q.t.x}; }
      return null; }).filter(Boolean);
    const dx = rows.map(r => r.dx).sort((a, b) => a - b)[rows.length >> 1], ok = rows.filter(r => Math.abs(r.dx - dx) <= 4 * h0(r.q.t)); if (ok.length < least || ok.length < 0.6 * c.q.length) return;   // (labels on a plan are not a table: their sizes stand anywhere)
    ok.forEach(r => { used.add(r.q.t); r.by.forEach(t => used.add(t)); r.q.b.names.forEach(n => { const was = sizes.get(n); if (was && (was[0] !== r.size[0] || was[1] !== r.size[1])) bad.add(n); else sizes.set(n, r.size); }); }); });
  bad.forEach(n => sizes.delete(n)); return {sizes, used, twice: [...bad]};
}
