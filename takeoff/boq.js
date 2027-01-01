/* ZD PDF Takeoff — BOQ in the house format: the takeoff's quantities (and the QS's own calculations) written as the office's BOQ
   workbook — a Main BOQ (BOQ No. 1 Grey Structure, BOQ No. 2 Finishing: sections 1, 2 …, items 4.2.1, elements a) …, floor rows
   i- Basement, ii- Ground Floor …), a Measurement sheet with one block per BOQ item in the BOQ's own order (floor by floor, each
   measurement Nos × L × B × H, deductions as Less rows, typical floors × N, a Sub-total per floor and the item's TOTAL), a BOQ Summary
   and Parameters & Notes — every Main BOQ quantity a live link to its Measurement cell. Opened full screen from Costing → BOQ (house
   format), kept with the project (P.proj.zb), loaded only when it is opened (with takeoff.js's ?v=).

   An item's quantity comes from:
   - takeoff conditions the QS links to it (never linked by itself: suggestions are listed, the QS picks) — a condition's own quantity,
     length, wall area, volume, area, perimeter, perimeter less doors or count, or one of its assembly lines — measurement by
     measurement, each on its floor (the takeoff's floors: floor folders, Move to floor, sheet info);
   - rows typed or pasted (from Excel, or a CSV of the AutoCAD routines: Description, Floor, Nos, Length, Width, Height, Qty);
   - for reinforcement: the concrete items it is in × kg per cft (the office's factors: raft 3.0, columns 6.5, slab & beams 4.5 …).
   The standard items (descriptions in the office's own wording) come from boq-lib.json — picked by the QS, never added by themselves.
   Rates only from a Rate Analysis code or a rate typed with its source and date — the source goes beside the BOQ, never a rate made up. */
let A = null, UI = null, LIB = null;
const MAXUNDO = 60;
export function open(api, opts){
  A = api; css();
  if (!A.P.proj) return A.toast("Open a project first", 2400);
  A.P.proj.zb = norm(A.P.proj.zb);
  UI = {sel: null, undo: [], redo: [], q: ""};
  build(); syncFloors(); render();
  libLoad().then(() => { if (!UI) return; if (opts && opts.book) bookDialog(); else if (!ZB().rows.length) templateDialog(true); });   // (book: AutoBOQ's New BOQ from my calculation)
}
export function close(){ if (!UI) return; window.removeEventListener("keydown", onKey, true); const r = document.getElementById("zbRoot"); if (r) r.remove(); UI = null; A.refresh(); }
export const isOpen = () => !!UI;
export async function exportExcel(api){ A = api; if (!A.P.proj) return; A.P.proj.zb = norm(A.P.proj.zb); if (!ZB().rows.some(r => r.t === "item")) return A.toast("No BOQ yet — Costing → BOQ (house format) builds it", 3000); syncFloors(); await exportXls(); }
/* for tests and the AI: the BOQ worked out — every item with its floors and total */
export function model(api){ A = api; A.P.proj.zb = norm(A.P.proj.zb); syncFloors(); return calc(); }
/* every BOQ item's Measurement lines, numbered as the workbook numbers them, with the measurements each was taken from (its; none: typed, or
   steel worked out from a concrete item), for the backup drawing -> {items: [{id, no, what, unit, rows: [{sn, its, q}]}], unused: conditions in no item} */
export function marks(api){
  const C = model(api); return {unused: C.unused.map(c => c.id), items: mainRows(C, true).filter(x => x.k === "item").map(x => { const g = C.items.get(x.r.id); let sn = 0;
    return {id: x.r.id, no: fullNo(x.r), what: short(whatOf(x.r), 60), unit: x.r.unit || "", rows: g ? g.fls.flatMap(f => f.lines.map(l => ({sn: ++sn, its: l.its, q: l.zero ? 0 : (l.q || 0) * f.x}))) : []}; })};
}
export async function library(api){ A = api || A; return libLoad(); }
export function addFromLibrary(api, keys){ A = api; A.P.proj.zb = norm(A.P.proj.zb); return libLoad().then(L => { const n = insertLib(L, new Set(keys)); A.save(); return n; }); }

/* ------------------------------------------------------------------ the model */
function norm(zb){
  zb = zb && typeof zb === "object" ? zb : {};
  zb.v = 1; zb.rows = Array.isArray(zb.rows) ? zb.rows : []; zb.floors = Array.isArray(zb.floors) ? zb.floors : [];
  const h = zb.head = zb.head && typeof zb.head === "object" ? zb.head : {};
  h.title = h.title == null ? "" : String(h.title); h.client = h.client == null ? "" : String(h.client); h.sub = h.sub == null ? "BILL OF QUANTITIES" : String(h.sub);
  h.factor = +h.factor > 0 ? +h.factor : 1; h.dec = h.dec === "" || h.dec == null ? 0 : Math.max(-1, Math.min(3, Math.round(+h.dec)));   // -1: not rounded
  h.zeros = !!h.zeros; h.nofl = h.nofl ? String(h.nofl) : "General";
  h.typ = h.typ === "one" ? "one" : "each";   // a typical floor in the Main BOQ: a row for each real floor (quantity ÷ N), or one row × N
  h.msheets = h.msheets === "each" ? "each" : "one";   // the measurement: one sheet of blocks, or a sheet for each item (Askari-11)
  h.close = h.close == null ? "" : String(h.close);   // the closing sentence put after new standard items ("" = the library's)
  zb.rows.forEach(r => { r.t = r.t || "item"; r.id = r.id || A.uid("B"); if (r.t === "item") { r.links = Array.isArray(r.links) ? r.links : []; r.meas = Array.isArray(r.meas) ? r.meas : []; r.steel = Array.isArray(r.steel) ? r.steel : []; if (r.fw == null) r.fw = true; } });
  zb.floors.forEach(f => { if (!(f.rep > 1)) delete f.rep; f.n = String(f.n == null ? "" : f.n); f.as = f.as == null || f.as === "" ? (f.n || h.nofl) : String(f.as); f.x = +f.x > 0 ? +f.x : 1; });
  return zb;
}
const ZB = () => A.P.proj.zb;
const rowById = id => ZB().rows.find(r => r.id === id) || null;
const low = s => String(s == null ? "" : s).replace(/\s+/g, " ").trim().toLowerCase();
const num = v => { if (v == null || v === "") return null; const x = +String(v).replace(/,/g, ""); return isFinite(x) ? x : null; };
const nz = v => v != null && v !== 0;
const isNosU = u => /^\s*(nos?|no\.|each|nr)\s*\.?\s*$/i.test(String(u || ""));
const isTon = u => /^\s*(ton|tons|mt|m\.t|tonne)s?\s*\.?\s*$/i.test(String(u || ""));
const roman = n => { const R = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]]; let s = ""; for (const [v, t] of R) while (n >= v) { s += t; n -= v; } return s; };
function edit(fn){   // every change: one undo step, saved, drawn again
  UI.undo.push(JSON.stringify(ZB())); if (UI.undo.length > MAXUNDO) UI.undo.shift(); UI.redo = [];
  fn(); A.save(); syncFloors(); render();
}
function undo(redo){ const from = redo ? UI.redo : UI.undo, to = redo ? UI.undo : UI.redo; if (!from.length) return A.toast(redo ? "Nothing to redo" : "Nothing to undo", 1500);
  to.push(JSON.stringify(ZB())); A.P.proj.zb = norm(JSON.parse(from.pop())); A.save(); syncFloors(); render(); }

/* ------------------------------------------------------------------ floors: the takeoff's floors (and those typed on rows), in order,
   each with the name it has in the BOQ and how many floors it stands for (a typical floor: × N — its folder's Repeats in the takeoff
   (f.rep), else read from "1st to 8th" when first met). The takeoff's own quantities already hold a folder's × N, so a floor that has
   it is measured here for one floor and counted × N once: 96 Sft on a folder × 8 is 96 × 8 = 768, as on the sheet and the bill */
function typN(name){
  const s = String(name || ""), m = s.match(/(\d+)\s*(?:st|nd|rd|th)?\s*(?:floor)?\s*(?:to|-|–|—|till|upto|up to)\s*(\d+)\s*(?:st|nd|rd|th)?/i);
  if (m) { const a = +m[1], b = +m[2]; if (b > a && b - a < 200) return b - a + 1; }
  const x = s.match(/[×x]\s*(\d{1,3})\b/i); if (x && +x[1] > 1) return +x[1];
  return 1;
}
function takeoffFloors(){   // the floor names the takeoff's measurements are in, in the takeoff's floor order
  const P = A.P.proj, L = P.items.map(it => { const f = String(A.locOf(it).floor || "").trim(); return {n: f, b: "", f}; });
  return A.floorSort(L).filter(n => n !== "");
}
function folderReps(){   // {floor name: N} of the takeoff's typical floor folders that hold measurements (the largest, when pages differ)
  const m = new Map(); A.P.proj.items.forEach(it => { const n = A.repOf(it); if (n > 1) { const k = low(A.locOf(it).floor); m.set(k, Math.max(n, m.get(k) || 1)); } }); return m;
}
function syncFloors(){   // every floor met (takeoff or typed) has its entry: new ones at the end, × N from its folder, else from the name (flagged in Check)
  const zb = ZB(), have = new Map(zb.floors.map(f => [low(f.n), f])), REP = folderReps();
  const add = n => { const k = low(n); if (have.has(k)) return; const r = REP.get(k) || 1, f = {n, as: n || zb.head.nofl, x: r > 1 ? r : typN(n), auto: !(r > 1) && typN(n) > 1}; if (r > 1) f.rep = r; zb.floors.push(f); have.set(k, f); };
  zb.floors.forEach(f => { const r = REP.get(low(f.n)) || 1;   // the folder's Repeats changed since: followed; a × typed here by hand is left (calc counts the takeoff's lines by the folder)
    if (r > 1 && (f.auto || f.rep || f.x === r)) { f.x = r; f.rep = r; f.auto = false; } else if (!(r > 1) && f.rep) { delete f.rep; f.x = typN(f.n); f.auto = f.x > 1; } });
  takeoffFloors().forEach(add);
  zb.rows.forEach(r => { if (r.t === "item") r.meas.forEach(m => add(String(m.fl || "").trim())); });
  if (zb.rows.some(r => r.t === "item" && (r.links.length || r.meas.some(m => !String(m.fl || "").trim())))) add("");
}
const flEntry = n => ZB().floors.find(f => low(f.n) === low(n)) || {n, as: n || ZB().head.nofl, x: 1};
const flOrder = () => new Map(ZB().floors.map((f, i) => [low(f.n), i]));

/* ------------------------------------------------------------------ quantities: every item's measurement lines by floor */
function calc(){
  const zb = ZB(), memo = {loc: new Map(), ml: new Map(), bill: new Map()}, out = new Map(), ord = flOrder(), P = A.P.proj;
  const reps = new Map(), repOf = it => { let v = reps.get(it.id); if (v == null) { v = A.repOf(it); reps.set(it.id, v); } return v; };
  const flOf = it => { let v = memo.loc.get(it.id); if (v == null) { v = String(A.locOf(it).floor || "").trim(); memo.loc.set(it.id, v); } return v; };
  const used = new Set();
  /* a line's m: how many floors its quantity stands for (its folder's × N; 0: as the floor's own ×). All the lines of a floor the same:
     that is the floor's ×. A floor holding both (typed rows on a floor set to × 1 here, its folder × 8): × 1, each line with its own */
  const evenOut = (f, x) => { const M = new Set(f.lines.map(l => l.m || x)); if (M.size <= 1) { f.x = M.size ? [...M][0] : x; return; }
    f.x = 1; f.lines = f.lines.map(l => { const n = l.m || x; if (!(n > 1)) return l; const o = Object.assign({}, l, {q: l.q * n, d: l.d + " × " + n + " floors"}); if (l.steel) { o.L = l.L * n; o.d = l.d; } else if (!l.qOnly && !l.asm) o.nos = (l.nos != null ? l.nos : 1) * n; return o; }); };
  const group = (row, lines) => {
    const g = new Map(); lines.forEach(l => { const k = low(l.fl); if (!g.has(k)) g.set(k, {fl: l.fl, lines: []}); g.get(k).lines.push(l); });
    const fls = [...g.values()].sort((a, b) => (ord.has(low(a.fl)) ? ord.get(low(a.fl)) : 1e9) - (ord.has(low(b.fl)) ? ord.get(low(b.fl)) : 1e9));
    fls.forEach(f => { const e = flEntry(f.fl); f.as = e.as; evenOut(f, e.x); f.one = f.x > 1 && !(e.x > 1); f.sum = f.lines.reduce((a, l) => a + (l.zero ? 0 : l.q), 0); f.tot = f.sum * f.x; });
    return {row, fls, lines: fls.flatMap(f => f.lines), tot: fls.reduce((a, f) => a + f.tot, 0), issues: []};
  };
  const items = zb.rows.filter(r => r.t === "item");
  items.filter(r => !r.steel.length).forEach(row => {
    const L = [], iss = [];
    row.links.forEach(lk => { const x = linkLines(lk, flOf, memo, repOf); used.add(lk.cond); x.lines.forEach(l => L.push(l)); if (x.issue) iss.push(x.issue);
      if (x.unit && row.unit && A.normU(x.unit) !== A.normU(row.unit) && !(isTon(row.unit) && /^kg$/i.test(x.unit))) iss.push(x.name + " is in " + x.unit + ", the item in " + row.unit); });
    row.meas.forEach(m => L.push(typedLine(m)));
    const g = group(row, L); g.issues = iss; out.set(row.id, g);
  });
  items.filter(r => r.steel.length).forEach(row => {   // reinforcement: the concrete items it is in × kg / cft (after them: they are worked out first)
    const L = [];
    row.steel.forEach(s => { const src = out.get(s.src), f = +s.f || 0; if (!src || !src.row) return;
      src.fls.forEach(fl => L.push({d: "Steel in item " + (fullNo(src.row) || short(src.row.desc, 30)) + " @ " + f + " kg / cft", fl: fl.fl, m: fl.x, L: fl.sum, W: f, H: isTon(row.unit) ? 0.001 : null, sign: 1, q: fl.sum * f * (isTon(row.unit) ? 0.001 : 1), steel: s.src, note: isTon(row.unit) ? "kg ÷ 1000 = ton" : "" })); });
    row.meas.forEach(m => L.push(typedLine(m)));
    out.set(row.id, group(row, L));
  });
  const unused = P.conds.filter(c => !used.has(c.id) && P.items.some(i => i.cond === c.id));
  return {items: out, unused, flOf, repOf};
}
const QT_UNIT = {len: "ft", area: "Sft", vol: "cft", sarea: "Sft", per: "ft", pd: "ft", n: "Nos"};
function linkLines(lk, flOf, memo, repOf){   // quantities of one floor: a line's m is its folder's × N (0: none set)
  const c = A.cond(lk.cond); if (!c) return {lines: [], issue: "a linked condition was deleted", name: "?"};
  if (lk.asm) {
    const a = (c.asm || []).find(x => x.id === lk.asm); if (!a) return {lines: [], issue: c.name + ": its assembly line was deleted", name: c.name};
    const keys = new Map(), lines = []; A.P.proj.items.filter(i => i.cond === c.id && repOf(i)).forEach(i => { const k = flOf(i), n = repOf(i); keys.set(n + "|" + k, [k, n]); });
    keys.forEach(([k, n], kn) => { let B = memo.bill.get(kn); if (!B) { B = A.billLines(it => flOf(it) === k && repOf(it) === n); memo.bill.set(kn, B); }
      const l = B.find(x => x.kind === "asm" && x.c.id === c.id && x.a.id === a.id); if (!l || l.err) return;
      lines.push({d: c.name + " → " + a.name + (a.f ? " (" + a.f + (+a.w ? " + " + a.w + " % waste" : "") + ")" : ""), fl: k ? flName(k) : "", q: l.qty / n, m: n > 1 ? n : 0, sign: 1, src: c.name, asm: true, its: A.P.proj.items.filter(i => i.cond === c.id && flOf(i) === k && repOf(i) === n).map(i => i.id)}); });
    return {lines, unit: a.unit, name: c.name + " → " + a.name};
  }
  const qt = lk.qt || "q", key = c.id + "|" + qt; let ML = memo.ml.get(key);
  if (!ML) { ML = A.measLines(c, qt); memo.ml.set(key, ML); }
  const unit = qt === "q" ? c.unit : QT_UNIT[qt] || c.unit, name = c.name + (qt !== "q" ? " · " + A.QT_NAMES[qt] : "");
  if (!ML.length && !A.P.proj.items.some(i => i.cond === c.id)) return {lines: [], unit, name};
  if (!ML.length) return {lines: [], unit, name, issue: c.name + " has no " + (A.QT_NAMES[qt] || "quantity").toLowerCase() + " (height / thickness not set)"};
  const by = new Map(); ML.forEach(r => { const k = flOf(r.it), n = repOf(r.it); if (!n) return; const kn = n + "|" + k; if (!by.has(kn)) by.set(kn, {k, n, rs: []}); by.get(kn).rs.push(r); });
  const lines = []; let issue = "";
  by.forEach(({k, n, rs}) => {
    const want = A.condQ(c, qt, it => flOf(it) === k && repOf(it) === n), exp = want ? want.v / n : 0, m = n > 1 ? n : 0, got = rs.reduce((a, r) => a + r.qty, 0);
    if (Math.abs(got - exp) > Math.max(0.01, Math.abs(exp) * 1e-4)) {   // (rows that do not add up to the takeoff's own figure: the figure, as one row)
      lines.push({d: name + " — as measured on " + (k || "the drawings") + " (" + rs.length + " measurements)", fl: k ? flName(k) : "", q: exp, m, sign: 1, src: c.name, its: [...new Set(rs.map(r => r.it.id))]}); issue = issue || c.name + ": a floor's rows did not add up exactly — its total used"; return; }
    rs.forEach(r => lines.push({d: (r.it.label || defName(r.it, c)) + (r.note ? " — " + r.note : ""), pg: A.pageName(r.it), fl: k ? flName(k) : "", m, sign: r.sign, nos: r.nos, L: r.A != null ? r.A : r.L, W: r.W, H: r.H, F: r.F, q: r.qty, zero: r.zero, src: c.name, area: r.A != null, its: [r.it.id]}));
  });
  return {lines, unit, name, issue};
}
const flName = k => { const f = ZB().floors.find(x => low(x.n) === low(k)); return f ? f.n : k; };
const defName = (it, c) => it.kind === "open" ? "Opening" : it.kind === "ded" ? (c.type === "area" ? "Less: void" : "Less: length") : c.type === "count" ? c.name : c.name;
function typedLine(m){
  const d = [num(m.nos), num(m.l), num(m.b), num(m.h)], has = d.some(v => v != null), sg = m.less ? -1 : 1;
  const q = has ? sg * d.filter(v => v != null).reduce((a, v) => a * v, 1) : sg * (num(m.q) || 0);
  return {d: (m.less ? "Less: " : "") + (m.d || "Typed"), fl: String(m.fl || "").trim(), sign: sg, nos: d[0], L: d[1], W: d[2], H: d[3], q, typed: true, qOnly: !has, id: m.id, rm: m.rm || ""};
}
/* a description's bold words are written **so** (the office's Main BOQ: the item's phrase in bold, the rest plain) */
const plain = s => String(s == null ? "" : s).replace(/\*\*/g, "");
const runs = s => { const out = []; String(s == null ? "" : s).split("**").forEach((t, i) => { if (t) out.push({t, b: i % 2 === 1}); }); return out; };
const clipRaw = (s, n) => { s = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + " …" : s; };   // (its ** marks kept)
const short = (s, n) => { s = plain(s).replace(/\s+/g, " ").trim(); const i = s.search(/[.;:]\s/); if (i > 20 && i < n) s = s.slice(0, i); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
/* a quantity as the Main BOQ shows it: × the quantity factor, rounded as set (Nos to whole numbers, ton to 3 dp) */
function bq(v, unit){ const h = ZB().head, d = isTon(unit) ? 3 : h.dec < 0 ? null : h.dec; const x = v * h.factor; return d == null ? x : Math.round(x * 10 ** d) / 10 ** d; }
const r2c = v => Math.round((+v || 0) * 100 + 1e-7) / 100;
function rateOfRow(r){   // {rate, src, date, ok, na}: a Rate Analysis code's built-up rate, or a rate typed with its source and date — to the paisa, as it is shown and as the workbook has it, so qty x rate is the amount in both
  if (String(r.ra || "").trim()) { const x = A.rateOf({ra: r.ra}, r.unit || ""); return x.na ? {rate: 0, na: x.na, src: "RA " + r.ra} : {rate: r2c(x.rate), src: (x.src || "RA " + r.ra), date: x.date || "", ok: true}; }
  const v = num(r.rate); if (!(v > 0)) return {rate: 0};
  return {rate: r2c(v), src: r.rsrc || "", date: r.rdate || "", ok: !!(r.rsrc && r.rdate)};
}
/* the Main BOQ as rows: parts, sections, headings, items — an item measured on several floors as a heading and its floor rows i- ii- …;
   a typical floor (× N) a row for each real floor, its quantity ÷ N (Askari-11) — or one row "(N floors)" when the settings say so */
function mainRows(C, forExport){
  const zb = ZB(), out = [], has = r => { const g = C.items.get(r.id); return !!(g && g.lines.length); }, keep = r => zb.head.zeros || !forExport || has(r);
  const rows = zb.rows, each = zb.head.typ !== "one";
  rows.forEach((r, i) => {
    if (r.t !== "item") { if (forExport && !zb.head.zeros) {   // a heading with no item left under it (all without quantity) is left out
        const lv = lvOf(r); let any = false; for (let j = i + 1; j < rows.length; j++) { const x = rows[j]; if (x.t !== "item" && x.t !== "note" && lvOf(x) <= lv) break; if (x.t === "item" && (keep(x) || String(x.nil || "").trim())) { any = true; break; } } if (!any) return; }
      out.push({k: r.t, r}); return; }
    if (!keep(r)) { if (String(r.nil || "").trim()) out.push({k: "nil", r}); return; }   // not on the drawings: its line of text ("Carpet - not shown on the drawing.")
    const g = C.items.get(r.id), fls = g ? g.fls.filter(f => f.lines.length) : [], fw = r.fw && (fls.length > 1 || (fls.length === 1 && fls[0].fl !== ""));
    if (!fw) { out.push({k: "item", r, g, qty: g ? g.tot : 0}); return; }
    out.push({k: "item", r, g, head: true}); let n = 0;
    fls.forEach(f => {
      if (each && f.x > 1 && !f.one) realNames(f.as, f.x).forEach(nm => { n++; out.push({k: "floor", r, g, f, div: f.x, rn: roman(n), nm, txt: roman(n) + "- " + nm, qty: f.tot / f.x}); });
      else { n++; const nm = f.as + (f.x > 1 ? " (" + f.x + " floors)" : ""); out.push({k: "floor", r, g, f, div: 1, rn: roman(n), nm, txt: roman(n) + "- " + nm, qty: f.tot}); }
    });
  });
  return out;
}
const ordS = n => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ({1: "st", 2: "nd", 3: "rd"}[n % 10] || "th"));
/* the real floors a typical floor stands for: "1st to 8th Floor" → 1st Floor … 8th Floor; "1st & 2nd Floor" → 1st Floor, 2nd Floor; else "<name> (k of N)" */
function realNames(as, x){
  const s = String(as || ""), m = s.match(/(\d+)\s*(?:st|nd|rd|th)?\s*(?:floor)?\s*(?:to|-|–|—|till|upto|up to)\s*(\d+)\s*(?:st|nd|rd|th)?/i);
  if (m && +m[2] - +m[1] + 1 === x) return Array.from({length: x}, (_, k) => ordS(+m[1] + k) + " Floor");
  const o = [...s.matchAll(/\b(\d+)\s*(?:st|nd|rd|th)\b/gi)].map(y => +y[1]);
  if (o.length === x) return o.map(k => ordS(k) + " Floor");
  return Array.from({length: x}, (_, k) => s + " (" + (k + 1) + " of " + x + ")");
}
const LV = {part: 1, sec: 2, head: 3};
const lvOf = r => +r.lv > 0 ? +r.lv : LV[r.t] || 9;
/* an item's number as the BOQ reads it: "a)" under paragraph 4.2.4 → "4.2.4 a)" (for sheet names, block titles, the Summary) */
function fullNo(r){
  const no = String(r.no || "").trim(); if (/\d/.test(no)) return no;
  const rows = ZB().rows; for (let i = rows.indexOf(r) - 1; i >= 0; i--) { const x = rows[i]; if (x.t === "part") break; if ((x.t === "head" || x.t === "sec") && /\d/.test(String(x.no || ""))) return String(x.no).trim() + (no ? " " + no : ""); }
  return no;
}

