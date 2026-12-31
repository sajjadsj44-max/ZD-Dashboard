#!/usr/bin/env node
/* Browser tests for measuring by hand in the PDF Takeoff — the four faults found on 31-Dec-2026 with a DXF bath:

     python -m http.server 8765 --bind 127.0.0.1        # from the repo root
     TK_LIBS=/path/with/node_modules node tools/test_takeoff_manual.js

   TK_LIBS as for test_takeoff_cad.js. The drawing is written here (inches): a BATH 8'-0" x 6'-0" and a STORE 8'-0" x 6'-0" beside it, 9" walls on layer
   WALL, a vanity 24" x 24" and a basin (circle r 8") on layer FURN. All with the mouse and the keys, as a person does:
     1. the snap never catches a line that is not shown — its layer switched off in the Layers panel, or hidden by Clean drawing (a DXF, a layered PDF) —
        not its corner, its middle, nor the centre of its circle; shown again, it does
     2. a midpoint has the triangle, an endpoint the square
     3. Zoom box and Pan while an outline is drawn: its points stay on screen and the tool comes back with them (after the box, after one drag, with Esc,
        Enter, a right-click, Ctrl+Z); another tool still drops them; with nothing drawn both work as before
     4. a second Rect or Length outline over a room already measured in the same condition is added, with a notice and Undo — not for the room beside it,
        another condition, or a shape in a void */
const path = require("path"), fs = require("fs");
let pw;
try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/", LIBS = process.env.TK_LIBS || "";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ " + m); } };
const near = (a, b, t) => Math.abs(a - b) <= (t == null ? 0.01 : t);

