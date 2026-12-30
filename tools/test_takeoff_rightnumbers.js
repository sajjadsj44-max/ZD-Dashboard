#!/usr/bin/env node
/* Browser tests for wrong results found on 30-Dec-2026, each with its hand figure (every one failed before its fix):
     calc    a typical floor × N in the house BOQ; cut-outs that overlap or stick out of their area; an opening taller than its wall or
             with no height; the Excel Summary's Bill qty
     agents  counting again on a page split by floors; "count all D1 and D2 doors"; walls typed twice; "every room except bath"; undoing a whole agent run
     again   walls, beams, slabs, block masonry and finishes run again: what a person checked, locked or corrected stays, with nothing drawn on top
     person  what a language model may not do by itself: check, delete checked work, change a condition in use, undo a person's change
     slabs   slab area typed twice after a void is checked; a beam's note is no opening; thickness in feet, inches and fractions; a doubtful scale
     beams   two depths of one width; the depth below the slab; tapering and curved beams, and what is not measured
     blocks  block masonry with a wide opening in each room, inside 12" walls, with a 6" wall, and on a second floor of another height
     review  the review list: largest first, accept / reject / ignore remembered, a wall of an odd thickness listed as "wall?", the part to review beside each total
     lintels one over every opening of the walls: length with its bearings, depth by the length, corrected in the list, run again
     wallpick  one click on either face of a wall: centre line, thickness, length, its doorway; Shift+click the walls joined to it
     concrete  a wall drawn through columns and RCC walls, solid, hatched or as an outline, is cut at them; a wall filled in its own way is not
     brick   brick or block: from the legend's words, by thickness, by the hatch of its swatch; else asked once and kept for the project
     price   the report and the legend price a wall by what its rate is per (its cft), as the bill does
     detail  a detail at another scale beside the plan: the walls, block masonry, beams and slab agents leave it out, and say so
     gap     a short break in the perimeter beam: no bay lost; a wider one is said
     doors   the same doors by type, by mark and by their swings: in the bill once; a checked count keeps its marks
     symbols Find similar and My symbols on symbols closer together than they are long
     old     two made-up projects saved by the version of that day (tools/takeoff_old_projects.json): the same totals when opened now
   python -m http.server 8765 --bind 127.0.0.1        (from the repo root)
   TK_LIBS=<dir with pdfjs-dist/, exceljs/, pdf-lib/> node tools/test_takeoff_rightnumbers.js [part …]      (TK_URL for another port) */
const path = require("path"), os = require("os"), fs = require("fs");
let pw; try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/", LIBS = process.env.TK_LIBS || "", want = process.argv.slice(2);
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log("  ✓ " + m); } else { fails++; console.log("  ✗ " + m); } };
const near = (a, b, t) => a != null && Math.abs(a - b) <= (t == null ? 0.0051 : t);
const PARTS = {};

/* a page of the app with a new project and a drawing in it */
async function open(browser, name, file){
  const ctx = await browser.newContext({viewport: {width: 1440, height: 900}, acceptDownloads: true}); await require("./zd_unlock")(ctx);
  await ctx.route(/cdn\.jsdelivr\.net/, r => {
    const u = r.request().url(), js = "text/javascript", g = (p, c) => r.fulfill({path: path.join(LIBS, p), contentType: c || js, headers: {"Access-Control-Allow-Origin": "*"}});
    if (/pdf\.worker\.min\.mjs/.test(u)) return g("pdfjs-dist/build/pdf.worker.min.mjs");
    if (/pdf\.min\.mjs/.test(u)) return g("pdfjs-dist/build/pdf.min.mjs");
    if (/exceljs/.test(u)) return g("exceljs/dist/exceljs.min.js");
    if (/pdf-lib.*esm/.test(u)) return g("pdf-lib/dist/pdf-lib.esm.min.js");
    if (/pdf-lib/.test(u)) return g("pdf-lib/dist/pdf-lib.min.js");
    let m = /@mlightcad\/libredwg-web@[^/]+\/(.+)$/.exec(u); if (m) return g("@mlightcad/libredwg-web/" + m[1], /\.wasm$/.test(m[1]) ? "application/wasm" : js);
    m = /@mlightcad\/dxf-json@[^/]+\/(.+)$/.exec(u); if (m) return g("@mlightcad/dxf-json/" + m[1]);
    return r.abort(); });
  await ctx.route(/ntfy\.sh|geojs|raw\.githubusercontent|anthropic\.com/, r => r.abort());
  const page = await ctx.newPage(), errors = []; page.on("pageerror", e => errors.push(String(e)));
  const T = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms || 150);
  await page.goto(URL, {waitUntil: "load"}); await page.waitForFunction(() => window.zdTakeoff, null, {timeout: 20000}); await wait(400);
  await T(() => localStorage.setItem("zdTakeoffUser", "Tester"));
  await page.click("#bNewProj"); await page.fill("#dlgName", name); await page.click("#dlgOk"); await wait(300);
  await page.setInputFiles("#fileIn", file);
  await page.waitForFunction(() => { const Z = zdTakeoff, web = [...document.querySelectorAll("#dlgBack.on #dlgF button")].find(x => x.textContent === "Read in the browser"); if (web) web.click(); return Z.S.page && Z.S.geo[Z.S.key]; }, null, {timeout: 45000});
  await wait(400); if (await T(() => document.getElementById("dlgBack").classList.contains("on"))) { await page.keyboard.press("Escape"); await wait(150); }
  /* what the parts share inside the page: a clean project on its first page at 10 pt = 1 ft, conditions and measurements by hand */
  await T(() => { const Z = zdTakeoff, P = Z.P.proj, f = Z.S.fileId; let n = 0;
    window.H = {k: 10,
      clean: () => { P.conds = []; P.items = []; P.floors = {}; delete P.zb; P.scales[Z.S.key] = {ptPerFt: 10, how: "calibrated", text: "test", verified: true}; },
      R: (x, y, w, h) => [[100 + x * 10, 100 + y * 10], [100 + (x + w) * 10, 100 + y * 10], [100 + (x + w) * 10, 100 + (y + h) * 10], [100 + x * 10, 100 + (y + h) * 10]],
      C: o => { const c = Object.assign({id: "C" + (++n), name: "c" + n, type: "area", unit: "Sft", color: "#2a78d6", sw: 2, h: "", t: "", faces: 1, dedMin: 0}, o); P.conds.push(c); return c; },
      I: (c, kind, pts, o) => { const it = Object.assign({id: "I" + (++n), cond: c.id, file: f, page: 1, kind, nos: 1, pts, label: ""}, o); P.items.push(it); return it; },
      net: c => Z.condTotals(c).net, msgs: () => Z.validate().map(x => x.lvl + ": " + x.msg)}; });
  return {page, T, wait, errors, ctx,
    dl: async (go, pre) => { const [d] = await Promise.all([page.waitForEvent("download", {timeout: 30000}), go()]); const f = path.join(os.tmpdir(), (pre || "tkrn_") + d.suggestedFilename()); await d.saveAs(f); return f; },
    close: async () => { ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.join(" | ").slice(0, 300) : "")); await ctx.close(); }};
}
/* a worked-out copy of a saved sheet's formulas — +, −, ×, ÷, PRODUCT, SUM, SUBTOTAL, ROUND, IF(cell="",…) and cells — so a cell is checked by what Excel
   would make of it on a recalculation, not by the figure stored beside it */
function recalc(wb){
  const memo = new Map(), num = v => v == null || v === "" ? null : typeof v === "number" ? v : isFinite(+v) ? +v : null;
  const cell = (ws, a) => { const key = ws.name + "!" + a; if (memo.has(key)) return memo.get(key); memo.set(key, 0); const v = ws.getCell(a).value; const r = v && typeof v === "object" && v.formula != null ? ev(ws, String(v.formula)) : num(v); memo.set(key, r); return r; };
  const range = (ws, a, b) => { const p = s => { const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(s); return [m[1].split("").reduce((x, c) => x * 26 + c.charCodeAt(0) - 64, 0), +m[2]]; }, L = n => { let s = ""; while (n > 0) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; }, [c0, r0] = p(a), [c1, r1] = p(b), out = []; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) out.push([L(c) + r]); return out.map(x => x[0]); };
  function ev(ws, src){
    const t = src.match(/'[^']+'!|[A-Za-z][A-Za-z ]*!|\$?[A-Z]{1,3}\$?\d+|\d+\.?\d*(?:E[-+]?\d+)?|[A-Z]+(?=\()|""|[-+*/(),:=]/g) || []; let i = 0;
    const sheet = () => { if (t[i] && /!$/.test(t[i])) { const n = t[i++].slice(0, -1).replace(/^'|'$/g, ""); return wb.getWorksheet(n); } return ws; };
    const arg = out => { const at = i, w2 = sheet(); if (t[i] && /^\$?[A-Z]{1,3}\$?\d+$/.test(t[i]) && t[i + 1] === ":") { const a = t[i], b = t[i + 2]; i += 3; range(w2, a, b).forEach(x => out.push([w2, x])); return; } i = at; out.push(expr()); };
    const prim = () => { const a = t[i]; if (a === "(") { i++; const v = expr(); i++; return v; } if (a === "-") { i++; return -(prim() || 0); } if (a === "+") { i++; return prim(); }
      if (/^\d/.test(a)) { i++; return +a; }
      if (a === '""') { i++; return null; }
      if (a === "IF") { i += 2; const l = expr(); let c = l; if (t[i] === "=") { i++; c = l === expr(); } i++; const y = expr(); i++; const n = expr(); i++; return c ? y : n; }
      if (/^(PRODUCT|SUM|SUBTOTAL|ROUND)$/.test(a)) { i += 2; const A = []; while (t[i] !== ")") { if (t[i] === ",") { i++; continue; } arg(A); } i++; const V = A.map(x => Array.isArray(x) ? (a === "SUBTOTAL" && /^SUBTOTAL/.test(((x[0].getCell(x[1]).value || {}).formula) || "") ? null : cell(x[0], x[1].replace(/\$/g, ""))) : x);
        if (a === "ROUND") { const d = 10 ** (V[1] || 0); return Math.round(V[0] * d) / d; } const W = (a === "SUBTOTAL" ? V.slice(1) : V).filter(v => v != null); return a === "PRODUCT" ? W.reduce((x, v) => x * v, 1) : W.reduce((x, v) => x + v, 0); }
      const w2 = sheet(), c = t[i++]; return cell(w2, String(c).replace(/\$/g, "")); };
    const term = () => { let v = prim(); while (t[i] === "*" || t[i] === "/") { const o = t[i++], b = prim(); v = o === "*" ? (v || 0) * (b || 0) : (v || 0) / b; } return v; };
    const expr = () => { let v = term(); while (t[i] === "+" || t[i] === "-") { const o = t[i++], b = term(); v = o === "+" ? (v || 0) + (b || 0) : (v || 0) - (b || 0); } return v; };
    return expr();
  }
  return (name, a) => cell(wb.getWorksheet(name), a);
}
const colOf = (ws, row, head) => { let c = 0; ws.getRow(row).eachCell((x, n) => { if (String(x.value || "") === head) c = n; }); return c; };
const L1 = n => { let s = ""; while (n > 0) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; };

