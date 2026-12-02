#!/usr/bin/env node
/* Browser tests for PDF Takeoff's symbol and tag counts on a real-looking sheet: Find similar finds mirrored symbols (left- and
   right-hand), a symmetric one is not doubled; counts skip the drawing's legend, schedule tables, notes and title block (said, and
   each can be ticked back); Labels… lists the tag-like labels (D1 × 3, W2 × 2) and makes count conditions of them; find-text
   Count all and the tag count leave the legend out. On a 2-page vector PDF written here (no PDF library), every place known.

     python3 -m http.server 8765 &              # from the repo root
     node tools/test_takeoff_symbols2.js        # needs playwright (npm i -g playwright)

   TK_URL, TK_LIBS (pdfjs-dist, exceljs) and TK_SHOTS as in tools/test_takeoff.js.

   p.1 (842 × 595 pt, 1/8" = 1'-0" from the title block's scale): a door swing (20 × 20 pt, handed: no turn of it is its mirror)
       twice as drawn and once turned 90°, twice mirrored; a light point (circle and cross, symmetric) 3 times; tags D1 × 3, W2 × 2;
       room names with their sizes, a level, grid bubbles A B C / 1 2 3. Beside the plan: a LEGEND (a door, a light point, D1), a DOOR
       SCHEDULE (rows D1 and W2 with sizes, a door in its type column), GENERAL NOTES (one says D1) and a title block (labels, the
       scale, SHEET NO. A-101, a door as a logo).
   p.2 the same scale: one door as drawn, one mirrored, a LEGEND with a door, a D1 tag. */
const path = require("path"), fs = require("fs");
let pw;
try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/";
const LIBS = process.env.TK_LIBS || "";
const SHOTS = process.env.TK_SHOTS || "";
let fails = 0, passes = 0;
function ok(cond, msg){ if (cond) { passes++; console.log("  ✓ " + msg); } else { fails++; console.log("  ✗ " + msg); } }

