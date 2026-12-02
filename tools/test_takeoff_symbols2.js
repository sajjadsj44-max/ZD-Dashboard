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
   p.2 the same scale: one door as drawn, one mirrored, a LEGEND with a door, a D1 tag.
   A second project (the review probe): D1 tags under a "(SEE SCHEDULE)" remark, W1 tags under a one-line "NOTE: …", V1 tags by the
   plan's own title and SCALE beside a title strip whose labels stand far apart, "FD 1" / "DOOR 2" written with a space, a sheet
   reference A-301, SW1 written only in the legend, a word AC on the plan twice and once in the legend. */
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
/* the review probe's sheet (PDF points, y up) */
const PR = {
  d1: [[64, 505], [80, 468], [90, 440]],          // door tags on the plan, under a "(SEE SCHEDULE)" remark
  w1: [[255, 505], [270, 466], [280, 438]],       // window tags on the plan, under a "NOTE: ..." line
  v1: [[620, 300], [690, 380], [600, 200]],       // ventilator tags left of the title strip, by the plan's own title and SCALE
  fd: [[380, 300], [430, 262], [500, 224]],       // "FD 1" written as one text with a space
  dr: [[380, 160], [445, 140], [515, 120]],       // "DOOR 2" written as one text
  ac: [[400, 420], [470, 420]]                    // a word (not a tag) on the plan twice; once more in the legend
};
function probePage(){
  const L = ["0.6 w", "40 30 m 745 30 l 745 570 l 40 570 l h S", "750 10 m 835 10 l 835 585 l 750 585 l h S"];   // the plan's frame, the title strip
  txt(L, 60, 520, "\\(SEE SCHEDULE\\)");
  PR.d1.forEach(([x, y]) => txt(L, x, y, "D1")); txt(L, 64, 492, "BED ROOM"); txt(L, 64, 482, "12'-0\" X 14'-0\""); txt(L, 64, 455, "KITCHEN");
  txt(L, 250, 520, "NOTE: ALL WALLS 9\" THICK");
  PR.w1.forEach(([x, y]) => txt(L, x, y, "W1")); txt(L, 255, 492, "LOUNGE"); txt(L, 255, 480, "16'-0\" X 18'-0\""); txt(L, 255, 452, "DINING");
  PR.v1.forEach(([x, y]) => txt(L, x, y, "V1"));
  PR.fd.forEach(([x, y]) => txt(L, x, y, "FD 1"));
  PR.dr.forEach(([x, y]) => txt(L, x, y, "DOOR 2"));
  PR.ac.forEach(([x, y]) => txt(L, x, y, "AC"));
  txt(L, 60, 120, "LEGEND", 9); txt(L, 60, 105, "SW1"); txt(L, 90, 105, "SLIDING WINDOW"); txt(L, 60, 92, "AC"); txt(L, 90, 92, "AIR CONDITIONER");   // a real legend: SW1 only there
  txt(L, 150, 330, "KEY ROOM"); txt(L, 150, 300, "STORE / KEY"); txt(L, 200, 250, "A-301");
  txt(L, 760, 560, "PROJECT: TEST"); txt(L, 760, 450, "CLIENT: ZD"); txt(L, 760, 340, "DRAWN BY: QS"); txt(L, 760, 230, "CHECKED BY: SA"); txt(L, 760, 120, "DATE: 02-12-2026"); txt(L, 760, 40, "SHEET NO. A-101");
  txt(L, 640, 66, "FIRST FLOOR PLAN", 8); txt(L, 640, 54, "SCALE 1/8\" = 1'-0\"");   // the plan's own title and scale, just left of the strip
  return L.join("\n");
}
function makePdf(pages0){
  const pages = pages0 || [page1(), page2()], objs = ["<< /Type /Catalog /Pages 2 0 R >>", null, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"], kids = [];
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
  ok(rb.on && rb.mates && /Count tags/.test(rb.text) && rb.icon === "#i-labels" && await T(() => !!document.getElementById("i-labels")), "Takeoff › Count: Count tags… beside Find similar and My symbols, with its own icon (" + rb.text + ")");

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

  console.log("Count tags…");
  const L1 = await T(async () => { const R = await zdTakeoff.labelsScan("page"); return {fams: R.fams.map(F => F.k + ":" + F.n), left: R.left.map(z => z.k + "@" + z.kind), drop: R.drop, nSched: R.nSched}; });
  ok(L1.fams.join(",") === "D1:3,W2:2", "this page's labels: D1 × 3, W2 × 2 — " + L1.fams.join(", "));
  ok(L1.drop.dim >= 2 && L1.drop.room >= 2 && L1.drop.level >= 1 && L1.drop.grid >= 6, "dimensions, room names, a level and the grid bubbles dropped: " + JSON.stringify(L1.drop));
  ok(L1.left.includes("D1@legend") && L1.left.includes("D1@notes") && L1.nSched === 2, "left out: D1 in the legend and the notes, the 2 schedule rows — " + L1.left.join(", ") + " + " + L1.nSched + " in schedules");
  ok(L1.drop.sheet >= 1 && !L1.left.some(s => /^A101@/.test(s)), "A-101 (the sheet number) is a sheet reference, not a label (" + L1.drop.sheet + ")");
  const L2 = await T(async () => (await zdTakeoff.labelsScan("pdf")).fams.map(F => F.k + ":" + F.n + ":" + Object.keys(F.pages).length).join(","));
  ok(L2 === "D1:4:2,W2:2:1", "this PDF: D1 × 4 on 2 pages, W2 × 2 (" + L2 + ")");
  await T(() => document.querySelector('#tools .rtab[data-rtab="takeoff"]').click()); await wait(100);
  await page.click('#tools .rpanel[data-rp="takeoff"] [data-fn="labels"]'); await dlgTitle("Count tags — the");
  await page.selectOption("#lbWhere", "page"); await ok1(); await dlgTitle("Count tags — found");
  const lb = await T(() => ({rows: [...document.querySelectorAll("#dlgB [data-lbk]")].map(x => x.closest("label").textContent.replace(/\s+/g, " ").trim()), groups: [...document.querySelectorAll("#dlgB [data-lbg]")].map(x => x.closest("label").textContent.replace(/\s+/g, " ").trim()),
    zn: (document.getElementById("lbZn") || {}).textContent || "", drop: (document.getElementById("lbDrop") || {}).textContent || "", ticked: document.querySelectorAll("#dlgB [data-lbk]:checked").length}));
  ok(lb.rows.length === 2 && /^D1 3 Nos/.test(lb.rows[0]) && /^W2 2 Nos/.test(lb.rows[1]) && lb.ticked === 0, "the list: D1 3 Nos, W2 2 Nos, nothing ticked until the QS ticks — " + lb.rows.join(" / "));
  ok(lb.groups.length === 2 && /^D\*/.test(lb.groups[0]) && /Doors/.test(lb.groups[0]) && /^W\*/.test(lb.groups[1]), "grouped by prefix: " + lb.groups.join(" / "));
  ok(/left out/.test(lb.zn) && /legend/.test(lb.zn) && /notes/.test(lb.zn) && /schedule/.test(lb.zn), "says what was left out: " + lb.zn.replace(/\s+/g, " "));
  ok(/dimension/.test(lb.drop) && /room name/.test(lb.drop) && /sheet reference/.test(lb.drop), "…and what is not a label: " + lb.drop);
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
  const tc = await T(() => { const Z = zdTakeoff, T0 = Z.S.texts[Z.S.key], a = Z.tagsOf(T0).plan.D1.length; Z.tagsOf(T0).plan.D1.push([0, 0]); return [a, Z.tagsOf(T0).plan.D1.length]; });
  ok(tc[0] >= 3 && tc[1] === tc[0], "tagsOf is read once a page, and a caller changing its lists does not change the next one's (" + tc.join(" → ") + ")");
  ok((await total("D1")) === 3, "D1 still 3: the Labels… markers not doubled (" + (await total("D1")) + ")");
  await T(() => { [...document.querySelectorAll("#aiLog [data-agz]")].pop().click(); }); await wait(300);
  ok((await total("D1")) === 4, "Count them too: the legend's D1 counted as well → 4 (" + (await total("D1")) + ")");
  const off = await T(async () => { const Z = zdTakeoff; Z.zoneSkipOn(false); const a = Z.zoneSkipOn(); Z.zoneSkipOn(true); return {a, b: Z.zoneSkipOn()}; });
  ok(off.a === false && off.b === true, "the Skip setting turns off and on again (kept in this browser)");

  console.log("review probe: notes and references on the plan, a plan title by the title strip, tags with a space, a sheet reference");
  await page.click("#bProjects"); await wait(300);
  await page.click("#bNewProj"); await page.fill("#dlgName", "Review probe"); await page.click("#dlgOk"); await wait(400);
  await page.setInputFiles("#fileIn", {name: "probe.pdf", mimeType: "application/pdf", buffer: makePdf([probePage()])});
  await page.waitForFunction(() => zdTakeoff.S.page && zdTakeoff.S.geo[zdTakeoff.S.key] && zdTakeoff.P.proj.name === "Review probe", null, {timeout: 20000}); await wait(400);
  const PZ = await T(async () => { const Z = zdTakeoff; return (await Z.pageZones(Z.S.key)).map(z => ({kind: z.kind, r: z.r.map(v => Math.round(v)), why: z.why})); });
  const zoneOf = (x, y) => { const q = PZ.find(z => x + 4 >= z.r[0] && x + 4 <= z.r[2] && H - y - 3 >= z.r[1] && H - y - 3 <= z.r[3]); return q ? q.kind + "(" + q.why + ")" : ""; };
  const where = k => PR[k].map(([x, y]) => zoneOf(x, y) || "plan").join(", ");
  ok(PR.d1.every(([x, y]) => !zoneOf(x, y)), "D1 tags under a \"(SEE SCHEDULE)\" remark are on the plan, not in a schedule: " + where("d1"));
  ok(PR.w1.every(([x, y]) => !zoneOf(x, y)), "W1 tags under a \"NOTE: …\" line are on the plan, not in the notes: " + where("w1"));
  ok(PZ.some(z => z.kind === "notes" && z.r[3] - z.r[1] < 20) && /notes/.test(zoneOf(250, 520)), "…the NOTE line is a notes zone of its own line: " + JSON.stringify(PZ.filter(z => z.kind === "notes")));
  ok(PR.v1.every(([x, y]) => !zoneOf(x, y)), "V1 tags by the plan's own title and SCALE are on the plan, not in the title block: " + where("v1"));
  ok(/title/.test(zoneOf(760, 560)) && /title/.test(zoneOf(760, 230)) && /title/.test(zoneOf(760, 120)) && /title/.test(zoneOf(760, 40)), "the title strip is one title block, PROJECT to DATE and SHEET NO.: " + JSON.stringify(PZ.filter(z => z.kind === "title")));
  ok(!zoneOf(150, 330) && !zoneOf(150, 300) && /legend/.test(zoneOf(60, 105)) && /legend/.test(zoneOf(60, 92)), "KEY ROOM / STORE / KEY are not a legend; the LEGEND's SW1 and AC rows are");
  const PL = await T(async () => { const R = await zdTakeoff.labelsScan("page"); return {fams: R.fams.map(F => F.k + ":" + F.n), left: R.left.map(z => z.k + "@" + z.kind), drop: R.drop}; });
  ok(PL.fams.includes("FD1:3") && !PL.fams.some(s => /^FD:/.test(s)), "\"FD 1\" written with a space is the tag FD1 only, not also a label FD: " + PL.fams.join(", "));
  ok(PL.fams.includes("D2:3") && !PL.fams.some(s => /^DOOR:/.test(s)), "\"DOOR 2\" is the tag D2 only, not also a label DOOR");
  ok(!PL.fams.some(s => /^A301:/.test(s)) && PL.drop.sheet >= 1, "a sheet reference A-301 on the plan is not a label (" + PL.drop.sheet + " dropped as sheet references)");
  ok(["D1:3", "W1:3", "V1:3"].every(s => PL.fams.includes(s)) && PL.left.join(",") === "SW1@legend", "D1, W1, V1 × 3 on the plan; only the legend's SW1 left out: " + PL.left.join(", "));
  const cf = await T(() => { const a = zdTakeoff.cmdFind("labels"), b = zdTakeoff.cmdFind("count tags"); return {a: a ? a.t + " | " + a.id : "none", b: b ? b.t + " | " + b.id : "none"}; });
  ok(/measurement labels/i.test(cf.a), "command line: labels shows / hides the measurement labels (" + cf.a + ")");
  const lt = await T(() => { const Z = zdTakeoff, a = Z.S.lbl.on; Z.cmdFind("labels").run(); const b = Z.S.lbl.on; Z.cmdFind("labels").run(); return [a, b, Z.S.lbl.on]; });
  ok(lt[0] !== lt[1] && lt[2] === lt[0], "…typed twice: hidden, then shown again (" + lt.join(" → ") + ")");
  ok(/Count tags/.test(cf.b) && /fn:labels/.test(cf.b), "…count tags opens Count tags… (" + cf.b + ")");
  const pa = await T(async () => zdTakeoff.agentCount("d1, w1, v1", "page"));
  ok(pa && pa.counts && pa.counts.D1 === 3 && pa.counts.W1 === 3 && pa.counts.V1 === 3 && !pa.skipped, "count D1, W1, V1 → 3 each, none left out: " + JSON.stringify(pa));
  const ck = await T(async () => { const r = await zdTakeoff.agentCheck("page"); return (r.findings || []).map(f => f.lvl + ": " + f.text); });
  ok(!ck.some(s => /counts differ/.test(s)) && !ck.some(s => /not counted — .*\b(D1|W1|V1) ×/.test(s)), "Check takeoff right after the count: nothing differs, D1 / W1 / V1 counted — " + ck.filter(s => /tags|counts/.test(s)).join(" | "));
  ok(ck.some(s => /^info: .*written off the plan.*1 in the legend.*SW1/.test(s)) && !ck.some(s => /not counted — .*SW1/.test(s)), "…the SW1 written only in the legend is said as left out (info), not as not counted: " + ck.filter(s => /SW1/.test(s)).join(" | "));
  const pb = await T(async () => { const r = await zdTakeoff.agentCount("fd1, sw1", "page"); return {r, log: [...document.querySelectorAll("#aiLog .aimsg")].pop().innerText}; });
  ok(pb.r.counts && pb.r.counts.FD1 === 3 && pb.r.counts.SW1 === 0 && pb.r.skipped && pb.r.skipped.legend === 1, "count FD1, SW1 → FD1 3, SW1 0, the one in the legend said: " + JSON.stringify(pb.r));
  ok(/SW1[^]*0 on the plan[^]*1 in the legend/.test(pb.log) && /Count them too/.test(pb.log), "…the log: SW1 0 on the plan — 1 in the legend, with Count them too: " + pb.log.replace(/\s+/g, " ").slice(0, 260));
  await T(() => document.getElementById("bUndo").click()); await wait(250);
  ok((await total("FD1")) === null, "Undo takes the FD1 count back (" + (await total("FD1")) + ")");
  await T(() => { [...document.querySelectorAll("#aiLog [data-agz]")].pop().click(); }); await wait(250);
  ok((await total("SW1")) === null && await T(() => [...document.querySelectorAll("#aiLog [data-agz]")].pop().disabled), "Count them too after that count was undone: nothing counted, the button off");
  const pc = await T(async () => { const r = await zdTakeoff.agentCount("ac", "page"); return {r, log: [...document.querySelectorAll("#aiLog .aimsg")].pop().innerText}; });
  ok(pc.r.counts && pc.r.counts.AC === 2 && pc.r.skipped && pc.r.skipped.legend === 1 && /Count them too/.test(pc.log), "count AC (a word, not a tag) → 2 on the plan, the legend's one said with Count them too: " + JSON.stringify(pc.r));
  await T(() => { const Z = zdTakeoff; Z.S.area = {key: Z.S.key, r: [300, 100, 600, 300]}; });
  await T(() => { [...document.querySelectorAll("#aiLog [data-agz]")].pop().click(); }); await wait(250);
  ok((await total("AC")) === 2, "…Count them too with a takeoff area box drawn: the legend's AC, outside the box, is not added (" + (await total("AC")) + ")");
  await T(() => { zdTakeoff.S.area = null; });
  await T(() => { [...document.querySelectorAll("#aiLog [data-agz]")].pop().click(); }); await wait(250);
  ok((await total("AC")) === 3, "…without the box: the legend's AC counted too → 3 (" + (await total("AC")) + ")");
  await page.fill("#findIn", "SW1"); await page.press("#findIn", "Enter"); await page.waitForSelector("#findRes [data-sel]", {timeout: 8000});
  await page.click("#findRes [data-sel='0']"); await wait(80); await page.click("#findRes [data-cntall]"); await dlgTitle("SW1");
  ok(/^1 marker goes/.test(await page.innerText("#ctLead")) && !(await T(() => !!document.getElementById("ctZ"))), "Count selected keeps the hit ticked by hand, though it is in the legend: 1 marker goes");
  await cancel();

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close();
  console.log("\n" + passes + " passed, " + fails + " failed"); process.exit(fails ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
