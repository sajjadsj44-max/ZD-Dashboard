#!/usr/bin/env node
/* Scores the app's agents on finished drawings: what they find by themselves on a copy without the answer, against the answer.

     TK_LIBS=<node_modules with pdfjs-dist, …> node tools/score/score.js <list.json> --label <name> [--root <a copy of the app>]
        [--only id,id] [--floors 1,2] [--kinds dwg,pdf,scan] [--jobs 1] [--room-min 15]

   The list and the test copies (tools/score/prep.py) stay outside the repo: they are client drawings. Results go beside the list, in
   scores/<label>/<drawing>-<floor>-<kind>.json, and all of them in scores/<label>/summary.md. Nothing is measured on the live page: the
   app is served from --root (default: this copy), and its shared learning is cut off.

   Walls    found: feet of the answer with a run of the right thickness within 3". False: feet of run with no answer there, less the
            openings: the app's own, and the gaps the answer leaves at doors and windows that it ran through (shown apart, as
            through_openings_ft: feet it did not take off). Then feet and cft by block against the bill
   Beams    found: spans with both ends within 3" and the width right. False: feet of span with no answer there
   Slabs    the outline's Sft; openings found: the two shapes share 90 % of the larger
   Rooms    the traced space that shares most with each answer: within 5 % or 3 Sft, and within 3 %. On a drawing with layers the whole-floor
            trace; on a flat PDF or a scan a click in the middle of each room (Auto area)
   Counts   door and window Nos by mark against the finished list, counted three times */
