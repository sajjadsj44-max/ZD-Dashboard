#!/usr/bin/env node
/* Browser tests for PDF Takeoff typical floors (× N on a floor folder) and the bill with floors as columns:
     - a floor folder "Typical 1st to 8th" set to repeat × 8 (its menu → Repeats ×N…, the number read from its name; the Floors
       dialog's × box): areas, lengths, counts and the deductions inside it count 8 times — in the By page tree, condition totals,
       the measurement sheet (its own "× 8 floors" step), the bill, the Workbook's quantities (condQ), the legends, the Material
       tab, Excel (a "Floors ×" column inside each row's PRODUCT), CSV and the report; the labels on the drawing show one floor + ×8
     - a measurement with its own Nos > 1 inside a × N folder is warned about (folder menu, tree, sheet, Check before export)
     - Ctrl+Z / redo of × N, a reload keeps it, an old project without n (and n back to 1) gives the very same totals
     - the bill "floors as columns": one row per item (each floor's copy of a condition rolled into its item), a column per floor
       (× N in the header), "Not on a floor", Total; totals equal the normal bill; Excel "By floor (columns)" with SUM formulas
     - the floors sharing one condition (no copies): × N the same; a formula that is not a plain sum (Wall posts = ceil(L/100)):
       1 + 2 floor by floor, 2 on the whole bill — the −1 in a "Formula on the whole" column, so the total is still the bill's
     - export (.json) → import as a new project keeps n = 8 and every figure
     - × N on a floor named only by the sheet title (no folder): no per-floor copies of the conditions, the bill lines and the
       revision compare (R0 → R1) as before; × 1 removes the folder made for it; a long / double-spaced name; the Repeats dialog's
       own-conditions note; merge of a file whose folder has another × N (warned); the boundary label and quantity_totals with ×N

     python3 -m http.server 8765 &            # from the repo root
     TK_LIBS=<dir with pdfjs-dist/ and exceljs/> node tools/test_takeoff_typical.js

   Hand-worked figures (page 1 of the fixture: 9 pt = 1 ft). Ground floor (left box): Room Area 20 × 10 less a 4 × 5 cut-out = 180 Sft,
   Wall 30 ft, Wall Plaster 10 ft × H 10 = 100 Sft, Doors 2. "Typical 1st to 8th" (right box), one floor: Room Area 10 × 10 less 2 × 2 = 96,
   Wall 15, Wall Plaster 6 × 10 = 60, Doors 1 — × 8: 768, 120, 480, 8. Not on a floor (below both boxes): Room Area 5 × 4 = 20.
   Rates: Room Area 50 / Sft, Doors 1,000 / No. Room Area's assembly Floor tiles = A. */
const path = require("path"), os = require("os"), fs = require("fs");
let pw; try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const {makePdf} = require("./takeoff_fixture.js");
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/", LIBS = process.env.TK_LIBS || "";
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log("  ✓ " + m); } else { fails++; console.log("  ✗ " + m); } };
const near = (a, b, t) => typeof a === "number" && Math.abs(a - b) <= (t == null ? 0.001 : t);
const TYP = "Typical 1st to 8th";

