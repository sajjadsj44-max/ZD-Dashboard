#!/usr/bin/env node
/* Browser tests for AutoCAD drawings in the PDF Takeoff (takeoff/cad.js and its use in takeoff/takeoff.js), against the
   drawings in tools/cad_fixtures — made by AutoCAD 2024 itself from make_zd_test*.lsp (accoreconsole), so the answers are
   known: a 10'-0" x 12'-0" room (120 Sft) inside a 9" wall outline (155.25 Sft), a 20'-0" line, a DOOR3 block inserted
   twice, solid and ANSI31 hatches (25 Sft each), layers off and frozen, a CENTER linetype; and in mm (INSUNITS 4) blocks
   with attributes, a mirrored and a scaled block, a bulged heavy polyline (81.49 Sft), a wide polyline, hatches with an
   island, a gradient, true colours, dimensions, leaders, xlines and rays.

     python -m http.server 8765 --bind 127.0.0.1        # from the repo root
     TK_LIBS=/path/with/node_modules node tools/test_takeoff_cad.js

   TK_LIBS holds pdfjs-dist, pdf-lib, @mlightcad/libredwg-web and @mlightcad/dxf-json — the CDN requests are answered from
   there (offline / sandboxed runs). Checks: DWG 2018 / 2000 and DXF read; the scale from the drawing's units; AutoCAD's
   layers (colours, off / frozen start off, isolate); the screen on black (colour 7 white, colours as AutoCAD), white and
   monochrome, drawn from the scene on every zoom step; a room measured by snapping to the drawing = 120.00 Sft; CAD
   quantities by layer and block into the takeoff; right-click on an object; selecting objects (click, Shift+click,
   window / crossing box, Ctrl+A, select similar, quick select, layer off) and taking off / counting the selection; a block
   clicked again picks the object inside it, a pattern hatch is picked inside its outline; Ctrl+P plot (window, scale, monochrome) as a
   PDF; exports keep layers off; Project + PDFs carries the DWG; the scene read again from the DWG lands on the same page; a
   scaled multileader's text as high as AutoCAD draws it, from the DWG and the DXF (make_zd_mleader.lsp); line weights as the
   drawing's LWDISPLAY says, LWT per drawing; text in its own font at AutoCAD's widths (Times New Roman, ROMANS, Swiss Condensed),
   a boxed MTEXT wrapping as AutoCAD's, a leader's own arrowhead from its dimension overrides (make_zd_text.lsp); the second DWG
   reader (ACadSharp as WebAssembly, takeoff/dwg) — the worker hands it the DWG through the page, it reads the drawing as LibreDWG
   does, a drawing LibreDWG reads wrong is read again by it, whole, and its frame is gone afterwards; what the readers used to
   lose — an arc length dimension by both readers and an arrayed block (MINSERT) by LibreDWG (make_zd_lost.lsp), a table saved by
   AutoCAD 2018 (make_zd_table.lsp: read by the second reader, which places it), a raster image's and an OLE object's frame. */
const path = require("path"), fs = require("fs"), os = require("os");
let pw;
try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/", LIBS = process.env.TK_LIBS || "", FIX = path.join(__dirname, "cad_fixtures");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ " + m); } };
const near = (a, b, t) => Math.abs(a - b) <= (t == null ? 1e-6 : t);

