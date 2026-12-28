#!/usr/bin/env node
/* Browser tests for AutoBOQ (takeoff/?autoboq, as the AutoBOQ Windows app opens it) and the BOQ's calculation workbook import:
     - the start screen: AutoBOQ's own name, New BOQ from drawings (the drawing chooser on a new project) / from my calculation
       (the BOQ on Import workbook) / Calculation template; no links to the other ZD pages
     - the template: Calculation (BOQ item a pick list of every standard item and sub-item, Quantity worked out, Less), Example,
       Items, Read me
     - a workbook in the template's layout: each row to the item its BOQ item column names ("… [key]", a key, "BOQ 2 - 1.1"), a row
       with it empty to the item above, a number in both BOQs (1.1) left to choose, an unknown one left out (suggested, not chosen),
       feet-inches, deductions, Floors (x) as the floor's × N, totals skipped, formulas without values reported, BOQ sheets passed by
     - the office Measurement sheet as this BOQ exports it, read back into a new project: every item's total the same
     - a sheet per item named by its number; a CSV of the AutoCAD routines (not named: suggested, never chosen)

     python -m http.server 8765 --bind 127.0.0.1        (from the repo root)
     TK_LIBS=<dir with pdfjs-dist/ and exceljs/> node tools/test_takeoff_autoboq.js */
const path = require("path"), os = require("os");
let pw; try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const {makePdf} = require("./takeoff_fixture.js");
const URL = (process.env.TK_URL || "http://127.0.0.1:8765/takeoff/") + "?autoboq", LIBS = process.env.TK_LIBS || "";
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log("  ✓ " + m); } else { fails++; console.log("  ✗ " + m); } };
const near = (a, b, t) => Math.abs(a - b) <= (t == null ? 0.005 : t);

