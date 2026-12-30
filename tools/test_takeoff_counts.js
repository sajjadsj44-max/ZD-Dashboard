#!/usr/bin/env node
/* Browser tests for the counts of PDF Takeoff: every route puts its marks in one way (nothing is counted twice, whichever route comes
   first, in any floor's copy), tags on layers that are switched off are not counted and said, the doors of a plan with no door tags come
from the openings in its walls, Find similar finds a symbol at any angle, a DWG's own blocks are counted by their mark, the sheets are
   listed before a count over several, and the schedule is compared with the plans every mark both ways.

     python -m http.server 8765 --bind 127.0.0.1        # from the repo root
     TK_LIBS=/path/with/node_modules node tools/test_takeoff_counts.js

   TK_LIBS as for test_takeoff_cad.js. The drawings are written here, every number in them known by hand:
   counts.dxf (inches): a 100' x 25' plan with 8" outer walls and 4" cross walls. Doorways in the cross walls 3'-6" x 3, 3'-0" x 2, 2'-6" x 4,
     one 5'-0" passage; no door tag that is seen: D9 is written 3 times on a layer that is off. Windows W1 x 3 and W2 x 2 are tagged on a layer
     that is on, W1 once more on the layer that is off. V1 x 2.
   turned.pdf: a door swing drawn at 0, 15, 30, 34.5 (the way a slanted wing runs), 45, 90, 105 and 214.5 degrees, mirrored at 60, and light points.
   blocks.dxf: blocks named D21 x 2 with no text; DOORBLK x 3 whose attribute MARK says D22; one block D21 with the tag D23 written beside it.
   set.pdf: A-101 GROUND FLOOR PLAN in revisions R1 and R2, A-102 FIRST FLOOR PLAN, A-111 GROUND FLOOR CEILING PLAN, A-301 SECTION A-A, A-401
     ENLARGED TOILET PLAN, A-501 DOOR SCHEDULE whose planted errors are: D2 one too many, D3 written twice, D5 on no plan, D6 without a size;
     D7 is on a plan and not in it. */
const path = require("path"), fs = require("fs");
let pw; try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/", LIBS = process.env.TK_LIBS || "";
let passes = 0, fails = 0; const ok = (c, m) => { if (c) { passes++; console.log("  ✓ " + m); } else { fails++; console.log("  ✗ " + m); } };

