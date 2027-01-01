#!/usr/bin/env node
/* Browser tests for the amounts of the PDF Takeoff Workbook (takeoff/workbook.js): every total is the quantity as shown × the rate as
   shown, to the paisa, and every sum adds the figures shown — worked out by hand below, with figures longer than what is shown:
     - lines, a deduction, a count, the sections' totals, a heading's subtotal, the net, the markups and the grand total
     - the material / labour / plant / rest split adds up to its total
     - the figures copied to Excel are those shown; the Excel export has the same figures, and its formulas give the same amounts
     - quantities in whole numbers (Columns…): as the BOQ rounds them, 6,700 × 72.05 = 482,735.00
     - a project in metres; a revision kept before (its totals of the longer figures) has no variance where nothing changed

     python -m http.server 8765 --bind 127.0.0.1        (from the repo root)
     TK_LIBS=<dir with pdfjs-dist/ and exceljs/> node tools/test_takeoff_workbook_amounts.js */
const path = require("path");
let pw; try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/", LIBS = process.env.TK_LIBS || "";
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log("  ✓ " + m); } else { fails++; console.log("  ✗ " + m); } };
const num = s => +String(s || "").replace(/[^\d.\-]/g, "");
/* a × b to the paisa in whole numbers (no floating point): "113.715" × "871.63" → 99117.41, as a calculator and Excel's ROUND */
const mul = (a, b) => { const P = s => { s = String(s).replace(/,/g, ""); const d = (s.split(".")[1] || "").length; return [BigInt(s.replace(".", "")), d]; }, [x, d] = P(a), [y, e] = P(b), p = x * y, k = 10n ** BigInt(d + e);
  const n = p < 0n ? -p : p, c = (n * 100n * 2n + k) / (2n * k), v = Number(c) / 100; return p < 0n ? -v : v; };

