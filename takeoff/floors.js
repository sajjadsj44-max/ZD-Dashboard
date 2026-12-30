/* ZD PDF Takeoff — sheets and floors: which sheet is a framing plan, the floor table (floor to floor, slab thickness, usual beam depth, ceiling height)
   read from a section's levels and from the notes, and the floors compared per Sft of slab. Pure functions on text lines {s, x, y, w, h, cx, cy}: no
   page, no project. Nothing is guessed: a level given twice, a floor missing in between or a height no building has gives no figure, and says why.
   Unit-tested by tools/test_takeoff_floors.js in plain Node. */
const NUM = ["FIRST", "SECOND", "THIRD", "FOURTH", "FIFTH", "SIXTH", "SEVENTH", "EIGHTH", "NINTH", "TENTH", "ELEVENTH", "TWELFTH"];
export const plain = s => String(s == null ? "" : s).replace(/%%p/gi, "±").replace(/%%[uo]/gi, "").replace(/[’′`‘]/g, "'").replace(/[”“″]|''/g, "\"").replace(/[–—−]/g, "-").replace(/\s+/g, " ").trim();
const r4 = v => Math.round(v * 1e4) / 1e4;

/* ------------------------------------------------------------------ sheets */
/* a framing sheet by its title -> {rank: 0 beams / framing, 1 slab, 2 a reinforcement drawing of them, 3 plinth or tie beams, beams, slab} or null */
export function frameOf(title){
  const u = plain(title).toUpperCase().replace(/\bKEY ?PLAN\b/g, " "); if (!/\b(BEAMS?|SLABS?|FRAMING)\b/.test(u)) return null;
  if (/\b(SCHEDULES?|DETAILS?|SECTIONS?|ELEVATIONS?|ENLARGED|NOTES?|LEGENDS?|STAIRS?|STAIRCASE|RETAINING|RAFT|PILES?|FOOTINGS?|FOUNDATIONS?|FORMWORK|SHUTTERING)\b/.test(u)) return null;
  if (!/\b(PLANS?|LAYOUTS?|FLOORS?|LEVEL|ROOF|BASEMENT|FRAMING)\b/.test(u)) return null;
  const steel = /\b(REINFORC\w*|RE-?BARS?|STEEL|BARS?|MESH)\b/.test(u), low = /\b(PLINTH|TIE|GRADE|GROUND) BEAMS?\b/.test(u), beams = /\b(BEAMS?|FRAMING)\b/.test(u);
  return {rank: low ? 3 : steel ? 2 : beams ? 0 : 1, beams, slab: /\bSLABS?\b/.test(u), low};
}
/* the framing sheets of each floor: beams from the beam plan, the slab from the slab plan when there is one of its own; a reinforcement drawing of the
   same floor is not measured a second time. L: [{id, floor (its key), frame}] -> Map id -> {beams, slab, why} */
export function framePick(L){
  const by = new Map(), out = new Map(); L.forEach(u => { const k = u.floor || "#" + u.id; (by.get(k) || by.set(k, []).get(k)).push(u); });
  by.forEach(G => { const low = G.filter(u => u.frame.low), M = G.filter(u => !u.frame.low).sort((a, b) => a.frame.rank - b.frame.rank); low.forEach(u => out.set(u.id, {beams: true, slab: false, why: ""})); if (!M.length) return;
    const b = M.find(u => u.frame.beams) || M[0], s = M.find(u => u.frame.rank === 1) || M[0];
    M.forEach(u => out.set(u.id, {beams: u === b, slab: u === s, why: u === b || u === s ? "" : "the same floor's beams and slab are on another sheet of the set"})); });
  return out;
}

/* ------------------------------------------------------------------ floors by name */
/* the storey a name stands for: basement 2 = -2, lower ground -0.5, ground 0, mezzanine 0.5, first 1 …, roof 900; null when it says none or more than one */
export function levelNo(name){
  const u = plain(name).toUpperCase(); if (!u || /\bTYPICAL\b|\bTO\b|\d\s*(?:ST|ND|RD|TH)?\s*(?:-|&|,|AND)\s*\d/.test(u.replace(/\bB(?:ASEMENT)?\s*-\s*\d/, "B"))) return null; let m;
  if ((m = /\bBASEMENT\b\s*-?\s*(\d{1,2})?/.exec(u))) return -(+m[1] || (/\b(SECOND|2ND|LOWER)\s+BASEMENT/.test(u) ? 2 : 1)); if (/\bLOWER\s+GROUND\b/.test(u)) return -0.5; if (/\bUPPER\s+GROUND\b/.test(u)) return 0.4;
  if (/\bGROUND\b/.test(u) || /\bG\.? ?F\.?\b/.test(u)) return 0; if (/\bMEZZ/.test(u)) return 0.5; if (/\bROOF\b/.test(u)) return 900;
  if ((m = /\b(\d{1,2})\s*(?:ST|ND|RD|TH)\b/.exec(u)) || (m = /\b(?:LEVEL|FLOOR|STOREY|STORY)\s*-?\s*(\d{1,2})\b(?!\s*['".\d])/.exec(u))) return +m[1];
  if ((m = new RegExp("\\b(" + NUM.join("|") + ")\\b").exec(u))) return NUM.indexOf(m[1]) + 1; return null;
}
/* Which slab is a framing sheet's: the one its floor stands on or the one over it. A set that has a roof framing plan and none for the ground floor names them
   by the level of the slab: "First floor beam layout" is then over the ground floor ("above"). A ground floor's and no roof's: the slab over that floor
   ("same"). Neither says which: "same", to be looked at. plans, frames: storeys as numbers */
export function overOf(plans, frames, lv){   // lv: Map storey -> the level written in its framing plan's title, ft: a first floor slab one storey up is the slab over the ground floor
  if (lv && lv.get(1) > 0 && lv.get(1) <= 18.5) return {how: "above", sure: true}; if (lv && lv.get(0) >= 8) return {how: "same", sure: true};
  const P = plans.filter(v => v != null), F = frames.filter(v => v != null), lo = Math.min(...P), hasLo = F.includes(lo); if (!P.length || !F.length) return {how: "same", sure: false};
  if (hasLo) return {how: "same", sure: !F.some(v => v > Math.max(...P.filter(x => x < 900), -99))}; return {how: "above", sure: F.some(v => P.some(p => p < v))};
}
export function nextUp(n, all){ const L = [...new Set(all.filter(v => v != null && v > n))].sort((a, b) => a - b); return L.length && (L[0] >= 900 || Math.floor(L[0]) - Math.floor(n) <= 1) ? L[0] : null; }   // (the storey over n, when none is missing between them)

/* ------------------------------------------------------------------ lengths and levels */
const FEET = /^(\d{1,3})\s*'\s*-?\s*(?:(\d{1,2}(?:\.\d+)?)?(?:\s*-?\s*(\d{1,2})\s*\/\s*(\d{1,2}))?\s*"?)?/, METRE = /^(\d{1,3}\.\d{1,3}|\d{1,3})\s*(?:M|MTRS?|METERS?|METRES?)\b\.?/i, MM = /^(\d{3,6})\s*MM\b/i, BARE = /^(\d{1,3}\.\d{2,3})(?![\d'".])/, DEC = /^(\d{1,3}\.\d+)\s*(?:'|FT\b|FEET\b)/i;
/* a length written at the start of s -> {v, u: "ft" (v in feet) | "?" (a figure with no unit), n: characters read} or null */
export function readLen(s){
  const q = lenAt(s); return q && /^\s*[X×*]\s*\d/i.test(s.slice(q.n)) ? null : q;   // (3'-0"x7'-0": a door's size, not a length)
}
function lenAt(s){
  let m = DEC.exec(s); if (m) return {v: +m[1], u: "ft", n: m[0].length};
  m = FEET.exec(s); if (m) { const inch = (+m[2] || 0) + (m[3] ? m[3] / m[4] : 0); return inch < 12 ? {v: r4(+m[1] + inch / 12), u: "ft", n: m[0].length} : null; }
  m = MM.exec(s); if (m) return {v: r4(m[1] / 304.8), u: "ft", n: m[0].length}; m = METRE.exec(s); if (m) return {v: r4(m[1] / 0.3048), u: "ft", n: m[0].length};
  m = BARE.exec(s); return m ? {v: +m[1], u: "?", n: m[0].length} : null;
}
const FLOOR_NAME = new RegExp("\\b(?:(?:LOWER|UPPER)\\s+GROUND(?:\\s+(?:FLOOR|FLR|FL))?|GROUND\\s+(?:FLOOR|FLR|FL)|MEZZANINE(?:\\s+(?:FLOOR|FLR|FL))?|BASEMENT(?:\\s*-?\\s*\\d{1,2})?(?:\\s+(?:FLOOR|FLR|FL))?|(?:\\d{1,2}\\s*(?:ST|ND|RD|TH)|" + NUM.join("|") + ")\\s+(?:FLOOR|FLR|FL)|ROOF(?:\\s*(?:TOP|SLAB|FLOOR|LEVEL))?|(?:LEVEL|FLOOR)\\s*-?\\s*\\d{1,2}(?!\\s*['\".\\d]))\\b", "g");
const NOT_FLOOR = /\b(LINTELS?|SILLS?|PARAPETS?|ROADS?|PLINTH|N\.? ?G\.? ?L|NATURAL|GROUND LEVEL|EXISTING|BEAMS?|MUMTY|TANK|CEILING|LANDING|FOOTINGS?|FOUNDATIONS?|RAFT|P\.?C\.?C|COPING|DOORS?|WINDOWS?|STAIRS?|INVERT|SOFFIT|MACHINE|LIFT|PIT|RAILING|CHAJJA|WATER)\b/;
const LV_WORD = "(?:F\\.? ?F\\.? ?L|S\\.? ?S\\.? ?L|S\\.? ?F\\.? ?L|T\\.? ?O\\.? ?[SC]|LVL|LEVEL|LEV|ELEV(?:ATION)?|EL)\\b\\.?";
const LV1 = new RegExp("\\b" + LV_WORD + "\\s*[:=@]?\\s*([+\\-±]?)\\s*(?=\\d)"), LV2 = /(?:^|[\s(:=])([+±])\s*(?=\d)|(?:^|[\s(:=])(-)(?=\d)/;
/* a level in a line -> {ft or fig (no unit), ssl: the structural slab's} or null */
function levelIn(s){
  const u = plain(s).toUpperCase(); for (const rx of [LV1, LV2]) { const m = rx.exec(u); if (!m) continue; const q = readLen(u.slice(m.index + m[0].length)); if (!q) continue; const sg = (m[1] || m[2] || "") === "-" ? -1 : 1;
    return {v: sg * q.v, u: q.u, ssl: /\bS\.? ?S\.? ?L\b|\bT\.? ?O\.? ?[SC]\b|\bSTRUCTURAL\b|\bTOP OF (?:SLAB|CONCRETE)\b/.test(u)}; }
  return null;
}
const namesIn = s => { const u = plain(s).toUpperCase(); return [...u.matchAll(FLOOR_NAME)].map(m => m[0].trim()); };
/* the floors' levels on a section or an elevation -> {levels: [{name, n, ft, s: as written}], odd: [what could not be used, and why]}. A level and its floor's
   name are in one line, or on two lines beside or over each other; figures with no unit are metres or feet, whichever gives every storey a real height. titles: the lines are framing plans' titles,
   "… AT +15'-0" T.O.C LEVEL (FIRST FLOOR SLAB)": the levels of the slabs themselves */
export function readLevels(lines, titles){
  const odd = [], L = (lines || []).filter(l => l && l.s && String(l.s).length < 90).map(l => { const u = plain(l.s).toUpperCase(), no = !titles && (NOT_FLOOR.test(u) || /\b(PLANS?|SCHEDULES?|SCALE|DETAILS?|LAYOUTS?)\b/.test(u)); return {l, u, no, lv: no ? null : levelIn(l.s), nm: no ? [] : titles && levelNo(l.s) != null ? [plain(l.s)] : namesIn(l.s)}; });
  const c = l => [l.cx != null ? l.cx : l.x + (l.w || 0) / 2, l.cy != null ? l.cy : l.y], got = [], A = L.filter(q => q.lv && !q.nm.length), B = L.filter(q => q.nm.length === 1 && !q.lv);
  L.forEach(q => { if (q.lv && q.nm.length === 1) got.push({nm: q.nm[0], lv: q.lv, s: plain(q.l.s)}); });
  const pr = []; A.forEach(a => B.forEach(b => { const [ax, ay] = c(a.l), [bx, by] = c(b.l), h = Math.max(a.l.h || 6, b.l.h || 6), dx = Math.max(0, Math.abs(ax - bx) - ((a.l.w || 0) + (b.l.w || 0)) / 2), dy = Math.abs(ay - by); if ((dy <= 1.2 * h && dx <= 25 * h) || (dy <= 3.2 * h && dx <= h)) pr.push({a, b, d: dx + 2 * dy}); }));
  const ua = new Set(), ub = new Set(); pr.sort((p, q) => p.d - q.d).forEach(p => { if (ua.has(p.a) || ub.has(p.b)) return; ua.add(p.a); ub.add(p.b); got.push({nm: p.b.nm[0], lv: p.a.lv, s: plain(p.b.l.s) + " " + plain(p.a.l.s)}); });
  /* figures with no unit: every storey 2.3 to 6 m, or every storey 8 to 20 ft — else not used */
  const bare = got.filter(g => g.lv.u === "?"); if (bare.length) { const V = [...new Set(bare.map(g => g.lv.v))].sort((a, b) => a - b), D = V.slice(1).map((v, i) => v - V[i]), all = (a, b) => D.length > 0 && D.every(d => d >= a && d <= b), k = all(2.3, 6) ? 1 / 0.3048 : all(8, 20) ? 1 : 0;
    if (!k || got.length > bare.length) { odd.push("levels with no unit: " + bare.slice(0, 4).map(g => g.s).join("; ")); bare.forEach(g => { g.bad = true; }); } else bare.forEach(g => { g.lv = Object.assign({}, g.lv, {v: r4(g.lv.v * k), u: "ft"}); }); }
  const by = new Map(); got.filter(g => !g.bad).forEach(g => { const n = levelNo(g.nm); if (n == null) return; (by.get(n) || by.set(n, []).get(n)).push(g); });
  /* the finished floor's level, or the structural slab's — the one that more floors have: never a height from one to the other */
  const has = f => [...by.values()].filter(G => G.some(f)).length, ssl = has(g => g.lv.ssl) > has(g => !g.lv.ssl), out = [];
  by.forEach((G, n) => { const K = G.filter(g => g.lv.ssl === ssl); if (!K.length) return odd.push(`${G[0].nm}: only the ${ssl ? "finished" : "structural"} level is given (${G[0].s})`); const V = [...new Set(K.map(g => r4(g.lv.v)))]; if (V.some(v => Math.abs(v - V[0]) > 0.02)) return odd.push(`${K[0].nm}: two levels are given (${K.map(g => g.s).slice(0, 3).join("; ")})`); out.push({name: K[0].nm, n, ft: V[0], s: K[0].s, ssl}); });
  return {levels: out.sort((a, b) => a.n - b.n), odd};
}
/* floor to floor from the levels -> {h: Map storey -> {ft, s}, odd}: only between two storeys next to each other, and only a height a storey can have */
export function heightsOf(levels){
  const h = new Map(), odd = [], L = levels.slice().sort((a, b) => a.n - b.n); for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1], d = r4(b.ft - a.ft), miss = b.n < 900 && Math.floor(b.n) - Math.floor(a.n) > 1;
    if (miss) odd.push(`no level for the floor between ${a.name} and ${b.name}`); else if (!(d >= 7 && d <= 24)) odd.push(`${a.name} to ${b.name} is ${d} ft: not a storey's height, not used`); else h.set(a.n, {ft: d, s: `${b.s} less ${a.s}`}); }
  return {h, odd};
}

/* ------------------------------------------------------------------ notes */
const after = (u, rx) => { const m = rx.exec(u); if (!m) return null; const t = u.slice(m.index + m[0].length).replace(/^\s*(?:IS|ARE|=|:|-|OF|SHALL BE|TO BE|WILL BE|AS|@)*\s*/, ""); return readLen(t); };
/* what the notes say -> {h: [{ft, n (storey, null: every floor), s}], clr (floor to ceiling) the same, bd: [{in, n, s}]} */
export function readNotes(lines){
  const out = {h: [], clr: [], bd: []}, ok = (q, a, b) => q && q.u === "ft" && q.v >= a && q.v <= b;
  (lines || []).forEach(l => { const s = plain(l && l.s), u = s.toUpperCase(); if (!u || u.length > 200) return; const nm = namesIn(s), n = nm.length === 1 ? levelNo(nm[0]) : null, many = nm.length > 1; if (many) return; let q;
    if ((q = after(u, /\bFLOOR\s*(?:TO|-|\/)\s*FLOOR(?:\s*(?:CLEAR)?\s*(?:HEIGHT|HT))?\b\.?/)) || (q = after(u, /\b(?:FLOOR|STOREY|STORY)\s*(?:HEIGHT|HT)\b\.?/))) { if (ok(q, 7, 24)) out.h.push({ft: q.v, n, s}); }
    else if ((q = after(u, /\b(?:FLOOR TO CEILING|CLEAR|CEILING|ROOM)\s*(?:HEIGHT|HT)?\b\.?/)) && !/\b(FALSE|COVER|SPAN|OPENING|DOOR|WINDOW|WIDTH)\b/.test(u) && /\b(HEIGHT|HT|CEILING)\b/.test(u)) { if (ok(q, 7, 22)) out.clr.push({ft: q.v, n, s}); }
    if (/\bBEAMS?\b/.test(u) && !/\b(PLINTH|TIE|GRADE|LINTEL|STAIR)\b/.test(u)) { let m = /\bBEAMS?\s+DEPTH\b\s*(?:IS|=|:|-|SHALL BE)?\s*(\d{1,2}(?:\.\d+)?)\s*"/.exec(u), d = m ? +m[1] : 0;
      if (!d && (m = /\b(?:ALL|TYPICAL|OTHER|REMAINING|UN-?MARKED)\b.{0,24}\bBEAMS?\b.{0,40}?(\d{1,2}(?:\.\d+)?)\s*"?\s*[X×*]\s*(\d{1,2}(?:\.\d+)?)\s*(?:"|IN\b|$|[ .,;)])/.exec(u))) d = Math.max(+m[1], +m[2]); if (d >= 6 && d <= 72) out.bd.push({in: d, n, s}); } });
  return out;
}
/* the value most of them have. L: [{v, w: its weight}] -> {v, share: 0..1, n: how many different} or null */
export function usual(L){ const m = new Map(); let all = 0; L.forEach(q => { if (!(q.v > 0) || !(q.w > 0)) return; const k = r4(q.v); m.set(k, (m.get(k) || 0) + q.w); all += q.w; }); const b = [...m.entries()].sort((x, y) => y[1] - x[1] || y[0] - x[0])[0]; return b ? {v: b[0], share: b[1] / all, n: m.size} : null; }
/* one figure from notes for storey n: its own note first, else the one for every floor; two different ones: none */
export function noteFor(L, n, f){ for (const own of [true, false]) { const Q = L.filter(q => own ? q.n != null && q.n === n : q.n == null); if (!Q.length) continue; return Q.every(q => Math.abs(q[f] - Q[0][f]) < 0.005) ? Q[0] : {twice: Q.map(q => q.s)}; } return null; }