(async () => {
  if (!LIBS || !fs.existsSync(path.join(LIBS, "@mlightcad/libredwg-web/wasm/libredwg-web.wasm"))) { console.log("TK_LIBS must hold pdfjs-dist, pdf-lib, @mlightcad/libredwg-web and @mlightcad/dxf-json — see the header"); process.exit(2); }
  const PL = require(path.join(LIBS, "pdf-lib"));
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({viewport: {width: 1440, height: 900}, acceptDownloads: true}); await require("./zd_unlock")(ctx);   // the dashboard password, typed in on every page opened (nothing is remembered)
  await ctx.route(/cdn\.jsdelivr\.net/, r => {
    const u = r.request().url(), H = {"Access-Control-Allow-Origin": "*"}, js = "text/javascript";
    if (/pdf\.worker\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.worker.min.mjs"), contentType: js, headers: H});
    if (/pdf\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.min.mjs"), contentType: js, headers: H});
    if (/pdf-lib.*esm/.test(u)) return r.fulfill({path: path.join(LIBS, "pdf-lib/dist/pdf-lib.esm.min.js"), contentType: js, headers: H});   // the CAD worker imports the ES-module build
    if (/pdf-lib/.test(u)) return r.fulfill({path: path.join(LIBS, "pdf-lib/dist/pdf-lib.min.js"), contentType: js, headers: H});
    let m = /@mlightcad\/libredwg-web@[^/]+\/(.+)$/.exec(u); if (m) return r.fulfill({path: path.join(LIBS, "@mlightcad/libredwg-web", m[1]), contentType: /\.wasm$/.test(m[1]) ? "application/wasm" : js, headers: H});
    m = /@mlightcad\/dxf-json@[^/]+\/(.+)$/.exec(u); if (m) return r.fulfill({path: path.join(LIBS, "@mlightcad/dxf-json", m[1]), contentType: js, headers: H});
    return r.abort();
  });
  /* the second DWG reader's frame (an origin of its own) loads takeoff/dwg/_framework across origins: answered with
     Access-Control-Allow-Origin, as GitHub Pages answers (python's http.server does not send it) */
  await ctx.route(/\/takeoff\/dwg\/_framework\/[^/?]+/, r => { const f = /\/_framework\/([^/?]+)/.exec(r.request().url())[1];   // (from this checkout: some 30 files at once)
    return r.fulfill({path: path.join(__dirname, "..", "takeoff", "dwg", "_framework", f), contentType: /\.wasm$/.test(f) ? "application/wasm" : "text/javascript", headers: {"Access-Control-Allow-Origin": "*"}}); });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/favicon/.test(m.text()) && !/^http:\/\/127\.0\.0\.1:11436\//.test((m.location() || {}).url || "")) errors.push("console: " + m.text()); });   // (a DWG added looks for the AutoCAD helper first: none runs here)
  const T = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms || 150);
  const scr = async (x, y) => T(([x, y]) => { const S = zdTakeoff.S, r = document.getElementById("stage").getBoundingClientRect(); return [r.left + x * S.view.s + S.view.tx, r.top + y * S.view.s + S.view.ty]; }, [x, y]);
  const click = async (x, y) => { const p = await scr(x, y); await page.mouse.move(p[0], p[1]); await wait(40); await page.mouse.down(); await page.mouse.up(); await wait(70); };
  /* a page point of the drawing (inches / mm in model space) */
  const pp = (X, Y) => T(([X, Y]) => { const m = zdTakeoff.cadMeta(zdTakeoff.S.fileId).map, k = 72 * m.uIn / m.den; return [m.ox + (X - m.x0) * k, m.oy + (m.y1 - Y) * k]; }, [X, Y]);
  const pix = async (X, Y) => { const p = await pp(X, Y), q = await scr(p[0], p[1]); return T(([x, y]) => { const c = document.getElementById("hi"), r = c.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2), g = c.getContext("2d").getImageData(Math.round((x - r.left) * d), Math.round((y - r.top) * d), 1, 1).data; return [g[0], g[1], g[2]]; }, q); };
  const add = async f => { await page.setInputFiles("#fileIn", path.join(FIX, f)); await page.waitForFunction(n => { const Z = zdTakeoff, F = Z.P.proj && Z.P.proj.files.find(x => x.name === n);
    const web = [...document.querySelectorAll("#dlgBack.on #dlgF button")].find(x => x.textContent === "Read in the browser"); if (web) web.click();   // no AutoCAD helper here: read in the browser
    return F && Z.S.fileId === F.id && Z.S.page && Z.S.cadSc && Z.S.cadSc[F.id]; }, f, {timeout: 60000}); await wait(500); };

  await page.goto(URL, {waitUntil: "load"}); await wait(500);
  await page.click("#bNewProj"); await page.fill("#dlgName", "CAD test"); await page.click("#dlgOk"); await wait(400);

  console.log("DWG 2018 (inches)");
  const t0 = Date.now(); await add("zd_test_2018.dwg"); const tRead = Date.now() - t0;
  const m1 = await T(() => { const Z = zdTakeoff, f = Z.P.proj.files[0]; return {cad: f.cad, sc: Z.P.proj.scales[f.id + ":1"], off: (Z.P.proj.layersOff || {})[f.id] || [], name: f.name, chip: document.getElementById("scaleChip").textContent}; });
  ok(m1.cad && m1.cad.fmt === "DWG" && m1.cad.units === 1 && m1.cad.unitName === "inches", "read as an AutoCAD DWG in inches (" + tRead + " ms with the reader's first load)");
  ok(m1.cad.den === 16 && near(m1.cad.ptPerFt, 54), "laid out at a standard scale, 1:16 (3/4\" = 1'-0\"), 54 pt per ft");
  ok(m1.sc && m1.sc.how === "cad" && m1.sc.verified && near(m1.sc.ptPerFt, 54), "the page's scale is set from the drawing's units, verified");
  ok(/from the drawing/.test(m1.chip), "the scale chip says it comes from the drawing (" + m1.chip.trim() + ")");
  ok(m1.off.includes("A-FURN") && m1.off.includes("A-FROZEN") && !m1.off.includes("A-WALL"), "layers off / frozen in the drawing start off (" + m1.off.join(", ") + ")");
  const L1 = await T(() => zdTakeoff.cadMeta(zdTakeoff.S.fileId).layers.map(l => [l.name, l.c]));
  ok(L1.find(l => l[0] === "A-WALL")[1] === 0xff0000 && L1.find(l => l[0] === "A-DOOR")[1] === 0xffff00 && L1.find(l => l[0] === "A-TEXT")[1] === -1, "AutoCAD's layer colours: A-WALL red, A-DOOR yellow, A-TEXT colour 7 (ink)");

  console.log("the screen");
  ok(await T(() => document.getElementById("stage").classList.contains("dark")), "an AutoCAD drawing opens on black (View → Background: Auto)");
  await page.click("#bFit"); await wait(500);
  ok(JSON.stringify(await pix(500, 200)) === "[0,0,0]", "model space is black");
  /* AutoCAD shows line weights only when the drawing's LWDISPLAY says so — this one's is off: every line thin, until LWT (the Line
     weights button) switches them on for this drawing */
  const lwd = await T(() => ({lwd: zdTakeoff.S.cadSc[zdTakeoff.S.fileId].lwd, on: document.getElementById("bLw").classList.contains("on")}));
  ok(lwd.lwd === false && !lwd.on, "the drawing opens as its LWDISPLAY says: line weights off, every line thin " + JSON.stringify(lwd));
  await T(() => document.getElementById("bLw").click()); await wait(400);
  ok(await T(() => document.getElementById("bLw").classList.contains("on") && zdTakeoff.P.proj.cadLw[zdTakeoff.S.fileId] === true), "Line weights (LWT) turns them on for this drawing");
  const wall = await pix(0, 72);   // the room's left side (inner face)
  ok(wall[0] > 180 && wall[1] < 60 && wall[2] < 60, "A-WALL drawn red " + JSON.stringify(wall));
  const txt = await T(() => { const Z = zdTakeoff, pg = Z.cadPage(); return pg && pg.tS.includes("BEDROOM"); });
  ok(txt, "text is in the scene (BEDROOM)");
  const dp = await T(() => { const Z = zdTakeoff, sc = Z.S.cadSc[Z.S.fileId], pg = sc.pages[0], out = {}; for (let i = 0; i < pg.n; i++) if (pg.kind[i] === 3) { const n = sc.layers[pg.lay[i]].name; out[n] = (out[n] || 0) + 1; } return out; });
  ok(dp["A-DIMS"] === 3 && dp["0"] === 1 && !dp.Defpoints, "a dimension's definition points go with its layer (A-DIMS off takes them off too, no loose dots); a point of its own keeps its layer " + JSON.stringify(dp));
  const furnHidden = await T(() => { const Z = zdTakeoff, sc = Z.S.cadSc[Z.S.fileId], h = Z.cadHidden(Z.S.fileId, sc); return h[sc.layers.findIndex(l => l.name === "A-FURN")] === 1; });
  ok(furnHidden, "a layer that is off is left out of the screen");
  const perf = await T(async () => { const Z = zdTakeoff, st = document.getElementById("stage"), t = []; for (let i = 0; i < 12; i++) { const a = performance.now(); Z.S.view.s *= 1.15; Z.applyView(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); t.push(performance.now() - a); } return {max: Math.max(...t), rendered: Z.S.rendered && Math.abs(Z.S.rendered.s - Z.S.view.s) < 1e-9}; });
  ok(perf.rendered, "every zoom step is drawn from the scene at once (rendered view = view)");
  ok(perf.max < 250, "zoom steps stay quick (slowest frame " + perf.max.toFixed(0) + " ms)");
  await page.click("#bFit"); await wait(400);
  await T(() => zdTakeoff.setMono(true)); await wait(300);
  const mono = await pix(0, 72); ok(mono[0] > 200 && mono[1] > 200 && mono[2] > 200, "monochrome on black: the red wall drawn white " + JSON.stringify(mono));
  await T(() => { zdTakeoff.setMono(false); zdTakeoff.setBg("white"); }); await wait(300);
  const paper = await pix(500, 200); ok(JSON.stringify(paper) === "[255,255,255]" && !(await T(() => document.getElementById("stage").classList.contains("dark"))), "Background: White — white paper " + JSON.stringify(paper));
  const ink = await pix(324, 100); ok(ink.every(v => v < 120), "…colour 7 (the circle on layer 0) drawn black on white " + JSON.stringify(ink));
  await T(() => zdTakeoff.setBg("auto")); await wait(300);
  ok((await page.locator("#bBg_black").count()) === 1 && (await page.locator("#bMono").count()) === 1, "View menu has Background (Auto / Black / White) and Monochrome");

  console.log("layers");
  await T(() => { document.getElementById("tLay").click(); }); await wait(300);
  ok(await page.locator("#layerList .lsw").count() >= 9, "the Layers tab shows AutoCAD's layers with their colour swatches");
  const wallId = await T(() => { const cfg = zdTakeoff.S.ocgs[zdTakeoff.S.fileId]; return Object.entries(cfg.getGroups()).find(([, g]) => g.name === "A-WALL")[0]; });
  await page.click(`#layerList [data-liso="${wallId}"]`); await wait(400);
  const iso = await T(() => (zdTakeoff.P.proj.layersOff || {})[zdTakeoff.S.fileId] || []);
  ok(!iso.includes("A-WALL") && iso.includes("A-DOOR") && iso.includes("A-TEXT"), "isolate (LAYISO): only A-WALL left on");
  const sw0 = await pix(60, 114); ok(sw0[0] < 40 && sw0[1] < 40, "…the yellow door swing is gone from the screen " + JSON.stringify(sw0));
  await page.click(`#layerList [data-liso="${wallId}"]`); await wait(400);
  ok(((await T(() => (zdTakeoff.P.proj.layersOff || {})[zdTakeoff.S.fileId] || [])).length === 0), "isolate again: every layer back on");
  await T(() => { const Z = zdTakeoff, f = Z.S.fileId, cfg = Z.S.ocgs[f]; Object.entries(cfg.getGroups()).forEach(([id, g]) => { if (/A-FURN|A-FROZEN/.test(g.name)) cfg.setVisibility(id, false); }); Z.P.proj.layersOff[f] = ["A-FURN", "A-FROZEN"]; Z.save(); });

  console.log("measure on the drawing");
  await page.waitForFunction(() => { const Z = zdTakeoff; return Z.S.geo[Z.S.key] && Z.S.geo[Z.S.key].segs.length > 50; }, null, {timeout: 20000});
  const segs = await T(() => zdTakeoff.S.geo[zdTakeoff.S.key].segs.length); ok(segs > 50, "the drawing's lines are indexed for snapping (" + segs + ")");
  await page.click("#tCond"); await wait(150); await page.click("#bNewCond"); await page.selectOption("#cPre", {label: "Floor area"}); await page.click("#dlgOk"); await wait(300);
  await page.keyboard.press("r"); await wait(100);
  const c0 = await pp(0, 0), c1 = await pp(120, 144);
  await click(c0[0] + 0.4, c0[1] - 0.3); await click(c1[0] - 0.3, c1[1] + 0.4); await wait(300);
  const room = await T(() => { const Z = zdTakeoff, it = Z.P.proj.items[Z.P.proj.items.length - 1], k = Z.P.proj.scales[it.file + ":" + it.page].ptPerFt; return Z.rowsOf(it, k)[0]; });
  ok(room && near(room.qty, 120, 0.005), "the 10'-0\" x 12'-0\" room, snapped to the drawing's corners: " + (room ? room.qty.toFixed(3) : "?") + " Sft");
  /* its label, sized on the sheet as Bluebeam's: in step with the zoom; on a sheet laid at a smaller plot scale than 1/8" = 1'-0"
     (a model space of many plans: 1:960) as on one plotted at 1/8" = 1'-0", not taller than the rooms */
  const lblFs = async (s, ppf) => { await T(([s, ppf]) => { const Z = zdTakeoff; Z.cadMeta(Z.S.fileId).ptPerFt = ppf; Z.S.sel = null; Z.S.multi.clear(); Z.S.view.s = s; Z.applyView(); Z.refresh(); }, [s, ppf]); await wait(250);
    return T(() => { const t = document.querySelector("#ov g.aplbl text"); return t ? +t.getAttribute("font-size") : 0; }); };
  await T(() => { zdTakeoff.S.lbl.fit = "drawing"; });   // (sized with the drawing, as the PlanSwift preset: the smart size keeps them between 9 and 14 px)
  const psK = await T(() => { const Z = zdTakeoff, it = Z.P.proj.items[Z.P.proj.items.length - 1]; return Z.P.proj.scales[it.file + ":" + it.page].ptPerFt; }), fsP = await lblFs(2, 54);
  ok(near(fsP, Math.max(0, 0.85 * psK * 2), 0.11) && fsP >= 2, "PlanSwift's labels (the default) are sized on the building: 0.85 ft text at the sheet's scale (" + fsP + " px at 200 %, " + psK.toFixed(2) + " pt per ft)");
  await T(() => { zdTakeoff.S.lbl.style = "box"; });   // Classic: sized on the sheet as Bluebeam's
  const fs1 = await lblFs(1, 54), fs2 = await lblFs(2, 54), fsS = await lblFs(1, 5.4), fsS2 = await lblFs(2, 5.4); await lblFs(1, 54);
  await T(() => { zdTakeoff.S.lbl.style = "ps"; zdTakeoff.S.lbl.fit = "smart"; zdTakeoff.refresh(); });
  ok(fs1 > 6 && near(fs2, 2 * fs1, 0.11), "Classic: a label grows with the zoom, in step with the drawing (" + fs1 + " px at 100 %, " + fs2 + " px at 200 %)");
  ok(near(fsS, fs1 * 0.6, 0.11) && near(fsS2, fs1 * 1.2, 0.11), "on a sheet at 1:160 (5.4 pt per ft) it is 0.6 × — as at 1/8\" = 1'-0\" (" + fsS + " / " + fsS2 + " px at 100 / 200 %)");

  console.log("CAD quantities");
  const before = await T(() => zdTakeoff.P.proj.items.length);
  const got = await T(() => { const Z = zdTakeoff, sc = Z.S.cadSc[Z.S.fileId], pg = sc.pages[0], li = sc.layers.findIndex(l => l.name === "A-WALL"), hi = sc.layers.findIndex(l => l.name === "A-HATCH");
    return Z.cadTakeoff(sc, pg, {lens: new Set([li]), areas: new Set([li, hi]), blocks: new Set(["DOOR3"]), vis: true}); });
  ok(got.area === 4 && got.line === 1 && got.count === 2, "A-WALL / A-HATCH outlines, the A-WALL line and DOOR3 taken off: " + JSON.stringify(got));
  const q = await T(() => { const Z = zdTakeoff, P = Z.P.proj, tot = n => { const c = P.conds.find(x => x.name === n.split("|")[0] && x.type === n.split("|")[1]); return c ? Z.condTotals(c).net : null; }; return {wallA: tot("A-WALL|area"), wallL: tot("A-WALL|linear"), hatch: tot("A-HATCH|area"), door: tot("DOOR3|count"), ai: P.items.slice(-6).every(i => i.ai)}; });
  ok(near(q.wallA, 275.25, 0.01), "A-WALL areas = 120 + 155.25 = " + (q.wallA || 0).toFixed(3) + " Sft");
  ok(near(q.wallL, 20, 0.001), "A-WALL line = 20.000 ft (" + (q.wallL || 0).toFixed(3) + ")");
  ok(near(q.hatch, 50, 0.01), "A-HATCH outlines = 2 × 25 Sft (" + (q.hatch || 0).toFixed(3) + ")");
  ok(q.door === 2, "DOOR3 counted twice");
  ok(q.ai && (await T(() => zdTakeoff.P.proj.items.length)) === before + 6, "taken off as 6 AI-marked measurements (4 areas, 1 run, 1 count of 2)");
  await T(() => zdTakeoff.undoAny()); await wait(200);
  ok((await T(() => zdTakeoff.P.proj.items.length)) === before, "one undo takes the whole CAD takeoff back");
  const ctxL = await T(async () => { const Z = zdTakeoff, p = await Promise.resolve(null); const m = Z.cadMeta(Z.S.fileId).map, k = 72 * m.uIn / m.den; return Z.cadCtxItems([m.ox + (0 - m.x0) * k, m.oy + (m.y1 - 72) * k]).map(i => i.t || i.h); });
  ok(ctxL.some(t => /AutoCAD: lwpolyline · A-WALL/.test(t)) && ctxL.some(t => /Take off its area — 120\.00 Sft/.test(t)), "right-click on the room's outline: “Take off its area — 120.00 Sft”");
  const ctxD = await T(() => { const Z = zdTakeoff, m = Z.cadMeta(Z.S.fileId).map, k = 72 * m.uIn / m.den; return Z.cadCtxItems([m.ox + (30 - m.x0) * k, m.oy + (m.y1 - 18) * k]).map(i => i.t || i.h); });
  ok(ctxD.some(t => /block DOOR3/.test(t)) && ctxD.some(t => /Count every DOOR3 \(2\)/.test(t)), "right-click on a door: block DOOR3, count every one (2)");
  ok(ctxD.some(t => /Select similar/.test(t)) && ctxD.some(t => /Layer A-DOOR off \(LAYOFF\)/.test(t)), "…and offers Select similar and Layer off (LAYOFF)");

  console.log("selecting AutoCAD objects (Shift+V)");
  await page.click("#bFit"); await wait(300);
  const sel = () => T(() => { const Z = zdTakeoff, pg = Z.cadPage(); return Z.cadSelIds().map(ei => { const r = ei < pg.ents.length ? pg.ents[ei] : pg.subs[ei - pg.ents.length]; return {t: r.t, n: r.n || "", L: Z.S.cadSc[Z.S.fileId].layers[r.L].name, area: r.area || 0, len: r.len || 0}; }); });
  const drag = async (A, B) => { const a = await scr(...(await pp(...A))), b = await scr(...(await pp(...B))); await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, {steps: 4}); await page.mouse.move(b[0], b[1], {steps: 4}); await page.mouse.up(); await wait(120); };
  const clickD = async (X, Y, mods) => { const p = await pp(X, Y), q = await scr(p[0], p[1]); for (const m of mods || []) await page.keyboard.down(m); await page.mouse.move(q[0], q[1]); await wait(40); await page.mouse.down(); await page.mouse.up(); for (const m of mods || []) await page.keyboard.up(m); await wait(100); };
  const n0 = await T(() => zdTakeoff.P.proj.items.length);
  await page.keyboard.press("Shift+V"); await wait(100);
  ok(await T(() => zdTakeoff.S.tool === "cadsel") && await page.isVisible('#tools [data-tool="cadsel"].on'), "Shift+V picks the tool (CAD pick on the toolbar)");
  await clickD(100, 144);
  let s1 = await sel();
  ok(s1.length === 1 && s1[0].t === "LWPOLYLINE" && s1[0].L === "A-WALL" && near(s1[0].area, 120, 1e-6), "a click selects the room's outline (A-WALL, 120 Sft)");
  ok(/AutoCAD objects — 1 selected/.test(await page.textContent("#props")) && /120\.000 Sft/.test(await page.textContent("#props")), "the bar below shows the selection and its area");
  ok(await T(() => /<g class="cadsel">/.test(document.getElementById("ov").innerHTML)), "the selection is drawn in blue over the drawing");
  await clickD(30, 18, ["Shift"]);
  s1 = await sel();
  ok(s1.length === 2 && s1.some(x => x.t === "INSERT" && x.n === "DOOR3"), "Shift+click adds a door (block DOOR3)");
  await clickD(30, 18, ["Shift"]);
  ok((await sel()).length === 1, "Shift+click on it again takes it out");
  await clickD(500, 180);   // empty, inside the sheet (500,300 is above it and fell on the command bar once the ribbon grew)
  ok((await sel()).length === 0, "a click on nothing clears the selection");
  await drag([-20, 165], [140, -20]);   // left → right: window
  s1 = await sel();
  const ty = t => s1.filter(x => x.t === t).length;
  ok(ty("LWPOLYLINE") === 2 && s1.filter(x => x.n === "DOOR3").length === 2 && !s1.some(x => x.L === "A-GRID") && !s1.some(x => x.L === "A-FURN"),
    "a window (left→right) takes what is wholly inside: both wall outlines and both doors — not the grid line through it, not A-FURN (off) (" + s1.length + " objects)");
  await drag([175, 77], [165, 67]);   // right → left: crossing, over the grid line only
  s1 = await sel();
  ok(s1.length === 1 && s1[0].t === "LINE" && s1[0].L === "A-GRID", "a crossing (right→left) takes what it touches: the grid line");
  await drag([165, 67], [175, 77]);
  ok((await sel()).length === 0, "the same box as a window takes nothing (the line is not inside it)");
  await clickD(30, 18);
  await T(() => zdTakeoff.cadSelAct("similar")); s1 = await sel();
  ok(s1.length === 2 && s1.every(x => x.n === "DOOR3"), "Select similar: both DOOR3 blocks");
  await clickD(100, 144, ["Shift"]);
  const gotS = await T(() => { const Z = zdTakeoff; Z.S.cond = null; return Z.cadSelAct("take"); });
  const tk = await T(n0 => { const Z = zdTakeoff, its = Z.P.proj.items.slice(n0); return its.map(i => ({c: Z.P.proj.conds.find(c => c.id === i.cond).name, type: Z.P.proj.conds.find(c => c.id === i.cond).type, pts: i.pts.length, ai: !!i.ai})); }, n0);
  ok(gotS && gotS.area === 1 && gotS.count === 2 && tk.some(x => x.c === "A-WALL" && x.type === "area") && tk.some(x => x.c === "DOOR3" && x.type === "count" && x.pts === 2) && tk.every(x => x.ai),
    "Take off: the outline as an area in A-WALL, the doors as 2 counts in DOOR3 — marked AI");
  const sq = await T(() => { const Z = zdTakeoff, c = Z.P.proj.conds.find(c => c.name === "A-WALL" && c.type === "area"), k = Z.P.proj.scales[Z.S.key].ptPerFt; return Z.P.proj.items.filter(i => i.cond === c.id).reduce((a, i) => a + Z.rowsOf(i, k).reduce((b, r) => b + r.qty, 0), 0); });
  ok(near(sq, 120, 0.01), "…and the area measures 120.00 Sft on the sheet (" + sq.toFixed(3) + ")");
  await page.keyboard.press("Escape"); await wait(80);
  ok((await sel()).length === 0 && await T(() => zdTakeoff.S.tool === "cadsel"), "Esc clears the selection (the tool stays)");

  console.log("a part of a block (clicked again) and a pattern hatch");
  /* as AutoCAD, a click picks a block whole; clicked again, the object inside it under the cursor — DOOR3's 3'-0" leaf, its
     layer-0 line on the door's layer A-DOOR. Once inside, a click on the swing picks the arc; "Select its block" goes back up */
  const one = async () => { const s = await sel(); return s.length === 1 ? s[0] : null; };
  await clickD(30, 18); let p1 = await one();
  ok(p1 && p1.t === "INSERT" && p1.n === "DOOR3", "a click on the door's leaf picks block DOOR3 whole, as AutoCAD");
  await clickD(30, 18); p1 = await one();
  ok(p1 && p1.t === "LINE" && p1.L === "A-DOOR" && near(p1.len, 3, 1e-6) && /Inside block DOOR3/.test(await page.textContent("#props")), "clicked again: the leaf itself — a LINE of 3.000 ft on A-DOOR, inside block DOOR3");
  await clickD(30 + 36 * Math.SQRT1_2, 36 * Math.SQRT1_2); p1 = await one();
  ok(p1 && p1.t === "ARC" && near(p1.len, Math.PI / 2 * 3, 1e-6), "a click on the swing then picks the arc in the same block (" + (p1 && p1.len.toFixed(3)) + " ft)");
  const tkA = await T(() => { zdTakeoff.S.cond = null; return zdTakeoff.cadSelAct("take"); });
  ok(tkA && tkA.line === 1 && !tkA.count, "Take off: the arc alone, as a run (not the door)");
  await T(() => zdTakeoff.undoAny()); await wait(100);
  await page.click('#props [data-cact="up"]'); await wait(80); p1 = await one();
  ok(p1 && p1.t === "INSERT" && p1.n === "DOOR3", "Select its block: back to DOOR3");
  await page.keyboard.press("Escape"); await wait(80);
  /* the ANSI31 hatch (5'-0" square) is drawn as its pattern: a click between its lines, inside its outline, picks it as a solid one */
  const gap = await T(async () => { const Z = zdTakeoff, C = await Z.cadMod(), pg = Z.cadPage(), m = Z.cadMeta(Z.S.fileId).map, k = 72 * m.uIn / m.den, P = (X, Y) => [m.ox + (X - m.x0) * k, m.oy + (m.y1 - Y) * k];
    const sd = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
    const S = []; for (let i = 0; i < pg.n; i++) if (pg.pf[i] === 1) C.primPaths(pg, i).forEach(Q => S.push(Q)); let best = null;
    for (let X = 290; X <= 330; X += 0.25) for (let Y = 170; Y <= 210; Y += 0.25) { const p = P(X, Y); let d = Infinity; S.forEach(Q => { for (let j = 1; j < Q.length; j++) d = Math.min(d, sd(p, Q[j - 1], Q[j])); }); if (!best || d > best.d) best = {X, Y, d, p}; }
    const st = document.getElementById("stage"); Z.S.view.s = 20 / best.d; Z.S.view.tx = st.clientWidth / 2 - best.p[0] * Z.S.view.s; Z.S.view.ty = st.clientHeight / 2 - best.p[1] * Z.S.view.s; Z.applyView(); return {X: best.X, Y: best.Y, px: 20}; });
  await wait(300); await clickD(gap.X, gap.Y); p1 = await one();
  ok(p1 && p1.t === "HATCH" && p1.n === "ANSI31" && near(p1.area, 25, 1e-6), "a click inside the ANSI31 hatch, " + gap.px + " px from its pattern lines, picks the hatch: 25.00 Sft");
  await page.keyboard.press("Escape"); await page.click("#bFit"); await wait(300);
  await page.keyboard.press("Control+a"); await wait(80);
  const nAll = (await sel()).length;
  ok(nAll > 10 && !(await sel()).some(x => x.L === "A-FURN" || x.L === "A-FROZEN"), "Ctrl+A selects every object on layers that are on (" + nAll + ")");
  const qs = T(() => zdTakeoff.cadQuickSelect()); await page.waitForSelector("#qsT"); await page.selectOption("#qsT", "LINE"); await page.selectOption("#qsL", "A-WALL"); await page.fill("#qsL0", "19"); await page.click("#dlgOk"); await qs; await wait(80);
  s1 = await sel();
  ok(s1.length === 1 && s1[0].t === "LINE" && near(s1[0].len, 20, 1e-6), "Quick select (type LINE, layer A-WALL, length ≥ 19 ft): the 20'-0\" line");
  await clickD(170, 72);
  await T(() => zdTakeoff.cadSelAct("layoff")); await wait(200);
  ok(await T(() => ((zdTakeoff.P.proj.layersOff || {})[zdTakeoff.S.fileId] || []).includes("A-GRID")) && (await sel()).length === 0, "Layer off (LAYOFF) switches the grid line's layer off");
  await clickD(170, 72);
  ok((await sel()).length === 0, "an object on a layer that is off cannot be picked");
  await T(() => zdTakeoff.cadLayersOnOff(["A-GRID"], true)); await wait(200);
  ok(!(await T(() => ((zdTakeoff.P.proj.layersOff || {})[zdTakeoff.S.fileId] || []).includes("A-GRID"))), "…and back on");
  await clickD(170, 72);
  const cAny = await T(() => zdTakeoff.cadSelAct("count"));
  ok(cAny && cAny.count === 1, "Count them: any object (here a line) counted at its middle");
  await page.keyboard.press("v"); await wait(80);
  ok(await T(() => zdTakeoff.S.tool === "select" && !zdTakeoff.S.cadSel), "another tool (V) leaves the selection");
  await T(n0 => { const Z = zdTakeoff; for (let i = 0; i < 5 && Z.P.proj.items.length > n0 && Z.S.undo.length; i++) Z.undoAny(); }, n0); await wait(200);   // the takeoff as it was for the tests below

  console.log("plot (Ctrl+P)");
  await page.keyboard.press("Control+p"); await wait(500);
  ok(await page.isVisible("#plPaper") && await page.isVisible("#plPrev"), "Ctrl+P opens the plot dialog with a preview (not the browser's print)");
  ok((await T(() => document.getElementById("plTw") && document.getElementById("plTw").value)) === "thin", "the plot dialog chooses the takeoff's line weight on paper — Thin by default");
  await page.click("#dlgCancel"); await wait(200);
  const tw = await T(() => { const Z = zdTakeoff, S = Z.S, P = Z.P.proj, it = P.items.find(i => i.file === S.fileId && i.page === S.pageNo && i.kind === "shape" && ["area", "linear"].includes((P.conds.find(c => c.id === i.cond) || {}).type));
    if (!it) return null; const c = P.conds.find(x => x.id === it.cond), sw = +c.sw || (c.type === "area" ? 1.6 : 3), cs = 22, W = Math.ceil(S.base.width * cs), H = Math.ceil(S.base.height * cs);
    const widths = svg => [...svg.matchAll(/<(?:polygon|polyline)[^>]*fill="none"[^>]*stroke-width="([\d.]+)"/g)].map(m => +m[1]);
    const fs = svg => [...svg.matchAll(/font-size="([\d.]+)"/g)].map(m => +m[1]);
    const old = Z.pageOverlaySvg(S.fileId, S.pageNo, cs, W, H, {legend: "none", stamp: false}), thin = Z.pageOverlaySvg(S.fileId, S.pageNo, cs, W, H, {legend: "none", stamp: false, z: 2.0, wz: 0.5});
    return {sw, old: Math.max(...widths(old)), thin: Math.max(...widths(thin)), fsThin: Math.max(0, ...fs(thin)), fsOld: Math.max(0, ...fs(old))}; });
  ok(tw && Math.abs(tw.thin - Math.max(0.5, tw.sw * 2.0 * 0.5)) < 0.02 && tw.thin < tw.old / 5, "plotted takeoff lines take the paper weight, not the zoom: " + JSON.stringify(tw));
  ok(tw && tw.fsThin > 0 && tw.fsThin < tw.fsOld, "…and labels a readable paper size instead of the zoomed-in one (" + (tw && tw.fsThin) + " vs " + (tw && tw.fsOld) + " px)");
  const lay = await T(() => { const Z = zdTakeoff, m = Z.cadMeta(Z.S.fileId).map, k = 72 * m.uIn / m.den, w = [m.ox + (0 - m.x0) * k, m.oy + (m.y1 - 144) * k, m.ox + (120 - m.x0) * k, m.oy + (m.y1 - 0) * k];
    const L = Z.plotLayout({paper: "A3", orient: "auto", scale: "48", center: true, stamp: true}, w); return {s: L.s, pw: L.pw, ph: L.ph, sc: L.scTxt, land: L.land}; });
  ok(near(lay.pw, 180, 0.01) && near(lay.ph, 216, 0.01) && /1\/4/.test(lay.sc), "the room plotted at 1/4\" = 1'-0\": 2.5\" × 3\" on the paper (" + lay.pw.toFixed(2) + " × " + lay.ph.toFixed(2) + " pt)");
  const pdf1 = await T(async () => Array.from(await zdTakeoff.plotPdf({area: "extents", paper: "A3", orient: "auto", scale: "fit", style: "mono", lw: true, tk: true, tlw: "fine", legend: true, stamp: true, center: true, np: true})));
  ok((await T(async () => (await zdTakeoff.plotPdf({area: "extents", paper: "A3", orient: "auto", scale: "fit", style: "color", lw: true, tk: true, tlw: "screen", legend: false, stamp: false, center: true, np: true})).length)) > 3000, "the old wide takeoff lines are still there to choose (As on screen)");
  const pd1 = await PL.PDFDocument.load(Uint8Array.from(pdf1)); const sz = pd1.getPage(0).getSize();
  ok(pd1.getPageCount() === 1 && near(sz.width, 1190.55, 0.5) && near(sz.height, 841.89, 0.5), "plot PDF: one A3 landscape page (" + sz.width.toFixed(1) + " × " + sz.height.toFixed(1) + ")");
  const raw = Buffer.from(Uint8Array.from(pdf1)).toString("latin1");
  ok(raw.length > 3000, "…a vector plot (" + raw.length + " bytes)");

  console.log("export keeps layers off");
  const exp = await T(async () => { const L = window.PDFLib || await new Promise(r => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js"; s.onload = () => r(window.PDFLib); document.head.appendChild(s); });
    const Z = zdTakeoff, rec = await new Promise((ok2, bad) => { const q = indexedDB.open("zdTakeoff"); q.onsuccess = () => { const t = q.result.transaction("pdfs").objectStore("pdfs").get(Z.S.fileId); t.onsuccess = () => ok2(t.result); t.onerror = bad; }; q.onerror = bad; });
    const src = await L.PDFDocument.load(rec.data.slice(0)), out = await L.PDFDocument.create(), [cp] = await out.copyPages(src, [0]); out.addPage(cp); Z.ocFix(L, out, [Z.S.fileId]);
    const oc = out.catalog.lookup(L.PDFName.of("OCProperties")), D = oc && oc.lookup(L.PDFName.of("D")), off = D ? D.lookup(L.PDFName.of("OFF")) : null;
    return off ? off.asArray().map(r => out.context.lookup(r).lookup(L.PDFName.of("Name")).decodeText()) : null; });
  ok(exp && exp.includes("A-FURN") && exp.includes("A-FROZEN") && !exp.includes("A-WALL"), "an exported page keeps A-FURN and A-FROZEN off (" + (exp || []).join(", ") + ")");

  console.log("DWG 2000 and DXF (mm)");
  await add("zd_test_2000.dwg");
  ok(await T(() => { const f = zdTakeoff.P.proj.files.find(x => x.name === "zd_test_2000.dwg"); return f && f.cad && f.cad.den === 16 && f.cad.ver === "AC1015"; }), "an AutoCAD 2000 DWG reads the same (1:16)");
  await add("zd_test2_2018.dxf");
  const m2 = await T(() => { const Z = zdTakeoff, f = Z.P.proj.files.find(x => x.name === "zd_test2_2018.dxf"), sc = Z.S.cadSc[f.id], Q = Z.S.cadSc[f.id].pages[0]; return {cad: f.cad, ents: Q.ents.length, tS: Q.tS}; });
  ok(m2.cad.fmt === "DXF" && m2.cad.units === 4 && m2.cad.den === 100 && near(m2.cad.ptPerFt, 8.64), "a DXF in millimetres: 1:100, 8.64 pt per ft");
  ok(m2.tS.includes("C7") && m2.tS.includes("C9") && m2.tS.includes("THIRD Ø50 ° ±5"), "attributes and MTEXT (with %%c %%d %%p) read");
  const eq = await T(() => { const Z = zdTakeoff, f = Z.P.proj.files.find(x => x.name === "zd_test2_2018.dxf"), sc = Z.S.cadSc[f.id], li = sc.layers.findIndex(l => l.name === "A-EQPM");
    const r = sc.pages[0].ents.filter(e => e.L === li); return {area: r.reduce((a, e) => a + (e.cl ? e.area || 0 : 0), 0), len: r.reduce((a, e) => a + (!e.cl ? e.len || 0 : 0), 0)}; });
  ok(near(eq.area, 81.491, 0.002), "the bulged heavy polyline: 3000 × 2000 mm + a 1000 mm half circle = " + eq.area.toFixed(3) + " Sft");
  ok(near(eq.len, 16.404, 0.002), "the wide polyline: 5000 mm = " + eq.len.toFixed(3) + " ft");
  await add("zd_test2_2018.dwg");
  const same = await T(() => { const Z = zdTakeoff, a = Z.P.proj.files.find(x => x.name === "zd_test2_2018.dwg"), b = Z.P.proj.files.find(x => x.name === "zd_test2_2018.dxf"), qa = Z.S.cadSc[a.id].pages[0].ents, qb = Z.S.cadSc[b.id].pages[0].ents, s = (q, L) => q.reduce((t, e) => t + (e.area || 0), 0);
    return [s(qa), s(qb)]; });
  ok(near(same[0], same[1], 0.01), "the same drawing as DWG and as DXF gives the same areas (" + same.map(v => v.toFixed(2)).join(" = ") + " Sft)");

  console.log("kept in this browser");
  await page.reload({waitUntil: "load"}); await page.waitForFunction(() => window.zdTakeoff && zdTakeoff.P.proj && zdTakeoff.S.page, null, {timeout: 30000}); await wait(800);
  const back = await T(async () => { const Z = zdTakeoff, f = Z.P.proj.files.find(x => x.name === "zd_test_2018.dwg"); await Z.gotoPage(f.id, 1); return {cad: !!Z.cadPage(), on: Z.cadOn(), dark: document.getElementById("stage").classList.contains("dark")}; });
  ok(back.cad && back.on && back.dark, "after a reload the drawing opens from its stored scene (fast screen, black)");
  const reread = await T(async () => { const Z = zdTakeoff, f = Z.P.proj.files.find(x => x.name === "zd_test_2018.dwg"), m0 = JSON.stringify(Z.cadMeta(f.id).map);
    const db = await new Promise(r => { const q = indexedDB.open("zdTakeoff"); q.onsuccess = () => r(q.result); });
    const rec = await new Promise(r => { const t = db.transaction("pdfs").objectStore("pdfs").get(f.id); t.onsuccess = () => r(t.result); });
    rec.scene.ver = 0; rec.data = new Uint8Array([37, 80, 68, 70]).buffer; await new Promise(r => { const t = db.transaction("pdfs", "readwrite").objectStore("pdfs").put(rec, f.id); t.onsuccess = r; });
    delete Z.S.cadSc[f.id]; const sc = await Z.cadLoad(f.id);
    const rec2 = await new Promise(r => { const t = db.transaction("pdfs").objectStore("pdfs").get(f.id); t.onsuccess = () => r(t.result); });
    return {same: JSON.stringify(sc.pages[0].map) === m0, n: sc.pages[0].n, ver: sc.ver, pdf: rec2.data.byteLength, stored: rec2.scene.ver}; });
  ok(reread.same && reread.n > 20 && reread.ver >= 2 && reread.stored === reread.ver, "a scene from an older reader is read again from the DWG onto exactly the same page, and kept (version " + reread.ver + ")");
  ok(reread.pdf > 1000, "its PDF is written again with it — exports show the drawing as the screen does (" + reread.pdf + " bytes)");

  console.log("Project + PDFs");
  const bnd = await T(async () => { const Z = zdTakeoff, rec = await new Promise(r => { const q = indexedDB.open("zdTakeoff"); q.onsuccess = () => { const t = q.result.transaction("pdfs").objectStore("pdfs").get(Z.P.proj.files[0].id); t.onsuccess = () => r(t.result); }; });
    return {src: !!rec.src && rec.src.byteLength, pdf: rec.data.byteLength}; });
  ok(bnd.src === fs.statSync(path.join(FIX, "zd_test_2018.dwg")).size, "the DWG itself is kept with its PDF (" + bnd.src + " bytes)");
  const [dl] = await Promise.all([page.waitForEvent("download", {timeout: 30000}), T(() => zdTakeoff.P.proj && document.getElementById("bExport").click()).then(async () => { await wait(300); await page.click("#exBnd"); })]);
  const bf = path.join(os.tmpdir(), "tk_cad_" + dl.suggestedFilename()); await dl.saveAs(bf);
  const B = fs.readFileSync(bf), ML = "ZDTAKEOFF-BUNDLE-1\n".length, hl = B.readUInt32BE(ML), H = JSON.parse(B.slice(ML + 4, ML + 4 + hl).toString("utf8"));
  ok(H.pdfs.filter(p => p.srcSize > 0).length === 4, "Project + PDFs carries the 4 drawings' DWG / DXF files too");

  console.log("a door / window schedule: MTEXT cells, a capitals-only font");
  /* as AutoCAD draws a schedule: each cell an MTEXT, attachment bottom right, the box as wide as the cell, \pxqc; centring the
     word in it (SILL's box narrower than the word); the style's font Technic, which has capitals only — AutoCAD shows
     "lintle level" as LINTLE LEVEL. A scene read before boxes were centred is read again (CAD_VER 2) */
  const BS = String.fromCharCode(92), mt = (x, y, w, st, t) => ["0", "MTEXT", "8", "0", "10", x, "20", y, "30", "0", "40", "10", "41", w, "71", "9", "7", st, "1", t];
  const sty = (n, f) => ["0", "STYLE", "2", n, "70", "0", "40", "0", "41", "1", "50", "0", "71", "0", "42", "0.2", "3", f, "4", ""];
  const dxfSch = ["0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1015", "9", "$INSUNITS", "70", "1", "0", "ENDSEC",
    "0", "SECTION", "2", "TABLES", "0", "TABLE", "2", "STYLE", "70", "2", ...sty("Technic", "technic_.ttf"), ...sty("Standard", "arial.ttf"), "0", "ENDTAB", "0", "ENDSEC",
    "0", "SECTION", "2", "ENTITIES", "0", "LINE", "8", "0", "10", "0", "20", "0", "30", "0", "11", "600", "21", "0", "31", "0", "0", "LINE", "8", "0", "10", "0", "20", "200", "30", "0", "11", "600", "21", "200", "31", "0",
    ...mt("290", "100", "190", "Technic", BS + "pxqc;SIZE"), ...mt("318", "100", "16.76", "Technic", BS + "pxqc;SILL"), ...mt("500", "100", "190", "Technic", BS + "pxqc;lintle level"), ...mt("500", "150", "190", "Standard", BS + "pxqc;lintle level"),
    "0", "ENDSEC", "0", "EOF", ""].join("\n");
  await page.setInputFiles("#fileIn", {name: "zd_schedule.dxf", mimeType: "application/dxf", buffer: Buffer.from(dxfSch, "utf8")});
  await page.waitForFunction(() => { const Z = zdTakeoff, F = Z.P.proj.files.find(x => x.name === "zd_schedule.dxf"); return F && Z.S.fileId === F.id && Z.S.cadSc && Z.S.cadSc[F.id]; }, null, {timeout: 60000}); await wait(300);
  const sch = await T(() => { const Z = zdTakeoff, F = Z.P.proj.files.find(x => x.name === "zd_schedule.dxf"), pg = Z.S.cadSc[F.id].pages[0], m = pg.map, k = 72 * m.uIn / m.den, X = x => m.ox + (x - m.x0) * k, out = [];
    for (let i = 0; i < pg.tn; i++) { const M = pg.tM, j = 6 * i, w = Math.hypot(M[j], M[j + 1]) * pg.tW[i]; out.push({s: pg.tS[i], off: +(M[j + 4] + w / 2 - X(pg.tS[i] === "SIZE" ? 195 : pg.tS[i] === "SILL" ? 318 - 16.76 / 2 : 405)).toFixed(3), em: Math.hypot(M[j + 2], M[j + 3])}); }
    return out; });
  ok(sch.length === 4 && sch.every(t => Math.abs(t.off) < 0.01), "each word centred in its cell (MTEXT box, attachment bottom right, \\pxqc;) — SILL too, wider than its box → " + JSON.stringify(sch));
  ok(sch.some(t => t.s === "LINTLE LEVEL") && sch.some(t => t.s === "lintle level") && sch.some(t => t.s === "SIZE"), "text in Technic (capitals only) shown in capitals as AutoCAD draws it: LINTLE LEVEL; the same text in Arial stays lintle level");
  { const em = t => sch.find(x => x.s === t).em; ok(near(em("LINTLE LEVEL") / em("SIZE"), 0.76, 0.002) && near(em("lintle level"), em("SIZE"), 1e-9), "its small letters as small capitals, 0.76 of a capital's height (" + (em("LINTLE LEVEL") / em("SIZE")).toFixed(3) + ")"); }
  const fb = await T(async () => { const Z = zdTakeoff, f = Z.P.proj.files.find(x => x.name === "zd_test_2018.dwg");
    const db = await new Promise(r => { const q = indexedDB.open("zdTakeoff"); q.onsuccess = () => r(q.result); });
    const get = () => new Promise(r => { const t = db.transaction("pdfs").objectStore("pdfs").get(f.id); t.onsuccess = () => r(t.result); }), put = rec => new Promise(r => { const t = db.transaction("pdfs", "readwrite").objectStore("pdfs").put(rec, f.id); t.onsuccess = r; });
    const rec = await get(), src = rec.src; rec.scene.ver = 0; rec.src = new TextEncoder().encode("AC1032 not a drawing").buffer; await put(rec);
    delete Z.S.cadSc[f.id]; const sc = await Z.cadLoad(f.id), msg = document.getElementById("toast").textContent;
    rec.src = src; await put(rec); return {n: sc && sc.pages[0].n, msg}; });
  ok(fb.n > 20 && /first read/.test(fb.msg), "a drawing that cannot be read again keeps the scene it was first read into (its objects and snaps), not just its PDF → " + JSON.stringify(fb));

  console.log("a multileader with an overall scale");
  /* made by AutoCAD from make_zd_mleader.lsp: text height 0.8 at scale 8, which AutoCAD draws 6.4" high — as high as the MTEXT
     "REFERENCE 6.4" beside it. The height comes already scaled (scaled again it was 51.2"); in a DXF it is CONTEXT_DATA's 41,
     which dxf-json reads the MTEXT box height (44) over */
  for (const f of ["zd_mleader_2018.dwg", "zd_mleader_2018.dxf"]) {
    await add(f);
    const ml = await T(n => { const Z = zdTakeoff, F = Z.P.proj.files.find(x => x.name === n), pg = Z.S.cadSc[F.id].pages[0], m = pg.map, k = 72 * m.uIn / m.den, o = {};
      for (let i = 0; i < pg.tn; i++) o[pg.tS[i]] = Math.hypot(pg.tM[6 * i + 2], pg.tM[6 * i + 3]) / 1.3966 / k; return o; }, f);   // (Arial's em is 1.3966 text heights in AutoCAD)
    ok(near(ml["SLAB OPENING"], 6.4, 0.01) && near(ml["REFERENCE 6.4"], 6.4, 0.01), f.slice(-3).toUpperCase() + ": the multileader's text 6.4\" high as AutoCAD draws it, as high as the MTEXT beside it → " + JSON.stringify(ml));
  }

  console.log("text in its own font, a leader's own arrowhead");
  /* made by AutoCAD from make_zd_text.lsp. TEXT 10 high: Times New Roman "HHHHHHHHHH" 106.6 wide (AutoCAD's own advances, drawn in
     Times); ROMANS.SHX "20'-6" WIDE RAMP" and Swiss 721 Condensed "HHHHHHHHHH" within their side bearings of AutoCAD's ink (143.8,
     76.1); an MTEXT boxed as wide as its ink stays on one line, as AutoCAD keeps it; a leader's own DIMASZ 42 / _OPEN overrides
     (ACAD DSTYLE xdata) give it a 42" open arrowhead, 14" across */
  for (const f of ["zd_text_2018.dwg", "zd_text_2018.dxf"]) {
    await add(f);
    const tx = await T(n => { const Z = zdTakeoff, F = Z.P.proj.files.find(x => x.name === n), pg = Z.S.cadSc[F.id].pages[0], k = pg.k, o = [];
      for (let i = 0; i < pg.tn; i++) o.push({s: pg.tS[i], f: pg.tF[i], w: +(Math.hypot(pg.tM[6 * i], pg.tM[6 * i + 1]) * pg.tW[i] / k).toFixed(3)});
      const li = pg.ents.findIndex(r => r.t === "LEADER"); let y0 = Infinity, y1 = -Infinity; for (let i = 0; i < pg.n; i++) if (pg.ent[i] === li) { y0 = Math.min(y0, pg.bb[4 * i + 1]); y1 = Math.max(y1, pg.bb[4 * i + 3]); }
      return {o, arrow: (y1 - y0) / k}; }, f);
    const g = (s, fc) => tx.o.find(t => t.s === s && t.f === fc), F = f.slice(-3).toUpperCase(), tnr = g("HHHHHHHHHH", 4), rms = g("20'-6\" WIDE RAMP", 0), swc = g("HHHHHHHHHH", 0), box = g("20'-6\" WIDE RAMP", 4);
    ok(tnr && near(tnr.w, 106.6, 0.05), F + ": Times New Roman drawn in Times, AutoCAD's width (106.6) → " + JSON.stringify(tnr));
    ok(rms && Math.abs(rms.w / 143.81 - 1) < 0.03 && swc && Math.abs(swc.w / 76.14 - 1) < 0.03, F + ": ROMANS and Swiss 721 Condensed as wide as AutoCAD draws them → " + JSON.stringify([rms, swc]));
    ok(!!box, F + ": the MTEXT boxed as wide as its ink stays on one line → " + JSON.stringify(tx.o.filter(t => t.f === 4)));
    ok(near(tx.arrow, 14, 0.1), F + ": the leader's own 42\" open arrowhead (_OPEN, 14\" across) → " + tx.arrow.toFixed(2));
  }

  console.log("the second DWG reader (ACadSharp — the drawings LibreDWG reads wrong)");
  const fx = n => fs.readFileSync(path.join(FIX, n)).toString("base64");
  /* in the takeoff's own worker, a DWG sent straight to the second reader: the worker asks the page, which reads it in a frame of its
     own (removed after) — laid out as the first reader's read of the same drawing */
  const two = await T(async b64 => { const u8 = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), Z = zdTakeoff;
    const st = sc => { const p = sc.pages[0]; return {n: p.n, tn: p.tn, ents: sc.stats.ents, prims: sc.stats.prims, texts: sc.stats.texts, rdr: sc.rdr, units: sc.unitName, den: p.den}; };
    const a = await Z.cadWorker(u8.buffer.slice(0), "zd_test_2018.dwg", null, ""), b = await Z.cadWorker(u8.buffer.slice(0), "zd_test_2018.dwg", null, "acadsharp");
    return {a: st(a.scene), b: st(b.scene), frames: document.querySelectorAll("iframe[sandbox]").length}; }, fx("zd_test_2018.dwg"));
  ok(two.b.rdr === "ACadSharp" && !two.a.rdr, "the worker hands the DWG to the second reader through the page and gets the drawing back → " + JSON.stringify(two.b));
  ok(["ents", "prims", "texts", "units", "den", "n", "tn"].every(k => two.a[k] === two.b[k]), "it reads the test drawing as LibreDWG does (objects, primitives, texts, units, scale) → " + JSON.stringify(two.a));
  ok(two.frames === 0, "the reader's frame is gone once the drawing is handed over");
  /* a DWG LibreDWG reads wrong — a stand-in for it whose every object comes out empty, as the JADE plans did (680,851 of them) — is
     read again by the second reader, whole; a 0-byte file is said to be empty */
  const rd2 = await T(async b64 => { const C = await import("./cad.js?v=zd-reader2-test"), u8 = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), steps = [];
    C.cadUse({dwg: {Dwg_Error: {}, LibreDwg: {create: async () => ({wasmInstance: {FS: {writeFile(){}, unlink(){}}, dwg_read_file: () => ({data: 1, error: 0})}, dwg_free(){},
      convertEx: () => ({database: {header: {}, tables: {}, entities: Array.from({length: 400}, () => ({type: "LINE", handle: "0"}))}, stats: {}})})}}});
    const md = await C.cadRead(u8, "zd_text_2018.dwg", {say: s => steps.push(s)});
    let empty = ""; try { await C.cadRead(new Uint8Array(0), "x.dwg"); } catch (e) { empty = e.message; }
    return {rdr: md.rdr, fmt: md.fmt, ents: md.ents.length, texts: md.ents.filter(e => /TEXT/.test(e.t)).length, steps: steps.join(" "), empty}; }, fx("zd_text_2018.dwg"));
  ok(rd2.rdr === "ACadSharp" && rd2.fmt === "DWG" && rd2.ents > 0 && rd2.texts > 0 && /read2/.test(rd2.steps), "a DWG LibreDWG reads wrong is read again by the second reader, whole → " + JSON.stringify(rd2));
  ok(/empty \(0 bytes\)/.test(rd2.empty), "a 0-byte file is said to be empty: " + rd2.empty);
  /* what ACadSharp writes where AutoCAD does not (an ELLIPSE's 39, a DIMENSION's 12 / 41 / 74 / 75) made dxf-json drop what followed:
     the JADE plans' 2,392 ellipse arcs came out full circles, their dimensions without a length. Both readers, the same ellipse and
     the same measured dimension */
  const ed = await T(async b64 => { const C = await import("./cad.js?v=zd-reader2-geom"), u8 = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const pick = md => { const e = md.ents.find(x => x.t === "ELLIPSE"), d = md.ents.find(x => x.t === "DIMENSION"); return {e: e && [e.c, e.m, e.k, e.a0, e.a1].flat(), mv: d && d.mv}; };
    return {lib: pick(await C.cadRead(u8.slice(), "zd_test_2018.dwg")), net: pick(await C.cadRead(u8.slice(), "zd_test_2018.dwg", {reader: "acadsharp"}))}; }, fx("zd_test_2018.dwg"));
  ok(ed.lib.e && ed.net.e && ed.lib.e.every((v, i) => near(v, ed.net.e[i], 1e-6)), "the second reader's ellipse is LibreDWG's — centre, axis, ratio, start and end, not a full circle → " + JSON.stringify(ed));
  ok(ed.lib.mv > 0 && near(ed.net.mv, ed.lib.mv, 1e-6), "and its dimension measures as LibreDWG's (" + ed.net.mv + ")");

  console.log("what the readers used to lose: arc length dimensions, tables, raster images, OLE objects, traces, regions, PDF underlays");
  /* made by AutoCAD from make_zd_lost.lsp: an arc length dimension (DIMARC, 157.08") — LibreDWG's converter dropped it without a
     word (53 in the Grande Palladium drawing, 59 in the JADE plans) and the second reader's was skipped: both draw it from its
     block; a 10" square block inserted as an array (MINSERT: 2 rows 20" apart, 3 columns 30" apart, at 400,0) — LibreDWG dropped
     those too (20 in the NSIT sections): six squares */
  const lost = rd => T(async ([b64, rd]) => { const u8 = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), r = await zdTakeoff.cadWorker(u8.buffer, "zd_lost_2018.dwg", null, rd), pg = r.scene.pages[0], m = pg.map, k = 72 * m.uIn / m.den;
    const di = pg.ents.findIndex(e => e.t === "DIMENSION"), ii = pg.ents.findIndex(e => e.t === "INSERT"); let np = 0; const sq = [];
    for (let i = 0; i < pg.n; i++) { if (di >= 0 && pg.ent[i] === di) np++; if (ii >= 0 && pg.ent[i] === ii) sq.push([Math.round(m.x0 + (pg.bb[4 * i] - m.ox) / k), Math.round(m.y1 - (pg.bb[4 * i + 3] - m.oy) / k)]); }
    return {rdr: r.scene.rdr, ents: r.scene.stats.ents, dims: pg.ents.filter(e => e.t === "DIMENSION").length, np, txt: pg.tS.filter(s => /157\.0/.test(s)), sq: sq.sort((a, b) => a[1] - b[1] || a[0] - b[0]), skipped: r.scene.stats.skipped}; }, [fx("zd_lost_2018.dwg"), rd]);
  const ad1 = await lost(""), ad2 = await lost("acadsharp"), SQ = JSON.stringify([[400, 0], [430, 0], [460, 0], [400, 20], [430, 20], [460, 20]]);
  ok(!ad1.rdr && ad1.ents === 3 && ad1.dims === 1 && ad1.np >= 5 && ad1.txt.length === 1, "LibreDWG: the arc length dimension is read and drawn from its block — its lines and its 157.08 text → " + JSON.stringify(ad1));
  ok(JSON.stringify(ad1.sq) === SQ, "LibreDWG: the block inserted as an array (MINSERT), 2 rows x 3 columns: six squares where AutoCAD draws them → " + JSON.stringify(ad1.sq));
  ok(ad2.rdr === "ACadSharp" && ad2.dims === 1 && ad2.np >= 5 && ad2.txt.length === 1 && JSON.stringify(ad2.sq) === SQ && !Object.keys(ad2.skipped).length, "the second reader: the same arc length dimension, drawn, not skipped, and the same six squares → " + JSON.stringify(ad2));
  /* make_zd_table.lsp: a 2 x 2 table saved by AutoCAD 2018 at 300,0 (2 1/2" cells). LibreDWG reads its grid but not where it sits,
     and ACadSharp's DXF writer leaves tables out: the drawing is read by the second reader, which hands the table over as an insert
     of its own *T block — its grid drawn at 300..305 */
  const tb = await T(async b64 => { const u8 = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), r = await zdTakeoff.cadWorker(u8.buffer, "zd_table_2018.dwg", null, ""), pg = r.scene.pages[0], m = pg.map, k = 72 * m.uIn / m.den, X = x => m.ox + (x - m.x0) * k;
    let grid = 0; for (let i = 0; i < pg.n; i++) if (pg.bb[4 * i] >= X(299.9) && pg.bb[4 * i + 2] <= X(305.1)) grid++;
    return {rdr: r.scene.rdr, grid, skipped: r.scene.stats.skipped}; }, fx("zd_table_2018.dwg"));
  ok(tb.rdr === "ACadSharp" && tb.grid >= 6 && !tb.skipped.ACAD_TABLE, "a table saved by AutoCAD 2018 is read by the second reader, which places it: its grid drawn where AutoCAD has it → " + JSON.stringify(tb));
  const tl = await T(async b64 => { const C = await import("./cad.js?v=zd-table-lib"), u8 = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const md = await C.cadRead(u8, "zd_table_2018.dwg", {net: () => Promise.reject(new Error("no second reader here"))}), sc = C.cadScene(md);
    return {rdr: md.rdr || "", ents: sc.stats.ents, skipped: sc.stats.skipped}; }, fx("zd_table_2018.dwg"));
  ok(!tl.rdr && tl.ents === 2 && tl.skipped.ACAD_TABLE === 1, "…and when the second reader cannot, LibreDWG's read is kept and the table is said to be not shown, not lost without a word → " + JSON.stringify(tl));
  /* the first reader's worker is let go before the second reader takes its own memory (JADE Stair Details, 34 MB: the first reader's
     1.8 GB beside the second's 3 GB was more than the laptop had free): the page ends that worker and hands the second reader's DXF
     to a new one. In the new one the first read, gone with its worker, is read again only when it is kept */
  const hv = await T(async b64 => { const u8 = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), W0 = window.Worker; let made = 0, ended = 0;
    window.Worker = class extends W0 { constructor(...a){ super(...a); made++; } terminate(){ ended++; return super.terminate(); } };
    let r; try { r = await zdTakeoff.cadWorker(u8.buffer.slice(0), "zd_table_2018.dwg", null, ""); } finally { window.Worker = W0; }
    const C = await import("./cad.js?v=zd-handover"), net = () => C.cadNetFrame(u8.slice()), no = () => Promise.reject(new Error("no second reader here"));
    const more = await C.cadRead(u8.slice(), "zd_table_2018.dwg", {net, first: {n: 1e9, lost: 0, tabs: 0, e1: ""}});
    const back = await C.cadRead(u8.slice(), "zd_table_2018.dwg", {net: no, first: {n: 2, lost: 0, tabs: 1, e1: ""}});
    const kept = await C.cadRead(u8.slice(), "zd_table_2018.dwg", {net, first: {n: 1, lost: 0, tabs: 1, e1: ""}});
    let gone = ""; try { await C.cadRead(u8.slice(), "zd_table_2018.dwg", {net: no, first: {n: -1, lost: 0, tabs: 0, e1: "LibreDWG said no"}}); } catch (e) { gone = e.message; }
    return {rdr: r.scene.rdr, made, ended, more: more.rdr || "", back: back.rdr || "", kept: kept.rdr || "", gone}; }, fx("zd_table_2018.dwg"));
  ok(hv.rdr === "ACadSharp" && hv.made === 2 && hv.ended === 2, "the worker that read it first is let go before the second reader runs, and a new one takes its DXF → " + JSON.stringify(hv));
  ok(hv.more === "" && hv.back === "" && hv.kept === "ACadSharp", "in the new worker the first read is read again only when it is kept (the second read fewer objects, or failed) → " + JSON.stringify(hv));
  ok(/LibreDWG said no/.test(hv.gone) && /second DWG reader could not read it either/.test(hv.gone), "…and when neither reader can, both readers' errors are said → " + hv.gone);
  /* a raster image's picture is a file of its own, never in the DWG, and an OLE object (an Excel table pasted in) is not drawn: their
     frames are, as AutoCAD draws an image it cannot find — 4 x 2 pixels of 10" at 0,-100 (40" x 20"); the same image clipped to a
     triangle (pixel corners from the picture's top left) at 100,-100; an OLE frame 200,-60 to 260,-100 */
  const img = (h, x, clip) => ["0", "IMAGE", "5", h, "8", "0", "100", "AcDbEntity", "100", "AcDbRasterImage", "90", "0", "10", x, "20", "-100", "30", "0", "11", "10", "21", "0", "31", "0", "12", "0", "22", "10", "32", "0",
    "13", "4", "23", "2", "340", "0", "70", "7", "280", clip ? "1" : "0", "281", "50", "282", "50", "283", "0", ...(clip ? ["71", "2", "91", "3", "14", "-0.5", "24", "-0.5", "14", "3.5", "24", "-0.5", "14", "-0.5", "24", "1.5"] : ["71", "1", "91", "2", "14", "-0.5", "24", "-0.5", "14", "3.5", "24", "1.5"])];
  const dxfImg = ["0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1018", "9", "$INSUNITS", "70", "1", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES",
    "0", "LINE", "5", "A0", "8", "0", "10", "0", "20", "0", "30", "0", "11", "300", "21", "0", "31", "0", ...img("A1", "0", false), ...img("A2", "100", true),
    "0", "OLE2FRAME", "5", "A3", "8", "0", "100", "AcDbEntity", "100", "AcDbOle2Frame", "70", "2", "3", "Excel", "10", "200", "20", "-60", "30", "0", "11", "260", "21", "-100", "31", "0", "71", "2", "72", "0", "90", "0", "1", "OLE",
    "0", "ENDSEC", "0", "EOF", ""].join("\n");
  await page.setInputFiles("#fileIn", {name: "zd_images.dxf", mimeType: "application/dxf", buffer: Buffer.from(dxfImg, "utf8")});
  await page.waitForFunction(() => { const Z = zdTakeoff, F = Z.P.proj.files.find(x => x.name === "zd_images.dxf"); return F && Z.S.fileId === F.id && Z.S.cadSc && Z.S.cadSc[F.id]; }, null, {timeout: 60000}); await wait(300);
  const fr = await T(() => { const Z = zdTakeoff, F = Z.P.proj.files.find(x => x.name === "zd_images.dxf"), sc = Z.S.cadSc[F.id], pg = sc.pages[0], m = pg.map, k = 72 * m.uIn / m.den, out = {};
    for (let i = 0; i < pg.n; i++) { const r = pg.ents[pg.ent[i]]; if (!r || !/IMAGE|OLE2FRAME/.test(r.t)) continue; const P = [];
      for (let q = pg.q0[i]; q < pg.q0[i + 1]; q += 2) P.push([+(m.x0 + (pg.xy[q] - m.ox) / k).toFixed(2), +(m.y1 - (pg.xy[q + 1] - m.oy) / k).toFixed(2)]);
      out[r.hd || r.h] = P; }
    return {out, skipped: sc.stats.skipped}; });
  const eqP = (P, Q) => P && P.length === Q.length && P.every((p, i) => near(p[0], Q[i][0], 0.05) && near(p[1], Q[i][1], 0.05));
  ok(eqP(fr.out.A1, [[0, -80], [40, -80], [40, -100], [0, -100]]), "a raster image: its frame drawn, 40\" x 20\" at 0,-100 → " + JSON.stringify(fr.out.A1));
  ok(eqP(fr.out.A2, [[100, -80], [140, -80], [100, -100]]), "a clipped image: its clip outline (a triangle), pixel corners from the picture's top left → " + JSON.stringify(fr.out.A2));
  ok(eqP(fr.out.A3, [[200, -60], [260, -60], [260, -100], [200, -100]]), "an OLE object (an Excel table pasted in): its frame → " + JSON.stringify(fr.out.A3));
  ok(fr.skipped["IMAGE picture (frame shown)"] === 2 && fr.skipped["OLE2FRAME content (frame shown)"] === 1, "…and their contents said to be not shown → " + JSON.stringify(fr.skipped));
  /* make_zd_more.lsp: a TRACE (a filled band 100,0 to 140,20) and a REGION — neither reader had a case for a TRACE, and the first
     dropped a region (as a PDF underlay, a 3D surface…) without a word: the band is drawn as the SOLID it is, the region said to be
     not shown. The DXF reader passes over kinds it has no parser for — TRACE, PDFUNDERLAY: the same */
  const mo = rd => T(async ([b64, rd]) => { const u8 = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), r = await zdTakeoff.cadWorker(u8.buffer, "zd_more_2018.dwg", null, rd), pg = r.scene.pages[0], m = pg.map, k = 72 * m.uIn / m.den;
    const si = pg.ents.findIndex(e => e.t === "SOLID"), P = new Set();
    for (let i = 0; i < pg.n; i++) if (si >= 0 && pg.ent[i] === si) for (let q = pg.q0[i]; q < pg.q0[i + 1]; q += 2) P.add(Math.round(m.x0 + (pg.xy[q] - m.ox) / k) + "," + Math.round(m.y1 - (pg.xy[q + 1] - m.oy) / k));
    return {rdr: r.scene.rdr, ents: r.scene.stats.ents, P: [...P].sort(), skipped: r.scene.stats.skipped}; }, [fx("zd_more_2018.dwg"), rd]);
  const mo1 = await mo(""), mo2 = await mo("acadsharp"), BAND = JSON.stringify(["100,0", "100,20", "140,0", "140,20"]);
  ok(!mo1.rdr && JSON.stringify(mo1.P) === BAND && mo1.skipped.REGION === 1, "LibreDWG: a TRACE drawn as a filled band at 100..140 x 0..20, and the region said to be not shown → " + JSON.stringify(mo1));
  ok(mo2.rdr === "ACadSharp" && JSON.stringify(mo2.P) === BAND, "the second reader: the same band → " + JSON.stringify(mo2));
  const dxfMore = ["0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1018", "9", "$INSUNITS", "70", "1", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES",
    "0", "LINE", "5", "B0", "8", "0", "10", "0", "20", "0", "30", "0", "11", "300", "21", "0", "31", "0",
    "0", "TRACE", "5", "B1", "8", "0", "100", "AcDbEntity", "100", "AcDbTrace", "10", "100", "20", "0", "30", "0", "11", "140", "21", "0", "31", "0", "12", "100", "22", "20", "32", "0", "13", "140", "23", "20", "33", "0",
    "0", "PDFUNDERLAY", "5", "B2", "8", "0", "100", "AcDbEntity", "100", "AcDbUnderlayReference", "340", "0", "10", "200", "20", "0", "30", "0", "41", "1", "42", "1", "43", "1", "50", "0", "280", "2",
    "0", "ENDSEC", "0", "EOF", ""].join("\r\n");
  const dm = await T(async txt => { const C = await import("./cad.js?v=zd-more-dxf"), md = await C.cadRead(new TextEncoder().encode(txt), "zd_more.dxf"), sc = C.cadScene(md);
    return {types: md.ents.map(e => e.t), skipped: sc.stats.skipped}; }, dxfMore);
  ok(dm.types.includes("SOLID") && dm.skipped.PDFUNDERLAY === 1 && !dm.skipped.TRACE, "a DXF: the TRACE read as a band, the PDF underlay (its PDF is a file of its own) said to be not shown → " + JSON.stringify(dm));

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