function dxf(){
  const o = [], p = (...a) => { for (let i = 0; i < a.length; i += 2) o.push(String(a[i]), String(a[i + 1])); };
  const line = (l, x0, y0, x1, y1) => p(0, "LINE", 8, l, 10, x0, 20, y0, 30, 0, 11, x1, 21, y1, 31, 0);
  const box = (l, x0, y0, x1, y1) => { line(l, x0, y0, x1, y0); line(l, x1, y0, x1, y1); line(l, x1, y1, x0, y1); line(l, x0, y1, x0, y0); };
  const text = (x, y, h, s) => p(0, "TEXT", 8, "TEXT", 10, x, 20, y, 30, 0, 40, h, 1, s);
  p(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1027", 9, "$INSUNITS", 70, 1, 0, "ENDSEC");
  p(0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LAYER", 70, 4); ["0", "WALL", "FURN", "TEXT"].forEach(l => p(0, "LAYER", 2, l, 70, 0, 62, 7, 6, "CONTINUOUS")); p(0, "ENDTAB", 0, "ENDSEC");
  p(0, "SECTION", 2, "ENTITIES");
  box("WALL", 0, 0, 96, 72); box("WALL", 105, 0, 201, 72); box("WALL", -9, -9, 210, 81);
  box("FURN", 60, 14, 84, 38); p(0, "CIRCLE", 8, "FURN", 10, 26, 20, 50, 30, 0, 40, 8);
  text(36, 60, 5, "BATH"); text(140, 60, 5, "STORE");
  p(0, "ENDSEC", 0, "EOF"); return o.join("\n") + "\n";
}
function layeredPdf(names){   // one page, two upright lines on each layer: x 60 + 40 i and 66 + 40 i, y 60 to 300
  const N = names.length, content = "0.5 w\n" + names.map((_, i) => `/OC /L${i} BDC\n${60 + 40 * i} 60 m ${60 + 40 * i} 300 l S ${66 + 40 * i} 60 m ${66 + 40 * i} 300 l S\nEMC`).join("\n"), refs = names.map((_, i) => (5 + i) + " 0 R").join(" ");
  const objs = [`<< /Type /Catalog /Pages 2 0 R /OCProperties << /OCGs [${refs}] /D << /Order [${refs}] /ON [${refs}] >> >> >>`, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 360] /Contents 4 0 R /Resources << /Properties << ${names.map((_, i) => `/L${i} ${5 + i} 0 R`).join(" ")} >> >> >>`, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, ...names.map(n => `<< /Type /OCG /Name (${n}) >>`)];
  let out = "%PDF-1.5\n"; const offs = objs.map((s, i) => { const a = out.length; out += `${i + 1} 0 obj\n${s}\nendobj\n`; return a; }), x = out.length;
  return Buffer.from(out + `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(s => String(s).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${N + 5} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`, "latin1");
}

(async () => {
  if (!LIBS || !fs.existsSync(path.join(LIBS, "@mlightcad/dxf-json"))) { console.log("TK_LIBS must hold pdfjs-dist, pdf-lib, @mlightcad/libredwg-web and @mlightcad/dxf-json — see the header"); process.exit(2); }
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({viewport: {width: 1440, height: 900}}); await require("./zd_unlock")(ctx);
  await ctx.route(/cdn\.jsdelivr\.net/, r => {
    const u = r.request().url(), H = {"Access-Control-Allow-Origin": "*"}, js = "text/javascript";
    if (/pdf\.worker\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.worker.min.mjs"), contentType: js, headers: H});
    if (/pdf\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.min.mjs"), contentType: js, headers: H});
    if (/pdf-lib.*esm/.test(u)) return r.fulfill({path: path.join(LIBS, "pdf-lib/dist/pdf-lib.esm.min.js"), contentType: js, headers: H});
    if (/pdf-lib/.test(u)) return r.fulfill({path: path.join(LIBS, "pdf-lib/dist/pdf-lib.min.js"), contentType: js, headers: H});
    let m = /@mlightcad\/libredwg-web@[^/]+\/(.+)$/.exec(u); if (m) return r.fulfill({path: path.join(LIBS, "@mlightcad/libredwg-web", m[1]), contentType: /\.wasm$/.test(m[1]) ? "application/wasm" : js, headers: H});
    m = /@mlightcad\/dxf-json@[^/]+\/(.+)$/.exec(u); if (m) return r.fulfill({path: path.join(LIBS, "@mlightcad/dxf-json", m[1]), contentType: js, headers: H});
    return r.abort();
  });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e))); page.on("console", m => { if (m.type() === "error" && !/favicon/.test(m.text())) errors.push("console: " + m.text()); });
  const T = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms || 80);
  /* page points <-> screen; X, Y are the drawing's own inches (the DXF) */
  const pp = (X, Y) => T(([X, Y]) => { const m = zdTakeoff.cadMeta(zdTakeoff.S.fileId).map, k = 72 * m.uIn / m.den; return [m.ox + (X - m.x0) * k, m.oy + (m.y1 - Y) * k]; }, [X, Y]);
  const scr = p => T(([x, y]) => { const S = zdTakeoff.S, r = document.getElementById("stage").getBoundingClientRect(); return [r.left + x * S.view.s + S.view.tx, r.top + y * S.view.s + S.view.ty]; }, p);
  const over = async (X, Y, dx, dy) => { const q = await scr(await pp(X, Y)); await page.mouse.move(q[0] + (dx || 0), q[1] + (dy || 0)); await wait(50); return q; };
  const click = async (X, Y, o) => { const q = await over(X, Y); await page.mouse.click(q[0], q[1], o); await wait(70); };
  const drag = async (a, b, o) => { await page.mouse.move(a[0], a[1]); await page.mouse.down(o); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); await page.mouse.move(b[0], b[1]); await page.mouse.up(o); await wait(100); };
  const snap = () => T(() => document.getElementById("stSnap").textContent);
  const mark = () => T(() => { const o = document.getElementById("ov2"); return {square: o.querySelectorAll('rect[stroke="#1baf7a"]').length, tri: [...o.querySelectorAll('path[stroke="#1baf7a"]')].filter(x => /^M[^HVC]*L[^HVC]*L[^HVCL]*Z$/.test(x.getAttribute("d"))).length}; });
  const st = () => T(() => { const S = zdTakeoff.S; return {tool: S.tool, n: S.draft.length, d: JSON.stringify(S.draft), s: S.view.s, tx: S.view.tx, ty: S.view.ty, held: document.querySelectorAll("#ov2 .held circle").length, items: zdTakeoff.P.proj.items.length, on: [...document.querySelectorAll("#tools .tool[data-tool].on")].map(b => b.dataset.tool).join()}; });
  const items = () => T(() => zdTakeoff.P.proj.items.map(i => { const k = zdTakeoff.P.proj.scales[zdTakeoff.S.key].ptPerFt; let a = 0; i.pts.forEach((p, j) => { const q = i.pts[(j + 1) % i.pts.length]; a += p[0] * q[1] - q[0] * p[1]; }); return {id: i.id, kind: i.kind, cond: i.cond, sft: Math.abs(a) / 2 / k / k}; }));
  const toast = () => T(() => { const t = document.getElementById("toast"), b = t.querySelector("button"); return {on: t.style.display !== "none", t: t.textContent, undo: !!b && getComputedStyle(b).pointerEvents !== "none"}; });
  const layer = async (n, on) => { await T(([n, on]) => { zdTakeoff.renderLayers && zdTakeoff.renderLayers(); const i = document.querySelector(`#layerList .lyr[data-name="${n}"] [data-lid]`); if (i.checked !== on) i.click(); }, [n, on]); await wait(250); };
  const cond = async (name, type, unit) => { await T(([name, type, unit]) => { const Z = zdTakeoff, id = "T_" + name.replace(/\W/g, ""); if (!Z.P.proj.conds.some(c => c.id === id)) Z.P.proj.conds.push({id, name, type, unit, color: "#2a78d6", h: "", t: "", faces: 1, dedMin: 0}); Z.S.cond = id; Z.refresh(); }, [name, type, unit]); await wait(50); };

  await page.goto(URL, {waitUntil: "load"}); await wait(500);
  await page.click("#bNewProj"); await page.fill("#dlgName", "Manual measuring"); await page.click("#dlgOk"); await wait(400);
  await page.setInputFiles("#fileIn", {name: "bath.dxf", mimeType: "application/dxf", buffer: Buffer.from(dxf())});
  await page.waitForFunction(() => { const Z = zdTakeoff, F = Z.P.proj && Z.P.proj.files[0]; return F && Z.S.fileId === F.id && Z.S.page && Z.S.cadSc && Z.S.cadSc[F.id] && Z.S.geo[Z.S.key]; }, null, {timeout: 30000}); await wait(500);
  await page.click("#bFit"); await wait(300);
  await cond("Floor area", "area", "Sft"); await T(() => zdTakeoff.setTool("draw")); await wait(100);

  console.log("1. the snap and what is not shown");
  await over(60, 14, 2, -1); ok(await snap() === "Snap: endpoint", "furniture shown: its corner is an endpoint (" + await snap() + ")");
  await over(26, 50, 2, 1); ok(await snap() === "Snap: centre", "…and its circle has a centre (" + await snap() + ")");
  const none = async how => {
    await over(60, 14, 2, -1); const a = await snap(); await over(72, 14, 1, 1); const b = await snap(); await over(26, 50, 2, 1); const c = await snap(); await over(18, 50, 1, 1); const d = await snap();
    ok(!a && !b && !c && !d, how + ": nothing to snap to at the vanity's corner and side, nor the basin's centre and rim → " + JSON.stringify([a, b, c, d]));
    await over(0, 0, 2, -2); ok(await snap() === "Snap: endpoint", "…a wall's corner still is one"); };
  await layer("furn", false); await none("layer FURN switched off");
  await layer("furn", true); await over(60, 14, 2, -1); ok(await snap() === "Snap: endpoint", "switched on again: the corner is back");
  await T(() => zdTakeoff.cleanSet({on: true, use: "area"})); await wait(300); await none("Clean drawing");
  await T(() => zdTakeoff.setTool("auto")); await click(48, 30); await page.waitForFunction(() => zdTakeoff.P.proj.items.length === 1 && !zdTakeoff.S.autoBusy, null, {timeout: 15000}).catch(() => 0); await T(() => zdTakeoff.setTool("draw")); await wait(150);
  const au = await items(); ok(au.length === 1, "Auto area in the clean view takes the bath (" + (au[0] ? au[0].sft.toFixed(2) : "none") + " Sft)"); await T(() => zdTakeoff.undoAny()); await wait(200); await none("…after it");
  await T(() => zdTakeoff.cleanSet({on: false})); await wait(300); await over(60, 14, 2, -1); ok(await snap() === "Snap: endpoint", "Show all: the corner is back");

  console.log("2. the marks");
  await over(0, 0, 2, -2); let m = await mark(); ok(m.square === 1 && !m.tri, "an endpoint: the square → " + JSON.stringify(m));
  await over(48, 0, 2, -1); m = await mark(); ok(await snap() === "Snap: midpoint" && m.tri === 1 && !m.square, "a midpoint: the triangle, no square → " + await snap() + " " + JSON.stringify(m));
  await click(0, 0); await page.keyboard.press("F8"); await over(48, 0, 2, -1); m = await mark(); ok(/midpoint \+ straight/.test(await snap()) && m.tri === 1 && !m.square, "…with Ortho too (" + await snap() + ")"); await page.keyboard.press("F8"); await page.keyboard.press("Escape"); await wait();

  console.log("3. Zoom box and Pan while an outline is drawn");
  const three = async () => { await T(() => zdTakeoff.setTool("draw")); await click(0, 0); await click(96, 0); await click(96, 72); return st(); };
  let a = await three(); ok(a.n === 3 && a.tool === "draw", "three corners of the bath drawn");
  await page.click("#bZw"); await wait(); let b = await st(); ok(b.tool === "zoomwin" && b.held === 3, "Zoom box pressed: the three points stay on the drawing (" + b.held + ")");
  if (process.env.SHOT) await page.screenshot({path: process.env.SHOT + "_held.png"});
  await drag(await scr(await pp(-6, 78)), await scr(await pp(102, -6))); b = await st();
  ok(b.s > a.s * 1.2 && b.tool === "draw" && b.d === a.d && /draw/.test(b.on), "the box zooms in, and Length is back with the same three points (zoom " + a.s.toFixed(2) + " → " + b.s.toFixed(2) + ", " + b.tool + ", " + b.n + ")");
  await page.click('#topTools [data-tool="pan"]'); await wait(); let c = await st(); ok(c.tool === "pan" && c.held === 3 && c.items === 0, "Pan pressed: the points stay too");
  const mid = await T(() => { const r = document.getElementById("stage").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await page.mouse.click(mid[0], mid[1]); await wait(); ok((await st()).tool === "pan" && (await st()).items === 0, "a click that moves nothing: still Pan");
  await drag(mid, [mid[0] + 60, mid[1] + 40]); c = await st(); ok(near(c.tx - b.tx, 60, 1) && near(c.ty - b.ty, 40, 1) && c.tool === "draw" && c.d === a.d, "one drag moves the sheet (60, 40), and Length is back with the same points");
  await click(0, 72); await page.keyboard.press("Enter"); await wait(150); let I = await items();
  ok(I.length === 1 && near(I[0].sft, 48), "the fourth corner and Enter: the bath is 8 × 6 = 48.00 Sft (" + (I[0] ? I[0].sft.toFixed(2) : "none") + ")"); await page.keyboard.press("Control+z"); await wait(150);
  await page.click("#bFit"); await wait(200);
  for (const [key, how] of [["Escape", "Esc"], ["Enter", "Enter"], ["a", "the tool's own key"]]) { a = await three(); await page.keyboard.press("h"); await wait(); const h = await st(); await page.keyboard.press(key); await wait(); b = await st();
    ok(h.tool === "pan" && b.tool === "draw" && b.d === a.d && !b.items, how + " goes back at once, nothing lost or added"); await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await wait(); }
  a = await three(); await page.keyboard.press("z"); await wait(); await page.mouse.click(mid[0], mid[1], {button: "right"}); await wait(); b = await st(); ok(b.tool === "draw" && b.d === a.d && !(await T(() => document.getElementById("ctx").classList.contains("on"))), "a right-click too, with no menu");
  await page.keyboard.press("h"); await wait(); await page.keyboard.press("Control+z"); await wait(); b = await st(); ok(b.tool === "draw" && b.n === 2 && !b.items, "Ctrl+Z under Pan takes the last point back (" + b.n + " left)");
  await page.keyboard.press("h"); await page.keyboard.press("z"); await wait(); b = await st(); ok(b.tool === "zoomwin" && b.held === 2, "Pan, then Zoom box: still held"); await page.mouse.click(mid[0], mid[1]); await wait(150); b = await st(); ok(b.tool === "draw" && b.n === 2, "a click zooms 2× and the outline goes on");
  await page.keyboard.press("h"); await wait(); await page.keyboard.press("v"); await wait(); b = await st(); ok(b.tool === "select" && !b.n && !b.held && !(await T(() => zdTakeoff.S.hold)), "another tool drops the outline, as before");
  await page.click("#bFit"); await wait(200); await page.keyboard.press("r"); await click(0, 0); await page.click("#bZw"); await wait(); await drag(await scr(await pp(-6, 78)), await scr(await pp(102, -6))); b = await st(); ok(b.tool === "rect" && b.n === 1, "Rect: its first corner is kept over a zoom"); await click(96, 72); I = await items(); ok(I.length === 1 && near(I[0].sft, 48), "…and its second makes 48.00 Sft"); await page.keyboard.press("Control+z"); await wait(150);
  const cmd = async q => { await page.fill("#cmdLine", q); await page.press("#cmdLine", "Enter"); await wait(200); };
  await page.click("#bFit"); await wait(200); a = await three(); await cmd("z"); b = await st(); ok(b.tool === "zoomwin" && b.held === 3 && !b.items, "z in the command line: held as well, the outline not ended"); await page.keyboard.press("h"); await wait(); await cmd("rec"); b = await st(); I = await items();
  ok(b.tool === "rect" && I.length === 1 && near(I[0].sft, 24), "another command typed under Pan: the outline is finished first (its 3 corners, 24.00 Sft), never lost"); await page.keyboard.press("Control+z"); await wait(150);
  await page.click("#bFit"); await wait(200); await page.keyboard.press("h"); await wait(); b = await st(); await drag(mid, [mid[0] + 30, mid[1]]); c = await st(); ok(b.tool === "pan" && c.tool === "pan" && near(c.tx - b.tx, 30, 1), "with nothing being drawn Pan stays on, as before"); await page.click("#bFit"); await wait(200);

  console.log("4. a second outline over a room already measured");
  const rect = async (x0, y0, x1, y1) => { await T(() => zdTakeoff.setTool("rect")); await click(x0, y0); await click(x1, y1); await wait(120); };
  const outline = async P => { await T(() => zdTakeoff.setTool("draw")); for (const q of P) await click(q[0], q[1]); await page.keyboard.press("Enter"); await wait(150); };
  await rect(0, 0, 96, 72); let t = await toast(); ok((await items()).length === 1 && t.on && !t.undo && !/Already/.test(t.t), "the first Rect: only its area (" + t.t + ")");
  await rect(0, 0, 96, 72); t = await toast(); I = await items(); ok(I.length === 2 && t.on && t.undo && /Already measured/.test(t.t) && /Floor area/.test(t.t) && /48/.test(t.t), "the second is added, and said: " + t.t);
  if (process.env.SHOT) await page.screenshot({path: process.env.SHOT + "_twice.png"});
  await page.click("#toast button"); await wait(200); I = await items(); ok(I.length === 1 && !/Already/.test((await toast()).t), "Undo on the notice takes it back: 1 area");
  await outline([[0, 0], [96, 0], [96, 72], [0, 72]]); t = await toast(); I = await items(); ok(I.length === 2 && t.undo && /Already measured/.test(t.t), "a Length outline over it: the same notice");
  const dup = I[1].id; await T(() => zdTakeoff.setTool("rect")); await click(105, 0); await T(() => 0); await page.click("#toast button"); await wait(200); b = await st(); I = await items(); ok(I.length === 1 && !I.some(i => i.id === dup) && b.tool === "rect" && b.n === 1, "Undo with the next shape begun: that shape goes on");
  await click(201, 72); await wait(120); t = await toast(); I = await items(); ok(I.length === 2 && near(I[1].sft, 48) && !/Already/.test(t.t), "the store beside it: no notice");
  await rect(0, 0, 48, 72); t = await toast(); ok(t.undo && /Already/.test(t.t), "half of the bath again: said"); await rect(105, 0, 201, 72); const two = await items(); await page.click("#toast button"); await wait(200); I = await items(); ok(two.length === 4 && I.length === 3 && I[2].id === two[2].id, "Undo takes back only the one its notice is about"); await page.keyboard.press("Control+z"); await wait(200);
  await cond("Ceiling", "area", "Sft"); await rect(0, 0, 96, 72); t = await toast(); ok(!/Already/.test(t.t), "another condition over the same room: no notice");
  await T(() => zdTakeoff.setTool("dedrect")); await click(60, 14); await click(84, 38); await wait(120); await rect(60, 14, 84, 38); t = await toast(); ok(!/Already/.test(t.t), "a shape drawn in a void of the condition: no notice (" + t.t + ")");
  await cond("Skirting", "linear", "ft"); const loop = [[0, 0], [96, 0], [96, 72], [0, 72], [0, 0]]; await outline(loop); t = await toast(); ok(!/Already/.test(t.t), "a length run round the bath"); await outline(loop); t = await toast(); ok(t.undo && /Already measured/.test(t.t) && /Skirting/.test(t.t), "the same run again: said — " + t.t);
  const n0 = (await items()).length; await page.keyboard.press("Control+z"); await wait(200); await page.keyboard.press("Control+y"); await wait(200); ok((await items()).length === n0, "Ctrl+Z and Ctrl+Y work on it as on any measurement");

  console.log("1c. Clean drawing after a reload");
  await T(() => zdTakeoff.cleanSet({on: true, use: "area"})); await wait(900); await page.keyboard.press("Control+s"); await wait(700); await page.reload({waitUntil: "load"}); await page.waitForFunction(() => { const Z = window.zdTakeoff; return Z && Z.S.page && Z.S.geo && Z.S.geo[Z.S.key]; }, null, {timeout: 20000}); await wait(700);
  await page.click("#bFit"); await wait(300); await T(() => { const Z = zdTakeoff; Z.P.proj.items = []; Z.refresh(); Z.setTool("draw"); }); await wait(150); await none("opened clean"); await T(() => zdTakeoff.cleanSet({on: false})); await wait(300);

  console.log("1b. a layered PDF");
  await page.setInputFiles("#fileIn", {name: "layers.pdf", mimeType: "application/pdf", buffer: layeredPdf(["A-WALL", "A-FURN"])}); await page.waitForFunction(() => { const Z = zdTakeoff, F = Z.P.proj.files.find(f => f.name === "layers.pdf"); return F && Z.S.fileId === F.id && Z.S.page && Z.S.geo[Z.S.key]; }, null, {timeout: 15000}); await wait(400);
  await T(() => zdTakeoff.setTool("measure")); const at = async (x, y) => { const q = await scr([x, y]); await page.mouse.move(q[0] + 1, q[1] + 1); await wait(60); return snap(); };
  ok(await at(100, 60) === "Snap: endpoint", "the furniture line's end, shown: an endpoint"); await T(() => zdTakeoff.cleanSet({on: true, use: "area", off: null})); await wait(400);
  const e1 = await at(100, 60), e2 = await at(60, 60); ok(!e1 && e2 === "Snap: endpoint", "Clean drawing puts its layer off: no snap there, the wall's still → " + JSON.stringify([e1, e2]));
  await T(() => zdTakeoff.cleanSet({on: false})); await wait(400); ok(await at(100, 60) === "Snap: endpoint", "Show all: back");

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close(); console.log((fail ? "FAILED " + fail + " · " : "") + pass + " passed"); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
