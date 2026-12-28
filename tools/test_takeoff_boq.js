#!/usr/bin/env node
/* Browser tests for the BOQ in the house format (takeoff/boq.js, Costing → BOQ (house format)):
     - measLines: every condition's rows, measurement by measurement, add up to its quantity of each type (condQ) — own quantity,
       length, wall area (openings at their own height), volume, area, perimeter, count
     - the office library (boq-lib.json) read; items picked from it go in with their part / section / heading rows, in its order
     - an item's quantity from takeoff conditions it is linked to (the QS's pick — nothing linked by itself), floor by floor, a typical
       floor × N read from its name ("Typical 1st to 8th floor" × 8, flagged in Check), rows typed or pasted (Excel / the AutoCAD CSV),
       reinforcement = concrete cft × kg per cft
     - Excel: Main BOQ (title, BOQ No. parts, sections, floor rows i- ii- linked to the Measurement sheet's floor Sub-total cells ×
       the quantity factor, ROUND), Measurement (one block per item in BOQ order, Sub-total per floor, Floors ×, TOTAL, Not in BOQ),
       BOQ Summary, Parameters & Notes; rate only with a dated source

     python -m http.server 8765 --bind 127.0.0.1        (from the repo root)
     TK_LIBS=<dir with pdfjs-dist/ and exceljs/> node tools/test_takeoff_boq.js */
