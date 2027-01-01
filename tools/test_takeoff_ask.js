#!/usr/bin/env node
/* Browser test: a request read whole and run (takeoff/request.js reads it, reqRun in takeoff.js runs it by the same agents as the buttons) — English and Roman Urdu,
   on drawings written here with their hand figures:
     framing plan   nine 24 × 24 columns at x 0, 20, 45 ft and y 0, 18, 40 ft, beams 12" wide: B1 along y 0, B2 along y 18, B3 the rest. Clear 18 + 23 = 41 ft a row,
                    centre to centre 20 + 25 = 45; B3 41 + 3 × (16 + 20) = 149 ft clear, 45 + 3 × 40 = 165 centre to centre
     slabs          S1: 480 × 360 in to its outer face = 1,200 Sft, a void 249.5, a duct 4, a lift 26.694 -> net 919.806 Sft, at 6" 459.90 cft; S2 beside it, 20 × 20 ft
     walls          9" and 4½" walls with doorways D1 (4 ft) and D4 (3 ft): 9" 48 ft along y 0 and 28 along x 0, D1 in the first; the 4½" one has D4
     the apartment  tools/takeoff_apartment_fixture.js: 8 rooms, 2 of them baths, on 3 pages
     python -m http.server 8765 --bind 127.0.0.1 ; TK_LIBS=/path/with/node_modules node tools/test_takeoff_ask.js   (TK_URL for another port) */