/* ------------------------------------------------------------------ calc */
PARTS.calc = async browser => {
  const {makePdf} = require("./takeoff_fixture.js"), A = await open(browser, "Right numbers", {name: "plan.pdf", mimeType: "application/pdf", buffer: makePdf()}), {page, T, wait} = A;
  const ExcelJS = require(path.join(LIBS, "exceljs"));
  console.log("cut-outs: only the part inside the area, each part once");
  const V = await T(() => { const out = {}, run = (nm, L, o) => { H.clean(); const c = H.C({name: "Floor"}); L.forEach(([k, x, y, w, h, q]) => H.I(c, k, H.R(x, y, w, h), q)); if (o) Object.assign(c, o); zdTakeoff.refresh(); const m = H.msgs().filter(s => !/BOQ code|No floor|rate not set/.test(s));
      out[nm] = {net: H.net(c), area: zdTakeoff.condQ(c, "sarea").v, rows: zdTakeoff.measLines(c, "q").reduce((a, r) => a + r.qty, 0), bill: zdTakeoff.billLines()[0].qty, panel: zdTakeoff.condTotalsList(c, zdTakeoff.P.proj.items).map(r => r.join(" ")).join(" | "), m, r: zdTakeoff.rowsOf(zdTakeoff.P.proj.items[1] || zdTakeoff.P.proj.items[0], 10).map(r => [r.nos, r.A, r.L, r.W, r.H, r.qty])}; };
    run("over", [["shape", 0, 0, 20, 20], ["ded", 2, 2, 4, 4], ["ded", 4, 2, 4, 4]]);
    run("part", [["shape", 0, 0, 20, 20], ["ded", 19, 2, 4, 4]]);
    run("out", [["shape", 0, 0, 20, 20], ["ded", 30, 2, 4, 4]]);
    run("twice", [["shape", 0, 0, 20, 20], ["ded", 2, 2, 4, 4], ["ded", 2, 2, 4, 4]]);
    run("clean", [["shape", 0, 0, 20, 20], ["ded", 2, 2, 4, 4], ["ded", 6, 2, 4, 4]]);
    run("edge", [["shape", 0, 0, 20, 20], ["ded", 16, 2, 4.002, 4]]);
    run("two", [["shape", 0, 0, 20, 20], ["shape", 20, 0, 20, 20], ["ded", 18, 2, 4, 4]]);
    run("cft", [["shape", 0, 0, 20, 20], ["ded", 2, 2, 4, 4], ["ded", 4, 2, 4, 4]], {unit: "cft", t: 0.5});
    run("small", [["shape", 0, 0, 20, 20], ["ded", 2, 2, 2, 2], ["ded", 3, 2, 4, 4]], {dedMin: 5});
    run("nos", [["shape", 0, 0, 20, 20, {nos: 5}], ["ded", 2, 2, 4, 4], ["ded", 4, 2, 4, 4, {nos: 5}]]);
    run("alone", [["ded", 2, 2, 4, 4]]);
    // a circle half out of the area, and one wholly inside (its own exact figure)
    H.clean(); const c = H.C({name: "Floor"}); H.I(c, "shape", H.R(0, 0, 20, 20)); const a = H.I(c, "ded", [[300, 200], [320, 200]], {shape: "circle"}); zdTakeoff.refresh(); const half = H.net(c); a.pts = [[200, 200], [220, 200]]; zdTakeoff.refresh(); out.circle = {half, whole: H.net(c)};
    return out; });
  ok(near(V.over.net, 376), "20 × 20 with voids 4 × 4 at (2,2) and (4,2): the 2 × 4 both cover is taken off once → 376 (" + V.over.net + ")");
  ok(near(V.part.net, 396), "a void at (19,2), three quarters outside: only its 1 × 4 inside → 396 (" + V.part.net + ")");
  ok(near(V.out.net, 400), "a void wholly outside takes nothing off → 400 (" + V.out.net + ")");
  ok(near(V.twice.net, 384), "the same void drawn twice → 384 (" + V.twice.net + ")");
  ok(near(V.two.net, 784), "a void across two touching areas is whole → 784 (" + V.two.net + ")");
  ok(near(V.clean.net, 368) && V.clean.r[0][1] == null && V.clean.r[0][2] === 4 && !V.clean.m.some(s => /outside|taken off/.test(s)), "two voids side by side, inside: as before, 368, L × W on their rows, no message (" + V.clean.net + ")");
  ok(near(V.edge.net, 383.992, 0.01) && !V.edge.m.some(s => /outside/.test(s)), "a void over the edge by a hair (0.002 ft) is left as drawn (" + V.edge.net + ")");
  ok(near(V.cft.net, 188), "the same in cft at T 0.5 → 188 (" + V.cft.net + ")");
  ok(near(V.small.net, 384), "a void under the threshold takes nothing off, and nothing from the void over it → 384 (" + V.small.net + ")");
  ok(near(V.nos.net, 5 * 400 - 5 * 16 - 8), "voids with other Nos: the part under the one × 5 is not taken off again → 1,912 (" + V.nos.net + ")");
  ok(near(V.alone.net, -16), "a deduction on a page with no area of its own is left as it is (" + V.alone.net + ")");
  ok(near(V.circle.half, 400 - Math.PI * 2, 0.02) && near(V.circle.whole, 400 - Math.PI * 4), "a round void half outside: half of it; wholly inside: exact (" + V.circle.half + ", " + V.circle.whole + ")");
  ["over", "part", "out"].forEach(k => ok([V[k].area, V[k].rows, V[k].bill].every(v => near(v, V[k].net)) && V[k].panel.includes("Area " + V[k].net.toFixed(3)), k + ": the bill, the area quantity, the BOQ's rows and the panel say the same (" + [V[k].area, V[k].rows, V[k].bill].join(", ") + ")"));
  ok(V.over.m.some(s => /8\.00 Sft.*taken off already/.test(s)), "the export check says what is taken off already: " + V.over.m.join(" / "));
  ok(V.part.m.some(s => /12\.00 Sft.*outside/.test(s)), "…and what lies outside: " + V.part.m.join(" / "));
  ok(V.out.m.some(s => /^ERROR.*outside every area/.test(s)), "…and a void outside every area, as an error: " + V.out.m.join(" / "));

  console.log("a cut-out takes the Nos of the area it is cut from");
  const cut = await T(() => { const Z = zdTakeoff; H.clean(); const c = H.C({name: "Room"}), d = H.C({name: "Other"}); H.I(c, "shape", H.R(0, 0, 10, 10), {nos: 5}); const it = H.I(d, "shape", H.R(3, 3, 4, 4)); Z.refresh(); Z.cutOutOf(it); return {net: H.net(c), nos: Z.P.proj.items.find(i => i.kind === "ded").nos}; });
  ok(cut.nos === 5 && near(cut.net, 420), "10 × 10 ft with Nos 5, a 4 × 4 cut out of it: 5 × 84 = 420 (" + cut.net + ")");

  console.log("openings: no taller than the wall, and none without a height");
  const O = await T(() => { const Z = zdTakeoff, out = {}, go = (nm, h) => { out[nm] = {}; [["cft", {unit: "cft"}], ["ft", {unit: "ft"}], ["sft", {unit: "Sft"}]].forEach(([u, o]) => { H.clean(); const c = H.C(Object.assign({name: "Wall " + u, type: "linear", h: 10, t: 0.75}, o)); H.I(c, "shape", [[100, 300], [300, 300]]); H.I(c, "open", [[150, 300], [180, 300]], h == null ? {} : {oh: h}); Z.refresh();
        const qt = u === "sft" ? "q" : "vol", ml = Z.measLines(c, qt).reduce((a, r) => a + r.qty, 0); out[nm][u] = {q: Z.condQ(c, qt).v, vol: Z.condQ(c, "vol").v, bill: Z.billLines()[0].qty, ml, m: H.msgs().filter(s => /height|taller/i.test(s))}; }); };
    go("tall", 12); go("none", null); go("door", 7);
    H.clean(); const c = H.C({name: "Skirting", type: "linear", unit: "ft"}); H.I(c, "shape", [[100, 300], [300, 300]]); H.I(c, "open", [[150, 300], [180, 300]]); Z.refresh(); out.len = {net: H.net(c), m: H.msgs().filter(s => /height|taller/i.test(s))};
    return out; });
  ok(near(O.tall.cft.q, 127.5) && near(O.tall.ft.q, 127.5) && near(O.tall.sft.q, 170), "a 3 × 12 opening in a 20 × 10 × 0.75 wall: 127.5 cft, 127.5 and 170 Sft (" + [O.tall.cft.q, O.tall.ft.q, O.tall.sft.q].join(", ") + ")");
  ok(near(O.none.cft.q, 150) && near(O.none.ft.q, 150) && near(O.none.sft.q, 200), "no height: nothing taken off, in any of them (" + [O.none.cft.q, O.none.ft.q, O.none.sft.q].join(", ") + ")");
  ok(["cft", "ft", "sft"].every(u => O.none[u].m.some(s => /^ERROR.*height missing/.test(s))), "…and an error in each: " + O.none.ft.m.join(" / "));
  ok(["cft", "ft", "sft"].every(u => O.tall[u].m.some(s => /^WARNING.*taller than the wall/.test(s))), "an opening taller than its wall is said: " + O.tall.cft.m.join(" / "));
  ok(near(O.door.cft.q, 134.25) && near(O.door.ft.q, 134.25) && near(O.door.sft.q, 179) && !O.door.ft.m.length, "a 3 × 7 door as before: 134.25, 134.25, 179 (" + [O.door.cft.q, O.door.ft.q, O.door.sft.q].join(", ") + ")");
  ok(["tall", "none", "door"].every(n => ["cft", "ft", "sft"].every(u => near(O[n][u].ml, O[n][u].q) && near(O[n][u].bill, O[n][u].q) && near(O[n][u].vol, u === "sft" ? O[n][u].q * 0.75 : O[n][u].q))), "the bill, the volume and the BOQ's rows agree in all nine");
  ok(near(O.len.net, 17) && !O.len.m.length, "a length billed in ft needs no opening height (" + O.len.net + ")");

  console.log("Excel: the Summary's Bill qty worked out again");
  const names = await T(() => { const Z = zdTakeoff; H.clean(); const W = (nm, o, slope) => { const c = H.C(Object.assign({name: nm, type: "linear", h: 10, t: 0.75}, o)); H.I(c, "shape", [[100, 300], [300, 300]], slope ? {pitch: slope} : {}); H.I(c, "open", [[150, 300], [180, 300]], {oh: 7}); return c; };
    const L = [W("Wall ft", {unit: "ft"}), W("Wall Sft", {unit: "Sft", faces: 2, bq: "vol"}), W("Wall cft", {unit: "cft", bq: "vol"}), W("Wall face", {unit: "ft", faces: 2, bq: "area"}), W("Wall 8in", {unit: "ft", t: 8 / 12}), W("Wall sloped", {unit: "ft", t: 0.5}, 0.5), W("No height", {unit: "ft"})];
    delete Z.P.proj.items[Z.P.proj.items.length - 1].oh;
    const s = H.C({name: "Slab", t: 0.5, bq: "vol"}); H.I(s, "shape", H.R(0, 40, 20, 10)); H.I(s, "ded", H.R(2, 42, 4, 4)); H.I(s, "ded", H.R(4, 42, 4, 4)); L.push(s); Z.refresh();
    return L.map(c => ({n: c.name, bill: Z.billQty(c).qty})); });
  const xf = await A.dl(() => T(() => { zdTakeoff.exportExcel(); })), wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(xf); const at = recalc(wb), sm = wb.getWorksheet("Summary"), ms = wb.getWorksheet("Measurement"), q = colOf(sm, 1, "Bill qty"), hand = {"Wall ft": 134.25, "Wall Sft": 134.25, "Wall cft": 134.25, "Wall face": 358, "Wall 8in": 119.333, "Wall sloped": 101.301, "No height": 150, Slab: 88};
  sm.eachRow((r, i) => { const nm = String(r.getCell(1).value || ""); if (i < 2 || hand[nm] == null) return; const c = r.getCell(q), v = at("Summary", L1(q) + i), st = c.value && typeof c.value === "object" ? c.value.result : c.value, b = names.find(x => x.n === nm).bill;
    ok(near(v, hand[nm]) && near(st, v, 1e-6) && near(b, hand[nm]), `${nm}: Bill qty ${v} on a recalculation = ${st} as saved = the bill's ${b} (by hand ${hand[nm]})`); hand[nm] = null; });
  ok(Object.values(hand).every(v => v == null), "all " + Object.keys(hand).length + " walls and the slab are on the Summary");
  { let bad = 0, n = 0; ms.eachRow((r, i) => r.eachCell((c, j) => { const v = c.value; if (!v || typeof v !== "object" || v.formula == null || typeof v.result !== "number") return; n++; if (!near(at("Measurement", L1(j) + i), v.result, 1e-6)) bad++; })); ok(n > 30 && !bad, "every formula of the Measurement sheet gives the figure saved with it (" + n + ", " + bad + " not)"); }

  console.log("the house BOQ: a typical floor counted once, × its floors");
  const B = await T(async () => { const Z = zdTakeoff, P = Z.P.proj, out = {}, pk = Z.S.key, M = await Z.boqMod();
    const run = (nm, fl, n, o) => { H.clean(); o = o || {}; P.floors[pk] = [Object.assign({id: "FL1", name: fl, r: null}, n > 1 ? {n} : {})]; P.flShare = [pk];
      const c = H.C({name: "Floor", asm: [{id: "A1", name: "Tiles", unit: "Sft", f: "Q*1.05", w: 0}, {id: "A2", name: "Boxes", unit: "Nos", f: "ceil(Q/100)", w: 0}]}), w = H.C({name: "Wall", type: "linear", unit: "ft", h: 10, t: 0.5}), d = H.C({name: "Lights", type: "count", unit: "Nos"});
      H.I(c, "shape", H.R(0, 0, 10, 10), {floor: fl}); H.I(c, "ded", H.R(2, 2, 2, 2), {floor: fl}); H.I(w, "shape", [[100, 400], [300, 400]], {floor: fl}); H.I(w, "open", [[150, 400], [180, 400]], {floor: fl, oh: 7}); H.I(d, "shape", [[110, 110], [120, 110], [130, 110]], {floor: fl});
      if (o.gf) H.I(c, "shape", H.R(30, 0, 5, 10), {floor: "Ground floor"});
      const it = (id, unit, links, x) => Object.assign({id, t: "item", no: id, desc: id, unit, links: links.map((l, i) => Object.assign({id: id + i}, l)), meas: [], steel: []}, x);
      P.zb = {rows: [it("area", "Sft", [{cond: c.id, qt: "q"}]), it("vol", "cft", [{cond: w.id, qt: "vol"}]), it("nos", "Nos", [{cond: d.id, qt: "q"}]), it("tiles", "Sft", [{cond: c.id, asm: "A1"}]), it("boxes", "Nos", [{cond: c.id, asm: "A2"}]), it("typed", "Sft", o.typed ? [{cond: c.id, qt: "q"}] : [], {meas: [{id: "m1", d: "Lobby", fl, nos: 1, l: 12, b: 8}]}), it("steel", "Ton", [], {steel: [{src: "vol", f: 4.5}]})], floors: o.floors || []}; Z.refresh();
      const K = M.model(Z.boqApi()), g = i => { const x = K.items.get(i); return {tot: x.tot, fls: x.fls.map(f => [f.fl, f.x, f.sum, f.lines.length]), iss: x.issues}; }, bl = Z.billLines(), q = (c2, a) => (bl.find(l => l.c === c2 && (a ? l.a && l.a.id === a : l.kind === "cond")) || {}).qty;
      out[nm] = {area: g("area"), vol: g("vol"), nos: g("nos"), tiles: g("tiles"), boxes: g("boxes"), typed: g("typed"), steel: g("steel"), sheet: H.net(c), bill: {area: q(c), vol: q(w), nos: q(d), tiles: q(c, "A1"), boxes: q(c, "A2")}, floors: P.zb.floors.map(f => [f.n, f.x])}; };
    run("range", "Typical 1st to 8th", 8); run("plain", "Typical floor", 8); run("gf", "Typical 1st to 8th", 8, {gf: true}); run("other", "Typical 1st to 8th", 5); run("name", "Typical 1st to 8th", 1);
    run("saved8", "Typical 1st to 8th", 8, {floors: [{n: "Typical 1st to 8th", as: "Typical 1st to 8th", x: 8, auto: true}]}); run("saved1", "Typical 1st to 8th", 8, {floors: [{n: "Typical 1st to 8th", as: "Typical 1st to 8th", x: 1}], typed: true});
    return out; });
  const same = (b, m) => ok(["area", "vol", "nos", "tiles", "boxes"].every(k => near(b[k].tot, b.bill[k])) && near(b.sheet, b.bill.area), m + ": every item = the bill (" + ["area", "vol", "nos", "tiles", "boxes"].map(k => +b[k].tot.toFixed(3)).join(", ") + ")");
  ok(near(B.range.area.tot, 768) && near(B.range.sheet, 768), "96 Sft on “Typical 1st to 8th” × 8 = 768 Sft in the BOQ, as on the sheet and the bill (" + B.range.area.tot + ")");
  ok(B.range.area.fls.length === 1 && B.range.area.fls[0][1] === 8 && near(B.range.area.fls[0][2], 96) && B.range.area.fls[0][3] === 2 && !B.range.area.iss.length, "…as one floor of 96 × 8, its area and its void each a row (" + JSON.stringify(B.range.area) + ")");
  same(B.range, "area, wall volume, count and two assembly lines on that floor");
  ok(near(B.plain.area.tot, 768) && B.plain.area.fls[0][3] === 2 && !B.plain.area.iss.length, "a folder named just “Typical floor” × 8: 768 too, its two rows kept (" + JSON.stringify(B.plain.area) + ")"); same(B.plain, "“Typical floor” × 8");
  same(B.gf, "with a ground floor beside it"); ok(near(B.gf.area.tot, 818), "…768 + 50 on the ground floor = 818 (" + B.gf.area.tot + ")");
  ok(near(B.other.area.tot, 480), "the folder's × 5 is used, not the 8 in its name → 480 (" + B.other.area.tot + ")"); same(B.other, "× 5");
  ok(near(B.name.area.tot, 768), "a folder not set to repeat still counts × 8 from its name in the BOQ, as before (" + B.name.area.tot + ")");
  ok(near(B.saved8.area.tot, 768) && near(B.saved8.typed.tot, 768), "a project saved with × 8: 768; a row typed on that floor × 8 (" + B.saved8.area.tot + ", " + B.saved8.typed.tot + ")");
  ok(near(B.saved1.area.tot, 768) && near(B.saved1.typed.tot, 768 + 96), "a project whose BOQ floor was set to × 1 by hand (against the double count) keeps its totals: 768, and 96 typed once (" + B.saved1.area.tot + ", " + B.saved1.typed.tot + ")");
  ["range", "plain", "saved1"].forEach(k => ok(near(B[k].steel.tot, B[k].bill.vol * 4.5 / 1000), k + ": the steel is the whole volume's (" + B[k].steel.tot + ")"));
  // its Excel, worked out again
  for (const typ of ["each", "one"]) { await T(async t => { const Z = zdTakeoff; Z.P.proj.zb.head = {typ: t, dec: 3, title: "T"}; Z.save(); }, typ);
    const f = await A.dl(() => T(async () => { (await zdTakeoff.boqMod()).exportExcel(zdTakeoff.boqApi()); })), w2 = new ExcelJS.Workbook(); await w2.xlsx.readFile(f); const v2 = recalc(w2), ws = w2.getWorksheet("Measurement"), tot = {};
    ws.eachRow((r, i) => { const m = /^TOTAL ITEM (\w+)/.exec(String(r.getCell(4).value || "")); if (m) tot[m[1]] = v2("Measurement", "K" + i); });
    ok(near(tot.area, 768) && near(tot.typed, 864) && near(tot.steel, B.saved1.steel.tot), "its Excel worked out again (typical floor: " + typ + "): " + JSON.stringify(tot)); }
  await A.close();
};

