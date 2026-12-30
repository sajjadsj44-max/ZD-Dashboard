#!/usr/bin/env node
/* Browser test: the columns agent (▮ Columns) — columns by size, RCC walls on their centre lines, the caps up to the slab. On a DXF written here (inches):
     C1: three 24 × 24 columns, one of them four loose lines · C2: one 18 × 36 turned 30° · a round one, 24 dia · a lift core 14 × 10 ft with 12" walls (SW1) ·
     an L wall 9" thick, 10 ft and 6 ft outside · a 12" wall drawn open at the end where it meets a column, 5 ft clear
   floor to floor 11 ft, beam 21", slab 7": columns 9.25 ft high, caps 14" (1.1667 ft).
     python -m http.server 8765 --bind 127.0.0.1 ; TK_LIBS=/path/with/node_modules node tools/test_takeoff_rcccolumns.js   (TK_URL for another port) */
const path = require("path"), fs = require("fs"), pw = require("playwright");
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/", LIBS = process.env.TK_LIBS || "";
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) fails++; };
const near = (a, b, t) => Math.abs(a - b) <= (t == null ? 0.02 : t);
const L = (lay, x0, y0, x1, y1) => ["0", "LINE", "8", lay, "10", String(x0), "20", String(y0), "30", "0", "11", String(x1), "21", String(y1), "31", "0"];
const TX = (lay, x, y, h, s) => ["0", "TEXT", "8", lay, "10", String(x), "20", String(y), "30", "0", "40", String(h), "1", s];
const PL = (lay, P) => ["0", "LWPOLYLINE", "8", lay, "90", String(P.length), "70", "1", ...P.flatMap(p => ["10", String(p[0]), "20", String(p[1])])];
const R = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], box = (lay, x, y, w, h) => [0, 1, 2, 3].flatMap(i => { const q = R(x, y, w, h); return L(lay, ...q[i], ...q[(i + 1) % 4]); });
const turn = (P, cx, cy, a) => P.map(p => [cx + (p[0] - cx) * Math.cos(a) - (p[1] - cy) * Math.sin(a), cy + (p[0] - cx) * Math.sin(a) + (p[1] - cy) * Math.cos(a)]);
const dxfOf = ents => ["0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1015", "9", "$INSUNITS", "70", "1", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES", ...ents, "0", "ENDSEC", "0", "EOF"].join("\n");
const A = [...PL("COLUMNS", R(0, 0, 24, 24)), ...box("COLUMNS", 300, 0, 24, 24), ...PL("COLUMNS", R(600, 0, 24, 24)), ...PL("COLUMNS", turn(R(900, 0, 18, 36), 909, 18, Math.PI / 6)), "0", "CIRCLE", "8", "COLUMNS", "10", "1212", "20", "12", "30", "0", "40", "12",
  ...PL("SHEAR WALLS", R(0, 200, 168, 120)), ...PL("SHEAR WALLS", R(12, 212, 144, 96)), ...PL("SHEAR WALLS", [[300, 200], [420, 200], [420, 209], [309, 209], [309, 272], [300, 272]]),
  ...L("SHEAR WALLS", 624, 6, 684, 6), ...L("SHEAR WALLS", 684, 6, 684, 18), ...L("SHEAR WALLS", 684, 18, 624, 18),
  ...L("COLUMN GRID", 12, -100, 12, 400), ...L("COLUMN HATCH", 0, 0, 24, 24), ...TX("Text", 4, 30, 8, "C1"), ...TX("Text", 304, 30, 8, "C1"), ...TX("Text", 604, 30, 8, "C1"), ...TX("Text", 930, 40, 8, "C2"), ...TX("Text", 60, 325, 8, "SW1"), ...TX("Text", 1400, 300, 8, "C9"), ...TX("Text", 60, 400, 9, 'SLAB THICKNESS = 7"')];
/* no column layer at all: four columns hatched, a hatched wall, an empty box of a column's size */
const hat = (x, y, w, h) => { const s = 6, o = []; for (let i = 0; i < (w + h) / s; i++) { const a = [Math.max(0, i * s - h), Math.min(h, i * s)], b = [Math.min(w, i * s), Math.max(0, i * s - w)]; o.push(...L("0", x + a[0], y + a[1], x + b[0], y + b[1])); } return o; };
const B = [[0, 0], [300, 0], [600, 0], [900, 0]].flatMap(([x, y]) => [...PL("0", R(x, y, 18, 30)), ...hat(x, y, 18, 30)]).concat(PL("0", R(0, 200, 120, 9)), hat(0, 200, 120, 9), PL("0", R(300, 200, 24, 24)),
  PL("0", R(0, 400, 168, 120)), PL("0", R(12, 412, 144, 96)), hat(0, 400, 168, 12), hat(0, 508, 168, 12), hat(0, 412, 12, 96), hat(156, 412, 12, 96),   // (a lift core: a ring, its hatch with the same pen)
   TX("0", 0, -200, 9, "PLAN"));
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
  const page = await ctx.newPage(), errors = []; page.on("pageerror", e => errors.push(String(e)));
  await page.goto(URL, {waitUntil: "load"}); await page.waitForTimeout(600);
  const T = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms || 250);
  page.setDefaultTimeout(12000);
  const open = async (name, ents) => { if (!(await page.isVisible("#bNewProj"))) { await page.click("#bProjects"); await page.waitForSelector("#bNewProj", {state: "visible"}); } await page.click("#bNewProj"); await page.fill("#dlgName", name); await page.click("#dlgOk"); await wait(400);
    await page.setInputFiles("#fileIn", {name: name + ".dxf", mimeType: "application/dxf", buffer: Buffer.from(dxfOf(ents), "utf8")});
    await page.waitForFunction(nm => { const Z = zdTakeoff, F = Z.P.proj.files[0]; const web = [...document.querySelectorAll("#dlgBack.on #dlgF button")].find(x => x.textContent === "Read in the browser"); if (web) web.click();
      return Z.P.proj.name === nm && F && Z.S.fileId === F.id && Z.S.page && Z.S.cadSc && Z.S.cadSc[F.id] && Z.S.geo && Z.S.geo[Z.S.key] && Z.S.geo[Z.S.key].segs.length; }, name, {timeout: 60000}); await wait(700); };
  await open("Columns", A);
  const O = {page: true, H: 11, beam: 1.75}, run = o => T(o => zdTakeoff.columnsAgent(o), o), of = (r, rx, role) => r.conditions.filter(c => rx.test(c.cond) && (!role || c.role === role));
  console.log("columns, RCC walls and caps");
  const r = await run(O); if (r.error) { ok(false, r.error); await browser.close(); process.exit(1); }
  ok(r.columns === 5 && r.walls === 3, "5 columns and 3 RCC walls — the grid line, the hatch line and the shaft inside the core are none (" + r.columns + ", " + r.walls + ")");
  ok(near(r.slab_ft, 7 / 12, 1e-3) && near(r.h_ft, 9.25, 1e-3) && near(r.cap_ft, 1.1667, 1e-3), "slab 7\" from the note: columns 11 − 1.75 = 9.25 ft, caps 1.75 − 0.5833 = 1.1667 ft (" + r.h_ft + ", " + r.cap_ft + ")");
  const c1 = of(r, /^Column 24" × 24"/)[0], c2 = of(r, /^Column 18" × 36"/)[0], c3 = of(r, /^Column 24" dia/)[0];
  ok(c1 && c1.nos === 3 && near(c1.cft, 111) && near(c1.shut_sft, 222), "24 × 24: 3 × 2 × 2 × 9.25 = 111 cft, shuttering 3 × 8 × 9.25 = 222 Sft (" + (c1 && [c1.nos, c1.cft, c1.shut_sft]) + ")");
  ok(c2 && c2.nos === 1 && near(c2.cft, 41.625) && near(c2.shut_sft, 83.25), "18 × 36 turned 30°: 1.5 × 3 × 9.25 = 41.625 cft, 9 × 9.25 = 83.25 Sft (" + (c2 && [c2.cft, c2.shut_sft]) + ")");
  ok(c3 && c3.nos === 1 && near(c3.cft, Math.PI * 9.25, 0.15) && near(c3.shut_sft, 2 * Math.PI * 9.25, 0.3), "24 dia: π × 9.25 = 29.06 cft, 2π × 9.25 = 58.12 Sft (" + (c3 && [c3.cft, c3.shut_sft]) + ")");
  const w12 = of(r, /^RCC wall 12"/, "wall")[0], w9 = of(r, /^RCC wall 9"/, "wall")[0];
  ok(w12 && near(w12.len_ft, 49) && near(w12.cft, 49 * 9.25, 0.1), "12\" walls: the core 14 × 10 − 12 × 8 = 44 ft and the wall closed by the column's side 5 ft = 49 ft, 453.25 cft (" + (w12 && [w12.len_ft, w12.cft]) + ")");
  ok(w9 && near(w9.len_ft, 15.25) && near(w9.cft, 15.25 * 0.75 * 9.25, 0.1), "the 9\" L wall: 10 + 5.25 = 15.25 ft, its corner once, 105.80 cft (" + (w9 && [w9.len_ft, w9.cft]) + ")");
  const cc = of(r, /./, "colcap")[0], cw = of(r, /./, "wallcap");
  ok(cc && cc.nos === 5 && near(cc.cft, (12 + 4.5 + Math.PI) * 7 / 6, 0.05), "column caps, a row of their own: (12 + 4.5 + 3.142) × 1.1667 = 22.92 cft (" + (cc && cc.cft) + ")");
  ok(cw.length === 2 && near(cw.reduce((a, c) => a + c.cft, 0), (49 + 15.25 * 0.75) * 7 / 6, 0.1), "RCC wall caps: (49 + 11.4375) × 1.1667 = 70.51 cft (" + cw.map(c => c.cft) + ")");
  const bill = await T(() => { const Z = zdTakeoff; return Z.P.proj.conds.filter(c => Z.P.proj.items.some(i => i.cond === c.id)).reduce((a, c) => { const q = Z.condQ(c, "vol"); return a + (q ? q.v : 0); }, 0); }), sum = r.conditions.reduce((a, c) => a + c.cft, 0);
  ok(near(bill, sum, 0.3), "the bill's cft is the report's (" + bill.toFixed(2) + ", " + sum.toFixed(2) + ")");
  ok(c1.marks.join() === "C1" && c2.marks.join() === "C2" && w12.marks.join() === "SW1" && r.lonely_marks.join() === "C9", "marks: C1, C2 and SW1 beside their own; C9, with nothing near it, is said (" + r.lonely_marks + ")");
  ok(near(r.touch_ft, 1, 0.02), "the wall's 1 ft against the column is said, to take off the shuttering (" + r.touch_ft + ")");
  console.log("again, a person's correction, other heights");
  const N = () => T(() => zdTakeoff.P.proj.items.filter(i => i.colAuto).length), n1 = await N(); await run(O); ok(await N() === n1, "run again: replaced, not doubled (" + n1 + ", " + await N() + ")");
  await T(() => { const i = zdTakeoff.P.proj.items.find(i => i.colAuto === "col"); i.qa = "checked"; window.__id = i.id; }); const r2 = await run(O); ok(r2.kept === 1 && await N() === n1 && await T(() => !!zdTakeoff.P.proj.items.find(i => i.id === window.__id)), "one checked by a person stays, with nothing on top of it (" + r2.kept + " kept, " + await N() + ")");
  await T(() => { zdTakeoff.P.proj.items.find(i => i.id === window.__id).qa = ""; });
  const r3 = await run({page: true, H: 11, beam: 1.75, to: "slab"}); ok(near(r3.h_ft, 11 - 7 / 12, 1e-3) && !of(r3, /cap/).length && near(r3.conditions.reduce((a, c) => a + c.cft, 0), sum, 0.3), "to the slab's soffit: 10.4167 ft, no caps, the same cft in all (" + r3.conditions.reduce((a, c) => a + c.cft, 0).toFixed(2) + ")");
  const r4 = await run({page: true, H: 11}); ok(r4.no_beam && r4.to === "slab", "no beam depth known: to the slab's soffit, and said");
  const r5 = await run({page: true}); ok(!r5.h_ft && r5.conditions.every(c => !c.cft && c.plan_sft > 0) && !of(r5, /cap/).length, "no floor height: the plan areas alone, no volume made up");
  ok(/more than the floor/.test((await run({page: true, H: 1, beam: 1.75})).error || ""), "a beam deeper than the floor is refused");
  console.log("the report, the ready assembly, one Ctrl+Z");
  const rep = await T(async o => { const Z = zdTakeoff, r = Z.columnsAgent(o); document.getElementById("aiLog").innerHTML = ""; Z.columnsReport(r); return document.getElementById("aiLog").textContent; }, O);
  ok(/5 columns and 3 RCC walls/.test(rep) && /C9/.test(rep) && /take off/.test(rep) && /Steel kg/.test(rep), "the report says what was found, what was not and the steel");
  const seen = await T(() => { const p = document.getElementById("aiPanel"); if (!p.classList.contains("on")) document.getElementById("bClaude").click(); const m = document.querySelector("#aiLog .aimsg.tool"), t = m.querySelector("table"), a = m.getBoundingClientRect(), b = t.getBoundingClientRect(); return [a.left, b.left, b.right, a.right, m.scrollWidth - m.clientWidth].map(Math.round); });
  ok(seen[1] - seen[0] < 20 && seen[4] <= 1, "the report's table fills its message, under the first line, nothing cut off (" + seen + ")"); await T(() => document.getElementById("aiClose").click()); await wait(200);
  const asm = await T(() => { const Z = zdTakeoff, c = Z.P.proj.conds.find(c => /^Column 24" × 24"/.test(c.name) && Z.P.proj.items.some(i => i.cond === c.id)); Z.rccApply([c.id], "rcc-column"); const V = Z.condVars(c); return {n: c.asm.map(a => a.rcc).join(), bq: c.bq || "", V: V.V, sh: V.P * V.H}; });
  ok(asm.n === "shut,steel" && !asm.bq && near(asm.V, 111) && near(asm.sh, 222), "its own line is the concrete, so the assembly adds shuttering and steel only: V 111 cft (" + JSON.stringify(asm) + ")");
  const typed = await T(async () => { document.getElementById("aiLog").innerHTML = ""; await zdTakeoff.agentCmd('columns floor 11 ft beam 21" slab 7"'); return document.getElementById("aiLog").textContent; }); ok(/5 columns and 3 RCC walls/.test(typed) && /9\.25/.test(typed), "typed: columns floor 11 ft beam 21\" slab 7\"");
  await T(() => { zdTakeoff.columnsDialog(); }); await page.waitForSelector("#coF"); await page.fill("#coF", "11"); await page.fill("#coB", "21"); await page.selectOption("#coW", "page"); await page.click("#dlgOk"); await page.waitForFunction(() => !document.querySelector("#dlgBack.on")); await wait(500);
  ok(await N() === n1 && await T(() => zdTakeoff.P.proj.floorH) === 11, "the dialog gives the same, and keeps the floor height for the next page (" + await N() + ")");
  console.log("no column layer: by the hatch");
  await open("Flat", B); const f = await run({page: true, H: 10, beam: 1.5, slab: 0.5}); ok(!f.error && f.how === "look" && f.columns === 4 && f.walls === 2 && near(of(f, /^RCC wall 12"/, "wall")[0].len_ft, 44, 0.05), "four hatched columns, the hatched wall and the lift core, 44 ft of 12\" wall; the empty box is not taken (" + (f.error || f.columns + ", " + f.walls) + ")");
  ok(f.left && f.left.some(x => /plain box/.test(x.what)), "…and is said (" + JSON.stringify(f.left) + ")");
  ok(f.conditions && near(of(f, /^Column 18" × 30"/, "col")[0].cft, 4 * 1.5 * 2.5 * 8.5, 0.1), "4 × 1.5 × 2.5 × 8.5 = 127.5 cft");
  ok(!errors.length, "no page errors " + errors.join(" | ").slice(0, 300));
  await browser.close(); console.log(n - fails + " passed, " + fails + " failed"); process.exit(fails ? 1 : 0);
})();