/* ------------------------------------------------------------------ the library (boq-lib.json): the office's standard items */
async function libLoad(){
  if (LIB) return LIB;
  try { const r = await fetch("./boq-lib.json" + (A.ver || ""), {cache: "no-cache"}); if (!r.ok) throw new Error("HTTP " + r.status); LIB = await r.json(); }
  catch (e) { LIB = {v: 0, parts: [], err: String(e.message || e)}; }
  return LIB;
}
/* the library's items picked (by key) put in the BOQ — with their part, section and heading rows, in the library's order; an item already
   in the BOQ (same key) is not added again. An item with sub-items (a), b) …) ticked becomes a heading with those items under it.
   Returns how many items were added */
function insertLib(L, keys){
  const zb = ZB(), have = () => new Set(zb.rows.filter(r => r.key).map(r => r.key)), closing = zb.head.close === "-" ? "" : zb.head.close || L.closing || ""; let n = 0;
  const H0 = have();
  (L.parts || []).forEach(p => {
    const ordOf = new Map(); p.rows.forEach((r, i) => { ordOf.set(r.t === "item" ? r.key : p.no + "|" + r.no + "|" + r.desc, i); (r.subs || []).forEach((x, k) => ordOf.set(x.key, i + (k + 1) / 1000)); });
    const ordRow = x => { const k = x.key || x.lkey; return k != null && ordOf.has(k) ? ordOf.get(k) : -1; };
    const subsOf = r => (r.subs || []).filter(x => keys.has(x.key) && !H0.has(x.key));
    const pick = p.rows.filter(r => r.t === "item" && ((keys.has(r.key) && !H0.has(r.key)) || subsOf(r).length)); if (!pick.length) return;
    const want = new Set(); p.rows.forEach((r, i) => { if (!(r.t === "item" && pick.includes(r))) return; let lv = 9;   // its headings above it
      for (let j = i - 1; j >= 0 && lv > 1; j--) { const h = p.rows[j]; if (h.t === "item" || h.t === "note") continue; const hl = lvOf(h); if (hl < lv) { want.add(h); lv = hl; } } });
    let pr = zb.rows.find(r => r.t === "part" && (r.lib === p.no || low(r.desc) === low(p.title)));
    if (!pr) { pr = {id: A.uid("B"), t: "part", no: "", desc: p.title, lib: p.no}; zb.rows.push(pr); }
    const put = (nr, o) => {   // after every row of this part that comes before it in the library (a row of your own stays with the row above it)
      const pi = zb.rows.indexOf(pr); let at = pi + 1, last = -1;
      for (let j = pi + 1; j < zb.rows.length && zb.rows[j].t !== "part"; j++) { let x = ordRow(zb.rows[j]); if (x < 0) x = last; else last = x; if (x < o) at = j + 1; }
      zb.rows.splice(at, 0, nr); };
    const item = (o, r) => Object.assign({id: A.uid("B"), t: "item", links: [], meas: [], steel: [], fw: r.fw !== false, unit: r.unit || ""}, r.kg ? {kg: r.kg} : {}, r.steelAuto ? {steelAuto: true} : {}, r.qt ? {qt: r.qt} : {}, o);
    p.rows.forEach((r, i) => {
      if (r.t !== "item") { if (!want.has(r)) return; const lk = p.no + "|" + r.no + "|" + r.desc; if (zb.rows.some(x => x.lkey === lk || (r.key && x.key === r.key))) return;
        put(Object.assign({id: A.uid("B"), t: r.t, no: r.no || "", desc: (r.desc || "") + (r.close && closing ? " " + closing : ""), lkey: lk}, r.key ? {key: r.key} : {}, r.lv ? {lv: r.lv} : {}, r.para ? {para: true} : {}, r.rule ? {rule: r.rule} : {}), i); return; }
      if (!pick.includes(r)) return;
      const sp = subsOf(r), desc = (r.desc || "") + (r.close && closing ? " " + closing : "");
      if (!sp.length) { put(item(Object.assign({no: r.no || "", desc, bold: r.bold || "", key: r.key, nil: r.nil || ""}, r.rule ? {rule: r.rule} : {}), r), i); n++; return; }
      if (!have().has(r.key)) put(Object.assign({id: A.uid("B"), t: "head", no: r.no || "", desc, bold: r.bold || "", key: r.key, para: true}, r.rule ? {rule: r.rule} : {}), i);
      sp.forEach(x => { put(item({no: x.no || "", desc: "**" + plain(x.desc) + "**", key: x.key, unit: x.unit || r.unit || ""}, r), ordOf.get(x.key)); n++; });
    });
  });
  if (n) zb.rows.filter(r => r.t === "item" && r.steelAuto && !r.steel.length).forEach(r => { r.steel = zb.rows.filter(x => x.t === "item" && +x.kg > 0).map(x => ({src: x.id, f: +x.kg})); });
  return n;
}

