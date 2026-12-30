#!/usr/bin/env node
/* Browser tests for Clean drawing (takeoff/clean.js and the button) in the PDF Takeoff:

     python -m http.server 8765 --bind 127.0.0.1        # from the repo root
     TK_LIBS=/path/with/node_modules node tools/test_takeoff_clean.js

   TK_LIBS as for test_takeoff_cad.js. The drawing is written here (inches), as untidy as a real one: a 20' x 12' room with 9" walls, and on
   layers whose names say nothing or the wrong thing a grid, dimensions, a section mark, a revision cloud, lights, a sofa on the wall layer,
   a column drawn as a solid fill, and a second room saved as a block on the dimension layer. What each object is, is known by hand. */
const path = require("path"), fs = require("fs"), os = require("os");
let pw;
try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/", LIBS = process.env.TK_LIBS || "";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ " + m); } };

/* ---- the drawing */
function dxf(){
  let H = 256; const o = [], p = (...a) => { for (let i = 0; i < a.length; i += 2) o.push(String(a[i]), String(a[i + 1])); };
  const line = (l, x0, y0, x1, y1, lt) => p(0, "LINE", 8, l, ...(lt ? [6, lt] : []), 10, x0, 20, y0, 30, 0, 11, x1, 21, y1, 31, 0);
  const text = (l, x, y, h, s) => p(0, "TEXT", 8, l, 10, x, 20, y, 30, 0, 40, h, 1, s);
  const mid = (l, x, y, h, s) => p(0, "TEXT", 8, l, 10, x, 20, y, 30, 0, 40, h, 1, s, 72, 1, 11, x, 21, y, 31, 0, 73, 2);
  const circ = (l, x, y, r) => p(0, "CIRCLE", 8, l, 10, x, 20, y, 30, 0, 40, r);
  const arc = (l, x, y, r, a, b) => p(0, "ARC", 8, l, 10, x, 20, y, 30, 0, 40, r, 50, a, 51, b);
  const pl = (l, P, bulge) => { p(0, "LWPOLYLINE", 100, "AcDbEntity", 8, l, 100, "AcDbPolyline", 90, P.length, 70, 1); P.forEach(q => p(10, q[0], 20, q[1], ...(bulge ? [42, bulge] : []))); };
  const ins = (l, n, x, y) => p(0, "INSERT", 8, l, 2, n, 10, x, 20, y, 30, 0);
  const hatch = (l, n, P) => { p(0, "HATCH", 100, "AcDbEntity", 8, l, 100, "AcDbHatch", 10, 0, 20, 0, 30, 0, 210, 0, 220, 0, 230, 1, 2, n, 70, n === "SOLID" ? 1 : 0, 71, 0, 91, 1, 92, 3, 72, 0, 73, 1, 93, P.length); P.forEach(q => p(10, q[0], 20, q[1])); p(97, 0, 75, 0, 76, 1);
    if (n !== "SOLID") p(52, 0, 41, 1, 77, 0, 78, 1, 53, 45, 43, 0, 44, 0, 45, -8.485, 46, 8.485, 79, 0); p(98, 0); };
  const room = (l, x, y, w, h, t) => { const R = (a, b, c, d) => { line(l, a, b, c, b); line(l, c, b, c, d); line(l, c, d, a, d); line(l, a, d, a, b); }; R(x, y, x + w, y + h); R(x - t, y - t, x + w + t, y + h + t); };
  p(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1027", 9, "$INSUNITS", 70, 1, 0, "ENDSEC");
  p(0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LTYPE", 70, 1, 0, "LTYPE", 2, "CENTER2", 70, 0, 3, "Center", 72, 65, 73, 4, 40, 27, 49, 18, 74, 0, 49, -3, 74, 0, 49, 3, 74, 0, 49, -3, 74, 0, 0, "ENDTAB");
  const LY = ["0", "Wall", "8", "GRID", "252", "ELEC", "FURN", "DIM-1", "Text", "TILE HATCH", "Doors", "Defpoints", "ZQ"]; p(0, "TABLE", 2, "LAYER", 70, LY.length); LY.forEach(l => p(0, "LAYER", 2, l, 70, 0, 62, 7, 6, "CONTINUOUS")); p(0, "ENDTAB", 0, "ENDSEC");
  p(0, "SECTION", 2, "BLOCKS"); const blk = (n, fn) => { p(0, "BLOCK", 5, (++H).toString(16), 100, "AcDbEntity", 8, "0", 100, "AcDbBlockBegin", 2, n, 70, 0, 10, 0, 20, 0, 30, 0, 3, n, 1, ""); fn(); p(0, "ENDBLK", 5, (++H).toString(16), 100, "AcDbEntity", 8, "0", 100, "AcDbBlockEnd"); };
  blk("A$C1DOOR", () => { line("0", 0, 0, 0, 36); arc("0", 0, 0, 36, 0, 90); });                                   // a door nobody named
  blk("SOFA 3S", () => { pl("0", [[0, 0], [72, 0], [72, 30], [0, 30]]); arc("0", 10, 15, 6, 0, 180); });          // a sofa
  blk("LIGHT-R", () => { circ("0", 0, 0, 4); line("0", -4, 0, 4, 0); });
  blk("A$C2ROOM", () => { room("Wall", 0, 0, 120, 120, 9); text("Text", 30, 60, 6, "STORE"); });                  // a plan saved as a block
  p(0, "ENDSEC", 0, "SECTION", 2, "ENTITIES");
  room("Wall", 0, 0, 240, 144, 9); ins("Wall", "SOFA 3S", 60, 20); ins("Wall", "A$C1DOOR", 180, 0);
  hatch("252", "SOLID", [[-9, -9], [9, -9], [9, 15], [-9, 15]]);                                                    // a column 18" x 24"
  [0, 120, 240].forEach((x, i) => { line("0", x, -60, x, 300, i === 1 ? "CENTER2" : null); circ("0", x, 312, 12); mid("0", x, 312, 10, "ABC"[i]); });   // the grid, on layer 0
  line("ZQ", -100, 72, 400, 72, "CENTER2");                                                                         // a centre line, no bubble, a layer that says nothing
  line("8", 0, 180, 240, 180); line("8", 0, 176, 0, 184); text("8", 100, 184, 6, "20'-0\""); [0, 1, 2, 3].forEach(i => text("8", 60 * i, -80, 6, (i + 3) + "'-6\""));
  circ("0", 320, 30, 12); mid("0", 320, 30, 5, "SC A"); line("0", 332, 30, 460, 30);                                // a section mark
  pl("0", Array.from({length: 16}, (_, i) => [330 + 40 * Math.cos(-i * Math.PI / 8), 130 + 40 * Math.sin(-i * Math.PI / 8)]), 0.6);   // a revision cloud
  ins("0", "LIGHT-R", 120, 100); circ("ELEC", 60, 100, 3); line("ELEC", 60, 100, 120, 100);
  hatch("TILE HATCH", "ANSI31", [[0, 0], [240, 0], [240, 144], [0, 144]]);
  text("Text", 90, 80, 8, "BED ROOM"); text("Text", 90, 68, 6, "20'-0\"X12'-0\""); text("Text", 150, 110, 8, "SNUGGERY"); text("Text", 150, 98, 6, "6'-0\"X4'-0\"");
  circ("Doors", 200, 50, 8); mid("Doors", 200, 50, 6, "D1"); text("Text", 20, 130, 4, "ALL TILES TO BE LAID AS PER THE SAMPLE"); text("0", 60, -120, 14, "GROUND FLOOR PLAN");
  line("Defpoints", 0, -200, 100, -200); p(0, "POINT", 8, "0", 10, 50, 20, 50, 30, 0); line("ZQ", 300, 200, 380, 200);
  ins("DIM-1", "A$C2ROOM", 500, 0);
  p(0, "ENDSEC", 0, "EOF"); return o.join("\n") + "\n";
}

/* a one-page PDF with a wall-like box drawn on each of the layers given (none: on no layer) */
function layeredPdf(names){
  const N = names.length, box = i => `${60 + 40 * i} 60 m ${60 + 40 * i} 300 l S ${66 + 40 * i} 60 m ${66 + 40 * i} 300 l S`, content = "0.5 w\n" + (N ? names.map((_, i) => `/OC /L${i} BDC\n${box(i)}\nEMC`).join("\n") : box(0)), refs = names.map((_, i) => (5 + i) + " 0 R").join(" ");
  const objs = [`<< /Type /Catalog /Pages 2 0 R ${N ? `/OCProperties << /OCGs [${refs}] /D << /Order [${refs}] /ON [${refs}] >> >>` : ""} >>`, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 360] /Contents 4 0 R /Resources << ${N ? `/Properties << ${names.map((_, i) => `/L${i} ${5 + i} 0 R`).join(" ")} >>` : ""} >> >>`, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, ...names.map(n => `<< /Type /OCG /Name (${n}) >>`)];
  let out = "%PDF-1.5\n"; const offs = objs.map((o, i) => { const a = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return a; }), x = out.length;
  return Buffer.from(out + `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`, "latin1");
}

(async () => {
  const C = await import("file:///" + path.join(__dirname, "..", "takeoff", "clean.js").replace(/\\/g, "/"));

  console.log("What a layer's or block's name says, and what a text is");
  const lay = {"Column Hatch": "hatchw", "HATCH2": "hatch", "COL-GRID": "grid", "C-L Appartments": "grid", "DI": "dim", "DIM-1-8": "dim", "Dimension Line": "dim", "SEC-CALLOUT": "sect", "LEV": "sect", "Low - High Wall": "wall", "M-MASONRY-BLOCK": "wall", "RCC WALL": "col", "D.B": "elec", "ELEC": "elec", "ELE-POWER SOWER 13AP": "elec",
    "WH": "mep", "PS-PIPE-DUCT": "mep", "AC Equips": "mep", "Bath-Fix": "furn", "bath doors": "open", "WOOD- MDF PARTITION": "furn", "CARRRR": "furn", "WIN": "open", "D-W": "tag", "Metal - Frame - Railing": "rail", "Stair Step": "stair", "S-Beam": "beam", "SLAB OUT LINE": "beam", "XREF$0$A-WALL": "wall", "Defpoints": "extra", "QTO-ROOM-BATH": "extra", "252": "other", "0": "other"};
  const lb = Object.entries(lay).filter(([n, k]) => C.layerKind(n) !== k).map(([n, k]) => n + ": " + C.layerKind(n) + " for " + k); ok(!lb.length, Object.keys(lay).length + " layer names" + (lb.length ? " — " + lb.join(", ") : ""));
  const blk = {"SOFA 3S": "furn", "bed 1": "furn", "WC": "furn", "UPS2": "elec", "Bedroom door": "open", "D1": "open", "Stack": "mep", "GRID BUBBLE": "grid", "SEC CALL FF": "sect", "A$C788864DF": "", "*U12": ""};
  const bb = Object.entries(blk).filter(([n, k]) => C.blockKind(n) !== k).map(([n, k]) => n + ": " + C.blockKind(n) + " for " + k); ok(!bb.length, Object.keys(blk).length + " block names" + (bb.length ? " — " + bb.join(", ") : ""));
  const tx = {"12'-6\"": "dim", "9\"": "dim", "4'-6 1/2\"": "dim", "10'-6\"X12'-0\"": "name", "BED ROOM": "name", "D1": "tag", "W12": "tag", "LG-01": "name", "GF - 12": "name", "LG-K1": "name", "G1": "tag", "SC A": "sect", "THIRD FLOOR PLAN": "title", "BASEMENT - 02": "title", "B1": "beam", "2B4": "beam", "RB3 (9\"x18\")": "beam", "C4": "col", "STAIR = 4'-6\" WIDE": "", "NOTE: BATH TILES AS PER SAMPLE": ""};
  const tb = Object.entries(tx).filter(([n, k]) => C.textKind(n) !== k).map(([n, k]) => n + ": " + (C.textKind(n) || "-") + " for " + (k || "-")); ok(!tb.length, Object.keys(tx).length + " texts" + (tb.length ? " — " + tb.join(", ") : ""));
  ok(C.USES.every(u => !u.hide.includes("wall") && !u.hide.includes("col") && !u.hide.includes("other") && !u.hide.includes("title")), "no job hides walls, columns, plan titles, or what was not recognised");
  ok(C.layersHidden(["A-WALL", "A-GRID", "E-LIGHTING", "misc"], C.USES[0].hide).join() === "A-GRID,E-LIGHTING" && C.layersHidden(["A-WALL", "A-GRID", "misc"], C.USES[0].hide, {"L:A-GRID": "show", "L:misc": "hide"}).join() === "misc", "a PDF's layers by name, and the person's own word on a layer");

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
  const T = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms || 150);
  await page.goto(URL, {waitUntil: "load"}); await wait(500);
  await page.click("#bNewProj"); await page.fill("#dlgName", "Clean test"); await page.click("#dlgOk"); await wait(400);
  await page.setInputFiles("#fileIn", {name: "messy.dxf", mimeType: "application/dxf", buffer: Buffer.from(dxf())});
  await page.waitForFunction(() => { const Z = zdTakeoff, F = Z.P.proj && Z.P.proj.files[0]; return F && Z.S.fileId === F.id && Z.S.page && Z.S.cadSc && Z.S.cadSc[F.id] && Z.S.geo[Z.S.key]; }, null, {timeout: 20000}).catch(async () => { console.log("not opened: " + await T(() => [...document.querySelectorAll("#toast,.toast,#busy,#dlg")].map(e => e.textContent.trim().slice(0, 300)).join(" | ")) + " " + errors.join(" | ")); process.exit(1); }); await wait(500);
  await page.click("#bFit"); await wait(300);
  if (process.env.SHOT) await page.screenshot({path: process.env.SHOT + "_0.png"});

  console.log("Every object by what it is, not by its layer");
  const K = await T(async () => { const Z = zdTakeoff, S = Z.S, pg = Z.cadPage(), C = await import("./clean.js"), sc = S.cadSc[S.fileId], r = C.classify(pg, sc.layers), NE = pg.ents.length, rec = u => u < NE ? pg.ents[u] : pg.subs[u - NE], out = [];
    const m = Z.cadMeta(S.fileId).map, k = 72 * m.uIn / m.den; for (let i = 0; i < pg.n; i++) { let u = pg.leaf[i], b = ""; const e = rec(u); for (let v = u; v >= NE; v = rec(v).p) { const q = rec(rec(v).p); if (q.n) b = q.n; } const B = [0, 1, 2, 3].map(j => pg.bb[4 * i + j]);
      out.push({k: C.KINDS[r.cat[i]][0], t: e.t, l: sc.layers[pg.lay[i]].name, b, x: Math.round(m.x0 + (B[0] - m.ox) / k), y: Math.round(m.y1 - (B[3] - m.oy) / k)}); }
    return {p: out, t: Array.from({length: pg.tn}, (_, i) => [pg.tS[i], C.KINDS[r.tcat[i]][0]])}; });
  const all = (f, k, m) => { const L = K.p.filter(f), bad = L.filter(q => q.k !== k); ok(L.length && !bad.length, m + " → " + k + (bad.length ? " — but " + JSON.stringify(bad.slice(0, 3)) : L.length ? "" : " (none found)")); };
  all(q => q.l === "Wall" && q.t === "LINE" && !q.b, "wall", "the walls");
  all(q => q.b === "SOFA 3S", "furn", "a sofa on the wall layer"); all(q => q.b === "A$C1DOOR", "open", "an unnamed block with a door's swing");
  all(q => q.l === "252", "col", "an 18\" x 24\" solid fill on layer “252”"); all(q => q.l === "0" && !q.b && q.x >= -14 && q.x <= 252 && q.y >= -61 && q.t !== "POINT" && q.t !== "TEXT", "grid", "grid lines and bubbles on layer 0");
  all(q => q.l === "ZQ" && q.x < 0, "grid", "a long dash-dot line on a layer that says nothing"); all(q => q.l === "ZQ" && q.x >= 0, "other", "a plain line there: not recognised, so left on");
  all(q => q.l === "8", "dim", "lines of a layer that is mostly dimensions"); all(q => q.t === "CIRCLE" && q.x === 308, "sect", "the section mark");
  all(q => q.t === "LWPOLYLINE" && q.l === "0" && !q.b, "cloud", "a revision cloud"); all(q => q.b === "LIGHT-R" || q.l === "ELEC", "elec", "lights and wiring");
  all(q => q.l === "TILE HATCH", "hatch", "the floor's tile pattern"); all(q => q.t === "CIRCLE" && q.l === "Doors", "tag", "the circle round a door tag");
  all(q => q.t === "POINT" || q.l === "Defpoints", "extra", "points and Defpoints"); all(q => q.b === "A$C2ROOM", "wall", "a plan saved as a block on the dimension layer");
  const tw = {"A": "grid", "20'-0\"": "dim", "SC A": "sect", "BED ROOM": "name", "20'-0\"X12'-0\"": "name", "SNUGGERY": "name", "D1": "tag", "ALL TILES TO BE LAID AS PER THE SAMPLE": "text", "GROUND FLOOR PLAN": "title", "STORE": "name"}, tq = Object.entries(tw).filter(([s, k]) => !K.t.some(q => q[0] === s && q[1] === k)).map(([s]) => s + ": " + (K.t.find(q => q[0] === s) || [])[1]);
  ok(!tq.length, Object.keys(tw).length + " texts, SNUGGERY by the size under it" + (tq.length ? " — " + tq.join(", ") : ""));

  console.log("The button");
  const st = () => T(() => { const Z = zdTakeoff, S = Z.S, pg = Z.cadPage(), ed = Z.cedC(S.fileId, pg), g = S.geo[S.key], c = Z.cleanOf(), L = l => S.cadSc[S.fileId].layers.findIndex(x => x.name === l); const vis = l => { let n = 0; for (let i = 0; i < pg.n; i++) if (pg.lay[i] === L(l) && !(ed && ed.hp[i])) n++; return n; };
    return {on: !!(c && c.on), use: c && c.use, hp: ed ? ed.hp.reduce((a, b) => a + b, 0) : 0, segs: g.segs.length, texts: S.texts[S.key].length, wall: vis("Wall"), grid: vis("0"), dim: vis("8"), elec: vis("ELEC"), chip: document.getElementById("bClean").classList.contains("on") ? document.getElementById("bClean").textContent.trim() : "", btn: document.getElementById("rbClean").classList.contains("on"), pop: !!document.querySelector("#cleanPop.on")}; });
  const s0 = await st(); ok(!s0.on && !s0.hp && !s0.chip, "off to start with: nothing hidden");
  const w0 = await T(() => { const r = zdTakeoff.wallsAgent({t: 0.75, page: true}); const n = zdTakeoff.P.proj.items.length; return {r: JSON.stringify(r).length > 0, n, L: zdTakeoff.P.proj.items.map(i => i.pts.map(p => p.map(v => +v.toFixed(2))))}; });
  await page.keyboard.press("Control+z"); await wait(200);
  await T(() => document.querySelector('.rtab[data-rtab="takeoff"]').click()); await wait(150); await page.click("#bClean"); await wait(300); const s1 = await st();
  if (process.env.SHOT) await page.screenshot({path: process.env.SHOT + "_1.png"});
  ok(s1.on && s1.use === "area" && s1.btn && s1.pop && /Clean: Floor area/.test(s1.chip), "one click: clean for floor area, its panel open, the chip says so → " + s1.chip);
  ok(s1.dim === 0 && s1.elec === 0 && s1.wall === s0.wall - 2 && s1.hp > 20, "dimensions and wiring gone; of the wall layer only the sofa (its outline and arm) → " + JSON.stringify({wall: [s0.wall, s1.wall], hidden: s1.hp}));
  ok(s1.segs < s0.segs, "snapping leaves the hidden lines alone (" + s0.segs + " → " + s1.segs + " lines)"); ok(s1.texts === s0.texts, "every text is still read (" + s1.texts + ")");
  const px = await T(async () => { const Z = zdTakeoff, S = Z.S, v = await Z.plotPdf({area: "extents", paper: "A3", orient: "auto", scale: "fit", style: "mono", lw: true, tk: false, legend: false, stamp: false, center: true, np: true}); Z.cleanSet({on: false}); const w = await Z.plotPdf({area: "extents", paper: "A3", orient: "auto", scale: "fit", style: "mono", lw: true, tk: false, legend: false, stamp: false, center: true, np: true}); Z.cleanSet({on: true}); return [v.length, w.length]; });
  ok(px[0] < px[1], "a plot is as the screen: cleaner (" + px[1] + " → " + px[0] + " bytes)");

  console.log("The agents read the whole drawing");
  const w1 = await T(() => { zdTakeoff.wallsAgent({t: 0.75, page: true}); const S = zdTakeoff.S; return {n: zdTakeoff.P.proj.items.length, L: zdTakeoff.P.proj.items.map(i => i.pts.map(p => p.map(v => +v.toFixed(2)))), segs: S.geo[S.key].segs.length}; });
  ok(w0.n > 0 && JSON.stringify(w0.L) === JSON.stringify(w1.L), "walls found with Clean on = without it (" + w0.n + " runs)"); ok(w1.segs === s1.segs, "…and the screen's own lines are back after it");
  await page.keyboard.press("Control+z"); await wait(200); ok((await st()).on, "Ctrl+Z takes the walls back, not the clean view");

  console.log("The panel");
  await page.click('#cleanPop [data-clu="open"]'); await wait(150); const s2 = await st(); ok(s2.use === "open" && /Doors & windows/.test(s2.chip), "Doors & windows");
  const vis = s => T(s => { const Z = zdTakeoff, pg = Z.cadPage(), ed = Z.cedC(Z.S.fileId, pg), t = pg.tS.indexOf(s); return !(ed && ed.ht[t]); }, s);
  ok(await vis("D1") && !(await vis("BED ROOM")) && await vis("GROUND FLOOR PLAN"), "the door tag shown, room names not; the plan's title stays");
  await page.click('#cleanPop [data-clk="name"]'); await wait(150); ok(await vis("BED ROOM") && /my choice/.test((await st()).chip), "a tick puts the room names back: my choice");
  await page.click('#cleanPop [data-clu="wall"]'); await wait(120); await page.click('#cleanPop [data-clx="other"]'); await wait(100); await page.click('#cleanPop [data-clf="ZQ"][data-how="hide"]'); await wait(150);
  const zq = () => T(() => { const Z = zdTakeoff, pg = Z.cadPage(), ed = Z.cedC(Z.S.fileId, pg), l = Z.S.cadSc[Z.S.fileId].layers.findIndex(x => x.name === "ZQ"); let n = 0; for (let i = 0; i < pg.n; i++) if (pg.lay[i] === l && !(ed && ed.hp[i])) n++; return n; });
  ok(await zq() === 0, "a layer not recognised, told to hide"); await page.click('#cleanPop [data-clu="area"]'); await wait(120); ok(await zq() === 0, "…and it stays hidden whatever is measured");
  await page.click('#cleanPop [data-cla="fix0"]'); await wait(150); ok(await zq() === 1, "reset: back to what it is taken for");
  const inf = await T(() => zdTakeoff.cleanInfo()); ok(inf.other >= 1 && await T(() => /not recognised, left on/.test(document.querySelector("#cleanPop .clf").textContent)), "what was not recognised is counted and said (" + inf.other + ")");
  ok(await T(() => { const p = document.getElementById("cleanPop").getBoundingClientRect(); return p.left >= 0 && p.right <= innerWidth && p.bottom <= innerHeight; }), "the panel fits the window");

  console.log("With the drawing's edits, a reload, and back");
  await T(() => { const Z = zdTakeoff, pg = Z.cadPage(), ei = pg.ents.findIndex(r => r && r.t === "LINE" && Z.S.cadSc[Z.S.fileId].layers[r.L].name === "Wall"); Z.setTool("cadsel"); Z.cadSelSet([ei]); }); await page.keyboard.press("Escape"); await T(() => { const Z = zdTakeoff, pg = Z.cadPage(), ei = pg.ents.findIndex(r => r && r.t === "LINE" && Z.S.cadSc[Z.S.fileId].layers[r.L].name === "Wall"); Z.setTool("cadsel"); Z.cadSelSet([ei]); }); await page.keyboard.press("Delete"); await wait(250);
  const s3 = await st(); ok(s3.wall === s1.wall - 1 && s3.on, "a wall line erased in the clean view is erased, the rest as it was"); await page.click("#cleanPop [data-cla=all]").catch(() => T(() => zdTakeoff.cleanSet({on: false}))); await wait(200);
  const s4 = await st(); ok(!s4.on && s4.hp === 1 && s4.segs === s0.segs - 1 && !s4.chip && !s4.btn, "Show all: everything back but the erased line"); await page.keyboard.press("Control+z"); await wait(250); const s5 = await st(); ok(s5.hp === 0 && s5.segs === s0.segs, "Ctrl+Z: exactly as drawn");
  await T(() => zdTakeoff.cleanSet({on: true, use: "wall"})); await wait(900); await page.keyboard.press("Control+s"); await wait(700); await page.reload({waitUntil: "load"}); await page.waitForFunction(() => { const Z = window.zdTakeoff; return Z && Z.S.page && Z.S.geo && Z.S.geo[Z.S.key]; }, null, {timeout: 20000}).catch(() => 0); await wait(600);
  const s6 = await T(() => !!(zdTakeoff.S.page && zdTakeoff.cleanOf())) ? await st() : null; ok(s6 && s6.on && s6.use === "wall" && s6.dim === 0 && /Masonry/.test(s6.chip), "after a reload the drawing opens as it was left → " + JSON.stringify(s6 && s6.chip));
  console.log("A PDF: its layers, by their names");
  const pdf = async (name, layers) => { await page.setInputFiles("#fileIn", {name, mimeType: "application/pdf", buffer: layeredPdf(layers)}); await page.waitForFunction(n => { const Z = zdTakeoff, F = Z.P.proj.files.find(f => f.name === n); return F && Z.S.fileId === F.id && Z.S.page && Z.S.geo[Z.S.key]; }, name, {timeout: 15000}); await wait(400); };
  const pdfLay = () => T(() => { const S = zdTakeoff.S, cfg = S.ocgs && S.ocgs[S.fileId], c = zdTakeoff.cleanOf(); return {on: cfg ? Object.values(cfg.getGroups()).filter(g => g.visible).map(g => g.name).sort().join() : null, clean: !!(c && c.on), segs: S.geo[S.key].segs.length, chip: document.getElementById("bClean").classList.contains("on")}; });
  await pdf("layers.pdf", ["A-WALL", "A-GRID", "A-DIMS", "E-LIGHTING", "misc"]); const p0 = await pdfLay(); ok(p0.on === "A-DIMS,A-GRID,A-WALL,E-LIGHTING,misc" && !p0.clean && !p0.chip, "a layered PDF opens with every layer, though the DWG before it was left clean");
  await T(() => { const S = zdTakeoff.S; zdTakeoff.cleanSet({on: true, use: "area", off: null}); }); await wait(500); const p1 = await pdfLay(); ok(p1.on === "A-WALL,misc" && p1.chip, "Floor area: the grid, dimensions and lights go, “misc” is not known so it stays → " + p1.on);
  await T(() => zdTakeoff.cleanSet({on: true, use: "str", off: null})); await wait(400); const p2 = await pdfLay(); ok(p2.on === "A-GRID,A-WALL,misc", "Structure: the grid is back → " + p2.on);
  await T(() => zdTakeoff.cleanSet({on: false})); await wait(400); const p3 = await pdfLay(); ok(p3.on === p0.on && !p3.chip, "Show all: every layer back");
  await pdf("flat.pdf", []); const p4 = await T(() => { const r = zdTakeoff.cleanSet({on: true, use: "area"}); const c = zdTakeoff.cleanOf(); return {r, on: !!(c && c.on), t: [...document.querySelectorAll("#toast,.toast")].map(e => e.textContent).join(" ")}; }); ok(p4.r === false && !p4.on && /no layers/.test(p4.t), "a PDF without layers: says why it cannot, and hides nothing");

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close(); console.log((fail ? "FAILED " + fail + " · " : "") + pass + " passed"); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