/* ------------------------------------------------------------------ the drawing (PDF points, y up) */
const W = 842, H = 595;
const f = v => v.toFixed(3);
const G = {
  fL: [[100, 450], [200, 450]], fT: [[300, 450]], fR: [[100, 330], [200, 330]],   // door swings on p.1: as drawn, turned, mirrored (bottom-left corner)
  light: [[320, 340], [400, 340], [460, 470]],                                    // light points on p.1 (centre)
  d1: [[120, 400], [220, 400], [320, 400]], w2: [[150, 250], [250, 250]],
  legF: [575, 505], legLight: [581, 480], legD1: [575, 450],
  schF: [628, 296], tbF: [790, 118],
  p2L: [150, 400], p2R: [300, 400], p2LegF: [575, 460], p2D1: [150, 300]
};
function F(o, x, y, how){   // a door swing 20 × 20 pt: leaf (0,0)-(0,20), quarter arc from its tip to (20,0); how: L as drawn, R mirrored (the other hand), T turned 90°
  const tf = (u, v) => how === "R" ? [x + 20 - u, y + v] : how === "T" ? [x + v, y + 20 - u] : [x + u, y + v], k = 0.5523 * 20, P = (u, v) => tf(u, v).map(f).join(" ");
  o.push(`${P(0, 0)} m ${P(0, 20)} l S`, `${P(0, 20)} m ${P(k, 20)} ${P(20, k)} ${P(20, 0)} c S`);
}
function light(o, cx, cy){   // a circle r 6 (four Bézier quarters) and a cross 16 long
  const r = 6, k = 0.5523 * r;
  o.push(`${f(cx + r)} ${f(cy)} m ${f(cx + r)} ${f(cy + k)} ${f(cx + k)} ${f(cy + r)} ${f(cx)} ${f(cy + r)} c ${f(cx - k)} ${f(cy + r)} ${f(cx - r)} ${f(cy + k)} ${f(cx - r)} ${f(cy)} c ${f(cx - r)} ${f(cy - k)} ${f(cx - k)} ${f(cy - r)} ${f(cx)} ${f(cy - r)} c ${f(cx + k)} ${f(cy - r)} ${f(cx + r)} ${f(cy - k)} ${f(cx + r)} ${f(cy)} c S`);
  o.push(`${f(cx - 8)} ${f(cy)} m ${f(cx + 8)} ${f(cy)} l S`, `${f(cx)} ${f(cy - 8)} m ${f(cx)} ${f(cy + 8)} l S`);
}
const txt = (o, x, y, s, sz) => o.push(`BT /F1 ${sz || 7} Tf ${x} ${y} Td (${s}) Tj ET`);
function page1(){
  const L = ["1 w"];
  L.push("0.6 w", "50 170 m 510 170 l 510 540 l 50 540 l h S", "560 15 m 830 15 l 830 155 l 560 155 l h S", "1 w");   // the plan's outline, the title block's frame
  G.fL.forEach(([x, y]) => F(L, x, y, "L")); G.fT.forEach(([x, y]) => F(L, x, y, "T")); G.fR.forEach(([x, y]) => F(L, x, y, "R"));
  G.light.forEach(([x, y]) => light(L, x, y));
  G.d1.forEach(([x, y]) => txt(L, x, y, "D1")); G.w2.forEach(([x, y]) => txt(L, x, y, "W2"));
  txt(L, 100, 210, "BED ROOM"); txt(L, 100, 200, "12'-0\" X 14'-0\""); txt(L, 300, 210, "KITCHEN"); txt(L, 300, 200, "10'-0\" X 8'-0\""); txt(L, 420, 210, "FFL +0'-6\"");
  [["A", 100], ["B", 200], ["C", 300]].forEach(([s, x]) => txt(L, x, 570, s, 8)); [["1", 450], ["2", 330], ["3", 250]].forEach(([s, y]) => txt(L, 30, y, s, 8));
  // the legend
  txt(L, 600, 545, "LEGEND", 9);
  F(L, G.legF[0], G.legF[1], "L"); txt(L, 600, 512, "DOOR LEAF");
  light(L, G.legLight[0], G.legLight[1]); txt(L, 600, 477, "LIGHT POINT");
  txt(L, G.legD1[0], G.legD1[1], "D1"); txt(L, 600, 450, "MAIN ENTRANCE");
  // the door schedule
  txt(L, 600, 360, "DOOR SCHEDULE", 8);
  txt(L, 600, 345, "MARK", 6); txt(L, 628, 345, "TYPE", 6); txt(L, 665, 345, "SIZE", 6); txt(L, 735, 345, "QTY", 6);
  txt(L, 600, 315, "D1"); F(L, G.schF[0], G.schF[1], "L"); txt(L, 665, 315, "3'-0\" X 7'-0\""); txt(L, 735, 315, "3");
  txt(L, 600, 285, "W2"); txt(L, 665, 285, "4'-0\" X 4'-0\""); txt(L, 735, 285, "2");
  // the notes
  txt(L, 600, 225, "GENERAL NOTES", 8); txt(L, 600, 210, "1. D1 TO BE FIRE RATED."); txt(L, 600, 198, "2. ALL DIMENSIONS ARE IN FEET.");
  // the title block
  txt(L, 570, 140, "PROJECT: TEST HOUSE"); txt(L, 570, 125, "DRAWN BY: QS"); txt(L, 570, 110, "CHECKED BY: SA");
  txt(L, 690, 125, "DATE: 02-12-2026"); txt(L, 690, 110, "SCALE 1/8\" = 1'-0\""); txt(L, 570, 80, "DRAWING TITLE: TEST LAYOUT"); txt(L, 690, 40, "SHEET NO. A-101", 10);
  F(L, G.tbF[0], G.tbF[1], "L");
  return L.join("\n");
}
function page2(){
  const L = ["1 w"];
  F(L, G.p2L[0], G.p2L[1], "L"); F(L, G.p2R[0], G.p2R[1], "R");
  txt(L, 600, 500, "LEGEND", 9); F(L, G.p2LegF[0], G.p2LegF[1], "L"); txt(L, 600, 467, "DOOR LEAF");
  txt(L, G.p2D1[0], G.p2D1[1], "D1"); txt(L, 560, 40, "SCALE 1/8\" = 1'-0\"", 9);
  return L.join("\n");
}
function makePdf(){
  const pages = [page1(), page2()], objs = ["<< /Type /Catalog /Pages 2 0 R >>", null, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"], kids = [];
  pages.forEach(c => { const pid = objs.length + 1; objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${pid + 1} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    objs.push(`<< /Length ${Buffer.byteLength(c, "latin1")} >>\nstream\n${c}\nendstream`); kids.push(pid + " 0 R"); });
  objs[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages.length} >>`;
  let out = "%PDF-1.4\n"; const offs = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out, "latin1")); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

(async () => {
  if (!LIBS || !fs.existsSync(path.join(LIBS, "pdfjs-dist/build/pdf.min.mjs"))) { console.log("TK_LIBS must hold pdfjs-dist (and exceljs) — see tools/test_takeoff.js"); process.exit(2); }
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({viewport: {width: 1440, height: 900}}); await require("./zd_unlock")(ctx);
  await ctx.route(/cdn\.jsdelivr\.net/, r => {
    const u = r.request().url(), Hd = {"Access-Control-Allow-Origin": "*"};
    if (/pdf\.worker\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.worker.min.mjs"), contentType: "text/javascript", headers: Hd});
    if (/pdf\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.min.mjs"), contentType: "text/javascript", headers: Hd});
    if (/exceljs/.test(u)) return r.fulfill({path: path.join(LIBS, "exceljs/dist/exceljs.min.js"), contentType: "text/javascript", headers: Hd});
    return r.abort();
  });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/favicon/.test(m.text())) errors.push("console: " + m.text()); });
  const T = (fn, a) => page.evaluate(fn, a);
  const wait = ms => page.waitForTimeout(ms || 150);
  const scr = async (x, y) => T(([x, y]) => { const S = zdTakeoff.S, r = document.getElementById("stage").getBoundingClientRect(); return [r.left + x * S.view.s + S.view.tx, r.top + (S.base.height - y) * S.view.s + S.view.ty]; }, [x, y]);
  const click = async (x, y) => { const p = await scr(x, y); await page.mouse.move(p[0], p[1]); await wait(40); await page.mouse.down(); await page.mouse.up(); await wait(80); };
  const dlgWait = async () => { await page.waitForFunction(() => document.getElementById("dlgBack").classList.contains("on"), null, {timeout: 20000}); await wait(120); };
  const dlgTitle = re => page.waitForFunction(s => new RegExp(s).test(document.getElementById("dlgT").textContent) && document.getElementById("dlgBack").classList.contains("on"), re, {timeout: 40000}).then(() => wait(150)).catch(() => {});
  const dlgGone = () => page.waitForFunction(() => !document.getElementById("dlgBack").classList.contains("on"), null, {timeout: 20000}).catch(() => {});
  const ok1 = async () => { await page.click("#dlgOk"); await wait(200); };
  const cancel = async () => { await page.click("#dlgCancel"); await dlgGone(); await wait(200); };
  const go = async n => { await T(n => { const Z = zdTakeoff; return Z.gotoPage(Z.P.proj.files[0].id, n); }, n); await page.waitForFunction(n => zdTakeoff.S.pageNo === n && zdTakeoff.S.geo[zdTakeoff.S.key], n, {timeout: 20000}); await wait(300); };
  const total = name => T(n => { const Z = zdTakeoff, c = Z.P.proj.conds.find(x => x.name === n); return c ? Z.condTotals(c).net : null; }, name);
  const countCond = name => T(n => { const Z = zdTakeoff, c = Z.P.proj.conds.find(x => x.name === n && x.type === "count"); if (c) { Z.condUse(c.id); return c.id; } const id = "C" + Math.random().toString(36).slice(2, 8);
    Z.mutate(() => { Z.P.proj.conds.push({id, name: n, type: "count", unit: "Nos", color: "#d03b3b", h: "", t: "", faces: 1, dedMin: 0}); }, "test condition"); Z.condUse(id); return id; }, name);
  const shot = async n => { if (SHOTS) { fs.mkdirSync(SHOTS, {recursive: true}); await page.screenshot({path: path.join(SHOTS, "symbols2-" + n + ".png")}); } };
  /* box a symbol with Find similar (its corners in PDF points), answer the first question; resolves when "Check the matches" is up */
  const findSim = async (x0, y0, x1, y1, opt) => {
    await T(() => zdTakeoff.setTool("vsearch")); await wait(80);
    await click(x0, y0); await click(x1, y1); await dlgTitle("Find similar");
    await page.selectOption("#vsWhere", "page");
    for (const [id, on] of [["#vsRot", opt.rot], ["#vsMir", opt.mir], ["#vsZone", opt.zone !== false], ["#vsKeep", !!opt.keep]]) { if (on) await page.check(id); else await page.uncheck(id); }
    await ok1(); await dlgTitle("Check the matches");
  };
  const review = () => T(() => ({
    m: [...document.querySelectorAll("#dlgB [data-rvm]")].map(x => ({i: +x.dataset.rvm, t: x.closest("label").textContent.trim(), title: x.closest("label").title})),
    x: [...document.querySelectorAll("#dlgB [data-rvx]")].map(x => ({i: +x.dataset.rvx, title: x.closest("label").title, on: x.checked})),
    say: (document.getElementById("rvZn") || {}).textContent || "", hidden: !!(document.querySelector("#dlgB .rvz") || {}).hidden }));

  console.log("project and drawing");
  await page.goto(URL, {waitUntil: "load"}); await wait(600);
  await page.click("#bNewProj"); await page.fill("#dlgName", "Symbols and labels"); await page.click("#dlgOk"); await wait(400);
  await page.setInputFiles("#fileIn", {name: "symbols-labels.pdf", mimeType: "application/pdf", buffer: makePdf()});
  await page.waitForFunction(() => zdTakeoff.S.page && zdTakeoff.S.geo[zdTakeoff.S.key], null, {timeout: 20000}); await wait(400);
  const k1 = await T(() => zdTakeoff.P.proj.scales[zdTakeoff.S.key] && zdTakeoff.P.proj.scales[zdTakeoff.S.key].ptPerFt);
  ok(Math.abs((k1 || 0) - 9) < 1e-6, "p.1 scale 9 pt per ft, read from the title block (" + k1 + ")");

  console.log("ribbon");
  await T(() => document.querySelector('#tools .rtab[data-rtab="takeoff"]').click()); await wait(150);
  const rb = await T(() => { const b = document.querySelector('#tools .rpanel[data-rp="takeoff"] [data-fn="labels"]'), g = b && b.closest(".rg");
    return {on: !!b && !!b.offsetParent, mates: !!g && !!g.querySelector('[data-tool="vsearch"]') && !!g.querySelector('[data-fn="symbols"]'), text: b ? b.textContent.trim() : "", icon: b ? (b.querySelector("use") || {getAttribute: () => ""}).getAttribute("href") : ""}; });
  ok(rb.on && rb.mates && /Labels/.test(rb.text) && rb.icon === "#i-labels" && await T(() => !!document.getElementById("i-labels")), "Takeoff › Count: Labels… beside Find similar and My symbols, with its own icon");

  console.log("the page's zones: legend, schedule, notes, title block");
  const Z1 = await T(async () => { const Z = zdTakeoff; return (await Z.pageZones(Z.S.key)).map(z => ({kind: z.kind, r: z.r})); });
  const H1 = await T(() => zdTakeoff.S.base.height), inZ = (kind, x, y) => Z1.some(z => z.kind === kind && x >= z.r[0] && x <= z.r[2] && H1 - y >= z.r[1] && H1 - y <= z.r[3]);
  ok(["legend", "schedule", "notes", "title"].every(k => Z1.some(z => z.kind === k)), "found: " + Z1.map(z => z.kind + " [" + z.r.map(v => Math.round(v)).join(",") + "]").join(" · "));
  ok(inZ("legend", G.legF[0] + 10, G.legF[1] + 10) && inZ("legend", G.legLight[0], G.legLight[1]) && inZ("legend", G.legD1[0] + 4, G.legD1[1] + 3), "the legend's door, light point and D1 are in the legend");
  ok(inZ("schedule", G.schF[0] + 10, G.schF[1] + 10) && inZ("schedule", 604, 318) && inZ("schedule", 604, 288), "the schedule's door and its D1 / W2 rows are in the schedule");
  ok(inZ("notes", 615, 212), "the D1 in the notes is in the notes");
  ok(inZ("title", G.tbF[0] + 10, G.tbF[1] + 10), "the door logo is in the title block");
  const plan = [...G.fL, ...G.fR, ...G.fT].map(([x, y]) => [x + 10, y + 10]).concat(G.light, G.d1.map(([x, y]) => [x + 4, y + 3]), G.w2.map(([x, y]) => [x + 4, y + 3]));
  ok(plan.every(([x, y]) => !Z1.some(z => x >= z.r[0] && x <= z.r[2] && H1 - y >= z.r[1] && H1 - y <= z.r[3])), "nothing on the plan is in a zone");

  console.log("mirrored and turned variants");
  const nv = await T(() => { const Z = zdTakeoff, w = 15, h = 25, m = new Uint8Array(w * h), put = (x, y) => { m[y * w + x] = 1; };
    for (let y = 0; y < h; y++) put(0, y); for (let x = 0; x < w; x++) put(x, 0); for (let x = 0; x < 10; x++) put(x, 10);   // an F
    const p = 15, q = new Uint8Array(p * p); for (let i = 0; i < p; i++) { q[7 * p + i] = 1; q[i * p + 7] = 1; }   // a plus: symmetric every way
    const F8 = Z.symVariants({m, w, h}, true, true), P8 = Z.symVariants({m: q, w: p, h: p}, true, true), F2 = Z.symVariants({m, w, h}, false, true);
    return {F: F8.map(v => v.v).join(","), P: P8.length, F2: F2.map(v => v.v).join(","), names: Z.VAR_NAME.slice(1).join(" | ")}; });
  ok(nv.F === "0,1,2,3,4,5,6,7", "an F has 8 variants: as drawn, turned 90° / 180° / 270°, mirrored and mirrored + turned (" + nv.F + ")");
  ok(nv.P === 1, "a plus sign (symmetric) has one: the others are the same, so it is never found twice (" + nv.P + ")");
  ok(nv.F2 === "0,4", "mirrored without turned: as drawn and mirrored (" + nv.F2 + ")");

  console.log("Find similar: mirrored off, then on");
  await countCond("Door leaf");
  const [fx, fy] = G.fL[0];
  await findSim(fx - 4, fy - 4, fx + 24, fy + 24, {rot: true, mir: false});
  const r1 = await review();
  ok(r1.m.length === 3, "turned on, mirrored off: the 2 as drawn (the boxed one too) and the turned one — not the 2 mirrored (" + r1.m.length + ")");
  ok(r1.m.filter(m => /turned (90|270)°/.test(m.t)).length === 1 && !r1.m.some(m => /mirrored/.test(m.t)), "…the turned one says “turned 90°” under its picture: " + r1.m.map(m => m.t.replace(/\s+/g, " ")).join(" / "));
  ok(r1.x.length === 3 && r1.x.every(x => !x.on), "3 left out, unticked: the door in the legend, the schedule and the title block (" + r1.x.map(x => x.title).join(" / ") + ")");
  ok(/3 left out/.test(r1.say) && /1 in the legend/.test(r1.say) && /1 in a schedule/.test(r1.say) && /1 in the title block/.test(r1.say) && r1.hidden, "the list says why: " + r1.say.replace(/\s+/g, " "));
  await cancel();
  await findSim(fx - 4, fy - 4, fx + 24, fy + 24, {rot: true, mir: true, keep: true});
  const r2 = await review();
  ok(r2.m.length === 5, "mirrored on: the 2 right-hand ones found too — 5 (" + r2.m.length + ")");
  ok(r2.m.filter(m => /mirrored/.test(m.t)).length === 2 && r2.m.filter(m => /turned/.test(m.t) && !/mirrored/.test(m.t)).length === 1, "…the 2 right-hand ones marked “mirrored”, the turned one “turned”: " + r2.m.map(m => m.t.replace(/\s+/g, " ")).join(" / "));
  ok(r2.x.length === 3, "the 3 in the legend, schedule and title block still left out (" + r2.x.length + ")");
  await page.click("#dlgB [data-rvz]"); await wait(150);
  const shown = await T(() => !document.querySelector("#dlgB .rvz").hidden && /Hide them/.test(document.querySelector("#dlgB [data-rvz]").textContent));
  ok(shown, "“Show them” shows the ones left out");
  await T(() => { const x = [...document.querySelectorAll("#dlgB [data-rvx]")].find(b => /legend/.test(b.closest("label").title)); x.click(); });
  await wait(100); await shot("review");
  ok(/Count 6/.test(await page.innerText("#dlgOk")), "ticking the legend's one back: Count 6");
  await ok1(); await dlgGone(); await wait(300);
  ok((await total("Door leaf")) === 6, "Door leaf: 6 Nos — 5 on the plan and the legend's one ticked back (" + (await total("Door leaf")) + ")");
  const kept = await T(() => zdTakeoff.symList().map(s => s.name));
  ok(kept.includes("Door leaf"), "kept in My symbols");

  console.log("Find similar: a symmetric symbol is not doubled");
  await countCond("Light point");
  const [lx, ly] = G.light[0];
  await findSim(lx - 10, ly - 10, lx + 10, ly + 10, {rot: true, mir: true});
  const r3 = await review();
  ok(r3.m.length === 3 && !r3.m.some(m => /mirrored|turned/.test(m.t)), "turned and mirrored on: the 3 light points once each, none called mirrored or turned (" + r3.m.length + ": " + r3.m.map(m => m.t.replace(/\s+/g, " ")).join(" / ") + ")");
  ok(r3.x.length === 1 && /1 in the legend/.test(r3.say), "the legend's light point left out: " + r3.say.replace(/\s+/g, " "));
  await ok1(); await dlgGone(); await wait(300);
  ok((await total("Light point")) === 3, "Light point: 3 Nos (" + (await total("Light point")) + ")");

  console.log("My symbols: mirrored too, the legend left out");
  await go(2);
  ok(Math.abs((await T(() => (zdTakeoff.P.proj.scales[zdTakeoff.S.key] || {}).ptPerFt || 0)) - 9) < 1e-6, "p.2 scale 9 pt per ft from its note");
  await T(() => { const Z = zdTakeoff; Z.symCount(Z.symList().filter(s => s.name === "Door leaf"), {where: "page", thr: 0.82, rot: true, mir: false}); });
  await dlgTitle("Check the matches");
  const s1 = await review();
  ok(s1.m.length === 1 && s1.x.length === 1 && /1 in the legend/.test(s1.say), "mirrored off: the left-hand one only, the legend's left out (" + s1.m.length + " + " + s1.x.length + " left out)");
  await cancel();
  await T(() => { const Z = zdTakeoff; Z.symCount(Z.symList().filter(s => s.name === "Door leaf"), {where: "page", thr: 0.82, rot: true, mir: true}); });
  await dlgTitle("Check the matches");
  const s2 = await review();
  ok(s2.m.length === 2 && s2.m.filter(m => /mirrored/.test(m.t)).length === 1 && s2.x.length === 1, "mirrored on: both hands, the right-hand one marked mirrored; the legend's still left out (" + s2.m.map(m => m.t.replace(/\s+/g, " ")).join(" / ") + ")");
  await ok1(); await dlgGone(); await wait(400);
  ok((await total("Door leaf")) === 8, "Door leaf: 8 Nos on the two sheets (" + (await total("Door leaf")) + ")");
  await T(() => { zdTakeoff.symCountDialog(); }); await dlgTitle("My symbols");
  ok(await T(() => document.getElementById("syMir").checked && document.getElementById("syRot").checked && document.getElementById("syZone").checked), "My symbols' dialog: turned, mirrored and Skip legends… ticked");
  await page.uncheck("#syRot"); await wait(60);
  ok(!(await T(() => document.getElementById("syMir").checked)), "…mirrored goes off with turned (its default follows turned)");
  await cancel();
  await go(1);

  console.log("find text → Count all leaves the legend, schedule and notes out");
  await page.fill("#findIn", "D1"); await page.press("#findIn", "Enter"); await page.waitForSelector("#findRes [data-cntall]", {timeout: 8000});
  const nHits = await T(() => document.querySelectorAll("#findRes [data-hit]").length);
  ok(nHits === 7, "D1 found 7 times: 3 on the plan, the legend, the schedule, the notes, p.2 (" + nHits + ")");
  await page.click("#findRes [data-cntall]"); await page.waitForSelector("#ctC"); await wait(150);
  const ca = await page.innerText("#dlgB");
  ok(/4 markers go/.test(ca) && /1 in the legend/.test(ca) && /1 in a schedule/.test(ca) && /1 in the notes/.test(ca), "Count all: 4 markers go; 3 left out — 1 in the legend · 1 in a schedule · 1 in the notes");
  ok(await T(() => document.getElementById("ctZ").checked && document.getElementById("ctZl").hidden), "…Skip ticked, the ones left out folded away");
  await page.click("#ctZs"); await wait(100);
  ok(await T(() => !document.getElementById("ctZl").hidden && document.querySelectorAll("#ctZl [data-ctz]").length === 3), "“show them” lists the 3");
  await T(() => { const x = [...document.querySelectorAll("#ctZl [data-ctz]")].find(b => /legend/.test(b.closest("label").textContent)); x.click(); }); await wait(100);
  ok(/5 markers go/.test(await page.innerText("#ctLead")), "ticking the legend's one back: 5 markers go");
  await ok1(); await dlgGone(); await wait(300);
  ok((await total("D1")) === 5, "D1: 5 Nos — the legend's one ticked back, the schedule's and the notes' left out (" + (await total("D1")) + ")");
  await T(() => { const Z = zdTakeoff, c = Z.P.proj.conds.find(x => x.name === "D1"); Z.mutate(() => { Z.P.proj.items = Z.P.proj.items.filter(i => i.cond !== c.id); Z.P.proj.conds = Z.P.proj.conds.filter(x => x !== c); }, "test: remove D1"); });

  console.log("Labels…");
  const L1 = await T(async () => { const R = await zdTakeoff.labelsScan("page"); return {fams: R.fams.map(F => F.k + ":" + F.n), left: R.left.map(z => z.k + "@" + z.kind), drop: R.drop, nSched: R.nSched}; });
  ok(L1.fams.join(",") === "D1:3,W2:2", "this page's labels: D1 × 3, W2 × 2 — " + L1.fams.join(", "));
  ok(L1.drop.dim >= 2 && L1.drop.room >= 2 && L1.drop.level >= 1 && L1.drop.grid >= 6, "dimensions, room names, a level and the grid bubbles dropped: " + JSON.stringify(L1.drop));
  ok(L1.left.includes("D1@legend") && L1.left.includes("D1@notes") && L1.left.includes("A101@title") && L1.nSched === 2, "left out: D1 in the legend and the notes, A-101 in the title block, the 2 schedule rows — " + L1.left.join(", ") + " + " + L1.nSched + " in schedules");
  const L2 = await T(async () => (await zdTakeoff.labelsScan("pdf")).fams.map(F => F.k + ":" + F.n + ":" + Object.keys(F.pages).length).join(","));
  ok(L2 === "D1:4:2,W2:2:1", "this PDF: D1 × 4 on 2 pages, W2 × 2 (" + L2 + ")");
  await T(() => document.querySelector('#tools .rtab[data-rtab="takeoff"]').click()); await wait(100);
  await page.click('#tools .rpanel[data-rp="takeoff"] [data-fn="labels"]'); await dlgTitle("Labels — count");
  await page.selectOption("#lbWhere", "page"); await ok1(); await dlgTitle("Labels found");
  const lb = await T(() => ({rows: [...document.querySelectorAll("#dlgB [data-lbk]")].map(x => x.closest("label").textContent.replace(/\s+/g, " ").trim()), groups: [...document.querySelectorAll("#dlgB [data-lbg]")].map(x => x.closest("label").textContent.replace(/\s+/g, " ").trim()),
    zn: (document.getElementById("lbZn") || {}).textContent || "", drop: (document.getElementById("lbDrop") || {}).textContent || "", ticked: document.querySelectorAll("#dlgB [data-lbk]:checked").length}));
  ok(lb.rows.length === 2 && /^D1 3 Nos/.test(lb.rows[0]) && /^W2 2 Nos/.test(lb.rows[1]) && lb.ticked === 0, "the list: D1 3 Nos, W2 2 Nos, nothing ticked until the QS ticks — " + lb.rows.join(" / "));
  ok(lb.groups.length === 2 && /^D\*/.test(lb.groups[0]) && /Doors/.test(lb.groups[0]) && /^W\*/.test(lb.groups[1]), "grouped by prefix: " + lb.groups.join(" / "));
  ok(/left out/.test(lb.zn) && /legend/.test(lb.zn) && /title block/.test(lb.zn) && /schedule/.test(lb.zn), "says what was left out: " + lb.zn.replace(/\s+/g, " "));
  ok(/dimension/.test(lb.drop) && /room name/.test(lb.drop), "…and what is not a label: " + lb.drop);
  await page.click("#dlgB [data-lbg='0']"); await page.click("#dlgB [data-lbk='1']"); await wait(80);
  ok(/Count 2 labels/.test(await page.innerText("#dlgOk")), "D* ticked as a group, W2 on its own: Count 2 labels");
  await shot("labels"); await ok1(); await dlgGone(); await wait(300);
  const lc = await T(() => { const Z = zdTakeoff, P = Z.P.proj; return ["D1", "W2"].map(n => { const c = P.conds.find(x => x.name === n && x.type === "count"), its = c ? P.items.filter(i => i.cond === c.id) : [];
    return {n, nos: c ? Z.condTotals(c).net : null, ai: its.length > 0 && its.every(i => i.ai), boq: c ? !!(c.boq || c.ra || c.rate || c.boqId || c.raRef) : null, sym: c && c.sym}; }); });
  ok(lc[0].nos === 3 && lc[1].nos === 2, "count conditions made: D1 3 Nos, W2 2 Nos (" + lc.map(x => x.n + " " + x.nos).join(", ") + ")");
  ok(lc.every(x => x.ai) && lc.every(x => x.boq === false), "…their markers flagged AI (to check), no BOQ / rate item linked");
  ok(lc[0].sym === "square" && lc[1].sym === "diamond", "…door square, window diamond, as the tag count draws them");
  await T(() => zdTakeoff.tagPfxUser("ef, FCU 12"));
  ok((await T(() => zdTakeoff.tagPfxUser().join(","))) === "EF,FCU", "your own prefixes are kept in this browser (EF, FCU)");
  const lw = await T(() => { const Z = zdTakeoff, kn = new Set(["EF", "FCU", "D", "W", "SW"]), u = ["EF", "FCU"]; return ["EF-2", "FCU-12", "12'-0\"", "KITCHEN", "+3'-0\"", "C3", "FD-01", "SW", "FIRE"].map(s => { const r = Z.lblWord(s, kn, u); return s + "=" + (!r ? "-" : r.drop ? "drop:" + r.drop : r.k + (r.gen ? "?" : "")); }).join(" "); });
  ok(/EF-2=EF2 /.test(lw) && /FCU-12=FCU12 /.test(lw) && /12'-0"=drop:dim/.test(lw) && /KITCHEN=drop:room/.test(lw) && /\+3'-0"=drop:level/.test(lw) && /C3=C3 /.test(lw) && /FD-01=FD1 /.test(lw) && /SW=SW /.test(lw) && /FIRE=FIRE\?$/.test(lw), "words read: " + lw);
  await T(() => zdTakeoff.tagPfxUser(""));

  console.log("the tag count (agent) leaves the legend out");
  const ac = await T(async () => { const r = await zdTakeoff.agentCount("d1", "page"); return {r, log: document.getElementById("aiLog").innerText}; });
  ok(ac.r && ac.r.counts && ac.r.counts.D1 === 3 && ac.r.skipped && ac.r.skipped.legend === 1, "count D1 → 3 Nos, the legend's left out → " + JSON.stringify(ac.r));
  ok(/1 left out/.test(ac.log) && /Count them too/.test(ac.log), "…and said in the log, with Count them too");
  ok((await total("D1")) === 3, "D1 still 3: the Labels… markers not doubled (" + (await total("D1")) + ")");
  await T(() => { [...document.querySelectorAll("#aiLog [data-agz]")].pop().click(); }); await wait(300);
  ok((await total("D1")) === 4, "Count them too: the legend's D1 counted as well → 4 (" + (await total("D1")) + ")");
  const off = await T(async () => { const Z = zdTakeoff; Z.zoneSkipOn(false); const a = Z.zoneSkipOn(); Z.zoneSkipOn(true); return {a, b: Z.zoneSkipOn()}; });
  ok(off.a === false && off.b === true, "the Skip setting turns off and on again (kept in this browser)");

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close();
  console.log("\n" + passes + " passed, " + fails + " failed"); process.exit(fails ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