/* the agents on the apartment plan (tools/takeoff_apartment_fixture.js): D1 5, D2 2; 9" walls 140.75 ft; six rooms and two baths */
const APT = () => ({name: "apartment.pdf", mimeType: "application/pdf", buffer: require("./takeoff_apartment_fixture.js").pdf()});
const AH = () => { const Z = zdTakeoff, P = Z.P.proj;   // more helpers for the plan's page
  Object.assign(window.H, {wipe: () => { P.items = []; P.conds = []; P.floors = {}; P.flShare = []; P.aiRuns = []; Z.S.cond = null; Z.S.undo.length = 0; Z.refresh(); },
    nos: rx => P.items.reduce((a, i) => { const c = P.conds.find(x => x.id === i.cond); return a + (c && c.type === "count" && rx.test(c.name) ? i.pts.length : 0); }, 0),
    len: f => { const k = P.scales[Z.S.key].ptPerFt; return P.items.filter(i => i.kind === "shape" && f(i, P.conds.find(c => c.id === i.cond))).reduce((a, i) => a + i.pts.reduce((s, p, n) => n ? s + Math.hypot(p[0] - i.pts[n - 1][0], p[1] - i.pts[n - 1][1]) : 0, 0) / k, 0); },
    log: () => document.getElementById("aiLog").innerText,
    key: k => { document.activeElement && document.activeElement.blur(); document.body.dispatchEvent(new KeyboardEvent("keydown", {key: k, ctrlKey: true, bubbles: true, cancelable: true})); },   // Ctrl+Z / Ctrl+Y
    cmd: async t => {   // a command typed in the panel; its question "where?" answered with the whole page
      const n = setInterval(() => { const b = document.getElementById("dlgBack"); if (b.classList.contains("on") && /^Where/.test(document.getElementById("dlgT").innerText)) { const a = document.querySelector('input[name="arW"][value="all"]'); if (a) { a.checked = true; document.getElementById("dlgOk").click(); } } }, 30);
      try { return await Promise.race([Z.agentCmd(t), new Promise((_, no) => setTimeout(() => no(new Error("“" + t + "” is waiting on: " + document.getElementById("dlgT").innerText)), 25000))]); } finally { clearInterval(n); } }}); };