const http = require("http"), fs = require("fs"), path = require("path"), G = require("./lib.js");
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf("--" + n); return i < 0 ? d : argv[i + 1]; };
const LIST = path.resolve(argv[0] || ""), BASE = path.dirname(LIST), ROOT = path.resolve(opt("root", path.join(__dirname, "../.."))), LABEL = opt("label", "run"), OUT = path.join(BASE, "scores", LABEL);
const only = (opt("only", "") || "").split(",").filter(Boolean), fl = (opt("floors", "") || "").split(",").filter(Boolean), kinds = opt("kinds", "dwg,pdf,scan").split(","), JOBS = +opt("jobs", 1), ROOM_MIN = +opt("room-min", 15), LIBS = process.env.TK_LIBS || "";
const L = JSON.parse(fs.readFileSync(LIST, "utf8")), U = L.units === "ft" ? 1 : L.units === "mm" ? 304.8 : 12, r2 = v => v == null || !isFinite(v) ? null : Math.round(v * 100) / 100, pct = (a, b) => b > 0 ? r2(100 * a / b) : null;
let pw; try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const MIME = {".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json"};
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(ROOT, p); if (!f.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, {"Content-Type": MIME[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*"}); r.end(b); }); });

async function open(browser, url, file){
  const ctx = await browser.newContext({viewport: {width: 1500, height: 950}}); await require("../zd_unlock")(ctx);
  await ctx.route(/cdn\.jsdelivr\.net/, r => { const u = r.request().url(), js = "text/javascript", g = (p, c) => r.fulfill({path: path.join(LIBS, p), contentType: c || js, headers: {"Access-Control-Allow-Origin": "*"}});
    if (/pdf\.worker\.min\.mjs/.test(u)) return g("pdfjs-dist/build/pdf.worker.min.mjs"); if (/pdf\.min\.mjs/.test(u)) return g("pdfjs-dist/build/pdf.min.mjs"); if (/exceljs/.test(u)) return g("exceljs/dist/exceljs.min.js");
    if (/pdf-lib.*esm/.test(u)) return g("pdf-lib/dist/pdf-lib.esm.min.js"); if (/pdf-lib/.test(u)) return g("pdf-lib/dist/pdf-lib.min.js");
    let m = /@mlightcad\/libredwg-web@[^/]+\/(.+)$/.exec(u); if (m) return g("@mlightcad/libredwg-web/" + m[1], /\.wasm$/.test(m[1]) ? "application/wasm" : js);
    m = /@mlightcad\/dxf-json@[^/]+\/(.+)$/.exec(u); if (m) return g("@mlightcad/dxf-json/" + m[1]); return /tesseract/.test(u) ? r.continue() : r.abort(); });
  await ctx.route(/ntfy\.sh|geojs|raw\.githubusercontent|anthropic\.com|api\.github\.com/, r => r.abort());   // (nothing measured here may reach the team's shared learning)
  const page = await ctx.newPage(), errors = []; page.on("pageerror", e => errors.push(String(e).slice(0, 300)));
  await page.goto(url, {waitUntil: "load"}); await page.waitForFunction(() => window.zdTakeoff, null, {timeout: 30000}); await page.waitForTimeout(400);
  await page.evaluate(() => localStorage.setItem("zdTakeoffUser", "Scorer")); await page.click("#bNewProj"); await page.fill("#dlgName", "Score"); await page.click("#dlgOk"); await page.waitForTimeout(300);
  await page.setInputFiles("#fileIn", file);
  await page.waitForFunction(() => { const Z = zdTakeoff, web = [...document.querySelectorAll("#dlgBack.on #dlgF button")].find(x => x.textContent === "Read in the browser"); if (web) web.click(); return Z.S.page && Z.S.geo[Z.S.key]; }, null, {timeout: 280000});
  await page.waitForTimeout(500); if (await page.evaluate(() => document.getElementById("dlgBack").classList.contains("on"))) { await page.keyboard.press("Escape"); await page.waitForTimeout(150); }
  return {page, T: (f, a) => page.evaluate(f, a), errors, close: () => ctx.close()};
}
/* a dialog the app asks something in: answered as the person would with what it already says. Goes on until done() */
async function answer(A, start, fill, sec){
  await A.T(f => { window.__run = {done: false}; Promise.resolve().then(() => (0, eval)("(" + f + ")")()).then(r => { window.__run = {done: true, r: r === undefined ? null : r}; }, e => { window.__run = {done: true, err: String(e && e.message || e)}; }); }, start.toString());
  const t0 = Date.now();
  for (;;) { const s = await A.T(() => ({d: window.__run.done, err: window.__run.err, on: document.getElementById("dlgBack").classList.contains("on"), h: (document.getElementById("dlgH") || document.querySelector("#dlgBack h3") || {}).textContent || ""}));
    if (s.d) return s.err ? {err: s.err} : {}; if (s.on) { await A.T(fill || (() => {})); await A.page.click("#dlgOk"); }
    if (Date.now() - t0 > (sec || 240) * 1000) return {err: "not done in " + (sec || 240) + " s"}; await A.page.waitForTimeout(s.on ? 400 : 250); }
}
/* what is on the page now, in the drawing's own units */
const dump = A => A.T(() => { const Z = zdTakeoff, P = Z.P.proj; return P.conds.map(c => { const T = Z.condTotals(c); return {id: c.id, name: c.name, type: c.type, unit: c.unit, t: +c.t || 0, h: +c.h || 0, key: c.blockKey || "", group: c.group || "", net: T.net, gross: T.gross, items: P.items.filter(i => i.cond === c.id).map(i => ({kind: i.kind, shape: i.shape || "", pts: i.pts, label: i.label || "", bw: i.bw || 0, st: (i.ver || {}).st || "", note: i.note || (i.ver || {}).note || "", ow: i.ow || 0, oh: i.oh || 0, room: i.room || ""}))}; }); });
const say = A => A.T(() => ((document.getElementById("aiLog") || {}).innerText || "").slice(-1500));

async function setup(A, d, f, kind, map){
  if (kind === "dwg") { const m = await A.T(() => { const Z = zdTakeoff, sc = Z.S.cadSc[Z.S.fileId].pages[0]; return Object.assign({k: sc.k, pt: sc.ptPerFt}, sc.map); });
    const k = 72 * m.uIn / m.den; return {to: p => [m.x0 + (p[0] - m.ox) / k, m.y1 - (p[1] - m.oy) / k], from: p => [m.ox + (p[0] - m.x0) * k, m.oy + (m.y1 - p[1]) * k], ptPerFt: m.pt}; }
  await A.T(k => { const Z = zdTakeoff; Z.P.proj.scales[Z.S.key] = {ptPerFt: k, how: "calibrated", text: "set by the scorer", verified: true}; Z.refresh && Z.refresh(); }, map.k * U);
  return {to: p => [map.x0 + (p[0] - map.dx) / map.k, map.y0 + (map.h + map.dy - p[1]) / map.k], from: p => [map.dx + (p[0] - map.x0) * map.k, map.h + map.dy - (p[1] - map.y0) * map.k], ptPerFt: map.k * U};
}
const inWin = (w, p) => p[0] >= w[0] && p[0] <= w[2] && p[1] >= w[1] && p[1] <= w[3], mid = P => { const b = G.box(P); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
const ansOf = d => { const A = G.readAnswers(fs.readFileSync(path.join(BASE, d.dir, "ans.tsv"), "latin1")); return A.map(a => Object.assign(a, {how: d.answer[a.layer] || {}})); };
const ft = v => r2(v / U), sft = v => r2(v / U / U), at = p => [r2(p[0] / U), r2(p[1] / U)];

const colsOf = (d, f) => { const p = path.join(BASE, d.dir, "ref.tsv"); return fs.existsSync(p) ? G.readAnswers(fs.readFileSync(p, "latin1")).filter(a => inWin(f.win, a.pts[0])).flatMap(a => G.segsOf(a.pts, a.closed)) : []; };

const RUN = {
  counts: async (A, d, kind) => kind === "scan" ? readScan(A) : {},
  walls: async (A, d, kind) => { const F = Object.assign({floor: 12, slab: 12 * (12 - d.wall.height)}, d.wall);
    const r = await answer(A, () => zdTakeoff.blockMasonryDialog(), new Function(`const s = (i, v) => { const e = document.getElementById(i); if (e) e.value = v; }; s("bmF", "${F.floor}"); s("bmS", "${+F.slab.toFixed(3)}"); s("bmBD", "0"); const m = document.getElementById("bmMat"); if (m && !m.value) m.value = "${d.wall.mat || "block"}";`), kind === "scan" ? 420 : 240); return r; },
  beams: async (A, d, kind) => { if (kind === "scan") { const e = await readScan(A); if (e) return e; } return A.T(async () => { const r = await zdTakeoff.beamsAgent({page: true}); return r && r.error ? {err: r.error} : {}; }); },
  slabs: async (A, d, kind) => { const run = await A.T(() => !!zdTakeoff.slabsRun); if (kind === "scan" && !run) { const e = await readScan(A); if (e) return e; } return A.T(async () => { const r = await (zdTakeoff.slabsRun || zdTakeoff.slabsAgent)({page: true}); return r && r.error ? {err: r.error} : {gaps: r.gaps, skipped: r.skipped}; }); },
  rooms: async (A, d, kind, M, floors, ANS) => {
    if (kind === "dwg") { const errs = [];
      for (const f of floors) { const a = M.from([f.win[0], f.win[3]]), b = M.from([f.win[2], f.win[1]]);
        const r = await A.T(async ([a, b]) => { const Z = zdTakeoff, S = Z.S, st = document.getElementById("stage"), s = Math.min(st.clientWidth / (b[0] - a[0]), st.clientHeight / (b[1] - a[1])); S.view = {s, tx: st.clientWidth / 2 - (a[0] + b[0]) / 2 * s, ty: st.clientHeight / 2 - (a[1] + b[1]) / 2 * s}; Z.applyView();
          const k0 = new Set(Z.P.proj.items.map(i => i.id)), keep = Z.P.proj.items.slice(); Z.P.proj.items = []; const r = await Z.traceFloorTakeoff({replace: true}); Z.P.proj.items = keep.concat(Z.P.proj.items.filter(i => !k0.has(i.id))); return r && r.err; }, [a, b]);
        if (r) errs.push(f.id + ": " + r); }
      return errs.length ? {err: errs.join("; ")} : {}; }
    const f = floors[0], at = ANS.filter(x => x.closed && inWin(f.win, mid(x.pts))).map(x => M.from(G.inside(x.pts))), t0 = Date.now(); let n = 0;
    await A.T(() => { const c = {id: "SCORE", name: "Rooms", type: "area", unit: "Sft", color: "#2a78d6", sw: 2, h: "", t: "", faces: 1, dedMin: 0}; zdTakeoff.P.proj.conds.push(c); zdTakeoff.S.cond = "SCORE"; });
    for (const p of at) { if (Date.now() - t0 > ROOM_MIN * 60000) break; n++;
      await A.T(async p => { const Z = zdTakeoff; Z.S.cond = "SCORE"; try { await Promise.race([Z.autoAt(p), new Promise(r => setTimeout(r, 30000))]); } catch (e) {} Z.S.autoBusy = false; }, p); }
    return n < at.length ? {err: "stopped after " + n + " of " + at.length + " rooms (" + ROOM_MIN + " min)"} : {}; }
};
async function readScan(A){   // its lines (and words) read first, as the app offers
  await A.T(() => { window.__rd = false; zdTakeoff.blockMasonryDialog().then(() => { window.__rd = true; }, () => { window.__rd = true; }); }); const t0 = Date.now();
  for (;;) { const s = await A.T(() => ({m: !!document.getElementById("bmF") && document.getElementById("dlgBack").classList.contains("on"), v: !!document.getElementById("vlD") && document.getElementById("dlgBack").classList.contains("on"), d: window.__rd}));
    if (s.m) { await A.page.keyboard.press("Escape"); await A.page.waitForTimeout(200); return null; } if (s.d) return {err: "the scan's lines were not read"}; if (s.v) { await A.page.click("#dlgOk"); await A.page.waitForTimeout(400); }
    if (Date.now() - t0 > 420000) return {err: "the scan's lines were not read in 7 min"}; await A.page.waitForTimeout(400); }
}

const SCORE = {
  walls: (d, f, ANS, C, M) => { const tol = G.TOL_IN / 12 * U, A = ANS.filter(a => a.how.t && inWin(f.win, a.pts[0])).flatMap(a => G.segsOf(a.pts, a.closed).map(([p, q]) => ({a: p, b: q, t: a.how.t, h: !!a.how.hollow})));
    const W = C.filter(c => c.type === "linear" && c.t > 0), nom = t => t * 12 < 5 ? 4 : t * 12 < 7 ? 6 : t * 12 < 9 ? 8 : Math.round(t * 12), B = [], cutB = []; let nOpen = 0;
    W.forEach(c => { const cuts = c.items.filter(i => i.kind === "open" && !/^Beam/.test(i.label)).map(i => i.pts.map(M.to)); nOpen += cuts.length;
      c.items.filter(i => i.kind === "shape").forEach(i => G.segsOf(i.pts.map(M.to)).forEach(([p, q]) => { const o = {a: p, b: q, t: nom(c.t), key: c.key}; B.push(o); G.cutRun(p, q, cuts, tol).forEach(([x, y]) => cutB.push(Object.assign({}, o, {a: x, b: y}))); })); });
    const same = (x, y) => x.t === y.t, got = G.coverage(A, B, tol, same), any = G.coverage(A, B, tol), fa = G.coverage(cutB, A, tol, same), fany = G.coverage(cutB, A, tol), by = {}, gap = G.splitOpenings(fany.miss, A, colsOf(d, f), U), thru = gap.open.reduce((s, e) => s + e.to - e.from, 0);
    const inGap = e => gap.open.some(g => g.a === e.a && g.b === e.b && g.t === e.t && g.key === e.key && e.from < g.to && e.to > g.from), over = e => gap.open.filter(g => g.a === e.a && g.b === e.b && g.t === e.t && g.key === e.key).reduce((s, g) => s + Math.max(0, Math.min(e.to, g.to) - Math.max(e.from, g.from)), 0), run = fa.len - thru, bad = fa.miss.reduce((s, e) => s + (e.to - e.from) - over(e), 0), badAny = gap.rest.reduce((s, e) => s + e.to - e.from, 0);
    const kOf = s => s.t + (s.h ? "h" : ""), blk = {"4": "4", "6": "6", "8": "8i", "8h": "8e"};
    [...new Set(A.map(kOf))].sort().forEach(k => { const X = A.filter(a => kOf(a) === k), g = G.coverage(X, B, tol, same), cl = G.coverage(X, B.filter(b => b.key === blk[k]), tol, same), cft = W.filter(c => c.key === blk[k]).reduce((s, c) => s + c.net, 0), bill = f.bill && f.bill.cft && f.bill.cft[k];
      by[k] = {answer_ft: ft(g.len), found_pct: pct(g.hit, g.len), right_block_pct: pct(cl.hit, cl.len), run_ft: ft(cutB.filter(b => b.key === blk[k]).reduce((s, b) => s + G.dist(b.a, b.b), 0)), net_cft: r2(cft), bill_cft: bill || null, cft_error_pct: bill ? pct(cft - bill, bill) == null ? r2(100 * (cft - bill) / bill) : r2(100 * (cft - bill) / bill) : null}; });
    const bt = f.bill && f.bill.cft ? Object.values(f.bill.cft).reduce((a, b) => a + b, 0) : 0, ct = W.filter(c => c.key).reduce((s, c) => s + c.net, 0);
    return {found_pct: pct(got.hit, got.len), false_pct: pct(bad, run), error_pct: got.len ? r2(100 * (run - got.len) / got.len) : null, answer: ft(got.len) + " ft", run: ft(run) + " ft", through_openings: gap.open.length, through_openings_ft: ft(thru), false_with_openings_pct: pct(fa.len - fa.hit, fa.len), found_any_thickness_pct: pct(any.hit, any.len), false_any_thickness_pct: pct(badAny, run), net_cft: r2(ct), bill_cft: r2(bt) || null, cft_error_pct: bt ? r2(100 * (ct - bt) / bt) : null, openings: nOpen, by,
      missed: list(got.miss), extra: list(fa.miss.filter(e => !inGap(e))), through: list(gap.open)}; },
  counts: () => ({}),
  beams: (d, f, ANS, C, M) => { const tol = G.TOL_IN / 12 * U, mx = (d.maxLenFt || 1e9) * U, A = ANS.filter(a => a.how.w && inWin(f.win, a.pts[0])).flatMap(a => G.segsOf(a.pts, a.closed).map(([p, q]) => ({a: p, b: q, t: a.how.w}))).filter(s => G.dist(s.a, s.b) <= mx);
    const B = C.filter(c => c.type === "linear").flatMap(c => c.items.filter(i => i.kind === "shape").map(i => ({i, w: (i.bw || c.t) * 12}))).flatMap(({i, w}) => G.segsOf(i.pts.map(M.to)).map(([p, q]) => ({a: p, b: q, t: w}))).filter(s => inWin(f.win, s.a));
    const same = (x, y) => Math.abs(x.t - y.t) <= 1, P = G.pairEnds(A, B, tol, same), g = G.coverage(A, B, tol, same), fa = G.coverage(B, A, tol, same), fd = new Set(P.map(p => p[0]));
    return {found_pct: pct(P.length, A.length), false_pct: pct(fa.len - fa.hit, fa.len), error_pct: g.len ? r2(100 * (fa.len - g.len) / g.len) : null, answer: A.length + " spans, " + ft(g.len) + " ft", run: B.length + " spans, " + ft(fa.len) + " ft", covered_pct: pct(g.hit, g.len),
      missed: A.filter((_, i) => !fd.has(i)).sort((x, y) => G.dist(y.a, y.b) - G.dist(x.a, x.b)).slice(0, 60).map(s => ({from: at(s.a), to: at(s.b), ft: ft(G.dist(s.a, s.b)), w: s.t})), extra: list(fa.miss)}; },
  slabs: (d, f, ANS, C, M) => { const mine = r => ANS.filter(a => a.how.role === r && a.closed && inWin(f.win, mid(a.pts))).map(a => a.pts), O = mine("outline"), D = mine("opening");
    const I = C.filter(c => c.type === "area").flatMap(c => c.items.map(i => Object.assign({}, i, {q: poly(i).map(M.to)}))).filter(i => i.q.length > 2 && inWin(f.win, mid(i.q))), S = I.filter(i => i.kind === "shape").map(i => i.q), X = I.filter(i => i.kind === "ded").map(i => i.q), sum = Q => Q.reduce((a, q) => a + G.area(q), 0);
    const sh = O.reduce((a, o) => a + S.reduce((b, s) => b + G.shared(o, s, 400), 0), 0), P = G.pairShapes(D, X, 0.9), fd = new Set(P.map(p => p.i)), fx = new Set(P.map(p => p.j)), cov = D.map(o => X.reduce((a, x) => a + G.shared(o, x), 0)), net = sum(O) - sum(D), nx = sum(S) - sum(X);
    return {found_pct: pct(P.length, D.length), false_pct: pct(X.reduce((a, x) => a + Math.max(0, G.area(x) - D.reduce((b, o) => b + G.shared(o, x), 0)), 0), sum(X)), error_pct: S.length ? r2(100 * (nx - net) / net) : null, answer: sft(net) + " Sft net", run: S.length ? sft(nx) + " Sft net" : "none", outline_error_pct: S.length ? r2(100 * (sum(S) - sum(O)) / sum(O)) : null, outline_shared_pct: pct(sh, Math.max(sum(S), sum(O))),
      openings: D.length, openings_run: X.length, openings_sft: sft(sum(D)), openings_run_sft: sft(sum(X)), openings_sft_covered_pct: pct(cov.reduce((a, b) => a + b, 0), sum(D)),
      missed: D.map((o, i) => ({i, at: at(mid(o)), sft: sft(G.area(o)), covered_pct: pct(cov[i], G.area(o))})).filter(o => !fd.has(o.i)).sort((a, b) => b.sft - a.sft).slice(0, 60), extra: X.map((x, j) => ({j, at: at(mid(x)), sft: sft(G.area(x))})).filter(x => !fx.has(x.j)).sort((a, b) => b.sft - a.sft).slice(0, 60)}; },
  rooms: (d, f, ANS, C, M) => { const A = ANS.filter(a => a.closed && inWin(f.win, mid(a.pts))), I = C.filter(c => c.type === "area" && !/overall|threshold/i.test(c.name)).flatMap(c => c.items.filter(i => i.kind === "shape").map(i => ({q: poly(i).map(M.to), label: i.label, st: i.st, c: c.name}))).filter(i => i.q.length > 2 && inWin(f.win, mid(i.q)));
    const P = G.pairShapes(A.map(a => a.pts), I.map(i => i.q), 0.3), m = new Map(P.map(p => [p.i, p])), rows = A.map((a, i) => { const p = m.get(i), ar = G.area(a.pts); return {i, kind: a.how.kind || "", at: at(mid(a.pts)), sft: sft(ar), run: p ? sft(ar + p.da) : null, share: p ? r2(p.share) : 0, as: p ? I[p.j].label : "", st: p ? I[p.j].st : ""}; });
    const ok5 = r => r.run != null && (Math.abs(r.run - r.sft) <= 0.05 * r.sft || Math.abs(r.run - r.sft) <= 3), ok3 = r => r.run != null && Math.abs(r.run - r.sft) <= 0.03 * r.sft, tot = rows.reduce((a, r) => a + r.sft, 0), got = rows.reduce((a, r) => a + (r.run || 0), 0), used = new Set(P.map(p => p.j)), by = {};
    rows.forEach(r => { const b = by[r.kind] = by[r.kind] || {rooms: 0, within5: 0, within3: 0}; b.rooms++; if (ok5(r)) b.within5++; if (ok3(r)) b.within3++; });
    return {found_pct: pct(rows.filter(ok5).length, rows.length), false_pct: null, error_pct: got ? r2(100 * (got - tot) / tot) : null, answer: rows.length + " rooms, " + r2(tot) + " Sft", run: P.length + " matched, " + r2(got) + " Sft", within_5pct_or_3sft: rows.filter(ok5).length, within_3pct: rows.filter(ok3).length, within_3pct_pct: pct(rows.filter(ok3).length, rows.length), wrong_but_verified: rows.filter(r => r.run != null && !ok5(r) && /^(dims|checked|manual|two)/.test(r.st)).length,
      not_in_answer: I.length - used.size, by, missed: rows.filter(r => !ok5(r)).sort((a, b) => Math.abs((b.run || 0) - b.sft) - Math.abs((a.run || 0) - a.sft)).slice(0, 80), extra: I.filter((_, j) => !used.has(j)).map(i => ({at: at(mid(i.q)), sft: sft(G.area(i.q)), as: i.label})).sort((a, b) => b.sft - a.sft).slice(0, 40)}; }
};
function poly(i){ if (/rect/i.test(i.shape) && i.pts.length === 2) { const [a, b] = i.pts; return [a, [b[0], a[1]], b, [a[0], b[1]]]; } const P = i.pts.slice(); if (P.length > 3 && G.dist(P[0], P[P.length - 1]) < 1e-6) P.pop(); return P; }
function list(M){ const o = M.map(s => { const n = G.dist(s.a, s.b), p = v => [s.a[0] + (s.b[0] - s.a[0]) * v / n, s.a[1] + (s.b[1] - s.a[1]) * v / n]; return {from: at(p(s.from)), to: at(p(s.to)), ft: ft(s.to - s.from), t: r2(s.t)}; }).filter(s => s.ft >= 0.5).sort((a, b) => b.ft - a.ft); return o.slice(0, 150); }

async function counts(A, d, f, M){   // the doors, windows and ventilators by mark, three times over. d.openings: the door schedule a person would have filled in ({mark: [w, h] ft}); d.places: a list of where each one is ({floor: [{x, y, w}]}, in the drawing's units)
  if (d.openings) await A.T(O => { const P = zdTakeoff.P.proj; P.openings = Object.entries(O).map(([mark, [w, h]], i) => ({id: "sO" + i, mark, type: /^W/i.test(mark) ? "window" : /^V/i.test(mark) ? "vent" : "door", w, h: h || 7, qty: 0})); }, d.openings);
  const run = () => A.T(async () => { const Z = zdTakeoff; for (const w of ["DOORS", "WINDOWS", "VENT"]) { try { await Z.agentCount(w, "page", "mark"); } catch (e) {} } const o = {}; Z.P.proj.conds.filter(c => c.type === "count").forEach(c => { const n = Z.P.proj.items.filter(i => i.cond === c.id && i.kind === "shape").reduce((a, i) => a + i.pts.length, 0); const m = c.name.replace(/''/g, '"'); if (n) o[m] = (o[m] || 0) + n; }); return o; });
  const a = await run(); await run(); const c = await run(), B = (f.bill || {}).nos || {}, skip = new Set(f.skip || []); [a, c].forEach(o => Object.keys(o).forEach(k => { if (skip.has(k)) delete o[k]; })); const marks = [...new Set(Object.keys(B).concat(Object.keys(a)))].sort();
  const tot = Object.values(B).reduce((x, y) => x + y, 0), n = Object.values(a).reduce((x, y) => x + y, 0), hit = marks.reduce((x, m) => x + Math.min(B[m] || 0, a[m] || 0), 0);
  let place = {}; if (d.places) { const Q0 = JSON.parse(fs.readFileSync(path.join(BASE, d.places)))[f.id] || [], C = await dump(A), P = C.filter(q => q.type === "count" && B[q.name.replace(/''/g, '"')] != null).flatMap(q => q.items.filter(i => i.kind === "shape").flatMap(i => i.pts.map(M.to))), V = new Map(), pr = [], a1 = new Set(), b1 = new Set();   // each door of the list with its nearest mark within 5 ft, one to one
    Q0.forEach(q => P.forEach(p => { const K = Math.round((q.x - p[0]) / 6) + "," + Math.round((q.y - p[1]) / 6); V.set(K, (V.get(K) || 0) + 1); })); const [ox, oy] = (([...V].sort((x, y) => y[1] - x[1])[0] || ["0,0"])[0]).split(",").map(v => v * 6), Q = Q0.map(q => ({x: q.x - ox, y: q.y - oy, w: q.w}));   // (the list can come from a copy of the plan drawn elsewhere: the shift most of them agree on)
    Q.forEach((q, i) => P.forEach((p, j) => { const e = Math.hypot(p[0] - q.x, p[1] - q.y); if (e < 5 * U) pr.push([e, i, j]); })); pr.sort((x, y) => x[0] - y[0]).forEach(([, i, j]) => { if (!a1.has(i) && !b1.has(j)) { a1.add(i); b1.add(j); } }); place = {doors_listed: Q.length, doors_at_their_place: a1.size, marks_at_no_listed_door: P.length - b1.size, missed: Q.filter((_, i) => !a1.has(i)).map(q => ({at: at([q.x, q.y]), w: q.w})), extra: P.filter((_, j) => !b1.has(j)).map(p => at(p))}; }
  return {found_pct: pct(hit, tot), false_pct: n ? pct(n - hit, n) : null, error_pct: tot ? r2(100 * (n - tot) / tot) : null, answer: tot + " Nos, " + Object.keys(B).length + " marks", run: n + " Nos", marks_right: marks.filter(m => B[m] != null && B[m] === (a[m] || 0)).length, marks: Object.keys(B).length, same_three_times: JSON.stringify(a) === JSON.stringify(c), rows: marks.map(m => ({mark: m, bill: B[m] == null ? null : B[m], counted: a[m] || 0})), ...place};
}

async function job(browser, url, d, kind, floors){
  const ANS = ansOf(d), maps = fs.existsSync(path.join(BASE, d.dir, "maps.json")) ? JSON.parse(fs.readFileSync(path.join(BASE, d.dir, "maps.json"))) : {}, t0 = Date.now(), res = [];
  const file = path.join(BASE, d.dir, kind === "dwg" ? "q.dwg" : floors[0].id + (kind === "scan" ? "-scan" : "") + ".pdf"); if (!fs.existsSync(file)) return floors.map(f => ({d, f, kind, r: {err: "no test copy: run tools/score/prep.py"}}));
  let A; try { A = await open(browser, url, file); const M = await setup(A, d, floors[0], kind, maps[floors[0].id]), t1 = Date.now(), e = await RUN[d.element](A, d, kind, M, floors, ANS) || {}, C = await dump(A), log = await say(A), had = await A.T(() => { const Z = zdTakeoff, S = Z.S, g = S.geo[S.key] || {segs: []}, sc = Z.P.proj.scales[S.key] || {}; return {lines: g.segs.length, scan_lines: g.vec ? g.segs.length - (g.vec0 || 0) : 0, words: (S.texts[S.key] || []).length, pt_per_ft: +(+sc.ptPerFt || 0).toFixed(4), scale_from: sc.how || ""}; }), t2 = Date.now();
    for (const f of floors) { const r = SCORE[d.element](d, f, ANS, C, M); if (e.err) r.err = e.err; if (e.gaps && e.gaps.length) r.gaps = e.gaps; r.said = log.slice(-700); r.page = had; r.sec = {open: Math.round((t1 - t0) / 1000), run: Math.round((t2 - t1) / 1000)}; r.ptPerFt = r2(M.ptPerFt); r.page_errors = A.errors.slice(0, 3); res.push({d, f, kind, r}); }
    if (d.element === "counts") Object.assign(res[0].r, await counts(A, d, floors[0], M));
    if (process.env.SHOT) { await A.page.screenshot({path: path.join(OUT, d.id + "-" + floors[0].id + "-" + kind + ".png")}); }
  } catch (x) { floors.filter(f => !res.some(q => q.f === f)).forEach(f => res.push({d, f, kind, r: {err: "scorer: " + String(x.message || x).split("\n")[0].slice(0, 300)}})); } finally { if (A) await A.close().catch(() => {}); }
  res.forEach(({d, f, kind, r}) => { const n = `${d.id}-${f.id}-${kind}`; fs.writeFileSync(path.join(OUT, n + ".json"), JSON.stringify(Object.assign({drawing: d.id, element: d.element, floor: f.id, set: f.set, kind}, r), null, 1)); console.log(`${n.padEnd(26)} ${String(f.set).padEnd(7)} found ${r.found_pct} %  false ${r.false_pct} %  error ${r.error_pct} %  ${r.answer || ""} | ${r.run || ""}  ${r.sec ? r.sec.open + "+" + r.sec.run + " s" : ""}${r.err ? "  — " + r.err.slice(0, 160) : ""}`); });
  return res;
}
function summary(){   // every result of this label so far -> summary.md
  const R = fs.readdirSync(OUT).filter(f => /\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(OUT, f)))), v = x => x == null ? "–" : x, o = [`# Scores: ${LABEL}`, "", "| Drawing | Floor | Set | From | Found % | False % | Total error % | Answer | App | Note |", "|---|---|---|---|---|---|---|---|---|---|"];
  const ord = {dwg: 0, pdf: 1, scan: 2}; R.sort((a, b) => a.drawing.localeCompare(b.drawing) || ord[a.kind] - ord[b.kind] || String(a.floor).localeCompare(String(b.floor), undefined, {numeric: true}));
  R.forEach(r => o.push(`| ${r.drawing} | ${r.floor} | ${r.set} | ${r.kind} | ${v(r.found_pct)} | ${v(r.false_pct)} | ${v(r.error_pct)} | ${v(r.answer)} | ${v(r.run)} | ${r.err ? r.err.replace(/\|/g, "/").slice(0, 140) : r.element === "walls" ? `cft ${v(r.cft_error_pct)} %; any thickness ${v(r.found_any_thickness_pct)} %; ran through ${v(r.through_openings_ft)} ft of openings` : r.element === "counts" ? `${v(r.marks_right)} of ${v(r.marks)} marks right; ${r.same_three_times ? "the same" : "NOT the same"} three times${r.doors_listed ? `; ${r.doors_at_their_place} of ${r.doors_listed} at their place` : ""}` : r.element === "slabs" ? `outline ${v(r.outline_error_pct)} %; opening Sft covered ${v(r.openings_sft_covered_pct)} %` : r.element === "beams" ? `length covered ${v(r.covered_pct)} %` : `within 3 %: ${v(r.within_3pct)}`} |`)); fs.writeFileSync(path.join(OUT, "summary.md"), o.join("\n") + "\n");
}
if (require.main === module) srv.listen(0, "127.0.0.1", async () => { fs.mkdirSync(OUT, {recursive: true}); const url = `http://127.0.0.1:${srv.address().port}/takeoff/`, Q = [];
  L.drawings.filter(d => !only.length || only.includes(d.id)).forEach(d => { const F = d.floors.filter(f => !fl.length || fl.includes(f.id)); if (!F.length) return; kinds.forEach(k => { if (k === "dwg") Q.push([d, k, F]); else F.forEach(f => Q.push([d, k, [f]])); }); });
  const browser = await pw.chromium.launch(); let i = 0; await Promise.all(Array.from({length: Math.max(1, JOBS)}, async () => { while (i < Q.length) { const q = Q[i++]; await job(browser, url, ...q); summary(); } })); await browser.close(); srv.close(); });