/* ------------------------------------------------------------------ the floors beside each other */
const median = V => { const L = V.slice().sort((a, b) => a - b), m = L.length >> 1; return L.length % 2 ? L[m] : (L[m - 1] + L[m]) / 2; };
/* rows: [{name, slab: Sft, v: {concrete, masonry, finishes}}] -> {rows: [{name, slab, per: {}, diff: {} (share over or under the middle of the other floors)}],
   off: [{name, what, per, others, diff}]}: every one more than tol from the other floors. A floor with no slab, or nothing of that kind, is not compared */
export function compareFloors(rows, tol = 0.1){
  const K = [...new Set(rows.flatMap(r => Object.keys(r.v)))], R = rows.map(r => ({name: r.name, slab: r.slab, per: Object.fromEntries(K.map(k => [k, r.slab > 0 && r.v[k] > 0 ? r.v[k] / r.slab : null])), diff: {}})), off = [];
  K.forEach(k => R.forEach(r => { const O = R.filter(q => q !== r && q.per[k] != null).map(q => q.per[k]); if (r.per[k] == null || !O.length) { r.diff[k] = null; return; } const m = median(O), d = r.per[k] / m - 1; r.diff[k] = d; if (Math.abs(d) > tol + 1e-9) off.push({name: r.name, what: k, per: r.per[k], others: m, diff: d}); }));
  return {rows: R, off};
}
/* the drawings on a sheet told apart by the empty space between them: segs [[x0, y0, x1, y1, ...]], cell (sheet units): two drawings with more than twice this between them are told apart, with less than this never; least: the
   smallest drawing -> boxes [x0, y0, x1, y1], largest first. A line as long as the sheet (its border) joins nothing */