const path = require("path"), fs = require("fs"), pw = require("playwright"), A = require("./takeoff_apartment_fixture.js");
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/", LIBS = process.env.TK_LIBS || "";
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) fails++; };
const near = (a, b, t) => a != null && Math.abs(a - b) <= (t == null ? 0.02 : t);
const L = (lay, x0, y0, x1, y1) => ["0", "LINE", "8", lay, "10", String(x0), "20", String(y0), "30", "0", "11", String(x1), "21", String(y1), "31", "0"];
const TX = (lay, x, y, h, s) => ["0", "TEXT", "8", lay, "10", String(x), "20", String(y), "30", "0", "40", String(h), "1", s];
const PL = (lay, P) => ["0", "LWPOLYLINE", "8", lay, "90", String(P.length), "70", "1", ...P.flatMap(p => ["10", String(p[0]), "20", String(p[1])])];
const R = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], bx = (lay, x0, y0, x1, y1) => [...L(lay, x0, y0, x1, y0), ...L(lay, x1, y0, x1, y1), ...L(lay, x1, y1, x0, y1), ...L(lay, x0, y1, x0, y0)];
const dxfOf = ents => ["0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1015", "9", "$INSUNITS", "70", "1", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES", ...ents, "0", "ENDSEC", "0", "EOF"].join("\n");
const X = [0, 240, 540], Y = [0, 216, 480], bm = (x0, y0, x1, y1, s) => { const h = y0 === y1; return [...(h ? [...L("BEAM", x0, y0 - 6, x1, y0 - 6), ...L("BEAM", x0, y0 + 6, x1, y0 + 6)] : [...L("BEAM", x0 - 6, y0, x0 - 6, y1), ...L("BEAM", x0 + 6, y0, x0 + 6, y1)]), ...TX("Text", h ? (x0 + x1) / 2 - 30 : x0 + 10, h ? y0 + 9 : (y0 + y1) / 2, 7, s)]; };
const FRAME = [...X.flatMap(x => Y.flatMap(y => PL("COLUMNS", R(x - 12, y - 12, 24, 24)))), ...Y.flatMap((y, j) => [[12, 228], [252, 528]].flatMap(([a, b]) => bm(a, y, b, y, ["B1 12x24", "B2 12x18", "B3 12x24"][j]))), ...X.flatMap(x => [[12, 204], [228, 468]].flatMap(([a, b]) => bm(x, a, x, b, "B3 12x24"))), ...TX("Text", 150, -90, 12, "FIRST FLOOR FRAMING PLAN")];
const SLABS = [...bx("S-Beam", 0, 0, 480, 360), ...bx("S-Beam", 12, 12, 468, 348), ...L("S-Beam", 234, 12, 234, 348), ...L("S-Beam", 246, 12, 246, 348), ...L("S-Beam", 246, 174, 468, 174), ...L("S-Beam", 246, 186, 468, 186), ...TX("Text", 330, 260, 9, "VOID"), ...TX("Text", 60, 280, 9, "S1"),
  ...bx("DUCTS", 100, 100, 124, 124), ...L("DUCTS", 100, 100, 124, 124), ...L("DUCTS", 100, 124, 124, 100), ...bx("SHEAR WALLS", 300, 40, 380, 120), ...bx("SHEAR WALLS", 309, 49, 371, 111), ...bx("COLUMNS", 228, 168, 252, 192),
  ...bx("S-Beam", 700, 0, 940, 240), ...bx("S-Beam", 712, 12, 928, 228), ...TX("Text", 800, 120, 9, "S2"), ...TX("Text", 120, -40, 12, "BEAMS FRAMING LAYOUT PLAN (FIRST FLOOR SLAB)")];
const wl = (x0, y0, x1, y1, t) => y0 === y1 ? [...L("WALL", x0, y0 - t / 2, x1, y0 - t / 2), ...L("WALL", x0, y0 + t / 2, x1, y0 + t / 2)] : [...L("WALL", x0 - t / 2, y0, x0 - t / 2, y1), ...L("WALL", x0 + t / 2, y0, x0 + t / 2, y1)], jamb = (x, y, t) => L("WALL", x, y - t / 2, x, y + t / 2);
const WALLS = [...[[0, 0], [600, 0], [0, 360], [600, 360]].flatMap(([x, y]) => PL("COLUMNS", R(x - 12, y - 12, 24, 24))),
  ...wl(12, 0, 150, 0, 9), ...jamb(150, 0, 9), ...jamb(198, 0, 9), ...wl(198, 0, 588, 0, 9), ...TX("Text", 166, 14, 7, "D1"), ...wl(12, 360, 588, 360, 9), ...wl(0, 12, 0, 348, 9), ...wl(600, 12, 600, 348, 9),
  ...wl(300, 4.5, 300, 160, 4.5), ...L("WALL", 297.75, 160, 302.25, 160), ...L("WALL", 297.75, 196, 302.25, 196), ...wl(300, 196, 300, 355.5, 4.5), ...TX("Text", 312, 174, 7, "D4"), ...TX("Text", 80, 200, 9, "OFFICE"), ...TX("Text", 400, 200, 9, "SHOP"), ...TX("Text", 150, -90, 12, "GROUND FLOOR PLAN")];
(async () => {
  if (!LIBS || !fs.existsSync(path.join(LIBS, "@mlightcad/dxf-json"))) { console.log("TK_LIBS must hold pdfjs-dist, pdf-lib and @mlightcad/* — see the header"); process.exit(2); }
  const browser = await pw.chromium.launch(), ctx = await browser.newContext({viewport: {width: 1440, height: 900}}); await require("./zd_unlock")(ctx);
  await ctx.route(/cdn\.jsdelivr\.net/, r => { const u = r.request().url(), H = {"Access-Control-Allow-Origin": "*"}, js = "text/javascript";
    if (/pdf\.worker\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.worker.min.mjs"), contentType: js, headers: H});
    if (/pdf\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.min.mjs"), contentType: js, headers: H});
    if (/pdf-lib.*esm/.test(u)) return r.fulfill({path: path.join(LIBS, "pdf-lib/dist/pdf-lib.esm.min.js"), contentType: js, headers: H});
    if (/pdf-lib/.test(u)) return r.fulfill({path: path.join(LIBS, "pdf-lib/dist/pdf-lib.min.js"), contentType: js, headers: H});
    let m = /@mlightcad\/libredwg-web@[^/]+\/(.+)$/.exec(u); if (m) return r.fulfill({path: path.join(LIBS, "@mlightcad/libredwg-web", m[1]), contentType: /\.wasm$/.test(m[1]) ? "application/wasm" : js, headers: H});
    m = /@mlightcad\/dxf-json@[^/]+\/(.+)$/.exec(u); if (m) return r.fulfill({path: path.join(LIBS, "@mlightcad/dxf-json", m[1]), contentType: js, headers: H});
    return r.abort(); });
  const cloud = []; await ctx.route(/anthropic\.com|openai\.com|claude\.ai/, r => { cloud.push(r.request().url()); return r.abort(); });
  const page = await ctx.newPage(), errors = []; page.on("pageerror", e => errors.push(String(e))); page.setDefaultTimeout(15000);
  await page.goto(URL, {waitUntil: "load"}); await page.waitForTimeout(600);
  const T = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms || 250);
  await T(() => { localStorage.setItem("zdTakeoffAiEngine", "rules"); localStorage.setItem("zdTakeoffUser", "Tester"); });
  const open = async (name, file) => { if (!(await page.isVisible("#bNewProj"))) { await page.click("#bProjects"); await page.waitForSelector("#bNewProj", {state: "visible"}); } await page.click("#bNewProj"); await page.fill("#dlgName", name); await page.click("#dlgOk"); await wait(400);
    await page.setInputFiles("#fileIn", Buffer.isBuffer(file) ? {name: name + ".pdf", mimeType: "application/pdf", buffer: file} : {name: name + ".dxf", mimeType: "application/dxf", buffer: Buffer.from(dxfOf(file), "utf8")});
    await page.waitForFunction(nm => { const Z = zdTakeoff, F = Z.P.proj.files[0]; const web = [...document.querySelectorAll("#dlgBack.on #dlgF button")].find(x => x.textContent === "Read in the browser"); if (web) web.click();
      return Z.P.proj.name === nm && F && Z.S.fileId === F.id && Z.S.page && Z.S.geo && Z.S.geo[Z.S.key] && Z.S.geo[Z.S.key].segs.length; }, name, {timeout: 60000}); await wait(700); };
  const log = () => T(() => [...document.querySelectorAll("#aiLog .aimsg")].map(d => d.textContent)), dlg = rx => page.waitForFunction(s => document.getElementById("dlgBack").classList.contains("on") && new RegExp(s).test(document.getElementById("dlgT").textContent), rx.source || rx);
  let from = 0; const start = async t => { from = (await log()).length; await T(t => { window.__r = null; zdTakeoff.agentCmd(t).then(r => { window.__r = {v: r === undefined ? null : JSON.parse(JSON.stringify(r))}; }, e => { window.__r = {e: String(e)}; }); }, t); }, done = async () => { await page.waitForFunction(() => window.__r, null, {timeout: 60000}); await wait(150); return (await T(() => window.__r)).v; };
  const said = async () => (await log()).slice(from).join("\n"), items = () => T(() => { const Z = zdTakeoff, P = Z.P.proj; return P.items.map(i => ({id: i.id, kind: i.kind, label: i.label || "", c: P.conds.find(c => c.id === i.cond).name, t: P.conds.find(c => c.id === i.cond).type, n: i.pts.length, page: i.page, q: Z.qtyOf(i), ow: i.ow, oh: i.oh, ai: !!i.ai})); });

  console.log("B1 to B8 ki clear length aur centerline alag dikhao");
  await open("Frame", FRAME); await start("B1 to B8 ki clear length aur centerline alag dikhao"); let r = await done(), s = await said(), I = await items();
  ok(/Read as:.*Beams.*marks B1 … B8.*clear length, centre to centre/.test(s), "how it was read is said first: " + s.split("\n")[1]);
  const m = Object.fromEntries((r.by_mark || []).map(x => [x.mark, x])); ok(m.B1 && near(m.B1.clear_ft, 41, 0.05) && near(m.B1.centre_ft, 45, 0.05) && near(m.B2.clear_ft, 41, 0.05) && near(m.B3.clear_ft, 149, 0.1) && near(m.B3.centre_ft, 165, 0.1), "each mark, clear and centre to centre: " + JSON.stringify(r.by_mark));
  ok(/Not found on this page: B4, B5, B6, B7, B8/.test(s), "the marks that are not on the page are named, never dropped"); ok(I.length === 12 && I.every(i => i.ai), "12 spans on the sheet, marked AI");
  await start("beam B2 clear span only"); r = await done(); I = await items(); ok(r.by_mark.length === 1 && r.by_mark[0].mark === "B2" && I.length === 12, "one mark run again: its two spans replaced, the other ten left as they are (" + I.length + ")");
  await start("aakhri kaam wapas lo"); await done(); I = await items(); ok(/Undo/.test(await said()) && I.length > 0, "“aakhri kaam wapas lo” takes back the last run (" + I.length + " left)");
  await start("B1 beam ka concrete, laal wale"); r = await done(); ok(r && r.asked && /Nothing was run/.test(await said()), "a word with no place (" + (r && r.asked) + "): one question, nothing run");

  console.log("Trace slab S1, list the openings, net concrete at 6 inches");
  await open("Slabs", SLABS); await start("Trace slab S1, list the openings, net concrete at 6 inches"); r = await done(); s = await said(); I = await items();
  ok(r.slabs === 1 && near(r.net_sft, 919.806, 0.5), "only the slab S1 stands in, net 919.81 Sft (" + r.slabs + ", " + r.net_sft + ")"); ok(near(r.conditions[0].cft, 459.9, 0.3), "concrete at 6\": 459.90 cft (" + r.conditions[0].cft + ")");
  ok(/Openings, each one/.test(s) && /3Duct|Duct/.test(s) && (s.match(/Total deducted/g) || []).length === 1 && I.filter(i => i.kind === "ded").length === 3, "its three openings listed one by one, with their total");
  await start("Trace slab S7, list the openings"); r = await done(); ok(r.asked === "S7" && (await items()).length === I.length && /not written on this page/.test(await said()), "a mark that is not on the page: asked, nothing run");
  await start("slab ka net area nikalo, sirf ducts minus karo"); r = await done(); ok(r.slabs === 2 && near(r.gross_sft, 1600, 0.5) && near(r.deducted_sft, 4, 0.05) && /not deducted, as you asked/.test(await said()), "every slab, only the duct off: 1,600 − 4 (" + r.gross_sft + " − " + r.deducted_sft + "); the void and the lift are listed as not deducted");

  console.log("9 inch ki masonry ki centerline nikalo, columns hatao aur D1 doors deduct karo");
  await open("Walls", WALLS); await start("9 inch ki masonry ki centerline nikalo, columns hatao aur D1 doors deduct karo"); await dlg("Block masonry"); s = await said();
  ok(/Read as:.*Masonry.*9".*without columns.*deduct D1/.test(s), "read as: " + s.split("\n")[1]);
  const D = await T(() => ({th: document.getElementById("bmTh").value, mat: document.getElementById("bmMat").value, d1: document.querySelector('[data-bmh="D1"]').value, d4: document.querySelector('[data-bmh="D4"]').value, dh: document.getElementById("bmDH").value, wh: document.getElementById("bmWH").value, tx: document.getElementById("dlgB").textContent}));
  ok(D.th === "9" && D.mat === "brick" && +D.d1 > 0 && D.d4 === "" && D.dh === "" && D.wh === "" && /every run stops at a column/.test(D.tx), "the dialog is filled in: only 9\", brick, D1 with its height, D4 and the untagged ones blank, columns out (" + JSON.stringify([D.th, D.mat, D.d1, D.d4, D.dh, D.wh]) + ")");
  await page.fill('[data-bmw="D1"]', "4"); await page.fill('[data-bmh="D1"]', "7"); await page.fill("#bmF", "12"); await page.fill("#bmS", "7.5"); await page.click("#dlgOk"); await done(); I = await items(); const runs = I.filter(i => i.kind === "shape"), ops = I.filter(i => i.kind === "open");
  const ft = await T(() => { const Z = zdTakeoff, k = Z.P.proj.scales[Z.S.key].ptPerFt; return Z.P.proj.items.filter(i => i.kind === "shape").reduce((a, i) => a + i.pts.reduce((b, p, x) => x ? b + Math.hypot(p[0] - i.pts[x - 1][0], p[1] - i.pts[x - 1][1]) : 0, 0) / k, 0); });
  ok(runs.length === 4 && runs.every(i => /9"/.test(i.c)) && near(ft, 48 + 48 + 28 + 28, 0.1), "only the 9\" walls, column face to column face: 48 + 48 + 28 + 28 = 152 ft (" + ft.toFixed(2) + ")");
  ok(ops.length === 1 && /D1/.test(ops[0].label) && ops[0].ow === 4 && ops[0].oh === 7, "D1 deducted, 4 × 7 ft, and nothing else (" + JSON.stringify(ops.map(i => [i.label, i.ow, i.oh])) + ")");
  await start("4.5 inch ki deewar, openings minus kar ke"); await dlg("Block masonry"); ok(await T(() => document.getElementById("bmTh").value) === "4.5" && await T(() => +document.querySelector('[data-bmh="D4"]').value > 0), "the 4½\" walls with every opening deducted"); ok(await page.inputValue("#bmS") === "7.5" && parseFloat(await page.inputValue("#bmF")) === 12, "the floor height and slab typed the first time are this floor's now: not typed again"); await page.fill('[data-bmw="D4"]', "3"); await page.click("#dlgOk"); await done(); I = await items();
  ok(I.filter(i => /9"/.test(i.c)).length === 5 && I.filter(i => /4½/.test(i.c) && i.kind === "open").length === 1, "added beside the 9\" ones, which stay as they are (" + I.length + " on the sheet)");
  await start("diwarein napo"); await dlg("Walls agent"); ok(true, "“diwarein napo”: the thickness is asked, with those found on the drawing"); await page.click("#dlgCancel"); await done();
  await start("9 inch ki deewar nikalo, columns nikal do"); r = await done(); ok(r.why === "both" && (await items()).length === I.length, "“columns nikal do” after walls can mean either: asked");

  console.log("tamam kamron ka area nikalo, bath chhor kar");
  await open("Apartment", A.pdf()); await page.click("#bNewCond"); await page.selectOption("#cPre", {label: "Floor area"}); await page.click("#dlgOk"); await wait(250);
  await start("tamam kamron ka area nikalo, bath chhor kar"); await dlg("^Where"); await page.click('input[name="arW"][value="all"]'); await page.click("#dlgOk"); await done(); I = await items(); const rooms = I.filter(i => i.t === "area" && i.kind === "shape");
  ok(rooms.length === A.ROOMS.length - 2 && !rooms.some(i => /BATH/i.test(i.label)), "every room but the two baths (" + rooms.map(i => i.label).join(", ") + ")"); ok(rooms.every(i => near(i.q, A.REF.rooms[i.label.toUpperCase()].area, 0.5)), "each within 0.5 Sft of the drawing"); ok(/Left out as you asked/.test(await said()), "the rooms left out are named");
  await start("bedroom mein skirting aur paint nikalo, height 10 foot"); await dlg("Finishes"); const Fq = await T(() => ({h: document.getElementById("fnH").value, i: document.getElementById("fnIn").value, w: document.getElementById("fnWl").checked, s: document.getElementById("fnSk").checked, c: document.getElementById("fnCl").checked}));
  ok(parseFloat(Fq.h) === 10 && /bedroom/.test(Fq.i) && Fq.w && Fq.s && !Fq.c, "finishes filled in: 10 ft, bedrooms only, paint and skirting, no ceiling (" + JSON.stringify(Fq) + ")"); await page.click("#dlgOk"); r = await done(); ok(r.rooms.length > 0 && r.rooms.every(x => /BED/i.test(x.name)), "only the bed rooms have them (" + r.rooms.map(x => x.name).join(", ") + ")");
  const n0 = (await items()).length; await start("count the fire rated doors"); r = await done(); s = await said(); ok(r.asked === "fire rated" && (await items()).length === n0 && /fire rated/.test(s) && /Nothing was run/.test(s), "“fire rated” has no place on this drawing: one question, nothing run");
  await T(() => { const L = [...document.querySelectorAll('#aiLog [data-rq="go"]')]; L[L.length - 1].click(); }); await page.waitForFunction(n => zdTakeoff.P.proj.items.length > n, n0); await wait(300); ok((await items()).some(i => i.t === "count"), "“Do it without” counts the doors");
  await T(() => { const Z = zdTakeoff, P = Z.P.proj, f = P.files[0].id; P.sheets = {[f + ":1"]: {no: "A-101", title: "Ground floor plan", floor: "Ground floor"}, [f + ":2"]: {no: "A-102", title: "First floor plan", floor: "First floor"}, [f + ":3"]: {no: "A-103", title: "Second floor plan", floor: "Second floor"}}; P.items = P.items.filter(i => (P.conds.find(c => c.id === i.cond) || {}).type !== "count"); Z.refresh(); });
  await start("pehli manzil ke darwaze gino"); await done(); I = (await items()).filter(i => i.t === "count"); ok(await T(() => zdTakeoff.S.pageNo) === 2 && I.length > 0 && I.every(i => i.page === 2), "“pehli manzil ke darwaze”: page 2 is opened and counted, no question where (" + I.map(i => i.label || i.c).join(", ") + ")");
  await start("saatvin manzil ke darwaze gino"); r = await done(); ok(r.error && /cannot tell which page/.test(await said()), "a floor no page says it is: said, nothing counted on another");
  await start("count doors except D2"); r = await done(); ok(/On the whole page/.test(await said()), "a count on a sheet with one plan does not stop to ask where; it says so"); ok(r.counts && !("D2" in r.counts) && /Left out, as you asked: D2/.test(await said()), "a mark left out of a count is said (" + JSON.stringify(r.counts) + ")");
  ok(!cloud.length, "nothing left this browser"); ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close(); console.log(`\n${n - fails} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
