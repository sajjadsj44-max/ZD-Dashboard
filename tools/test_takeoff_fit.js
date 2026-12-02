#!/usr/bin/env node
/* Browser tests for PDF Takeoff's room for the drawing (takeoff/): one row a bar, the ribbon that fits itself, drawers on small screens.

     python3 -m http.server 8765 &            # from the repo root
     TK_LIBS=/path/with/node_modules node tools/test_takeoff_fit.js

   At 1366 × 768 and 1920 × 1080, in every look (Professional, Colourful, Classic) and on every ribbon tab: the top bar, the tab row,
   the ribbon, the drawing bar and the status bar each stay one row (nothing wraps, nothing cut off); the ribbon keeps one height
   whatever the tab; the drawing gets half the window or more at 1366 × 768; the owner's 28 My tools fit one row. Narrower (1280 px)
   the ribbon folds its groups from the last one backwards, first to small buttons with their names, then to icons; the software's
   zoom refits it. The status bar is one line with the drawing aids (Ortho F8, Snap ▾ opening upwards) and the agent's Ask box (Enter
   sends; the layout preset without the agent bar hides it); its text never moves the drawing. The side panels' headers are one line;
   the scale warning is one line with its Verify. Below 1280 px the side panels are drawers: closed at first, opened by the edge
   buttons over the drawing, closed by a click on the drawing (which measures nothing). Panel widths follow the window until sized by hand.
   Also: no status bar over the projects screen; "Drawing only" keeps the drawing aids; the folded tools never overlap (1280, 1024 px);
   icons only at 1024 px reaches every tab's last tool; Professional's top bar keeps its tools' names above 1400 px; with the drawers
   closed the sheet's warnings show on the ⟨ edge button (the other-tab warning as a toast too); a layout chosen while the panels are
   drawers is kept for the docked layout. */
const path = require("path"), fs = require("fs");
let pw;
try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const {makePdf} = require("./takeoff_fixture.js");
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/";
const LIBS = process.env.TK_LIBS || "";
const SHOTS = process.env.TK_SHOTS || "";
let fails = 0, passes = 0;
function ok(cond, msg){ if (cond) { passes++; console.log("  ✓ " + msg); } else { fails++; console.log("  ✗ " + msg); } }
const TABS = ["file", "mine", "takeoff", "auto", "modify", "markup", "review", "costing", "material", "view"];

