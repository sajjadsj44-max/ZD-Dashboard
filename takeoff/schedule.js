/* Door, window and ventilator schedules read by their headings, and compared with the marks on the plans. Pure functions (no page, no
   DOM), unit-tested by tools/test_takeoff_schedule.js in plain Node.

   readTables(cells, h): cells [{s, x0, x1, y0, y1}] are the level words of a page (y down), h: {tag: s -> mark or null, ft: s -> feet}.
     A table is known by its headings — MARK / TYPE / DOOR NO. with WIDTH, HEIGHT, SIZE, THK or QTY beside it — written along the top (a
     row a mark) or down the left side (a column a mark, as on many of our door sheets). Each value is taken from under its own heading, so
     a height written before the width is still the height.
     -> [{k, w, h, t, qty, floors, how, box, miss: [the headed values with nothing written]}]
   compare(o): what is on the plans against what is in the schedule, every mark both ways -> [{code, k, msg, at}] */
const up = s => String(s || "").toUpperCase().replace(/[’′]/g, "'").replace(/[”″]/g, '"').replace(/\s+/g, " ").trim();
const KIND = "(?:DOORS?|WINDOWS?|VENTILATORS?|VENTS?|OPENINGS?|D ?[/&] ?W|DW)";
const HEAD = [
  ["K", new RegExp("^(?:" + KIND + "\\.? ?)?(?:MARKS?|TAGS?|SYMBOLS?|CODE|REF|REFERENCE|ID|TYPES?|NO|NOS|NUMBERS?|NAME)$|^" + KIND + "$")],
  ["W", /^(?:CLEAR |OPENING |OVERALL |STRUCTURAL |FRAME )?(?:WIDTH|W|BREADTH)$/], ["H", /^(?:CLEAR |OPENING |OVERALL |STRUCTURAL |FRAME )?(?:HEIGHT|HT|HGT|H)$/],
  ["T", /^(?:LEAF |SHUTTER |DOOR |WALL )?(?:THK|THICK|THICKNESS|T)$/], ["S", /^(?:CLEAR |OPENING |OVERALL |STRUCTURAL |FRAME |DOOR |WINDOW )?SIZES?(?: ?(?:OF )?(?:W ?X ?H|WIDTH ?X ?HEIGHT|OPENING))?$/],
  ["Q", /^(?:TOTAL )?(?:QTY|QUANTITY|QUANTITIES|NO|NOS|NUMBERS?)(?: (?:REQUIRED|REQD|OF (?:UNITS|DOORS|WINDOWS)))?$|^NO OF (?:UNITS|DOORS|WINDOWS|OPENINGS)$|^TOTAL(?: (?:NOS?|QTY|NUMBERS?))?$/],
  ["F", /^(?:LOWER |UPPER )?(?:G|GF|FF|SF|TF|RF|LG|UG|LGF|UGF|B ?-?\d|GROUND|BASEMENT(?: ?-?\d)?|MEZZANINE|ROOF|FIRST|SECOND|THIRD|FOURTH|FIFTH|SIXTH|SEVENTH|EIGHTH|NINTH|TENTH|\d{1,2} ?(?:ST|ND|RD|TH))(?: (?:FLOOR|FLR|FL))?$/]];
