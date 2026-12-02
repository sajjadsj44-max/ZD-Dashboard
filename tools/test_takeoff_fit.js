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
   buttons over the drawing, closed by a click on the drawing (which measures nothing). Panel widths follow the window until sized by hand. */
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
  await page.click("#bNewProj"); await page.fill("#dlgName", "Fit test"); await page.click("#dlgOk"); await wait(400);
  await page.setInputFiles("#fileIn", {name: "fit-plans.pdf", mimeType: "application/pdf", buffer: makePdf()});
  await page.waitForFunction(() => zdTakeoff.S.page && zdTakeoff.P.proj.scales[zdTakeoff.S.key] && zdTakeoff.S.geo[zdTakeoff.S.key], null, {timeout: 20000}); await wait(300);
  await T(() => { const c = document.getElementById("dlgCancel"); if (document.getElementById("dlgBack").classList.contains("on") && c) c.click(); }); await wait(150);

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
  ok(await T(() => !document.getElementById("agentBar").offsetParent && document.getElementById("status").getBoundingClientRect().right >= innerWidth - 2), "the layout without the agent bar hides the Ask box; the status line takes the width");
  await T(() => zdTakeoff.pcSave(Object.assign(zdTakeoff.pcPref(), {off: (zdTakeoff.pcPref().off || []).filter(k => k !== "ui-agent")}))); await wait(200);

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