const path = require("path"), os = require("os");
let pw; try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const {makePdf} = require("./takeoff_fixture.js");
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/", LIBS = process.env.TK_LIBS || "";
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log("  ✓ " + m); } else { fails++; console.log("  ✗ " + m); } };
const near = (a, b, t) => Math.abs(a - b) <= (t == null ? 0.005 : t);
const K = {wall: "block-6-solid", slab: "rcc-slab-el", steel: "steel-g60", plaster: "plaster-int", tile: "floor-porcelain"};   // library keys used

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
  const T = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms || 150);
  await page.goto(URL, {waitUntil: "load"}); await wait(600);
  await page.click("#bNewProj"); await page.fill("#dlgName", "BOQ test"); await page.click("#dlgOk"); await wait(400);
  await page.setInputFiles("#fileIn", {name: "test-plans.pdf", mimeType: "application/pdf", buffer: makePdf()});
  await page.waitForFunction(() => zdTakeoff.S.page && zdTakeoff.P.proj.scales[zdTakeoff.S.key], null, {timeout: 20000});
  /* Ground floor: block wall 100 ft (H 10, T 0.5) with a 3 × 7 door; slab 20 × 10 (T 0.5); plaster 50 ft (H 10, 2 faces) with a
     4 × 4 window; porcelain floor 20 × 10 less a 2 × 2 shaft · Typical 1st to 8th floor: wall 40 ft, slab 20 × 10 · a railing nobody
     put in the BOQ */
  await T(() => { const Z = zdTakeoff, P = Z.P.proj, f = Z.S.fileId, k = P.scales[Z.S.key].ptPerFt, x = 60, y = 60;
    const C = (id, name, type, unit, o) => P.conds.push(Object.assign({id, name, type, unit, color: "#2a78d6", sw: 2, h: "", t: "", faces: 1, dedMin: 0}, o));
    C("cW", "Block wall 6in", "linear", "ft", {h: 10, t: 0.5}); C("cS", "RCC slab", "area", "cft", {t: 0.5}); C("cP", "Internal plaster", "linear", "Sft", {h: 10, faces: 2});
    C("cF", "Porcelain floor", "area", "Sft", {}); C("cR", "Railing", "linear", "ft", {});
    const GF = "Ground floor", TY = "Typical 1st to 8th floor";
    const I = (id, cond, pts, fl, o) => P.items.push(Object.assign({id, cond, file: f, page: 1, kind: "shape", nos: 1, pts, floor: fl}, o));
    I("w1", "cW", [[x, y], [x + 100 * k, y]], GF); I("w2", "cW", [[x + 3 * k, y], [x + 6 * k, y]], GF, {kind: "open", oh: 7});
    I("w3", "cW", [[x, y + 20], [x + 40 * k, y + 20]], TY);
    const R = (x0, y0, w, h) => [[x0, y0], [x0 + w * k, y0], [x0 + w * k, y0 + h * k], [x0, y0 + h * k]];
    I("s1", "cS", R(x, y + 40, 20, 10), GF); I("s2", "cS", R(x + 30 * k, y + 40, 20, 10), TY);
    I("p1", "cP", [[x, y + 70], [x + 50 * k, y + 70]], GF); I("p2", "cP", [[x + 5 * k, y + 70], [x + 9 * k, y + 70]], GF, {kind: "open", oh: 4});
    I("f1", "cF", R(x, y + 90, 20, 10), GF); I("f2", "cF", R(x + 2 * k, y + 92, 2, 2), GF, {kind: "ded"});
    I("r1", "cR", [[x, y + 120], [x + 25 * k, y + 120]], GF);
    Z.refresh(); });
  await wait(300);

  console.log("measLines: the rows behind every quantity add up to it");
  const ml = await T(() => { const Z = zdTakeoff, out = [];
    Z.P.proj.conds.forEach(c => ["q"].concat(["len", "area", "vol", "sarea", "per", "pd", "n"]).forEach(qt => { const q = Z.condQ(c, qt); if (!q) return;
      const rows = Z.measLines(c, qt); out.push({c: c.name, qt, want: q.v, got: rows.reduce((a, r) => a + r.qty, 0), n: rows.length}); }));
    return out; });
  ml.forEach(x => ok(near(x.got, x.want, 0.01), `${x.c} · ${x.qt}: ${x.n} rows add up to ${x.got.toFixed(3)} = ${x.want.toFixed(3)}`));
  const wv = ml.find(x => x.c === "Block wall 6in" && x.qt === "vol"), pa = ml.find(x => x.c === "Internal plaster" && x.qt === "q");
  ok(wv && near(wv.want, 100 * 10 * 0.5 - 3 * 7 * 0.5 + 40 * 10 * 0.5), "the wall's volume: 100 × 10 × 0.5 less the door 3 × 7 × 0.5, + 40 × 10 × 0.5 = 689.5 cft → " + (wv && wv.want));
  ok(pa && near(pa.want, 2 * 50 * 10 - 2 * 4 * 4), "plaster both faces: 2 × 50 × 10 less the window 2 × 4 × 4 = 968 Sft → " + (pa && pa.want));

  console.log("the library");
  const lib = await T(async () => { const M = await zdTakeoff.boqMod(); const L = await M.library(zdTakeoff.boqApi()); return {parts: (L.parts || []).map(p => ({no: p.no, title: p.title, n: p.rows.filter(r => r.t === "item").length})), keys: (L.parts || []).flatMap(p => p.rows.filter(r => r.t === "item").map(r => r.key)), subs: (L.parts || []).flatMap(p => p.rows.flatMap(r => (r.subs || []).map(x => ({key: x.key, parent: r.key})))),
    nil: (L.parts || []).flatMap(p => p.rows.filter(r => r.nil).map(r => ({key: r.key, nil: r.nil}))), closing: L.closing || "", err: L.err || ""}; });
  ok(lib.parts.length >= 2 && !lib.err, "boq-lib.json read: " + lib.parts.map(p => p.title + " (" + p.n + " items)").join(", ") + (lib.err ? " — " + lib.err : ""));
  ok(new Set(lib.keys).size === lib.keys.length, "every library item has its own key (" + lib.keys.length + ")");
  ok(Object.values(K).every(k => lib.keys.includes(k)), "the items this test uses are in it: " + Object.values(K).join(", "));

  console.log("opened: the first time, the standard items to pick");
  await page.click('.rtab[data-rtab="costing"]').catch(() => {}); await wait(150);
  await T(() => zdTakeoff.openBoq()); await page.waitForSelector("#zbRoot", {timeout: 8000}); await wait(500);
  const dlg = await T(() => ({on: document.getElementById("dlgBack").classList.contains("on"), t: document.getElementById("dlgT").textContent, boxes: document.querySelectorAll("#dlgB input[data-key]").length, checked: document.querySelectorAll("#dlgB input[data-key]:checked").length}));
  ok(dlg.on && /Standard items/.test(dlg.t) && dlg.boxes === lib.keys.length + lib.subs.length && dlg.checked === 0, "an empty BOQ opens the library: " + lib.keys.length + " items (+ " + lib.subs.length + " optional sub-items), none ticked by itself");
  if (process.env.TK_SHOT) await page.screenshot({path: process.env.TK_SHOT + "_lib.png"});   // (TK_SHOT=<path prefix>: pictures to look at)
  // tick 5 items and add them
  for (const k of Object.values(K)) await page.check(`#dlgB input[data-key="${k}"]`);
  await page.click("#dlgOk"); await wait(400);
  const rows = await T(() => zdTakeoff.P.proj.zb.rows.map(r => ({t: r.t, no: r.no, key: r.key || "", desc: r.desc, unit: r.unit, links: (r.links || []).length})));
  const items = rows.filter(r => r.t === "item");
  ok(items.length === 5 && items.every(r => r.links === 0), "5 items in, none linked to the takeoff by itself");
  ok(rows.filter(r => r.t === "part").length === 2 && rows[0].t === "part", "with their BOQ parts (" + rows.filter(r => r.t === "part").map(r => r.desc).join(" / ") + ")");
  ok(rows.filter(r => r.t === "sec").length >= 4, "and their section headings (" + rows.filter(r => r.t === "sec").map(r => r.no + " " + r.desc).join(", ") + ")");
  const libOrder = lib.keys.filter(k => Object.values(K).includes(k)), bOrder = items.map(r => r.key);
  ok(JSON.stringify(libOrder) === JSON.stringify(bOrder), "in the library's order: " + bOrder.join(", "));
  const para = rows.find(r => r.t === "head" && r.key === "rcc-slab");
  ok(para && lib.closing && para.desc.endsWith(lib.closing) && rows.some(r => r.t === "head" && r.no === "4.2"), "an element brings its paragraph (4.2.4, closing sentence added) and its sub-section heading 4.2");

  console.log("suggestions are listed, the QS links");
  const sug = await T(K => { const zb = zdTakeoff.P.proj.zb, r = zb.rows.find(x => x.key === K.wall); document.querySelector(`#zbRoot tr[data-r="${r.id}"]`).click();
    const sel = document.querySelector('#zbRoot select[data-z2="link"]'), g = sel && sel.querySelector("optgroup"); return {sug: g && /Suggested/.test(g.label) ? [...g.querySelectorAll("option")].map(o => o.textContent) : [], links: r.links.length}; }, K);
  ok(sug.sug.some(t => /Block wall/.test(t)) && sug.links === 0, "the block wall is suggested for the 6\" masonry item, not linked: " + sug.sug.join(" | "));
  await page.selectOption('#zbRoot select[data-z2="link"]', "cW"); await wait(300);
  const lk = await T(K => { const r = zdTakeoff.P.proj.zb.rows.find(x => x.key === K.wall); return r.links.map(l => ({cond: l.cond, qt: l.qt || "", asm: l.asm || ""})); }, K);
  ok(lk.length === 1 && lk[0].cond === "cW" && lk[0].qt === "vol", "linked by the QS: the wall in ft into a Cft item takes its volume → " + JSON.stringify(lk));
  // the rest linked as the QS would (the slab's own cft, the plaster's Sft, the floor tile)
  await T(K => { const zb = zdTakeoff.P.proj.zb, by = k => zb.rows.find(x => x.key === k);
    by(K.slab).links.push({id: "L1", cond: "cS", qt: "q"}); by(K.plaster).links.push({id: "L2", cond: "cP", qt: "q"}); by(K.tile).links.push({id: "L3", cond: "cF", qt: "q"});
    // reinforcement: the slab's cft × 4.5 kg / cft
    const st = by(K.steel); st.steel = [{src: by(K.slab).id, f: 4.5}]; zdTakeoff.save(); }, K);

  console.log("floors: typical × N read from the name");
  const M = await T(async () => { const Mo = await zdTakeoff.boqMod(), C = Mo.model(zdTakeoff.boqApi()), zb = zdTakeoff.P.proj.zb, o = {};
    zb.rows.filter(r => r.t === "item").forEach(r => { const g = C.items.get(r.id); o[r.key] = {tot: g ? g.tot : 0, fls: g ? g.fls.map(f => ({fl: f.fl, as: f.as, x: f.x, sum: f.sum, tot: f.tot, n: f.lines.length})) : []}; });
    return {o, floors: zb.floors, unused: C.unused.map(c => c.name)}; });
  const fT = M.floors.find(f => /Typical/.test(f.n));
  ok(fT && fT.x === 8 && fT.auto, "“Typical 1st to 8th floor” counted × 8 (flagged as read from its name)");
  const w = M.o[K.wall];
  ok(w && w.fls.length === 2 && near(w.fls[0].sum, 489.5) && near(w.fls[1].sum, 200) && near(w.tot, 489.5 + 200 * 8), "masonry floor by floor: GF 489.5, typical 200 × 8 → total " + (w && w.tot));
  ok(w && w.fls[0].n === 2, "GF has the wall row and the door as its own Less row");
  const sl = M.o[K.slab], stl = M.o[K.steel];
  ok(sl && near(sl.tot, 100 + 100 * 8), "slab: 100 cft GF + 100 × 8 typical = " + (sl && sl.tot));
  ok(stl && near(stl.tot, (100 + 800) * 4.5 / 1000), "steel (Ton) = slab cft × 4.5 kg / cft ÷ 1000, floor by floor: " + (stl && stl.tot));
  ok(M.unused.includes("Railing") && !M.unused.includes("Block wall 6in"), "the railing is measured but in no item: Not in BOQ");

  console.log("your own calculation: pasted from Excel");
  await T(K => { const zb = zdTakeoff.P.proj.zb, r = zb.rows.find(x => x.key === K.tile); document.querySelector(`#zbRoot tr[data-r="${r.id}"]`).click(); }, K);
  await T(() => document.querySelector('#zbRoot [data-z="import"]').click()); await wait(200);
  await page.fill("#ziX", "Description\tFloor\tNos\tL\tB\nLobby\tGround floor\t1\t12\t8\nLess: column\tGround floor\t2\t1.5\t1.5\nSub-total\t\t\t\t\n");
  await wait(150); const pv = await T(() => document.getElementById("ziP").textContent);
  ok(/2 rows/.test(pv), "the paste is read: " + pv);
  await page.click("#dlgOk"); await wait(300);
  const tile = await T(async K => { const Mo = await zdTakeoff.boqMod(), C = Mo.model(zdTakeoff.boqApi()), r = zdTakeoff.P.proj.zb.rows.find(x => x.key === K.tile); return {tot: C.items.get(r.id).tot, meas: r.meas.length}; }, K);
  ok(tile.meas === 2 && near(tile.tot, 200 - 4 + 96 - 4.5), "floor tile = takeoff 196 + lobby 96 − 2 columns 4.5 = 287.5 → " + tile.tot);

  if (process.env.TK_SHOT) { await T(K => { const r = zdTakeoff.P.proj.zb.rows.find(x => x.key === K.wall); document.querySelector(`#zbRoot tr[data-r="${r.id}"]`).click(); }, K); await wait(200); await page.screenshot({path: process.env.TK_SHOT + "_boq.png"}); }
  console.log("check");
  await T(() => document.querySelector('#zbRoot [data-z="check"]').click()); await wait(250);
  const chk = await T(() => document.getElementById("dlgB").textContent); await T(() => document.getElementById("dlgCancel").click()); await wait(150);
  ok(/× 8/.test(chk) && /Railing/.test(chk), "Check lists the typical floor × 8 and the railing not in the BOQ");

  console.log("library: an item split into a), b) …, a line for what the drawings do not show, a stale reference");
  const sp = lib.subs.filter(x => x.parent !== K.tile), par = sp.length ? sp[0].parent : "", two = sp.filter(x => x.parent === par).slice(0, 2).map(x => x.key), nil = lib.nil.find(x => x.key !== K.tile);
  const add = await T(async a => { const M = await zdTakeoff.boqMod(); const n = await M.addFromLibrary(zdTakeoff.boqApi(), a.keys); const zb = zdTakeoff.P.proj.zb;
    const h = zb.rows.find(r => r.key === a.par), i = zb.rows.indexOf(h);
    return {n, head: h ? {t: h.t, para: !!h.para} : null, next: zb.rows.slice(i + 1, i + 3).map(r => ({t: r.t, no: r.no, key: r.key, bold: /^\*\*.+\*\*$/.test(r.desc)}))}; }, {keys: two.concat(nil ? [nil.key] : []), par});
  ok(two.length === 2 && add.n === 3 && add.head && add.head.t === "head" && add.head.para && add.next.every((x, j) => x.t === "item" && x.key === two[j] && x.bold && /^[a-z]\)$/.test(x.no)),
    "two sub-items ticked: their item becomes the paragraph, a) b) under it in bold → " + JSON.stringify(add.next.map(x => x.no + " " + x.key)));
  await T(k => { const zb = zdTakeoff.P.proj.zb, r = zb.rows.find(x => x.key === k); r.desc = "**Ditto item 9.9.9 but on the terraces**"; zdTakeoff.save(); }, two[0]);
  await T(() => document.querySelector('#zbRoot [data-z="check"]').click()); await wait(250);
  const chk2 = await T(() => document.getElementById("dlgB").textContent); await T(() => document.getElementById("dlgCancel").click()); await wait(150);
  ok(/refers to item 9\.9\.9/.test(chk2), "Check: a text that refers to an item not in the BOQ (Ditto item 9.9.9) is listed");

  console.log("Excel in the house format");
  await T(() => { const h = zdTakeoff.P.proj.zb.head; h.title = "TEST TOWER"; h.factor = 1; h.dec = 0; const r = zdTakeoff.P.proj.zb.rows.find(x => x.t === "item"); r.rate = "250"; r.rsrc = "Test quote"; r.rdate = "2026-12-20"; zdTakeoff.save(); });
  const dl = async (sel, pre) => { const [d] = await Promise.all([page.waitForEvent("download", {timeout: 30000}), sel()]); const f = path.join(os.tmpdir(), (pre || "tkboq_") + d.suggestedFilename()); await d.saveAs(f); return f; };
  const xf = await dl(() => T(() => document.querySelector('#zbRoot [data-z="xls"]').click()));
  ok(/_BOQ\.xlsx$/.test(xf), "saved " + path.basename(xf));
  const ExcelJS = require(path.join(LIBS, "exceljs")), wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(xf);
  const names = wb.worksheets.map(s => s.name);
  ok(JSON.stringify(names) === JSON.stringify(["Main BOQ", "Measurement", "BOQ Summary", "Parameters & Notes"]), "sheets: " + names.join(", "));
  const mb = wb.getWorksheet("Main BOQ"), ms = wb.getWorksheet("Measurement");
  const cells = (ws, col) => { const o = []; ws.eachRow((r, n) => { const v = r.getCell(col).value; o.push({n, v}); }); return o; };
  const fo = c => (c.value && c.value.formula) || "";
  ok(mb.getCell("B2").value === "TEST TOWER" && mb.getCell("I3").value === 1, "Main BOQ title and the quantity factor in I3");
  ok(mb.getCell("C5").value === "Description" && mb.getCell("G5").value === "Amount- Rs." && mb.getCell("C5").font.name === "Arial", "Main BOQ heading row 5 in the house layout (Arial)");
  const fl = cells(mb, 2).filter(x => typeof x.v === "string" && /^[ivxl]+-$/.test(x.v)).map(x => ({n: x.n, rn: x.v, nm: mb.getCell("C" + x.n).value}));
  const gf = fl.find(x => x.nm === "Ground floor"), f1 = fl.find(x => x.nm === "1st Floor"), f8 = fl.find(x => x.nm === "8th Floor");
  ok(gf && f1 && f8 && gf.rn === "i-" && f1.rn === "ii-" && f8.rn === "ix-", "floor rows i- Ground floor, ii- 1st Floor … ix- 8th Floor (the typical floor a row a floor)");
  const fq = gf && mb.getCell("E" + gf.n).value, tq = f1 && mb.getCell("E" + f1.n).value;
  ok(fq && /^ROUND\(Measurement!K\d+\*\$I\$3,0\)$/.test(fq.formula), "a floor row's quantity = ROUND(Measurement!<floor Sub-total> × $I$3, 0) → " + (fq && fq.formula));
  ok(tq && /^ROUND\(Measurement!K\d+\/8\*\$I\$3,0\)$/.test(tq.formula), "a typical floor's rows: its Sub-total ÷ 8 → " + (tq && tq.formula));
  const sub = fq && ms.getCell(fq.formula.match(/K(\d+)/)[0]);
  ok(sub && /^SUBTOTAL\(9,K\d+:K\d+\)$/.test(fo(sub)) && /^Sub-total/.test(ms.getCell("D" + sub.row).value) && !ms.getCell("B" + sub.row).value, "…which is the floor's Sub-total row (SUBTOTAL 9; no Floor, so SUMIFS never counts it)");
  const r1 = f1 && mb.getCell("F" + f1.n).value; ok(r1 && /^F\d+$/.test(r1.formula || ""), "later floor rows take the first floor row's rate (=F…)");
  const hdr = ms.getRow(4).values.slice(1);
  ok(JSON.stringify(hdr.slice(0, 11)) === JSON.stringify(["S.No", "Floor", "Location / space", "Description", "Floors (x)", "Nos", "Length (ft)", "Breadth (ft)", "Height / Depth (ft)", "CAD qty", "Quantity"]), "Measurement columns as Askari-11: " + hdr.join(" | "));
  const tots = cells(ms, 4).filter(x => typeof x.v === "string" && /^TOTAL ITEM/.test(x.v));
  ok(tots.length === 5, "one block per item in the BOQ (5 TOTAL rows)");
  const wTot = tots.find(x => near((ms.getCell("K" + x.n).value || {}).result, 2089.5));
  ok(wTot && /^SUBTOTAL\(9,K\d+:K\d+\)$/.test(fo(ms.getCell("K" + wTot.n))), "masonry block TOTAL 2,089.5 cft = SUBTOTAL of the block");
  const data = cells(ms, 11).filter(x => /^E\d+\*F\d+\*IF\(J/.test(fo(ms.getCell("K" + x.n))));
  const typ = data.find(x => ms.getCell("E" + x.n).value === 8);
  ok(data.length > 5 && typ && /\(typical x8\)/.test(ms.getCell("B" + typ.n).value), "rows: Quantity = Floors (x) × Nos × L × B × H (CAD qty for L × B); typical rows Floors (x) = 8, labelled " + (typ && ms.getCell("B" + typ.n).value));
  const less = cells(ms, 4).find(x => typeof x.v === "string" && /^Less: Opening/.test(x.v));
  ok(less && ms.getCell("F" + less.n).value < 0 && near((ms.getCell("K" + less.n).value || {}).result, -10.5), "a deduction is its own row, Nos negative: " + (less && ms.getCell("D" + less.n).value) + " → " + (less && ms.getCell("K" + less.n).value.result));
  const nib = cells(ms, 1).find(x => typeof x.v === "string" && /^NOT IN BOQ/.test(x.v));
  ok(nib && /Railing/.test(ms.getCell("D" + (nib.n + 1)).value), "Not in BOQ: the railing, after the blocks");
  const stR = cells(ms, 4).filter(x => typeof x.v === "string" && /^Steel in/.test(x.v));
  ok(stR.length === 2 && stR.every(x => /^Measurement!K\d+(\/8)?$/.test(fo(ms.getCell("G" + x.n))) && ms.getCell("H" + x.n).value === 4.5) && stR.some(x => /\/8$/.test(fo(ms.getCell("G" + x.n)))),
    "steel rows read the concrete block's floor Sub-total (÷ 8 on the typical floor) × 4.5 kg / cft");
  const rs = cells(mb, 10).find(x => x.v === "Test quote, 20-Dec-2026");
  ok(!!rs, "the rate's source and date beside it (column J, not printed)");
  ok(/^B1:H\d+$/.test(mb.pageSetup.printArea || "") && /Page &P of &N/.test(mb.headerFooter.oddFooter || ""), "print area B:H, footer Page n of N → " + mb.pageSetup.printArea);
  const pt = cells(mb, 3).filter(x => typeof x.v === "string" && /^Amount- PKR's BOQ No\. \d/.test(x.v));
  ok(pt.length === 2 && /\(Grey Structure/.test(pt[0].v), "part totals: " + pt.map(x => x.v).join(" / "));
  const gt = cells(mb, 3).find(x => typeof x.v === "string" && /^GRAND TOTAL/.test(x.v));
  ok(gt && /BOQ No\. 1 \+ BOQ No\. 2/.test(gt.v), "grand total of both BOQs: " + (gt && gt.v));
  const sm = wb.getWorksheet("BOQ Summary"), smq = cells(sm, 5).filter(x => /'Main BOQ'!E/.test(fo(sm.getCell("E" + x.n))));
  ok(smq.length === 5 && smq.some(x => /^SUM\('Main BOQ'!E\d+:E\d+\)$/.test(fo(sm.getCell("E" + x.n)))), "BOQ Summary: each item's quantity and amount = its Main BOQ rows added");
  ok(nil && cells(mb, 3).some(x => x.v === nil.nil), "an item with no quantity prints its line: " + (nil && nil.nil));
  ok(!cells(mb, 3).some(x => typeof x.v === "object" && x.v && x.v.richText && /terraces/.test(x.v.richText.map(t => t.text).join(""))), "sub-items with no quantity (and their paragraph) are left out");
  const pn = wb.getWorksheet("Parameters & Notes");
  ok(pn.getCell("A3").value === "Key" && cells(pn, 1).some(x => x.v === "QF") && cells(pn, 1).some(x => /^KG-1$/.test(x.v)), "Parameters & Notes: Key | Description | Value | Unit | Source, with the factor and the kg / cft");

  console.log("Excel options: a sheet per item, a typical floor on one row");
  await T(() => { const h = zdTakeoff.P.proj.zb.head; h.msheets = "each"; h.typ = "one"; zdTakeoff.save(); });
  const xf2 = await dl(() => T(() => document.querySelector('#zbRoot [data-z="xls"]').click()), "tkboq2_");
  const wb2 = new ExcelJS.Workbook(); await wb2.xlsx.readFile(xf2);
  const n2 = wb2.worksheets.map(s => s.name), it2 = n2.filter(n => /^\d+(\.\d+)* /.test(n));
  ok(n2[0] === "Main BOQ" && it2.length === 5 && n2.includes("Measurement") && n2.slice(-2).join() === "BOQ Summary,Parameters & Notes", "sheets: " + n2.join(", "));
  const mb2 = wb2.getWorksheet("Main BOQ"), one = cells(mb2, 3).find(x => x.v === "Typical 1st to 8th floor (8 floors)");
  ok(one && /^ROUND\('[0-9.]+ [^']+'!K\d+\*\$I\$3,0\)$/.test(fo(mb2.getCell("E" + one.n))), "one row for the typical floor, linked to its item's own sheet → " + (one && fo(mb2.getCell("E" + one.n))));
  ok(it2.every(n => wb2.getWorksheet(n).getCell("A4").value === "S.No"), "every item sheet has its heading in row 4");
  await T(() => { const h = zdTakeoff.P.proj.zb.head; h.msheets = "one"; h.typ = "each"; zdTakeoff.save(); });

  console.log("closed with Escape, kept with the project");
  await page.keyboard.press("Escape"); await wait(200);
  ok(!(await page.$("#zbRoot")) && (await T(() => zdTakeoff.P.proj.zb.rows.length)) > 5, "closed; the BOQ stays in the project");
  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
