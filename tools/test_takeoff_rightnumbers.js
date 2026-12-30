#!/usr/bin/env node
/* Browser tests for wrong results found on 30-Dec-2026, each with its hand figure (every one failed before its fix):
     calc    a typical floor × N in the house BOQ; cut-outs that overlap or stick out of their area; an opening taller than its wall or
             with no height; the Excel Summary's Bill qty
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