/* every bar's state, measured in the page */
const BARS = () => {
  const R = e => e.getBoundingClientRect(), vis = e => { if (!e) return false; const s = getComputedStyle(e); if (s.display === "none" || s.visibility === "hidden") return false; const b = R(e); return b.width > 0 && b.height > 0; };
  const qa = s => [...document.querySelectorAll(s)].filter(vis), q = s => document.querySelector(s);
  const spread = els => { if (!els.length) return 0; const c = els.map(e => R(e).top + R(e).height / 2); return Math.round(Math.max(...c) - Math.min(...c)); };
  const out = (els, box) => { const B = R(box); return els.filter(e => { const b = R(e); return b.right > B.right + 1 || b.left < B.left - 1 || b.bottom > B.bottom + 1 || b.top < B.top - 1; }).map(e => e.id || (e.textContent || "").trim().slice(0, 16)); };
  const hd = q("header"), rt = q("#tools .rtabs"), rr = q("#tools .rrow"), cb = q("#cbar"), sb = q("#sBar"), st = q("#stage");
  const pn = [...document.querySelectorAll("#tools .rpanel")].find(p => !p.hidden), rtools = pn ? [...pn.querySelectorAll(".tool,.rtdim")].filter(vis) : [];
  const hItems = [...hd.children].filter(vis), tItems = qa("#tools .rtabs > :not(.rtop):not(.sp), #tools .rtabs .rtop > *");
  const cItems = qa("#cbar .btn, #cbar select, #cbar .chip, #cbar #zoomPct"), sItems = qa("#sBar .status > *, #sBar .sttg > .tool, #sBar .sttg > .tg, #sBar .agentbar > *");
  return {tab: pn && pn.dataset.rp, hdr: [Math.round(R(hd).height), spread(hItems), out(hItems, hd)], tabs: [Math.round(R(rt).height), spread(tItems), out(tItems, rt)],
    rib: [Math.round(R(rr).height), out(rtools, rr), rr.classList.contains("rscroll")], tools: Math.round(R(q("#tools")).height),
    cbar: [Math.round(R(cb).height), spread(cItems), out(cItems, cb)], sbar: [Math.round(R(sb).height), spread(sItems), out(sItems, sb)],
    stage: st ? [Math.round(R(st).width), Math.round(R(st).height)] : [0, 0], pct: st ? 100 * R(st).width * R(st).height / (innerWidth * innerHeight) : 0,
    folded: pn ? pn.querySelectorAll(".tool.rsm").length : 0, sx: document.documentElement.scrollWidth - innerWidth};
};
/* the folded tools of the tab on show: each inside the ribbon row, none over another (three to a column, one under the other) */
const STACK = () => {
  const R = e => e.getBoundingClientRect(), row = R(document.querySelector("#tools .rrow")), pn = [...document.querySelectorAll("#tools .rpanel")].find(p => !p.hidden);
  const nm = e => e.dataset.tool || e.dataset.fn || e.dataset.mod || e.dataset.px || e.dataset.rv || e.id || (e.textContent || "").trim().slice(0, 14);
  const B = pn ? [...pn.querySelectorAll(".tool.rsm, .rgb.rfold .rtdim")].filter(e => e.offsetParent && R(e).width > 0).map(e => ({e, r: R(e)})) : [], bad = [];
  B.forEach(x => { if (x.r.right > row.right + 1 || x.r.left < row.left - 1 || x.r.bottom > row.bottom + 1 || x.r.top < row.top - 1) bad.push("outside the row: " + nm(x.e)); });
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i].r, c = B[j].r;
    if (!B[i].e.contains(B[j].e) && !B[j].e.contains(B[i].e) && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) bad.push("overlap: " + nm(B[i].e) + " / " + nm(B[j].e)); }
  return {tab: pn && pn.dataset.rp, n: B.length, bad};
};
const barsBad = b => [b.hdr[0] > 46 || b.hdr[1] > 6 || b.hdr[2].length ? "top bar " + JSON.stringify(b.hdr) : "", b.tabs[0] > 36 || b.tabs[1] > 6 || b.tabs[2].length ? "tab row " + JSON.stringify(b.tabs) : "",
  b.rib[1].length || b.rib[2] ? "ribbon " + JSON.stringify(b.rib) : "", b.cbar[0] > 32 || b.cbar[1] > 6 || b.cbar[2].length ? "drawing bar " + JSON.stringify(b.cbar) : "",
  b.sbar[0] > 28 || b.sbar[1] > 6 || b.sbar[2].length ? "status bar " + JSON.stringify(b.sbar) : "", b.sx > 0 ? "sideways scroll " + b.sx : ""].filter(Boolean);