(async () => {
  if (!LIBS) { console.log("TK_LIBS must hold pdfjs-dist and exceljs — see the header"); process.exit(2); }
  const ExcelJS = require(path.join(LIBS, "exceljs"));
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
  const T = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms || 150);
  const dl = async (fn, pre) => { const [d] = await Promise.all([page.waitForEvent("download", {timeout: 30000}), fn()]); const f = path.join(os.tmpdir(), (pre || "tkabq_") + d.suggestedFilename()); await d.saveAs(f); return f; };
  const xlsx = async build => { const wb = new ExcelJS.Workbook(); build(wb); return Buffer.from(await wb.xlsx.writeBuffer()); };
  const model = () => T(async () => { const M = await zdTakeoff.boqMod(), C = M.model(zdTakeoff.boqApi());
    return [...C.items.values()].map(g => ({key: g.row.key || "", no: g.row.no || "", unit: g.row.unit, tot: g.tot, n: g.lines.length, fls: g.fls.map(f => ({fl: f.fl, x: f.x, sum: f.sum}))})); });
  /* the import: the workbook chosen, read, then the review — its rows as {i, ref, how, value, cands} */
  const importBook = async (name, buffer, mime) => {
    if (!(await page.$("#zkF"))) { await T(() => document.querySelector('#zbRoot [data-z="book"]').click()); await page.waitForSelector("#zkF", {timeout: 5000}); }
    await page.setInputFiles("#zkF", {name, mimeType: mime || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer});
    await page.click("#dlgOk"); await page.waitForSelector("#dlgB select[data-g]", {timeout: 15000}); await wait(150);
    return T(() => ({text: document.querySelector("#dlgB p").textContent, rows: [...document.querySelectorAll("#dlgB select[data-g]")].map(s => { const tr = s.closest("tr");
      return {i: +s.dataset.g, sheet: tr.cells[0].textContent, ref: tr.cells[1].querySelector("b").textContent, how: tr.cells[1].textContent, n: +tr.cells[2].textContent, tot: tr.cells[3].textContent.trim(), value: s.value,
        first: (s.querySelector("optgroup") || {}).label || "", cands: [...((s.querySelector("optgroup") || {}).children || [])].map(o => o.value)}; })}));
  };
  const addIt = async () => { await page.click("#dlgOk"); await wait(400); const w = await T(() => document.getElementById("dlgBack").classList.contains("on") ? document.getElementById("dlgB").textContent : "");
    if (w) { await page.click("#dlgCancel"); await wait(150); } return w; };

  console.log("AutoBOQ's start screen");
  await page.goto(URL, {waitUntil: "load"}); await wait(700);
  const st = await T(() => { const vis = s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== "none" && e.offsetParent !== null; };
    return {title: document.title, card: vis("#abqCard"), name: vis("#start .abqName"), tk: vis("#start .tkName"), dash: vis('#start h2 > a.btn'), back: vis("a.back"), cls: document.documentElement.classList.contains("zd-autoboq")}; });
  ok(st.cls && st.title === "AutoBOQ" && st.name && !st.tk, "?autoboq: the page is AutoBOQ (title, heading) → " + st.title);
  ok(st.card, "the AutoBOQ card leads the start screen: from drawings, from my calculation, the template");
  ok(!st.dash && !st.back, "no links to the other ZD pages (All dashboards, SAJ QSCOST)");

  console.log("the calculation template");
  const tf = await dl(() => page.click("#abqTpl"));
  const tw = new ExcelJS.Workbook(); await tw.xlsx.readFile(tf);
  const tn = tw.worksheets.map(s => s.name), calc = tw.getWorksheet("Calculation"), items = tw.getWorksheet("Items");
  ok(path.basename(tf).endsWith("AutoBOQ Calculation Template.xlsx") && JSON.stringify(tn) === JSON.stringify(["Calculation", "Example", "Items", "Read me"]), "saved " + path.basename(tf) + ": " + tn.join(", "));
  const libN = await T(async () => { const L = await (await zdTakeoff.boqMod()).library(zdTakeoff.boqApi()); return L.parts.reduce((a, p) => a + p.rows.filter(r => r.t === "item").reduce((b, r) => b + 1 + (r.subs || []).length, 0), 0); });
  ok(items.rowCount - 1 === libN, "Items: every standard item and sub-item (" + (items.rowCount - 1) + " = " + libN + ")");
  const pick = {}; items.eachRow((r, n) => { if (n > 1) pick[r.getCell(7).value] = r.getCell(1).value; });
  ok(/^BOQ1 · 6\.1\.6 · .+ \[block-6-solid\]$/.test(pick["block-6-solid"] || "") && /^BOQ2 · 1\.1 a\) · .+ \[floor-porcelain-a\]$/.test(pick["floor-porcelain-a"] || ""), "a pick-list entry names its BOQ, number and key: " + pick["block-6-solid"]);
  const dv = calc.getCell("A2").dataValidation || {}, qf = (calc.getCell("J2").value || {}).formula || "";
  ok(dv.type === "list" && /^Items!\$A\$2:\$A\$\d+$/.test((dv.formulae || [])[0] || ""), "Calculation: BOQ item is a pick list of Items → " + (dv.formulae || [])[0]);
  ok(/^IF\(COUNT\(F2:I2\)=0,"",IF\(E2="",1,E2\)\*IF\(F2="",1,F2\)/.test(qf) && /UPPER\(K2\)="Y",-1,1\)\)$/.test(qf), "Quantity works itself out: Floors (x) × Nos × L × B × H, negative with Less = Y");
  const hd = calc.getRow(1).values.slice(1);
  ok(hd.join("|") === "BOQ item|Floor|Location / space|Description|Floors (x)|Nos|Length (ft)|Breadth (ft)|Height / Depth (ft)|Quantity|Less (Y)|Unit|Remarks", "columns: " + hd.join(" | "));

  console.log("New BOQ from my calculation: a workbook in the template's layout");
  await page.click("#abqCalc"); await page.fill("#dlgName", "AutoBOQ calc test"); await page.click("#dlgOk");
  await page.waitForSelector("#zbRoot", {timeout: 8000}); await page.waitForSelector("#zkF", {timeout: 8000}); await wait(200);
  ok(await T(() => zdTakeoff.P.proj && zdTakeoff.P.proj.name === "AutoBOQ calc test" && !zdTakeoff.P.proj.files.length), "a new project with no drawing, the BOQ open on Import workbook");
  const COLS = ["BOQ item", "Floor", "Location / space", "Description", "Floors (x)", "Nos", "Length (ft)", "Breadth (ft)", "Height / Depth (ft)", "Quantity", "Less (Y)", "Unit", "Remarks"];
  const b1 = await xlsx(wb => {
    const m = wb.addWorksheet("Main BOQ"); m.addRow(["", "Item No", "Description", "Unit", "Quantity"]); m.addRow(["", "1.1", "Excavation", "Cft", 999]);
    const ws = wb.addWorksheet("Calculation"); ws.addRow(COLS);
    ws.addRow([pick["block-6-solid"], "Ground Floor", "Lounge", "6in wall grid 2", null, 1, 18.5, 0.5, 10, {formula: "F3*G3*H3*I3", result: 92.5}, null, "Cft"]);
    ws.addRow([null, "Ground Floor", "Lounge", "door D1", null, 1, 3.5, 0.5, 7, {formula: "-F4*G4*H4*I4", result: -12.25}, "Y", "Cft"]);
    ws.addRow(["rcc-slab-el", "1st to 8th Floor", "Typical", "Slab S1", 8, 1, 30, 25, 0.5, 3000, null, "Cft"]);
    ws.addRow(["BOQ 2 - 1.1", "Ground Floor", "Lounge", "Floor", null, 1, 18, 15, null, 270, null, "Sft"]);
    ws.addRow(["1.1", "Foundation", "F1", "Pit F1", null, 4, 6, 6, 5, 720, null, "Sft"]);
    ws.addRow(["Scaffolding", "Ground Floor", "", "External scaffold", null, 1, 100, null, 30, 3000, null, "Sft"]);
    ws.addRow(["plaster-int", "Ground Floor", "Bed 1", "Walls", null, 1, "48'-6\"", null, "10'", null, null, "Sft", "girth × height"]);
    ws.addRow([null, "Ground Floor", "Bed 2", "Walls — total not worked out", null, null, null, null, null, {formula: "SUM(Z1:Z9)"}, null, "Sft"]);
    ws.addRow([null, "", "", "Sub-total", null, null, null, null, null, 9999]);
    const ex = wb.addWorksheet("Example"); ex.addRow(COLS); ex.addRow([pick["block-6-solid"], "Ground Floor", "", "example", null, 1, 10, 0.5, 10, 50]);
  });
  const rv = await importBook("my calculation.xlsx", b1);
  const by = re => rv.rows.find(r => re.test(r.ref));
  ok(rv.rows.length === 6, "6 groups (the BOQ item column, a row with it empty to the item above; Main BOQ and Example passed by) → " + rv.rows.map(r => r.ref.slice(0, 22) + " ×" + r.n).join(" · "));
  ok(/not read: Main BOQ, Example/.test(rv.text), "the BOQ's own sheets and the Example are not read: " + (rv.text.match(/not read: [^·.]*/) || [""])[0]);
  ok(/1 row left out: its figures are formulas saved without values/.test(rv.text), "a row whose figures are formulas with no value is reported, not added as 0");
  const gW = by(/block-6-solid/), gS = by(/^rcc-slab-el$/), g2 = by(/^BOQ 2 - 1\.1$/), g11 = by(/^1\.1$/), gX = by(/^Scaffolding$/), gP = by(/^plaster-int$/);
  ok(gW && gW.value === "k:block-6-solid" && gW.n === 2 && /named exactly/.test(gW.how) && gW.tot === "80.25 Cft", "the pick-list entry → its item (named exactly), with the door row: 2 rows, 92.5 − 12.25 = " + (gW && gW.tot));
  ok(gS && gS.value === "k:rcc-slab-el" && gS.tot === "3,000 Cft", "a library key → its item; Floors (x) 8 counted: " + (gS && gS.tot));
  ok(g2 && g2.value === "k:floor-porcelain" && /by its number/.test(g2.how), "“BOQ 2 - 1.1” → BOQ No. 2's 1.1 (by its number — flagged to check)");
  ok(g11 && g11.value === "" && /Same number/.test(g11.first) && g11.cands.join() === "k:exc-manual,k:floor-porcelain", "“1.1” is in both BOQs: left to choose, the two listed first → " + (g11 && g11.cands.join(", ")));
  ok(gX && gX.value === "" && /not named/.test(gX.how), "an item the library does not have (Scaffolding): left out unless chosen" + (gX && gX.cands.length ? " (suggestions listed, none chosen)" : ""));
  ok(gP && gP.value === "k:plaster-int" && gP.tot === "485 Sft", "feet-inches read: 48'-6\" × 10' = " + (gP && gP.tot));
  await page.selectOption(`#dlgB select[data-g="${g11.i}"]`, "k:exc-manual");
  const w1 = await addIt();
  ok(/the calculation is in Sft, item 1\.1 in Cft/.test(w1), "a unit that is not the item's is listed to check: " + (w1.match(/1\.1[^—]*— check the rows/) || [""])[0]);
  const m1 = await model(), it = k => m1.find(x => x.key === k);
  ok(it("block-6-solid") && near(it("block-6-solid").tot, 80.25) && it("block-6-solid").n === 2, "block masonry 6\": 80.25 Cft in 2 rows (the deduction its own row)");
  const sl = it("rcc-slab-el"), slf = sl && sl.fls.find(f => f.fl === "1st to 8th Floor");
  ok(sl && near(sl.tot, 3000) && slf && slf.x === 8 && near(slf.sum, 375), "RCC slab: 1st to 8th Floor × 8 (the floor's own × N) — 375 a floor, 3,000 Cft");
  ok(await T(() => { const f = zdTakeoff.P.proj.zb.floors.find(x => x.n === "1st to 8th Floor"); return !!f && f.x === 8 && !f.auto; }), "…the floor entry × 8 from the workbook, not flagged as read from its name");
  ok(it("floor-porcelain") && near(it("floor-porcelain").tot, 270), "porcelain flooring (BOQ No. 2): 270 Sft");
  ok(it("exc-manual") && near(it("exc-manual").tot, 720), "the chosen 1.1 (excavation): 4 × 6 × 6 × 5 = 720 Cft");
  ok(it("plaster-int") && near(it("plaster-int").tot, 485), "internal plaster: 485 Sft");
  ok(!m1.some(x => /scaffold/i.test(x.key)) && m1.length === 5, "nothing else added (5 items)");
  ok(await T(() => zdTakeoff.P.proj.zb.rows.filter(r => r.t === "part").length === 2), "the items sit under BOQ No. 1 and BOQ No. 2, with their sections and headings");

  console.log("the office Measurement sheet, as exported, read back into a new project");
  const xf = await dl(() => T(() => document.querySelector('#zbRoot [data-z="xls"]').click()));
  await page.keyboard.press("Escape"); await wait(200);
  await page.click("#bProjects"); await wait(400);
  await page.click("#abqCalc"); await page.fill("#dlgName", "AutoBOQ round trip"); await page.click("#dlgOk");
  await page.waitForSelector("#zkF", {timeout: 8000}); await wait(200);
  const rv2 = await importBook(path.basename(xf), require("fs").readFileSync(xf));
  ok(/not read: Main BOQ, BOQ Summary, Parameters & Notes/.test(rv2.text), "the export's Main BOQ, BOQ Summary, Parameters & Notes are passed by");
  ok(rv2.rows.length === 5 && rv2.rows.every(r => r.sheet === "Measurement"), "one group per Measurement block (5): " + rv2.rows.map(r => r.ref).join(", "));
  const t11 = rv2.rows.filter(r => r.ref === "1.1");
  ok(rv2.rows.every(r => r.value) && t11.length === 2 && t11.every(r => /number and its own description/.test(r.how)) && t11.map(r => r.value).sort().join() === "k:exc-manual,k:floor-porcelain",
    "every block found by its number; the two 1.1s (BOQ No. 1 and No. 2) told apart by their own descriptions");
  await addIt();
  const m2 = await model();
  ok(m1.every(a => { const b = m2.find(x => x.key === a.key); return b && near(a.tot, b.tot, 0.01); }), "every item's total is the same as in the BOQ it was exported from: " + m2.map(x => x.key + " " + x.tot).join(", "));
  const sl2 = m2.find(x => x.key === "rcc-slab-el"), w2 = m2.find(x => x.key === "block-6-solid");
  ok(sl2 && sl2.fls.length === 1 && sl2.fls[0].fl === "1st to 8th Floor" && sl2.fls[0].x === 8, "the typical floor: “1st to 8th Floor (typical x8)” read as the floor × 8");
  ok(w2 && w2.n === 2, "the deduction (negative Nos) stays its own row; Sub-total and TOTAL ITEM rows skipped");

  console.log("a sheet per item; a CSV of the AutoCAD routines");
  const b3 = await xlsx(wb => {
    const a = wb.addWorksheet("7.2.1 Plaster"); a.addRow(["Plaster — internal"]); a.addRow(["Description", "Nos", "L", "H", "Qty"]); a.addRow(["GROUND FLOOR"]);
    a.addRow(["Lounge walls", 1, 60, 10, 600]); a.addRow(["Less: window W1", -2, 4, 5, -40]); a.addRow(["FIRST FLOOR"]); a.addRow(["Bed walls", 1, 50, 10, 500]); a.addRow(["Total", null, null, null, 1060]);
    const b = wb.addWorksheet("Boundary"); b.addRow(["Description", "Nos", "L", "B", "H"]); b.addRow(["Boundary wall 9in", 1, 200, 0.75, 7]);
  });
  const rv3 = await importBook("per item.xlsx", b3);
  const pl = rv3.rows.find(r => /^7\.2\.1/.test(r.ref)), bw = rv3.rows.find(r => r.ref === "Boundary");
  ok(pl && pl.value && pl.n === 3 && pl.tot === "1,060", "a sheet named “7.2.1 Plaster” → item 7.2.1; floor heading rows read; its Total row skipped: " + (pl && pl.n + " rows, " + pl.tot));
  ok(bw && bw.value === "", "a sheet that names no item (Boundary): left for you to choose" + (bw && bw.cands.length ? " — suggested: " + bw.cands.slice(0, 3).join(", ") + " (none chosen)" : ""));
  await addIt();
  const pf = (await model()).find(x => x.key === "plaster-int");
  ok(pf && pf.fls.some(f => /^ground floor$/i.test(f.fl) && near(f.sum, 485 + 560)) && pf.fls.some(f => f.fl === "FIRST FLOOR" && near(f.sum, 500)), "the rows under each floor heading go to that floor (Ground floor 485 + 600 − 40, FIRST FLOOR 500)");
  const csv = "Description,Floor,Length_ft,Width_ft,Height_ft,Nos,Qty\nWall W1,Ground Floor,20,0.75,10,1,150\nWall W2,Ground Floor,12,0.75,10,1,90\n";
  const rv4 = await importBook("WALLS_GF.csv", Buffer.from(csv), "text/csv");
  ok(rv4.rows.length === 1 && rv4.rows[0].ref === "WALLS_GF" && rv4.rows[0].n === 2 && rv4.rows[0].value === "" && rv4.rows[0].tot === "240", "the AutoCAD routines' CSV: one group named by the file, 240 — never put in an item by itself");
  await page.click("#dlgCancel"); await wait(150);

  console.log("New BOQ from drawings");
  await page.keyboard.press("Escape"); await wait(200); await page.click("#bProjects"); await wait(400);
  await page.click("#abqDraw"); await page.fill("#dlgName", "AutoBOQ drawings test");
  const [fc] = await Promise.all([page.waitForEvent("filechooser", {timeout: 8000}), page.click("#dlgOk")]);
  ok(!!fc, "the new project opens the drawing chooser (PDF / DWG / DXF)");
  await fc.setFiles({name: "plans.pdf", mimeType: "application/pdf", buffer: makePdf()});
  await page.waitForFunction(() => zdTakeoff.S.page, null, {timeout: 20000});
  ok(await T(() => zdTakeoff.P.proj.name === "AutoBOQ drawings test" && zdTakeoff.P.proj.files.length === 1), "…and the drawing is in it, ready to measure");

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