export function clustersOf(segs, W, H, cell, least){
  const nx = Math.max(1, Math.ceil(W / cell)), ny = Math.max(1, Math.ceil(H / cell)), on = new Map(); if (!(cell > 0) || nx * ny > 4e6) return [];
  for (const g of segs) { const [x0, y0, x1, y1] = g, dx = x1 - x0, dy = y1 - y0; if (Math.abs(dx) > 0.8 * W || Math.abs(dy) > 0.8 * H) continue; const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / (cell / 2)));
    for (let i = 0; i <= n; i++) { const x = x0 + dx * i / n, y = y0 + dy * i / n, k = Math.floor(y / cell) * nx + Math.floor(x / cell), q = on.get(k); if (x < 0 || y < 0 || x > W || y > H) continue; if (q) { if (x < q[0]) q[0] = x; if (y < q[1]) q[1] = y; if (x > q[2]) q[2] = x; if (y > q[3]) q[3] = y; } else on.set(k, [x, y, x, y]); } }
  const out = [], seen = new Set(); for (const k0 of on.keys()) { if (seen.has(k0)) continue; const b = [Infinity, Infinity, -Infinity, -Infinity], st = [k0]; seen.add(k0); while (st.length) { const k = st.pop(), q = on.get(k), cx = k % nx, cy = (k - cx) / nx; b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[2]); b[3] = Math.max(b[3], q[3]);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const x = cx + i, y = cy + j, m = y * nx + x; if (x < 0 || y < 0 || x >= nx || y >= ny || seen.has(m) || !on.has(m)) continue; seen.add(m); st.push(m); } } if (b[2] - b[0] >= least && b[3] - b[1] >= least) out.push(b); }
  return out.sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]));
}
/* which drawing each title belongs to: the nearest one over it (its title under it), else round or under it; two titles on one drawing: neither. titles: [{cx, cy, h}] -> [box | null] */
export function titleBoxes(titles, boxes){
  const pick = titles.map(t => { let best = null; boxes.forEach((b, i) => { const w = b[2] - b[0], h = b[3] - b[1]; if (t.cx < b[0] - 0.1 * w || t.cx > b[2] + 0.1 * w) return; const d = t.cy > b[3] ? t.cy - b[3] : t.cy < b[1] ? 2 * (b[1] - t.cy) : 0; if (d > 0.4 * h) return; if (!best || d < best.d) best = {i, d}; }); return best ? best.i : -1; });
  return pick.map((i, n) => i < 0 || pick.some((j, m) => m !== n && j === i) ? null : boxes[i]);
}