/* ------------------------------------------------------------------ the page */
function build(){
  const old = document.getElementById("zbRoot"); if (old) old.remove();
  const root = document.createElement("div"); root.id = "zbRoot"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "BOQ — house format");
  const B = (w, tip, h, cls) => `<button class="btn sm${cls ? " " + cls : ""}" data-z="${w}" title="${tip}">${h}</button>`;
  root.innerHTML = `<div class="zbHead"><b class="zbT">BOQ — house format</b><span class="zbP"></span><span style="flex:1"></span><span class="zbTot"></span>${B("close", "Back to the drawing (the BOQ is kept with the project)", "&times; Close")}</div>
    <div class="zbBar">
      <span class="grpb">${B("tpl", "Add standard items from the office library: BOQ No. 1 Grey Structure, BOQ No. 2 Finishing — descriptions in the office's own wording", "&#128214; Standard items")}${B("floors", "Floors: their order, their names in the BOQ, typical floors × N", "&#127970; Floors")}${B("head", "Project name, title, quantity factor, rounding", "&#9881; BOQ settings")}</span>
      <span class="grpb">${B("item", "A new item below the selected row", "+ Item")}${B("sec", "A new section heading below", "+ Section")}${B("hd", "A new sub-heading (no quantity) below", "+ Heading")}${B("up", "Move the selected row up (Alt+↑)", "&#8593;")}${B("down", "Move the selected row down (Alt+↓)", "&#8595;")}${B("dup", "Duplicate the selected row", "Duplicate")}${B("del", "Delete the selected row (Ctrl+Z brings it back)", "Delete")}${B("renum", "Number the sections 1, 2, 3 … again in each BOQ (their items follow)", "Renumber")}</span>
      <span class="grpb">${B("import", "Your own calculation: paste rows from Excel or open a CSV (e.g. from the AutoCAD routines) into the selected item", "&#128203; Import calculation")}${B("book", "A whole calculation workbook at once (Excel or CSV): each row to the BOQ item its own sheet names — the calculation template, the office Measurement sheet, or a sheet per item. You see where every group goes before it is added", "&#128209; Import workbook")}${B("calc", "The calculation template (Excel): a sheet to fill — BOQ item from a pick list of the standard items, Floor, Nos × L × B × H", "Template")}${B("check", "Items with no quantity, conditions not in the BOQ, typical floors, rates without a dated source", "Check")}${B("undo", "Undo (Ctrl+Z)", "&#8630;")}${B("redo", "Redo (Ctrl+Y)", "&#8631;")}</span>
      <span style="flex:1"></span><input type="search" class="zbQ" placeholder="Find item or description" aria-label="Find in the BOQ">
      ${B("xls", "Excel in the house format — Main BOQ, Measurement (one block per item, floor-wise), BOQ Summary, Parameters & Notes; every Main BOQ quantity linked to its Measurement cell", "Export Excel", "pri")}</div>
    <div class="zbMain"><div class="zbList" tabindex="0"></div><aside class="zbPane"></aside></div>
    <div class="zbFoot"><span class="zbSt" aria-live="polite"></span></div>`;
  document.body.appendChild(root);
  root.addEventListener("click", onClick); root.addEventListener("change", onChange); root.addEventListener("input", onInput);
  root.querySelector(".zbQ").addEventListener("input", e => { UI.q = e.target.value; renderList(); });
  window.removeEventListener("keydown", onKey, true); window.addEventListener("keydown", onKey, true);
}
const $z = s => document.querySelector("#zbRoot " + s);
const E = s => A.esc(s);
function render(){ if (!UI) return; UI.C = calc(); renderHead(); renderList(); renderPane(); }
function renderHead(){
  const zb = ZB(), C = UI.C, rows = mainRows(C, false);
  let amt = 0, unpr = 0; rows.forEach(x => { if (x.qty == null) return; const rt = rateOfRow(x.r); amt += bq(x.qty, x.r.unit) * (rt.rate || 0); if (!(rt.rate > 0) && x.qty) unpr++; });
  $z(".zbP").textContent = (zb.head.title || A.P.proj.name || "") + " · " + zb.rows.filter(r => r.t === "item").length + " items";
  $z(".zbTot").innerHTML = amt ? "Total PKR <b>" + A.f2(amt) + "</b>" + (unpr ? " · " + unpr + " unpriced" : "") : unpr ? "Not priced yet" : "";
  const n = checkList(C).length; $z(".zbSt").textContent = n ? n + " point" + (n > 1 ? "s" : "") + " to check — press Check" : "No points to check";
}
function renderList(){
  const C = UI.C, rows = mainRows(C, false), q = low(UI.q), el = $z(".zbList");
  const hit = r => !q || low([r.no, r.desc, r.bold, r.unit].join(" ")).includes(q);
  const tr = x => {
    const r = x.r, sel = UI.sel === r.id ? " sel" : "";
    if (x.k === "part") return `<tr class="zpart${sel}" data-r="${r.id}"><td colspan="7">${E(r.desc)}</td></tr>`;
    if (x.k === "sec") return `<tr class="zsec${sel}" data-r="${r.id}"><td class="no">${E(r.no)}</td><td colspan="6">${E(r.desc)}</td></tr>`;
    if (x.k === "head") return `<tr class="zhd${r.para ? " zpara" : ""}${sel}" data-r="${r.id}"><td class="no">${E(r.no)}</td><td colspan="6">${r.para || String(r.desc || "").includes("**") ? runs(String(r.desc || "").length > 300 ? String(r.desc).slice(0, 299) + "…" : r.desc).map(y => y.b ? "<b>" + E(y.t) + "</b>" : E(y.t)).join("") : E(r.desc)}</td></tr>`;
    if (x.k === "note" || x.k === "nil") return `<tr class="znote${sel}" data-r="${r.id}"><td class="no"></td><td colspan="6">${E(r.desc)}</td></tr>`;
    const rt = rateOfRow(r);
    if (x.k === "floor") { const v = bq(x.qty, r.unit); return `<tr class="zfl" data-r="${r.id}"><td></td><td>${E(x.txt)}</td><td>${E(r.unit)}</td><td class="n">${fmtQ(v, r.unit)}</td><td class="n">${rt.rate ? A.f2(rt.rate) : ""}</td><td class="n">${rt.rate ? A.f2(v * rt.rate) : ""}</td><td></td></tr>`; }
    const g = x.g, has = g && g.lines.length, warn = (g && g.issues.length) || (rt.rate > 0 && !rt.ok) || rt.na;
    const v = x.head ? null : bq(x.qty || 0, r.unit);
    return `<tr class="zit${sel}${has ? "" : " zero"}" data-r="${r.id}"><td class="no">${E(r.no)}</td><td><div class="zd">${runs(clipRaw(r.desc, 180)).map(x => x.b ? "<b>" + E(x.t) + "</b>" : E(x.t)).join("")}</div>${r.bold ? `<div class="zb">${E(short(r.bold, 120))}</div>` : ""}${has ? "" : '<div class="zmut">no quantity yet — link a takeoff condition or type rows</div>'}</td>
      <td>${x.head ? "" : E(r.unit)}</td><td class="n">${x.head ? "" : has ? fmtQ(v, r.unit) : "—"}</td><td class="n">${x.head ? "" : rt.rate ? A.f2(rt.rate) : ""}</td><td class="n">${x.head || !rt.rate ? "" : A.f2(v * rt.rate)}</td><td>${warn ? '<span class="zw" title="See Check">&#9888;</span>' : ""}</td></tr>`;
  };
  el.innerHTML = `<table class="zbT"><thead><tr><th>Item No</th><th>Description</th><th>Unit</th><th>Quantity</th><th>Rate</th><th>Amount- Rs.</th><th></th></tr></thead><tbody>${rows.filter(x => hit(x.r)).map(tr).join("") || '<tr><td colspan="7" class="zmut" style="padding:20px">No items yet — press <b>Standard items</b> to start from the office library, or + Item.</td></tr>'}</tbody></table>`;
  const s = el.querySelector("tr.sel"); if (s && UI.scroll) { s.scrollIntoView({block: "nearest"}); UI.scroll = false; }
}
const fmtQ = (v, u) => isNosU(u) ? Math.round(v).toLocaleString("en-US") : (+v).toLocaleString("en-US", {minimumFractionDigits: 0, maximumFractionDigits: ZB().head.dec < 0 ? 3 : Math.max(isTon(u) ? 3 : 0, ZB().head.dec)});
function renderPane(){
  const el = $z(".zbPane"), r = rowById(UI.sel);
  if (!r) { el.innerHTML = `<div class="zph"><b>How it works</b><ol><li><b>Standard items</b> — tick the items this project needs (office wording, house numbering).</li><li>Select an item and <b>link</b> the takeoff conditions that measure it — or type / paste your own calculation rows.</li><li><b>Floors</b> — order, names, typical floors × N.</li><li><b>Export Excel</b> — Main BOQ + Measurement + BOQ Summary + Parameters, all linked.</li></ol><p class="zmut">Big drawings: AutoCAD DWGs of 100 MB+ and PDFs of 1 GB open in the takeoff itself; for a drawing only AutoCAD can open, run your AutoCAD routines and import their CSV here.</p></div>`; return; }
  if (r.t !== "item") { el.innerHTML = `<div class="zpf"><div class="fg"><label>${{part: "BOQ (part) title", sec: "Section", head: r.para ? "Item paragraph (its a), b) … carry the quantities)" : "Heading", note: "Note"}[r.t]}</label></div>
      ${r.t === "note" ? "" : `<div class="fg"><label>No.</label><input type="text" data-f="no" value="${E(r.no || "")}"></div>`}
      <div class="fg"><label>Text <span class="zmut">— words between ** ** are bold</span></label><textarea data-f="desc" rows="${r.para ? 9 : 3}">${E(r.desc || "")}</textarea></div>${r.rule ? `<p class="small zrule"><b>How it is measured:</b> ${E(r.rule)}</p>` : ""}</div>`; return; }
  const C = UI.C, g = C.items.get(r.id) || {fls: [], lines: [], issues: [], tot: 0}, rt = rateOfRow(r), P = A.P.proj;
  const links = r.links.map(lk => { const c = A.cond(lk.cond), a = c && lk.asm ? (c.asm || []).find(x => x.id === lk.asm) : null;
    const opts = c ? ["q"].concat(A.condQTypes(c)).map(qt => `<option value="${qt}"${(lk.qt || "q") === qt && !lk.asm ? " selected" : ""}>${qt === "q" ? "its quantity (" + E(A.uL(c.unit)) + ")" : E(A.QT_NAMES[qt]) + " (" + QT_UNIT[qt] + ")"}</option>`).concat((c.asm || []).map(x => `<option value="asm:${x.id}"${lk.asm === x.id ? " selected" : ""}>→ ${E(x.name)} (${E(x.unit)})</option>`)).join("") : "";
    const q = c ? linkLines(lk, C.flOf, {loc: new Map(), ml: new Map(), bill: new Map()}, C.repOf).lines.reduce((s, l) => s + (l.zero ? 0 : l.q * (l.m || 1)), 0) : 0;
    return `<tr data-l="${lk.id}"><td>${c ? E(c.name) : '<span class="zw">deleted condition</span>'}${a ? "" : ""}</td><td>${c ? `<select data-lq="${lk.id}">${opts}</select>` : ""}</td><td class="n">${c ? A.f2(q) : ""}</td><td><button class="btn sm dng" data-z="unlink" data-id="${lk.id}" title="Take this link off the item">&times;</button></td></tr>`; }).join("");
  const sug = suggestions(r), linked = new Set(r.links.map(l => l.cond)), condOpt = c => `<option value="${c.id}">${E(c.name)} — ${E(A.uL(c.unit))}${c.boq ? " · " + E(c.boq) : ""}</option>`;
  const flList = ZB().floors.map(f => `<option value="${E(f.n)}">`).join("");
  const meas = r.meas.map(m => `<tr data-m="${m.id}"><td><input type="text" data-mf="d" value="${E(m.d || "")}" placeholder="e.g. Room 1 wall"></td><td><input type="text" data-mf="fl" value="${E(m.fl || "")}" list="zbFl" style="width:96px"></td>
      ${["nos", "l", "b", "h"].map(k => `<td><input type="text" data-mf="${k}" value="${E(m[k] == null ? "" : m[k])}" style="width:52px"></td>`).join("")}<td><input type="text" data-mf="q" value="${E(m.q == null ? "" : m.q)}" style="width:64px" title="A quantity typed as it is (when there are no dimensions)"></td>
      <td><input type="checkbox" data-mf="less"${m.less ? " checked" : ""} title="Less (a deduction)"></td><td class="n">${A.f2(typedLine(m).q)}</td><td><button class="btn sm dng" data-z="mdel" data-id="${m.id}">&times;</button></td></tr>`).join("");
  const conc = ZB().rows.filter(x => x.t === "item" && x.id !== r.id && !x.steel.length && /^c\.?ft$/i.test(String(x.unit || "").trim()));
  const steel = r.steel.map((s, i) => { const x = rowById(s.src); return `<tr><td>${x ? E((x.no ? x.no + " " : "") + short(x.desc, 60)) : '<span class="zw">deleted item</span>'}</td><td><input type="number" step="any" data-sf="${i}" value="${E(s.f)}" style="width:64px"> kg / cft</td><td><button class="btn sm dng" data-z="sdel" data-i="${i}">&times;</button></td></tr>`; }).join("");
  el.innerHTML = `<div class="zpf">
    <div class="grid3"><div class="fg"><label>Item No</label><input type="text" data-f="no" value="${E(r.no || "")}"></div><div class="fg"><label>Unit</label><input type="text" data-f="unit" value="${E(r.unit || "")}" list="zbU"></div>
      <div class="fg"><label class="pk" title="Its quantity floor by floor (i- Basement, ii- Ground Floor …) in the Main BOQ"><input type="checkbox" data-f="fw"${r.fw ? " checked" : ""}> Floor-wise rows</label></div></div>
    <datalist id="zbU">${["Cft", "Sft", "Rft", "Nos", "Kg", "Ton", "LS", "Job"].map(u => `<option value="${u}">`).join("")}</datalist><datalist id="zbFl">${flList}</datalist>
    <div class="fg"><label>Description <span class="zmut">— words between ** ** are bold in the Main BOQ</span></label><textarea data-f="desc" rows="5">${E(r.desc || "")}</textarea></div>
    ${r.rule ? `<p class="small zrule"><b>How it is measured:</b> ${E(r.rule)}</p>` : ""}
    <div class="fg"><label>Bold line (e.g. For Columns - having Cylinder Strength of f'c 6000 Psi)</label><input type="text" data-f="bold" value="${E(r.bold || "")}"></div>
    <div class="fg"><label>Remarks (column H — e.g. the backup drawing)</label><input type="text" data-f="rem" value="${E(r.rem || "")}"></div>
    <div class="fg"><label>When the drawings do not show it (no quantity): its line in the Main BOQ</label><input type="text" data-f="nil" value="${E(r.nil || "")}" placeholder="e.g. Carpet - not shown on the drawing."></div>
    <h4>Quantity from the takeoff</h4>
    ${r.links.length ? `<table class="zt"><thead><tr><th>Condition</th><th>Quantity</th><th>Now</th><th></th></tr></thead><tbody>${links}</tbody></table>` : '<p class="zmut">No condition linked.</p>'}
    <div class="zrow"><select data-z2="link"><option value="">+ Link a takeoff condition…</option>${sug.length ? `<optgroup label="Suggested — by name, unit or BOQ code (you choose)">${sug.filter(c => !linked.has(c.id)).map(condOpt).join("")}</optgroup>` : ""}<optgroup label="All conditions">${P.conds.filter(c => !linked.has(c.id)).map(condOpt).join("")}</optgroup></select></div>
    <h4>Your own calculation rows</h4>
    ${r.meas.length ? `<table class="zt zm"><thead><tr><th>Description</th><th>Floor</th><th>Nos</th><th>L</th><th>B</th><th>H / D</th><th>Qty</th><th title="Less">−</th><th>=</th><th></th></tr></thead><tbody>${meas}</tbody></table>` : '<p class="zmut">None — Nos × L × B × H in feet, or a quantity as it is.</p>'}
    <div class="zrow">${'<button class="btn sm" data-z="madd">+ Row</button><button class="btn sm" data-z="import">Paste / import…</button>'}</div>
    ${r.steel.length || /kg|ton/i.test(r.unit || "") || r.key === "steel" ? `<h4>Reinforcement from the concrete items</h4>${r.steel.length ? `<table class="zt"><tbody>${steel}</tbody></table>` : '<p class="zmut">None — steel = the concrete item\'s cft × kg per cft, floor by floor.</p>'}
      <div class="zrow"><select data-z2="steel"><option value="">+ A concrete item…</option>${conc.map(x => `<option value="${x.id}">${E((x.no ? x.no + " " : "") + short(x.desc, 60))}${+x.kg ? " (" + x.kg + " kg/cft)" : ""}</option>`).join("")}</select><button class="btn sm" data-z="sall" title="Every concrete item that has a factor (the office's kg per cft)">All with factors</button></div>` : ""}
    <h4>Rate</h4>
    <div class="grid3"><div class="fg"><label>Rate Analysis code</label><input type="text" data-f="ra" value="${E(r.ra || "")}" list="zbRa" placeholder="e.g. CON-012"></div><div class="fg"><label>or Rate PKR</label><input type="text" data-f="rate" value="${E(r.rate || "")}"></div><div class="fg"><label>Source</label><input type="text" data-f="rsrc" value="${E(r.rsrc || "")}" placeholder="e.g. Phoenix GRN RCP-312"></div><div class="fg"><label>Date</label><input type="date" data-f="rdate" value="${E(r.rdate || "")}"></div></div>
    <datalist id="zbRa">${A.raLib().o ? [...A.raLib().items.values()].slice(0, 3000).map(i => `<option value="${E(i.code || i.id)}">${E(String(i.desc || "").slice(0, 70) + " (" + i.unit + ")")}</option>`).join("") : ""}</datalist>
    <p class="small">${rt.na ? '<span class="zw">' + E(rt.na) + "</span>" : rt.rate > 0 ? "PKR " + A.f2(rt.rate) + " / " + E(r.unit) + " — " + (rt.ok ? E(rt.src) + (rt.date ? ", " + E(A.dmy(rt.date)) : "") : '<span class="zw">ASSUMPTION — no dated source</span>') : "Not priced — the Excel rate cell stays blank."}</p>
    <h4>Floors</h4>
    <table class="zt"><thead><tr><th>Floor</th><th>×</th><th>Qty (one)</th><th>Qty</th></tr></thead><tbody>${g.fls.map(f => `<tr><td>${E(f.as)}</td><td>${f.x}</td><td class="n">${A.f2(f.sum)}</td><td class="n">${A.f2(f.tot)}</td></tr>`).join("")}<tr class="zsum"><td>Total</td><td></td><td></td><td class="n">${A.f2(g.tot)} ${E(r.unit)}</td></tr></tbody></table>
    ${g.issues.length ? `<p class="small zw">${g.issues.map(E).join("<br>")}</p>` : ""}
  </div>`;
}
function suggestions(r){   // conditions whose name, BOQ code or unit fit the item — listed first, never linked by themselves
  const P = A.P.proj, words = low(r.desc + " " + (r.bold || "") + " " + (r.key || "")).split(/[^a-z0-9"]+/).filter(w => w.length > 2 && !STOP.has(w));
  const want = A.normU(r.unit), qtOk = c => { const us = ["q"].concat(A.condQTypes(c)).map(qt => A.normU(qt === "q" ? c.unit : QT_UNIT[qt])); return !want || us.includes(want) || (want === "cft" && us.includes("cft")); };
  return P.conds.filter(c => P.items.some(i => i.cond === c.id)).map(c => { const n = low(c.name + " " + (c.boq || "") + " " + (c.group || ""));
    let s = words.reduce((a, w) => a + (n.includes(w) ? 1 : 0), 0); if (c.boq && (low(c.boq) === low(r.no) || low(c.boq) === low(r.key))) s += 5; if (!qtOk(c)) s -= 2; return {c, s}; })
    .filter(x => x.s >= 1).sort((a, b) => b.s - a.s).slice(0, 8).map(x => x.c);
}
const STOP = new Set(["providing", "laying", "and", "the", "for", "with", "including", "complete", "all", "respects", "approved", "drawings", "specifications", "instructions", "employer", "representative", "architect", "per", "inch", "thick", "having", "cylinder", "strength", "psi", "item", "work", "works", "etc", "of", "in", "as", "to", "on", "by", "from", "fixing", "applying", "making", "cft", "sft", "rft"]);

/* ------------------------------------------------------------------ events */
function onClick(e){
  const b = e.target.closest("[data-z]"), tr = e.target.closest("tr[data-r]");
  if (b) return act(b.dataset.z, b);
  if (tr && tr.closest(".zbList")) { UI.sel = tr.dataset.r; renderList(); renderPane(); }
}
function onInput(e){   // the pane's fields: saved as typed (one undo step when the field is left — change)
  const t = e.target, r = rowById(UI.sel); if (!r || !t.closest(".zbPane")) return;
  if (t.dataset.f && t.type !== "checkbox") { if (!UI.typing) { UI.undo.push(JSON.stringify(ZB())); UI.redo = []; UI.typing = true; } r[t.dataset.f] = t.value; A.save(); clearTimeout(UI.tl); UI.tl = setTimeout(() => { UI.C = calc(); renderHead(); renderList(); }, 250); }
  if (t.dataset.mf && t.type !== "checkbox") { const m = r.meas.find(x => x.id === t.closest("tr").dataset.m); if (!m) return; if (!UI.typing) { UI.undo.push(JSON.stringify(ZB())); UI.redo = []; UI.typing = true; } m[t.dataset.mf] = t.value; A.save(); clearTimeout(UI.tl); UI.tl = setTimeout(() => { UI.C = calc(); renderHead(); renderList(); const q = t.closest("tr").querySelector("td.n"); if (q) q.textContent = A.f2(typedLine(m).q); }, 250); }
  if (t.dataset.sf != null) { const s = r.steel[+t.dataset.sf]; if (s) { s.f = num(t.value) || 0; A.save(); } }
}
function onChange(e){
  const t = e.target, r = rowById(UI.sel); UI.typing = false;
  if (t.dataset.z2 === "link" && t.value && r) { const v = t.value; return edit(() => { r.links.push({id: A.uid("L"), cond: v, qt: defQt(A.cond(v), r.unit)}); }); }
  if (t.dataset.z2 === "steel" && t.value && r) { const x = rowById(t.value); return edit(() => { r.steel.push({src: t.value, f: x && +x.kg > 0 ? +x.kg : 0}); }); }
  if (t.dataset.lq && r) { const lk = r.links.find(x => x.id === t.dataset.lq); if (!lk) return; return edit(() => { if (t.value.startsWith("asm:")) { lk.asm = t.value.slice(4); delete lk.qt; } else { delete lk.asm; lk.qt = t.value; } }); }
  if (t.dataset.f === "fw" && r) return edit(() => { r.fw = t.checked; });
  if (t.dataset.mf === "less" && r) { const m = r.meas.find(x => x.id === t.closest("tr").dataset.m); if (m) return edit(() => { m.less = t.checked; }); }
  if ((t.dataset.f || t.dataset.mf || t.dataset.sf != null) && r) { syncFloors(); render(); }
}
function defQt(c, unit){   // the quantity type that gives the item's unit (a wall in ft with H and T into a Cft item: its volume)
  if (!c) return "q"; const u = A.normU(unit); if (!u || A.normU(c.unit) === u) return "q";
  const qt = A.condQTypes(c).find(q => A.normU(QT_UNIT[q]) === u); return qt || "q";
}
function onKey(e){
  if (!UI || document.getElementById("dlgBack").classList.contains("on")) return;
  const inField = /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || "");
  if (e.key === "Escape" && !inField) { e.preventDefault(); return close(); }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !inField) { e.preventDefault(); return undo(); }
  if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z")) && !inField) { e.preventDefault(); return undo(true); }
  if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); return act(e.key === "ArrowUp" ? "up" : "down"); }
  if (!inField && (e.key === "ArrowUp" || e.key === "ArrowDown")) { const ids = [...document.querySelectorAll("#zbRoot .zbList tr[data-r]")].map(x => x.dataset.r).filter((v, i, a) => a.indexOf(v) === i); if (!ids.length) return;
    e.preventDefault(); const i = ids.indexOf(UI.sel), j = Math.max(0, Math.min(ids.length - 1, i < 0 ? 0 : i + (e.key === "ArrowUp" ? -1 : 1))); UI.sel = ids[j]; UI.scroll = true; renderList(); renderPane(); }
  if (!inField && e.key === "Delete") { e.preventDefault(); act("del"); }
}
function act(w, b){
  const zb = ZB(), r = rowById(UI.sel), i = r ? zb.rows.indexOf(r) : -1;
  const add = o => edit(() => { const nr = Object.assign({id: A.uid("B")}, o); if (o.t === "item") Object.assign(nr, {links: [], meas: [], steel: [], fw: true}); zb.rows.splice(i < 0 ? zb.rows.length : i + 1, 0, nr); UI.sel = nr.id; UI.scroll = true; });
  switch (w) {
    case "close": return close();
    case "tpl": return templateDialog();
    case "floors": return floorsDialog();
    case "head": return headDialog();
    case "import": return importDialog();
    case "book": return bookDialog();
    case "calc": return exportTemplate();
    case "check": return checkDialog();
    case "xls": return exportXls();
    case "undo": return undo();
    case "redo": return undo(true);
    case "item": return add({t: "item", no: "", desc: "", unit: r && r.t === "item" ? r.unit : "Sft"});
    case "sec": return add({t: "sec", no: "", desc: "NEW SECTION"});
    case "hd": return add({t: "head", no: "", desc: "Heading"});
    case "up": case "down": { if (i < 0) return; const j = w === "up" ? i - 1 : i + 1; if (j < 0 || j >= zb.rows.length) return; return edit(() => { const x = zb.rows[j]; zb.rows[j] = r; zb.rows[i] = x; UI.scroll = true; }); }
    case "dup": { if (!r) return; return edit(() => { const c = JSON.parse(JSON.stringify(r)); c.id = A.uid("B"); delete c.key; (c.links || []).forEach(l => { l.id = A.uid("L"); }); (c.meas || []).forEach(m => { m.id = A.uid("M"); }); zb.rows.splice(i + 1, 0, c); UI.sel = c.id; }); }
    case "del": { if (!r) return; return edit(() => { zb.rows.splice(i, 1); zb.rows.forEach(x => { if (x.steel) x.steel = x.steel.filter(s => s.src !== r.id); }); UI.sel = zb.rows[Math.min(i, zb.rows.length - 1)] ? zb.rows[Math.min(i, zb.rows.length - 1)].id : null; A.toast("Deleted — Ctrl+Z brings it back", 2200); }); }
    case "renum": return edit(renumber);
    case "unlink": return edit(() => { r.links = r.links.filter(l => l.id !== b.dataset.id); });
    case "madd": return edit(() => { const last = r.meas[r.meas.length - 1]; r.meas.push({id: A.uid("M"), d: "", fl: last ? last.fl : "", nos: "1", l: "", b: "", h: ""}); });
    case "mdel": return edit(() => { r.meas = r.meas.filter(m => m.id !== b.dataset.id); });
    case "sdel": return edit(() => { r.steel.splice(+b.dataset.i, 1); });
    case "sall": return edit(() => { const have = new Set(r.steel.map(s => s.src)); zb.rows.filter(x => x.t === "item" && +x.kg > 0 && !have.has(x.id)).forEach(x => r.steel.push({src: x.id, f: +x.kg})); });
  }
}
function renumber(){   // sections 1, 2 … in each BOQ (part); the numbers under a section follow it (4.2.1 → 3.2.1 when 4 became 3)
  let n = 0, from = null, to = null;
  ZB().rows.forEach(r => {
    if (r.t === "part") { n = 0; from = to = null; return; }
    if (r.t === "sec") { n++; from = String(r.no || "").trim(); to = String(n); r.no = to; return; }
    if (from != null && r.no && (String(r.no).startsWith(from + ".") || String(r.no).startsWith(from + "-"))) r.no = to + String(r.no).slice(from.length);
  });
}