PARTS.agents = async browser => {
  const A = await open(browser, "Agents", APT()), {T, wait} = A; await T(AH);
  console.log("counting again on a page split into two floors");
  const D1 = await T(async () => { H.wipe(); await zdTakeoff.agentCount("D1", "page"); const P = zdTakeoff.P.proj; return {n: H.nos(/^D1/), pts: P.items[0].pts}; });
  ok(D1.n === 5, "D1 on the whole page: 5 (" + D1.n + ")");
  const fl = await T(async pts => { H.wipe(); const Z = zdTakeoff, P = Z.P.proj, xs = pts.map(p => p[0]).sort((a, b) => a - b), x = (xs[1] + xs[2]) / 2, out = [];
    P.floors[Z.S.key] = [{id: "FLa", name: "Ground floor", r: [0, 0, x, 1728]}, {id: "FLb", name: "First floor", r: [x, 0, 2592, 1728]}];
    for (let n = 0; n < 3; n++) { const r = await Z.agentCount("D1", "page"); out.push([H.nos(/^D1/), r.counts.D1]); }
    const conds = P.conds.filter(c => /^D1 — /.test(c.name)).map(c => c.name + " " + P.items.filter(i => i.cond === c.id).reduce((a, i) => a + i.pts.length, 0)).sort();
    const it = P.items.find(i => /^D1 — First/.test((P.conds.find(c => c.id === i.cond) || {}).name)); it.qa = "checked"; const n1 = it.pts.length; it.pts.pop(); await Z.agentCount("D1", "page"); return {out, conds, chk: [n1, it.pts.length, it.qa, H.nos(/^D1/)]}; }, D1.pts);
  ok(fl.out.every(x => x[0] === 5 && x[1] === 5), "counted three times on two floors: 5 every time, not 5, 10, 15 (" + fl.out.map(x => x[0]).join(", ") + ") — " + fl.conds.join(", "));
  ok(fl.chk[1] === fl.chk[0] - 1 && fl.chk[2] === "checked" && fl.chk[3] === 5, "a mark missing from a count you checked goes into one of its own, and the checked count stays as you left it (" + fl.chk.join(", ") + ")");
  console.log("the marks asked for");
  const two = await T(async () => { const Z = zdTakeoff, say = async t => { H.wipe(); await H.cmd(t); return [H.nos(/^D1$/), H.nos(/^D2$/), H.nos(/^D3$/), H.nos(/^W/)]; };
    return {a: await say("Count all D1 and D2 doors on this floor"), b: await say("count doors D1 and D3"), c: await say("count D1 and windows"), d: await say("count doors and windows"), e: await say("count D1 and D9 doors"), log: H.log()}; });
  ok(two.a.join() === "5,2,0,0", "“Count all D1 and D2 doors on this floor”: D1 5, D2 2, nothing else (" + two.a + ")");
  ok(two.b.join() === "5,0,1,0", "“count doors D1 and D3”: only those two (" + two.b + ")");
  ok(two.c.join() === "5,0,0,5", "“count D1 and windows”: D1 and the five W tags (" + two.c + ")");
  ok(two.d.join() === "5,2,1,5", "“count doors and windows”: every one, as before (" + two.d + ")");
  ok(two.e.join() === "5,0,0,0" && /D9[^\n]*0/.test(two.log) && /not written on this page/.test(two.log), "“count D1 and D9 doors”: D1 5, and it says D9 is not written on this page");
  console.log("walls typed twice");
  const w = await T(async () => { H.wipe(); const Z = zdTakeoff, P = Z.P.proj, out = []; for (let n = 0; n < 2; n++) { await H.cmd('walls 9" whole page'); out.push([P.conds.filter(c => c.type === "linear").length, +H.len((i, c) => c.type === "linear").toFixed(3)]); } return out; });
  ok(w.every(x => x[0] === 1 && near(x[1], 140.75, 0.05)), "walls 9\" whole page, twice: one condition of 140.75 ft (" + w.map(x => x.join(" × ")).join(" → ") + ")");
  console.log("every room except bath");
  const ex = await T(async () => { const Z = zdTakeoff, P = Z.P.proj, names = () => P.items.filter(i => i.kind === "shape").map(i => i.label).sort().join(", "), run = async t => { H.wipe(); await H.cmd(t); return names(); }, o = {};
    o.a = await run("measure every room except bath"); o.log = H.log(); o.b = await run("measure all rooms except bath"); o.c = await run("measure all rooms except bath, kitchen and store"); o.d = await run("measure every bedroom except bed room 2"); o.e = await run("measure all rooms except the blue ones"); o.log2 = H.log(); return o; });
  const six = "BED ROOM 1, BED ROOM 2, CORRIDOR, KITCHEN, LIVING, STORE";
  ok(ex.a === six && /Left out as you asked/.test(ex.log), "“measure every room except bath”: the six other rooms, and it says which it left out (" + ex.a + ")");
  ok(ex.b === six, "“measure all rooms except bath”: the same six (" + ex.b + ")");
  ok(ex.c === "BED ROOM 1, BED ROOM 2, CORRIDOR, LIVING", "“… except bath, kitchen and store”: four (" + ex.c + ")");
  ok(ex.d === "BED ROOM 1", "“every bedroom except bed room 2”: bed room 1 (" + ex.d + ")");
  ok(ex.e === "" && /do not know which rooms to leave out/.test(ex.log2), "“except the blue ones”: it asks, and measures nothing (" + ex.e + ")");
  console.log("undo the last AI measurement: the whole run");
  const un = await T(async () => { const Z = zdTakeoff, P = Z.P.proj, n = () => P.items.length, o = {};
    H.wipe(); await Z.agentMeasure(""); o.rooms = [n(), P.aiRuns.length]; await H.cmd("undo the last AI measurement"); o.rooms.push(n()); H.key("z"); o.rooms.push(Z.P.proj.items.length);
    H.wipe(); await H.cmd("measure all rooms, then count doors"); o.steps = [n()]; H.key("z"); o.steps.push(Z.P.proj.items.length); H.key("y"); Z.undoAgentRun(); o.steps.push(Z.P.proj.items.length); return o; });
  ok(un.rooms.join() === "8,1,0,8", "8 rooms are one run: undone 0 are left, Ctrl+Z brings the 8 back (" + un.rooms + ")");
  ok(un.steps[0] === 11 && un.steps[1] === 0 && un.steps[2] === 0, "“measure all rooms, then count doors”: one request, one Ctrl+Z, one run (" + un.steps + ")");
  const fu = await T(async () => { const Z = zdTakeoff, o = [], n = () => Z.P.proj.items.length; H.wipe(); await Z.fullTakeoff({scope: "page", rooms: true, walls: true, doors: true}); o.push(n()); Z.undoAgentRun(); o.push(n());
    H.wipe(); Z.wallsAgent({t: 0.375, page: true}); const a = n(); await H.cmd('walls 4.5" whole page'); const b = n(); Z.undoAgentRun(); o.push(a, b, n(), +H.len(() => true).toFixed(2)); Z.undoAgentRun(); o.push(n()); return o; });
  ok(fu[0] > 15 && fu[1] === 0, "a full takeoff is one run too (" + fu.slice(0, 2).join(" → ") + ")");
  ok(fu[2] === fu[3] && fu[4] === fu[2] && near(fu[5], 136.25, 0.05) && fu[6] === 0, "undoing a run that replaced an earlier one puts the earlier one back, and then that one goes (" + fu.slice(2).join(", ") + ")");
  await A.close();
};
/* DXF drawings written here, in inches */
const DL = (lay, x0, y0, x1, y1) => ["0", "LINE", "8", lay, "10", String(x0), "20", String(y0), "30", "0", "11", String(x1), "21", String(y1), "31", "0"];
const DT = (lay, x, y, h, s, rot) => ["0", "TEXT", "8", lay, "10", String(x), "20", String(y), "30", "0", "40", String(h), "1", s, "50", String(rot || 0)];
const DB = (lay, x0, y0, x1, y1) => [...DL(lay, x0, y0, x1, y0), ...DL(lay, x1, y0, x1, y1), ...DL(lay, x1, y1, x0, y1), ...DL(lay, x0, y1, x0, y0)];
const DXF = (name, ents) => ({name, mimeType: "application/dxf", buffer: Buffer.from(["0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1015", "9", "$INSUNITS", "70", "1", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES", ...ents, "0", "ENDSEC", "0", "EOF"].join("\n"), "utf8")});
/* a 40 × 30 ft slab on 12" perimeter beams with a cross beam and a void in one bay: gross 1,200, void 18.5 × 13.5 ft = 249.75, net 950.25 Sft */
const DA = (lay, x, y, r, a0, a1) => ["0", "ARC", "8", lay, "10", String(x), "20", String(y), "30", "0", "40", String(r), "50", String(a0), "51", String(a1)];
const SLAB = (extra, note) => [...DB("S-Beam", 0, 0, 480, 360), ...DB("S-Beam", 12, 12, 468, 348), ...DL("S-Beam", 234, 12, 234, 348), ...DL("S-Beam", 246, 12, 246, 348), ...DL("S-Beam", 246, 174, 468, 174), ...DL("S-Beam", 246, 186, 468, 186),
  ...DT("Text", 290, 260, 9, note || "VOID"), ...DT("Text", 120, -40, 12, "BEAMS FRAMING LAYOUT PLAN (FIRST FLOOR SLAB)"), ...(extra || DT("Text", 120, -70, 9, 'SLAB THICKNESS = 6"'))];
PARTS.again = async browser => {
  const A = await open(browser, "Again", APT()), {T} = A; await T(AH);
  /* what a person does to three of an agent's measurements, and how they are after the agent runs again */
  await T(() => { const Z = zdTakeoff, P = Z.P.proj;
    H.mine = (its, k) => { const [a, b, c] = its; a.qa = "checked"; a.qaBy = "Tester"; b.locked = true; const n = c.pts.length - 1, p = c.pts[n], q = c.pts[n - 1], L = Math.hypot(p[0] - q[0], p[1] - q[1]); c.pts[n] = [q[0] + (p[0] - q[0]) * (L - 2 * k) / L, q[1] + (p[1] - q[1]) * (L - 2 * k) / L]; H.was = [a, b, c].map(i => [i.id, JSON.stringify(i.pts), i.qa || ""]); };   // checked, locked, 2 ft shorter
    H.kept = () => H.was.every(([id, pts, qa]) => { const i = P.items.find(x => x.id === id); return i && JSON.stringify(i.pts) === pts && (i.qa || "") === qa; });
    H.k = P.scales[Z.S.key].ptPerFt; });
  console.log("walls");
  const w = await T(async () => { H.wipe(); const Z = zdTakeoff, P = Z.P.proj, L = () => +H.len(() => true).toFixed(3), S = () => P.items.filter(i => i.kind === "shape"); Z.wallsAgent({t: 0.375, page: true}); const n = S().length, l0 = L(); H.mine(S().filter(i => i.pts.length === 2), H.k); const r = Z.wallsAgent({t: 0.375, page: true}); await H.cmd('walls 4.5" whole page');
    return {n, l0, n2: S().length, l2: L(), kept: H.kept(), r, log: H.log(), dup: (await Z.qsChecks(Z.S.key)).filter(x => x.type === "duplicate").length}; });
  ok(w.kept && w.n2 === w.n, "a checked, a locked and a shortened run keep their id, points and status; " + w.n + " runs before and after (" + w.n2 + ")");
  ok(near(w.l2, w.l0 - 2, 0.02) && near(w.r.total_length_ft, w.l2, 0.01) && w.r.kept === 3, "no new run on top: " + w.l0 + " ft less the 2 ft taken off by hand = " + w.l2 + " ft, and the agent says so");
  ok(/kept as they are/.test(w.log), "it tells you 3 were kept");
  const wo = await T(() => { H.wipe(); const Z = zdTakeoff, P = Z.P.proj; Z.wallsAgent({t: 0.75, h: 10, page: true}); const O = () => P.items.filter(i => i.kind === "open"), n = O().length, o = O().find(i => !(+i.oh > 0)) || O()[0]; o.oh = 6.5; const v0 = Z.condTotals(P.conds[0]).net; Z.wallsAgent({t: 0.75, h: 10, page: true}); return {n, n2: O().length, oh: (P.items.find(i => i.id === o.id) || {}).oh, v0, v: Z.condTotals(P.conds[0]).net, conds: P.conds.length}; });
  ok(wo.n > 0 && wo.n2 === wo.n && wo.oh === 6.5 && near(wo.v, wo.v0) && wo.conds === 1, "an opening you gave its height keeps it, and is deducted once (" + JSON.stringify(wo) + ")");
  console.log("block masonry");
  const bl = await T(async () => { H.wipe(); const Z = zdTakeoff, P = Z.P.proj, o = {floor: 10, slab: 6, tags: {D1: {w: 3, h: 7, at: [Z.S.texts[Z.S.key].find(t => /^D1$/.test(String(t.s).trim()))].map(t => [t.x + (t.w || 0) / 2, t.y])}}, page: true}; Z.blockMasonryAgent(o);
    const S = () => P.items.filter(i => i.kind === "shape"), O = () => P.items.filter(i => i.kind === "open"), L = () => +H.len(() => true).toFixed(3), n = P.items.length, l0 = L(); H.mine(S().filter(i => i.pts.length === 2), H.k); const nO = O().length, d = O().find(i => /D1/.test(i.label)); if (d) d.ow = 4; const ded = P.conds.reduce((a, c) => a + Z.condTotals(c).ded, 0); const r = Z.blockMasonryAgent(o);
    return {n, n2: P.items.length, l0, l2: L(), kept: H.kept(), k: r.kept, nO, door: O().length === nO && O().some(i => i.id === d.id && i.ow === 4) && O().filter(i => /D1/.test(i.label)).length === 1, ded: +(P.conds.reduce((a, c) => a + Z.condTotals(c).ded, 0) - ded).toFixed(4)}; });
  ok(bl.kept && bl.n2 === bl.n && near(bl.l2, bl.l0 - 2, 0.02) && bl.door && bl.ded === 0 && bl.k === 4, "a checked, a locked and a shortened wall and a door you resized stay, nothing on top (" + JSON.stringify(bl) + ")");
  console.log("finishes");
  const f = await T(async () => { H.wipe(); const Z = zdTakeoff, P = Z.P.proj; await Z.agentMeasure("BED ROOM"); const o = {H: 10, DH: 7}; Z.finishesRun(o); const F = () => P.items.filter(i => i.finAuto), n = F().length, tot = () => +P.conds.filter(c => c.type === "linear").reduce((a, c) => a + Z.condTotals(c).net, 0).toFixed(3), q0 = tot(), s = F().find(i => i.kind === "shape"), d = F().find(i => i.kind === "open"); s.qa = "checked"; d.ow = +d.ow + 1; const q1 = tot(), r = Z.finishesRun(o);
    return {n, n2: F().length, q0, q1, q2: tot(), s: !!P.items.find(i => i.id === s.id && i.qa === "checked"), d: !!P.items.find(i => i.id === d.id), kept: r.kept}; });
  ok(f.n === f.n2 && f.s && f.d && f.q1 !== f.q0 && near(f.q2, f.q1) && f.kept === 2, "a checked wall finish and a door you widened stay; same rows, same total (" + JSON.stringify(f) + ")");
  await A.close();
  const B = await open(browser, "Again 2", DXF("slab.dxf", SLAB())); await B.T(AH);
  console.log("slabs");
  const s = await B.T(() => { const Z = zdTakeoff, P = Z.P.proj; H.wipe(); const a = Z.slabsAgent({page: true}); if (a.error) return a; const I = P.items, o = I.find(i => i.kind === "shape"), v = I.find(i => i.kind === "ded"); v.qa = "checked"; o.pts[0] = [o.pts[0][0] + 0.5, o.pts[0][1] + 0.5]; const n0 = Z.condTotals(P.conds[0]).net, b = Z.slabsAgent({page: true}); return {a: a.net_sft, n0, b: b.net_sft, net: Z.condTotals(P.conds[0]).net, n: P.items.length, kept: b.kept, conds: P.conds.length, ids: P.items.includes(o) || P.items.some(i => i.id === o.id), v: P.items.some(i => i.id === v.id && i.qa === "checked")}; });
  ok(!s.error && near(s.a, 950.25, 0.3), "a 40 × 30 ft slab less its 18.5 × 13.5 void: 950.25 Sft (" + (s.error || s.a) + ")");
  ok(s.n === 2 && s.conds === 1 && s.kept === 2 && s.ids && s.v && near(s.net, s.n0, 1e-6) && near(s.b, s.net, 0.05), "run again: the corrected outline and the checked void stay, nothing on top (" + JSON.stringify(s) + ")");
  console.log("beams");
  const b = await B.T(async () => { const Z = zdTakeoff, P = Z.P.proj; H.wipe(); const L = () => +H.len(() => true).toFixed(3); const a = await Z.beamsAgent({page: true}); if (a.error) return a; const n = P.items.length, l0 = L(), k = P.scales[Z.S.key].ptPerFt, it = P.items[1], p = it.pts[1], q = it.pts[0], D = Math.hypot(p[0] - q[0], p[1] - q[1]); P.items[0].qa = "checked"; it.pts[1] = [q[0] + (p[0] - q[0]) * (D - k) / D, q[1] + (p[1] - q[1]) * (D - k) / D]; const ids = [P.items[0].id, it.id], r = await Z.beamsAgent({page: true}); return {n, l0, n2: P.items.length, l2: L(), kept: r.kept, tot: r.total_length_ft, ids: ids.every(x => P.items.some(i => i.id === x))}; });
  ok(!b.error && b.n > 2 && b.n2 === b.n && b.ids && b.kept === 2 && near(b.l2, b.l0 - 1, 0.02) && near(b.tot, b.l2, 0.01), "a checked span and one shortened by 1 ft stay, nothing on top (" + JSON.stringify(b) + ")");
  await B.close();
};
PARTS.person = async browser => {
  const A = await open(browser, "Person", APT()), {T, wait, page} = A; await T(AH);
  const dlg = () => T(() => document.getElementById("dlgBack").classList.contains("on") ? document.querySelector("#dlgBack .dlg").innerText : ""), start = (name, input) => T(([n, i]) => { window.__r = null; zdTakeoff.aiRunTool({name: n, input: i}).then(r => { window.__r = r; }, e => { window.__r = {err: String(e)}; }); }, [name, input]), res = async () => { await page.waitForFunction(() => window.__r, null, {timeout: 20000}); return T(() => window.__r); };
  await T(() => { H.wipe(); const Z = zdTakeoff, f = Z.S.fileId, k = Z.P.proj.scales[Z.S.key].ptPerFt; const c = H.C({name: "Wall 9", type: "linear", unit: "cft", h: 10, t: 0.75}), a = H.C({name: "Floor"});
    H.I(c, "shape", [[100, 100], [100 + 100 * k, 100]], {id: "w1", qa: "checked", ai: true}); H.I(a, "shape", [[100, 200], [100 + 10 * k, 200], [100 + 10 * k, 200 + 10 * k], [100, 200 + 10 * k]], {id: "r1", ai: true, label: "ROOM A"}); H.I(a, "shape", [[600, 200], [600 + 10 * k, 200], [600 + 10 * k, 200 + 10 * k], [600, 200 + 10 * k]], {id: "r2", ai: true, label: "ROOM B", qa: "checked"}); Z.refresh(); });
  const net = () => T(() => { const c = zdTakeoff.P.proj.conds.find(x => x.name === "Wall 9"); return [+c.h, +zdTakeoff.condTotals(c).net.toFixed(3)]; });
  console.log("a condition in use: old and new are shown, and it waits");
  await start("set_condition", {name: "Wall 9", type: "linear", unit: "cft", height_ft: 11, thickness_ft: 0.75}); await wait(400);
  const d1 = await dlg(), n1 = await net(); ok(/750/.test(d1) && /825/.test(d1) && /1 checked/.test(d1) && n1[1] === 750, "H 10 → 11: the box shows 750 and 825 cft and 1 checked; still 750.000 while it waits (" + n1 + ")");
  await page.click("#dlgCancel"); const r1 = await res(), n2 = await net(); ok(r1.err && /kept/.test(r1.err) && n2.join() === "10,750", "no: kept at 10 ft and 750 cft, and the model is told (" + n2 + ")");
  await start("set_condition", {name: "Wall 9", type: "linear", unit: "cft", height_ft: 11, thickness_ft: 0.75}); await wait(400); await page.click("#dlgOk"); const r2 = await res(), n3 = await net(); ok(r2.ok && n3.join() === "11,825", "yes: 11 ft and 825 cft (" + n3 + ")");
  await start("set_condition", {name: "New wall", type: "linear", unit: "cft", height_ft: 9, thickness_ft: 0.5}); const r3 = await res(); ok(r3.ok && !(await dlg()), "a new condition needs no question");
  console.log("checking, rejecting, deleting");
  await start("qs_command", {action: "accept", ids: ["r1"]}); const r4 = await res(), q4 = await T(() => zdTakeoff.P.proj.items.find(i => i.id === "r1").qa || ""); ok(q4 === "" && /click/.test(JSON.stringify(r4)), "a model asked to accept its own room: not checked — a button waits for you");
  await T(() => document.querySelector('#aiLog [data-person]').click()); await wait(400); ok(await T(() => zdTakeoff.P.proj.items.find(i => i.id === "r1").qa) === "checked", "your click on it checks it");
  await start("delete_area", {id: "r2"}); await wait(300); const d5 = await dlg(); await page.click("#dlgCancel"); const r5 = await res(); ok(/checked/.test(d5) && r5.err && await T(() => zdTakeoff.P.proj.items.some(i => i.id === "r2")), "deleting a checked room asks first, and it stays on no");
  await start("qs_command", {action: "reject", ids: ["r2"]}); const r6 = await res(); ok(await T(() => zdTakeoff.P.proj.items.some(i => i.id === "r2")) && /click/.test(JSON.stringify(r6)), "rejecting a checked room: only your click does it");
  await T(() => { const Z = zdTakeoff; Z.mutate(() => { Z.P.proj.items.find(i => i.id === "w1").nos = 2; }, "Nos"); });
  await start("undo_last", {}); await wait(300); const d7 = await dlg(); await page.click("#dlgCancel"); const r7 = await res(); ok(/yours/.test(d7) && r7.err && await T(() => zdTakeoff.P.proj.items.find(i => i.id === "w1").nos) === 2, "undoing your own last change asks first");
  await A.close();
};

PARTS.slabs = async browser => {
  const A = await open(browser, "Slab", DXF("slab.dxf", SLAB())), {T} = A; await T(AH);
  console.log("slab area, typed after the slab agent");
  const s = await T(async () => { const Z = zdTakeoff, P = Z.P.proj, out = [], say = async () => { const r = await Z.qsExec("slab_area", {}); const c = P.conds.find(x => /slab/i.test(x.name)); out.push([+Z.condTotals(c).net.toFixed(2), r.measured && +r.measured[0].net.toFixed(2), P.items.length]); return r.message || r.error; };
    H.wipe(); Z.slabsAgent({page: true}); const m0 = await say(); P.items.find(i => i.kind === "ded").qa = "checked"; await say(); await say();
    const k = P.scales[Z.S.key].ptPerFt, o = P.items.find(i => i.kind === "shape").pts, x = Math.min(...o.map(p => p[0])) + 3 * k, y = Math.min(...o.map(p => p[1])) + 3 * k, c = H.C({name: "Voids"}); H.I(c, "shape", [[x, y], [x + 5 * k, y], [x + 5 * k, y + 4 * k], [x, y + 4 * k]], {label: "VOID 2"}); const m1 = await say(); P.items.find(i => i.label === "VOID 2").qa = "checked"; await say(); await say(); return {out, m0, m1}; });
  ok(s.out.slice(0, 3).every(x => near(x[0], 950.25, 0.3) && near(x[1], x[0], 0.02) && x[2] === 2), "the void not checked, then checked, then asked again: the bill and the answer are 950.25 Sft every time, not 700.50 or 450.75 (" + s.out.slice(0, 3).map(x => x.join(" / ")).join(" → ") + ")");
  ok(/still to check/.test(s.m0), "a void not checked yet is deducted, and the answer says it is still to check");
  ok(near(s.out[3][0], 950.25, 0.3) && /not deducted/.test(s.m1) && s.out.slice(4).every(x => near(x[0], 930.25, 0.3) && near(x[1], x[0], 0.02)), "a 5 × 4 ft void measured in another condition: left alone until checked, then 20 Sft off once (" + s.out.slice(3).map(x => x[0]).join(" → ") + ")");
  console.log("a doubtful scale stops the beams and slabs agents");
  const d = await T(async () => { const Z = zdTakeoff, sc = Z.P.proj.scales[Z.S.key]; H.wipe(); sc.how = "text"; delete sc.verified; sc.doubt = {ptPerFt: sc.ptPerFt / 2, label: "1:200", n: 5}; const r = [(await Z.beamsAgent({page: true})).error, Z.slabsAgent({page: true}).error, Z.P.proj.items.length]; delete sc.doubt; return r; });
  ok(/doubtful/.test(d[0] || "") && /doubtful/.test(d[1] || "") && d[2] === 0, "both say so and draw nothing (" + d.map(x => String(x).slice(0, 40)).join(" | ") + ")");
  await A.close();
  for (const [note, extra, t, net, what] of [["STAIR BEAM SB1", null, 6, 1200, "the note STAIR BEAM SB1 alone: nothing deducted"], ["VOID", DT("Text", 120, -70, 9, '7 1/2" THICK SLAB'), 7.5, 950.25, '7 1/2" THICK SLAB is 7.5"'], ["LIFT WALL W1", DT("Text", 120, -70, 9, "1'-2\" THICK SLAB"), 14, 1200, "1'-2\" THICK SLAB is 14\"; LIFT WALL W1 is no opening"]]) {
    const B = await open(browser, "Slab note", DXF("slab2.dxf", SLAB(extra, note))); await B.T(AH);
    const r = await B.T(() => { H.wipe(); const Z = zdTakeoff, r = Z.slabsAgent({page: true}); return {t: r.conditions && r.conditions[0].t_in, net: r.net_sft, T: Z.P.proj.conds[0] && +Z.P.proj.conds[0].t, err: r.error}; });
    ok(near(r.t, t, 0.01) && near(r.T, t / 12, 0.001) && near(r.net, net, 0.3), what + " (" + JSON.stringify(r) + ")"); await B.close(); }
};
PARTS.beams = async browser => {
  const col = (x, y) => DB("COLUMNS", x - 12, y - 12, x + 12, y + 12), beam = (y, w) => [...DL("S-Beam", 12, y - w / 2, 288, y - w / 2), ...DL("S-Beam", 12, y + w / 2, 288, y + w / 2)];
  const A = await open(browser, "Depths", DXF("depths.dxf", [...col(0, 0), ...col(300, 0), ...col(0, 144), ...col(300, 144), ...beam(0, 12), ...beam(144, 12), ...DT("Text", 120, -24, 9, "B1 (12x18)"), ...DT("Text", 120, 120, 9, "B2 (12x30)"), ...DT("Text", 60, -70, 9, 'SLAB THICKNESS = 6"')])), {T} = A; await T(AH);
  console.log("B1 (12x18) and B2 (12x30), 23 ft each");
  const run = o => T(async o => { const Z = zdTakeoff, P = Z.P.proj; H.wipe(); const r = typeof o === "string" ? (await H.cmd(o), {}) : await Z.beamsAgent(Object.assign({page: true}, o)); const L = P.conds.filter(c => P.items.some(i => i.cond === c.id)).map(c => ({name: c.name, h: +c.h, v: +(Z.condQ(c, "vol") || {v: 0}).v.toFixed(3)})).sort((a, b) => a.h - b.h); return {L, sum: +L.reduce((a, c) => a + c.v, 0).toFixed(3), r: {full: r.full_cft, below: r.below_cft, here: r.slab_here, err: r.error}, log: H.log()}; }, o);
  const a = await run({slab: 0}), own = await run({}), b = await run({slab: 0.5}), c = await run("beams below slab"), d = await run('beams below 7 1/2" slab');
  ok(a.L.length === 2 && near(a.L[0].h, 1.5) && near(a.L[1].h, 2.5) && near(a.sum, 92, 0.05), "a condition for each depth: 23 × 1 × 1.5 + 23 × 1 × 2.5 = 92 cft, not 115 (" + a.L.map(x => x.name + " = " + x.v).join("; ") + ")");
  ok(near(a.r.full, 92, 0.05) && near(a.r.below, 69, 0.05) && near(a.r.here, 0.5), "it gives both: 92 cft at full depth, 69 below the 6\" slab noted on the drawing");
  ok(near(own.sum, 69, 0.05) && own.L.every(x => /below a 6" slab/.test(x.name)), "not told: the 6\" slab noted on the drawing is taken off by itself, 69 cft (" + own.sum + ")");
  ok(near(b.sum, 69, 0.05) && b.L.every(x => /below a 6" slab/.test(x.name)), "with a 6\" slab over them: H 1.0 and 2.0 ft, 69 cft (" + b.sum + ")");
  ok(near(c.sum, 69, 0.05) && near(d.sum, 23 * (0.875 + 1.875), 0.05), "typed: “beams below slab” 69 cft, “beams below 7 1/2\" slab” 63.25 cft (" + c.sum + ", " + d.sum + ")");
  const g = await T(async () => { const Z = zdTakeoff, P = Z.P.proj; H.wipe(); const c = H.C({name: 'Beam 12" wide (centre line)', type: "linear", unit: "ft", h: 1.5, t: 1, group: "Beams"}); await Z.beamsAgent({page: true, slab: 0}); await Z.beamsAgent({page: true, slab: 0}); return P.conds.map(x => [x.name, +x.h, P.items.filter(i => i.cond === x.id).length, x.id === c.id]); });
  ok(g.length === 2 && g[0][3] && g[0][1] === 1.5 && g[0][2] === 1 && g[1][1] === 2.5 && g[1][2] === 1, "a project made before: its Beam 12\" wide at H 1.5 keeps the 18\" beam, the 30\" one gets its own (" + JSON.stringify(g) + ")");
  const u = await T(async () => { const Z = zdTakeoff, P = Z.P.proj; H.wipe(); const c = H.C({name: 'Beam 12" wide (centre line)', type: "linear", unit: "ft", h: 1.5, t: 1, group: "Beams", boq: "2.3"}); await Z.beamsAgent({page: true, slab: 0}); const r = await Z.beamsAgent({page: true}); document.getElementById("aiLog").innerHTML = ""; Z.beamReport(r); return [r.unused, c.boq, /carries your rate, BOQ link/.test(document.getElementById("aiLog").textContent)]; });
  ok(u[0].join() === 'Beam 12" wide (centre line)' && u[1] === "2.3" && u[2], "…and run again with the slab off, the condition left empty with its BOQ link is named, and keeps it (" + JSON.stringify(u) + ")");
  await A.close();
  console.log("a tapering beam, a curved one, a line on its own");
  const B = await open(browser, "Taper", DXF("taper.dxf", [...col(0, 0), ...col(300, 0), ...beam(0, 12), ...DT("Text", 120, -24, 9, "B1 (12x24)"), ...col(0, 240), ...col(300, 240), ...DL("S-Beam", 12, 234, 288, 231), ...DL("S-Beam", 12, 246, 288, 249), ...DT("Text", 120, 212, 9, "B3 (12x24)"),
    ...DA("S-Beam", 480, 0, 114, 0, 90), ...DA("S-Beam", 480, 0, 126, 0, 90), ...DT("Text", 575, 95, 9, "B4 (12x24)"), ...DL("S-Beam", 420, 300, 540, 300)])); await B.T(AH);
  const r = await B.T(async () => { H.wipe(); const Z = zdTakeoff, P = Z.P.proj, r = await Z.beamsAgent({page: true}), k = P.scales[Z.S.key].ptPerFt; Z.beamReport(r); return {n: P.items.length, L: P.items.map(i => { const c = P.conds.find(x => x.id === i.cond); return {m: i.label, ft: +(i.pts.reduce((a, p, n) => n ? a + Math.hypot(p[0] - i.pts[n - 1][0], p[1] - i.pts[n - 1][1]) : 0, 0) / k).toFixed(3), t: +c.t, h: +c.h, c: c.name, note: i.note || ""}; }), left: (r.not_measured || []).map(x => x.ft), log: H.log()}; });
  const m = x => r.L.find(i => i.m === x) || {};
  ok(near(m("B1").ft, 23, 0.02) && m("B1").t === 1, "the straight one: 23 ft, 12\" (" + JSON.stringify(m("B1")) + ")");
  ok(near(m("B3").ft, 23, 0.02) && near(m("B3").t, 1.25) && /12" to 18"/.test(m("B3").c) && /tapers/.test(m("B3").note), "12\" tapering to 18\": 23 ft at a mean 15\" (" + JSON.stringify(m("B3")) + ")");
  ok(near(m("B4").ft, Math.PI / 2 * 10, 0.02) && m("B4").t === 1 && /curved/.test(m("B4").note), "the quarter circle: π/2 × 10 = 15.708 ft (" + JSON.stringify(m("B4")) + ")");
  ok(r.n === 3 && r.left.length === 1 && near(r.left[0], 10, 0.05) && /Not measured/.test(r.log), "a 10 ft line of the beam layer with nothing beside it is listed as not measured (" + r.left + ")");
  await B.close();
};
/* a one-page PDF of lines (points, y down from the top) */
const PDF1 = (name, W, Ht, lines, more, words) => { const st = (more || "") + "0.7 w\n" + lines.map(l => `${l[0]} ${Ht - l[1]} m ${l[2]} ${Ht - l[3]} l S`).join("\n") + (words || []).map(([x, y, s]) => `\nBT /F1 9 Tf ${x} ${Ht - y} Td (${s}) Tj ET`).join(""), o = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${Ht}] /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> /Contents 4 0 R >>`, `<< /Length ${st.length} >>\nstream\n${st}\nendstream`];
  let b = "%PDF-1.4\n"; const at = o.map((x, i) => { const p = b.length; b += `${i + 1} 0 obj\n${x}\nendobj\n`; return p; }), x0 = b.length; b += `xref\n0 5\n0000000000 65535 f \n${at.map(p => String(p).padStart(10, "0") + " 00000 n \n").join("")}trailer << /Size 5 /Root 1 0 R >>\nstartxref\n${x0}\n%%EOF`; return {name, mimeType: "application/pdf", buffer: Buffer.from(b, "latin1")}; };
/* a 40 × 30 ft plan (outside size, 10 pt = 1 ft) with a wall across at mid-length; o: {out, cross (ft thick), gap: the bottom wall open 8 ft in each room, side: the whole right side open} */
const PLAN = o => { const T1 = o.out, h = o.cross / 2, L = [], s = (x0, y0, x1, y1) => L.push([200 + x0 * 10, 150 + y0 * 10, 200 + x1 * 10, 150 + y1 * 10]), W = o.side ? 40 : 40 - T1;
  const bot = (y, a, b) => { const cut = o.gap ? [[6, 14], [26, 34]] : o.doors || []; let x = a; cut.forEach(([p, q]) => { if (q <= a || p >= b) return; s(x, y, p, y); x = q; }); s(x, y, b, y); };
  s(0, 0, 40, 0); if (!o.side) s(40, 0, 40, 30); else { s(40, 0, 40, T1); s(40, 30 - T1, 40, 30); } bot(30, 0, 40); s(0, 30, 0, 0);
  [[T1, 20 - h], [20 + h, W]].forEach(([a, b], i) => { s(a, T1, b, T1); s(a, T1, a, 30 - T1); if (!(i && o.side)) s(b, T1, b, 30 - T1); bot(30 - T1, a, b); });
  if (o.odd) { s(T1, 15, T1 + 8, 15); s(T1, 15.58, T1 + 8, 15.58); s(T1 + 8, 15, T1 + 8, 15.58); }
  if (o.gap || o.doors) (o.gap ? [6, 14, 26, 34] : o.doors.flat()).forEach(x => s(x, 30 - T1, x, 30)); return PDF1("plan.pdf", 800, 600, L.concat(o.lines || []), "", o.words); };
PARTS.blocks = async browser => {
  const run = async (name, o, fn) => { const A = await open(browser, name, PLAN(o)); await A.T(AH); await A.T(() => { H.clean(); zdTakeoff.refresh(); }); const r = await A.T(async f => { const Z = zdTakeoff, P = Z.P.proj, o = {floor: 12, slab: 7.5, tags: {}, page: true}, r = Z.blockMasonryAgent(o), q = {err: r.error, other: r.other, left: r.left, open: r.open, rows: {}}; (r.rows || []).forEach(x => { q.rows[x.type] = [+H.len((i, c) => c.name === x.type).toFixed(2), x.net_cft, x.blocks]; });
      if (f === "floors") { const n = () => P.conds.filter(c => c.blockKey === "8e").map(c => [c.name, +c.h, +Z.condTotals(c).net.toFixed(2)]); const a = n(); P.items.forEach(i => { i.page = 2; }); P.scales[Z.S.key.replace(/1$/, "2")] = P.scales[Z.S.key]; Z.blockMasonryAgent(Object.assign({}, o, {floor: 14})); Z.blockMasonryAgent(Object.assign({}, o, {floor: 14})); q.floors = [a, n(), P.items.length]; } return q; }, fn || ""); await A.close(); return r; };
  const E = 'Block masonry 8"x8"x16"', I = 'Block masonry 8"x8"x12"', S6 = 'Masonry 6" thick';
  const [g, k12] = [await run("Gaps", {out: 0.67, cross: 0.67, gap: true}, "floors"), await run("Thick", {out: 1, cross: 0.67})];
  ok(!g.err && near(g.rows[E][0], 121.32, 0.1) && near(g.rows[I][0], 28.66, 0.1), "an 8 ft opening in each room's outer wall: 2 × (39.33 + 29.33) − 16 = 121.32 ft external, 28.66 internal (" + JSON.stringify(g.err || g.rows) + ")");
  ok(!k12.err && near(k12.rows[I][0], 28, 0.1) && k12.rows[E][0] === 0 && k12.other.length === 1 && k12.other[0].t_in === 12 && near(k12.other[0].ft, 136, 0.5), "12\" outer walls: the 28.00 ft across is internal block, and 136 ft of 12\" wall is listed as not taken (" + JSON.stringify([k12.err || k12.rows, k12.other]) + ")");
  const [s6, op] = [await run("Six", {out: 0.67, cross: 0.5}), await run("Open side", {out: 0.67, cross: 0.67, side: true})];
  ok(!s6.err && near(s6.rows[S6][0], 28.66, 0.1) && near(s6.rows[S6][1], 28.66 * 0.5 * 11.375, 0.6) && s6.rows[S6][2] === null && s6.rows[I][0] === 0 && near(s6.rows[E][0], 137.32, 0.1), "a 6\" wall across: its own item, 28.66 × 0.5 × 11.375 = 163.00 cft, no number of blocks (" + JSON.stringify(s6.err || s6.rows) + ")");
  ok(!op.err && Object.values(op.rows).reduce((a, x) => a + x[0], 0) > 100, "one whole side open: its walls are taken or listed, never “no walls found” (" + JSON.stringify([op.err || op.rows, op.left, op.open]) + ")");
  ok(g.floors[1].length === 2 && JSON.stringify(g.floors[1][0]) === JSON.stringify(g.floors[0][0]) && near(g.floors[1][1][1], 13.375) && near(g.floors[1][1][2], 121.32 * 0.67 * 13.375, 1), "a second floor 14 ft high: its walls go into a condition of their own, and the first floor's quantity stays (" + JSON.stringify(g.floors) + ")");
};
/* doorways drawn 4 ft and 3 ft wide in the bottom wall, no tag; then a tag D2 (its size 3.5 × 7) written by the first, and one, D9, far from any wall */
PARTS.openings = async browser => {
  const A = await open(browser, "Doors", PLAN({out: 0.67, cross: 0.67, doors: [[6, 10], [26, 29]]})); await A.T(AH);
  const run = o => A.T(o => { H.clean(); zdTakeoff.refresh(); const Z = zdTakeoff, P = Z.P.proj, k = P.scales[Z.S.key].ptPerFt, at = p => [200 + p[0] * 10, 150 + p[1] * 10]; Object.values(o.tags || {}).forEach(t => { t.at = t.at.map(at); });
    const r = Z.blockMasonryAgent(Object.assign({floor: 12, slab: 7.5, tags: {}, page: true}, o)); return {err: r.error, k, ops: r.ops, lost: r.lost, ded: +(r.rows || []).reduce((a, x) => a + x.ded_cft, 0).toFixed(2), run: +(r.rows || []).reduce((a, x) => a + x.run_ft, 0).toFixed(1), items: P.items.filter(i => i.kind === "open").map(i => [i.label, i.ow, i.oh])}; }, o);
  const a = await run({dh: 7, wh: 8.5}), n = await run({}), t = await run({dh: 7, tags: {D2: {w: 3.5, h: 7, at: [[8, 28.5]]}, D9: {w: 3, h: 7, at: [[30, 15]]}}}), b = await run({dh: 7, tags: {D2: {w: NaN, h: 7, at: [[8, 28.5]]}}});
  ok(!a.err && a.ops.door === 2 && a.ops.win === 0 && near(a.run, 137.3 + 28.7, 0.5) && near(a.ded, 7 * 0.67 * 7, 0.1), "two doorways with no tag, 4 and 3 ft wide: the walls run through them and 7 × 0.67 × 7 = 32.83 cft comes off (" + JSON.stringify(a) + ")");
  ok(n.ops.noH === 2 && n.ded === 0 && n.items.length === 2, "…with no height given they are listed, not deducted (" + JSON.stringify([n.ops, n.items]) + ")");
  ok(t.ops.tag === 1 && t.ops.door === 1 && t.lost.D9 === 1 && t.items.some(i => i[0] === "d/d of D2" && i[1] === 3.5) && near(t.ded, (3.5 + 3) * 0.67 * 7, 0.1), "a tag D2 beside the first gives its own size, 3.5 × 7; D9, 10 ft from any wall, is listed as not deducted (" + JSON.stringify(t) + ")");
  ok(b.items.some(i => i[0] === "d/d of D2" && near(i[1], 4, 0.05)), "a mark with no width takes the width drawn, 4 ft (" + JSON.stringify(b.items) + ")");
  await A.close();
};
/* the review list: a 7" wall 8 ft long in the left room (no pass is made for that thickness) is listed as "wall?", nothing of it in the bill; the
   largest quantity stands first; accepted, rejected and ignored ones are remembered when the agent runs again; the totals stay whole */
PARTS.review = async browser => {
  const A = await open(browser, "Review", PLAN({out: 0.67, cross: 0.67, doors: [[6, 10]], odd: true})), {page, T, wait} = A; await T(AH);
  const run = () => T(() => { const Z = zdTakeoff, P = Z.P.proj, r = Z.blockMasonryAgent({floor: 12, slab: 7.5, tags: {}, dh: 7, page: true}); return {err: r.error, miss: r.missed, run: +r.rows.reduce((a, x) => a + x.run_ft, 0).toFixed(1), net: +r.rows.reduce((a, x) => a + x.net_cft, 0).toFixed(2), list: (P.missed || []).map(m => [m.why, m.ft, m.t, m.type, m.st || ""])}; });
  await T(() => { H.clean(); delete zdTakeoff.P.proj.missed; zdTakeoff.refresh(); }); const a = await run();
  ok(!a.err && a.miss.n === 1 && a.list[0][0] === "width" && near(a.list[0][1], 8, 0.05) && near(a.list[0][2], 0.58, 0.01) && a.list[0][3] === "6" && near(a.run, 137.32 + 28.66, 0.2), "a wall drawn 7\" thick is listed with its reason, 8.00 ft, and is in no quantity (" + JSON.stringify([a.miss, a.list, a.run]) + ")");
  const q = await T(() => { const Z = zdTakeoff, L = Z.reviewQueue({}), P = Z.P.proj, un = [...Z.unreviewed()].map(([id, o]) => [+o.net.toFixed(3), +Z.condTotals(P.conds.find(c => c.id === id)).net.toFixed(3)]); return {L: L.map(x => [x.id.slice(0, 1), +x.q.toFixed(2), +x.share.toFixed(4)]), un, sheet: (document.getElementById("sheet").innerText.match(/to review/g) || []).length}; });
  ok(q.L.length > 3 && q.L.every((x, i) => !i || x[2] <= q.L[i - 1][2]) && q.L.filter(x => x[0] === "m").length === 1 && near(q.L.find(x => x[0] === "m")[1], 45.5, 0.1) && q.L[0][0] === "i", "one list, the largest share of its unit first, the “wall?” at what it would be as a wall: 8 × 0.5 × 11.375 = 45.50 cft (" + JSON.stringify(q.L) + ")");
  ok(q.un.length && q.un.every(u => near(u[0], u[1], 0.002)) && q.sheet >= q.un.length, "nothing reviewed yet: the part to review is the whole total, beside each total (" + JSON.stringify(q.un) + ")");
  const bill = await T(() => { const Z = zdTakeoff, S = Z.S, P = Z.P.proj, B = document.getElementById("bill"), was = P.conds.map(c => [c, c.rate, c.asm]), g0 = S.billGrp, look = () => { Z.renderBill(); return {q: [...B.querySelectorAll("tr.ch2, tr.it")].map(r => [...r.querySelectorAll(".unrev")].map(x => x.textContent)), t: [...B.querySelectorAll("tr.tot")].map(r => [r.lastElementChild.childNodes[0].textContent, (r.querySelector(".unrev") || {}).textContent || ""])}; };
    P.conds.forEach(c => { c.rate = 100; c.asm = [{id: "a1", name: "Curing", unit: "cft", f: "Q", w: 0, rate: 10}]; }); S.ver++; const a = look(), N = P.items.filter(i => i.kind === "shape" && i.ai), half = N[0]; half.ai = false; S.ver++; const b = look(); S.billGrp = "fcols"; const f = look(); S.billGrp = g0; half.ai = true; was.forEach(([c, r, m]) => { c.rate = r; if (m) c.asm = m; else delete c.asm; }); S.ver++; Z.renderBill(); return {a, b, f: f.q.flat().length}; });
  { const v = s => parseFloat(String(s).replace(/,/g, "")), A = bill.a.t[0], Bt = bill.b.t[0]; ok(bill.a.q.filter(x => x.length).length >= 2 && near(v(A[0]), v(A[1]), 0.02) && v(Bt[0]) === v(A[0]) && v(Bt[1]) < v(Bt[0]) - 1 && v(Bt[1]) >= 0 && bill.f > 0, "the Bill: the part to review beside each quantity and the amount, the item a wall drives with it; one wall reviewed, the total stays and the part goes down (" + JSON.stringify([A, Bt]) + ")"); }
  /* the panel, by mouse and keyboard */
  await T(() => zdTakeoff.reviewOpen("")); await wait(400); const box = () => T(() => { const b = document.getElementById("rvBox"); return b && {on: (b.querySelector(".rvr.on b") || {}).textContent, n: b.querySelectorAll(".rvr").length, sel: zdTakeoff.S.sel, t: b.innerText}; });
  const b0 = await box(); ok(b0 && b0.n === q.L.length && b0.sel, "the panel opens on the first, selected on the drawing (" + JSON.stringify(b0 && [b0.on, b0.n]) + ")");
  const tot = () => T(() => +zdTakeoff.P.proj.conds.reduce((a, c) => a + zdTakeoff.condTotals(c).net, 0).toFixed(3)), t0 = await tot();
  await page.focus("#rvBox"); await page.keyboard.press("a"); await wait(400); const b1 = await box(), un1 = await T(() => { const Z = zdTakeoff, it = Z.P.proj.items.filter(i => i.qa === "checked"); return [it.length, it[0] && it[0].qaBy]; });
  ok(b1.n === b0.n - 1 && b1.sel && b1.sel !== b0.sel && un1[0] === 1 && un1[1] === "Tester" && near(await tot(), t0), "A accepts it in your name, the total does not move, and the next one is up (" + JSON.stringify(un1) + ")");
  /* the "wall?" taken: a 6" wall, checked; not offered again */
  await T(() => { const Z = zdTakeoff, m = Z.reviewQueue({}).find(x => x.m); Z.reviewOpen("missed", m.id); }); await wait(300); await page.click('#rvBox [data-ra="ok"]'); await wait(400);
  const w = await T(() => { const Z = zdTakeoff, P = Z.P.proj, it = P.items.find(i => /added in review/.test(i.label)), c = it && P.conds.find(c => c.id === it.cond); return it && {qa: it.qa, c: c.name, net: +Z.condTotals(c).net.toFixed(2), left: P.missed.length}; });
  ok(w && w.qa === "checked" && /6" thick/.test(w.c) && near(w.net, 8 * 0.5 * 11.375, 0.3) && w.left === 0, "“wall?” accepted: 8 × 0.5 × 11.375 = 45.50 cft of 6\" masonry, checked (" + JSON.stringify(w) + ")");
  const again = await run(); ok(again.miss.n === 0 && near(again.run, a.run + 8, 0.2), "the agent run again leaves it as it is and does not list it again (" + JSON.stringify([again.miss, again.run]) + ")");
  /* a wall rejected: gone with its opening, not drawn again; Ctrl+Z brings it back */
  const rj = await T(async () => { const Z = zdTakeoff, P = Z.P.proj, L = Z.reviewQueue({}).filter(x => x.it && x.it.kind === "shape"), d = P.items.find(i => i.kind === "open"), on = L.find(x => x.it.pts.some((p, i) => i && Math.abs((p[1] + x.it.pts[i - 1][1]) / 2 - d.pts[0][1]) < 1)) || L[0]; Z.reviewOpen(""); const n = P.items.length; await Z.reviewAct("no", on.id); return {q: +on.q.toFixed(2), n, n2: P.items.length, st: P.missed.filter(m => m.run).length}; });
  await wait(300); const r2 = await run(), t2 = await tot(); ok(rj.n2 < rj.n && rj.st > 0 && r2.run < again.run - 5, "a rejected wall goes, and stays out when the agent runs again (" + JSON.stringify([rj, again.run, r2.run]) + ")");
  await T(() => { H.key("z"); H.key("z"); }); await wait(200); const r3 = await run(); ok(near(r3.run, again.run, 0.2), "undone: it is drawn again (" + r3.run + ", " + t2 + ")");
  /* ignored */
  await T(() => { H.clean(); delete zdTakeoff.P.proj.missed; zdTakeoff.refresh(); }); await run(); await T(() => { const Z = zdTakeoff; Z.reviewOpen("missed"); }); await wait(300); await page.focus("#rvBox"); await page.keyboard.press("r"); await wait(300); const ig = await run(), n0 = await T(() => zdTakeoff.reviewQueue({of: "missed"}).length);
  ok(ig.miss.n === 0 && n0 === 0 && ig.list.length === 1 && ig.list[0][4] === "no", "ignored once, not asked again (" + JSON.stringify(ig.list) + ")");
  await page.click('#rvBox [data-ra="back"]'); await wait(300); ok(await T(() => zdTakeoff.reviewQueue({of: "missed"}).length) === 1, "…until you ask for the ignored ones again");
  /* picked on the drawing: the dashed line */
  await T(() => zdTakeoff.reviewClose()); await wait(300);
  const at = await T(() => { const Z = zdTakeoff, m = Z.P.proj.missed[0], r = document.getElementById("stage").getBoundingClientRect(), v = Z.S.view, x = (m.a[0] + m.b[0]) / 2, y = (m.a[1] + m.b[1]) / 2; return {p: [r.left + x * v.s + v.tx, r.top + y * v.s + v.ty], svg: document.querySelectorAll("#ov .missw").length}; });
  await T(() => document.querySelector('[data-tool="select"]') && document.querySelector('[data-tool="select"]').click()); await page.mouse.click(at.p[0], at.p[1]); await wait(400); const b9 = await box();
  ok(at.svg === 1 && b9 && b9.on === "wall?", "the dashed line on the drawing opens its row (" + JSON.stringify([at.svg, b9 && b9.on]) + ")");
  await page.focus("#rvBox"); await page.keyboard.press("Escape"); await wait(200); ok(await box() === null, "Esc closes the list");
  if (process.env.TK_SHOTS) { await T(() => zdTakeoff.reviewOpen("")); await wait(500); await page.screenshot({path: path.join(process.env.TK_SHOTS, "review.png")}); }
  await A.close();
};
/* lintels over a 4 ft and a 3 ft doorway in an 8" wall: 4 + 1.5 + 1.5 = 7 ft and 6 ft long, both 1 ft deep: (7 + 6) × 0.67 × 1 = 8.71 cft */
PARTS.lintels = async browser => {
  const A = await open(browser, "Lintels", PLAN({out: 0.67, cross: 0.67, doors: [[6, 10], [26, 29]]})), {page, T, wait} = A; await T(AH);
  await T(() => { H.clean(); const Z = zdTakeoff, at = p => [200 + p[0] * 10, 150 + p[1] * 10]; Z.refresh(); Z.blockMasonryAgent({floor: 12, slab: 7.5, dh: 7, page: true, tags: {D2: {w: 4, h: 7, at: [at([8, 28.5])]}}}); });
  const net = () => T(() => +zdTakeoff.P.proj.conds.filter(c => c.blockKey).reduce((a, c) => a + zdTakeoff.condTotals(c).net, 0).toFixed(3)), n0 = await net();
  const st = () => T(() => { const Z = zdTakeoff, P = Z.P.proj, L = P.items.filter(i => i.lintAuto), k = P.scales[Z.S.key].ptPerFt; return {n: L.length, L: L.map(i => +(Math.hypot(i.pts[1][0] - i.pts[0][0], i.pts[1][1] - i.pts[0][1]) / k).toFixed(3)).sort(), lab: L.map(i => i.label).sort(), c: P.conds.filter(c => c.lintKey).map(c => [c.name, c.t, c.h, +Z.condTotals(c).net.toFixed(3)])}; });
  const go = async fn => { await T(() => { window.LP = zdTakeoff.lintelsDialog(); }); await page.waitForSelector("#ltL table"); if (fn) await fn(); const seen = await T(() => document.getElementById("ltL").innerText.replace(/\s+/g, " ")); await page.click("#dlgOk"); await T(() => window.LP); await wait(150); return seen; };
  const s1 = await go(), a = await st();
  ok(a.n === 2 && a.L.join() === "6,7" && a.lab.join() === "Lintel over D2,Lintel over Doorway, no tag" && a.c.length === 1 && a.c[0][0] === 'RCC lintel 8" × 12"' && near(a.c[0][3], 13 * 0.67, 0.02) && /2 Nos · 8.71/.test(s1), "over a 4 ft D2 and a 3 ft doorway: 7 and 6 ft long, 1 ft deep, 13 × 0.67 × 1 = 8.71 cft (" + JSON.stringify(a) + ")");
  ok(near(await net(), n0), "the masonry is as it was: lintels are not taken off it");
  const b = (await go(async () => { await page.fill("#ltB", "0.75"); await page.fill('[data-ld="0"]', "0.5"); }), await st());
  ok(b.n === 2 && b.L.join() === "4.5,5.5" && b.c.length === 2 && near(b.c.reduce((q, c) => q + c[3], 0), 5.5 * 0.67 * 0.5 + 4.5 * 0.67 * 1, 0.02), "again with 0.75 ft bearings and the first one 0.5 ft deep: the earlier two go, 5.5 × 0.67 × 0.5 + 4.5 × 0.67 × 1 = 4.86 cft (" + JSON.stringify(b.c) + ")");
  const f = await T(() => { const Z = zdTakeoff, P = Z.P.proj, o = P.items.find(i => i.kind === "open" && /D2/.test(i.label)); o.oh = P.conds.find(c => c.id === o.cond).h; const r = Z.lintelOps(true); o.oh = 7; P.floors = {[Z.S.key]: [{id: "FLa", name: "Typical", n: 4, r: [0, 0, 800, 600]}]}; const t = Z.lintelOps(true).ops.map(x => x.nos); P.floors = {}; return {n: r.ops.length, full: r.full, t}; });
  ok(f.n === 1 && f.full === 1 && f.t.join() === "4,4", "an opening as high as its wall has none; on a typical floor × 4 each stands for 4 (" + JSON.stringify(f) + ")");
  const ask = await T(async () => { const n = setInterval(() => { const c = document.getElementById("dlgBack"); if (c.classList.contains("on")) { window.LT = document.getElementById("dlgT").innerText; document.getElementById("dlgCancel") ? document.getElementById("dlgCancel").click() : document.body.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true})); } }, 40); try { await Promise.race([zdTakeoff.agentCmd("make the lintel list"), new Promise(r => setTimeout(r, 4000))]); } finally { clearInterval(n); } return window.LT; });
  ok(/^Lintels/.test(ask || ""), "“make the lintel list” opens it (" + ask + ")");
  if (process.env.TK_SHOTS) { await page.keyboard.press("Escape"); await T(() => { zdTakeoff.lintelsDialog(); }); await wait(400); await page.screenshot({path: path.join(process.env.TK_SHOTS, "lintels.png")}); await page.keyboard.press("Escape"); }
  await A.close();
};
/* wall pick, with the mouse on the drawing: a 40 × 30 ft plan with 8" walls and a 4 ft doorway in the bottom one, a 7" wall 8 ft long */
/* a 60 x 30 ft plan of 8" walls (10 pt = 1 ft), three cross walls: at 15 ft through three solid columns 1 x 2 ft (6 ft), at 30 ft through a solid RCC wall
   6 ft long, at 45 ft through an empty outline 1.5 x 2 ft; three columns 1.25 ft square in slanted hatch in the top wall. The bottom wall has a light fill of its own */
const CONC = (on, stop) => { const L = [], T1 = 0.67, h = T1 / 2, X = x => 200 + x * 10, Y = y => 150 + y * 10, s = (x0, y0, x1, y1) => L.push([X(x0), Y(y0), X(x1), Y(y1)]), box = (x0, y0, x1, y1) => { s(x0, y0, x1, y0); s(x1, y0, x1, y1); s(x1, y1, x0, y1); s(x0, y1, x0, y0); };
  box(0, 0, 60, 30); let a = T1; [15, 30, 45, 60 - T1 + h].forEach(x => { if (stop && x > 30) { s(a, T1, x - h, T1); s(x - h, 30 - T1, a, 30 - T1); [[a, x < 50], [x - h, x < 50]].forEach(([v], i) => { if ((i ? x : a - h) === 45) { s(v, T1, v, 14); s(v, 16, v, 30 - T1); } else s(v, T1, v, 30 - T1); }); } else box(a, T1, x - h, 30 - T1); a = x + h; });   // (stop: the wall at 45 ft has its faces stop at the column)
  let f = `0.85 g ${X(0)} ${800 - Y(30)} 600 ${T1 * 10} re f 0 g\n`; const solid = (x0, y0, w, d) => { f += `${X(x0)} ${800 - Y(y0 + d)} ${w * 10} ${d * 10} re f\n`; };
  if (on) { [5, 13, 21].forEach(y => solid(14.5, y, 1, 2)); solid(30 - h, 12, T1, 6); box(44.25, 14, 45.75, 16);
    [7, 22, 37].forEach(x => { box(x, -0.29, x + 1.25, 0.96); [0.3, 0.6, 0.9].forEach(d => s(x, -0.29 + d, x + d, -0.29)); [0.35, 0.65].forEach(d => s(x + d, 0.96, x + 1.25, -0.29 + d + 0.0)); }); }
  return PDF1("plan.pdf", 1000, 800, L, f); };
PARTS.concrete = async browser => {
  const run = async (on, stop) => { const A = await open(browser, "Concrete " + on, CONC(on, stop)), {page, T} = A; await T(AH); await T(() => { H.clean(); zdTakeoff.refresh(); });
    const r = await T(() => { const Z = zdTakeoff, P = Z.P.proj, k = P.scales[Z.S.key].ptPerFt, r = Z.blockMasonryAgent({floor: 12, slab: 7.5, tags: {}, page: true}), near = (v, w) => Math.abs(v - w) < 0.4, by = {top: 0, bottom: 0, c15: 0, c30: 0, c45: 0};
      P.items.filter(i => i.kind === "shape").forEach(i => { for (let n = 1; n < i.pts.length; n++) { const p = i.pts[n - 1], q = i.pts[n], x0 = (p[0] - 200) / k, y0 = (p[1] - 150) / k, x1 = (q[0] - 200) / k, y1 = (q[1] - 150) / k, L = Math.hypot(x1 - x0, y1 - y0); if (near(y0, 0.33) && near(y1, 0.33)) by.top += L; else if (near(y0, 29.67) && near(y1, 29.67)) by.bottom += L; else [15, 30, 45].forEach(c => { if (near(x0, c) && near(x1, c)) by["c" + c] += L; }); } });
      Object.keys(by).forEach(n => { by[n] = +by[n].toFixed(2); }); return {err: r.error, by, ops: P.items.filter(i => i.kind === "open").length, missed: (P.missed || []).map(m => [m.why, m.ft])}; });
    if (process.env.TK_SHOTS) await page.screenshot({path: path.join(process.env.TK_SHOTS, "concrete-" + on + ".png")});
    r.pick = await T(() => { H.wipe(); const Z = zdTakeoff, S = Z.S; Z.refresh(); const k = Z.P.proj.scales[S.key].ptPerFt, q = Z.wpAt([(200 + (15 - 0.335) * 10) * S.view.s + S.view.tx, (150 + 10 * 10) * S.view.s + S.view.ty]); return q && q.parts.map(p => +(Math.hypot(p.pts[1][0] - p.pts[0][0], p.pts[1][1] - p.pts[0][1]) / k).toFixed(2)); });
    await page.context().close(); return r; };
  const [a, b, c] = await Promise.all([run(false), run(true), run(true, true)]), d = n => a.by[n] - b.by[n];
  ok(!a.err && !b.err && near(d("c15"), 6, 0.1), `three solid columns 2 ft long in one wall: 6.00 ft cut (${JSON.stringify(a.by)} → ${JSON.stringify(b.by)})`);
  ok(near(d("c30"), 6, 0.1), `a solid RCC wall 6 ft long as wide as the wall itself: 6.00 ft cut (${d("c30").toFixed(2)})`);
  ok(near(d("c45"), 2, 0.1), `an empty outline wider than the wall: 2.00 ft cut (${d("c45").toFixed(2)})`);
  ok(near(d("top"), 3.75, 0.1), `three hatched columns 1.25 ft square: 3.75 ft cut (${d("top").toFixed(2)})`);
  ok(near(d("bottom"), 0, 0.05) && b.by.bottom > 59, `the wall with a fill of its own stays whole (${b.by.bottom} ft)`);
  ok(a.ops === 0 && b.ops === 0, `no column is taken for an opening (${a.ops}, ${b.ops})`);
  ok(!c.err && near(c.by.c45, b.by.c45, 0.1) && c.ops === 0, `the same wall with its faces stopping at the column: the same length, no opening there (${c.by.c45} ft, ${c.ops})`);
  ok(b.missed.length === 0 && c.missed.length === 0, `nor is a column or the RCC wall listed as a missed wall (${JSON.stringify([b.missed, c.missed])})`);
  ok(a.pick && a.pick.length === 1 && b.pick && b.pick.length === 4 && near(a.pick[0] - b.pick.reduce((x, y) => x + y, 0), 6, 0.1), `Wall pick: one click takes the wall in its four pieces between the three columns (${JSON.stringify(a.pick)} → ${JSON.stringify(b.pick)})`);
};
PARTS.brick = async browser => {
  const hat = (x0, y0, x1, y1, d) => { const L = []; for (let y = y0 + d; y + (x1 - x0) < y1; y += d) L.push([x0, y, x1, y + (x1 - x0)]); return L; }, rect = (x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
  const run = async (o, fn) => { const A = await open(browser, "Brick", PLAN(o)); await A.T(AH); await A.T(() => { H.clean(); zdTakeoff.refresh(); }); const r = fn ? await fn(A) : await A.T(() => { const Z = zdTakeoff, r = Z.blockMasonryAgent({floor: 12, slab: 7.5, tags: {}, page: true}); return {err: r.error, mat: r.mat, said: r.said, rows: r.rows.filter(x => x.run_ft > 0).map(x => [x.type, x.run_ft, x.net_cft])}; }); if (process.env.TK_SHOTS) await A.page.screenshot({path: path.join(process.env.TK_SHOTS, "brick-" + (o.n || "") + ".png")}); await A.page.context().close(); return r; };
  const T8 = 0.67, h = 11.375, row = (r, n) => (r.rows || []).find(x => x[0].includes(n)) || [];
  const ask1 = async ({page, T, wait}) => { page.setDefaultTimeout(8000); const get = async () => { await T(() => { zdTakeoff.blockMasonryDialog(); }); await page.waitForSelector("#bmMat"); return T(() => [document.getElementById("bmMat").value, document.querySelector('label[for="bmMat"]').textContent]); };
    const a = await get(); await page.click("#dlgOk"); await wait(300); const stay = await page.isVisible("#bmMat"); if (process.env.TK_SHOTS) await page.screenshot({path: path.join(process.env.TK_SHOTS, "brick-ask.png")}); await page.selectOption("#bmMat", "brick"); await page.fill("#bmF", "12"); await page.fill("#bmS", "7.5"); await page.click("#dlgOk"); await wait(900);
    const c = await T(() => zdTakeoff.P.proj.conds.filter(c => zdTakeoff.P.proj.items.some(i => i.cond === c.id)).map(c => c.name)), b = await get(); await page.keyboard.press("Escape"); return {a, stay, c, b, kept: await T(() => zdTakeoff.P.proj.wallMat)}; };
  const seen = async ({page, T}) => { await T(() => { zdTakeoff.blockMasonryDialog(); }); await page.waitForSelector("#bmMat"); return T(() => [document.getElementById("bmMat").value, document.querySelector('label[for="bmMat"]').textContent]); };
  const [a, b, c, d, e] = await Promise.all([
    run({n: "a", out: 0.75, cross: 0.375, words: [[200, 520, 'LEGEND'], [230, 540, '9" THK. BRICK WALL'], [230, 556, '4 1/2" THK. BRICK WALL']]}),
    run({n: "b", out: T8, cross: 0.375, words: [[230, 540, '8" THK. BLOCK MASONRY'], [230, 556, '4 1/2" THK. BRICK WALL']]}),
    run({n: "c", out: T8, cross: T8, words: [[230, 520, "BRICK MASONRY"], [230, 550, "BLOCK MASONRY"]], lines: rect(200, 510, 222, 521).concat([[200, 515, 206, 521], [200, 510, 211, 521], [206, 510, 217, 521], [211, 510, 222, 521], [217, 510, 222, 515]], rect(200, 540, 222, 551), hat(400 - 3.35, 156.7, 400 + 3.35, 443.3, 5))}),
    run({n: "d", out: 10 / 12, cross: 0.75}, ask1), run({n: "e", out: T8, cross: 0.33}, seen)]);
  ok(!a.err && a.mat === "brick" && near(row(a, '9" wall')[2], row(a, '9" wall')[1] * 0.75 * h, 1) && near(row(a, "4½")[1], 28.5, 0.3) && a.rows.length === 2, `the legend says brick: 9" and 4½" brick walls, at 0.75 and 0.375 ft (${JSON.stringify(a)})`);
  ok(b.mat === "both" && row(b, "Block")[1] > 130 && near(row(b, "4½")[1], 28.66, 0.3) && b.rows.length === 2, `brick and block told apart by the thickness written (${JSON.stringify(b.rows)})`);
  ok(c.mat === "both" && row(c, "Block")[1] > 130 && near(row(c, '9" wall')[1], 28.66, 0.3), `…and by the hatch beside the words: the hatched cross wall is brick, the plain ones block (${JSON.stringify(c)})`);
  ok(d.a[0] === "" && /pick one/.test(d.a[1]) && d.stay, `not said, and drawn at mixed sizes: it asks, and does not run until told (${d.a[1]})`);
  ok(d.kept === "brick" && d.c.some(n => /Brick/.test(n)) && !d.c.some(n => /Block/.test(n)) && d.b[0] === "brick" && /as you chose/.test(d.b[1]), `the answer is used and kept: not asked again (${JSON.stringify([d.c, d.b])})`);
  ok(e[0] === "block" && /not said on this sheet/.test(e[1]) && /check/.test(e[1]), `drawn 8" and 4": block, to be checked (${e[1]})`);
};
PARTS.wallpick = async browser => {
  const A = await open(browser, "Wall pick", PLAN({out: 0.67, cross: 0.67, doors: [[6, 10]], odd: true})), {page, T, wait} = A; await T(AH);
  await T(() => { H.clean(); zdTakeoff.S.undo.length = 0; zdTakeoff.refresh(); });
  const scr = (x, y) => T(([x, y]) => { const S = zdTakeoff.S, r = document.getElementById("stage").getBoundingClientRect(); return [r.left + (200 + x * 10) * S.view.s + S.view.tx, r.top + (150 + y * 10) * S.view.s + S.view.ty]; }, [x, y]);
  const st = () => T(() => { const Z = zdTakeoff, P = Z.P.proj, k = P.scales[Z.S.key].ptPerFt, len = i => +(i.pts.reduce((a, p, n) => n ? a + Math.hypot(p[0] - i.pts[n - 1][0], p[1] - i.pts[n - 1][1]) : 0, 0) / k).toFixed(2); return {w: P.items.filter(i => i.kind === "shape").map(i => [P.conds.find(c => c.id === i.cond).name, len(i), i.pts.length]), o: P.items.filter(i => i.kind === "open").map(i => [i.label, i.ow, i.oh]), c: P.conds.map(c => [c.name, c.t, c.h, c.unit]), toast: document.getElementById("toast").textContent}; });
  const pick = async (x, y, shift) => { const p = await scr(x, y); if (await T(() => zdTakeoff.S.tool) !== "wallpick") await T(() => zdTakeoff.setTool("wallpick")); await page.mouse.move(p[0] + 3, p[1] + 3); await page.mouse.move(p[0], p[1]); if (shift) await page.keyboard.down("Shift"); await page.mouse.down(); await page.mouse.up(); if (shift) await page.keyboard.up("Shift"); await wait(350); return st(); };
  const a = await pick(30, 0);
  ok(a.w.length === 1 && a.w[0][0] === 'Wall 8"' && near(a.w[0][1], 39.33, 0.06) && a.c[0][1] === 0.67 && !a.o.length, "the outer face of the top wall: 39.33 ft on its centre line, 8\" thick, in a wall item made for it (" + JSON.stringify([a.w, a.c]) + ")");
  const again = await pick(30, 0.67); ok(again.w.length === 1 && /already/.test(again.toast), "its other face: the same wall, not taken twice (" + again.toast + ")");
  const b = await pick(30, 30); ok(b.w.length === 2 && near(b.w[1][1], 39.33, 0.06) && b.o.length === 1 && near(b.o[0][1], 4, 0.05) && b.o[0][2] === 0 && /no height yet/.test(b.toast), "the bottom wall runs through its 4 ft doorway, which is put in with no height, and said (" + JSON.stringify([b.w[1], b.o, b.toast]) + ")");
  const c = await pick(5, 15); ok(c.w.length === 3 && c.w[2][0] === 'Wall 7"' && near(c.w[2][1], 8, 0.05) && near(c.c.find(x => x[0] === 'Wall 7"')[1], 0.583, 0.002), "a wall 7\" thick, 8 ft long: its own item (" + JSON.stringify(c.w[2]) + ")");
  await T(() => { H.clean(); const Z = zdTakeoff, c = H.C({name: "Masonry 8 in", type: "linear", unit: "cft", h: 10, t: 0.67}); Z.S.cond = c.id; Z.refresh(); });
  const d = await pick(0, 5, true); ok(d.w.length === 1 && d.w[0][0] === "Masonry 8 in" && near(d.w[0][1], 137.32, 0.2) && d.w[0][2] === 5 && d.o.length === 1, "Shift+click: the four outer walls as one closed run, 2 × (39.33 + 29.33) = 137.32 ft, in the 8\" condition picked (" + JSON.stringify([d.w, d.o]) + ")");
  await T(() => H.key("z")); await wait(150); const u = await st(); ok(!u.w.length && !u.o.length, "one Ctrl+Z takes the run and its opening back");
  const hv = await scr(30, 0); await T(() => zdTakeoff.setTool("wallpick")); await page.mouse.move(hv[0] + 2, hv[1] + 2); await page.mouse.move(hv[0], hv[1]); await wait(400); const h = await T(() => zdTakeoff.S.wpk && [zdTakeoff.S.wpk.pts.length, +zdTakeoff.S.wpk.t.toFixed(2)]);
  ok(h && h[0] === 2 && near(h[1], 0.67, 0.01), "the wall under the pointer is shown before the click (" + JSON.stringify(h) + ")");
  if (process.env.TK_SHOTS) await page.screenshot({path: path.join(process.env.TK_SHOTS, "wallpick.png")});
  await A.close();
};
PARTS.price = async browser => {
  const A = await open(browser, "Price", PDF1("plan.pdf", 800, 600, [[100, 100, 300, 100], [100, 107.5, 300, 107.5]])), {T} = A; await T(AH);
  const r = await T(() => { const Z = zdTakeoff, src = {rateSrc: "test", rateDate: "2026-12-30"}, bill = c => { const l = Z.billLines().find(x => x.c === c); return +(l.qty * l.rate).toFixed(2); }, out = {};
    H.clean(); const a = H.C(Object.assign({name: "Wall vol", type: "linear", unit: "ft", h: 10, t: 0.75, bq: "vol", rate: 300}, src)), it = H.I(a, "shape", [[100, 100], [300, 100]]), b = H.C(Object.assign({name: "Floor", rate: 50}, src)); H.I(b, "shape", H.R(0, 5, 10, 10)); const c = H.C({name: "No rate", type: "linear", unit: "ft", h: 10, t: 0.75}); H.I(c, "shape", [[100, 300], [300, 300]]);
    const rep = () => { const R = Z.reportBuild({grp: "cond", rows: "items"}), g = R.byCond.find(x => x.c === a); return [+g.amt.toFixed(2), +g.qty.toFixed(3), g.unit, +R.amt.toFixed(2)]; };
    out.plain = [bill(a), rep()]; const R = Z.reportBuild({}); out.floor = +R.byCond.find(x => x.c === b).amt.toFixed(2); out.none = [R.byCond.find(x => x.c === c).qty, R.byCond.find(x => x.c === c).unit];
    out.rows = R.groups.flatMap(g => g.rows).filter(x => x.c === a).map(x => [+x.qty.toFixed(3), x.unit, x.rate, +x.amt.toFixed(2)]);
    H.I(a, "open", [[150, 100], [180, 100]], {ow: 3, oh: 7}); it.nos = 2; out.door = [bill(a), rep()]; out.sum = Z.reportBuild({rows: "sum", grp: "page"}).amt; const d = document.createElement("div"); d.innerHTML = "<svg>" + Z.pageOverlaySvg(Z.S.fileId, 1, 1, 800, 600, {legend: "tl", lsz: "m", meas: true, lbl: false, mk: false, lcols: ["amt"]}) + "</svg>"; out.leg = [...d.querySelectorAll("text")].map(x => x.textContent); return out; });
  ok(near(r.plain[0], 45000) && near(r.plain[1][0], 45000), "20 ft × 10 × 0.75 = 150 cft at PKR 300: the report says 45,000 as the bill does, not 6,000 (" + JSON.stringify(r.plain) + ")");
  ok(r.rows.length === 1 && near(r.rows[0][0] * r.rows[0][2], r.rows[0][3]) && r.rows[0][1] === "cft", "…its line shows the 150 cft the rate is for, so quantity × rate = amount (" + JSON.stringify(r.rows) + ")");
  ok(near(r.door[0], 2 * 45000 - 3 * 7 * 0.75 * 300) && near(r.door[1][0], r.door[0]) && near(r.sum, r.door[0] + 5000), "Nos 2 and a 3 × 7 door: bill and report the same (" + JSON.stringify([r.door, r.sum]) + ")");
  ok(near(r.floor, 5000) && near(r.none[0], 20) && r.none[1] === "ft", "a floor in Sft and a wall with no rate read as before (" + JSON.stringify([r.floor, r.none]) + ")");
  ok(r.leg.includes("85,275.00"), "the legend on a marked-up page: the same amount (" + JSON.stringify(r.leg) + ")");
  await A.close();
};
PARTS.detail = async browser => {
  const w = (x0, y0, x1, y1, t) => [[x0, y0, x1, y0], [x0, y1, x1, y1], [x0, y0, x0, y1], [x1, y0, x1, y1]], A = await open(browser, "Detail", PDF1("plan.pdf", 800, 600, [...w(100, 100, 500, 107.5), ...w(100, 400, 300, 407.5)])), {T} = A; await T(AH);
  const r = await T(() => { const Z = zdTakeoff, P = Z.P.proj, out = {}; H.clean(); const len = () => +P.items.filter(i => i.wallAuto || i.blockAuto).reduce((a, i) => a + Math.hypot(i.pts[1][0] - i.pts[0][0], i.pts[1][1] - i.pts[0][1]) / 10, 0).toFixed(2);
    Z.wallsAgent({t: 0.75, page: true}); out.none = len(); H.clean(); P.viewports = {[Z.S.key]: [{id: "v1", name: "Detail A", r: [60, 360, 360, 460], ptPerFt: 20, text: "test"}]};
    const a = Z.wallsAgent({t: 0.75, page: true}); out.walls = [len(), a.detail]; out.th = Z.wallThicknesses(null).map(x => +x.len.toFixed(1)); H.clean(); P.viewports = {[Z.S.key]: [{id: "v1", name: "Detail A", r: [60, 360, 360, 460], ptPerFt: 10, text: "test"}]};
    Z.wallsAgent({t: 0.75, page: true}); out.same = len(); return out; });
  ok(near(r.none, 60), "no detail marked: 40 + 20 ft of 9\" wall, as before (" + r.none + ")");
  ok(near(r.walls[0], 40) && JSON.stringify(r.walls[1] || "").includes("Detail A"), "the 20 ft is a 4½\" wall 10 ft long in a detail at twice the scale: only the plan's 40 ft is measured, and the detail is named (" + JSON.stringify(r.walls) + ")");
  ok(near(r.same, 60), "a viewport at the page's own scale is measured (" + r.same + ")");
  await A.close();
};
PARTS.gap = async browser => {
  const S2 = (g, at) => { const x = at || 480, side = y => g ? [...DL("S-Beam", 0, y, x, y), ...DL("S-Beam", x + g, y, 720, y)] : DL("S-Beam", 0, y, 720, y), inn = y => g ? [...DL("S-Beam", 12, y, x, y), ...DL("S-Beam", x + g, y, 708, y)] : DL("S-Beam", 12, y, 708, y);
    return [...side(0), ...inn(12), ...DL("S-Beam", 0, 0, 0, 480), ...DL("S-Beam", 720, 0, 720, 480), ...DL("S-Beam", 0, 480, 720, 480), ...DL("S-Beam", 12, 12, 12, 468), ...DL("S-Beam", 708, 12, 708, 468), ...DL("S-Beam", 12, 468, 708, 468), ...DL("S-Beam", 354, 12, 354, 468), ...DL("S-Beam", 366, 12, 366, 468), ...DT("Text", 120, -40, 12, "BEAMS FRAMING LAYOUT PLAN"), ...DT("Text", 120, -70, 9, 'SLAB THICKNESS = 6"')]; };
  const run = async (n, g) => { const A = await open(browser, n, DXF("slab.dxf", S2(g))); await A.T(AH); const r = await A.T(() => { H.wipe(); const Z = zdTakeoff, r = Z.slabsAgent({page: true}), c = Z.P.proj.conds.find(x => /slab/i.test(x.name)); return {net: c ? +Z.condTotals(c).net.toFixed(2) : 0, err: r && r.error, gaps: r && r.gaps, log: H.log().slice(-700)}; }); await A.close(); return r; };
  const [a, b] = await Promise.all([run("Whole", 0), run("Break 9", 9)]), [c, d] = await Promise.all([run("Break 24", 24), run("Break 60", 60)]);
  ok(near(a.net, 2400, 1), "a 60 × 40 ft slab, its beam unbroken: 2,400 Sft (" + a.net + ")");
  ok(near(b.net, 2400, 10) && b.gaps && b.gaps.length, "a 9\" break in the perimeter beam: 2,400 Sft, not 1,121, and the break is said (" + JSON.stringify([b.net, b.gaps]) + ")");
  ok(near(c.net, 2400, 10), "a 2 ft break: the same (" + c.net + ")");
  ok(d.net < 1300 && /left out|open/i.test(JSON.stringify(d.gaps || "") + d.log) && d.gaps && d.gaps.some(x => x.open), "a 5 ft break is not closed, and the bay it leaves out is said (" + JSON.stringify([d.net, d.gaps]) + ")");
};
PARTS.doors = async browser => {
  const A = await open(browser, "Doors", APT()), {T} = A; await T(AH);
  const r = await T(async () => { const Z = zdTakeoff, P = Z.P.proj, out = {}, D = () => P.items.reduce((a, i) => { const c = P.conds.find(x => x.id === i.cond); return a + (c.type === "count" && /^(D\d|Doors)/.test(c.name) ? i.pts.length : 0); }, 0), by = () => { const o = {}; P.items.forEach(i => { const c = P.conds.find(x => x.id === i.cond); o[c.name] = (o[c.name] || 0) + i.pts.length; }); return o; };
    H.wipe(); await Z.agentCount("DOORS", "page", "type"); out.type = D(); await Z.agentCount("DOORS", "page", "mark"); out.mark = [D(), by()]; await Z.agentSwings(); out.swing = [D(), by(), H.log().slice(-500)];
    H.wipe(); await Z.agentSwings(); out.sw0 = D(); await Z.agentCount("DOORS", "page", "mark"); out.sw1 = [D(), by()];
    H.wipe(); await Z.agentCount("D1", "page", "mark"); out.d1 = D(); P.items[0].qa = "checked"; await Z.agentCount("DOORS", "page", "type"); out.part = [D(), by()]; await Z.agentCount("WINDOWS", "page", "mark"); out.win = H.nos(/^W/); return out; });
  ok(r.type === 8 && r.mark[0] === 8 && r.swing[0] === 8, "8 doors counted by type, then by mark, then by their swings: 8 in the bill, not 16 or 24 (" + JSON.stringify([r.type, r.mark, r.swing.slice(0, 2)]) + ")");
  ok(r.sw0 === 8 && r.sw1[0] === 8, "by their swings first, then by mark: 8 (" + JSON.stringify([r.sw0, r.sw1]) + ")");
  ok(r.d1 === 5 && r.part[0] === 8 && r.win > 0, "D1 counted and checked, then the doors by type: only the 3 not counted yet are added (" + JSON.stringify([r.d1, r.part, r.win]) + ")");
  const s = await T(async () => { const Z = zdTakeoff, P = Z.P.proj, by = () => { const o = {}; P.items.forEach(i => { const c = P.conds.find(x => x.id === i.cond); o[c.name] = (o[c.name] || 0) + i.pts.length; }); return o; };
    H.wipe(); await Z.agentCount("DOORS", "page", "type"); await Z.agentCount("DOORS", "page", "mark"); const b = [...document.querySelectorAll("[data-twin]")].pop(); if (b) b.click(); const swap = by(); Z.undoAny(); const back = by();
    H.wipe(); await Z.agentCount("D1", "page", "mark"); const c = H.C({name: "Doors", type: "count", unit: "Nos"}); H.I(c, "shape", P.items[0].pts.map(q => q.slice())); return {swap, back, chk: Z.validate().map(x => x.msg).filter(x => /counted twice/.test(x))}; });
  ok(JSON.stringify(s.swap) === '{"D1":5,"D2":2,"D3":1}' && JSON.stringify(s.back) === '{"Doors":8}', "“Count them by mark instead” moves them, one undo puts them back (" + JSON.stringify([s.swap, s.back]) + ")");
  ok(s.chk.length === 1 && /5 doors/.test(s.chk[0]), "an older project with the same 5 doors in two conditions: Check takeoff names both (" + s.chk.join("; ") + ")");
  const rv = await T(async () => { const Z = zdTakeoff, P = Z.P.proj, k = Z.S.key, old = Z.S.texts[k], by = () => { const o = {}; P.items.forEach(i => { const c = P.conds.find(x => x.id === i.cond); o[c.name] = (o[c.name] || 0) + i.pts.length; }); return o; };
    H.wipe(); await Z.agentCount("D1", "page", "mark"); Z.S.texts[k] = old.map(t => /^D-?1$/.test(t.s.trim()) ? Object.assign({}, t, {s: "D4"}) : t); await Z.agentCount("D4", "page", "mark"); const o = by(); Z.S.texts[k] = old; return o; });
  ok(rv.D1 === 5 && rv.D4 === 5, "a tag changed from D1 to D4 at the same place: another mark is another door, counted (" + JSON.stringify(rv) + ")");
  const cut = await T(async () => { const Z = zdTakeoff, k = Z.S.key, was = Z.LIM.lines, n = Z.S.geo[k].segs.length; Z.LIM.lines = 50; delete Z.S.geo[k]; await Z.indexPage(); const g = Z.S.geo[k], out = [n, g.segs.length, g.cut, document.getElementById("toast") ? document.getElementById("toast").textContent : document.body.innerText.match(/more than 50 lines[^\n]*/) + "", Z.validate().map(x => x.msg).filter(x => /not read/.test(x)).length]; Z.LIM.lines = was; delete Z.S.geo[k]; await Z.indexPage(); out.push(Z.S.geo[k].cut); return out; });
  ok(cut[1] === 50 && cut[2] === cut[0] - 50 && /not read/.test(cut[3]) && cut[4] === 1 && cut[5] === 0, "lines past the page's limit: their number said when the page opens and in Check takeoff (" + JSON.stringify(cut) + ")");
  const c = await T(() => { const Z = zdTakeoff, P = Z.P.proj; H.wipe(); const c = H.C({name: "Marks", type: "count", unit: "Nos"}), it = H.I(c, "shape", [[120, 120], [140, 120]], {qa: "checked", qaBy: "Tester"}); Z.S.cond = c.id; return [c.id, it.id]; });
  await T(id => { zdTakeoff.S.cond = id; zdTakeoff.setTool && zdTakeoff.setTool("count"); zdTakeoff.refresh(); }, c[0]); const at = await T(() => { const Z = zdTakeoff, v = Z.S.view, b = document.getElementById("stage").getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
  await A.page.mouse.click(at[0], at[1]); await A.wait(400); const m = await T(id => zdTakeoff.P.proj.items.filter(i => i.cond === id).map(i => [i.qa || "", i.pts.length]), c[0]);
  ok(m.length === 2 && m[0][0] === "checked" && m[0][1] === 2 && m[1][0] !== "checked" && m[1][1] === 1, "a mark clicked into a checked count starts a new one, to check; the checked one keeps its 2 (" + JSON.stringify(m) + ")");
  await A.close();
};
PARTS.symbols = async browser => {
  const R = (x, y, w, h) => [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]], L = [];   // 10 pt = 1 ft
  for (let i = 0; i < 8; i++) L.push(...R(100 + i * 80, 100, 80, 160));   // 8 parking bays, 8 × 16 ft, side by side
  for (let i = 0; i < 6; i++) L.push(...R(300, 400 + i * 20, 40, 5));      // 6 lights, 4 × 0.5 ft, 2 ft apart
  const A = await open(browser, "Symbols", PDF1("symbols.pdf", 1000, 700, L)), {T, page} = A; await T(AH); await T(() => { H.clean(); zdTakeoff.refresh(); });
  const title = re => page.waitForFunction(s => document.getElementById("dlgBack").classList.contains("on") && new RegExp(s).test(document.getElementById("dlgT").textContent), re, {timeout: 25000});
  const find = async (name, box, keep) => { await T(n => { const Z = zdTakeoff, c = Z.P.proj.conds.find(x => x.name === n) || H.C({name: n, type: "count", unit: "Nos"}); Z.S.cond = c.id; Z.refresh(); }, name); await T(b => { zdTakeoff.findSimilar(b); }, box); await title("Find similar"); await page.selectOption("#vsWhere", "page"); if (keep) await page.check("#vsKeep"); await page.click("#dlgOk");
    await page.waitForFunction(() => (document.getElementById("dlgBack").classList.contains("on") && /Check the matches/.test(document.getElementById("dlgT").textContent)) || /No other matches/.test(document.body.innerText), null, {timeout: 25000}); const on = await T(() => document.getElementById("dlgBack").classList.contains("on")); if (on) { await page.click("#dlgOk"); await A.wait(250); } return T(n => H.nos(new RegExp("^" + n + "$")), name); };
  const bays = await find("Bay", [97, 97, 183, 263], true), lights = await find("Light", [297, 397, 343, 408], true);
  ok(bays === 8, "8 parking bays 8 × 16 ft, side by side: 8, not 4 (" + bays + ")");
  ok(lights === 6, "6 lights 4 × 0.5 ft, 2 ft apart: 6, not 3 (" + lights + ")");
  await A.wait(6500); const b2 = await find("Bay", [97, 97, 183, 263]);
  ok(b2 === 8, "found again: still 8 (" + b2 + ")");
  await T(() => { H.wipe(); window.__s = null; zdTakeoff.symCount(zdTakeoff.symList(), {where: "page", thr: 0.82, rot: true}).then(r => { window.__s = r; }); });
  for (let i = 0; i < 2; i++) { await page.waitForFunction(() => window.__s || (document.getElementById("dlgBack").classList.contains("on") && /Check the matches/.test(document.getElementById("dlgT").textContent)), null, {timeout: 25000}); if (await T(() => !window.__s)) { await page.click("#dlgOk"); await A.wait(300); } }
  await page.waitForFunction(() => window.__s, null, {timeout: 20000}); const s = await T(() => window.__s.counted);
  ok(s.Bay === 8 && s.Light === 6, "My symbols counts both the same (" + JSON.stringify(s) + ")");
  await A.close();
};

/* ------------------------------------------------------------------ old projects keep their totals */
PARTS.old = async browser => {
  const {makePdf} = require("./takeoff_fixture.js"), O = JSON.parse(fs.readFileSync(path.join(__dirname, "takeoff_old_projects.json"), "utf8"));
  const A = await open(browser, "Old projects", {name: "plan.pdf", mimeType: "application/pdf", buffer: makePdf()}), {T, wait} = A;
  for (const p of O.projects) {
    console.log("“" + p.project.name + "” saved by " + O.made);
    await T(async txt => { await zdTakeoff.importProject(txt); document.getElementById("dlgCancel").click(); }, JSON.stringify(Object.assign({format: "zd-takeoff"}, p.project))); await wait(300);
    const r = await T(async () => { const Z = zdTakeoff, P = Z.P.proj, r = v => +(+v).toFixed(6), out = {conds: {}, bill: {}, boq: {}, v: P.v, n: P.items.length};
      P.conds.forEach(c => { const t = Z.condTotals(c); out.conds[c.name] = [r(t.gross), r(t.ded), r(t.net)].concat(["len", "area", "vol", "sarea", "per", "pd", "n"].map(q => { const x = Z.condQ(c, q); return x ? r(x.v) : null; })); });
      Z.billLines().forEach(l => { out.bill[l.c.name + (l.a ? " > " + l.a.name : "")] = [r(l.qty), l.unit, r(l.qty * (l.rate || 0))]; });
      if (P.zb) { const M = await Z.boqMod(), K = M.model(Z.boqApi()); P.zb.rows.filter(x => x.t === "item").forEach(x => { out.boq[x.no] = r(K.items.get(x.id).tot); }); }
      return out; });
    ok(r.v === p.project.v && r.n === p.project.items.length, "opened as version " + r.v + " with its " + r.n + " measurements");
    // the one figure a listed fault corrects: 3 doors with no height came off this wall's face area (never off its billed volume): 1,117.5 Sft → its whole face, 140.75 × 10 ft
    if (p.project.name === "Old agent project") { const w = Object.keys(p.totals.conds).find(n => /^Brick masonry 9/.test(n)); ok(p.totals.conds[w][4] === 1117.5 && near(r.conds[w][4], 1407.5), "openings with no height no longer come off the 9\" wall's face area: 1,117.5 → 1,407.5 Sft; its billed volume stays " + r.conds[w][2] + " cft"); p.totals.conds[w][4] = r.conds[w][4]; }
    for (const g of ["conds", "bill", "boq"]) { const a = p.totals[g], b = r[g], bad = Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).concat(Object.keys(b).filter(k => !(k in a))); if (Object.keys(a).length || Object.keys(b).length) ok(!bad.length, {conds: "every condition: gross, deducted, net, length, wall area, volume, perimeter, count", bill: "every bill line", boq: "every BOQ item"}[g] + " as saved (" + Object.keys(a).length + ")" + (bad.length ? " — differs: " + bad.map(k => k + " " + JSON.stringify(a[k]) + " → " + JSON.stringify(b[k])).join("; ").slice(0, 600) : "")); }
  }
  await A.close();
};

(async () => {
  if (!LIBS) { console.log("TK_LIBS needed — see the header"); process.exit(2); }
  const browser = await pw.chromium.launch();
  for (const n of want.length ? want : Object.keys(PARTS)) { if (!PARTS[n]) { ok(false, "no part named " + n); continue; } console.log("== " + n); await PARTS[n](browser); }
  await browser.close(); console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