(async () => {
  if (!LIBS) { console.log("TK_LIBS must hold exceljs — see the header"); process.exit(2); }
  const ExcelJS = require(path.join(LIBS, "exceljs"));
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({viewport: {width: 1600, height: 900}, acceptDownloads: true}); await require("./zd_unlock")(ctx);
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  await ctx.route(/cdn\.jsdelivr\.net/, r => /exceljs/.test(r.request().url()) ? r.fulfill({path: path.join(LIBS, "exceljs/dist/exceljs.min.js"), contentType: "text/javascript", headers: {"Access-Control-Allow-Origin": "*"}}) : r.abort());
  const page = await ctx.newPage(), errors = []; page.on("pageerror", e => errors.push(String(e)));
  const T = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms || 150);
  await page.goto(URL, {waitUntil: "load"}); await page.waitForFunction(() => window.zdTakeoff && document.getElementById("bNewProj"), null, {timeout: 20000}); await wait(500);
  await page.click("#bNewProj"); await page.fill("#dlgName", "Amounts"); await page.click("#dlgOk"); await wait(400);

  /* the workbook: figures with more decimals than the sheet shows, as a takeoff and built-up rates have them
       Concrete   RCC     113.7151 cft × 871.6304   shown 113.715 × 871.63    = 99,117.40545   → 99,117.41    (the longer figures: 99,117.54)
                  Plaster 6,700.1423 Sft × 72.0502  shown 6,700.142 × 72.05   = 482,745.2311   → 482,745.23   (482,746.59)
                  Doors   3 Nos × 12,500.507        shown 3 × 12,500.51                        =  37,501.53   (37,501.52)
                                                                                       section  = 619,364.17
       Finishes   Opening −12.3456 Sft × 85.004     shown −12.346 × 85.00                      =  −1,049.41   (−1,049.43)
                  Screed  33.3333 Sft × build-up: material 2 × 100.111 + 5 % waste = 210.2331, labour 50.055, plant 10.01 → 270.2981,
                          OH 5 % 13.5149, profit 10 % 28.3813 → 312.1943             shown 33.333 × 312.19 = 10,406.22927 → 10,406.23
                                                                                       section  =   9,356.82
       net 628,720.99 · overheads 5 % 31,436.0495 → 31,436.05 · profit 10 % of 660,157.04 → 66,015.70 · grand total 726,172.74 */
  await T(() => { const P = zdTakeoff.P.proj, it = (id, desc, unit, qe, re, o) => Object.assign({id, t: "item", lvl: 0, code: "", desc, unit, qe: String(qe), re: String(re)}, o || {});
    const q = {r1: [113.7151, 871.6304], r2: [6700.1423, 72.0502], r3: [3, 12500.507], r4: [-12.3456, 85.004]}, rows = {}; Object.keys(q).forEach(k => { rows[k] = [q[k][0], q[k][1], q[k][0] * q[k][1]]; });
    const s1 = rows.r1[2] + rows.r2[2] + rows.r3[2], s2 = rows.r4[2], net = s1 + s2;   // a revision as it was kept before: totals of the longer figures (the screed not yet in the bill)
    P.wb = {secs: [{id: "S1", name: "Concrete", rows: [{id: "h1", t: "head", lvl: 0, code: "", desc: "Structure"}, it("r1", "RCC slab", "cft", 113.7151, 871.6304), it("r2", "Plaster", "Sft", 6700.1423, 72.0502), {id: "h2", t: "head", lvl: 0, code: "", desc: "Openings"}, it("r3", "Doors", "Nos", 3, 12500.507)]},
        {id: "S2", name: "Finishes", rows: [it("r4", "Opening", "Sft", -12.3456, 85.004), it("r5", "Screed", "Sft", 33.3333, "", {rb: {lines: [{k: "M", desc: "sand", q: "2", r: "100.111"}, {k: "L", desc: "mason", q: "1", r: "50.055"}, {k: "P", desc: "mixer", q: "1", r: "10.01"}], w: "5", oh: "5", pf: "10"}})]}],
      marks: [{id: "m1", name: "Overheads", kind: "pct", e: "5", base: "run"}, {id: "m2", name: "Profit", kind: "pct", e: "10", base: "run"}], view: {split: true},
      revs: [{id: "V1", name: "Before", at: "2026-12-30T10:00:00.000Z", rows, secs: {S1: s1, S2: s2}, net, grand: net * 1.05 * 1.1}]}; });
  await page.click("#vWb"); await page.waitForSelector("#wbRoot .wbGrid tbody tr", {timeout: 15000}); await wait(400);
  const open = async n => { await page.click(`#wbRoot .wbTree .wbS:has-text("${n}")`); await wait(200); };
  const grid = () => T(() => Object.fromEntries([...document.querySelectorAll("#wbRoot .wbGrid tbody tr")].map(tr => { const g = k => { const d = tr.querySelector(`td[data-ck="${k}"]`); return d ? d.textContent.replace(/[^\d.,\-+]/g, "") : ""; }, d = tr.querySelector('td[data-ck="desc"]');
    return [d ? d.textContent.replace(/[▸▾]/g, "").trim() : "", {qty: g("qty"), rate: g("rate"), tot: g("tot"), sp: ["sM", "sL", "sP", "sO"].map(g), pt: g("pt"), dv: g("dv")}]; })));
  const foot = () => T(() => { const t = document.querySelector("#wbRoot .wbGrid tfoot"); return t ? t.innerText.replace(/\s+/g, " ") : ""; }), bar = () => T(() => document.querySelector("#wbRoot .wbTot").textContent);

  console.log("each total is the quantity shown × the rate shown");
  await open("Concrete"); const A = await grid();
  ok(A["RCC slab"].qty === "113.715" && A["RCC slab"].rate === "871.63" && A["RCC slab"].tot === "99,117.41", "113.715 cft × 871.63 = 99,117.41 → " + A["RCC slab"].tot);
  ok(A.Plaster.qty === "6,700.142" && A.Plaster.rate === "72.05" && A.Plaster.tot === "482,745.23", "6,700.142 Sft × 72.05 = 482,745.23 → " + A.Plaster.tot);
  ok(A.Doors.qty === "3" && A.Doors.rate === "12,500.51" && A.Doors.tot === "37,501.53", "3 Nos × 12,500.51 = 37,501.53 → " + A.Doors.tot);
  ok(A.Structure.tot === "581,862.64" && A.Openings.tot === "37,501.53", "the headings: 99,117.41 + 482,745.23 = 581,862.64; 37,501.53 → " + A.Structure.tot + ", " + A.Openings.tot);
  ok(/619,364\.17/.test(await foot()), "the section: 619,364.17 → " + (await foot()).slice(0, 60));
  await open("Finishes"); const B = await grid();
  ok(B.Opening.qty === "-12.346" && B.Opening.tot === "-1,049.41", "a deduction: −12.346 × 85.00 = −1,049.41 → " + B.Opening.tot);
  ok(B.Screed.qty === "33.333" && B.Screed.rate === "312.19" && B.Screed.tot === "10,406.23", "a built-up rate: 33.333 × 312.19 = 10,406.23 → " + B.Screed.tot);
  ok(Math.abs(B.Screed.sp.reduce((a, x) => a + num(x), 0) - 10406.23) < 0.001 && B.Screed.sp[1] === "1,668.48" && B.Screed.sp[2] === "333.66", "its material + labour (1,668.48) + plant (333.66) + rest add up to its total → " + B.Screed.sp.join(" + "));
  const b1 = await bar(); ok(/Net 628,720\.99/.test(b1) && /PKR 726,172\.74/.test(b1), "net 628,720.99; + 5 % 31,436.05 + 10 % 66,015.70 = 726,172.74 → " + b1);
  await page.click('#wbRoot .wbTree .wbS:has-text("Summary")'); await wait(200);
  const sm = (await T(() => document.querySelector("#wbRoot .wbGrid").innerText)).replace(/\s+/g, " ");
  ok(/619,364\.17/.test(sm) && /9,356\.82/.test(sm) && /31,436\.05/.test(sm) && /66,015\.70/.test(sm), "the Summary's lines: 619,364.17 · 9,356.82 · 31,436.05 · 66,015.70");

  console.log("a revision kept before, of the longer figures");
  await page.selectOption("#wbRoot .wbCmp", "V1"); await wait(200); await open("Concrete"); const C = await grid();
  ok(["RCC slab", "Plaster", "Doors"].every(k => C[k].dv === "" && C[k].pt === C[k].tot), "nothing changed: no variance, the previous totals as they read now → " + ["RCC slab", "Plaster", "Doors"].map(k => C[k].pt + " / " + (C[k].dv || "–")).join(", "));
  await page.click('#wbRoot .wbTree .wbS:has-text("Summary")'); await wait(200);
  const sec1 = await T(() => [...document.querySelectorAll("#wbRoot .wbGrid tr.sumr")].map(tr => [...tr.cells].slice(-2).map(c => c.textContent.trim())));
  ok(sec1[0][0] === "619,364.17" && sec1[0][1] === "" && sec1[1][0] === "-1,049.41" && sec1[1][1] === "+10,406.23", "by section: none in Concrete, + 10,406.23 in Finishes (the screed is new) → " + JSON.stringify(sec1));
  await page.selectOption("#wbRoot .wbCmp", ""); await wait(150);

  console.log("copied, and in Excel");
  await open("Concrete"); await page.click('#wbRoot .wbGrid tr:has-text("RCC slab") td[data-ck="qty"]'); await page.click('#wbRoot .wbGrid tr:has-text("RCC slab") td[data-ck="tot"]', {modifiers: ["Shift"]}); await page.keyboard.press("Control+c"); await wait(200);
  const clip = (await T(() => navigator.clipboard.readText().catch(() => ""))).trim();
  ok(clip === "113.715\tcft\t871.63\t99117.41", "copied to Excel: the figures shown → " + JSON.stringify(clip));
  const dl = async act => { const [d] = await Promise.all([page.waitForEvent("download", {timeout: 30000}), act()]); return d.path(); };
  const excel = async () => { const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(await dl(() => page.click('#wbRoot [data-w="xls"]'))); const out = {rows: {}, tot: {}, bad: []};
    for (const n of ["Concrete", "Finishes"]) { const ws = wb.getWorksheet(n); let sum = 0;
      ws.eachRow((r, i) => { const t = r.getCell(7).value; if (i < 4 || !t || !t.formula) return; const d = String(r.getCell(3).value || "");
        if (/^ROUND\(/.test(t.formula)) { const q = r.getCell(4), p = r.getCell(6), m = mul(q.value, p.value); out.rows[d] = {q: q.value, p: p.value, t: t.result, fmt: q.numFmt}; sum += m; if (m !== t.result) out.bad.push(d + ": " + q.value + " × " + p.value + " = " + m + ", not " + t.result); }
        else if (/^Total /.test(d)) { if (Math.abs(sum - t.result) > 0.001) out.bad.push(d + ": " + sum + ", not " + t.result); out.tot[n] = t.result; } else if (!/SUBTOTAL/.test(t.formula)) out.bad.push(d + ": " + t.formula); }); }
    const s = wb.getWorksheet("Summary"); s.eachRow(r => { const v = r.getCell(4).value; if (v && v.formula) out[String(r.getCell(3).value)] = {v: v.result, f: v.formula}; }); return out; };
  const X = await excel();
  ok(!X.bad.length && Object.keys(X.rows).length === 5, "its formulas give the amounts it shows, line by line → " + (X.bad.join("; ") || "5 lines"));
  ok(X.rows["RCC slab"] && X.rows["RCC slab"].q === 113.715 && X.rows["RCC slab"].p === 871.63 && X.rows["RCC slab"].t === 99117.41, "RCC slab: 113.715, 871.63, 99,117.41 in the cells");
  ok(X.tot.Concrete === 619364.17 && X.tot.Finishes === 9356.82 && X.Concrete.v === 619364.17 && X.Finishes.v === 9356.82 && X["Net total"] && X["Net total"].v === 628720.99 && X["GRAND TOTAL"].v === 726172.74, "sections, net and grand total as on screen → " + [X.tot.Concrete, X.tot.Finishes, (X["Net total"] || {}).v, (X["GRAND TOTAL"] || {}).v].join(" · "));
  const oh = X[Object.keys(X).find(k => /^Overheads/.test(k))]; ok(oh && oh.v === 31436.05 && /^ROUND\(/.test(oh.f), "a markup to the paisa: 31,436.05 → " + (oh && oh.f));

  console.log("quantities in whole numbers, as the BOQ rounds them");
  await page.click('#wbRoot [data-w="cols"]'); await wait(200);
  const has = await page.$("#wbQd"); ok(!!has, "Columns… sets the quantities' decimals");
  if (has) { await page.selectOption("#wbQd", "0"); await page.click("#dlgOk"); await wait(250); const D = await grid();
    ok(D.Plaster.qty === "6,700" && D.Plaster.tot === "482,735.00", "6,700 Sft × 72.05 = 482,735.00, the BOQ's own amount → " + D.Plaster.qty + ", " + D.Plaster.tot);
    ok(D["RCC slab"].qty === "114" && D["RCC slab"].tot === "99,365.82", "114 cft × 871.63 = 99,365.82 → " + D["RCC slab"].tot);
    const Y = await excel(); ok(!Y.bad.length && Y.rows.Plaster.q === 6700 && Y.rows.Plaster.t === 482735 && Y.rows.Plaster.fmt === "#,##0", "its Excel the same: 6,700 and 482,735.00 → " + JSON.stringify(Y.rows.Plaster));
    await page.click('#wbRoot [data-w="cols"]'); await wait(200); await page.selectOption("#wbQd", "3"); await page.click("#dlgOk"); await wait(200);
    ok((await grid())["RCC slab"].tot === "99,117.41", "3 decimals again: the quantity was not changed, 99,117.41"); }
  else await page.click("#dlgCancel");

  console.log("in metres");   // 113.7151 cft = 3.22005 m³ shown 3.220 · 871.6304 per cft = 30,781.34 per m³ → 3.220 × 30,781.34 = 99,115.91
  await page.click('#wbRoot [data-w="close"]'); await wait(200); await T(() => { zdTakeoff.P.proj.units = "m"; zdTakeoff.refresh(); }); await page.click("#vWb"); await wait(400); await open("Concrete"); const M = await grid();
  ok(M["RCC slab"].qty === "3.220" && M["RCC slab"].rate === "30,781.34" && M["RCC slab"].tot === "99,115.91", "3.220 m³ × 30,781.34 = 99,115.91 → " + M["RCC slab"].qty + " × " + M["RCC slab"].rate + " = " + M["RCC slab"].tot);
  ok(Object.values(M).filter(r => r.qty).every(r => mul(r.qty, r.rate) === num(r.tot)), "every line multiplies out → " + Object.values(M).filter(r => r.qty).map(r => r.tot).join(", "));
  const Z = await excel(); ok(!Z.bad.length && Z.rows["RCC slab"].q === 3.22 && Z.rows["RCC slab"].t === 99115.91, "its Excel the same → " + (Z.bad.join("; ") || "3.22 × 30,781.34 = 99,115.91"));

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