/* ------------------------------------------------------------------ dialogs */
async function templateDialog(first){
  const L = await libLoad(); if (!UI) return;
  if (!L.parts || !L.parts.length) return A.toast("The standard item library could not be read" + (L.err ? " — " + L.err : ""), 4000);
  const have = new Set(ZB().rows.filter(r => r.key).map(r => r.key));
  const body = `${first ? "<p>This project has no BOQ yet. Tick the standard items it needs — the office's own descriptions and numbering. Then link each to what the takeoff measured, or type your own rows.</p>" : ""}
    <p class="small">Items already in the BOQ are shown ticked and greyed. Nothing is linked to the takeoff by itself. An item's <b>split into</b> boxes make it a heading with sub-items a), b) … (as the Askari-11 BOQ).</p>
    <div class="zlib">${L.parts.map((p, pi) => `<div class="zlp"><b>${E(p.title)}</b> <button type="button" class="btn sm" data-all="${pi}">All</button> <button type="button" class="btn sm" data-none="${pi}">None</button>
      ${secsOf(p).map(s => `<div class="zls"><label class="pk"><input type="checkbox" data-sec="${pi}|${E(s.no)}"> <b>${E(s.no)} ${E(s.desc)}</b></label><div class="zli">${s.items.map(it => it.cap ? `<div class="zcap${it.lv < 3 ? " zcap2" : ""}" title="${E(plain(it.desc))}">${E(it.no)} ${E(short(it.desc, it.lv < 3 ? 90 : 110))}</div>` : `<label class="pk" title="${E(plain(it.desc) + (it.rule ? "\n\nMeasured: " + it.rule : "") + (it.src ? "\n\nWording: " + it.src : ""))}"><input type="checkbox" data-key="${E(it.key)}" data-p="${pi}" data-s="${E(s.no)}"${have.has(it.key) ? " checked disabled" : ""}> ${E(it.no)} ${E(short(it.head ? it.head + " — " + it.desc : it.desc, 90))} <span class="zmut">(${E(it.unit)})</span></label>${(it.subs || []).length ? `<div class="zsub"><span class="zmut">split into (optional):</span>${it.subs.map(x => `<label class="pk" title="${E(x.desc)}"><input type="checkbox" data-key="${E(x.key)}" data-sub="1"${have.has(x.key) ? " checked disabled" : ""}> ${E(x.no)} ${E(short(x.desc, 70))}</label>`).join("")}</div>` : ""}`).join("")}</div></div>`).join("")}</div>`).join("")}</div>`;
  const p = A.ask("Standard items — the office library", body, "Add ticked items", () => { const k = [...document.querySelectorAll("#dlgB input[data-key]:checked:not(:disabled)")].map(x => x.dataset.key); return k.length ? {k} : "Tick at least one item"; });
  const dlg = document.getElementById("dlgB");
  dlg.querySelectorAll("[data-all],[data-none]").forEach(bt => bt.onclick = () => { const pi = bt.dataset.all || bt.dataset.none, on = bt.dataset.all != null; dlg.querySelectorAll(`input[data-p="${pi}"]:not(:disabled), input[data-sec^="${pi}|"]`).forEach(x => { x.checked = on; }); });
  dlg.querySelectorAll("input[data-sec]").forEach(x => x.onchange = () => { const [pi, s] = x.dataset.sec.split("|"); dlg.querySelectorAll(`input[data-p="${pi}"][data-s="${CSS.escape(s)}"]:not(:disabled)`).forEach(y => { y.checked = x.checked; }); });
  const v = await p; if (!v || !UI) return;
  let n = 0; edit(() => { n = insertLib(L, new Set(v.k)); });
  A.toast(n + " item" + (n > 1 ? "s" : "") + " added — select one and link its takeoff condition, or type its rows", 3600);
}
function secsOf(p){   // a library part as its sections, each with its items — a paragraph or sub-heading above its items as a caption
  const out = []; let s = null;
  p.rows.forEach(r => { if (r.t === "sec") { s = {no: r.no, desc: r.desc, items: []}; out.push(s); return; }
    if (!s) { s = {no: "", desc: "", items: []}; out.push(s); }
    if (r.t === "head") s.items.push({cap: true, no: r.no || "", desc: r.desc || "", lv: lvOf(r)});
    else if (r.t === "item") s.items.push(r); });
  return out;
}
async function floorsDialog(){
  syncFloors();
  const F = ZB().floors.map(f => Object.assign({}, f)), C = UI.C;
  const used = new Set(); C.items.forEach(g => g.fls.forEach(f => used.add(low(f.fl))));
  const row = (f, i) => `<tr data-i="${i}"><td>${E(f.n || "(no floor given)")}</td><td><input type="text" data-k="as" value="${E(f.as)}" style="width:220px"></td><td><input type="number" min="1" step="1" data-k="x" value="${f.x}" style="width:60px"${f.rep > 1 ? " disabled" : ""}></td><td>${used.has(low(f.n)) ? "" : '<span class="zmut">not used</span>'}${f.auto ? ' <span class="zw" title="Read from the floor\'s name — confirm">× read from name</span>' : f.rep > 1 ? ' <span class="zmut" title="Repeats of the floor folder in the takeoff (Floors → Repeats) — change it there">× ' + f.rep + " set in the takeoff</span>" : ""}</td><td><button type="button" class="btn sm" data-mv="-1" data-i="${i}">&#8593;</button><button type="button" class="btn sm" data-mv="1" data-i="${i}">&#8595;</button></td></tr>`;
  const body = () => `<p class="small">The floors of the takeoff (floor folders, Move to floor, sheet info) and those typed on rows, in the order the BOQ lists them. <b>×</b>: how many floors a typical floor stands for — its measurement counted once, × N in the Measurement sheet and the Main BOQ.</p>
    <table class="zt"><thead><tr><th>Floor in the takeoff</th><th>Name in the BOQ</th><th>× floors</th><th></th><th></th></tr></thead><tbody id="zbFlB">${F.map(row).join("")}</tbody></table>`;
  const p = A.ask("Floors", body(), "Save", () => { document.querySelectorAll("#zbFlB tr").forEach(tr => { const f = F[+tr.dataset.i]; f.as = tr.querySelector('[data-k="as"]').value.trim() || f.n || ZB().head.nofl; f.x = Math.max(1, Math.round(+tr.querySelector('[data-k="x"]').value || 1)); }); return {F}; });
  const wire = () => document.querySelectorAll("#zbFlB [data-mv]").forEach(bt => bt.onclick = () => { document.querySelectorAll("#zbFlB tr").forEach(tr => { const f = F[+tr.dataset.i]; f.as = tr.querySelector('[data-k="as"]').value; f.x = +tr.querySelector('[data-k="x"]').value || 1; });
    const i = +bt.dataset.i, j = i + +bt.dataset.mv; if (j < 0 || j >= F.length) return; const x = F[i]; F[i] = F[j]; F[j] = x; document.getElementById("zbFlB").innerHTML = F.map(row).join(""); wire(); });
  wire();
  const v = await p; if (!v || !UI) return;
  edit(() => { ZB().floors = v.F.map(f => { const o = {n: f.n, as: f.as, x: f.x}; const old = ZB().floors.find(y => y.n === f.n); if (old && old.auto && old.x === f.x) o.auto = true; if (old && old.rep && old.x === f.x) o.rep = old.rep; return o; }); });
}
async function headDialog(){
  await libLoad(); if (!UI) return; const h = ZB().head;
  const body = `<div class="grid"><div class="fg w2"><label>Project (title line of the Main BOQ)</label><input type="text" id="zhT" value="${E(h.title || A.P.proj.name || "")}"></div>
    <div class="fg w2"><label>Client / location line</label><input type="text" id="zhC" value="${E(h.client)}"></div>
    <div class="fg w2"><label>Heading</label><input type="text" id="zhS" value="${E(h.sub)}"></div>
    <div class="fg"><label>Quantity factor (Main BOQ I3 — e.g. 1.05)</label><input type="number" step="any" min="0" id="zhF" value="${h.factor}"></div>
    <div class="fg"><label>Main BOQ quantities rounded to</label><select id="zhD">${[[0, "whole numbers (ROUND …, 0)"], [2, "2 decimals"], [3, "3 decimals"], [-1, "not rounded"]].map(([v, t]) => `<option value="${v}"${h.dec === v ? " selected" : ""}>${t}</option>`).join("")}</select></div>
    <div class="fg"><label>Name for measurements with no floor</label><input type="text" id="zhN" value="${E(h.nofl)}"></div>
    <div class="fg w2"><label>A typical floor (× N) in the Main BOQ</label><select id="zhY"><option value="each"${h.typ !== "one" ? " selected" : ""}>a row for each floor — 1st Floor, 2nd Floor … (its quantity ÷ N)</option><option value="one"${h.typ === "one" ? " selected" : ""}>one row — "Typical floor (N floors)"</option></select></div>
    <div class="fg w2"><label>Measurement in the Excel</label><select id="zhM"><option value="one"${h.msheets !== "each" ? " selected" : ""}>one Measurement sheet — a block for each item, in the BOQ's order</option><option value="each"${h.msheets === "each" ? " selected" : ""}>a sheet for each item (as Askari-11)</option></select></div>
    <div class="fg w2"><label>Closing sentence after new standard items</label><select id="zhE"><option value="">${E(LIB && LIB.closing ? short(LIB.closing, 110) : "the library's")}</option>${(LIB && LIB.closings || []).filter(t => t !== (LIB && LIB.closing)).map(t => `<option value="${E(t)}"${h.close === t ? " selected" : ""}>${E(short(t, 110))}</option>`).join("")}<option value="-"${h.close === "-" ? " selected" : ""}>none</option></select></div>
    <div class="fg w2"><label class="pk"><input type="checkbox" id="zhZ"${h.zeros ? " checked" : ""}> Keep items with no quantity in the Excel (else they are left out, or their "not on the drawings" line is printed)</label></div></div>`;
  const v = await A.ask("BOQ settings", body, "Save", () => ({t: document.getElementById("zhT").value.trim(), c: document.getElementById("zhC").value.trim(), s: document.getElementById("zhS").value.trim(), f: +document.getElementById("zhF").value || 1, d: +document.getElementById("zhD").value, n: document.getElementById("zhN").value.trim() || "General", z: document.getElementById("zhZ").checked, y: document.getElementById("zhY").value, m: document.getElementById("zhM").value, e: document.getElementById("zhE").value}));
  if (!v || !UI) return;
  edit(() => { Object.assign(h, {title: v.t, client: v.c, sub: v.s || "BILL OF QUANTITIES", factor: v.f > 0 ? v.f : 1, dec: v.d, nofl: v.n, zeros: v.z, typ: v.y === "one" ? "one" : "each", msheets: v.m === "each" ? "each" : "one", close: v.e}); ZB().floors.forEach(f => { if (!f.n) f.as = v.n; }); });
}
/* your own calculation into an item: rows pasted from Excel (tab-separated) or a CSV — columns found by their headings (Description,
   Floor, Nos, L / Length, B / W / Width, H / D / Height / Depth, Qty, Less), or in that order when there is no heading row. A workbook's
   besides (AutoBOQ): BOQ item (its key or number), Location / space, Floors (x), CAD qty (an area or length read off the drawing in
   place of L × B), Unit, Remarks. A one-letter heading must be the whole word (L, B, W, H, D): "Location", "Drawing" are not dimensions */
