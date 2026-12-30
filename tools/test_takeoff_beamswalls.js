#!/usr/bin/env node
/* Browser test: the beams over the block walls, full-depth beams cut out of the slab, one beam by a click, rejected beams remembered. On a DXF written here (inches):
   a framing plan — nine 24 × 24 columns at x 0, 20, 45 ft and y 0, 18, 40 ft, beams 12" wide between them: B1 24" deep along y 0, B2 18" along y 18, B3 24" the rest —
   and 100 ft to its right the floor plan with the same columns: an 8" wall along y 0 (its first bay with a 4 ft doorway), a 4" wall along y 18 four inches off the
   beam's centre, a 4" wall across the middle of a bay with no beam over it. Slab 7": the beams hang 17" and 11" below it.
     python -m http.server 8765 --bind 127.0.0.1 ; TK_LIBS=/path/with/node_modules node tools/test_takeoff_beamswalls.js   (TK_URL for another port) */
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
const X = [0, 240, 540], Y = [0, 216, 480], cols = (ox) => X.flatMap(x => Y.flatMap(y => PL("COLUMNS", R(ox + x - 12, y - 12, 24, 24))));
const bm = (x0, y0, x1, y1, s) => { const h = y0 === y1; return [...(h ? [...L("BEAM", x0, y0 - 6, x1, y0 - 6), ...L("BEAM", x0, y0 + 6, x1, y0 + 6)] : [...L("BEAM", x0 - 6, y0, x0 - 6, y1), ...L("BEAM", x0 + 6, y0, x0 + 6, y1)]), ...(s ? TX("Text", h ? (x0 + x1) / 2 - 30 : x0 + 10, h ? y0 + 9 : (y0 + y1) / 2, 7, s) : [])]; };
const wl = (x0, y0, x1, y1, t, lay = "WALL") => y0 === y1 ? [...L(lay, x0, y0 - t / 2, x1, y0 - t / 2), ...L(lay, x0, y0 + t / 2, x1, y0 + t / 2)] : [...L(lay, x0 - t / 2, y0, x0 - t / 2, y1), ...L(lay, x0 + t / 2, y0, x0 + t / 2, y1)];
const frame = () => [...cols(0), ...Y.flatMap((y, j) => [[12, 228], [252, 528]].flatMap(([a, b]) => bm(a, y, b, y, ["B1 12x24", "B2 12x18", "B3 12x24"][j]))), ...X.flatMap(x => [[12, 204], [228, 468]].flatMap(([a, b]) => bm(x, a, x, b, "B3 12x24"))), ...TX("Text", 150, -90, 12, "FIRST FLOOR FRAMING PLAN")];
const O2 = 1200, floor = () => [...cols(O2), ...wl(O2 + 12, 0, O2 + 90, 0, 8), ...L("WALL", O2 + 90, -4, O2 + 90, 4), ...L("WALL", O2 + 138, -4, O2 + 138, 4), ...wl(O2 + 138, 0, O2 + 228, 0, 8), ...wl(O2 + 252, 0, O2 + 528, 0, 8), ...wl(O2 + 12, 220, O2 + 228, 220, 4), ...wl(O2 + 390, 12, O2 + 390, 204, 4), ...TX("Text", O2 + 150, -90, 12, "FIRST FLOOR PLAN")];
const A = [...frame(), ...floor()];
/* two beams 12" wide crossing in the middle of a 30 ft bay: B5 (18" deep) drawn through, B6 (30" deep) drawn broken at it */
const CR = [[0, 0], [360, 0], [0, 360], [360, 360]].flatMap(([x, y]) => PL("COLUMNS", R(x - 12, y - 12, 24, 24))).concat(bm(12, 0, 348, 0, "B4 12x24"), bm(12, 360, 348, 360, "B4 12x24"), bm(0, 12, 0, 348), bm(360, 12, 360, 348),
  L("BEAM", 6, 174, 354, 174), L("BEAM", 6, 186, 354, 186), TX("Text", 60, 189, 7, "B5 12x18"), bm(180, 6, 180, 174, "B6 12x30"), bm(180, 186, 180, 354, "B6 12x30"));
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
  const go = o => T(o => zdTakeoff.beamsAgent(o), o), sum = (L, f) => L.reduce((a, x) => a + f(x), 0);
  const st = () => T(() => { const Z = zdTakeoff, P = Z.P.proj, k = P.scales[Z.S.key].ptPerFt, len = i => i.pts.reduce((a, p, n) => n ? a + Math.hypot(p[0] - i.pts[n - 1][0], p[1] - i.pts[n - 1][1]) : 0, 0) / k; return P.items.map(i => ({id: i.id, kind: i.kind, label: i.label || "", ow: i.ow, oh: i.oh, ft: +len(i).toFixed(3), c: P.conds.find(c => c.id === i.cond).name, beam: !!i.beamAuto, cut: !!i.beamCut, ai: !!i.ai, bd: i.bd, of: i.of})); });
  await open("Beams over walls", A);
  console.log("beams over the block walls");
  const r = await go({page: true, slab: 7 / 12}); if (r.error) { ok(false, r.error); await browser.close(); process.exit(1); }
  ok(r.spans === 12 && near(r.total_length_ft, 3 * 41 + 3 * 36, 0.1), "12 spans, 3 × (18 + 23) + 3 × (16 + 20) = 231 ft (" + r.spans + ", " + r.total_length_ft + ")");
  const pl = await T(() => ({n: zdTakeoff.beamPlans().map(p => p.items.length), c: ((zdTakeoff.P.proj.planCols || {})[zdTakeoff.S.key] || []).length})); ok(pl.n.length === 1 && pl.n[0] === 12 && pl.c === 18, "one framing plan of 12 beams; the page's 18 columns kept to line plans up by (" + JSON.stringify(pl) + ")");
  const mas = o => T(o => { const Z = zdTakeoff, p = Z.beamPlans()[0]; return Z.blockMasonryAgent(Object.assign({page: true, mat: "block", floor: 12, slab: 7, beamD: 21, tags: {}, dh: 7, wh: 0, over: o.on ? p.id : "", overName: "First floor"}, o)); }, o);
  const m0 = await mas({}); ok(!m0.error && m0.over == null && m0.beam_plans === 1 && !(await st()).some(i => /^Beam D/.test(i.label)), "not asked: nothing deducted, and the report can say so (" + (m0.error || m0.beam_plans) + ")");
  const m1 = await mas({on: true}), W = (await st()).filter(i => i.kind === "open"), B = W.filter(i => /^Beam D\/d/.test(i.label));
  ok(m1.over && !m1.over.err && m1.over.met === 6 && m1.over.of === 6, "the two plans line up by all six columns near these walls (" + JSON.stringify(m1.over) + ")");
  const at = (c, m) => B.filter(i => i.label === "Beam D/d — " + m && c.test(i.c)), b1 = at(/8"/, "B1"), b2 = at(/4"/, "B2");
  ok(B.length === 3 && b1.length === 2 && near(sum(b1, i => i.ow), 41, 0.06) && b1.every(i => near(i.oh, 17 / 12, 0.002)), "the 8\" wall: 18 + 23 ft under B1, 24 − 7 = 17\" each (" + JSON.stringify(b1.map(i => [i.ow, i.oh])) + ")");
  ok(b2.length === 1 && near(b2[0].ow, 18, 0.06) && near(b2[0].oh, 11 / 12, 0.002), "the 4\" wall four inches off the beam's centre: 18 ft under B2, 18 − 7 = 11\" (" + JSON.stringify(b2.map(i => [i.ow, i.oh])) + ")");
  ok(near(m1.over.cft, 41 * 17 / 12 * 0.67 + 18 * 11 / 12 * 0.33, 0.15), "taken off: 41 × 1.4167 × 0.67 + 18 × 0.9167 × 0.33 = 44.36 cft (" + m1.over.cft + ") — the wall with no beam over it keeps its height");
  const door = W.filter(i => !/^Beam/.test(i.label)); ok(door.length === 1 && near(door[0].ow, 4, 0.05) && door[0].oh === 7, "the doorway stays its own row (" + JSON.stringify(door.map(i => [i.label, i.ow, i.oh])) + ")");
  const li = await T(() => zdTakeoff.lintelOps(false).ops.length); ok(li === 1, "no lintel over a beam's row (" + li + " for the doorway)");
  await T(() => { const i = zdTakeoff.P.proj.items.find(i => i.label === "Beam D/d — B2"); i.qa = "checked"; }); const m2 = await mas({on: true}), B2 = (await st()).filter(i => /^Beam D\/d/.test(i.label)); ok(B2.length === 3 && m2.over.there === 1 && m2.over.n === 2, "run again: the one you checked stays, nothing twice (" + B2.length + ", " + m2.over.there + ")");
  const cx = await T(() => { const Z = zdTakeoff, K = Z.P.proj.planCols[Z.S.key]; const p = Z.beamPlans()[0], w = [{a: [0, 0], b: [100, 0], t: 0.67}]; return Z.beamsOver(p, w, Z.P.proj.scales[Z.S.key].ptPerFt, 0); }); ok(cx.err, "walls with no columns by them to line up with: refused, with the reason (" + cx.err + ")");
  await T(() => { document.getElementById("aiLog").innerHTML = ""; zdTakeoff.blockMasonryDialog(); }); await page.waitForSelector("#bmOv"); await wait(200); const dl = await T(() => ({o: [...document.getElementById("bmOv").options].map(o => o.textContent), v: document.getElementById("bmOv").value}));
  ok(dl.o.length === 2 && /Not deducted/.test(dl.o[0]) && /First floor/i.test(dl.o[1]) && dl.v === "", "the dialog offers the framing plan by its title, and deducts nothing until picked (" + JSON.stringify(dl.o) + ")");
  if (process.env.TK_SHOTS) { await page.setViewportSize({width: 1366, height: 768}); await page.screenshot({path: path.join(process.env.TK_SHOTS, "beamswalls_dlg.png")}); }
  await page.selectOption("#bmOv", {index: 1}); await page.fill("#bmF", "12"); await page.fill("#bmS", "7"); await page.fill("#bmBD", "21"); await page.fill("#bmB4", "10"); await page.selectOption("#bmMat", "block"); await page.click("#dlgOk"); await wait(250); ok(await page.isVisible("#bmOv"), "typed lengths beside the plan's: asked to choose one, not both"); await page.fill("#bmB4", "0"); await page.click("#dlgOk"); await page.waitForFunction(() => /lined up by/.test(document.getElementById("aiLog").textContent), null, {timeout: 20000});
  await T(() => { zdTakeoff.blockMasonryDialog(); }); await page.waitForSelector("#bmOv"); await wait(200); ok(await T(() => document.getElementById("bmOv").selectedIndex) === 1, "asked again on this page: the plan last used is picked"); await page.keyboard.press("Escape"); await wait(200);
  if (process.env.TK_SHOTS) { await T(() => { const b = [...document.querySelectorAll("[data-rt], [data-tab], .rtab")].find(x => x.textContent.trim() === "Auto"); if (b) b.click(); }); await wait(300); await page.screenshot({path: path.join(process.env.TK_SHOTS, "beamswalls.png")}); await page.setViewportSize({width: 1440, height: 900}); await wait(200); }

  console.log("full depth: the beams' widths come off the slab");
  await T(() => { const Z = zdTakeoff, P = Z.P.proj, k = P.scales[Z.S.key].ptPerFt, C = P.planCols[Z.S.key].filter(c => c[0] < Math.min(...P.planCols[Z.S.key].map(q => q[0])) + 60 * k), x = C.map(c => c[0]), y = C.map(c => c[1]), h = k; P.items = P.items.filter(i => i.beamAuto);
    P.conds.push({id: "SL1", name: "Slab 7 in", type: "area", unit: "cft", color: "#2a78d6", t: 7 / 12, h: "", faces: 1, dedMin: 0, group: "Slabs"}); const a = [Math.min(...x) - h, Math.min(...y) - h, Math.max(...x) + h, Math.max(...y) + h]; P.items.push({id: "S1", cond: "SL1", file: Z.S.fileId, page: Z.S.pageNo, kind: "shape", pts: [[a[0], a[1]], [a[2], a[1]], [a[2], a[3]], [a[0], a[3]]], nos: 1}); Z.refresh(); });
  const vol = () => T(() => { const Z = zdTakeoff, P = Z.P.proj; const t = {}; P.conds.forEach(c => { const x = Z.condTotals(c).net; if (c.group === "Beams") t.b = (t.b || 0) + x * c.h * c.t; else if (c.id === "SL1") t.s = x; }); return t; });
  const b0 = await go({page: true}), v0 = await vol(); const f1 = await go({page: true, slab: 0}), v1 = await vol(), cut = (await st()).filter(i => i.cut);
  ok(near(b0.slab_ft, 7 / 12, 1e-3) && near(v0.s, 47 * 42 * 7 / 12, 1), "under the slab measured here (7\"): its 47 × 42 ft stay whole, 1,151.5 cft (" + JSON.stringify(v0) + ")");
  ok(f1.full_depth && f1.cut_slab.n === 12 && cut.length === 12 && near(f1.cut_slab.sft, 231, 0.3), "slab 0 asked: 12 rows off the slab, 231 ft × 1 ft = 231 Sft (" + JSON.stringify(f1.cut_slab) + ")");
  ok(near(v0.b + v0.s, v1.b + v1.s, 0.6) && v1.b > v0.b + 100, "the concrete is the same either way: " + (v0.b + v0.s).toFixed(2) + " and " + (v1.b + v1.s).toFixed(2) + " cft");
  await T(() => { const Z = zdTakeoff, b = Z.P.proj.items.find(i => i.beamAuto); Z.setTool("select"); Z.setSel([b.id]); Z.delSelected(); }); await wait(150); const n1 = await st(); ok(n1.filter(i => i.beam).length === 11 && n1.filter(i => i.cut).length === 11, "a beam deleted: its row in the slab goes with it (" + n1.filter(i => i.cut).length + ")");
  const f2 = await go({page: true}); ok(f2.cut_slab.n === 0 && !(await st()).some(i => i.cut), "below the slab again: no rows left in the slab");

  console.log("one beam by a click; rejected beams");
  await T(() => { const Z = zdTakeoff; Z.P.proj.items = Z.P.proj.items.filter(i => !i.beamAuto); Z.refresh(); });
  const scr = (x, y) => T(([x, y]) => { const Z = zdTakeoff, S = Z.S, P = Z.P.proj, k = P.scales[S.key].ptPerFt, C = P.planCols[S.key], x0 = Math.min(...C.map(c => c[0])), y0 = Math.max(...C.map(c => c[1])), r = document.getElementById("stage").getBoundingClientRect(); return [r.left + (x0 + x / 12 * k) * S.view.s + S.view.tx, r.top + (y0 - y / 12 * k) * S.view.s + S.view.ty]; }, [x, y]);
  const pick = async (x, y) => { const p = await scr(x, y); if (await T(() => zdTakeoff.S.tool) !== "beampick") await T(() => zdTakeoff.setTool("beampick")); await page.mouse.move(p[0] + 2, p[1] + 2); await page.mouse.move(p[0], p[1]); await wait(500); const hov = await T(() => zdTakeoff.S.bpk && zdTakeoff.S.bpk.r.mark); await page.mouse.down(); await page.mouse.up(); await wait(500); return {hov, L: (await st()).filter(i => i.beam), toast: await T(() => document.getElementById("toast").textContent)}; };
  const p1 = await pick(180, 6); ok(p1.hov === "B1" && p1.L.length === 1 && near(p1.L[0].ft, 18, 0.05) && p1.L[0].label === "B1" && !p1.L[0].ai && /12" wide × 24" deep/.test(p1.toast), "an edge clicked: B1, 18 ft, 12 × 24, shown before the click (" + JSON.stringify([p1.hov, p1.L.map(i => [i.label, i.ft, i.c]), p1.toast]) + ")");
  ok(/below a 7" slab/.test((p1.L[0] || {}).c || ""), "it goes under the slab measured here, into the condition 🏗 Beams makes");
  const p2 = await pick(400, 216); ok(p2.L.length === 2 && p2.L.some(i => i.label === "B2" && near(i.ft, 23, 0.05)), "between the edges: B2, 23 ft (" + JSON.stringify(p2.L.map(i => [i.label, i.ft])) + ")");
  const p3 = await pick(130, 492); ok(p3.L.length === 3 && p3.L.some(i => i.label === "B3" && near(i.ft, 18, 0.05)), "on its mark: B3, 18 ft (" + JSON.stringify(p3.L.map(i => [i.label, i.ft])) + ")");
  const p4 = await pick(200, 0); ok(p4.L.length === 3 && /already/.test(p4.toast), "the same beam again: not taken twice (" + p4.toast + ")");
  const p5 = await pick(120, 100); ok(p5.L.length === 3 && /No beam there/.test(p5.toast), "an empty place: said (" + p5.toast + ")");
  const all = await go({page: true}); ok(all.spans === 12 && all.kept === 3, "🏗 Beams after it: 12 spans, the three clicked not drawn again (" + all.spans + ")");
  const no = await T(async () => { const Z = zdTakeoff, b = Z.P.proj.items.find(i => i.beamAuto && i.ai && i.label === "B2"); await Z.reviewOpen(); await Z.reviewAct("no", "i:" + b.id); Z.reviewClose(); return {n: (Z.P.proj.beamNo || []).length, left: Z.P.proj.items.filter(i => i.beamAuto).length}; }); await wait(200);
  const ag = await go({page: true}); ok(no.n === 1 && no.left === 11 && ag.spans === 11 && ag.rejected === 1, "a beam rejected in the review is not drawn again, and said (" + JSON.stringify([no, ag.spans, ag.rejected]) + ")");
  await T(() => { document.getElementById("aiLog").innerHTML = ""; return zdTakeoff.agentCmd("beam centre lines"); }); await wait(300); const has = await T(() => { const b = document.querySelector("#aiLog [data-beamback]"); if (b) b.click(); return !!b; }); const bk = await go({page: true}); ok(has && bk.spans === 12 && !bk.rejected, "its button lets it be drawn again (" + has + ", " + bk.spans + ")");

  console.log("the framing plan in a drawing of its own, at another scale");
  await open("Framing", frame()); const fr = await go({page: true, slab: 7 / 12});
  await page.setInputFiles("#fileIn", {name: "Floor.dxf", mimeType: "application/dxf", buffer: Buffer.from(dxfOf([...floor(), ...box("BORDER", O2 - 1500, -1500, 4200, 3300)]), "utf8")});
  await page.waitForFunction(() => { const Z = zdTakeoff, F = Z.P.proj.files[1], web = [...document.querySelectorAll("#dlgBack.on #dlgF button")].find(x => x.textContent === "Read in the browser"); if (web) web.click(); return F && Z.S.fileId === F.id && Z.S.page && Z.S.geo && Z.S.geo[Z.S.key] && Z.S.geo[Z.S.key].segs.length; }, null, {timeout: 60000}); await wait(700);
  const ks = await T(() => Object.values(zdTakeoff.P.proj.scales).map(x => +x.ptPerFt.toFixed(3))), m3 = await mas({on: true}), B3 = (await st()).filter(i => /^Beam D\/d/.test(i.label));
  ok(fr.spans === 12 && ks.length === 2 && ks[0] !== ks[1] && m3.over && !m3.over.err && B3.length === 3 && near(sum(B3, i => i.ow), 59, 0.1) && near(m3.over.cft, 44.37, 0.15), "two drawings at different scales line up by their columns: the same 59 ft, 44.37 cft (" + JSON.stringify([ks, m3.over]) + ")");

  console.log("two beams as wide crossing: the deeper runs on");
  await open("Crossing", CR); const c = await go({page: true, slab: 0.5}), LL = (await st()).filter(i => i.beam); if (process.env.TK_DBG) console.log(JSON.stringify(c).slice(0, 1500), JSON.stringify(LL)); const x1 = LL.filter(i => i.label === "B5"), x2 = LL.filter(i => i.label === "B6");
  ok(!c.error && x2.length === 1 && near(x2[0].ft, 29, 0.06), "B6, 30\" deep, drawn broken: one span of 29 ft face to face (" + JSON.stringify(x2.map(i => i.ft)) + ")");
  ok(x1.length === 2 && near(sum(x1, i => i.ft), 28, 0.06) && x1.every(i => near(i.bd, 1.5)) && !c.lonely_n, "B5, 18\" deep, drawn through: stops at its faces, 14 + 14 ft (" + JSON.stringify(x1.map(i => [i.ft, i.bd])) + ")");
  ok(!errors.length, "no errors on the page" + (errors.length ? ": " + errors[0] : ""));
  console.log(n - fails + " passed, " + fails + " failed"); await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