(async () => {
  if (!LIBS) { console.log("TK_LIBS must hold pdfjs-dist and exceljs — see the header"); process.exit(2); }
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({viewport: {width: 1440, height: 900}, acceptDownloads: true}); await require("./zd_unlock")(ctx);
  await ctx.route(/cdn\.jsdelivr\.net/, r => {
    const u = r.request().url(), H = {"Access-Control-Allow-Origin": "*"};
    if (/pdf\.worker\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.worker.min.mjs"), contentType: "text/javascript", headers: H});
    if (/pdf\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.min.mjs"), contentType: "text/javascript", headers: H});
    if (/exceljs/.test(u)) return r.fulfill({path: path.join(LIBS, "exceljs/dist/exceljs.min.js"), contentType: "text/javascript", headers: H});
    return r.abort();
  });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/favicon/.test(m.text())) errors.push("console: " + m.text()); });
  const T = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms || 150);
  const ctxPick = (...p) => T(p => { let ok = true; p.forEach(t => { const it = [...document.querySelectorAll("#ctx .ci")].find(x => { const ct = x.querySelector(":scope > .ct"); return ct && ct.textContent.replace(/^✓ /, "") === t; }); if (!it) { ok = false; return; } it.click(); }); return ok; }, p);
  const ctxTexts = () => T(() => [...document.querySelectorAll("#ctx .ci > .ct")].map(x => x.textContent.replace(/^✓ /, "")));
  const ctxClose = () => T(() => { const m = document.getElementById("ctx"); if (m) m.classList.remove("on"); });
  /* the By page tree as {floor name: {condition name: quantity}}, from what is on screen */
  const tree = () => T(() => { const out = {}; let cur = null;
    document.querySelectorAll("#condList .ctree > *").forEach(el => { if (el.matches(".ctr.fl")) { cur = out[el.dataset.fl] = {}; return; } if (el.matches(".ctr")) { cur = null; return; }
      if (cur && el.matches(".crow")) cur[el.querySelector(".cn").textContent] = parseFloat(el.querySelector(".cq").textContent.replace(/,/g, "")); });
    return out; });
  /* every figure the totals come from, for an exact before / after compare */
  const totals = () => T(() => { const Z = zdTakeoff, P = Z.P.proj, fam = id => P.conds.filter(c => c.id === id || c.src === id).reduce((a, c) => a + Z.condTotals(c).net, 0);
    const BL = Z.billLines();
    return {A: fam("cA"), W: fam("cW"), Pl: fam("cP"), D: fam("cD"), amt: BL.reduce((a, l) => a + l.qty * (l.rate || 0), 0),
      bill: JSON.stringify(BL.map(l => [l.name, l.qty, l.rate || 0])), rows: JSON.stringify(P.items.map(i => Z.rowsOf(i, Z.qScale(i)))),
      vars: JSON.stringify(P.conds.map(c => Z.condVars(c))), cnt: JSON.stringify(P.conds.map(c => Z.condTotals(c)))}; });
  const itemOf = id => T(id => { const P = zdTakeoff.P.proj, it = P.items.find(i => i.id === id), c = it && P.conds.find(x => x.id === it.cond); return it ? {cond: c.id, name: c.name, src: c.src || "", fl: c.fl || ""} : null; }, id);
  const condOfItem = (id, fn) => T(([id, fn]) => { const Z = zdTakeoff, P = Z.P.proj, it = P.items.find(i => i.id === id), c = P.conds.find(x => x.id === it.cond); return new Function("Z", "c", "it", "return (" + fn + ")(Z, c, it);")(Z, c, it); }, [id, String(fn)]);
  const dl = async act => { const [d] = await Promise.all([page.waitForEvent("download", {timeout: 30000}), act()]); const f = path.join(os.tmpdir(), "tktyp_" + Date.now() + "_" + d.suggestedFilename()); await d.saveAs(f); return f; };
  const ExcelJS = require(path.join(LIBS, "exceljs"));
  const csvParse = t => t.replace(/^﻿/, "").split(/\r\n/).map(line => { const out = []; let cur = "", q = false;
    for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ",") { out.push(cur); cur = ""; } else cur += ch; }
    out.push(cur); return out; });

  await page.goto(URL, {waitUntil: "load"}); await wait(600);
  await page.click("#bNewProj"); await page.fill("#dlgName", "Typical"); await page.click("#dlgOk"); await wait(400);
  await page.setInputFiles("#fileIn", {name: "test-plans.pdf", mimeType: "application/pdf", buffer: makePdf()});
  await page.waitForFunction(() => zdTakeoff.S.page && zdTakeoff.P.proj.scales[zdTakeoff.S.key], null, {timeout: 20000});
  await T(() => { zdTakeoff.S.condView = "tree"; });

  const G = await T(() => { const Z = zdTakeoff, P = Z.P.proj, k = P.scales[Z.S.key].ptPerFt, f = Z.S.fileId;
    const C = (id, name, type, unit, o) => P.conds.push(Object.assign({id, name, type, unit, color: "#2a78d6", sw: 2, h: "", t: "", faces: 1, dedMin: 0}, o));
    C("cA", "Room Area", "area", "Sft", {rate: 50, rateSrc: "Test quote", rateDate: "2026-12-01", boq: "A-1", asm: [{id: "as1", name: "Floor tiles", unit: "Sft", f: "A", w: 0}]});
    C("cW", "Wall", "linear", "ft", {boq: "A-2"}); C("cP", "Wall Plaster", "linear", "Sft", {h: 10, boq: "A-3"}); C("cD", "Doors", "count", "Nos", {rate: 1000, rateSrc: "Test quote", rateDate: "2026-12-01", boq: "A-4"});
    const I = (id, cond, pts, kind) => P.items.push({id, cond, file: f, page: 1, kind: kind || "shape", nos: 1, pts});
    const R = (x, y, w, h) => [[x, y], [x + w * k, y], [x + w * k, y + h * k], [x, y + h * k]];
    I("a1", "cA", R(80, 150, 20, 10)); I("d1", "cA", R(90, 160, 4, 5), "ded"); I("w1", "cW", [[80, 380], [80 + 30 * k, 380]]); I("p1", "cP", [[80, 400], [80 + 10 * k, 400]]);
    I("a2", "cA", R(480, 150, 10, 10)); I("d2", "cA", R(490, 160, 2, 2), "ded"); I("w2", "cW", [[480, 380], [480 + 15 * k, 380]]); I("p2", "cP", [[480, 400], [480 + 6 * k, 400]]);
    I("a9", "cA", R(600, 450, 5, 4)); I("n1", "cD", [[100, 330], [140, 330], [520, 330]]);
    Z.S.cond = "cA"; Z.refresh(); return {k, pk: Z.S.key}; });
  await T(pk => { const Z = zdTakeoff; Z.floorSetBox(pk, "Ground floor", [40, 100, 400, 420]); Z.floorSetBox(pk, "Typical 1st to 8th", [440, 100, 800, 420]); Z.refresh(); }, G.pk); await wait(300);
  console.log("scale 1 ft = " + G.k.toFixed(3) + " pt");

  console.log("two floor folders, no repeat yet: as before");
  let t = await tree();
  ok(Object.keys(t).join("|") === "Ground floor|" + TYP + "|", "floor rows: Ground floor, " + TYP + ", No floor — " + JSON.stringify(Object.keys(t)));
  ok(near(t["Ground floor"]["Room Area"], 180) && near(t[TYP]["Room Area"], 96) && near(t[TYP].Wall, 15) && near(t[TYP]["Wall Plaster"], 60) && t[TYP].Doors === 1, `typical floor once: Room Area ${t[TYP]["Room Area"]}, Wall ${t[TYP].Wall}, Wall Plaster ${t[TYP]["Wall Plaster"]}, Doors ${t[TYP].Doors}`);
  ok((await itemOf("a2")).fl === TYP && (await itemOf("d2")).fl === TYP && (await itemOf("a9")).cond === "cA", "each floor its own copies (the cut-out with its room); the room below both boxes stays in Room Area");
  ok(await T(() => !document.querySelector("#condList .ctr.fl .flrep")), "no ×N tag on any floor row");
  const B0 = await totals();
  ok(near(B0.A, 296) && near(B0.W, 45) && near(B0.Pl, 160) && near(B0.D, 3) && near(B0.amt, 17800, 1e-6), `totals once: Room Area ${B0.A}, Wall ${B0.W}, Plaster ${B0.Pl}, Doors ${B0.D}, amount ${B0.amt}`);
  ok(await T(() => zdTakeoff.P.proj.items.every(i => zdTakeoff.rowsOf(i, zdTakeoff.qScale(i)).every(r => !("T" in r)))), "no row carries a floors factor");
  const cem0 = await T(() => { const Z = zdTakeoff, its = Z.P.proj.items.filter(i => { const c = Z.P.proj.conds.find(x => x.id === i.cond); return c && /Plaster/.test(c.name); });
    return Z.matFor(its).reduce((a, o) => a + ((o.r.mats || []).find(x => x.k === "cem") || {q: 0}).q, 0); });
  ok(cem0 > 0, "plaster cement once: " + cem0.toFixed(3) + " bags");

  console.log("the floor's menu → Repeats ×N… (8 read from the name)");
  await page.click(`#condList .ctr.fl[data-fl="${TYP}"] [data-flmenu]`); await wait(200);
  let mt = await ctxTexts();
  ok(mt.includes("Repeats ×N… — a typical floor measured once"), "the menu offers Repeats ×N…");
  ok(await ctxPick("Repeats ×N… — a typical floor measured once"), "picked"); await wait(250);
  ok(await page.isVisible("#dlgBack.on") && (await page.inputValue("#flRepN")) === "8", "the dialog offers 8 (1st to 8th): " + await page.inputValue("#flRepN").catch(() => "?"));
  await page.fill("#flRepN", "0"); await page.click("#dlgOk"); await wait(150);
  ok(/whole number from 1 to 999/.test(await page.textContent("#dlgErr")) && await page.isVisible("#dlgBack.on"), "0 is refused with a message, the dialog stays");
  await page.fill("#flRepN", "8"); await page.keyboard.press("Enter"); await wait(300);
  ok(await T(pk => zdTakeoff.P.proj.floors[pk].find(f => f.name === "Typical 1st to 8th").n === 8 && !("n" in zdTakeoff.P.proj.floors[pk].find(f => f.name === "Ground floor")), G.pk), "the folder holds n = 8 (Ground floor none)");
  ok(await T(t => { const el = document.querySelector(`#condList .ctr.fl[data-fl="${t}"] .flrep`); return !!el && el.textContent === "×8"; }, TYP), "its row in the tree shows ×8");
  const B8 = await totals();

  console.log("undo / redo of × N");
  await page.click("#bUndo"); await wait(300);
  let B = await totals();
  ok(await T(pk => !("n" in zdTakeoff.P.proj.floors[pk].find(f => f.name === "Typical 1st to 8th")), G.pk) && B.bill === B0.bill && B.rows === B0.rows && B.cnt === B0.cnt && B.vars === B0.vars, "undo: no repeat, every figure exactly as before");
  t = await tree(); ok(near(t[TYP]["Room Area"], 96) && await T(() => !document.querySelector("#condList .ctr.fl .flrep")), "the tree: 96 again, no ×8 tag");
  await page.click("#bRedo"); await wait(300);
  B = await totals(); ok(B.bill === B8.bill && near(B.amt, 58400, 1e-6) && await T(pk => zdTakeoff.P.proj.floors[pk].find(f => f.name === "Typical 1st to 8th").n === 8, G.pk), "redo: × 8 back (58,400)");

  console.log("everything in it counts 8 times");
  t = await tree();
  ok(near(t[TYP]["Room Area"], 768) && near(t[TYP].Wall, 120) && near(t[TYP]["Wall Plaster"], 480) && t[TYP].Doors === 8, `tree: Room Area ${t[TYP]["Room Area"]} (96 × 8), Wall ${t[TYP].Wall}, Wall Plaster ${t[TYP]["Wall Plaster"]}, Doors ${t[TYP].Doors}`);
  ok(near(t["Ground floor"]["Room Area"], 180) && near(t["Ground floor"].Wall, 30) && t["Ground floor"].Doors === 2 && near(t[""]["Room Area"], 20), "Ground floor and No floor unchanged");
  ok(near(B8.A, 968) && near(B8.W, 150) && near(B8.Pl, 580) && near(B8.D, 10) && near(B8.amt, 58400, 1e-6), `condition totals: Room Area ${B8.A} (180 + 768 + 20), Wall ${B8.W}, Plaster ${B8.Pl}, Doors ${B8.D}; amount ${B8.amt}`);
  ok(await condOfItem("a2", (Z, c) => { const t = Z.condTotals(c); return Math.abs(t.gross - 800) < 1e-6 && Math.abs(t.ded - 32) < 1e-6 && Math.abs(t.net - 768) < 1e-6; }), "the typical room: gross 800, the cut-out inside it −32 (2 × 2 × 8), net 768");
  ok(await T(() => { const Z = zdTakeoff, P = Z.P.proj, it = id => P.items.find(i => i.id === id), r = id => Z.rowsOf(it(id), Z.qScale(it(id)));
    const a = r("a2")[0], d = r("d2")[0], c = r(P.items.find(i => i.cond === P.conds.find(x => x.src === "cD" && x.fl === "Typical 1st to 8th").id).id)[0], one = Z.rowsOf(it("a2"), Z.qScale(it("a2")), true)[0];
    return a.T === 8 && Math.abs(a.qty - 800) < 1e-9 && d.T === 8 && Math.abs(d.qty + 32) < 1e-9 && c.T === 8 && c.qty === 8 && c.nos === 1 && !("T" in one) && Math.abs(one.qty - 100) < 1e-9; }),
    "rows: room 1 × 10 × 10 × 8 = 800, cut-out −32, the door count 1 × 8 = 8; one floor (labels) 100");
  ok(await condOfItem("a2", (Z, c) => { const q = (t) => (Z.condQ(c, t) || {}).v; return Math.abs(q("q") - 768) < 1e-9 && Math.abs(q("sarea") - 768) < 1e-9 && Math.abs(q("per") - 320) < 1e-9 && q("n") === 8; }), "Workbook quantities (condQ): area 768, perimeter 40 × 8 = 320, count of rooms 8");
  ok(await condOfItem("p2", (Z, c) => Math.abs(Z.condQ(c, "len").v - 48) < 1e-9 && Math.abs(Z.condQ(c, "area").v - 480) < 1e-9), "plaster: length 6 × 8 = 48 ft, area 480 Sft");
  { const P2 = await condOfItem("a2", (Z, c, it) => ({C: Z.condTotalsList(c, Z.P.proj.items.filter(i => i.cond === c.id)), I: Z.itemTotalsList(it, c, Z.itemScale(it))}));
    const g = (L, n) => ((L.find(x => x[0] === n) || [])[1] || "");
    ok(/768/.test(g(P2.C, "Area")) && /800/.test(g(P2.C, "Gross area")) && /320/.test(g(P2.C, "Perimeter")) && /^incl\. Typical 1st to 8th ×8/.test(g(P2.C, "Typical floors")), "Properties of the condition: area 768, gross 800, perimeter 320, “incl. Typical 1st to 8th ×8” — " + JSON.stringify(P2.C.slice(0, 4)));
    ok(/^× 8 — Typical 1st to 8th/.test(g(P2.I, "Typical floors")) && /^800\.000/.test(g(P2.I, "Quantity")) && /100/.test(g(P2.I, "Area")), "Properties of the room: Area 100 (one floor), Typical floors × 8, Quantity 800.000"); }
  ok(await T(() => zdTakeoff.paletteCmds().some(c => /^Repeats ×N of floor “Typical 1st to 8th”.*\(now ×8\)$/.test(c.t))), "Ctrl+K: Repeats ×N of floor “Typical 1st to 8th” (now ×8)");

  console.log("the measurement sheet: × 8 floors as its own step");
  await T(() => { zdTakeoff.rView("sheet"); zdTakeoff.renderSheet(); }); await wait(150);
  { const tx = await T(() => [...document.querySelectorAll('#sheet tr[data-item="a2"]')].map(r => r.textContent));
    ok(tx.length === 1 && /1 × 10\.000 × 10\.000 × 8 floors/.test(tx[0]) && /800\.000/.test(tx[0]), "room a2: 1 × 10.000 × 10.000 × 8 floors = 800.000");
    ok(/typical floor “Typical 1st to 8th” — × 8 floors/.test(tx[0]), "its note names the typical floor");
    ok(/· Typical 1st to 8th ×8 ·/.test(tx[0]), "its location reads “Typical 1st to 8th ×8”");
    ok(await T(() => [...document.querySelectorAll("#sheet tr.ch")].some(r => /Room Area — Typical 1st to 8th/.test(r.textContent) && /incl\. typical Typical 1st to 8th ×8/.test(r.textContent)) && ![...document.querySelectorAll("#sheet tr.ch")].some(r => /Ground floor/.test(r.textContent) && /incl\. typical/.test(r.textContent))), "its condition's heading: “incl. typical Typical 1st to 8th ×8” (Ground floor's none)");
    const td = await T(() => [...document.querySelectorAll('#sheet tr[data-item="d2"]')].map(r => r.textContent).join(""));
    ok(/× 8 floors/.test(td) && /32\.000/.test(td), "the cut-out: × 8 floors, 32.000");
    ok(await T(() => [...document.querySelectorAll("#sheet tr.tot")].some(r => /Total Room Area — Typical 1st to 8th/.test(r.textContent) && /768\.000/.test(r.textContent))), "its condition's total 768.000"); }

  console.log("the bill");
  await T(() => { zdTakeoff.rView("bill"); }); await wait(150);
  { const L = await T(() => zdTakeoff.billLines().map(l => ({n: l.name, k: l.kind, q: l.qty, c: l.c.fl || ""})));
    const g = (n, k, fl) => (L.find(l => l.n === n && l.k === k && l.c === fl) || {}).q;
    ok(near(g("Room Area — Typical 1st to 8th", "cond", TYP), 768) && near(g("Floor tiles", "asm", TYP), 768) && near(g("Doors — Typical 1st to 8th", "cond", TYP), 8) && near(g("Wall Plaster — Typical 1st to 8th", "cond", TYP), 480), "bill lines: Room Area 768, its Floor tiles 768, Doors 8, Wall Plaster 480");
    ok(await T(() => /incl\. typical Typical 1st to 8th ×8/.test(document.getElementById("bill").textContent)), "the line says it takes in Typical 1st to 8th ×8");
    ok(await T(() => /58,400\.00/.test(document.getElementById("bill").textContent)), "bill total 58,400.00"); }

  console.log("legends on the drawing");
  await T(pk => { zdTakeoff.floorLegendSplit(pk); }, G.pk); await wait(250);
  { const LG = await T(() => { const Z = zdTakeoff; return Z.P.proj.marks.filter(m => m.type === "legend").map(m => ({title: Z.legendTitle(m), rows: Z.legendRows(m).map(r => r.sec != null ? "§" + r.sec : (r.nm || r.c.name) + "=" + (+r.q).toFixed(2) + (r.per ? "/P" + (+r.per).toFixed(2) : ""))})); });
    ok(LG.length === 1 && LG[0].rows.join("|") === "§Ground floor|Room Area=180.00/P60.00|Wall=30.00|Wall Plaster=100.00|Doors=2.00|§Typical 1st to 8th ×8|Room Area=768.00/P320.00|Wall=120.00|Wall Plaster=480.00|Doors=8.00|§No floor|Room Area=20.00/P18.00",
      "one legend split by floor: the typical section titled ×8 with its quantities and perimeter × 8 — " + (LG[0] && LG[0].rows.join(" | "))); }
  await T(() => { const Z = zdTakeoff, P = Z.P.proj; P.marks = P.marks.filter(m => m.type !== "legend"); Z.refresh(); });
  await T(pk => { zdTakeoff.floorLegends(pk, "Typical 1st to 8th"); }, G.pk); await wait(250);
  { const LG = await T(() => { const Z = zdTakeoff; return Z.P.proj.marks.filter(m => m.type === "legend").map(m => ({title: Z.legendTitle(m), rows: Z.legendRows(m).map(r => (r.nm || r.c.name) + "=" + (+r.q).toFixed(2))})); });
    ok(LG.length === 1 && LG[0].title === "Takeoff Legend — Typical 1st to 8th ×8" && LG[0].rows.join("|") === "Room Area=768.00|Wall=120.00|Wall Plaster=480.00|Doors=8.00", "the floor's own legend: " + (LG[0] && LG[0].title + " · " + LG[0].rows.join(", "))); }
  await T(() => { const Z = zdTakeoff, P = Z.P.proj; P.marks = P.marks.filter(m => m.type !== "legend"); Z.refresh(); });

  console.log("labels on the drawing: one floor, then ×8");
  ok(await condOfItem("a2", (Z, c, it) => { const L = Z.capLines(it, c, Z.itemScale(it)); return L.some(s => / ×8$/.test(s) && /100/.test(s)) && !L.some(s => /800/.test(s)); }), "the typical room's label: its 100 Sft with ×8 (not 800)");
  ok(await condOfItem("w2", (Z, c, it) => Z.capLines(it, c, Z.itemScale(it)).some(s => / ×8$/.test(s))), "a run labelled by its length shows ×8 too");
  ok(await condOfItem("a1", (Z, c, it) => !Z.capLines(it, c, Z.itemScale(it)).some(s => /×\d/.test(s))), "Ground floor's labels: no ×");

  console.log("the Material tab");
  { const M = await T(() => { const Z = zdTakeoff, its = Z.P.proj.items.filter(i => { const c = Z.P.proj.conds.find(x => x.id === i.cond); return c && /Plaster/.test(c.name); });
      const F = Z.matFor(its), G2 = Z.matGroups("floor").map(g => ({name: g.name, Q: Z.matFor(g.its).filter(o => /Plaster/.test(o.c.name)).reduce((a, o) => a + o.Q, 0)}));
      return {Q: F.reduce((a, o) => a + o.Q, 0), cem: F.reduce((a, o) => a + ((o.r.mats || []).find(x => x.k === "cem") || {q: 0}).q, 0), G2}; });
    ok(near(M.Q, 580), "plaster quantity for materials 580 Sft (100 + 480)");
    ok(near(M.cem, cem0 * 580 / 160, 1e-6), `cement ${M.cem.toFixed(3)} bags = once × 580 / 160`);
    const gt = M.G2.find(g => g.name === "Typical 1st to 8th ×8"), gg = M.G2.find(g => g.name === "Ground floor");
    ok(gt && near(gt.Q, 480) && gg && near(gg.Q, 100), "By floor: “Typical 1st to 8th ×8” 480 Sft, Ground floor 100 Sft"); }
  await T(() => zdTakeoff.matShow("floor")); await wait(200);
  ok(await T(() => /Typical 1st to 8th ×8/.test(document.getElementById("matv").textContent) && /480\.000/.test(document.getElementById("matv").textContent)), "the Material view lists the typical floor ×8 with 480.000 Sft");
  await T(() => { zdTakeoff.rView("sheet"); });

  console.log("the report");
  { const R = await T(() => { const Z = zdTakeoff, r = Z.reportBuild({grp: "cond", rows: "items", cols: ["cond", "lbl", "nos", "qty", "unit"]}); return r.byCond.map(x => ({n: x.c.name, q: x.qty})); });
    const q = n => (R.find(x => x.n === n) || {}).q;
    ok(near(q("Room Area — Typical 1st to 8th"), 768) && near(q("Doors — Typical 1st to 8th"), 8) && near(q("Room Area — Ground floor"), 180), "report totals: typical room 768, doors 8, Ground floor 180"); }
  { const R = await T(() => zdTakeoff.reportBuild({grp: "floor", rows: "sum", cols: ["cond", "qty", "unit"]}).groups.map(g => ({n: g.name, rows: g.rows.map(r => r.c.name + "=" + r.qty)})));
    const g = R.find(x => x.n === "Typical 1st to 8th ×8");
    ok(g && R.some(x => x.n === "Ground floor") && g.rows.includes("Room Area — Typical 1st to 8th=768") && g.rows.includes("Doors — Typical 1st to 8th=8"), "grouped by floor: “Typical 1st to 8th ×8” with its 768 and 8 — " + R.map(x => x.n).join(" | ")); }

  console.log("Excel");
  { const f = await dl(() => T(() => { zdTakeoff.exportExcel(); })), wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(f);
    const ms = wb.getWorksheet("Measurement"), hr = ms.getRow(4).values, cT = hr.indexOf("Floors ×");
    ok(cT === 12, "Measurement: a “Floors ×” column (L): " + cT);
    const rowsBy = (rx) => { const out = []; ms.eachRow(r => { if (rx.test(String(r.getCell(2).value || ""))) out.push(r); }); return out; };
    const ra = rowsBy(/^area × 8 floors \(Typical 1st to 8th\)/), rd = rowsBy(/^Ded\. void × 8 floors/), rp = rowsBy(/^run × 8 floors/);
    const fq0 = r => r && r.getCell(8).value;
    ok(ra.length === 1 && ra[0].getCell(12).value === 8 && /^PRODUCT\(D\d+:G\d+,L\d+\)$/.test(fq0(ra[0]).formula) && near(fq0(ra[0]).result, 800, 1e-9), "the typical room: Floors × 8, Qty = PRODUCT(D:G,L) = 800" + (ra[0] ? " (" + fq0(ra[0]).formula + ")" : ""));
    ok(ra[0] && ra[0].getCell(10).value === "Typical 1st to 8th ×8", "its Location “Typical 1st to 8th ×8”: " + (ra[0] && ra[0].getCell(10).value));
    { let hd = null; ms.eachRow(r => { if (/^A-1 — Room Area — Typical 1st to 8th \(Sft\)/.test(String(r.getCell(2).value || ""))) hd = r.getCell(2).value; }); ok(hd && / — incl\. typical Typical 1st to 8th ×8$/.test(hd), "its condition's heading says incl. typical … ×8: " + hd); }
    ok(rd.length === 1 && /^-PRODUCT\(D\d+:G\d+,L\d+\)$/.test(fq0(rd[0]).formula) && near(fq0(rd[0]).result, -32, 1e-9), "its cut-out: −PRODUCT(…,L) = −32");
    ok(rp.length === 2 && rp.some(r => near(fq0(r).result, 120, 1e-9)) && rp.some(r => near(fq0(r).result, 480, 1e-9) && r.getCell(7).value === 10), "typical wall 15 × 8 = 120, plaster 1 × 6 × 10 × 8 = 480");
    { let tot = null; ms.eachRow(r => { if (r.getCell(2).value === "Total Room Area — Typical 1st to 8th") tot = r.getCell(8).value; }); ok(tot && /^SUM\(H\d+:H\d+\)$/.test(tot.formula) && near(tot.result, 768, 1e-9), "its total SUM = 768"); }
    { const dr = []; ms.eachRow(r => { const q = r.getCell(8).value; if (/^Doors/.test(String(r.getCell(2).value || "")) && r.getCell(12).value === 8) dr.push(q); }); ok(dr.length === 1 && near(dr[0].result, 8, 1e-9), "the typical door count: Nos 1 × 8 = 8"); }
    { let gf = null; ms.eachRow(r => { if (/^area$/.test(String(r.getCell(2).value || "")) && r.getCell(3).value && near((r.getCell(8).value || {}).result, 200, 1e-9)) gf = r; }); ok(gf && gf.getCell(12).value == null && /^PRODUCT\(D\d+:G\d+\)$/.test(gf.getCell(8).value.formula), "a Ground floor room: no floors factor, PRODUCT(D:G) as before"); }
    const bl = wb.getWorksheet("Bill"); let rt = null, tt = null; bl.eachRow(r => { if (r.getCell(3).value === "Room Area — Typical 1st to 8th") rt = r; if (r.getCell(3).value === "Total") tt = r; });
    ok(rt && near(rt.getCell(5).value, 768, 1e-6) && tt && near(tt.getCell(8).value.result, 58400, 1e-6), "Bill sheet: the typical room 768, total amount 58,400");
    const lc = wb.getWorksheet("By location"); let lt = 0; lc.eachRow(r => { if (r.getCell(1).value === "Typical 1st to 8th ×8") lt++; });
    ok(lt >= 4, "By location: the typical floor's lines under “Typical 1st to 8th ×8” (" + lt + ")");
    const sm = wb.getWorksheet("Summary"); let st = null; sm.eachRow(r => { if (r.getCell(1).value === "Room Area — Typical 1st to 8th") st = r.getCell(2).value; });
    ok(st && /^Measurement!H\d+$/.test(st.formula) && near(st.result, 768, 1e-9), "Summary: the typical room 768 (linked to the Measurement total)");
    const fc = wb.getWorksheet("By floor (columns)");
    ok(!!fc, "a “By floor (columns)” sheet");
    if (fc) {
      const h = fc.getRow(1).values.slice(1);
      ok(h.join("|") === "S.No|BOQ code|Item|Ground floor|Typical 1st to 8th ×8|Not on a floor|Total|Unit|Rate PKR|Amount PKR", "its columns: " + h.join(" | "));
      ok(fc.views && fc.views[0] && fc.views[0].state === "frozen" && fc.views[0].ySplit === 1, "the header row frozen");
      const R = {}; fc.eachRow((r, n) => { const s = String(r.getCell(3).value || "").trim(); if (n > 1 && s && !/^One line/.test(s)) R[s] = r; });
      const v = (n, c) => { const x = R[n] && R[n].getCell(c).value; return x && typeof x === "object" ? x : x; };
      ok(Object.keys(R).join("|") === "Room Area|Floor tiles|Wall|Wall Plaster|Doors|Total", "one row per item (each floor's copy rolled into it): " + Object.keys(R).join(", "));
      ok(v("Room Area", 4) === 180 && v("Room Area", 5) === 768 && v("Room Area", 6) === 20 && v("Room Area", 7).formula === "SUM(D2:F2)" && near(v("Room Area", 7).result, 968, 1e-9), "Room Area: 180 | 768 | 20, Total =SUM(D2:F2) 968");
      ok(typeof v("Wall", 4) === "number" && v("Wall", 4) === 30 && v("Wall", 5) === 120 && v("Wall", 6) === 0 && near(v("Wall", 7).result, 150, 1e-9), "Wall: 30 | 120 | 0 = 150 (numbers, not text)");
      ok(v("Doors", 4) === 2 && v("Doors", 5) === 8 && near(v("Doors", 7).result, 10, 1e-9) && v("Doors", 8) === "Nos" && v("Doors", 9) === 1000 && /^G\d+\*I\d+$/.test(v("Doors", 10).formula) && near(v("Doors", 10).result, 10000, 1e-9), "Doors: 2 | 8 = 10 Nos × 1,000 = 10,000 (Amount = G × I)");
      ok(v("Floor tiles", 5) === 768 && near(v("Wall Plaster", 7).result, 580, 1e-9), "Floor tiles 768 on the typical floor; Wall Plaster 580");
      ok(/^SUM\(J2:J6\)$/.test(v("Total", 10).formula) && near(v("Total", 10).result, 58400, 1e-6), "grand total =SUM(J2:J6) 58,400 — the Bill sheet's");
    }
  }
  console.log("CSV");
  { const f = await dl(() => T(() => { zdTakeoff.exportCsv(); })), rows = csvParse(fs.readFileSync(f, "utf8")), h = rows[0], ci = h.indexOf("Floors ×"), qi = h.indexOf("Qty");
    const a = rows.find(r => /^area × 8 floors/.test(r[2] || ""));
    ok(ci > 0 && a && a[ci] === "8" && a[qi] === "800.000", "a “Floors ×” column; the typical room 800.000 with 8");
    ok(rows.some(r => r[2] === "Total Room Area — Typical 1st to 8th" && r[qi] === "768.000"), "its total 768.000"); }

  console.log("the bill with floors as columns");
  await T(() => { zdTakeoff.rView("bill"); }); await wait(150);
  ok(await T(() => !!document.querySelector('#billGrp option[value="fcols"]') && document.getElementById("billGrp").value === ""), "a layout option “floors as columns”; the bill opens as before (no grouping)");
  const normalTot = await T(() => { const t = [...document.querySelectorAll("#bill tr.tot")].pop(); return t ? t.textContent : ""; });
  await page.selectOption("#billGrp", "fcols"); await wait(200);
  { const H = await T(() => [...document.querySelectorAll("#bill table.flcols thead th")].map(th => th.textContent));
    ok(H.join("|") === "Item|Ground floor|Typical 1st to 8th×8|Not on a floor|Total|Unit|Rate|Amount PKR", "columns: " + H.join(" | "));
    const R = await T(() => [...document.querySelectorAll("#bill table.flcols tbody tr:not(.tot)")].map(tr => [...tr.children].map(td => td.textContent.trim())));
    ok(R.length === 5 && R.map(r => r[0].replace(/^\d+\.\s*/, "").replace(/^↳\s*/, "").replace(/^A-\d\s*/, "")).join("|") === "Room Area|Floor tiles|Wall|Wall Plaster|Doors", "one row per item: " + R.map(r => r[0]).join(" | "));
    ok(R[0].slice(1, 5).join("|") === "180.000|768.000|20.000|968.000" && R[0][7] === "48,400.00", "Room Area: 180.000 | 768.000 | 20.000 → 968.000 Sft, 48,400.00");
    ok(R[4].slice(1, 5).join("|") === "2|8|—|10" && R[4][7] === "10,000.00", "Doors: 2 | 8 | — → 10, 10,000.00");
    const gt = await T(() => { const t = document.querySelector("#bill table.flcols tr.tot"); return t ? t.textContent : ""; });
    ok(/58,400\.00/.test(gt) && /58,400\.00/.test(normalTot), "grand total 58,400.00 — the same as the bill without columns"); }
  ok(await T(() => { const Z = zdTakeoff, F = Z.billFloorCols(), BL = Z.billLines(), fam = c => c.flpk && c.src ? c.src : c.id, by = new Map();
    BL.forEach(l => { const k = fam(l.c) + "|" + l.kind + "|" + l.unit; by.set(k, (by.get(k) || 0) + l.qty); });
    return F.rows.every(r => { const k = r.k.split("|"), w = by.get(k[0] + "|" + k[1] + "|" + k[3]); return Math.abs(r.tot - w) < 1e-9 && Math.abs(r.tot - r.whole) < 1e-9; }) && Math.abs(F.amt - BL.reduce((a, l) => a + l.qty * (l.rate || 0), 0)) < 1e-9; }),
    "every row's total equals the normal bill's lines of its item; the amounts are the same");
  await page.selectOption("#billGrp", "floor"); await wait(200);
  ok(await T(() => [...document.querySelectorAll("#bill tr.grp")].some(r => r.textContent === "Typical 1st to 8th ×8")), "grouped by floor: the section says “Typical 1st to 8th ×8”");
  await page.selectOption("#billGrp", ""); await wait(150);

  console.log("the floors sharing one condition, and a formula that is not a plain sum (Wall posts = ceil(L/100))");
  await T(pk => { const Z = zdTakeoff; Z.mutate(() => { Z.P.proj.conds.filter(c => c.id === "cW" || c.src === "cW").forEach(c => { c.asm = [{id: "as2", name: "Wall posts", unit: "Nos", f: "ceil(L/100)", w: 0}]; }); }, "Wall posts"); Z.floorShareSet(pk, true); Z.refresh(); }, G.pk); await wait(300);
  { const S2 = await totals(), t2 = await tree();
    ok(await T(() => !zdTakeoff.P.proj.conds.some(c => c.flpk)) && near(S2.A, 968) && near(S2.W, 150) && near(S2.Pl, 580) && near(S2.D, 10) && near(S2.amt, 58400, 1e-6), `one condition for all floors (no copies): still Room Area ${S2.A} (968), Wall ${S2.W}, Plaster ${S2.Pl}, Doors ${S2.D}, amount ${S2.amt}`);
    ok(t2[TYP] && near(t2[TYP]["Room Area"], 768) && near(t2[TYP].Wall, 120) && t2[TYP].Doors === 8 && near(t2["Ground floor"]["Room Area"], 180), "the tree's typical floor: Room Area 768, Wall 120, Doors 8 (Ground floor 180)");
    const F = await T(() => { const Z = zdTakeoff, F = Z.billFloorCols(), BL = Z.billLines(), p = F.rows.find(r => r.name === "Wall posts") || {};
      return {cols: F.cols.map(c => c.name + (c.rep ? " " + c.rep : "")), posts: p.q, tot: p.tot, bill: (BL.find(l => l.name === "Wall posts") || {}).qty,
        same: F.rows.every(r => Math.abs(r.tot - r.whole) < 1e-9) && Math.abs(F.amt - BL.reduce((a, l) => a + l.qty * (l.rate || 0), 0)) < 1e-9}; });
    ok(F.cols.join("|") === "Ground floor|Typical 1st to 8th ×8|Not on a floor|Formula on the whole", "a last column “Formula on the whole”: " + F.cols.join(" | "));
    ok(F.bill === 2 && JSON.stringify(F.posts) === "[1,2,0,-1]" && F.tot === 2, `Wall posts: the bill on the whole 150 ft → 2; floor by floor 1 (30 ft) + 2 (120 ft) = 3, so −1 on the whole → total 2 — ${JSON.stringify(F.posts)} = ${F.tot}, bill ${F.bill}`);
    ok(F.same, "every row's total is still the bill's; the amount the same");
    await page.selectOption("#billGrp", "fcols"); await wait(200);
    const H2 = await T(() => [...document.querySelectorAll("#bill table.flcols thead th")].map(th => th.textContent));
    const pr = await T(() => { const tr = [...document.querySelectorAll("#bill table.flcols tbody tr")].find(r => /Wall posts/.test(r.children[0].textContent)); return tr ? [...tr.children].map(td => td.textContent.trim()) : null; });
    ok(H2.includes("Formula on the whole") && pr && pr.slice(1, 6).join("|") === "1|2|—|-1|2", "the Bill: Wall posts 1 | 2 | — | -1 → 2 — " + (pr && pr.join(" | ")));
    ok(await T(() => /58,400\.00/.test((document.querySelector("#bill table.flcols tr.tot") || {}).textContent || "")), "its grand total still 58,400.00");
    await page.selectOption("#billGrp", ""); await wait(150); }
  await page.click("#bUndo"); await wait(250); await page.click("#bUndo"); await wait(300);
  B = await totals();
  ok(B.bill === B8.bill && B.cnt === B8.cnt && B.rows === B8.rows && await T(() => zdTakeoff.P.proj.conds.some(c => c.flpk) && !zdTakeoff.P.proj.conds.some(c => (c.asm || []).some(a => a.name === "Wall posts"))), "Ctrl+Z twice: each floor its own conditions again, no Wall posts, every figure as before");

  console.log("a measurement with its own Nos inside the ×8 floor: warned, not blocked");
  await T(() => { const Z = zdTakeoff; Z.mutate(() => { Z.P.proj.items.find(i => i.id === "w2").nos = 2; }, "Nos 2"); Z.refresh(); }); await wait(200);
  ok(await condOfItem("w2", (Z, c) => Math.abs(Z.condTotals(c).net - 240) < 1e-9), "still counted: 15 × 2 × 8 = 240 ft");
  ok(await T(t => { const el = document.querySelector(`#condList .ctr.fl[data-fl="${t}"] .flrep`); return !!el && el.textContent === "×8 ⚠" && /counted twice/.test(el.title); }, TYP), "the tree's ×8 tag gets ⚠ with a tooltip");
  await page.click(`#condList .ctr.fl[data-fl="${TYP}"] [data-flmenu]`); await wait(200);
  mt = await ctxTexts();
  ok(mt.includes("Repeats ×N… (now ×8)") && mt.some(x => /^⚠ 1 here also has a Nos of its own \(× Nos × 8\) — select to check$/.test(x)), "the floor menu: Repeats (now ×8) and the warning: " + mt.filter(x => /⚠|Repeats/.test(x)).join(" / "));
  await ctxPick(mt.find(x => /^⚠ 1 here/.test(x)) || "?"); await wait(250);
  ok(await T(() => zdTakeoff.S.sel === "w2"), "the warning selects it");
  ok(await T(() => zdTakeoff.validate().some(x => x.lvl === "WARNING" && /Typical 1st to 8th \(× 8 floors\): 1 measurement has a Nos of its own too/.test(x.msg) && /counted Nos × 8/.test(x.msg))), "Check before export warns");
  await T(() => { zdTakeoff.rView("sheet"); zdTakeoff.renderSheet(); }); await wait(100);
  ok(await T(() => /its own Nos 2 too — check it is not counted twice/.test(document.querySelector('#sheet tr[data-item="w2"]').textContent)), "the sheet's line says so");
  await page.click(`#condList .ctr.fl[data-fl="${TYP}"] [data-flmenu]`); await wait(200); await ctxPick("Repeats ×N… (now ×8)"); await wait(250);
  ok(await T(() => /⚠ 1 measurement in this floor also has a Nos of its own/.test((document.querySelector("#dlgB .warn") || {}).textContent || "")) && (await page.inputValue("#flRepN")) === "8", "the Repeats dialog warns too, and shows 8");
  await page.click("#dlgCancel"); await wait(150);
  await page.click("#bUndo"); await wait(250);
  ok(await T(() => zdTakeoff.P.proj.items.find(i => i.id === "w2").nos === 1) && !(await T(() => zdTakeoff.validate().some(x => /Nos of its own too/.test(x.msg)))), "Ctrl+Z: Nos back to 1, no warning");

  console.log("the Floors dialog: × box");
  await page.click("#condList .ctr.pg [data-flfind]"); await wait(400);
  ok((await page.inputValue('#dlgB [data-flrep="1"]')) === "8" && (await page.inputValue('#dlgB [data-flrep="0"]')) === "1", "each folder's repeats in the list: 1 and 8");
  await page.fill('#dlgB [data-flrep="1"]', "4"); await page.dispatchEvent('#dlgB [data-flrep="1"]', "change"); await wait(250);
  ok(await T(pk => zdTakeoff.P.proj.floors[pk].find(f => f.name === "Typical 1st to 8th").n === 4, G.pk) && near((await totals()).A, 180 + 96 * 4 + 20), "set to 4 in the dialog: Room Area 180 + 384 + 20");
  await page.fill('#dlgB [data-flrep="1"]', "1000"); await page.dispatchEvent('#dlgB [data-flrep="1"]', "change"); await wait(200);
  ok(/whole number from 1 to 999/.test(await page.textContent("#dlgErr")) && (await page.inputValue('#dlgB [data-flrep="1"]')) === "4", "1000 refused, the box back to 4");
  await page.fill('#dlgB [data-flrep="1"]', "8"); await page.dispatchEvent('#dlgB [data-flrep="1"]', "change"); await wait(200);
  await page.click("#dlgCancel"); await wait(150);
  ok(near((await totals()).amt, 58400, 1e-6), "back to × 8");

  console.log("a reload keeps × N");
  await T(() => zdTakeoff.flushSave ? zdTakeoff.flushSave() : zdTakeoff.save()); await wait(600);
  await page.reload({waitUntil: "load"}); await page.waitForFunction(() => window.zdTakeoff && zdTakeoff.P.proj && zdTakeoff.P.proj.items.length && zdTakeoff.S.page, null, {timeout: 30000}); await wait(800);
  await T(() => { zdTakeoff.S.condView = "tree"; zdTakeoff.refresh(); }); await wait(200);
  B = await totals();
  ok(await T(pk => zdTakeoff.P.proj.floors[pk].find(f => f.name === "Typical 1st to 8th").n === 8, G.pk) && B.bill === B8.bill && near(B.amt, 58400, 1e-6), "after the reload: n = 8, the bill as before (58,400)");
  t = await tree(); ok(near(t[TYP]["Room Area"], 768), "the tree: 768");

  console.log("export → import keeps × N");
  { const f = await dl(() => T(() => { zdTakeoff.exportJson(); })), txt = fs.readFileSync(f, "utf8"), o = JSON.parse(txt), L = (o.floors || {})[G.pk] || [];
    ok((L.find(x => x.name === TYP) || {}).n === 8 && L.some(x => x.name === "Ground floor" && !("n" in x)), "the exported project file holds n: 8 on “" + TYP + "” (none on Ground floor)");
    const pid0 = await T(() => zdTakeoff.P.proj.id);
    const lvl = await T(async t => { const r = await zdTakeoff.importProject(t); return r && r.lvl; }, txt).catch(e => "threw: " + e.message); await wait(500);
    const rows = await T(() => ((zdTakeoff.S.lastImport || {}).rows || []).filter(r => r.st !== "PASS").map(r => r.what + ": " + r.st + " " + (r.note || "")));
    if (await page.isVisible("#dlgBack.on")) { await page.click("#dlgCancel"); await wait(200); }
    await T(() => { zdTakeoff.S.condView = "tree"; zdTakeoff.refresh(); }); await wait(200);
    B = await totals();
    ok(lvl !== "FAIL" && !/^threw/.test(lvl) && !rows.some(r => /Floor folders/.test(r)), "imported, the floor folders checked: " + lvl + (rows.length ? " — " + rows.join(" · ") : ""));
    ok(await T(p => zdTakeoff.P.proj.id !== p, pid0) && await T(pk => (zdTakeoff.P.proj.floors[pk].find(f => f.name === "Typical 1st to 8th") || {}).n === 8, G.pk) && B.bill === B8.bill && near(B.amt, 58400, 1e-6), "the imported project (a new one): n = 8, the bill as before (58,400)");
    t = await tree(); ok(near(t[TYP]["Room Area"], 768) && await T(t => { const el = document.querySelector(`#condList .ctr.fl[data-fl="${t}"] .flrep`); return !!el && el.textContent === "×8"; }, TYP), "its tree: 768 under the ×8 floor"); }

  console.log("old projects: no n, the very same totals");
  ok(await T(() => { const Z = zdTakeoff, rep = [], p = {files: [{id: "F", name: "x.pdf", pages: 1}], floors: {"F:1": [{id: "a", name: "A", r: null}, {id: "b", name: "B", r: null, n: "8"}, {id: "c", name: "C", r: null, n: 2.5}, {id: "d", name: "D", r: null, n: 1}, {id: "e", name: "E", r: null, n: 0}]}};
    Z.migrate(p, rep); const L = p.floors["F:1"];
    return !("n" in L[0]) && L[1].n === 8 && !("n" in L[2]) && !("n" in L[3]) && !("n" in L[4]) && rep.filter(m => /repeat count/.test(m)).length === 2; }), "on load: a folder without n stays without; \"8\" → 8; 2.5 and 0 dropped with a note; 1 dropped silently");
  await T(pk => zdTakeoff.floorRepSet(pk, "Typical 1st to 8th", 1), G.pk); await wait(200);
  B = await totals();
  ok(await T(pk => !("n" in zdTakeoff.P.proj.floors[pk].find(f => f.name === "Typical 1st to 8th")), G.pk) && B.bill === B0.bill && B.rows === B0.rows && B.cnt === B0.cnt && B.vars === B0.vars && B.amt === B0.amt, "Repeats back to 1: n removed, every quantity identical to before (exactly)");
  ok(await T(() => { const Z = zdTakeoff, P = Z.P.proj, o = JSON.parse(JSON.stringify({files: P.files, conds: P.conds, items: P.items, floors: P.floors, scales: P.scales, sheets: P.sheets}));
    Object.values(o.floors).forEach(L => L.forEach(f => { delete f.n; })); Z.migrate(o); return Object.values(o.floors).every(L => L.every(f => !("n" in f))); }), "an old project's floor folders read in without n");
  await T(pk => zdTakeoff.floorRepSet(pk, "Typical 1st to 8th", 8), G.pk); await wait(150);
  ok(near((await totals()).amt, 58400, 1e-6), "× 8 again by floorRepSet");

  /* review fixes (the reviewer's probes): × N on a floor met only on the sheet's title, a long name, the boundary label, the agent's
     totals by floor, the merge of a file whose folder has another × N. A new project: page 1 = sheet A-101 R0 "Typical 3rd to 10th"
     (Room Area 10 × 10 = 100, Wall 15), page 2 = "Ground floor" (Room Area 20 × 10 = 200, Wall 30), page 3 = A-101 R1 (Room Area 10 × 12 = 120) */
  console.log("× N on a floor named only by the sheet title (no folder): no copies of the conditions, the bill lines as before, revisions still paired");
  const TY3 = "Typical 3rd to 10th";
  await T(() => { document.getElementById("bNewProj").click(); }); await wait(250); await page.fill("#dlgName", "Typical sheet floor"); await page.click("#dlgOk"); await wait(400);
  await page.setInputFiles("#fileIn", {name: "test-plans.pdf", mimeType: "application/pdf", buffer: makePdf()});
  await page.waitForFunction(() => zdTakeoff.P.proj.name === "Typical sheet floor" && zdTakeoff.P.proj.files.length && zdTakeoff.S.page && zdTakeoff.P.proj.scales[zdTakeoff.S.key], null, {timeout: 20000});
  const H = await T(TY3 => { const Z = zdTakeoff, P = Z.P.proj, k = P.scales[Z.S.key].ptPerFt, f = Z.S.fileId, pk1 = Z.S.key, pk2 = f + ":2", pk3 = f + ":3";
    P.scales[pk2] = JSON.parse(JSON.stringify(P.scales[pk1])); P.scales[pk3] = JSON.parse(JSON.stringify(P.scales[pk1]));
    const C = (id, name, type, unit, o) => P.conds.push(Object.assign({id, name, type, unit, color: "#2a78d6", sw: 2, h: "", t: "", faces: 1, dedMin: 0}, o));
    C("cA", "Room Area", "area", "Sft", {rate: 50, rateSrc: "Test quote", rateDate: "2026-12-01", boq: "A-1"}); C("cW", "Wall", "linear", "ft", {boq: "A-2"});
    const I = (id, cond, pg, pts) => P.items.push({id, cond, file: f, page: pg, kind: "shape", nos: 1, pts});
    const R = (x, y, w, h) => [[x, y], [x + w * k, y], [x + w * k, y + h * k], [x, y + h * k]];
    I("a2", "cA", 1, R(480, 150, 10, 10)); I("w2", "cW", 1, [[480, 380], [480 + 15 * k, 380]]); I("a1", "cA", 2, R(80, 150, 20, 10)); I("w1", "cW", 2, [[80, 380], [80 + 30 * k, 380]]); I("a3", "cA", 3, R(480, 150, 10, 12));
    P.sheets = P.sheets || {}; P.sheets[pk1] = {no: "A-101", rev: "R0", floor: TY3}; P.sheets[pk2] = {floor: "Ground floor"}; P.sheets[pk3] = {no: "A-101", rev: "R1", floor: TY3};
    Z.save(); Z.refresh(); return {pk1, pk2, pk3}; }, TY3);
  await wait(300);
  const snapH = () => T(() => { const Z = zdTakeoff, P = Z.P.proj, pg = n => P.items.filter(i => i.page === n && (i.cond === "cA" || (P.conds.find(c => c.id === i.cond) || {}).src === "cA")).reduce((a, i) => a + Z.rowsOf(i, Z.qScale(i)).reduce((b, r) => b + r.qty, 0), 0);
    return {conds: P.conds.map(c => c.name).join("|"), copies: P.conds.filter(c => c.flpk).length, bill: Z.billLines().map(l => l.name).join("|"), A: P.conds.filter(c => c.id === "cA" || c.src === "cA").reduce((a, c) => a + Z.condTotals(c).net, 0),
      p1: pg(1), p2: pg(2), p3: pg(3), floors: JSON.stringify(P.floors || {}), share: (P.flShare || []).slice().sort().join(",")}; });
  const revH = () => T(([a, b]) => zdTakeoff.revRows([a], [b]).filter(r => /^Room Area/.test(r.name)).map(r => r.name + ": " + r.old + " → " + r.neu + " (" + r.var + ")"), [H.pk1, H.pk3]);   // (Room Area's lines: page 3 has no Wall)
  const repH = id => T(id => { const Z = zdTakeoff, it = Z.P.proj.items.find(i => i.id === id); return it ? Z.repOf(it) : null; }, id);
  const H0 = await snapH(), rv0 = await revH();
  ok(H0.A === 420 && H0.copies === 0 && rv0.length === 1 && /100 → 120 \(20\)/.test(rv0[0]), "before: Room Area 100 + 200 + 120 = 420, no floor copies, revision compare R0 → R1 one line 100 → 120 (" + rv0.join(" · ") + ")");
  ok(await T(pk => zdTakeoff.floorsOf(pk).some(f => f.adhoc && f.name === "Typical 3rd to 10th"), H.pk1), "page 1 lists the sheet's floor as a floor with no folder");
  ok(await T(([a, b, n]) => zdTakeoff.floorRepSet(a, n, 8) === true && zdTakeoff.floorRepSet(b, n, 8) === true, [H.pk1, H.pk3, TY3]), "Repeats × 8 on that floor of both revisions"); await wait(300);
  let H1 = await snapH(); const rv1 = await revH();
  ok(H1.conds === H0.conds && H1.copies === 0 && H1.bill === H0.bill, "no condition split into per-floor copies, the bill keeps its lines (" + H1.bill + ")");
  ok(H1.A === 1960 && H1.p1 === 800 && H1.p2 === 200 && H1.p3 === 960 && await repH("a2") === 8 && await repH("a3") === 8 && await repH("a1") === 1, "Room Area 800 + 200 + 960 = 1,960 (got " + H1.A + ")");
  ok(rv1.length === 1 && /800 → 960 \(160\)/.test(rv1[0]), "revision compare still pairs R0 → R1: 800 → 960 (+160) — " + rv1.join(" · "));
  ok(await T(([a, b]) => { const P = zdTakeoff.P.proj, f = (P.floors[a] || [])[0] || {}; return P.floors[a].length === 1 && f.name === "Typical 3rd to 10th" && f.n === 8 && f.hold === 2 && f.r === null && P.flShare.includes(a) && P.flShare.includes(b); }, [H.pk1, H.pk3]),
    "each page: one folder holding × 8 (made for it), the page keeps one condition for its floors");
  ok(await T(([b, n]) => zdTakeoff.floorRepSet(b, n, 1), [H.pk3, TY3]) === true, "R1 back to × 1"); await wait(250);
  let H2 = await snapH();
  ok(H2.A === 1120 && !/:3"/.test(H2.floors) && !H2.share.includes(":3") && H2.copies === 0, "the folder made only for × 8 is gone again, the page no longer listed as sharing (Room Area 1,120)");
  for (let i = 0; i < 3; i++) { await page.click("#bUndo"); await wait(250); }
  H2 = await snapH(); ok(H2.floors === H0.floors && H2.share === H0.share && H2.conds === H0.conds && H2.A === 420, "three Ctrl+Z: no folders, no sharing, Room Area 420 as at first (" + H2.floors + ")");

  console.log("a page with folders already: the Repeats dialog says the floor gets its own conditions");
  ok(await T(pk => typeof zdTakeoff.floorAdd(pk, "Roof") === "object", H.pk2), "a folder “Roof” on page 2 (no boundary)"); await wait(250);
  ok(await T(([a, b]) => { const Z = zdTakeoff; return /its own conditions/.test(Z.flRepOwn(b, "Ground floor")) && /Room Area — Ground floor/.test(Z.flRepOwn(b, "Ground floor")) && Z.flRepOwn(a, "Typical 3rd to 10th") === ""; }, [H.pk1, H.pk2]),
    "page 2 (split by floor): the note names “Room Area — Ground floor”; page 1 (no folders): no note");
  await T(pk => { zdTakeoff.floorRepAsk(pk, "Ground floor"); }, H.pk2); await page.waitForSelector("#dlgBack.on", {timeout: 5000}); await wait(150);
  ok(/its own conditions/.test(await page.textContent("#dlgB")), "the Repeats dialog of “Ground floor” on page 2 shows it");
  await page.click("#dlgCancel"); await wait(200);
  await page.click("#bUndo"); await wait(250);
  H2 = await snapH(); ok(H2.floors === H0.floors && H2.copies === 0 && H2.A === 420, "Ctrl+Z: the folder “Roof” and the copies it made gone");

  console.log("a floor name over 60 characters, or with double spaces");
  const LONG = "Typical Floor Plan (3rd, 4th, 5th, 6th, 7th, 8th, 9th and 10th floors) Block A", LN = LONG.replace(/\s+/g, " ").trim().slice(0, 60).trim();
  await T(([pk, L]) => { const Z = zdTakeoff; Z.mutate(() => { Z.P.proj.sheets[pk].floor = L; }, "sheet floor"); }, [H.pk2, LONG]); await wait(200);
  ok(await T(([pk, L]) => zdTakeoff.floorRepSet(pk, L, 8), [H.pk2, LONG]) === true, "Repeats × 8 on “" + LONG.slice(0, 30) + "…” (" + LONG.length + " characters)"); await wait(250);
  ok(await repH("a1") === 8 && await repH("w1") === 8 && (await snapH()).p2 === 1600 && await T(([pk, LN]) => { const Z = zdTakeoff, P = Z.P.proj; return P.sheets[pk].floor === LN && P.floors[pk].length === 1 && P.floors[pk][0].name === LN && Z.floorsOf(pk).length === 1; }, [H.pk2, LN]),
    "what is in it counts × 8 (Room Area 1,600): the folder and the sheet's floor named “…" + LN.slice(-12) + "” (60 characters), no other floor left");
  for (let i = 0; i < 2; i++) { await page.click("#bUndo"); await wait(250); }
  await T(pk => { const Z = zdTakeoff, it = Z.P.proj.items.find(i => i.id === "a1"); Z.mutate(() => { it.floor = "Typical  floor   A"; }, "own floor"); }, H.pk2); await wait(200);
  ok(await T(pk => zdTakeoff.floorRepSet(pk, "Typical  floor   A", 4), H.pk2) === true, "Repeats × 4 on a measurement's own floor “Typical  floor   A” (double spaces)"); await wait(250);
  ok(await repH("a1") === 4 && await repH("w1") === 1 && await T(() => zdTakeoff.P.proj.items.find(i => i.id === "a1").floor === "Typical floor A") && (await snapH()).copies === 0, "its measurement moved to the folder “Typical floor A” and counts × 4; the Wall on the sheet's floor still × 1");
  for (let i = 0; i < 2; i++) { await page.click("#bUndo"); await wait(250); }
  H2 = await snapH(); ok(H2.floors === H0.floors && H2.A === 420 && await T(pk => zdTakeoff.P.proj.sheets[pk].floor === "Ground floor" && !zdTakeoff.P.proj.items.find(i => i.id === "a1").floor, H.pk2), "Ctrl+Z ×4: back as at first");

  console.log("merge (Import into this project): the file's folder of the same name with another × N");
  await T(([pk, n]) => zdTakeoff.floorRepSet(pk, n, 8), [H.pk1, TY3]); await wait(200);
  const txt8 = await T(() => JSON.stringify(Object.assign({format: "zd-takeoff", exported: new Date().toISOString()}, zdTakeoff.P.proj)));
  const dropP1 = () => T(() => { const Z = zdTakeoff; Z.mutate(() => { Z.P.proj.items = Z.P.proj.items.filter(i => i.page !== 1); }, "del p1"); });
  const mergeH = async t => { await T(async t => { await zdTakeoff.mergeProject(t, undefined, {scales: "use"}); }, t); await wait(500);
    const r = await T(pk => { const Z = zdTakeoff, P = Z.P.proj; return {n: ((P.floors[pk] || []).find(f => f.name === "Typical 3rd to 10th") || {}).n || 1, share: (P.flShare || []).includes(pk), rows: ((Z.S.lastImport || {}).rows || []).filter(r => /Floor/.test(r.what)).map(r => r.what + ": " + r.st + " " + r.note), lvl: (Z.S.lastImport || {}).lvl}; }, H.pk1);
    if (await page.isVisible("#dlgBack.on")) { await page.click("#dlgCancel").catch(() => {}); await wait(200); } return r; };
  await T(([pk, n]) => zdTakeoff.floorRepSet(pk, n, 1), [H.pk1, TY3]); await wait(200); await dropP1(); await wait(200);
  let M = await mergeH(txt8), HM = await snapH();
  ok(M.n === 8 && M.share && HM.copies === 0 && HM.p1 === 800 && !M.rows.some(r => /WARNING|FAIL/.test(r)), "no folder here (the one made for × 8 went with × 1): the file's comes in with × 8 and its page's one condition — Room Area on page 1 800, no copies (" + M.rows.join(" · ") + ")");
  await T(([pk, n]) => zdTakeoff.floorSetBox(pk, n, [440, 100, 800, 420]), [H.pk1, TY3]); await wait(150);
  const txtB = await T(() => JSON.stringify(Object.assign({format: "zd-takeoff", exported: new Date().toISOString()}, zdTakeoff.P.proj)));
  await T(([pk, n]) => zdTakeoff.floorRepSet(pk, n, 1), [H.pk1, TY3]); await wait(200);
  ok(await T(pk => { const L = zdTakeoff.P.proj.floors[pk] || []; return L.length === 1 && !("n" in L[0]) && !!L[0].r; }, H.pk1), "× 1 on a folder with a boundary keeps the folder (only n removed)");
  await dropP1(); await wait(200);
  M = await mergeH(txtB); HM = await snapH();
  ok(M.n === 8 && HM.p1 === 800 && M.lvl === "WARNING" && M.rows.some(r => /× N: WARNING/.test(r) && /here ×1, in the file ×8/.test(r) && /×8 taken/.test(r)), "here × 1, in the file × 8: the file's × 8 taken and warned — Room Area on page 1 800 (" + M.rows.join(" · ") + ")");
  await T(([pk, n]) => zdTakeoff.floorRepSet(pk, n, 3), [H.pk1, TY3]); await wait(200); await dropP1(); await wait(200);
  M = await mergeH(txtB); HM = await snapH();
  ok(M.n === 3 && HM.p1 === 300 && M.lvl === "WARNING" && M.rows.some(r => /here ×3, in the file ×8 — kept ×3; check/.test(r)), "here × 3, in the file × 8: × 3 kept and warned (not a silent PASS) — Room Area on page 1 300 (" + M.rows.join(" · ") + ")");
  await T(([pk, n]) => zdTakeoff.floorRepSet(pk, n, 8), [H.pk1, TY3]); await wait(200);

  console.log("the floor boundary's label on the drawing and the agent's totals by floor carry × N");
  await T(() => zdTakeoff.refresh()); await wait(300);
  ok(await T(() => zdTakeoff.S.key) === H.pk1 && /Typical 3rd to 10th ×8/.test(await T(() => zdTakeoff.S.ovHtml || "")), "the boundary's label reads “Typical 3rd to 10th ×8”");
  const qtH = await T(async () => await zdTakeoff.aiRunTool2({name: "quantity_totals", input: {scope: "project", group_by: "floor"}}));
  const gH = ((qtH && qtH.ok && qtH.ok.groups) || []).filter(g => g.condition === "Room Area").map(g => g.floor + "=" + g.net).sort().join(" · ");
  ok(gH === "Ground floor=200 · Typical 3rd to 10th ×8=800 · Typical 3rd to 10th=120", "quantity_totals by floor: the × 8 floor named with ×8, R1's (× 1) without — " + gH);

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