const HDR = [["it", /^(boq\s*(item|no\.?|ref|code)|item\s*(no\.?|code|ref|#)|code\b|bill\s*item)/i], ["d", /^(desc|description|particulars?)/i], ["d", /^(item|details?|location|room|element|name)/i],
  ["loc", /^(location|room|space|area\s*name)/i], ["mk", /^(mark|tag|ref)\b/i], ["fx", /^(floors?\s*\(?\s*x\s*\)?|no\.?\s*of\s*floors|times)\s*$/i], ["fl", /^(floor|level|storey|story)/i],
  ["nos", /^(nos?\b\.?|no\.?\s*of|number|count|qty\s*no)/i], ["l", /^(l\b|len\b|length|girth|run\b)/i], ["b", /^(b\b|w\b|wd\b|width|breadth|thk|thick)/i], ["h", /^(h\b|d\b|ht\b|height|depth)/i],
  ["cad", /^cad\b/i], ["q", /^(qty|quantity|total|amount|area|volume)\b/i], ["less", /^(less|ded|deduct|sign|\+\/-)/i], ["unit", /^unit/i], ["rm", /^(remarks?|notes?|comments?)\b/i]];
const HNAME = {it: "BOQ item", d: "Description", loc: "Location", mk: "Mark", fx: "Floors (x)", fl: "Floor", nos: "Nos", l: "L", b: "B", h: "H", cad: "CAD qty", q: "Qty", less: "Less", unit: "Unit", rm: "Remarks"};
function headMap(cells){ const map = {}; HDR.forEach(([k, re]) => { if (map[k] != null) return; const i = cells.findIndex((h, j) => h && re.test(h) && !Object.values(map).includes(j)); if (i >= 0) map[k] = i; }); return map; }
/* a figure in feet: 12.5, or 12'-6" / 12' 6 / 12ft 6in, or 9" */
const numFt = v => { const x = num(v); if (x != null) return x; const t = String(v == null ? "" : v).trim();
  let m = /^(-?)(\d+(?:\.\d+)?)\s*(?:'|ft)\s*-?\s*(?:(\d+(?:\.\d+)?)\s*(?:"|''|in)?)?$/i.exec(t); if (m) return (m[1] ? -1 : 1) * (+m[2] + (m[3] ? +m[3] / 12 : 0));
  m = /^(-?)(\d+(?:\.\d+)?)\s*(?:"|''|in)$/i.exec(t); return m ? (m[1] ? -1 : 1) * +m[2] / 12 : null; };
/* one row, its cells read by key (g): {d, fl, nos, l, b, h, less, [q], [fx], [unit], [rm]} — null for an empty row or a total of the sheet.
   Floors (x) is kept apart (fx): it is the floor's × N, not a dimension */
function rowFrom(g){
  const d = [g("mk"), g("loc"), g("d")].filter(Boolean).join(" — "), q = num(g("q")), fx = num(g("fx")), cad = numFt(g("cad")), lessTxt = g("less");
  const dims = ["nos", "l", "b", "h"].map(k => { const v = numFt(g(k)); return v == null || v === 0 ? "" : String(+v.toFixed(6)); });
  if (cad != null && cad !== 0) { dims[1] = String(+cad.toFixed(6)); dims[2] = ""; }   // CAD qty in place of L × B (the Measurement sheet's col J)
  if (!d && dims.every(v => !v) && q == null) return null;
  if (TOT.test(d)) return null;   // totals of the sheet pasted: not rows
  const less = /^(-|less|ded|y|yes|1|true)$/i.test(lessTxt) || /^less\b|^ded\.?\b|^deduct/i.test(d) || (q != null && q < 0) || (num(dims[0]) != null && num(dims[0]) < 0);
  const f = fx > 1 ? fx : 1, p = dims.filter(Boolean).reduce((a, v) => a * Math.abs(+v), 1) * f, has = dims.some(Boolean), tol = Math.max(0.005, Math.abs(q || 0) * 0.005);
  const r = {d: d.replace(/^less:?\s*/i, ""), fl: g("fl"), nos: dims[0] ? String(Math.abs(+dims[0])) : "", l: dims[1], b: dims[2], h: dims[3], less};
  if (f > 1) r.fx = f;
  if (q != null && (!has || Math.abs(p - Math.abs(q)) > tol)) {   // the dimensions do not make the quantity given: the quantity as it is
    if (has && r.nos && r.l && Math.abs(+r.nos * +r.l * f - Math.abs(q)) <= tol) { r.b = ""; r.h = ""; }
    else { r.d = (r.d || "Row") + (has ? " (" + dims.filter(Boolean).join(" × ") + ")" : ""); r.nos = r.l = r.b = r.h = ""; r.q = String(+(Math.abs(q) / f).toFixed(6)); } }
  const u = g("unit"), rm = g("rm"); if (u) r.unit = u; if (rm) r.rm = rm;
  return r;
}
export function parseRows(text){
  const t = String(text || "").replace(/\r/g, ""), lines = t.split("\n").filter(l => l.trim()); if (!lines.length) return {rows: [], map: null};
  const tab = lines[0].includes("\t"), split = l => tab ? l.split("\t") : csvSplit(l);
  const first = split(lines[0]).map(s => s.trim()), isHead = first.filter(s => s && num(s) == null).length >= 2 && first.some(s => HDR.some(([, re]) => re.test(s)));
  const map = isHead ? headMap(first) : {d: 0, fl: null, nos: 1, l: 2, b: 3, h: 4, q: 5};
  const rows = [];
  (isHead ? lines.slice(1) : lines).forEach(l => { const c = split(l), g = k => map[k] == null ? "" : String(c[map[k]] == null ? "" : c[map[k]]).trim(); const r = rowFrom(g); if (r) rows.push(r); });
  return {rows, map, head: isHead ? first : null};
}
function csvSplit(l){ const out = []; let cur = "", q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ",") { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; }
async function importDialog(){
  const items = ZB().rows.filter(r => r.t === "item"); if (!items.length) return A.toast("Add an item first (Standard items or + Item)", 2600);
  const cur = rowById(UI.sel), tgt = cur && cur.t === "item" ? cur.id : items[0].id;
  const body = `<p class="small">Paste rows copied from Excel, or open a CSV (the AutoCAD routines' CSV: Description, Floor, Length_ft, Width_ft, Height_ft, Nos, Qty …). Columns are found by their headings; with no heading row: Description, Nos, L, B, H, Qty. Rows called Less / Ded. (or negative) are deductions; Sub-total / Total rows are skipped.</p>
    <div class="grid"><div class="fg w2"><label>Into item</label><select id="ziT">${items.map(r => `<option value="${r.id}"${r.id === tgt ? " selected" : ""}>${E((r.no ? r.no + " " : "") + short(r.desc, 80))} (${E(r.unit)})</option>`).join("")}</select></div>
    <div class="fg"><label>Floor for rows with none</label><input type="text" id="ziF" list="zbFl2"><datalist id="zbFl2">${ZB().floors.map(f => `<option value="${E(f.n)}">`).join("")}</datalist></div><div class="fg"><label>CSV file</label><input type="file" id="ziCsv" accept=".csv,.txt,.tsv"></div>
    <div class="fg w2"><label>Rows</label><textarea id="ziX" rows="9" placeholder="Description&#9;Floor&#9;Nos&#9;L&#9;B&#9;H"></textarea></div></div><p class="small" id="ziP"></p>`;
  const p = A.ask("Import your calculation", body, "Add rows", () => { const x = parseRows(document.getElementById("ziX").value); return x.rows.length ? {x, t: document.getElementById("ziT").value, f: document.getElementById("ziF").value.trim()} : "Nothing to add — paste rows or open a CSV"; }, "ziX");
  const pv = () => { const x = parseRows(document.getElementById("ziX").value), el = document.getElementById("ziP"); if (el) el.textContent = x.rows.length ? x.rows.length + " row" + (x.rows.length > 1 ? "s" : "") + (x.head ? " · columns: " + Object.entries(x.map).map(([k, i]) => (HNAME[k] || k) + " = " + x.head[i]).join(", ") : " · no heading row: Description, Nos, L, B, H, Qty") : ""; };
  document.getElementById("ziX").addEventListener("input", pv);
  document.getElementById("ziCsv").addEventListener("change", async e => { const f = e.target.files[0]; if (!f) return; document.getElementById("ziX").value = (await f.text()).replace(/^\ufeff/, ""); pv(); });
  const v = await p; if (!v || !UI) return;
  const r = rowById(v.t); if (!r) return;
  const warn = [];
  edit(() => { v.x.rows.forEach(m0 => { const m = Object.assign({id: A.uid("M")}, m0, {fl: m0.fl || v.f}); delete m.unit; fxApply(m, warn); r.meas.push(m); }); UI.sel = r.id; });
  if (warn.length) A.toast(warn[0], 6000);
  A.toast(v.x.rows.length + " row" + (v.x.rows.length > 1 ? "s" : "") + " added to " + (r.no || "the item"), 2600);
}
/* ------------------------------------------------------------------ a whole calculation workbook (AutoBOQ)
   Your own calculation for any number of items at once, from Excel (.xlsx) or a CSV. Each row goes to the BOQ item the workbook itself
   names: its BOQ item column (the calculation template's pick list "… [key]", a library key, or the item's number; a row with it empty
   belongs to the item above), the blocks of the office Measurement sheet (a title row with the item's number, as exported here), or a
   sheet for each item named by its number. Nothing is linked by guesswork: every group is shown before anything is added, and one the
   workbook does not name exactly is left out until you choose its item (suggestions listed first, none chosen). Sheets of the BOQ itself
   (Main BOQ, BOQ Summary, Parameters …) and the template's Example are passed by. */
const SKIP_SHEET = /^\s*(main\s*boq|boq\s*summary|summary|parameters|read\s*me|items|example|abstract|rate\s*analysis|input\s*rates|cover)\b/i;
const NO_RE = /^\s*(\d+(?:\.\d+)*)\.?(?:\s*\(?([a-z]{1,4})\))?(?=\s|$)/i;   // "4.2.4 a)", "4.2.4 (a)", "1.1", "6" at the start of a cell
const FLOOR_RE = /\b(floors?|basements?|ground|roof|mumty|terrace|plinth|foundations?|levels?|storey|mezzanine|lgf?|ugf?|gf|ff|sf)\b/i;
const TOT = /^(sub-?\s*total|total|grand\s*total)\b/i;
const nNo = s => String(s == null ? "" : s).toLowerCase().replace(/\s+/g, "").replace(/\(([a-z]+)\)/g, "$1)").replace(/\.(?=[a-z]|$)/g, "");
const refOf = m => m[1] + (m[2] ? " " + m[2].toLowerCase() + ")" : "");
const clipT = (s, n) => { s = plain(s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).trim() + "…" : s; };
const flClean = s => { s = String(s == null ? "" : s).trim(); const m = /\s*\(\s*typical\s*[x×]\s*(\d+)\s*\)\s*$/i.exec(s); return m ? {n: s.slice(0, m.index).trim(), x: +m[1]} : {n: s, x: 0}; };
const labelOf = desc => short(whatOf({desc}), 70);
/* every library item and sub-item, with its number as the BOQ reads it ("4.2.4 a)"), its BOQ (part) and a short name */
function libFlat(L){
  if (!L) return []; if (L.flat) return L.flat; const out = [];
  (L.parts || []).forEach(p => { let par = "";
    p.rows.forEach(r => { if ((r.t === "head" || r.t === "sec") && /\d/.test(r.no || "")) par = String(r.no).trim();
      if (r.t !== "item") return; const no = /\d/.test(r.no || "") ? String(r.no).trim() : (par + (r.no ? " " + r.no : "")).trim();
      out.push({key: r.key, part: String(p.no), no, unit: r.unit || "", rule: r.rule || "", label: labelOf(r.desc), desc: plain(r.desc), own: plain(r.desc)});
      (r.subs || []).forEach(s => out.push({key: s.key, part: String(p.no), no: no + " " + s.no, unit: s.unit || r.unit || "", rule: r.rule || "", label: labelOf(r.desc) + " — " + plain(s.desc), desc: plain(r.desc) + " — " + plain(s.desc), own: plain(s.desc)})); }); });
  return (L.flat = out);
}
const partOf = r => { const rows = ZB().rows; for (let i = rows.indexOf(r); i >= 0; i--) if (rows[i].t === "part") return String(rows[i].lib || ""); return ""; };
/* the item a workbook's own words name: {row} (in this BOQ) or {key} (the library), by "key" or by "no" (its number); else the candidates
   to choose from when a number is in more than one place (BOQ No. 1 and No. 2 both have a 1.1) — never a guess from the words */
const wordsOf = t => low(plain(t)).replace(/\s*(…|\.\.\.)\s*$/, "").replace(/[^a-z0-9]+/g, " ").trim();
function matchRef(ref, title){
  const s = String(ref == null ? "" : ref).trim(), F = libFlat(LIB), items = ZB().rows.filter(r => r.t === "item"); if (!s) return {by: "", cands: []};
  const kb = /\[\s*([a-z0-9][\w.-]*)\s*\]\s*$/i.exec(s), k = kb ? kb[1] : s;
  const r = items.find(x => x.key && low(x.key) === low(k)); if (r) return {row: r, by: "key"};
  const li = F.find(x => low(x.key) === low(k)); if (li) return {key: li.key, by: "key"};
  if (kb) return {by: "", cands: []};   // a key this library does not have
  const pm = /^\s*boq\s*(?:no\.?\s*)?([12])\b\s*[·:/|,-]?\s*(.*)$/i.exec(s), part = pm ? pm[1] : "", m = NO_RE.exec(pm ? pm[2] : s);
  if (!m) return {by: "", cands: []};
  const want = nNo(refOf(m)), rs = items.filter(x => nNo(fullNo(x)) === want && (!part || partOf(x) === part));
  if (rs.length === 1) return {row: rs[0], by: "no"};
  const ls = F.filter(x => nNo(x.no) === want && (!part || x.part === part));
  if (rs.length > 1 || ls.length > 1) {
    const t = wordsOf(title || ""), same = w => { w = wordsOf(w); return w.length >= 20 && t.length >= 20 && (w.startsWith(t) || t.startsWith(w)); };   // the title IS its wording (clipped, or with the closing sentence)
    const tr = rs.filter(x => same(x.desc)), tl = ls.filter(x => same(x.own) || same(x.desc));
    if (tr.length + tl.length === 1) return tr.length ? {row: tr[0], by: "title"} : {key: tl[0].key, by: "title"};
    return {by: "", cands: rs.map(x => "r:" + x.id).concat(ls.map(x => "k:" + x.key))}; }
  return ls.length === 1 ? {key: ls[0].key, by: "no"} : {by: "", cands: []};
}
function suggestFor(g){   // items whose words fit a group the workbook does not name — listed first, never chosen
  const words = low(g.ref + " " + g.title + " " + g.rows.slice(0, 6).map(r => r.d).join(" ")).split(/[^a-z0-9"]+/).filter(w => w.length > 2 && !STOP.has(w));
  if (!words.length) return [];
  const sc = t => { const n = low(t); return words.reduce((a, w) => a + (n.includes(w) ? 1 : 0), 0); }, have = new Set(ZB().rows.filter(r => r.key).map(r => r.key));
  return ZB().rows.filter(r => r.t === "item").map(r => ({v: "r:" + r.id, s: sc(plain(r.desc) + " " + (r.key || ""))}))
    .concat(libFlat(LIB).filter(x => !have.has(x.key)).map(x => ({v: "k:" + x.key, s: sc(x.desc + " " + x.key)})))
    .filter(x => x.s >= 1).sort((a, b) => b.s - a.s).slice(0, 5).map(x => x.v);
}
/* a workbook's sheets as rows of cells: numbers, text, or {nf: 1} for a formula saved without its value (a file never opened in Excel) */
function xlCell(cell){
  if (cell.isMerged && cell.master && cell.master.address !== cell.address) return null;   // (a merged title: read once, in its first cell)
  let v = cell.value; if (v == null) return null;
  if (typeof v === "object") {
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if (v.formula != null || v.sharedFormula != null) { if (v.result == null) return {nf: 1}; v = v.result; if (v && typeof v === "object") return v instanceof Date ? v.toISOString().slice(0, 10) : null; }
    else if (v.richText) v = v.richText.map(t => t.text).join("");
    else if (v.text != null) v = typeof v.text === "object" && v.text.richText ? v.text.richText.map(t => t.text).join("") : v.text;
    else return null;
  }
  return typeof v === "number" || typeof v === "string" ? v : typeof v === "boolean" ? String(v) : null;
}
async function readBook(f){
  const name = String(f.name || "Sheet").replace(/\.[^.]+$/, "");
  if (/\.(csv|tsv|txt)$/i.test(f.name || "")) {
    const t = (await f.text()).replace(/^\ufeff/, "").replace(/\r/g, ""), lines = t.split("\n"), tab = (lines[0] || "").includes("\t");
    return {sheets: [{name, rows: lines.map(l => (tab ? l.split("\t") : csvSplit(l)).map(x => x.trim() === "" ? null : x.trim()))}]};
  }
  if (/\.xls$/i.test(f.name || "")) throw new Error("an old .xls file — open it in Excel or WPS, save it as .xlsx (Excel Workbook) and import that");
  const X = await A.loadExcel(), wb = new X.Workbook(); await wb.xlsx.load(await f.arrayBuffer());
  const sheets = [];
  wb.eachSheet(ws => { if (ws.state && ws.state !== "visible") return; const rows = [], nc = Math.min(ws.columnCount || 0, 60);
    for (let i = 1; i <= ws.rowCount; i++) { const row = ws.getRow(i), out = []; for (let j = 1; j <= nc; j++) out.push(xlCell(row.getCell(j))); rows.push(out); }
    sheets.push({name: ws.name, rows}); });
  return {sheets};
}
/* sheets → groups of rows {ref, title, unit, sheet, rows}; skipped: the sheets passed by; noVal: rows whose figures are formulas with no value */
export function parseBook(sheets){
  const groups = [], skipped = []; let noVal = 0;
  (sheets || []).forEach(sh => { if (SKIP_SHEET.test(sh.name || "")) { skipped.push(sh.name); return; } noVal += sheetGroups(sh, groups); });
  return {groups: groups.filter(g => g.rows.length), skipped, noVal};
}
function sheetGroups(sh, out){
  const R = sh.rows || [], txt = v => v == null || typeof v === "object" ? "" : String(v).trim();
  let hi = -1, best = 0, map = null;
  for (let i = 0; i < Math.min(R.length, 30); i++) { const m = headMap((R[i] || []).map(v => typeof v === "string" ? v.trim() : "")), n = Object.keys(m).length;
    if (n > best && n >= 3 && ["nos", "l", "b", "h", "q", "cad"].some(k => m[k] != null)) { best = n; hi = i; map = m; } }
  if (!map) map = {d: 0, nos: 1, l: 2, b: 3, h: 4, q: 5};
  const NUMK = ["nos", "l", "b", "h", "q", "cad"].filter(k => map[k] != null), byRef = new Map();
  let grp = null, floor = "", floorX = 0, notIn = false, ref = "", nv = 0;
  const groupOf = (rf, title, o, key) => { const k = key || (o && o.notIn ? "!" : "") + low(rf); let g = byRef.get(k); if (!g) { g = Object.assign({ref: rf, title: title || "", unit: "", sheet: sh.name, rows: []}, o || {}); byRef.set(k, g); out.push(g); } return g; };
  if (map.it == null) grp = groupOf(sh.name, sh.name, {bySheet: true});   // until a block's title: the sheet's own name is the item
  for (let i = hi + 1; i < R.length; i++) {
    const c = R[i] || [], at = c.findIndex(v => txt(v) !== ""); if (at < 0) continue;
    const g = k => map[k] == null ? "" : txt(c[map[k]]), lead = txt(c[at]), texts = c.map((v, j) => ({v: typeof v === "string" ? v.trim() : "", j})).filter(x => x.v);
    const hasNum = NUMK.some(k => { const x = k === "q" ? num(g(k)) : numFt(g(k)); return x != null && x !== 0; });
    if (map.it != null && g("it")) ref = g("it");
    if (!hasNum) {
      if (NUMK.some(k => c[map[k]] && c[map[k]].nf) && texts.length) { nv++; continue; }   // its figures are formulas saved without values
      if (texts.some(x => TOT.test(x.v))) continue;
      if (map.it == null && /^not\s+in\s+boq\b/i.test(lead)) { notIn = true; grp = null; floor = ""; continue; }
      const nm = map.it == null && !notIn && at <= 1 ? NO_RE.exec(lead) : null;
      if (nm) { const rest = texts.filter(x => x.j !== at).map(x => x.v).join(" ").trim() || lead.slice(nm[0].length).trim();   // a block's title: the item's number first
        grp = groupOf(refOf(nm), rest.replace(/^item\s+\d+(?:\.\d+)*(?:\s*\(?[a-z]{1,4}\))?\s*[—–-]\s*/i, ""), {block: true}, "#" + i); floor = ""; floorX = 0; continue; }
      const u = /^unit\s*:\s*([A-Za-z.]+)/i.exec(lead); if (u) { if (grp) grp.unit = u[1]; continue; }
      const ft = g("fl") || (texts.length === 1 && texts[0].v.length <= 60 && FLOOR_RE.test(texts[0].v) ? texts[0].v : "");
      if (ft) { const f = flClean(ft); floor = f.n; floorX = f.x; }
      continue;   // a heading or a note: no figure
    }
    if (texts.some(x => TOT.test(x.v) && (x.j === map.d || x.j === map.loc || x.j === map.fl || x.j <= 1))) continue;   // the sheet's own totals: not rows
    const r = rowFrom(g); if (!r) continue;
    if (r.fl) { const f = flClean(r.fl); r.fl = f.n; if (!r.fx && f.x > 1) r.fx = f.x; } else if (floor) { r.fl = floor; if (!r.fx && floorX > 1) r.fx = floorX; }
    let G = grp;
    if (map.it != null) G = groupOf(ref, "", {});
    else if (notIn) G = groupOf(r.d || "Not in BOQ", r.d || "", {notIn: true});
    else if (!G) G = grp = groupOf(sh.name, sh.name, {bySheet: true});
    if (r.unit && !G.unit) G.unit = r.unit;
    G.rows.push(r);
  }
  return nv;
}
/* a row's Floors (x): its floor counted × N (the floor's own entry, as Floors sets it), or with no floor, the row itself × N */
function fxApply(m, warn){
  const x = +m.fx || 0; delete m.fx; if (!(x > 1)) return;
  if (m.fl) { const zb = ZB(), f = zb.floors.find(e => low(e.n) === low(m.fl));
    if (!f) zb.floors.push({n: m.fl, as: m.fl, x}); else if (f.x === 1) { f.x = x; f.auto = false; }
    else if (f.x !== x) warn.push("Floor “" + m.fl + "” is × " + f.x + " in the BOQ but × " + x + " in the calculation — kept × " + f.x + " (Floors changes it)");
    return; }
  if (m.nos) m.nos = String(+m.nos * x); else if (m.l || m.b || m.h) m.nos = String(x); else if (m.q) m.q = String(+m.q * x); else m.nos = String(x);
}
async function bookDialog(){
  const L = await libLoad(); if (!UI) return;
  const body = `<div class="wide"><p class="small">Your own calculation for any number of items at once — Excel (.xlsx) or CSV. Each row goes to the BOQ item the workbook names:</p>
    <ul class="small" style="margin:2px 0 8px 18px;line-height:1.5"><li>a <b>BOQ item</b> column — the calculation template's pick list, a library key or the item's number (a row with it empty belongs to the item above);</li>
    <li>or the office <b>Measurement sheet</b> — a block for each item, its title row starting with the item's number (as this BOQ exports it);</li>
    <li>or a <b>sheet for each item</b>, named by its number (e.g. “4.2.4 a) Slab”).</li></ul>
    <p class="small">Columns are found by their headings: Floor, Location / space, Description, Floors (x), Nos, Length, Breadth, Height / Depth, CAD qty, Quantity, Less, Unit, Remarks — feet as 12.5 or 12'-6". Sub-total and Total rows are skipped. You see where every group goes before anything is added.</p>
    <div class="grid"><div class="fg w2"><label>Workbook</label><input type="file" id="zkF" accept=".xlsx,.xlsm,.csv,.tsv,.txt"></div>
    <div class="fg"><label>Floor for rows with none</label><input type="text" id="zkFl" list="zbFl3"><datalist id="zbFl3">${ZB().floors.filter(f => f.n).map(f => `<option value="${E(f.n)}">`).join("")}</datalist></div></div>
    <p class="small"><button type="button" class="btn sm" id="zkTpl">&#128196; Calculation template (Excel)</button> — an empty sheet to fill, with the standard items as a pick list.</p></div>`;
  const p = A.ask("Import a calculation workbook", body, "Read it", () => { const f = (document.getElementById("zkF").files || [])[0]; return f ? {f, fl: document.getElementById("zkFl").value.trim()} : "Choose the workbook (Excel .xlsx or CSV)"; });
  const tb = document.getElementById("zkTpl"); if (tb) tb.onclick = () => exportTemplate();
  const v = await p; if (!v || !UI) return;
  let book; A.busy("Reading " + v.f.name + "…");
  try { book = await readBook(v.f); } catch (e) { A.busy(""); return A.toast("The workbook could not be read — " + (e.message || e), 7000); }
  A.busy("");
  const res = parseBook(book.sheets);
  if (!res.groups.length) return A.toast("No rows with figures found" + (res.noVal ? " — its formulas have no values yet: open it in Excel or WPS, save it, and import it again" : "") + (res.skipped.length ? " (not read: " + res.skipped.join(", ") + ")" : ""), 8000);
  return reviewBook(L, res, v.fl);
}
async function reviewBook(L, res, fl0){
  const G = res.groups, zb = ZB(), F = libFlat(L), items = zb.rows.filter(r => r.t === "item"), have = new Set(zb.rows.filter(r => r.key).map(r => r.key));
  G.forEach(g => { g.m = matchRef(g.ref, g.block ? g.title : ""); g.sum = g.rows.reduce((a, r) => a + typedLine(r).q * (+r.fx > 1 ? +r.fx : 1), 0); });
  const optR = r => r ? `<option value="r:${r.id}">${E(clipT((fullNo(r) ? fullNo(r) + " " : "") + whatOf(r), 80))} (${E(r.unit || "")})</option>` : "";
  const optK = x => x ? `<option value="k:${E(x.key)}">${E(clipT(x.no + " " + x.label, 80))} (${E(x.unit)})</option>` : "";
  const opt = v => v.startsWith("r:") ? optR(rowById(v.slice(2))) : optK(F.find(x => x.key === v.slice(2)));
  const base = (items.length ? `<optgroup label="In this BOQ">${items.map(optR).join("")}</optgroup>` : "") +
    (L.parts || []).map(p => `<optgroup label="${E(p.title)} — standard items">${F.filter(x => x.part === String(p.no) && !have.has(x.key)).map(optK).join("")}</optgroup>`).join("");
  const pre = g => { if (g.m.row) return "r:" + g.m.row.id; if (!g.m.key) return ""; const r = items.find(x => x.key === g.m.key); return r ? "r:" + r.id : "k:" + g.m.key; };
  const refShow = r => { const k = /\s*(\[[^\]]+\])\s*$/.exec(r || ""); return k ? clipT(r.slice(0, k.index), 60) + " " + k[1] : clipT(r || "(no BOQ item)", 70); };
  const how = g => g.m.by === "key" ? "named exactly" : g.m.by === "no" ? "by its number — check it is the item meant" : g.m.by === "title" ? "by its number and its own description — check" : g.m.cands && g.m.cands.length ? "this number is in more than one BOQ — choose" : "not named — choose its item, or leave it out";
  const sel = (g, i) => { const c = g.m.cands && g.m.cands.length ? g.m.cands : g.m.by ? [] : suggestFor(g), so = c.map(opt).join("");
    return `<select data-g="${i}" style="width:100%;max-width:440px"><option value="">— leave out —</option>${so ? `<optgroup label="${g.m.cands && g.m.cands.length ? "Same number — choose one" : "Suggested (not chosen)"}">${so}</optgroup>` : ""}${base}</select>`; };
  const body = `<div class="mstw"><p class="small">${G.length} group${G.length > 1 ? "s" : ""} of rows found${res.skipped.length ? " · not read: " + E(res.skipped.join(", ")) : ""}${res.noVal ? ` · <span class="zw">${res.noVal} row${res.noVal > 1 ? "s" : ""} left out: ${res.noVal > 1 ? "their" : "its"} figures are formulas saved without values — open the workbook in Excel or WPS, save it and import it again</span>` : ""}.
    Each group's rows are added to the item chosen here, as typed rows (deductions as their own rows); the takeoff's links stay as they are.</p>
    <table class="zt"><thead><tr><th>Sheet</th><th>In the workbook</th><th class="n">Rows</th><th class="n">Total</th><th>Goes to</th></tr></thead><tbody>
    ${G.map((g, i) => `<tr><td>${E(clipT(g.sheet, 24))}</td><td><b>${E(refShow(g.ref))}</b>${g.title && low(g.title) !== low(g.ref) ? `<br><span class="zmut">${E(clipT(g.title, 90))}</span>` : ""}<br><span class="zmut${g.m.by === "key" ? "" : " zw"}">${how(g)}</span></td>
      <td class="n">${g.rows.length}</td><td class="n">${(+g.sum).toLocaleString("en-US", {maximumFractionDigits: 2})} ${E(g.unit || "")}</td><td>${sel(g, i)}</td></tr>`).join("")}</tbody></table></div>`;
  const p = A.ask("Import — where each group goes", body, "Add to the BOQ", () => { const o = []; document.querySelectorAll("#dlgB select[data-g]").forEach(s => { if (s.value) o.push({g: G[+s.dataset.g], to: s.value}); });
    return o.length ? o : "Choose an item for at least one group (or Cancel)"; });
  document.querySelectorAll("#dlgB select[data-g]").forEach(s => { s.value = pre(G[+s.dataset.g]); });
  const picks = await p; if (!picks || !UI) return;
  const warn = [], to = new Set(); let nRows = 0, newIt = 0;
  edit(() => {
    const add = new Set(picks.filter(x => x.to.startsWith("k:")).map(x => x.to.slice(2)).filter(k => !ZB().rows.some(r => r.key === k)));
    if (add.size) newIt = insertLib(L, add);
    picks.forEach(({g, to: v}) => {
      const r = v.startsWith("r:") ? rowById(v.slice(2)) : ZB().rows.find(x => x.t === "item" && x.key === v.slice(2)); if (!r) return;
      const nm = (fullNo(r) || short(r.desc, 30));
      if (g.unit && r.unit && A.normU(g.unit) !== A.normU(r.unit)) warn.push((g.ref || g.sheet) + ": the calculation is in " + g.unit + ", item " + nm + " in " + r.unit + " — check the rows");
      if (r.steel && r.steel.length) warn.push(nm + " is worked out from the concrete items × kg / cft: the rows imported into it add to that");
      g.rows.forEach(m0 => { const m = Object.assign({id: A.uid("M")}, m0); if (!m.fl) m.fl = fl0 || ""; delete m.unit; fxApply(m, warn); r.meas.push(m); nRows++; });
      to.add(r.id); });
    const last = [...to].pop(); if (last) { UI.sel = last; UI.scroll = true; }
  });
  A.toast(nRows + " row" + (nRows !== 1 ? "s" : "") + " added to " + to.size + " item" + (to.size !== 1 ? "s" : "") + (newIt ? " (" + newIt + " new from the standard items)" : "") + " — Check, then Export Excel", 5000);
  if (warn.length) await A.ask("Import — to check", `<ul class="zchk">${[...new Set(warn)].map(w => `<li class="warn">${E(w)}</li>`).join("")}</ul>`, "");
}
/* the calculation template: Calculation (to fill, the BOQ item a pick list of the standard items), Example, Items, Read me */
export async function template(api){ A = api || A; return exportTemplate(); }
async function exportTemplate(){
  const L = await libLoad(), F = libFlat(L); if (!F.length) return A.toast("The standard item library could not be read" + (L.err ? " — " + L.err : ""), 4000);
  const X = await A.loadExcel(), wb = new X.Workbook(); wb.creator = "AutoBOQ"; wb.created = new Date();
  const COLS = [["BOQ item", 54], ["Floor", 18], ["Location / space", 18], ["Description", 34], ["Floors (x)", 9], ["Nos", 7], ["Length (ft)", 11], ["Breadth (ft)", 11], ["Height / Depth (ft)", 12], ["Quantity", 13], ["Less (Y)", 8], ["Unit", 7], ["Remarks", 30]];
  const pick = x => "BOQ" + x.part + " · " + x.no + " · " + clipT(x.label, 60) + " [" + x.key + "]", byKey = new Map(F.map(x => [x.key, x])), N = 500;
  const head = (ws, cols, color) => { ws.columns = cols.map(([h, w]) => ({header: h, width: w})); const r = ws.getRow(1); r.height = 30;
    r.eachCell(c => { c.font = {name: MFONT, bold: true, color: {argb: "FFFFFFFF"}}; c.fill = fill(color || BLUE); c.alignment = {vertical: "middle", horizontal: "center", wrapText: true}; c.border = box; });
    ws.views = [{state: "frozen", ySplit: 1}]; };
  const qf = n => ({formula: `IF(COUNT(F${n}:I${n})=0,"",IF(E${n}="",1,E${n})*IF(F${n}="",1,F${n})*IF(G${n}="",1,G${n})*IF(H${n}="",1,H${n})*IF(I${n}="",1,I${n})*IF(UPPER(K${n})="Y",-1,1))`});
  const sheet = (name, rows, tab) => { const ws = wb.addWorksheet(name, {properties: {tabColor: {argb: tab}}}); head(ws, COLS);
    for (let n = 2; n <= N + 1; n++) { const r = ws.getRow(n), v = rows[n - 2];
      if (v) v.forEach((x, j) => { if (x !== "" && x != null) r.getCell(j + 1).value = x; });
      r.getCell(10).value = v && v[9] !== "" && v[9] != null ? v[9] : qf(n); r.getCell(10).numFmt = "#,##0.00"; [7, 8, 9].forEach(j => { r.getCell(j).numFmt = "0.00"; });
      r.getCell(1).dataValidation = {type: "list", allowBlank: true, showErrorMessage: false, formulae: ["Items!$A$2:$A$" + (F.length + 1)]};
      r.getCell(11).dataValidation = {type: "list", allowBlank: true, showErrorMessage: false, formulae: ['"Y"']};
      for (let j = 1; j <= COLS.length; j++) { const c = r.getCell(j); c.border = box; if (!c.font) c.font = {name: MFONT, size: 11}; } r.getCell(4).alignment = {wrapText: true, vertical: "top"}; }
    return ws; };
  sheet("Calculation", [], "FF1F4E78");
  const ex = (k, ...v) => byKey.has(k) ? [pick(byKey.get(k)), ...v] : null;
  sheet("Example", [ex("exc-manual", "Foundation", "Footing F1", "Pit for footing F1", "", 4, 6, 6, 5, "", "", "Cft", "depth to the bottom of PCC"),
    ex("block-6-solid", "Ground Floor", "Lounge", "6\" wall on grid 2", "", 1, 18.5, 0.5, 10, "", "", "Cft", ""),
    ["", "Ground Floor", "Lounge", "Less: door D1", "", 1, 3.5, 0.5, 7, "", "Y", "Cft", "the item above (BOQ item left empty)"],
    ex("rcc-slab-el", "1st to 8th Floor", "Typical floor", "Slab panel S1", 8, 1, 30, 25, 0.5, "", "", "Cft", "typical floor: Floors (x) = 8"),
    ex("plaster-int", "Ground Floor", "Bed 1", "Walls — girth × height", "", 1, 48, "", 10, "", "", "Sft", ""),
    ex("floor-porcelain-a", "Ground Floor", "Lounge", "Floor", "", 1, 18, 15, "", "", "", "Sft", ""),
    ["", "Ground Floor", "Kitchen", "Floor — area off the drawing", "", "", "", "", "", 96, "", "Sft", "Quantity typed: no dimensions"]].filter(Boolean), "FF8C8C8C");
  const it = wb.addWorksheet("Items", {properties: {tabColor: {argb: "FF548235"}}});
  head(it, [["BOQ item (the pick list)", 70], ["BOQ", 6], ["Item No.", 10], ["Unit", 7], ["Description", 80], ["How it is measured", 60], ["Key", 22]], "FF548235");
  F.forEach((x, i) => { const r = it.getRow(i + 2); r.values = [pick(x), "No. " + x.part, x.no, x.unit, x.desc, x.rule, x.key]; r.getCell(5).alignment = r.getCell(6).alignment = {wrapText: true, vertical: "top"}; r.font = {name: MFONT, size: 10}; });
  it.autoFilter = {from: "A1", to: "G1"};
  const rm = wb.addWorksheet("Read me", {properties: {tabColor: {argb: "FFC00000"}}}); rm.getColumn(1).width = 120;
  ["AutoBOQ — calculation template", "",
    "1. Fill the Calculation sheet: one row for each measurement.",
    "2. BOQ item: pick it from the list (the office's standard items: BOQ No. 1 Grey Structure, BOQ No. 2 Finishing). A row with it empty belongs to the item above.",
    "3. Floor: the floor's name as the BOQ should read it (Ground Floor, 1st Floor …). A typical floor: its name (e.g. 1st to 8th Floor) and Floors (x) = the number of floors.",
    "4. Nos × Length × Breadth × Height / Depth, in feet (12.5 or 12'-6\"). Leave out what does not apply: an area is Length × Breadth, a wall face Length × Height.",
    "5. Quantity works itself out from the dimensions. Type a figure over it only for a row with no dimensions.",
    "6. A deduction: Less (Y) = Y, or a negative Nos. It stays a row of its own in the Measurement sheet.",
    "7. Unit is checked against the item's unit (Cft, Sft, Rft, Nos, Ton). Reinforcement (Ton) comes from the concrete items × kg / cft — do not type it.",
    "8. Save the workbook (Excel or WPS), then in AutoBOQ: New BOQ from my calculation, or the BOQ's Import workbook. You see where each item's rows go before they are added; then Export Excel gives Main BOQ, Measurement, BOQ Summary and Parameters & Notes.",
    "9. The Example sheet shows the layout and is never imported. More items: + Item in the BOQ, or another BOQ item key."].forEach((t, i) => { const c = rm.getCell(i + 1, 1); c.value = t; c.font = {name: MFONT, size: i ? 11 : 14, bold: !i, color: {argb: i ? "FF1F1F1F" : NAVY}}; c.alignment = {wrapText: true}; });
  const buf = await wb.xlsx.writeBuffer();
  A.saveBlob(new Blob([buf], {type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}), "AutoBOQ Calculation Template.xlsx");
  A.toast("Calculation template saved — fill the Calculation sheet, then Import workbook", 3600);
}

function checkList(C){
  const zb = ZB(), out = [];
  zb.rows.forEach(r => { if (r.t !== "item") return; const g = C.items.get(r.id), nm = (fullNo(r) ? fullNo(r) + " " : "") + short(r.desc, 60);
    if (!g || !g.lines.length) out.push({lvl: "info", msg: nm + ": no quantity yet" + (zb.head.zeros ? "" : " — left out of the Excel")});
    if (g) g.issues.forEach(s => out.push({lvl: "warn", msg: nm + ": " + s}));
    if (!String(r.unit || "").trim()) out.push({lvl: "warn", msg: nm + ": no unit"});
    const rt = rateOfRow(r); if (rt.na) out.push({lvl: "warn", msg: nm + ": rate — " + rt.na}); else if (rt.rate > 0 && !rt.ok) out.push({lvl: "warn", msg: nm + ": rate PKR " + A.f2(rt.rate) + " has no dated source — ASSUMPTION"});
    r.steel.forEach(s => { if (!(+s.f > 0)) out.push({lvl: "warn", msg: nm + ": a concrete item without kg per cft"}); }); });
  const nos = new Set(zb.rows.map(r => String(r.no || "").trim()).filter(Boolean));
  zb.rows.forEach(r => { const m = [...plain(r.desc).matchAll(/\b(?:ditto|same as)\s+(?:item\s+)?(\d+(?:\.\d+)+|\d+)\b/gi)].map(x => x[1]).filter(n => !nos.has(n));
    if (m.length) out.push({lvl: "warn", msg: (fullNo(r) ? fullNo(r) + " " : "") + short(r.desc, 50) + ": refers to item " + m.join(", ") + " — not in this BOQ (renumbered or left out?)"}); });
  zb.floors.forEach(f => { if (f.auto && f.x > 1) out.push({lvl: "warn", msg: "Floor “" + (f.n || zb.head.nofl) + "” counted × " + f.x + " (read from its name) — confirm in Floors"}); });
  C.unused.forEach(c => out.push({lvl: "info", msg: "Condition “" + c.name + "” is measured but in no BOQ item — listed at the end of the Measurement sheet as Not in BOQ"}));
  return out;
}
async function checkDialog(){
  const L = checkList(UI.C);
  await A.ask("Check the BOQ", L.length ? `<ul class="zchk">${L.map(x => `<li class="${x.lvl}">${E(x.msg)}</li>`).join("")}</ul>` : "<p>Nothing to check: every item has a quantity, every rate a dated source.</p>", "");
}

/* ------------------------------------------------------------------ Excel in the house format (Askari-11, Dec 2026: Main BOQ two-part,
   Measurement blocks in the BOQ's order with Floor / Floors (x) / Nos / L / B / H / CAD qty / Quantity / Sub-group, BOQ Summary, Parameters) */
const FONT = "Arial", MFONT = "Calibri", NAVY = "FF1F3864", BLUE = "FF1F4E78", INK = "FF1F4E9E", RED = "FFB32D2D", GREY = "FF555555";
const fill = argb => ({type: "pattern", pattern: "solid", fgColor: {argb}});
const thin = {style: "thin", color: {argb: "FF8C8C8C"}}, box = {top: thin, left: thin, bottom: thin, right: thin};
const hfEsc = s => String(s || "").replace(/&/g, "&&");
/* "BOQ NO. 1 - GREY STRUCTURE WORKS" → {short: "BOQ No. 1", long: "BOQ No. 1 (Grey Structure Works)"} — the part's total line */
function partName(desc){
  const s = plain(desc || "BOQ").replace(/\s+/g, " ").trim(), m = s.match(/^(.*?\bNO\.?\s*\d+[A-Z]?)\s*[-–—:]\s*(.+)$/i);
  const sh = (m ? m[1] : s).replace(/\bNO\b\.?\s*/i, "No. ").replace(/^BOQ\b/i, "BOQ");
  return {short: sh, long: m ? sh + " (" + m[2].toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()).replace(/\b(And|Of|In|The|For)\b/g, w => w.toLowerCase()) + ")" : sh};
}
/* the Measurement row's Quantity: Floors (x) × Nos × L × B × H — CAD qty (an area or a length read off the drawing) in place of L × B;
   a blank cell counts as 1 (so Nos and Floors (x) are always written) */
const KF = n => "E" + n + "*F" + n + "*IF(J" + n + "=\"\",IF(G" + n + "=\"\",1,G" + n + ")*IF(H" + n + "=\"\",1,H" + n + "),J" + n + ")*IF(I" + n + "=\"\",1,I" + n + ")";
const MCOLS = [["S.No", 8], ["Floor", 31], ["Location / space", 20], ["Description", 46], ["Floors (x)", 8], ["Nos", 7], ["Length (ft)", 11], ["Breadth (ft)", 11], ["Height / Depth (ft)", 12], ["CAD qty", 12], ["Quantity", 14], ["Unit", 7], ["Sub-group", 24], ["Remarks", 34]];
const whatOf = r => { const bw = runs(r.desc).find(x => x.b && x.t.trim().length > 3);   // an item's bold words, or its description — without "Ditto item 6.1 but", "Providing and laying"
  return (bw ? bw.t : plain(r.desc)).replace(/^\s*(ditto|same as)\s+(item\s+)?[\d.]+\s*(above)?\s*(but|for)?\s*/i, "").replace(/^\s*(providing|supplying|furnishing)(\s*(,|and|&)?\s*(laying|fixing|applying|placing|erecting|installing|making|cutting|bending|filling|constructing)\b)*\s*(,\s*)?(of\s+)?/i, "") || plain(r.desc); };
async function exportXls(){
  A.busy("Building the BOQ workbook…");
  try {
    const X = await A.loadExcel(), wb = new X.Workbook(); wb.creator = "Sajjad QS PDF TAKEOFF Software"; wb.created = new Date();
    const C = calc(), zb = ZB(), h = zb.head, P = A.P.proj, title = h.title || P.name || "", MR = mainRows(C, true), today = A.dmy(A.today());
    const PS = () => ({paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: {left: 0.4, right: 0.4, top: 0.65, bottom: 0.6, header: 0.3, footer: 0.3}});
    const mb = wb.addWorksheet("Main BOQ", {views: [{state: "frozen", ySplit: 5, showGridLines: false}], pageSetup: Object.assign({horizontalCentered: true}, PS())});
    const each = h.msheets === "each";
    const blocks = MR.filter(x => x.k === "item").map(x => ({r: x.r, g: C.items.get(x.r.id)})).filter(b => b.g && b.g.lines.length);
    // ---------------------------------------------------------------- where every block's cells are (a steel row may point at a block after it)
    const used = new Set(["main boq", "boq summary", "parameters & notes", "measurement"]);
    const what = whatOf;
    const sheetName = r => { const s = ((fullNo(r) || "Item") + " " + plain(short(what(r), 40))).replace(/[[\]:*?/\\']/g, " ").replace(/\s+/g, " ").trim().slice(0, 31).trim();
      let t = s, k = 2; while (used.has(low(t))) t = s.slice(0, 26).trim() + " (" + k++ + ")"; used.add(low(t)); return t; };
    const POS = new Map(); let cur = 5;
    blocks.forEach(b => {
      const one = b.g.fls.length === 1 && b.g.fls[0].fl === "", sh = each ? sheetName(b.r) : "Measurement", pre = each ? "'" + sh + "'!" : "Measurement!";
      const t0 = each ? 1 : cur; let r = each ? 5 : cur + 2; const top = r, fl = new Map();
      b.g.fls.forEach(f => { if (!one) r++; r += f.lines.length; fl.set(low(f.fl), {cell: pre + "K" + r, row: r}); r += 2; });
      POS.set(b.r.id, {sh, pre, t0, top, fl, one, tot: pre + "K" + r, totRow: r}); if (!each) cur = r + 3;
    });
    const qf = u => isNosU(u) ? "#,##0" : isTon(u) ? "#,##0.000" : "#,##0.00";
    const mf = (c, o) => { c.font = Object.assign({name: MFONT, size: 11}, o || {}); };
    const msSetup = (ws, hdr) => {
      ws.columns = MCOLS.map(([, w]) => ({width: w}));
      const hr = ws.getRow(hdr); hr.values = MCOLS.map(([t]) => t);
      hr.eachCell(c => { mf(c, {bold: true, color: {argb: "FFFFFFFF"}}); c.fill = fill(BLUE); c.alignment = {horizontal: "center", vertical: "middle", wrapText: true}; c.border = box; }); hr.height = 30;
      ws.pageSetup.printTitlesRow = hdr + ":" + hdr;
      ws.headerFooter.oddHeader = "&L&\"Arial\"&9 " + hfEsc(title) + "&R&\"Arial\"&9 Measurement Sheet";
      ws.headerFooter.oddFooter = "&L&\"Arial\"&8 Measurement Sheet&C&\"Arial\"&8 Page &P of &N&R&\"Arial\"&8 Date: " + today;
    };
    const SHEETS = new Map(), sheetOf = name => { let ws = SHEETS.get(name); if (ws) return ws;
      ws = wb.addWorksheet(name, {views: [{state: "frozen", ySplit: 4}], pageSetup: Object.assign({}, PS(), {orientation: "landscape"})}); SHEETS.set(name, ws); return ws; };
    if (!each || !blocks.length) {   // one sheet: the project and the method on top, the header in row 4
      const ms = sheetOf("Measurement"); msSetup(ms, 4);
      ms.mergeCells("A1:N1"); ms.getCell("A1").value = title + " — MEASUREMENT SHEET"; mf(ms.getCell("A1"), {bold: true, size: 14, color: {argb: NAVY}});
      ms.mergeCells("A2:N2"); ms.getCell("A2").value = "Blocks in the BOQ's order (Item No) · Quantity = Floors (x) × Nos × L × B × H — CAD qty in place of L × B, a blank counts as 1 · deductions: Nos negative · typical floors measured once, Floors (x) = N · " + today;
      mf(ms.getCell("A2"), {size: 9, color: {argb: GREY}}); ms.getCell("A2").alignment = {wrapText: true, vertical: "top"}; ms.getRow(2).height = 26;
    }
    // ---------------------------------------------------------------- the blocks
    blocks.forEach(b => {
      const r = b.r, g = b.g, p = POS.get(r.id), ws = sheetOf(p.sh), ton = isTon(r.unit);
      if (each) { msSetup(ws, 4); }
      const clip = (x, n) => { x = plain(x).replace(/\s+/g, " ").trim(); return x.length > n ? x.slice(0, n - 1).replace(/\s+\S*$/, "") + " …" : x; };
      const t = ws.getRow(p.t0); t.getCell(1).value = fullNo(r); ws.mergeCells(p.t0, 2, p.t0, 14);
      t.getCell(2).value = "ITEM " + fullNo(r) + " — " + clip(r.desc, 190) + (r.bold ? " — " + clip(r.bold, 90) : "");
      for (let n = 1; n <= 14; n++) { const c = t.getCell(n); mf(c, {bold: true, size: 12}); c.fill = fill("FFDDEBF7"); }
      t.getCell(2).alignment = {wrapText: true, vertical: "top"}; t.getCell(1).alignment = {vertical: "top"}; t.height = Math.min(64, 16 * Math.ceil(String(t.getCell(2).value).length / 190) + 3);
      const pages = [...new Set(g.lines.map(l => l.pg).filter(Boolean))];
      const u = ws.getRow(p.t0 + 1); ws.mergeCells(p.t0 + 1, 2, p.t0 + 1, 14);
      u.getCell(2).value = "Unit: " + (r.unit || "") + (pages.length ? "   ·   Drawings: " + pages.slice(0, 6).join(", ") + (pages.length > 6 ? " +" + (pages.length - 6) + " more" : "") : "") + (r.rem ? "   ·   " + r.rem : "");
      mf(u.getCell(2), {size: 9, color: {argb: GREY}});
      let row = p.top, sn = 0;
      g.fls.forEach(f => {
        const lab = p.one ? (h.nofl || "General") : f.as + (f.x > 1 ? " (typical x" + f.x + ")" : "");
        if (!p.one) { const fh = ws.getRow(row); fh.getCell(2).value = lab; mf(fh.getCell(2), {bold: true, color: {argb: BLUE}}); row++; }
        const first = row;
        f.lines.forEach(l => {
          const x = ws.getRow(row), sg = l.sign < 0 ? -1 : 1, dims = {F: null, G: null, H: null, I: null, J: null}; let rem = "", kOnly = false;
          if (l.steel) { const s = POS.get(l.steel), c = s && s.fl.get(low(f.fl)); dims.F = 1; dims.G = c ? {formula: f.x > 1 ? c.cell + "/" + f.x : c.cell, result: l.L} : +(+l.L || 0).toFixed(6); dims.H = l.W; dims.I = l.H;
            rem = "concrete Cft (" + (c ? c.cell : "its item") + (f.x > 1 ? " ÷ " + f.x : "") + ") × " + l.W + " kg / cft" + (ton ? " ÷ 1000 = ton" : ""); }
          else if (!l.qOnly && !l.asm && [l.nos, l.L, l.W, l.H].some(v => v != null)) {
            dims.F = sg * (l.nos != null ? +l.nos : 1);
            if (l.area) { dims.J = l.L; dims.I = l.H; if (l.W != null) kOnly = true; } else { dims.G = l.L; dims.H = l.W; dims.I = l.H; }
            const v = k => dims[k] == null ? 1 : +dims[k], prod = dims.F * (dims.J != null ? v("J") : v("G") * v("H")) * v("I") * (l.F != null ? l.F : 1);
            if (!l.zero && (kOnly || Math.abs(prod - l.q) > Math.max(1e-6, Math.abs(l.q) * 1e-7))) kOnly = true;
            if (l.F != null) rem = "× slope " + l.F.toFixed(4);
          } else kOnly = true;
          if (kOnly) { rem = [l.nos, l.L, l.W, l.H].filter(v => v != null).length ? "measured " + [l.nos, l.L, l.W, l.H].filter(v => v != null).map(v => A.f3(+v)).join(" × ") : rem;
            Object.keys(dims).forEach(k => { dims[k] = null; }); dims.F = (l.q || 0) < 0 ? -1 : sg; dims.J = Math.abs(+(l.q || 0)); }
          x.getCell(1).value = ++sn; x.getCell(2).value = lab; x.getCell(3).value = l.pg || "";
          const desc = (sg < 0 && !/^less\b/i.test(l.d || "") ? "Less: " : "") + (l.d || "");
          x.getCell(4).value = desc; x.getCell(5).value = f.x; x.getCell(6).value = dims.F;
          ["G", "H", "I", "J"].forEach((k, j) => { const v = dims[k]; if (v == null) return; const c = x.getCell(7 + j); c.value = typeof v === "object" ? v : +(+v).toFixed(6); c.numFmt = j === 3 ? "#,##0.000" : "0.000"; });
          const kc = x.getCell(11), res = l.zero ? 0 : (l.q || 0) * f.x;
          kc.value = l.zero ? {formula: "0", result: 0} : {formula: KF(row) + (l.F != null && !kOnly ? "*" + l.F : ""), result: res}; kc.numFmt = qf(r.unit);
          x.getCell(12).value = r.unit || ""; x.getCell(13).value = l.steel ? "Reinforcement" : l.src || (l.typed ? "Typed / imported rows" : r.no || "Item");
          x.getCell(14).value = l.zero ? (l.note && /not deducted/i.test(l.note) ? "not deducted — at or under the minimum area" : "not counted (outline to check)") : [rem, l.rm || "", l.asm ? "assembly" : "", l.typed ? "typed" : "", l.src && !l.typed && !l.steel ? "takeoff" : ""].filter(Boolean).join(" · ");
          for (let n = 1; n <= 14; n++) mf(x.getCell(n));
          [6, 7, 8, 9, 10].forEach(n => { const c = x.getCell(n); if (c.value != null && !(c.value && c.value.formula)) c.font = {name: MFONT, size: 11, color: {argb: INK}}; });
          x.getCell(4).alignment = {wrapText: true, vertical: "top"};
          if (sg < 0) [4, 6, 11].forEach(n => { x.getCell(n).font = {name: MFONT, size: 11, color: {argb: RED}}; });
          row++; });
        const s = ws.getRow(row); s.getCell(4).value = "Sub-total " + lab; s.getCell(11).value = {formula: "SUBTOTAL(9,K" + first + ":K" + (row - 1) + ")", result: f.tot}; s.getCell(11).numFmt = qf(r.unit);
        s.getCell(12).value = r.unit || "";   // (Floor and Sub-group left blank: a SUMIFS over the sheet never counts a Sub-total)
        for (let n = 1; n <= 14; n++) { const c = s.getCell(n); mf(c, {bold: n === 4 || n === 11}); c.fill = fill("FFEDEDED"); } row += 2;
      });
      const tt = ws.getRow(row); tt.getCell(4).value = "TOTAL ITEM " + fullNo(r); tt.getCell(11).value = {formula: "SUBTOTAL(9,K" + p.top + ":K" + (row - 1) + ")", result: g.tot}; tt.getCell(11).numFmt = qf(r.unit);
      tt.getCell(12).value = r.unit || "";
      for (let n = 1; n <= 14; n++) { const c = tt.getCell(n); mf(c, {bold: true}); c.fill = fill("FFFCE4D6"); c.border = {top: thin, bottom: thin}; }
    });
    // conditions measured but in no BOQ item: at the end, unnumbered, "Not in BOQ"
    if (C.unused.length) { const ws = sheetOf("Measurement"); if (!ws.getRow(4).getCell(1).value) msSetup(ws, 4);
      let row = Math.max(each ? 5 : cur, ws.rowCount + 2); const nt = ws.getRow(row); ws.mergeCells(row, 1, row, 14); nt.getCell(1).value = "NOT IN BOQ — measured in the takeoff but linked to no BOQ item"; mf(nt.getCell(1), {bold: true, color: {argb: RED}}); row++;
      C.unused.forEach(c => { const x = linkLines({cond: c.id, qt: "q"}, C.flOf, {loc: new Map(), ml: new Map(), bill: new Map()}, C.repOf), t = x.lines.reduce((a, l) => a + (l.zero ? 0 : l.q * (l.m || 1)), 0);
        const rw = ws.getRow(row); rw.getCell(4).value = c.name + " (" + x.lines.length + " measurement" + (x.lines.length > 1 ? "s" : "") + ")"; rw.getCell(5).value = 1; rw.getCell(6).value = 1; rw.getCell(10).value = +t.toFixed(4);
        rw.getCell(11).value = {formula: KF(row), result: t}; rw.getCell(11).numFmt = qf(c.unit); rw.getCell(12).value = A.uL(c.unit); rw.getCell(13).value = c.name; rw.getCell(14).value = "Not in BOQ";
        for (let n = 1; n <= 14; n++) mf(rw.getCell(n), {italic: true}); row++; }); }

    // ---------------------------------------------------------------- Main BOQ (Arial 12; header row 5; quantity factor in I3)
    mb.columns = [{width: 0.6}, {width: 9.6}, {width: 73.85}, {width: 9.2}, {width: 15.4}, {width: 15.4}, {width: 18}, {width: 30}, {width: 12.82}, {width: 46}];
    const F12 = (c, o) => { c.font = Object.assign({name: FONT, size: 12}, o || {}); };
    const centred = (rn, v, o) => { const c = mb.getCell("B" + rn); c.value = v; F12(c, o); for (let n = 2; n <= 7; n++) mb.getRow(rn).getCell(n).alignment = {horizontal: "centerContinuous", vertical: "middle"}; };
    centred(2, title, {bold: true, size: 16, color: {argb: NAVY}});
    if (h.client) centred(3, h.client, {bold: true, size: 12, color: {argb: "FF404040"}});
    centred(4, h.sub || "BILL OF QUANTITIES", {bold: true, size: 14, color: {argb: NAVY}});
    mb.getCell("I2").value = "Qty factor"; F12(mb.getCell("I2"), {size: 9, color: {argb: GREY}}); mb.getCell("I3").value = h.factor; F12(mb.getCell("I3"), {bold: true}); mb.getCell("I3").fill = fill("FFFFF2CC"); mb.getCell("I3").numFmt = "0.00"; mb.getCell("I3").border = box;
    const H5 = mb.getRow(5); H5.values = ["", "Item No", "Description", "Unit", "Quantity", "Rate", "Amount- Rs.", "Remarks", "", "Rate source / date (not printed)"];
    [2, 3, 4, 5, 6, 7, 8].forEach(n => { const c = H5.getCell(n); F12(c, {bold: true}); c.fill = fill("FFD9D9D9"); c.alignment = {horizontal: "center", vertical: "middle", wrapText: true}; c.border = box; }); F12(H5.getCell(10), {size: 9, italic: true, color: {argb: GREY}}); H5.height = 22;
    let m = 6; const partTot = [], RANGE = new Map(); let curP = null;
    const band = (rw, argb) => { for (let n = 2; n <= 8; n++) { rw.getCell(n).fill = fill(argb); rw.getCell(n).border = box; } };
    const brd = rw => { [2, 3, 4, 5, 6, 7, 8].forEach(n => { rw.getCell(n).border = {left: thin, right: thin}; }); };
    const closePart = () => { if (!curP) return; const t = mb.getRow(m); mb.mergeCells(m, 3, m, 6); t.getCell(3).value = "Amount- PKR's " + curP.name.long; t.getCell(7).value = curP.first <= m - 1 ? {formula: "SUM(G" + curP.first + ":G" + (m - 1) + ")"} : 0;
      [3, 7].forEach(n => { F12(t.getCell(n), {bold: true}); t.getCell(n).border = {top: thin, bottom: {style: "double", color: {argb: "FF000000"}}}; }); t.getCell(3).alignment = {horizontal: "right"}; t.getCell(7).numFmt = "#,##0;-#,##0;;@";
      partTot.push({name: curP.name, cell: "G" + m}); m += 2; curP = null; };
    const rich = (desc, bold, all) => { const R = runs(desc).map(x => ({text: x.t, font: {name: FONT, size: 12, bold: all || x.b}})); if (bold) R.push({text: (R.length ? "\n" : "") + bold, font: {name: FONT, size: 12, bold: true}}); return R.length ? {richText: R} : ""; };
    let firstQty = null;
    MR.forEach((x, xi) => {
      if (x.k === "part") closePart();
      const r = x.r, rw = mb.getRow(m);
      if (x.k === "part") { curP = {name: partName(r.desc), first: m + 1}; rw.getCell(2).value = r.no || ""; rw.getCell(3).value = plain(r.desc || "BOQ"); F12(rw.getCell(3), {bold: true}); F12(rw.getCell(2), {bold: true});
        band(rw, "FFBDD7EE"); rw.getCell(3).alignment = {vertical: "middle", wrapText: true}; rw.height = 20; m++; return; }
      if (!curP) curP = {name: {short: "BOQ", long: "BOQ"}, first: m};
      if (x.k === "sec") { rw.getCell(2).value = r.no || ""; rw.getCell(3).value = plain(r.desc || ""); F12(rw.getCell(2), {bold: true}); F12(rw.getCell(3), {bold: true}); rw.getCell(2).alignment = {horizontal: "right", vertical: "top"}; band(rw, "FFF7F7D1"); m++; return; }
      if (x.k === "head" || x.k === "note" || x.k === "nil") {
        rw.getCell(2).value = r.no || ""; F12(rw.getCell(2), {bold: x.k === "head"}); rw.getCell(2).alignment = {horizontal: "center", vertical: "top"};
        const c3 = rw.getCell(3); c3.value = x.k === "nil" ? r.nil : rich(r.desc, r.bold, x.k === "head" && !r.para && !String(r.desc || "").includes("**")); F12(c3, {italic: x.k !== "head"}); c3.alignment = {wrapText: true, vertical: "top", horizontal: "justify"};
        rw.height = rowH(x.k === "nil" ? r.nil : x.k === "head" && !r.para && !String(r.desc || "").includes("**") ? "**" + r.desc + "**" : r.desc, x.k === "nil" ? "" : r.bold); brd(rw); m++; return; }
      const p = POS.get(r.id), rt = rateOfRow(r), d = isTon(r.unit) ? 3 : h.dec;
      const qFor = (cell, div) => { const e = cell + (div > 1 ? "/" + div : "") + "*$I$3"; return d < 0 ? e : "ROUND(" + e + "," + d + ")"; };
      const setQty = (c, cell, div, v) => { c.value = cell ? {formula: qFor(cell, div), result: bq(v, r.unit)} : 0; c.numFmt = isNosU(r.unit) ? "#,##0" : d > 0 ? "#,##0." + "0".repeat(d) : "#,##0"; F12(c); c.alignment = {horizontal: "right", vertical: "bottom"}; };
      const setRate = (c, rn) => { if (firstQty && firstQty !== rn) c.value = {formula: "F" + firstQty}; else if (rt.rate > 0) c.value = +(+rt.rate).toFixed(2); c.numFmt = "#,##0.00;-#,##0.00;;@"; F12(c); };
      const setAmt = (c, rn) => { c.value = {formula: "IF(F" + rn + "=\"\",\"\",E" + rn + "*F" + rn + ")"}; c.numFmt = "#,##0;-#,##0;;@"; F12(c); };
      const unitC = c => { c.value = r.unit || ""; F12(c); c.alignment = {horizontal: "center", vertical: "bottom"}; };
      if (x.k === "item") {
        firstQty = null;
        rw.getCell(2).value = r.no || ""; F12(rw.getCell(2)); rw.getCell(2).alignment = {horizontal: "center", vertical: "top"};
        const c3 = rw.getCell(3); c3.value = rich(r.desc, r.bold); F12(c3); c3.alignment = {wrapText: true, vertical: "top", horizontal: "justify"}; rw.height = rowH(r.desc, r.bold);
        rw.getCell(8).value = r.rem || ""; F12(rw.getCell(8), {size: 10}); rw.getCell(8).alignment = {wrapText: true, vertical: "top"};
        if (!x.head) { unitC(rw.getCell(4)); firstQty = m; setQty(rw.getCell(5), p && p.tot, 1, x.qty || 0); setRate(rw.getCell(6), m); setAmt(rw.getCell(7), m); RANGE.set(r.id, [m, m]); }
        if (rt.rate > 0 || rt.na) rw.getCell(10).value = rt.na ? "RA " + r.ra + " — " + rt.na : rt.ok ? rt.src + (rt.date ? ", " + A.dmy(rt.date) : "") : "ASSUMPTION — no dated source";
        F12(rw.getCell(10), {size: 9, italic: true, color: {argb: rt.ok ? GREY : RED}});
        brd(rw); m++; return; }
      if (x.k === "floor") {
        rw.getCell(2).value = x.rn + "-"; F12(rw.getCell(2)); rw.getCell(2).alignment = {horizontal: "right"};
        rw.getCell(3).value = x.nm; F12(rw.getCell(3)); unitC(rw.getCell(4));
        const fr = p && p.fl.get(low(x.f.fl)); if (!firstQty) firstQty = m;
        setQty(rw.getCell(5), fr && fr.cell, x.div, x.qty); setRate(rw.getCell(6), m); setAmt(rw.getCell(7), m);
        const rg = RANGE.get(r.id); RANGE.set(r.id, [rg ? rg[0] : m, m]); brd(rw); m++; return; }
    });
    closePart();
    if (partTot.length > 1) { const t = mb.getRow(m); mb.mergeCells(m, 3, m, 6); t.getCell(3).value = "GRAND TOTAL - " + partTot.map(p => p.name.short).join(" + "); t.getCell(7).value = {formula: partTot.map(p => p.cell).join("+")};
      [3, 7].forEach(n => { F12(t.getCell(n), {bold: true, size: 13}); }); band(t, "FFBDD7EE"); t.getCell(3).alignment = {horizontal: "right"}; t.getCell(7).numFmt = "#,##0;-#,##0;;@"; m++; }
    mb.pageSetup.printArea = "B1:H" + (m - 1); mb.pageSetup.printTitlesRow = "5:5";
    mb.headerFooter.oddHeader = "&L&\"Arial\"&9 " + hfEsc(title) + "&R&\"Arial\"&9 " + hfEsc(h.sub || "BILL OF QUANTITIES");
    mb.headerFooter.oddFooter = "&L&\"Arial\"&9 Main BOQ&C&\"Arial\"&9 Page &P of &N&R&\"Arial\"&9 Date: " + today;

    // ---------------------------------------------------------------- BOQ Summary: an item a line, its quantity and amount the Main BOQ's own
    const sm = wb.addWorksheet("BOQ Summary", {views: [{state: "frozen", ySplit: 4}], pageSetup: PS()});
    sm.columns = [{width: 6}, {width: 9}, {width: 62}, {width: 7}, {width: 14}, {width: 13}, {width: 17}, {width: 22}, {width: 26}];
    sm.mergeCells("A1:H1"); sm.getCell("A1").value = title + " — BOQ SUMMARY"; F12(sm.getCell("A1"), {bold: true, size: 13, color: {argb: NAVY}});
    sm.getCell("A2").value = "Quantity and amount = the item's rows in the Main BOQ (floor rows added up) · measurement: the item's TOTAL cell"; F12(sm.getCell("A2"), {size: 9, color: {argb: GREY}});
    const sh = sm.getRow(4); sh.values = ["S.No", "Item No", "Element / description", "Unit", "Quantity", "Rate (Rs)", "Amount (Rs)", "Measurement sheet", "Remarks"];
    sh.eachCell(c => { F12(c, {bold: true, size: 10, color: {argb: "FFFFFFFF"}}); c.fill = fill(BLUE); c.border = box; c.alignment = {horizontal: "center", vertical: "middle", wrapText: true}; }); sh.height = 28;
    let s = 5, sn = 0;
    MR.forEach(x => { if (x.k === "part") { const t = sm.getRow(s); sm.mergeCells(s, 1, s, 9); t.getCell(1).value = plain(x.r.desc); F12(t.getCell(1), {bold: true, size: 11}); t.getCell(1).fill = fill("FFBDD7EE"); s++; return; }
      if (x.k !== "item") return; const r = x.r, rg = RANGE.get(r.id), p = POS.get(r.id), t = sm.getRow(s); if (!rg) return;
      t.values = [++sn, fullNo(r), plain(short(r.desc, 110)), r.unit || ""];
      const q = MR.filter(y => y.r === r && y.qty != null).reduce((a, y) => a + bq(y.qty, r.unit), 0), rt = rateOfRow(r);
      t.getCell(5).value = {formula: rg[0] === rg[1] ? "'Main BOQ'!E" + rg[0] : "SUM('Main BOQ'!E" + rg[0] + ":E" + rg[1] + ")", result: q}; t.getCell(5).numFmt = isNosU(r.unit) ? "#,##0" : "#,##0.00";
      t.getCell(6).value = {formula: "'Main BOQ'!F" + rg[0]}; t.getCell(6).numFmt = "#,##0.00;-#,##0.00;;@";
      t.getCell(7).value = {formula: rg[0] === rg[1] ? "'Main BOQ'!G" + rg[0] : "SUM('Main BOQ'!G" + rg[0] + ":G" + rg[1] + ")", result: rt.rate > 0 ? q * rt.rate : 0}; t.getCell(7).numFmt = "#,##0;-#,##0;;@";
      t.getCell(8).value = p ? p.tot.replace(/'/g, "") : "—"; t.getCell(9).value = rt.rate > 0 && !rt.ok ? "rate: ASSUMPTION — no dated source" : "";
      for (let n = 1; n <= 9; n++) { F12(t.getCell(n), {size: 10}); t.getCell(n).border = box; } t.getCell(3).alignment = {wrapText: true, vertical: "top"}; s++; });
    const st = sm.getRow(s); st.getCell(3).value = "Total"; st.getCell(7).value = s > 5 ? {formula: "SUM(G5:G" + (s - 1) + ")"} : 0; st.getCell(7).numFmt = "#,##0;-#,##0;;@"; [3, 7].forEach(n => { F12(st.getCell(n), {bold: true}); st.getCell(n).border = {top: thin, bottom: {style: "double", color: {argb: "FF000000"}}}; });

    // ---------------------------------------------------------------- Parameters & Notes: Key | Description | Value | Unit | Source / basis
    const pn = wb.addWorksheet("Parameters & Notes", {pageSetup: PS()});
    pn.columns = [{width: 12}, {width: 52}, {width: 16}, {width: 9}, {width: 56}];
    pn.mergeCells("A1:E1"); pn.getCell("A1").value = title + " — Parameters & Notes"; F12(pn.getCell("A1"), {bold: true, size: 13, color: {argb: NAVY}});
    const ph = pn.getRow(3); ph.values = ["Key", "Description", "Value", "Unit", "Source / basis"]; ph.eachCell(c => { F12(c, {bold: true, size: 10, color: {argb: "FFFFFFFF"}}); c.fill = fill(BLUE); c.border = box; c.alignment = {horizontal: "center"}; });
    let pr = 4; const PG = t => { const c = pn.getRow(pr).getCell(1); pn.mergeCells(pr, 1, pr, 5); c.value = t; F12(c, {bold: true, size: 11, color: {argb: BLUE}}); pr++; };
    const PR = (k, dsc, v, u, src) => { const rw = pn.getRow(pr); rw.values = [k, dsc, v, u, src]; for (let n = 1; n <= 5; n++) { F12(rw.getCell(n), {size: 10}); rw.getCell(n).border = box; rw.getCell(n).alignment = {wrapText: true, vertical: "top"}; } if (v !== "" && v != null) rw.getCell(3).fill = fill("FFFFF2CC"); pr++; };
    PG("Settings");
    PR("QF", "Quantity factor — every Main BOQ quantity × this (Main BOQ I3)", h.factor, "", "BOQ settings");
    PR("ROUND", "Main BOQ quantities rounded to", h.dec < 0 ? "not rounded" : h.dec + " decimals", "", "BOQ settings (ton to 3 decimals)");
    PR("TYP", "Typical floors in the Main BOQ", h.typ === "one" ? "one row × N" : "a row a floor", "", h.typ === "one" ? "the typical floor's quantity on one row" : "the typical floor's quantity ÷ N on each real floor's row");
    PR("UNITS", "Units", "ft", "", "Rft, Sft, Cft; steel Kg / Ton; Nos");
    PR("DATE", "Prepared", today, "", "Sajjad QS PDF TAKEOFF Software");
    PG("Floors");
    zb.floors.forEach((f, i) => PR("FL-" + (i + 1), (f.n || "(no floor given)") + (f.as !== f.n ? " → " + f.as : ""), f.x, f.x > 1 ? "floors" : "floor", f.auto && f.x > 1 ? "ASSUMPTION — × read from the floor's name, confirm" : f.rep > 1 ? "typical floor, measured once — Repeats of its folder in the takeoff" : f.x > 1 ? "typical floor, measured once" : "takeoff floor"));
    const condsUsed = new Set(); zb.rows.forEach(r => (r.links || []).forEach(l => condsUsed.add(l.cond)));
    const CU = P.conds.filter(c => condsUsed.has(c.id));
    if (CU.length) { PG("Takeoff conditions used");
      CU.forEach((c, i) => PR("C-" + (i + 1), c.name, [+c.h ? "H " + c.h : "", +c.t ? "T " + c.t : "", +c.faces > 1 ? c.faces + " faces" : ""].filter(Boolean).join(", ") || "", A.uL(c.unit), "takeoff · in item " + zb.rows.filter(r => r.t === "item" && r.links.some(l => l.cond === c.id)).map(r => r.no || short(r.desc, 30)).join(", "))); }
    const st2 = zb.rows.filter(r => r.t === "item" && r.steel.length);
    if (st2.length) { PG("Reinforcement factors"); let k = 0;
      st2.forEach(r => r.steel.forEach(x => { const c = rowById(x.src); PR("KG-" + ++k, c ? fullNo(c) + " " + plain(short(c.desc, 60)) : "?", +x.f, "kg / cft", "office reinforcement factor · steel item " + fullNo(r)); })); }
    if (P.files.length) { PG("Drawings"); P.files.forEach((f, i) => PR("DWG-" + (i + 1), f.name, "", "", "takeoff drawing")); }
    pr++; const nh = pn.getRow(pr).getCell(1); nh.value = "NOTES"; F12(nh, {bold: true, size: 11, color: {argb: BLUE}}); pr++;
    const NOTE = t => { pn.mergeCells(pr, 1, pr, 5); const c = pn.getRow(pr).getCell(1); c.value = "•  " + t; F12(c, {size: 10}); c.alignment = {wrapText: true, vertical: "top"}; pn.getRow(pr).height = Math.max(15, 15 * Math.ceil(t.length / 150)); pr++; };
    NOTE("Measurement: Quantity = Floors (x) × Nos × Length × Breadth × Height — CAD qty (an area or a length read off the drawing) in place of Length × Breadth; a blank cell counts as 1.");
    NOTE("Deductions (openings, voids) are rows with Nos negative; openings at or under a condition's minimum area are shown and not deducted.");
    NOTE("Typical floors are measured once with Floors (x) = N; each floor's Sub-total is what its Main BOQ row reads.");
    NOTE("Rates: a Rate Analysis code's built-up rate or a rate with its source and date (column J of the Main BOQ, not printed); no dated source → ASSUMPTION.");
    const CL = checkList(C); CL.forEach(x => NOTE(x.msg));
    wb.views = [{activeTab: 0}];
    const buf = await wb.xlsx.writeBuffer();
    A.saveBlob(new Blob([buf], {type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}), A.fileBase() + "_BOQ.xlsx");
    A.toast("BOQ workbook saved — Main BOQ, Measurement (" + blocks.length + " item block" + (blocks.length === 1 ? "" : "s") + (each ? ", a sheet each" : "") + "), BOQ Summary, Parameters & Notes", 4000);
  } catch (e) { A.toast("The BOQ workbook could not be built — " + (e.message || e), 6000); console.error(e); }
  A.busy("");
}
function rowH(desc, bold){   // a row tall enough for its wrapped text (Arial 12 in the 74-wide column ≈ 70 characters a line, bold ones wider) — Excel / WPS do not fit it themselves
  const w = l => runs(l).reduce((a, x) => a + x.t.length * (x.b ? 1.12 : 1), 0), n = t => String(t || "").split("\n").reduce((a, l) => a + Math.max(1, Math.ceil(w(l) / 70)), 0);
  return Math.max(16, (n(desc) + (bold ? n("**" + String(bold).replace(/\n/g, "**\n**") + "**") : 0)) * 15.75 + 4);
}

/* ------------------------------------------------------------------ looks */
function css(){   // (.zsub: an item's optional sub-items in the library dialog)
  if (document.getElementById("zbCss")) return;
  const st = document.createElement("style"); st.id = "zbCss";
  st.textContent = `#zbRoot{position:fixed;inset:0;z-index:9;background:var(--bg,#eef2f7);display:flex;flex-direction:column;font-size:12.5px;color:var(--txt,#1e2b3a)}
#zbRoot .zbHead{display:flex;align-items:center;gap:10px;padding:8px 14px;background:var(--navy,#0f2942);color:#fff}#zbRoot .zbHead .btn{background:#fff;color:var(--navy,#0f2942)}#zbRoot .zbT{font-size:15px}#zbRoot .zbP{opacity:.8}#zbRoot .zbTot b{color:#ffe28a}
#zbRoot .zbBar{display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px;padding:5px 10px;background:#fff;border-bottom:1px solid var(--line,#dde5ee)}#zbRoot .grpb{display:inline-flex;flex-wrap:wrap;gap:2px;padding-right:6px;border-right:1px solid var(--line,#dde5ee)}#zbRoot .zbQ{width:200px}
#zbRoot .zbMain{flex:1;display:flex;min-height:0}#zbRoot .zbList{flex:1;overflow:auto;background:#fff;outline:none}#zbRoot .zbPane{width:min(560px,46vw);overflow:auto;border-left:1px solid var(--line,#dde5ee);background:#fbfcfe;padding:10px 12px}
#zbRoot table.zbT{width:100%;border-collapse:collapse;font-family:Arial,sans-serif}#zbRoot .zbT th{position:sticky;top:0;background:var(--navy,#0f2942);color:#fff;font-weight:600;padding:5px 6px;text-align:left;z-index:1}
#zbRoot .zbT td{padding:4px 6px;border-bottom:1px solid #edf1f6;vertical-align:top}#zbRoot .zbT td.no{white-space:nowrap;font-weight:600;width:70px}#zbRoot .zbT td.n{text-align:right;white-space:nowrap}
#zbRoot .zbT tr[data-r]{cursor:pointer}#zbRoot .zbT tr.sel td{background:#e8f0fe}#zbRoot .zbT tr:hover td{background:#f3f7fd}
#zbRoot .zpart td{background:var(--navy,#0f2942)!important;color:#fff;font-weight:700;text-align:center;font-size:13px}#zbRoot .zpart.sel td{outline:2px solid #ffe28a;outline-offset:-2px}
#zbRoot .zsec td{font-weight:700}#zbRoot .zsec td:nth-child(2){text-decoration:underline}#zbRoot .zhd td{font-weight:700}#zbRoot .znote td{font-style:italic;color:#52606d}
#zbRoot .zfl td{font-size:12px;color:#33475b}#zbRoot .zfl td:nth-child(2){padding-left:26px}#zbRoot .zit .zd{text-align:justify}#zbRoot .zit .zb{font-weight:700}#zbRoot .zit.zero .zd{color:#7b8794}
#zbRoot .zmut{color:#7b8794;font-size:11.5px}#zbRoot .zw{color:#b45309;font-weight:600}#zbRoot .zph ol{padding-left:18px;line-height:1.6}
#zbRoot .zpf .fg{margin-bottom:7px}#zbRoot .zpf .fg label{display:block;font-size:11.5px;color:#52606d;margin-bottom:2px}#zbRoot .zpf input[type=text],#zbRoot .zpf input[type=number],#zbRoot .zpf input[type=date],#zbRoot .zpf textarea,#zbRoot .zpf select{width:100%;box-sizing:border-box;font:inherit;padding:4px 6px;border:1px solid var(--line,#cfd8e3);border-radius:4px}
#zbRoot .zpf textarea{font-family:Arial,sans-serif;resize:vertical}#zbRoot .zpf h4{margin:12px 0 5px;font-size:12.5px;color:var(--navy,#0f2942);border-bottom:1px solid #dde5ee;padding-bottom:3px}
#zbRoot .grid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:0 8px}#zbRoot .zrow{display:flex;gap:6px;align-items:center;margin:5px 0}#zbRoot .zrow select{flex:1}
#zbRoot table.zt{width:100%;border-collapse:collapse;font-size:12px}#zbRoot .zt th{text-align:left;font-weight:600;color:#52606d;border-bottom:1px solid #dde5ee;padding:3px 4px}#zbRoot .zt td{padding:2px 4px;border-bottom:1px solid #f0f3f7}#zbRoot .zt td.n{text-align:right;white-space:nowrap}#zbRoot .zt .zsum td{font-weight:700}
#zbRoot .zm input[type=text]{width:100%;padding:2px 4px}
#zbRoot .zbFoot{display:flex;gap:10px;padding:4px 12px;background:#fff;border-top:1px solid var(--line,#dde5ee);font-size:11.5px;color:#52606d}
#dlgB .zlib{max-height:56vh;overflow:auto}#dlgB .zlp{margin-bottom:10px}#dlgB .zls{margin:6px 0 2px}#dlgB .zli{display:flex;flex-direction:column;padding-left:20px}#dlgB .zli label{font-size:12px;line-height:1.5}#dlgB .zcap{font-size:11.5px;color:#52514e;margin:5px 0 1px;font-style:italic}#dlgB .zcap2{font-style:normal;font-weight:700;color:#1f3864}#zbRoot .zpara td{font-weight:400;font-size:12px;color:#33414f}#zbRoot .zrule{background:#f4f7fb;border-left:3px solid #8fb3e0;padding:5px 8px;margin:4px 0 8px}#dlgB .zsub{display:flex;flex-wrap:wrap;gap:2px 12px;padding:0 0 4px 22px}#dlgB .zsub label{font-size:11.5px}#dlgB .zsub .zmut{font-size:11px}#dlgB .zmut{color:#7b8794}
#dlgB table.zt{border-collapse:collapse;width:100%}#dlgB .zt th,#dlgB .zt td{padding:3px 5px;border-bottom:1px solid #eef1f5;text-align:left}#dlgB .zw{color:#b45309}
#dlgB .zmut{color:#7b8794;font-size:11.5px}#dlgB .mstw .zt td{vertical-align:top}#dlgB .mstw select{font-size:12px}
#dlgB ul.zchk{max-height:60vh;overflow:auto;padding-left:18px}#dlgB ul.zchk li{margin:3px 0}#dlgB ul.zchk li.warn{color:#8a5a00}#dlgB ul.zchk li.info{color:#33475b}`;
  document.head.appendChild(st);
}