function headOf(s0){   // a word of a heading -> {c: the kinds it can be, u: the unit written with it} or null
  const u = up(s0), un = /\b(MM|CM|INCH(?:ES)?|IN|FT|FEET)\b\.?|\(\s*(")\s*\)|\(\s*(')\s*\)/.exec(u), s = u.replace(/\((?:[^()]*)\)/g, " ").replace(/\b(?:MM|INCH(?:ES)?|FEET|FT)\b\.?/g, " ").replace(/[.:#*_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!s || s.length > 28) return null; const c = HEAD.filter(([, rx]) => rx.test(s)).map(x => x[0]); if (!c.length) return null;
  const q = un ? un[2] ? "in" : un[3] ? "ft" : /^(MM|CM)$/.test(un[1]) ? un[1].toLowerCase() : /^IN/.test(un[1]) ? "in" : "ft" : ""; return {c, u: q, s};
}
const mid = (a, b) => (a + b) / 2, med = L => { const a = L.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
function lenOf(s0, unit, ft, thick){   // a width, height or thickness as it is written -> ft (0: none)
  const s = up(s0).replace(/(?:^|\s)(?:W|H|T)\s*[=:]\s*/, "").trim(); if (!s || /^[-–—.X]+$|^(?:N ?\/? ?A|NIL|VARIES|AS PER.*)$/.test(s)) return 0;
  if (/^\d+(?:\.\d+)?$/.test(s)) { const v = +s, u = unit || (v >= 300 ? "mm" : thick ? (v >= 25 ? "mm" : "in") : v >= 13 ? "in" : "ft"); return u === "mm" ? v / 304.8 : u === "cm" ? v / 30.48 : u === "in" ? v / 12 : v; }
  const v = ft(s); return v > 0 ? v : 0;
}
function sizeOf(s0, unit, ft){   // "3'-6" x 7'-0"", "1050 x 2100", "3.5 x 7" -> [w, h] ft or null
  const m = up(s0).split(/\s*[X×*]\s*/).filter(Boolean); if (m.length < 2 || m.length > 3) return null; const w = lenOf(m[0], unit, ft), h = lenOf(m[1], unit, ft); return w > 0.3 && h > 0.3 && w < 60 && h < 40 ? [w, h] : null; }
function qtyOf(s0){ const s = up(s0).replace(/\bNOS?\b\.?|\bPCS\b|\bEA(?:CH)?\b/g, " ").replace(/\s+/g, " ").trim(); if (/^\d{1,4}$/.test(s)) return +s; if (/^\d{1,3}(?: ?\+ ?\d{1,3})+(?: ?= ?\d{1,4})?$/.test(s)) return s.split("=")[0].split("+").reduce((a, v) => a + +v, 0); return null; }
const marksOf = (s, tag) => { const k = tag(s); if (k) return [k]; const L = up(s).split(/\s*(?:,|&|\+|\/|\bAND\b|\s{2,})\s*/).filter(Boolean); if (L.length < 2 || L.length > 6) return []; const M = L.map(tag); return M.every(Boolean) ? M : []; };

/* one way round: headings along a, marks down b. c: {s, a0, a1, b (the line it is written on), b0, b1, sz} */
function tablesAlong(C, H, h, turned){
  const out = [], used = new Set(), hd = C.map((c, i) => { const q = headOf(c.s); return q ? {i, c, k: q.c, u: q.u, s: q.s} : null; }).filter(Boolean), tol = 0.8 * H, done = new Set();
  hd.filter(q => q.k.includes("K")).sort((p, q) => p.c.b - q.c.b || p.c.a0 - q.c.a0).forEach(m => { if (done.has(m.i)) return;
    const rowAt = (b, t) => hd.filter(q => Math.abs(q.c.b - b) <= t);
    const reach = 60 * H, near = q => q.c.a0 - m.c.a1 < reach && m.c.a0 - q.c.a1 < reach, line = rowAt(m.c.b, tol).filter(near);
    let heads = line.slice(); const has = k => heads.some(q => q !== m && q.k.includes(k) && !(k === "Q" && q.k.includes("K") && q.c.a0 < m.c.a0));
    if (!turned) rowAt(m.c.b, 3.2 * H).filter(near).forEach(q => { if (!heads.includes(q) && /[WHTQFS]/.test(q.k.join(""))) heads.push(q); });   // a heading in two lines: SIZE over WIDTH | HEIGHT
    if (!(has("S") || has("W") && has("H") || has("Q") || has("W") || has("H"))) return;
    const top = Math.max(...heads.map(q => q.c.b));
    /* the columns: every word on the headings' lines makes one, also those not used (REMARKS, SILL), so that what is under them is not taken for a size */
    const cols = heads.map(q => ({a0: q.c.a0, a1: q.c.a1, h: q}));
    C.forEach((c, i) => { if (hd.some(q => q.i === i) || marksOf(c.s, h.tag).length || !/[A-Z]{2}/.test(up(c.s))) return; if (heads.some(q => Math.abs(q.c.b - c.b) <= tol) && c.a0 - m.c.a1 < reach * 2 && m.c.a0 - c.a1 < reach && !cols.some(k => c.a0 < k.a1 && c.a1 > k.a0)) cols.push({a0: c.a0, a1: c.a1, h: null}); });
    cols.sort((p, q) => p.a0 + p.a1 - q.a0 - q.a1);
    const colOf = c => { let best = null, bo = 0; cols.forEach(k => { const o = Math.min(k.a1, c.a1) - Math.max(k.a0, c.a0); if (o > bo) { bo = o; best = k; } }); if (best) return best; let d = Infinity; cols.forEach(k => { const e = Math.abs(mid(k.a0, k.a1) - mid(c.a0, c.a1)); if (e < d) { d = e; best = k; } }); return d < 14 * H ? best : null; };
    const below = C.map((c, i) => ({c, i})).filter(({c, i}) => c.b > top + 0.3 * H && !used.has(i)), mk = cols.filter(k => k.h && k.h.k.includes("K")).map(k => ({k, L: below.filter(({c}) => marksOf(c.s, h.tag).length && colOf(c) === k).sort((p, q) => p.c.b - q.c.b)}));
    mk.sort((p, q) => q.L.length - p.L.length); if (!mk.length || !mk[0].L.length) return; const K = mk[0].k;   // the marks' column: the one with marks under it (TYPE can hold FLUSH, and MARK the D1)
    let L = []; for (const q of mk[0].L) { const p = L[L.length - 1], gap = q.c.b - (p ? p.c.b : top), pit = L.length > 1 ? med(L.slice(1).map((r, n) => r.c.b - L[n].c.b)) : 0; if (p && gap < 0.5 * H) continue; if (gap > (pit ? Math.max(3.2 * pit, 6 * H) : 45 * H)) break; L.push(q); }
    if (hd.some(q => q !== m && q.k.includes("K") && L.length && q.c.b > top + 0.5 * H && q.c.b < L[L.length - 1].c.b && q.c.a0 < K.a1 && q.c.a1 > K.a0)) { const nx = Math.min(...hd.filter(q => q.k.includes("K") && q.c.b > top + 0.5 * H && q.c.a0 < K.a1 && q.c.a1 > K.a0).map(q => q.c.b)); L = L.filter(q => q.c.b < nx); }   // another table's headings under it
    if (!L.length) return; const pitch = L.length > 1 ? med(L.slice(1).map((r, n) => r.c.b - L[n].c.b)) : Math.max(2 * H, L[0].c.b - top);
    const val = {}; cols.forEach(k => { if (k === K || !k.h) return; const c = k.h.k.filter(x => x !== "K" || !k.h.k.includes("Q")).find(x => x !== "K"); if (!c) return; if (c === "F") (val.F = val.F || []).push(k); else if (!val[c] || (c === "Q" && /TOTAL/.test(k.h.s))) val[c] = k; });
    if (!(val.S || val.W || val.H || val.Q || val.F)) return; const rows = [];
    L.forEach(({c: mc, i: mi}, n) => { const lo = n ? mid(L[n - 1].c.b, mc.b) : mid(top, mc.b), hi = n < L.length - 1 ? mid(mc.b, L[n + 1].c.b) : mc.b + pitch / 2, inR = below.filter(({c, i}) => i !== mi && c.b >= lo && c.b < hi);
      const cell = k => { const Q = inR.filter(({c}) => colOf(c) === k); if (!Q.length) return ""; const d = Math.min(...Q.map(({c}) => Math.abs(c.b - mc.b))), at = Q.filter(({c}) => Math.abs(Math.abs(c.b - mc.b) - d) < 0.6 * H).sort((p, q) => turned ? p.c.b - q.c.b : p.c.a0 - q.c.a0); at.forEach(q => rowUse.push(q)); return at.map(q => q.c.s).join(" "); }, rowUse = [];
      const r = {how: "headings", miss: []}; let any = false;
      if (val.S) { const z = sizeOf(cell(val.S), val.S.h.u, h.ft); if (z) { [r.w, r.h] = z; any = true; } else if (!val.W && !val.H) r.miss.push("size"); }
      for (const [q, nm] of [["W", "width"], ["H", "height"], ["T", "thickness"]]) if (val[q]) { const v = lenOf(cell(val[q]), val[q].h.u, h.ft, q === "T"); if (v > 0 && v < (q === "T" ? 3 : 60)) { r[q.toLowerCase()] = v; any = true; } else if (!(q !== "T" && r[q.toLowerCase()])) r.miss.push(nm); }
      if (val.Q) { const v = qtyOf(cell(val.Q)); if (v != null) { r.qty = v; any = true; } else r.miss.push("quantity"); }
      if (val.F) { const F = {}; let s = 0; val.F.forEach(k => { const v = qtyOf(cell(k)); if (v != null) { F[k.h.s] = v; s += v; } }); if (Object.keys(F).length) { r.floors = F; any = true; if (r.qty == null) { r.qty = s; r.miss = r.miss.filter(x => x !== "quantity"); } } }
      rows.push({r, any, mc, mi, use: rowUse, marks: marksOf(mc.s, h.tag)}); });
    const good = rows.filter(q => q.any).length; if (!good || good < 0.5 * rows.length || (rows.length < 2 && Object.keys(val).length < 2)) return;
    line.concat(heads).forEach(q => done.add(q.i));
    rows.forEach(q => { used.add(q.mi); q.use.forEach(u => used.add(u.i)); const B = [q.mc].concat(q.use.map(u => u.c)); const box = [Math.min(...B.map(c => c.x0)), Math.min(...B.map(c => c.y0)), Math.max(...B.map(c => c.x1)), Math.max(...B.map(c => c.y1))], mb = [q.mc.x0, q.mc.y0, q.mc.x1, q.mc.y1]; q.marks.forEach(k => out.push(Object.assign({k, box, mark: mb, turned: !!turned}, q.r, {miss: q.r.miss.slice()}))); }); });
  return out;
}
export function readTables(cells, h){
  if (cells.length > 60000 || !cells.some(c => headOf(c.s))) return []; const H = med(cells.filter(c => headOf(c.s) || h.tag(c.s)).map(c => c.y1 - c.y0)) || 6;
  const A = tablesAlong(cells.map(c => Object.assign({a0: c.x0, a1: c.x1, b: mid(c.y0, c.y1)}, c)), H, h, false);
  const B = tablesAlong(cells.map(c => Object.assign({a0: c.y0, a1: c.y1, b: c.x0}, c)), H, h, true);   // turned: the headings down the left side, all starting at one x
  const hit = (p, q) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3];
  return A.concat(B.filter(b => !A.some(a => hit(a.mark, b.mark))));
}
/* every mark both ways. o: {plan: {mark: Nos}, rows: [readTables' rows, each with at: where it is, pg: its sheet], opens: [{mark, w, h}] the project's own
   opening schedule, whole: the count covers every sheet the schedule is for (else Nos and marks not found are not compared), fam: mark -> its
   family, say: ft -> text}. A mark written twice in one
   sheet's schedule is one finding, with both rows' figures; its Nos are not reported a second time. The same schedule on two sheets is not */
export function compare(o){
  const out = [], by = new Map(), eq = (a, b) => a == null || b == null || Math.abs(a - b) <= 0.02, sz = r => r.w && r.h ? o.say(r.w) + " × " + o.say(r.h) : "no size", sort = (a, b) => String(a).localeCompare(String(b), undefined, {numeric: true});
  (o.rows || []).forEach(r => { if (!by.has(r.k)) by.set(r.k, []); by.get(r.k).push(r); }); const fams = new Set([...by.keys()].map(o.fam));
  [...by].sort((a, b) => sort(a[0], b[0])).forEach(([k, R]) => { const n = o.plan[k] || 0, at = R.map(r => r.at).filter(Boolean), one = R[0], pgs = new Set(R.map(r => r.pg)).size;
    if (R.length > pgs || R.some(r => !eq(r.w, one.w) || !eq(r.h, one.h) || (r.qty != null && one.qty != null && r.qty !== one.qty))) { const same = R.every(r => eq(r.w, one.w) && eq(r.h, one.h)), q = R.map(r => r.qty).filter(v => v != null); out.push({code: same ? "twice" : "two sizes", k, at, msg: `written ${R.length} times in the schedule${pgs > 1 ? "s (" + pgs + " sheets)" : ""}, ${same ? "the same size" : "with different sizes: " + R.map(sz).join(" and ")}${q.length ? " (quantities " + q.join(" and ") + ")" : ""}${o.whole ? `; ${n} on the plans` : ""}`}); }
    else { if (one.miss && one.miss.length) out.push({code: "empty", k, at, msg: `no ${one.miss.join(" and no ")} written in the schedule`});
      if (o.whole && !n) out.push({code: "not on plan", k, at, msg: `in the schedule${one.qty != null ? " (" + one.qty + " Nos)" : ""}, found on no plan`});
      else if (o.whole && one.qty != null && one.qty !== n) out.push({code: "nos", k, at, msg: `the schedule says ${one.qty} Nos, ${n} on the plans`}); }
    const p = (o.opens || []).find(x => up(x.mark) === k); if (p && one.w && one.h && !(eq(p.w, one.w) && eq(p.h, one.h))) out.push({code: "size", k, at, msg: `the opening schedule has ${sz(p)}, the drawing's schedule ${sz(one)}`}); });
  if (by.size) Object.keys(o.plan).sort(sort).forEach(k => { if (o.plan[k] > 0 && !by.has(k) && fams.has(o.fam(k))) out.push({code: "not in schedule", k, at: [], msg: `${o.plan[k]} on the plan${o.whole ? "s" : ""}, not in the schedule`}); });
  return out;
}
