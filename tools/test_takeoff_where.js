#!/usr/bin/env node
/* Browser tests for the agents' "Where" list and a run in a box, on a sheet with two plans side by side (tools/takeoff_fixture.js, two:
   bed room + store, and 300 pt to the right the same plan as office + pantry). An agent run on one plan's box:
     - finds and reports only what is in the box (rooms, wall length, tags)
     - leaves the other plan's walls, tags and finishes as they are, however often it is run
     - keeps the part of an earlier wall that crosses the box's edge
     - is taken back by "undo the last AI measurement"

     python3 -m http.server 8765 &            # from the repo root
     TK_LIBS=<dir with pdfjs-dist/> node tools/test_takeoff_where.js
*/
const path = require("path");
let pw; try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const {makePdf, GEOM: G} = require("./takeoff_fixture.js");
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/", LIBS = process.env.TK_LIBS || "";
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log("  ✓ " + m); } else { fails++; console.log("  ✗ " + m); } }, near = (a, b, t) => Math.abs(a - b) <= (t == null ? 0.02 : t);

(async () => {
  if (!LIBS) { console.log("TK_LIBS must hold pdfjs-dist — see the header"); process.exit(2); }
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({viewport: {width: 1440, height: 900}}); await require("./zd_unlock")(ctx);
  await ctx.route(/cdn\.jsdelivr\.net/, r => {
    const u = r.request().url(), H = {"Access-Control-Allow-Origin": "*"};
    if (/pdf\.worker\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.worker.min.mjs"), contentType: "text/javascript", headers: H});
    if (/pdf\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.min.mjs"), contentType: "text/javascript", headers: H});
    return r.abort();
  });
  const page = await ctx.newPage(), errors = []; page.on("pageerror", e => errors.push(String(e)));
  const T = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms || 150);
  await page.goto(URL, {waitUntil: "load"}); await wait(600);
  await page.click("#bNewProj"); await page.fill("#dlgName", "Where"); await page.click("#dlgOk"); await wait(400);
  await page.setInputFiles("#fileIn", {name: "two-plans.pdf", mimeType: "application/pdf", buffer: makePdf({two: true})});
  await page.waitForFunction(() => zdTakeoff.S.page && zdTakeoff.P.proj.scales[zdTakeoff.S.key] && zdTakeoff.S.geo[zdTakeoff.S.key], null, {timeout: 20000});
  const H = 595, box = dx => [G.X0 - 6 + dx, H - G.oy1 - 6, G.ox1 + 6 + dx, H - G.Y0 + 6], A = box(0), B = box(300);   // round each plan, page units (y down)
  await T(() => { const Z = zdTakeoff, S = Z.S; Z.P.proj.scales[S.key].verified = true;
    window.W = {wipe: () => { Z.P.proj.items = []; Z.P.proj.conds = []; Z.P.proj.aiRuns = []; Z.refresh(); },
      ft: (r, f) => { const k = Z.P.proj.scales[S.key].ptPerFt; let s = 0; Z.P.proj.items.filter(i => i.kind === "shape" && (Z.P.proj.conds.find(c => c.id === i.cond) || {}).type === "linear" && (!f || f(i))).forEach(i => { for (let n = 1; n < i.pts.length; n++) { const m = [(i.pts[n][0] + i.pts[n - 1][0]) / 2, (i.pts[n][1] + i.pts[n - 1][1]) / 2]; if (!r || (m[0] >= r[0] && m[0] <= r[2])) s += Math.hypot(i.pts[n][0] - i.pts[n - 1][0], i.pts[n][1] - i.pts[n - 1][1]) / k; } }); return +s.toFixed(3); },
      walls: r => Z.areaRun("walls", r, () => Z.wallsAgent({t: 0.75, page: true, bridge: 6}))}; });

  console.log("walls: one plan at a time");
  let r = await T(async ([A, B]) => { const o = {}; W.wipe(); zdTakeoff.wallsAgent({t: 0.75, page: true, bridge: 6}); o.all = W.ft(); o.allA = W.ft(A); W.wipe();
    o.a = await W.walls(A); o.a1 = W.ft(A); o.b0 = W.ft(B); o.b = await W.walls(B); o.a2 = W.ft(A); o.b2 = W.ft(B); await W.walls(A); o.a3 = W.ft(A); o.b3 = W.ft(B); o.n = zdTakeoff.P.proj.conds.length;
    zdTakeoff.undoAgentRun(); o.a4 = W.ft(A); o.b4 = W.ft(B); return o; }, [A, B]);
  const per = 2 * ((G.ox1 - G.X0) / 9 - 0.75 + (G.oy1 - G.Y0) / 9 - 0.75);   // the outer wall on its centre line
  ok(near(r.allA, per) && near(r.all, 2 * per), `whole page: both plans, ${r.all} ft = 2 × ${per.toFixed(3)} by hand`);
  ok(near(r.a1, per) && r.b0 === 0 && near(r.a.total_length_ft, per) && r.a.scope === "box", `boxed on the first plan: ${r.a1} ft there, none on the second; the report says ${r.a.total_length_ft} ft, not the page's`);
  ok(near(r.a2, per) && near(r.b2, per) && near(r.b.total_length_ft, per), `then the second plan's box: the first keeps its ${r.a2} ft; the report says the second's ${r.b.total_length_ft} ft`);
  ok(near(r.a3, per) && near(r.b3, per) && r.n === 1, "the first again: nothing twice, nothing lost, one condition");
  ok(near(r.a4, per) && near(r.b4, per), "undo the last AI measurement: the first plan's earlier walls are back, the second's untouched");

  console.log("a wall across the box's edge");
  r = await T(async ([A]) => { const Z = zdTakeoff, half = [A[0], A[1], (A[0] + A[2]) / 2, A[3]], o = {}; W.wipe(); await W.walls(A); o.w0 = W.ft(); const h = await W.walls(half); o.w1 = W.ft(); o.h = h.total_length_ft; o.in = +Z.P.proj.items.reduce((s, i) => s + Z.clipOut(i.pts, half).length, 0); W.wipe(); await W.walls(half); o.only = W.ft(); return o; }, [A]);
  ok(near(r.w0, r.w1), `run again in a box over half of the plan: still ${r.w1} ft in all (${r.w0} before)`);
  ok(near(r.h, r.only) && r.h < r.w0 && r.in > 0, `its report says the ${r.h} ft inside the box`);
  r = await T(async () => { W.wipe(); const x = await zdTakeoff.areaRun("walls", [600, 20, 700, 60], () => zdTakeoff.wallsAgent({t: 0.75, page: true})); return {e: x.error, c: zdTakeoff.P.proj.conds.length, n: zdTakeoff.P.proj.items.length}; });
  ok(/inside the boxed area/.test(r.e || "") && !r.c && !r.n, "a box with no walls in it: said, and no empty condition made → " + r.e);

  console.log("block masonry: a plan at a time");
  r = await T(async ([A, B]) => { const Z = zdTakeoff, S = Z.S, k = Z.P.proj.scales[S.key].ptPerFt, o = {}, opt = {floor: 12, slab: 7.5, beamD: 21, beam: {"4": 5, "8i": 0, "8e": 0}, tags: {}, page: true}, go = r => Z.areaRun("Block masonry", r, () => Z.blockMasonryAgent(opt)), sum = x => x.rows.reduce((a, q) => a + q.run_ft, 0), cft = x => +x.rows.reduce((a, q) => a + q.net_cft, 0).toFixed(1); W.wipe();
    const seg = S.geo[S.key].segs; o.n = seg.length; const a = await go(A); if (a.error) return {err: a.error}; const a1 = W.ft(A), b = await go(B); o.a = [sum(a), cft(a), a.scope]; o.b = [sum(b), cft(b), b.scope]; o.keep = [a1, W.ft(A), W.ft(B)]; o.dd = Z.P.proj.items.filter(i => i.label === "Beam D/d").length;
    Z.P.proj.items.filter(i => i.label === "Beam D/d").forEach(i => { i.qa = "checked"; }); o.all = cft(Z.blockMasonryAgent(opt)); return o; }, [A, B]);
  if (r.err) ok(false, "block masonry: " + r.err);
  else { ok(r.a[2] === "box" && near(r.a[0], r.b[0], 0.15) && near(r.a[1], r.b[1], 0.3) && r.a[1] > 0, `the same plan twice: ${r.a[0]} ft, ${r.a[1]} cft reported for the first box, ${r.b[0]} ft, ${r.b[1]} cft for the second — not both together`);
    ok(near(r.keep[0], r.keep[1]) && near(r.keep[1], r.keep[2]) && r.dd === 2, `the first plan keeps its ${r.keep[1]} ft, and each plan has its own beam deduction`); }

  console.log("tags");
  r = await T(async ([A, B]) => { const Z = zdTakeoff, S = Z.S, old = S.texts[S.key], t = (s, x, y) => ({s, x, y, w: 8, h: 6}), n = m => { const c = Z.P.proj.conds.find(q => q.name === m); return c ? Z.P.proj.items.filter(i => i.cond === c.id).reduce((a, i) => a + i.pts.length, 0) : 0; }, o = {}; W.wipe();
    S.texts[S.key] = [t("D1", A[0] + 30, A[1] + 40), t("D1", A[0] + 90, A[1] + 40), t("D2", A[0] + 60, A[1] + 90), t("D1", B[0] + 40, B[1] + 50), t("W1", B[0] + 90, B[1] + 90)];
    const a = await Z.areaRun("count tags", A, () => Z.agentCount("", "page")); o.a = a.counts; o.a1 = [n("D1"), n("D2"), n("W1")];
    const b = await Z.areaRun("count tags", B, () => Z.agentCount("", "page")); o.b = b.counts; o.b1 = [n("D1"), n("D2"), n("W1")]; S.texts[S.key] = old; return o; }, [A, B]);
  ok(JSON.stringify(r.a) === '{"D1":2,"D2":1}' && r.a1.join() === "2,1,0", "first plan's box: D1 2, D2 1 counted and reported → " + JSON.stringify(r.a));
  ok(JSON.stringify(r.b) === '{"D1":1,"W1":1}' && r.b1.join() === "3,1,1", "second plan's: D1 1, W1 1 reported; D1 3 in all → " + JSON.stringify(r.b));

  console.log("the dialogs: ⚡ Full takeoff in an area, then the other plan");
  const scr = ([x, y]) => T(([x, y]) => { const S = zdTakeoff.S, r = document.getElementById("stage").getBoundingClientRect(); return [r.left + x * S.view.s + S.view.tx, r.top + y * S.view.s + S.view.ty]; }, [x, y]);
  const click = async p => { const q = await scr(p); await page.mouse.click(q[0], q[1]); await wait(80); };
  const full = async (v, bx, fin) => { const run = T(() => zdTakeoff.fullTakeoffDialog()); await page.waitForSelector("#ftScope", {state: "visible"}); const has = await T(() => [...document.querySelectorAll("#ftScope option")].map(o => o.value + (o.selected ? "*" : "")).join());
    if (fin) { await page.check("#ftF"); await page.fill("#ftH", "10"); await page.fill("#ftDH", "7"); } await page.selectOption("#ftWK", "cl"); await page.selectOption("#ftScope", v); await page.click("#dlgOk"); await wait(200); if (bx) { await click([bx[0], bx[1]]); await click([bx[2], bx[3]]); } const res = await run; await wait(200); return {has, res}; };
  const state = () => T(([A, B]) => { const Z = zdTakeoff, P = Z.P.proj, typ = i => (P.conds.find(c => c.id === i.cond) || {}).type; return {rooms: P.items.filter(i => typ(i) === "area").map(i => i.label.toUpperCase()).sort(), wA: W.ft(A, i => i.wallAuto), wB: W.ft(B, i => i.wallAuto), fA: W.ft(A, i => i.finAuto), fB: W.ft(B, i => i.finAuto), log: document.getElementById("aiLog").innerText.slice(-1200)}; }, [A, B]);
  await T(() => { W.wipe(); document.getElementById("aiLog").innerHTML = ""; zdTakeoff.S.area = null; const st = document.getElementById("stage"), S = zdTakeoff.S, s = Math.min(st.clientWidth / S.base.width, st.clientHeight / S.base.height) * 0.95; S.view = {s, tx: 10, ty: 10}; zdTakeoff.applyView(); });
  let F = await full("area", A, true), s = await state(); const s1 = s;
  ok(F.has === "area,page*,pdf,all", "Where: an area of this page, this whole page, every page, every PDF → " + F.has);
  ok(s.rooms.length === 2 && /BED/.test(s.rooms[0]) && /STORE/.test(s.rooms[1]) && s.wB === 0 && s.fB === 0 && s.wA > per && s.fA > 0, `the first plan only: ${s.rooms.join(", ")}, ${s.wA} ft of walls, finishes ${s.fA} ft`);
  ok(/the boxed area done/.test(s.log) && /2 of 2 rooms measured/.test(s.log), "the report is of the boxed area: 2 of 2 rooms");
  F = await full("area", B, true); s = await state();
  ok(F.has.startsWith("cur*,area,page"), "next time the area already boxed is offered first → " + F.has);
  ok(s.rooms.length === 4 && near(s.wA, s1.wA) && near(s.wB, s1.wA) && near(s.fA, s1.fA) && near(s.fB, s1.fA), `then the second: rooms ${s.rooms.length}, walls ${s.wA} + ${s.wB} ft, finishes ${s.fA} + ${s.fB} ft — the first plan's all there`);
  F = await full("cur", null, true); s = await state();
  ok(s.rooms.length === 4 && near(s.wA, s1.wA) && near(s.wB, s1.wA) && near(s.fA, s1.fA) && near(s.fB, s1.fA), "in the same box again: nothing twice, nothing lost");
  F = await full("page"); s = await state();
  ok(s.rooms.length === 4 && near(s.wA, s1.wA) && near(s.wB, s1.wA) && await T(() => !zdTakeoff.areaOf()), "this whole page: the same again, and the box goes");
  const dl = await T(async () => { const o = {}, Z = zdTakeoff, wait = ms => new Promise(r => setTimeout(r, ms)); for (const [f, id] of [["wallsDialog", "wlW"], ["beamsDialog", "bmW"], ["slabsDialog", "slW"], ["blockMasonryDialog", "bmW"], ["doorWinDialog", "dwScope"], ["finishesDialog", "fnW"]]) { const p = Z[f](); await wait(250); const e = document.getElementById(id); o[f] = e ? [...e.options].map(x => x.value + (x.selected ? "*" : "")).join() : "no list"; document.getElementById("dlgCancel").click(); await p; } return o; });
  ok(dl.wallsDialog === "area,view*,page" && dl.beamsDialog === "area,view,page*" && dl.slabsDialog === "area,view,page*" && dl.blockMasonryDialog === "area,view,page*" && dl.doorWinDialog === "area,page*,pdf,all" && dl.finishesDialog === "area,page*", "the same list in every agent's dialog → " + JSON.stringify(dl));

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close(); console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