/* ------------------------------------------------------------------ the AutoCAD plan */
const DOORS = {3.5: 3, 3: 2, 2.5: 4, 5: 1};
function dxf(){
  const o = [], p = (...a) => { for (let i = 0; i < a.length; i += 2) o.push(String(a[i]), String(a[i + 1])); };
  const line = (l, x0, y0, x1, y1) => p(0, "LINE", 8, l, 10, x0, 20, y0, 30, 0, 11, x1, 21, y1, 31, 0), text = (l, x, y, h, s) => p(0, "TEXT", 8, l, 10, x, 20, y, 30, 0, 40, h, 1, s);
  p(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1027", 9, "$INSUNITS", 70, 1, 0, "ENDSEC", 0, "SECTION", 2, "TABLES");
  const LY = [["0", 7], ["WALL", 7], ["TAGS", 3], ["TAGS-OLD", -3], ["TEXT", 7]]; p(0, "TABLE", 2, "LAYER", 70, LY.length); LY.forEach(([l, c]) => p(0, "LAYER", 2, l, 70, 0, 62, c, 6, "CONTINUOUS")); p(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "BLOCKS", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES");
  const W = 1200, H = 300, box = (a, b, c, d) => { line("WALL", a, b, c, b); line("WALL", c, b, c, d); line("WALL", c, d, a, d); line("WALL", a, d, a, b); };
  box(-8, -8, W + 8, H + 8);
  const X = [120, 240, 360, 480, 600, 720, 840, 960, 1080, 1140], WD = [42, 42, 42, 36, 36, 30, 30, 30, 30, 60];   // the cross walls and their doorways (inches)
  let x = 0; X.forEach(c => { line("WALL", x, 0, c, 0); line("WALL", x, H, c, H); x = c + 4; }); line("WALL", x, 0, W, 0); line("WALL", x, H, W, H); line("WALL", 0, 0, 0, H); line("WALL", W, 0, W, H);
  X.forEach((c, i) => { const y0 = 100, y1 = y0 + WD[i]; [c, c + 4].forEach(q => { line("WALL", q, 0, q, y0); line("WALL", q, y1, q, H); }); line("WALL", c, y0, c + 4, y0); line("WALL", c, y1, c + 4, y1); });
  X.forEach((c, i) => { if (i < 9) { text("TEXT", c - 90, 200, 8, "ROOM " + (i + 1)); } });
  [60, 420, 780].forEach(q => text("TAGS", q, 270, 8, "W1")); [180, 540].forEach(q => text("TAGS", q, 270, 8, "W2")); [300, 660].forEach(q => text("TAGS", q, 270, 8, "V1"));
  [130, 250, 370].forEach(q => text("TAGS-OLD", q, 120, 6, "D9")); text("TAGS-OLD", 900, 270, 6, "W1"); text("TEXT", 500, -60, 14, "FIRST FLOOR PLAN");
  p(0, "ENDSEC", 0, "EOF"); return o.join("\n") + "\n";
}
function dxfBlocks(){
  const o = [], p = (...a) => { for (let i = 0; i < a.length; i += 2) o.push(String(a[i]), String(a[i + 1])); }; let H = 512; const hx = () => (++H).toString(16);
  const line = (l, x0, y0, x1, y1) => p(0, "LINE", 8, l, 10, x0, 20, y0, 30, 0, 11, x1, 21, y1, 31, 0), text = (l, x, y, h, s) => p(0, "TEXT", 8, l, 10, x, 20, y, 30, 0, 40, h, 1, s);
  p(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1027", 9, "$INSUNITS", 70, 1, 0, "ENDSEC", 0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LAYER", 70, 2); ["0", "DOOR"].forEach(l => p(0, "LAYER", 2, l, 70, 0, 62, 7, 6, "CONTINUOUS")); p(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "BLOCKS");
  ["D21", "DOORBLK"].forEach(n => { p(0, "BLOCK", 5, hx(), 100, "AcDbEntity", 8, "0", 100, "AcDbBlockBegin", 2, n, 70, n === "DOORBLK" ? 2 : 0, 10, 0, 20, 0, 30, 0, 3, n, 1, ""); line("0", 0, 0, 0, 36); p(0, "ARC", 8, "0", 10, 0, 20, 0, 30, 0, 40, 36, 50, 0, 51, 90); p(0, "ENDBLK", 5, hx(), 100, "AcDbEntity", 8, "0", 100, "AcDbBlockEnd"); });
  p(0, "ENDSEC", 0, "SECTION", 2, "ENTITIES"); [[0, 0], [1200, 0], [1200, 600], [0, 600]].forEach((q, i, A) => line("0", q[0], q[1], ...A[(i + 1) % 4]));
  [[100, 100], [300, 100], [500, 100]].forEach(([x, y]) => p(0, "INSERT", 8, "DOOR", 2, "D21", 10, x, 20, y, 30, 0)); text("0", 506, 140, 6, "D23");
  [[100, 400], [300, 400], [500, 400]].forEach(([x, y]) => { p(0, "INSERT", 5, hx(), 8, "DOOR", 66, 1, 2, "DOORBLK", 10, x, 20, y, 30, 0); p(0, "ATTRIB", 5, hx(), 8, "DOOR", 10, x + 6, 20, y + 6, 30, 0, 40, 6, 1, "D22", 2, "MARK", 70, 0); p(0, "SEQEND", 5, hx(), 8, "DOOR"); });
  text("0", 400, -60, 14, "GROUND FLOOR PLAN"); p(0, "ENDSEC", 0, "EOF"); return o.join("\n") + "\n";
}
/* ------------------------------------------------------------------ a set of sheets */
const SET = [["A-101", "GROUND FLOOR PLAN", "R1", {D1: 2, D2: 3, D3: 1}], ["A-101", "GROUND FLOOR PLAN", "R2", {D1: 2, D2: 4, D3: 1}], ["A-102", "FIRST FLOOR PLAN", "R0", {D1: 1, D2: 3, D3: 2, D7: 1}], ["A-111", "GROUND FLOOR CEILING PLAN", "R0", {D1: 2, D2: 4}], ["A-301", "SECTION A-A", "R0", {D1: 1, D2: 2}], ["A-401", "ENLARGED TOILET PLAN", "R0", {D3: 1}], ["A-501", "DOOR SCHEDULE", "R0", {}]];
function pdfOf(pages){
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", null, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"], kids = []; pages.forEach(cs => { const n = objs.length + 1; kids.push(n + " 0 R"); objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Contents ${n + 1} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`, `<< /Length ${Buffer.byteLength(cs, "latin1")} >>\nstream\n${cs}\nendstream`); }); objs[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages.length} >>`;
  let out = "%PDF-1.4\n"; const offs = []; objs.forEach((q, i) => { offs.push(Buffer.byteLength(out, "latin1")); out += `${i + 1} 0 obj\n${q}\nendobj\n`; }); const x = Buffer.byteLength(out, "latin1");
  return Buffer.from(out + `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(q => String(q).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`, "latin1");
}
function setPdf(){
  return pdfOf(SET.map(([no, title, rev, tags], pi) => { const L = ["0.6 w", "40 60 m 600 60 l 600 560 l 40 560 l h S"], txt = (x, y, s, z) => L.push(`BT /F1 ${z || 7} Tf ${x} ${y} Td (${s.replace(/([()])/g, "\\$1")}) Tj ET`);
    let i = 0; Object.entries(tags).forEach(([k, n]) => { for (let j = 0; j < n; j++, i++) txt(90 + (i % 5) * 95 + pi, 480 - Math.floor(i / 5) * 90, k); });
    if (no === "A-501") { txt(80, 500, "DOOR SCHEDULE", 10); [["MARK", "HEIGHT", "WIDTH", "THK", "QTY"], ["D1", "7'-0\"", "3'-6\"", "1 1/2\"", "3"], ["D2", "7'-0\"", "3'-0\"", "1 1/2\"", "8"], ["D3", "7'-0\"", "2'-6\"", "1 1/2\"", "3"], ["D3", "7'-0\"", "2'-9\"", "1 1/2\"", "3"], ["D5", "7'-0\"", "4'-0\"", "1 1/2\"", "2"], ["D6", "", "", "", ""]].forEach((r, j) => r.forEach((q, n) => { if (q) txt(80 + n * 70, 470 - 16 * j, q); })); }
    txt(640, 560, "PROJECT: TEST"); txt(640, 330, "DRAWING TITLE:"); txt(640, 316, title, 9); txt(640, 200, "DRAWN BY: QS"); txt(640, 120, "REV: " + rev); txt(640, 80, "SHEET NO: " + no, 9); return L.join("\n"); }));
}
/* ------------------------------------------------------------------ the turned symbols (PDF points, y up) */
const TURN = [[0, 0], [15, 0], [30, 0], [34.5, 0], [45, 0], [90, 0], [105, 0], [214.5, 0], [60, 1]], PW = 842, PH = 595, SPOT = i => [110 + (i % 5) * 130, 430 - Math.floor(i / 5) * 130];
function pdf(){
  const f = v => v.toFixed(3), L = ["1 w"], txt = (x, y, s, z) => L.push(`BT /F1 ${z || 8} Tf ${x} ${y} Td (${s}) Tj ET`), a0 = 34.5 * Math.PI / 180;
  for (let i = 0; i < 6; i++) L.push(`${f(380 + 20 * i)} 250 m ${f(380 + 20 * i + 300 * Math.cos(a0))} ${f(250 - 300 * Math.sin(a0))} l S`);   // the slanted wing
  TURN.forEach(([deg, mir], i) => { const [cx, cy] = SPOT(i), t = -deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), P = (u, v) => { u -= 13; v -= 13; if (mir) u = -u; return f(cx + u * c - v * s) + " " + f(cy + u * s + v * c); }, k = 0.5523 * 26;
    L.push(`${P(0, 0)} m ${P(0, 26)} l S`, `${P(0, 26)} m ${P(k, 26)} ${P(26, k)} ${P(26, 0)} c S`, `${P(0, 0)} m ${P(-3, 0)} l ${P(-3, -4)} l ${P(0, -4)} l h S`); });
  [[700, 500], [700, 440], [700, 380]].forEach(([x, y]) => { L.push(`${x - 12} ${y} m ${x + 12} ${y} l S`, `${x} ${y - 12} m ${x} ${y + 12} l S`, `${x - 9} ${y - 9} 18 18 re S`); });
  txt(60, 560, "SCALE 1/8\" = 1'-0\"", 8); const cs = L.join("\n"), objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [4 0 R] /Count 1 >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Contents 5 0 R /Resources << /Font << /F1 3 0 R >> >> >>`, `<< /Length ${Buffer.byteLength(cs, "latin1")} >>\nstream\n${cs}\nendstream`];
  let out = "%PDF-1.4\n"; const offs = []; objs.forEach((q, i) => { offs.push(Buffer.byteLength(out, "latin1")); out += `${i + 1} 0 obj\n${q}\nendobj\n`; }); const x = Buffer.byteLength(out, "latin1");
  return Buffer.from(out + `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(q => String(q).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`, "latin1");
}

(async () => {
  if (!LIBS || !fs.existsSync(path.join(LIBS, "pdfjs-dist/build/pdf.min.mjs"))) { console.log("TK_LIBS must hold pdfjs-dist, exceljs and @mlightcad — see tools/test_takeoff_cad.js"); process.exit(2); }
  const browser = await pw.chromium.launch(), ctx = await browser.newContext({viewport: {width: 1440, height: 900}}); await require("./zd_unlock")(ctx);
  await ctx.route(/cdn\.jsdelivr\.net/, r => { const u = r.request().url(), js = "text/javascript", g = (q, c) => r.fulfill({path: path.join(LIBS, q), contentType: c || js, headers: {"Access-Control-Allow-Origin": "*"}});
    if (/pdf\.worker\.min\.mjs/.test(u)) return g("pdfjs-dist/build/pdf.worker.min.mjs"); if (/pdf\.min\.mjs/.test(u)) return g("pdfjs-dist/build/pdf.min.mjs"); if (/exceljs/.test(u)) return g("exceljs/dist/exceljs.min.js"); if (/pdf-lib.*esm/.test(u)) return g("pdf-lib/dist/pdf-lib.esm.min.js"); if (/pdf-lib/.test(u)) return g("pdf-lib/dist/pdf-lib.min.js");
    let m = /@mlightcad\/libredwg-web@[^/]+\/(.+)$/.exec(u); if (m) return g("@mlightcad/libredwg-web/" + m[1], /\.wasm$/.test(m[1]) ? "application/wasm" : js); m = /@mlightcad\/dxf-json@[^/]+\/(.+)$/.exec(u); if (m) return g("@mlightcad/dxf-json/" + m[1]); return r.abort(); });
  const page = await ctx.newPage(), errors = []; page.on("pageerror", e => errors.push(String(e))); page.on("console", m => { if (m.type() === "error" && !/favicon|Permissions policy/.test(m.text())) errors.push("console: " + m.text()); });
  const T = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms || 150);
  const nos = () => T(() => { const Z = zdTakeoff, o = {}; Z.P.proj.conds.filter(c => c.type === "count").forEach(c => { o[c.name] = Z.P.proj.items.filter(i => i.cond === c.id && i.kind === "shape").reduce((a, i) => a + i.pts.length, 0); }); return o; });
  const said = () => T(() => document.getElementById("aiLog").innerText);
  const total = o => Object.values(o).reduce((a, b) => a + b, 0), same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
  const open = async (name, type, buffer, p) => { await page.setInputFiles("#fileIn", {name, mimeType: type, buffer}); await page.waitForFunction(n => { const Z = zdTakeoff, F = Z.P.proj && Z.P.proj.files.find(x => x.name === n); return F && Z.S.fileId === F.id && Z.S.page && Z.S.geo[Z.S.key]; }, name, {timeout: 30000}).catch(async e => { console.log("not opened: " + await T(() => [...document.querySelectorAll("#toast,.toast,#busy,#dlg")].map(q => q.textContent.trim().slice(0, 300)).join(" | "))); throw e; }); await wait(500); };
  await page.goto(URL, {waitUntil: "load"}); await wait(500);
  await page.click("#bNewProj"); await page.fill("#dlgName", "Counts test"); await page.click("#dlgOk"); await wait(400);
  await open("counts.dxf", "application/dxf", Buffer.from(dxf()));

  console.log("Text on a layer that is switched off");
  const V = await T(() => { const Z = zdTakeoff, S = Z.S; return {all: S.texts[S.key].filter(t => /^(D9|W1)$/.test(t.s)).length, seen: Z.seenTexts(S.key).filter(t => /^(D9|W1)$/.test(t.s)).length, same: Z.seenTexts(S.key) === Z.seenTexts(S.key), shut: Z.shutTags(S.key).map(h => h.k + "@" + h.lay).sort()}; });
  ok(V.all === 7 && V.seen === 3 && V.same, `7 D9 / W1 texts in the drawing, 3 of them seen (${V.all}, ${V.seen})`); ok(V.shut.join() === "D9@TAGS-OLD,D9@TAGS-OLD,D9@TAGS-OLD,W1@TAGS-OLD", "the four on the layer that is off are known, with their layer");
  await T(() => zdTakeoff.agentCount("windows", "page")); let N = await nos(), say = await said();
  ok(N.W1 === 3 && N.W2 === 2 && total(N) === 5, `count windows: W1 3, W2 2 (${JSON.stringify(N)})`); ok(/1 left out/.test(say) && /layers switched off/.test(say), "the W1 on the layer that is off is left out and said");
  await T(() => { const b = [...document.querySelectorAll("#aiLog [data-agz]")].pop(); b.click(); }); await wait(200); N = await nos(); ok(N.W1 === 4, "…and Count them too counts it (" + N.W1 + ")");
  await T(() => document.getElementById("bUndo").click()); await wait(150); N = await nos(); ok(N.W1 === 3, "one undo takes it out again");
  await T(() => { const Z = zdTakeoff, S = Z.S, cfg = S.ocgs[S.fileId], id = Object.entries(cfg.getGroups()).find(([, g]) => g.name === "TAGS-OLD")[0]; window.__off = id; cfg.setVisibility(id, true); }); const on = await T(() => zdTakeoff.seenTexts(zdTakeoff.S.key).filter(t => /^(D9|W1)$/.test(t.s)).length); ok(on === 7, "switch the layer on and its tags are read (" + on + ")"); await T(() => { const S = zdTakeoff.S; S.ocgs[S.fileId].setVisibility(window.__off, false); });

  console.log("One way into a count: no route counts a place twice");
  const n0 = await nos();
  await T(() => zdTakeoff.agentCount("windows", "page")); ok(same(await nos(), n0), "the tag count again: the same Nos");
  const hand = await T(() => { const Z = zdTakeoff, S = Z.S, c = Z.P.proj.conds.find(x => x.name === "W1"), p = Z.P.proj.items.find(i => i.cond === c.id).pts[0]; Z.condUse(c.id); Z.addCount(p.slice()); return Z.P.proj.items.filter(i => i.cond === c.id).reduce((a, i) => a + i.pts.length, 0); }); ok(hand === 3, "a click on a mark that is there adds nothing (" + hand + ")");
  const w = await T(() => { const Z = zdTakeoff, S = Z.S, H = Z.seenTexts(S.key).filter(t => t.s === "W1").map(t => ({f: Z.P.proj.files[0], i: 1, t})); return H.length; }); ok(w === 3, "three W1 words are on the plan");
  const word = async (t, zones) => { await T(([t, zones]) => { const Z = zdTakeoff, S = Z.S, see = new Set(Z.seenTexts(S.key)), F = Z.P.proj.files[0]; window.__p = Z.countTextHits(t, S.texts[S.key].filter(q => q.s === t).map(q => ({f: F, i: 1, t: q, off: !see.has(q)})), {zones}); }, [t, zones]);
    await page.waitForFunction(() => document.getElementById("dlgBack").classList.contains("on"), null, {timeout: 10000}); const r = await T(() => ({lead: document.getElementById("ctLead").textContent, all: document.getElementById("dlgB").textContent})); await page.click("#dlgOk"); await wait(300); return r; };
  const wd = await word("W1", true); ok(/^3 markers/.test(wd.lead) && /layers switched off/.test(wd.all), "Find text › Count all on W1: three, the one on the layer that is off apart"); N = await nos(); ok(N.W1 === 3, "Find text › Count all on W1: nothing more (" + N.W1 + ")");
  // marks put by hand beside the tags, then the tags counted: each hand mark is that tag's
  const near = await T(() => { const Z = zdTakeoff, S = Z.S, k = S.cadSc[S.fileId].pages[0].ptPerFt, V = Z.seenTexts(S.key).filter(t => t.s === "V1").map(t => [t.x, t.y]), id = "Cv"; Z.mutate(() => { Z.P.proj.conds.push({id, name: "V1", type: "count", unit: "Nos", color: "#d03b3b", h: "", t: "", faces: 1, dedMin: 0}); }, "x"); Z.condUse(id); V.forEach(p => Z.addCount([p[0] + 2 * k, p[1] + 1.5 * k])); return Z.P.proj.items.filter(i => i.cond === id).reduce((a, i) => a + i.pts.length, 0); });
  await T(() => zdTakeoff.agentCount("V1", "page")); N = await nos(); ok(near === 2 && N.V1 === 2, "V1 marked by hand 2 ft from its tags, then counted by tag: still 2 (" + N.V1 + ")"); ok(/by a mark beside the tag/.test(await said()), "…and said");
  const cp = await T(() => { const Z = zdTakeoff, S = Z.S, P = Z.P.proj, c = P.conds.find(x => x.name === "W2"), it = P.items.find(i => i.cond === c.id), pts = it.pts.map(p => p.slice()); Z.mutate(() => { const d = JSON.parse(JSON.stringify(c)); d.id = "Cw2b"; d.src = c.id; P.conds.push(d); P.items.push({id: "Iw2b", cond: "Cw2b", file: S.fileId, page: S.pageNo, kind: "shape", shape: "pts", pts}); P.items = P.items.filter(i => i !== it); }, "a floor's own copy"); return {n: Z.cntNew(c, S.fileId, S.pageNo, pts).length, m: pts.length}; });
  await T(() => zdTakeoff.agentCount("W2", "page")); const w2 = await T(() => { const P = zdTakeoff.P.proj, ids = P.conds.filter(c => c.name === "W2" || c.src).map(c => c.id); return P.items.filter(i => ids.includes(i.cond)).reduce((a, i) => a + i.pts.length, 0); }); ok(cp.m === 2 && cp.n === 0 && w2 === 2, "W2 counted into one floor's copy of the condition: not counted again (" + w2 + ")");
  const pair = await T(() => { const Z = zdTakeoff, S = Z.S, P = Z.P.proj, k = S.cadSc[S.fileId].pages[0].ptPerFt, A = [[100, 700], [100 + 2 * k, 700], [100 + 4 * k, 700]], c = {id: "Cq", name: "D77", type: "count", unit: "Nos"}; Z.mutate(() => { P.conds.push(c); P.items.push({id: "Iq", cond: "Cq", file: S.fileId, page: 1, kind: "shape", shape: "pts", pts: [[100 + 1.8 * k, 700]]}); }, "x"); const r = {one: Z.cntNew(c, S.fileId, 1, A.map(p => p.slice())).length, near: Z.cntNew(c, S.fileId, 1, A.map(p => p.slice())).near, off: Z.cntNew(c, S.fileId, 1, A.map(p => p.slice()), {reach: false}).length, all: Z.cntNew(c, S.fileId, 1, [A[0]], {all: [A[0], [100 + 1.8 * k, 700]]}).length}; document.getElementById("bUndo").click(); return r; });
  ok(pair.one === 2 && pair.near === 1, "three doors 2 ft apart and one mark: the mark is one door's, two are left (" + pair.one + ")"); ok(pair.off === 3, "the reach off: only a mark on the place counts"); ok(pair.all === 1, "a mark that stands on another door is that door's");

  console.log("Doors by the openings in the walls");
  await T(() => { zdTakeoff.P.proj.openings = [["D2", 3.5], ["D2A", 3.5], ["D3", 3], ["D4", 2.5]].map(([mark, w], i) => ({id: "O" + i, mark, type: "door", w, h: 7})); });
  const d1 = await T(() => zdTakeoff.agentCount("doors", "page")); N = await nos(); say = await said();
  ok(N.D2 === 3 && N.D3 === 2 && N.D4 === 4 && !N.D9, `D2 3 (3'-6"), D3 2 (3'-0"), D4 4 (2'-6"), and no D9 (${JSON.stringify(N)})`); ok(d1.by === "openings in the walls" && d1.not_counted["5'-0\""] === 1, "the 5'-0\" passage is told to the agent as not counted"); ok(/D2 could also be D2A: the same width/.test(say), "two marks of one width: said"); ok(/1 not counted, of a width no door has: 5'-0"/.test(say), "the 5'-0\" opening is listed, not counted"); ok(/3 left out — .*layers switched off.*D9/s.test(say), "the D9 tags on the layer that is off are said");
  const ai = await T(() => { const P = zdTakeoff.P.proj, c = P.conds.find(x => x.name === "D2"); return P.items.filter(i => i.cond === c.id).every(i => i.ai); }); ok(ai, "they are marked AI until checked");
  const a1 = await nos(); await T(() => zdTakeoff.agentCount("doors", "page")); await T(() => zdTakeoff.agentDoorOpens()); ok(same(await nos(), a1), "counted three times: the same Nos");
  await T(() => [...document.querySelectorAll("#aiLog [data-doc]")].pop().click()); await wait(200); N = await nos(); ok(N["Openings, other widths"] === 1, "Count them too puts the passage in its own count"); await T(() => document.getElementById("bUndo").click()); await wait(100);
  await T(() => { const Z = zdTakeoff; const t = Z.P.proj; t.items = t.items.filter(i => !/^D\d/.test((t.conds.find(c => c.id === i.cond) || {}).name)); t.conds = t.conds.filter(c => !/^D\d/.test(c.name)); t.openings = []; });
  await T(() => zdTakeoff.agentCount("doors", "page")); N = await nos(); ok(N["Door 3'-6\""] === 3 && N["Door 3'-0\""] === 2 && N["Door 2'-6\""] === 4 && N["Door 5'-0\""] === 1, "with no door schedule each width is its own count (" + JSON.stringify(N) + ")");
  const u0 = await nos(); await T(() => document.getElementById("bUndo").click()); await wait(100); const u1 = await nos(); ok(!Object.keys(u1).some(k => /^Door /.test(k)) && total(u0) - total(u1) === 10, "one undo takes the whole count out");

  console.log("Find similar at any angle");
  await open("turned.pdf", "application/pdf", pdf());
  const wing = await T(() => zdTakeoff.wingDirs(zdTakeoff.S.geo[zdTakeoff.S.key])); ok(wing.length === 1 && Math.abs(wing[0] - 34.5) < 0.6 || wing.some(v => Math.abs(v - 55.5) < 0.6 || Math.abs(v - 34.5) < 0.6), "the slanted wing's direction is read from its lines (" + wing.map(v => v.toFixed(1)) + ")");
  await page.click("#bFit"); await wait(300);
  const scr = (x, y) => T(([x, y]) => { const S = zdTakeoff.S, r = document.getElementById("stage").getBoundingClientRect(); return [r.left + x * S.view.s + S.view.tx, r.top + (S.base.height - y) * S.view.s + S.view.ty]; }, [x, y]), click = async (x, y) => { const q = await scr(x, y); await page.mouse.move(q[0], q[1]); await wait(40); await page.mouse.down(); await page.mouse.up(); await wait(80); };
  await T(() => { const Z = zdTakeoff, id = "Cs"; Z.mutate(() => Z.P.proj.conds.push({id, name: "Swing", type: "count", unit: "Nos", color: "#d03b3b", h: "", t: "", faces: 1, dedMin: 0}), "x"); Z.condUse(id); });
  const find = async ang => { await T(() => zdTakeoff.setTool("vsearch")); await wait(80); const [cx, cy] = SPOT(0); await click(cx - 18, cy - 19); await click(cx + 15, cy + 15);
    await page.waitForFunction(() => /Find similar/.test(document.getElementById("dlgT").textContent) && document.getElementById("dlgBack").classList.contains("on"), null, {timeout: 20000}); await page.selectOption("#vsWhere", "page"); const was = await page.isChecked("#vsAng"); await page.check("#vsRot"); await page.check("#vsMir"); if (ang) await page.check("#vsAng"); else await page.uncheck("#vsAng"); const t0 = Date.now(); await page.click("#dlgOk");
    await page.waitForFunction(() => /Check the matches/.test(document.getElementById("dlgT").textContent), null, {timeout: 60000}); await wait(200); return {was, ms: Date.now() - t0, L: await T(() => [...document.querySelectorAll("#dlgB [data-rvm]")].map(x => x.closest("label").title))}; };
  const f0 = await find(false); ok(f0.was, "“any other angle” is ticked by itself on a plan with a slanted wing"); await page.click("#dlgCancel"); await wait(300);
  ok(f0.L.length === 2, "without it only the two square ones (0°, 90°) are found (" + f0.L.length + ")");
  const f1 = await find(true); ok(f1.L.length === TURN.length, `at any angle: all ${TURN.length}, and no light point (${f1.L.length}, ${f1.ms} ms)`); ok(f1.L.some(t => / turned 45°/.test(t)) && f1.L.some(t => /mirrored, turned 60°/.test(t)), "each match says how it is turned (" + [...new Set(f1.L.map(t => (/(mirrored, )?turned [\d.]+°/.exec(t) || [""])[0]).filter(Boolean))].join("; ") + ")");
  if (process.env.DBG) console.log(await T(() => [...document.querySelectorAll("#dlgB [data-rvm]")].map(x => x.closest("label").textContent.trim() + " " + x.closest("label").title)));
  await page.click("#dlgOk"); await wait(300); N = await nos(); ok(N.Swing === TURN.length, "they are counted (" + N.Swing + ")");
  const at = await T(() => { const P = zdTakeoff.P.proj, S = zdTakeoff.S; return P.items.filter(i => i.cond === "Cs").flatMap(i => i.pts.map(p => [p[0], S.base.height - p[1]])); }); ok(TURN.every((_, i) => at.some(p => Math.hypot(p[0] - SPOT(i)[0], p[1] - SPOT(i)[1]) < 9)), "each mark sits on its symbol");
  await T(() => { const Z = zdTakeoff; Z.mutate(() => Z.P.proj.conds.push({id: "Cs2", name: "WC", type: "count", unit: "Nos", color: "#2a78d6", h: "", t: "", faces: 1, dedMin: 0}), "x"); Z.condUse("Cs2"); });
  await find(true).then(async r => { const X = await T(() => ({x: [...document.querySelectorAll("#dlgB [data-rvx]")].map(x => ({t: x.closest("label").title, on: x.checked}))})); ok(!r.L.length && X.x.length === TURN.length && X.x.every(q => !q.on && /“Swing” already/.test(q.t)), "for another condition they are listed apart, unticked: in “Swing” already (" + X.x.length + ")"); await page.click("#dlgCancel"); });

  console.log("A DWG's own blocks");
  await open("blocks.dxf", "application/dxf", Buffer.from(dxfBlocks()));
  const bm = await T(() => { const Z = zdTakeoff, B = Z.blockMarks(Z.S.fileId), o = {}; B.forEach(b => { o[b.k + " " + b.by] = (o[b.k + " " + b.by] || 0) + 1; }); return o; }); ok(bm["D21 name"] === 3 && bm["D22 attribute"] === 3, "three blocks named D21, three with the attribute MARK D22 (" + JSON.stringify(bm) + ")");
  const n1 = await nos(); await T(() => zdTakeoff.agentCount("doors", "page")); N = await nos(); ok(N.D21 === 2 && N.D22 === 3 && N.D23 === 1, "counted: D21 2 (no text on them), D22 3 (once each, not their text again), D23 1 — the tag written beside a block named D21 is its mark (" + [N.D21, N.D22, N.D23] + ")");
  await T(() => zdTakeoff.agentCount("doors", "page")); ok(same(await nos(), N), "again: the same Nos");

  console.log("A set of sheets: which are counted, and the schedule both ways");
  await page.click("#bHome").catch(() => {}); await T(() => { const Z = zdTakeoff, P = Z.P.proj; P.items = []; P.conds = []; P.openings = []; });
  await open("set.pdf", "application/pdf", setPdf());
  const S1 = await T(async () => { const Z = zdTakeoff, F = Z.P.proj.files.find(f => f.name === "set.pdf"), L = []; for (let i = 1; i <= F.pages; i++) { const t = await Z.pageTags(F.id, i); L.push({f: F, i, n: Object.values(t.plan).reduce((a, p) => a + p.length, 0)}); } return (await Z.sheetsOf(L)).map(o => ({no: o.no, rev: o.rev, title: o.title, n: o.n, tick: o.tick, why: o.why})); });
  const w1 = i => S1[i].why; ok(S1.map(o => +o.tick).join("") === "0110000", "ticked: ground floor R2 and first floor only (" + S1.map(o => o.no + " " + o.rev + (o.tick ? " ✓" : "")).join(", ") + ")");
  ok(/older revision \(R1\): R2/.test(w1(0)) && /same floor as A-101/.test(w1(3)) && /section/.test(w1(4)) && /enlarged/.test(w1(5)), "each of the others with its reason (" + [0, 3, 4, 5, 6].map(i => S1[i].no + ": " + w1(i)).join(" | ") + ")");
  const kd = await T(() => ["KEY PLAN", "GROUND FLOOR PLAN KEY PLAN", "DOOR SCHEDULE", "FIRST FLOOR BEAM LAYOUT PLAN", "BUILDING SECTIONS", ""].map(t => zdTakeoff.sheetKindOf(t)[0])); ok(same(kd, ["", "plan", "schedule", "services", "section", ""]), "a small KEY PLAN in the title block unticks nothing (" + kd.join(", ") + ")");
  const pc = T(() => zdTakeoff.agentCount("doors", "pdf")); await page.waitForFunction(() => /Which sheets/.test(document.getElementById("dlgT").textContent) && document.getElementById("dlgBack").classList.contains("on"), null, {timeout: 20000});
  const dl = await T(() => ({n: document.querySelectorAll("#dlgB [data-shp]").length, on: document.querySelectorAll("#dlgB [data-shp]:checked").length, t: document.getElementById("dlgB").innerText})); ok(dl.n === 6 && dl.on === 2 && /1 more sheet has no such marks/.test(dl.t), "the sheets are listed before the count: 6, two ticked; the schedule sheet has no marks"); if (process.env.SHOT) await page.screenshot({path: process.env.SHOT + "_sheets.png"});
  await page.click("#dlgOk"); const pr = await pc; N = await nos(); ok(N.D1 === 3 && N.D2 === 7 && N.D3 === 3 && N.D7 === 1 && total(N) === 14, "counted on the two plans: D1 3, D2 7, D3 3, D7 1 (" + JSON.stringify(N) + ")");
  ok(pr.sheets_not_counted.length === 4 && /Not counted on 4 sheets/.test(await said()), "the sheets left out are said");
  const fk = (pr.schedule_check || []).map(q => q.mark + ": " + q.finding), f0k = fk.map(q => q.split(":")[0]).sort().join(); ok(f0k === "D2,D3,D5,D6,D6,D7", "the schedule both ways: exactly the planted errors (" + fk.join(" | ") + ")");
  ok(/8 Nos, 7 on/.test(fk.find(q => /^D2/.test(q)) || "") && /written 2 times.*2\.50.*2\.75|written 2 times.*2'-6.*2'-9/.test(fk.find(q => /^D3/.test(q)) || "") && /found on no plan/.test(fk.find(q => /^D5/.test(q)) || "") && /not in the schedule/.test(fk.find(q => /^D7/.test(q)) || ""), "each says what is wrong"); if (process.env.SHOT) { await wait(300); await page.screenshot({path: process.env.SHOT + "_check.png"}); }
  await T(() => { [...document.querySelectorAll("#aiLog [data-scg]")][0].click(); }); await page.waitForFunction(() => zdTakeoff.S.pageNo === 7, null, {timeout: 10000}).catch(() => {}); ok(await T(() => zdTakeoff.S.pageNo) === 7, "Show opens the schedule at its row");
  const sc = await T(async () => { const Z = zdTakeoff, F = Z.P.proj.files.find(f => f.name === "set.pdf"), t = await Z.pageTags(F.id, 7); return t.sched; }); ok(Math.abs(sc.D1.w - 3.5) < 0.01 && Math.abs(sc.D1.h - 7) < 0.01 && Math.abs(sc.D1.t - 0.125) < 0.001, "the schedule's height stands before its width: D1 is 3'-6\" wide, 7'-0\" high, 1 1/2\" thick");
  const ck = await T(() => zdTakeoff.agentCheck("all")).catch(() => null); if (ck) { const X = ck.findings.map(q => q.text).filter(t => /^D\d/.test(t)); ok(/D5.*found on no plan/.test(X.join("\n")) && /D7.*not in the schedule/.test(X.join("\n")) && /D3.*written 2 times/.test(X.join("\n")), "Check takeoff tells the same: " + X.join(" | ").slice(0, 400)); } else ok(false, "Check takeoff ran");
  const nB = await nos(), pc2 = T(() => zdTakeoff.agentCount("doors", "pdf")); await page.waitForFunction(() => /Which sheets/.test(document.getElementById("dlgT").textContent) && document.getElementById("dlgBack").classList.contains("on"), null, {timeout: 20000}); await page.click("#dlgCancel"); const cx = await pc2; ok(/cancelled/.test(cx.error || "") && same(await nos(), nB), "cancelled there: nothing counted");

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : "")); console.log(`\n${passes} passed, ${fails} failed`); await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