(async () => {
  if (!LIBS || !fs.existsSync(path.join(LIBS, "pdfjs-dist/build/pdf.min.mjs"))) { console.log("TK_LIBS must hold pdfjs-dist (and exceljs) — see the header"); process.exit(2); }
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({viewport: {width: 1366, height: 768}, acceptDownloads: true}); await require("./zd_unlock")(ctx);   // the dashboard password, typed in on every page opened (nothing is remembered)
  await ctx.route(/cdn\.jsdelivr\.net/, r => {
    const u = r.request().url(), H = {"Access-Control-Allow-Origin": "*"};
    if (/pdf\.worker\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.worker.min.mjs"), contentType: "text/javascript", headers: H});
    if (/pdf\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.min.mjs"), contentType: "text/javascript", headers: H});
    if (/exceljs/.test(u)) return r.fulfill({path: path.join(LIBS, "exceljs/dist/exceljs.min.js"), contentType: "text/javascript", headers: H});
    return r.abort();
  });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/favicon/.test(m.text())) errors.push("console: " + m.text()); });
  const T = (fn, a) => page.evaluate(fn, a);
  const wait = ms => page.waitForTimeout(ms || 150);
  const shot = async n => { if (SHOTS) await page.screenshot({path: path.join(SHOTS, "fit-" + n + ".png")}); };
  const size = async (w, h) => { await page.setViewportSize({width: w, height: h}); await wait(450); };
  const ribTo = async t => { await page.click(`#tools .rtab[data-rtab="${t}"]`); await wait(110); };
  const look = async l => { await T(l => zdTakeoff.setSave({look: l}), l); await wait(200); };
  await page.goto(URL, {waitUntil: "load"}); await wait(500);
  await page.waitForSelector("#start.on", {timeout: 10000});
  ok(await T(() => document.body.classList.contains("onstart") && !document.getElementById("sBar").offsetParent && !document.getElementById("agIn").offsetParent && !document.getElementById("cmdLine").offsetParent),
    "the projects screen: no status bar (command line, drawing aids, Ask box) over its list");
  await page.click("#bNewProj"); await page.fill("#dlgName", "Fit test"); await page.click("#dlgOk"); await wait(400);
  await page.setInputFiles("#fileIn", {name: "fit-plans.pdf", mimeType: "application/pdf", buffer: makePdf()});
  await page.waitForFunction(() => zdTakeoff.S.page && zdTakeoff.P.proj.scales[zdTakeoff.S.key] && zdTakeoff.S.geo[zdTakeoff.S.key], null, {timeout: 20000}); await wait(300);
  await T(() => { const c = document.getElementById("dlgCancel"); if (document.getElementById("dlgBack").classList.contains("on") && c) c.click(); }); await wait(150);

  ok(await T(() => !document.body.classList.contains("onstart") && !!document.getElementById("sBar").offsetParent), "a project open: the status bar is back");

  console.log("1366 × 768: half the window for the drawing");
  let b = await T(BARS);
  ok(b.pct >= 50, `the drawing gets ${b.pct.toFixed(1)} % of the window (${b.stage.join(" × ")} px), half or more`);
  ok(await T(() => { const L = document.querySelector(".app > aside.panel:not(.right)").offsetWidth, Rr = document.querySelector(".app > aside.panel.right").offsetWidth; return L >= 195 && L <= 205 && Rr >= 255 && Rr <= 265; }), "the side panels at 200 / 260 px (their widths follow the window until sized by hand)");
  ok(await T(() => !document.getElementById("unitChip").offsetParent && !document.getElementById("bOrtho").closest("#tools") && !!document.getElementById("bOrtho").closest("#sBar") && !!document.getElementById("agentBar").closest("#sBar")),
    "the units chip folded away; Ortho, Polar, Cross-hair, Snap and the agent's Ask box in the status bar");

  for (const [w, h] of [[1366, 768], [1920, 1080]]) {
    await size(w, h);
    for (const l of ["pro", "colourful", "classic"]) {
      await look(l); const bad = [], H = new Set(), T2 = new Set();
      for (const t of TABS) { await ribTo(t); const r = await T(BARS); barsBad(r).forEach(x => bad.push(t + ": " + x)); H.add(r.rib[0]); T2.add(r.tools); }
      ok(!bad.length, `${w} × ${h}, ${l}: every bar one row on all ten tabs — nothing wraps, nothing cut off` + (bad.length ? " — " + bad.slice(0, 4).join(" | ") : ""));
      ok(H.size === 1 && T2.size === 1, `${w} × ${h}, ${l}: the ribbon keeps one height whatever the tab (${[...T2].join(", ")} px)`);
      if (w === 1366 && l === "pro") await shot("1366-pro");
    }
    await look("pro");
  }

  console.log("the top bar from 1401 to 1800 px: one row; Professional's small tools a bigger icon over their name (PR #253)");
  { const bad = [];
    for (const w of [1401, 1440, 1536, 1800]) { await size(w, 900);
      for (const l of ["pro", "colourful", "classic"]) { await look(l); const r = await T(BARS); if (r.hdr[0] > 46 || r.hdr[1] > 6 || r.hdr[2].length) bad.push(w + " " + l + ": " + JSON.stringify(r.hdr));
        if (l === "pro") { const nm = await T(() => ["bUndo", "bRedo", "bCmd", "bToolChest", "bSettings", "bWs"].map(id => { const b = document.getElementById(id), t = b.querySelector(".tl,.hl"), i = b.querySelector("svg.ic"), tr = t && t.getBoundingClientRect(), br = b.getBoundingClientRect();
            return t && t.offsetParent && tr.width > 0 && tr.bottom <= br.bottom + 1 && Math.round(i.getBoundingClientRect().width) >= 18 ? "" : id; }).filter(Boolean));
          if (nm.length) bad.push(w + " pro: no name under " + nm.join(", ")); } } }
    ok(!bad.length, "1401 · 1440 · 1536 · 1800 px, every look: the top bar one row; in Professional Undo, Redo, Commands, Tool Chest, Settings and Workspace show their names under 18 px icons" + (bad.length ? " — " + bad.slice(0, 4).join(" | ") : "")); }
  await look("pro");

  console.log("My tools: the owner's 28 tools on one row at 1366 px");
  await size(1366, 768); await T(() => zdTakeoff.mineSet(zdTakeoff.MINE_START.slice())); await ribTo("mine"); await wait(150);
  const mine = await T(() => { const R = e => e.getBoundingClientRect(), rr = R(document.querySelector("#tools .rrow")), B = [...document.querySelectorAll("#mineBox .tool")].filter(b => b.offsetParent);
    return {n: B.length, cut: B.filter(b => R(b).right > rr.right + 1 || R(b).bottom > rr.bottom + 1).length, big: new Set(B.filter(b => !b.classList.contains("rsm")).map(b => Math.round(R(b).top / 8))).size}; });
  ok(mine.n === 28 && !mine.cut && mine.big <= 1, `all ${mine.n} of My tools on screen in one row (${mine.cut} cut off)`);

  console.log("1280 px: the groups fold from the last one backwards");
  await size(1280, 720); await ribTo("takeoff");
  const fold = await T(() => { const G = [...document.querySelectorAll('#tools .rpanel[data-rp="takeoff"] > .rg')].filter(g => g.offsetParent), lv = g => g.querySelector(".tool.rio") ? 2 : g.querySelector(".tool.rsm") ? 1 : 0;
    const L = G.map(lv), first = L.findIndex(x => x > 0); return {L, suffix: first < 0 || L.slice(first).every(x => x > 0), small: !L.includes(2) || L.every(x => x > 0),
      named: [...document.querySelectorAll('#tools .rpanel[data-rp="takeoff"] .tool.rsm:not(.rio)')].every(t => { const l = t.querySelector(".tl"); return !l || l.offsetParent; }),
      titled: [...document.querySelectorAll('#tools .rpanel[data-rp="takeoff"] .tool.rsm')].every(t => t.title)}; });
  ok(fold.L.some(x => x > 0) && fold.suffix && fold.small, `the Takeoff tab folds its last groups (${fold.L.join("")}: 0 big, 1 small with names, 2 icons)`);
  ok(fold.named && fold.titled, "the small buttons keep their names, every folded tool its tooltip");
  b = await T(BARS); ok(!barsBad(b).length, "…and nothing wraps or is cut off at 1280 px" + (barsBad(b).length ? " — " + barsBad(b).join(" | ") : ""));
  { const t = await T(() => { const x = ["measure", "angle", "radius", "draw", "rect", "count"].map(k => document.querySelector(`#tools .rpanel[data-rp="takeoff"] .tool.rsm[data-tool="${k}"]`)).find(Boolean); return x && x.dataset.tool; });
    if (t) { await page.click(`#tools .rpanel[data-rp="takeoff"] .tool.rsm[data-tool="${t}"]`); await wait(100); ok(await T(t => zdTakeoff.S.tool === t, t), `a folded tool still works (${t})`); await page.keyboard.press("Escape"); await T(() => zdTakeoff.setTool("select")); } }
  for (const [w, h] of [[1280, 720], [1024, 768]]) {
    await size(w, h); const bad = []; let n = 0;
    for (const t of TABS) { await ribTo(t); const s = await T(STACK); n += s.n; s.bad.forEach(x => bad.push(t + ": " + x)); }
    ok(n > 0 && !bad.length, `${w} px: the folded tools (${n} on the ten tabs) stack three to a column inside the row, none over another` + (bad.length ? " — " + bad.slice(0, 4).join(" | ") : ""));
  }
  b = await T(BARS); ok(!barsBad(b).length, "…and at 1024 px every bar one row" + (barsBad(b).length ? " — " + barsBad(b).join(" | ") : ""));

  console.log("icons only (Workspace): no names, the last tools in reach at 1024 and 1000 px");
  await T(() => zdTakeoff.wsSet({tb: "icons"})); await wait(250);
  for (const w of [1024, 1000]) { await size(w, 768); const bad = []; let sc = 0;   // (1000 px: the ribbon is under 1020 px wide, where the narrow-ribbon rules apply)
    for (const t of TABS) { await ribTo(t);
      const r = await T(() => { const row = document.querySelector("#tools .rrow"), pn = [...document.querySelectorAll("#tools .rpanel")].find(p => !p.hidden), R = row.getBoundingClientRect();
        const B = [...pn.querySelectorAll(".tool")].filter(b => b.offsetParent && b.getBoundingClientRect().width > 0), last = B[B.length - 1];
        const names = B.filter(b => { const l = b.querySelector(".tl"); return l && getComputedStyle(l).display !== "none" && l.getBoundingClientRect().width > 0; }).map(b => b.querySelector(".tl").textContent.trim());
        const cut = B.some(b => b.getBoundingClientRect().right > R.right + 1), scroll = row.classList.contains("rscroll") && /auto|scroll/.test(getComputedStyle(row).overflowX);
        if (!last) return {names, cut, scroll, reach: true};
        row.scrollLeft = row.scrollWidth; const q = last.getBoundingClientRect(), e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2), reach = q.right <= R.right + 1 && q.left >= R.left - 1 && !!e && last.contains(e); row.scrollLeft = 0;
        return {names, cut, scroll, reach}; });
      if (r.scroll) sc++; if (r.names.length) bad.push(t + ": names shown (" + r.names.slice(0, 3).join(", ") + ")"); if (r.cut && !r.scroll) bad.push(t + ": tools cut off, the row does not scroll"); if (!r.reach) bad.push(t + ": the last tool out of reach"); }
    ok(!bad.length, `${w} px, icons only: no names under the tools; every tab's last tool on screen, or reached by scrolling the row (${sc} tab(s) scroll)` + (bad.length ? " — " + bad.slice(0, 4).join(" | ") : "")); }
  await T(() => zdTakeoff.wsSet({tb: "full"})); await wait(250);
  await size(1366, 768); await ribTo("takeoff");
  for (let i = 0; i < 3; i++) await page.click("#bTZi");
  await wait(400); b = await T(BARS);
  ok(!b.rib[1].length && await T(() => document.querySelectorAll('#tools .rpanel[data-rp="takeoff"] .tool.rsm').length > 0), `the software at ${await T(() => document.getElementById("uiZPct").textContent)}: the ribbon refits (folded, nothing cut off)`);
  await page.click("#bTZo", {modifiers: ["Shift"]}); await wait(400);
  ok(await T(() => !document.querySelector('#tools .rpanel[data-rp="takeoff"] .tool.rsm')), "back to 100 %: the groups unfold again");

  console.log("the status bar: one line, the drawing aids and the Ask box");
  await page.keyboard.press("F8"); await wait(100);
  ok(await T(() => zdTakeoff.S.ortho === true && document.getElementById("bOrtho").classList.contains("on")), "F8: Ortho on, lit in the status bar");
  await page.keyboard.press("F8"); await wait(80);
  await page.click("#bSnapSet"); await wait(150);
  ok(await T(() => { const p = document.getElementById("snapPop"), r = p.getBoundingClientRect(), s = document.getElementById("sBar").getBoundingClientRect(); return p.classList.contains("on") && r.top >= 0 && r.bottom <= s.top + 1 && r.right <= innerWidth; }), "Snap ▾ opens its list upwards, on screen");
  await page.mouse.click(700, 400); await wait(120);
  ok(!(await T(() => document.getElementById("snapPop").classList.contains("on"))), "…a click elsewhere closes it");
  const st0 = await T(() => [document.getElementById("stage").getBoundingClientRect().height, document.getElementById("sBar").getBoundingClientRect().height]);
  await T(() => { const h = document.getElementById("stHint"); h.textContent = "a very long hint ".repeat(40); document.getElementById("stType").textContent = "Looks like Architectural · Floor plan — click to set it up"; }); await wait(150);
  const st1 = await T(() => [document.getElementById("stage").getBoundingClientRect().height, document.getElementById("sBar").getBoundingClientRect().height]);
  ok(st0[0] === st1[0] && st0[1] === st1[1] && st1[1] <= 28, `a long status text stays on its line: the drawing keeps its size (${st0[0]} → ${st1[0]} px), the bar ${st1[1]} px`);
  await T(() => zdTakeoff.setTool("draw")); await T(() => zdTakeoff.setTool("select")); await wait(80);
  ok(await T(() => { const h = document.getElementById("stHint"); return !!h.textContent && h.title === h.textContent; }), "the hint's whole text is in its tooltip");
  await page.fill("#agIn", "how many rooms"); await page.press("#agIn", "Enter"); await wait(400);
  ok(await T(() => document.getElementById("agIn").value === "" && document.getElementById("aiPanel").classList.contains("on")), "the Ask box sends with Enter (the agent panel opens with it)");
  ok(await T(() => { const p = document.getElementById("aiPanel").getBoundingClientRect(), s = document.getElementById("sBar").getBoundingClientRect(); return p.bottom <= s.top + 1; }), "…and the panel ends above the status bar (Ortho, Snap stay in reach)");
  await T(() => { document.getElementById("aiClose").click(); }); await wait(150);
  await T(() => zdTakeoff.pcSave(Object.assign(zdTakeoff.pcPref(), {off: (zdTakeoff.pcPref().off || []).concat("ui-agent")}))); await wait(200);
  ok(await T(() => { const s = document.getElementById("status").getBoundingClientRect(), a = document.getElementById("stTools").getBoundingClientRect(); return !document.getElementById("agentBar").offsetParent && a.right >= innerWidth - 2 && s.right >= a.left - 1; }),
    "the layout without the agent bar hides the Ask box; the status line and the drawing aids take the width");
  // "Drawing only" (no agent bar, no status line): the drawing aids stay on show, at the bar's right end, and work
  const off0 = await T(() => (zdTakeoff.pcPref().off || []).filter(k => k !== "ui-agent" && k !== "ui-status"));
  await T(o => zdTakeoff.pcSave(Object.assign(zdTakeoff.pcPref(), {off: o.concat("ui-agent", "ui-status")})), off0); await wait(200);
  const aids = await T(() => { const hit = id => { const e = document.getElementById(id), r = e.getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e.offsetParent && r.width > 0 && !!x && e.contains(x); };
    return {vis: ["bOrtho", "bPolar", "bXh", "snapLbl", "bSnapSet"].filter(hit), status: !!document.getElementById("status").offsetParent, agent: !!document.getElementById("agentBar").offsetParent,
      right: Math.round(document.getElementById("stTools").getBoundingClientRect().right), sb: Math.round(document.getElementById("sBar").getBoundingClientRect().height)}; });
  ok(aids.vis.length === 5 && !aids.status && !aids.agent && aids.right >= 1364 && aids.sb <= 28, `Drawing only (status line and Ask box off): Ortho, Polar, Cross-hair, Snap and Snap ▾ still on show and clickable (${aids.vis.join(", ")}; bar ${aids.sb} px)`);
  await page.click("#bOrtho"); await wait(80);
  ok(await T(() => zdTakeoff.S.ortho === true && document.getElementById("bOrtho").classList.contains("on")), "…Ortho clicked there turns on");
  await page.click("#bOrtho"); await wait(80);
  await page.click("#bSnapSet"); await wait(150);
  ok(await T(() => { const p = document.getElementById("snapPop"), r = p.getBoundingClientRect(); return p.classList.contains("on") && r.top >= 0 && r.right <= innerWidth && r.height > 40; }), "…and Snap ▾ opens the object snaps");
  await page.mouse.click(700, 400); await wait(120); await page.keyboard.press("Escape");
  await T(o => zdTakeoff.pcSave(Object.assign(zdTakeoff.pcPref(), {off: o})), off0); await wait(200);
  ok(await T(() => !!document.getElementById("status").offsetParent && !!document.getElementById("agentBar").offsetParent), "both back on: the status line and the Ask box return");

  console.log("the side panels' headers and the scale warning: one line");
  const ph = await T(() => [".app > aside.panel:not(.right) .ph", ".app > aside.panel.right .ph"].map(s => { const e = document.querySelector(s); return [Math.round(e.getBoundingClientRect().height), e.scrollWidth - e.clientWidth]; }));
  ok(ph.every(([h, o]) => h <= 44 && o <= 0), `the panels' headers one line, nothing cut off (${JSON.stringify(ph)})`);
  ok(await T(() => ["hideL", "bPanL", "hideR", "bPanR", "vWb"].every(id => { const e = document.getElementById(id), r = e.getBoundingClientRect(), p = e.closest(".ph").getBoundingClientRect(); return e.offsetParent && r.right <= p.right + 1; })), "⚙ and ⟨ ⟩ on the same line as the tabs");
  const wb = await T(() => { const L = [...document.querySelectorAll("#warnbar .wbl")]; return {n: L.length, h: L.map(l => Math.round(l.getBoundingClientRect().height)), ver: L.some(l => l.querySelector("[data-wbver]")), t: document.getElementById("warnbar").innerText}; });
  ok(wb.n >= 1 && wb.h.every(h => h <= 26) && wb.ver && /not yet checked/.test(wb.t), `the scale warning: one line with its Verify (${wb.h.join(", ")} px)`);
  await page.click("#warnbar [data-wbver]"); await wait(250);
  ok(await T(() => zdTakeoff.S.verify === true && zdTakeoff.S.tool === "measure"), "Verify: measure a dimension you know (as the scale window's Verify)");
  await page.keyboard.press("Escape"); await T(() => { zdTakeoff.S.verify = false; zdTakeoff.setTool("select"); }); await wait(100);
  await page.click("#scaleChip"); await page.waitForSelector('#dlgB [data-units="ft"]', {timeout: 5000});
  ok(await T(() => document.querySelector('#dlgB [data-units="ft"]').classList.contains("on")), "the scale chip's window carries the units (ft · Sft · cft chosen)");
  await T(() => document.getElementById("dlgCancel").click()); await wait(150);

  console.log("below 1280 px: the side panels are drawers");
  await size(1200, 800);
  const d0 = await T(() => ({drw: document.body.classList.contains("pdrw"), l: !!document.querySelector(".app > aside.panel:not(.right)").offsetParent, r: !!document.querySelector(".app > aside.panel.right").offsetParent, sw: document.getElementById("stage").getBoundingClientRect().width}));
  ok(d0.drw && !d0.l && !d0.r && d0.sw >= 1199, `1200 px: both panels closed at first, the drawing the whole width (${Math.round(d0.sw)} px)`);
  b = await T(BARS); ok(!barsBad(b).length, "…every bar one row" + (barsBad(b).length ? " — " + barsBad(b).join(" | ") : ""));
  ok(await T(() => { const s = document.getElementById("saveSt"); return /^✓ Saved \d\d:\d\d$/.test(s.textContent) && s.innerText.trim() === "✓" && s.scrollWidth <= s.clientWidth + 1 && /Saved in this browser at \d\d:\d\d/.test(s.title); }),
    "the save state by its ✓ alone (the time in its tooltip, never cut short)");
  const wq = await T(() => { const b = document.getElementById("openR"), n = document.querySelectorAll("#warnbar .wbl").length; return {n, vis: !!b.offsetParent, wbw: b.classList.contains("wbw"), txt: (b.querySelector(".opw") || {}).textContent || "", title: b.title}; });
  ok(wq.n >= 1 && wq.vis && wq.wbw && wq.txt.replace(/\s/g, "") === "⚠" + wq.n && /not yet checked/.test(wq.title), `the sheet's warnings with its drawer closed: ⚠ ${wq.n} on the ⟨ edge button, the warning in its tooltip`);
  await T(() => new BroadcastChannel("zdTakeoff").postMessage({tab: "test-other-tab", t: "open", id: zdTakeoff.P.proj.id})); await wait(300);
  ok(await T(() => { const t = document.getElementById("toast"), b = document.getElementById("openR"); return t.style.display === "block" && /another tab/.test(t.textContent) && b.classList.contains("wbbad") && /another tab/.test(b.title); }),
    "the project open in another tab: said at once (a toast), and the ⟨ edge button turns red");
  await T(() => { zdTakeoff.S.otherTab = null; zdTakeoff.renderSheet(); }); await wait(100);
  ok(await T(() => !document.getElementById("openR").classList.contains("wbbad")), "…gone with the warning");
  await page.click("#openL"); await wait(200);
  const d1 = await T(() => { const p = document.querySelector(".app > aside.panel:not(.right)"); return {on: !!p.offsetParent, abs: getComputedStyle(p).position === "absolute", w: p.offsetWidth, sw: document.getElementById("stage").getBoundingClientRect().width}; });
  ok(d1.on && d1.abs && d1.w >= 180 && Math.abs(d1.sw - d0.sw) < 1, `⟩ opens the conditions drawer over the drawing (${d1.w} px; the drawing keeps its size)`);
  const n0 = await T(() => zdTakeoff.P.proj.items.length); await T(() => zdTakeoff.setTool("rect"));
  { const c = await T(() => { const r = document.getElementById("stage").getBoundingClientRect(); return [r.right - 120, r.top + r.height / 2]; }); await page.mouse.click(c[0], c[1]); await wait(200); }
  ok(await T(n0 => !document.querySelector(".app > aside.panel:not(.right)").offsetParent && zdTakeoff.P.proj.items.length === n0 && !(zdTakeoff.S.draft && zdTakeoff.S.draft.length), n0), "a click on the drawing closes it and measures nothing");
  await page.keyboard.press("Escape"); await T(() => zdTakeoff.setTool("select"));
  await page.click("#openR"); await wait(200);
  ok(await T(() => !!document.querySelector(".app > aside.panel.right").offsetParent && !document.querySelector(".app > aside.panel:not(.right)").offsetParent), "⟨ opens the measurement sheet (one drawer at a time)");
  await page.click("#hideR"); await wait(150);
  ok(await T(() => !document.querySelector(".app > aside.panel.right").offsetParent), "…its own ⟩ closes it");
  await size(1366, 768);
  ok(await T(() => !document.body.classList.contains("pdrw") && !!document.querySelector(".app > aside.panel:not(.right)").offsetParent && !!document.querySelector(".app > aside.panel.right").offsetParent), "wider again: both panels docked, as they were");
  // a layout chosen while the panels are drawers is kept for the docked layout; the drawers stay closed
  const pv = () => T(() => ({l: !!document.querySelector(".app > aside.panel:not(.right)").offsetParent, r: !!document.querySelector(".app > aside.panel.right").offsetParent, drw: document.body.classList.contains("pdrw"), saved: JSON.parse(localStorage.getItem("zdTakeoffPanels3") || "{}")}));
  await size(1200, 800); await T(() => zdTakeoff.wsLayout("focus")); await wait(200);
  let p1 = await pv(); ok(p1.drw && !p1.l && !p1.r && p1.saved.lHide === true && p1.saved.rHide === true, "1200 px, Workspace → Drawing only: the drawers stay closed, the choice is kept");
  await size(1366, 768); p1 = await pv();
  ok(!p1.drw && !p1.l && !p1.r, "…wider: drawing only, as chosen (both panels hidden, not brought back)");
  await size(1200, 800); await T(() => zdTakeoff.wsLayout("check")); await wait(200); p1 = await pv();
  ok(p1.drw && !p1.l && !p1.r && p1.saved.lHide === false && p1.saved.rHide === false, "1200 px, Workspace → Check: no two drawers opened over the drawing at once");
  await size(1366, 768); p1 = await pv();
  ok(!p1.drw && p1.l && p1.r, "…wider: both panels docked, as chosen");
  await T(() => zdTakeoff.wsLayout("takeoff")); await wait(200);

  console.log("panel widths: by the window, then by hand");
  await size(1920, 1080);
  ok(await T(() => document.querySelector(".app > aside.panel:not(.right)").offsetWidth === 260 && document.querySelector(".app > aside.panel.right").offsetWidth === 360), "1920 px: 260 / 360 px");
  { const r = await T(() => { const e = document.getElementById("rzL").getBoundingClientRect(); return [e.left + e.width / 2, e.top + 200]; });
    await page.mouse.move(r[0], r[1]); await page.mouse.down(); await page.mouse.move(r[0] + 40, r[1], {steps: 4}); await page.mouse.up(); await wait(150); }
  const lw = await T(() => document.querySelector(".app > aside.panel:not(.right)").offsetWidth);
  await size(1366, 768);
  ok(lw >= 290 && await T(lw => Math.abs(document.querySelector(".app > aside.panel:not(.right)").offsetWidth - lw) <= 1 && JSON.parse(localStorage.getItem("zdTakeoffPanels3")).auto === false, lw), `sized by hand (${lw} px): kept at 1366 px too`);
  await T(() => { zdTakeoff.S.pAuto = true; zdTakeoff.setPanels(); }); await wait(100);

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
