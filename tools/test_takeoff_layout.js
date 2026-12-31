#!/usr/bin/env node
/* Browser tests for the PDF Takeoff ribbon in workflow order (takeoff/): one name, one icon and one home per command.

     python3 -m http.server 8765 &            # from the repo root
     TK_LIBS=/path/with/node_modules node tools/test_takeoff_layout.js

   The tab order (File · My tools · Takeoff · Auto · Modify · Markup · Review · Costing · Material · View) and the File tab's fill;
   every command in one home (no tool key on two tabs, but for My tools and the ribbon copies of top-bar buttons); the renamed
   labels and groups; one icon per command; each Auto-tab button runs the same entry as its Auto takeoff menu item (a spy put in
   the shared table); My tools saved with the old keys (Export, Typical on Review …) still shows its tools and is saved back under
   the new tabs; every top-bar button has an SVG icon and no emoji; the tab row is one line at 1366 px in all three looks and each
   tab's tools one row; labels at most two lines; the View ▾ lists the View tab's switches in its order with its "on" tile; the
   screenshot pin at the bottom of a menu; the dimmer's label agrees with its slider; the interface size shows its %.
   And: the Auto takeoff menu and Ctrl+K name each ribbon command as the ribbon does (once), a shortcut saved under an old name
   still works, a hidden tab falls back to Takeoff (not File), a group's order saved before the move keeps the new tools in place,
   My tools' switches show their state at once, the team view hides Backups / Recover in My tools too, Classic's File tab is blue. */
const path = require("path"), fs = require("fs");
let pw;
try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const {makePdf} = require("./takeoff_fixture.js");
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/";
const LIBS = process.env.TK_LIBS || "";
const SHOTS = process.env.TK_SHOTS || "";
let fails = 0, passes = 0;
function ok(cond, msg){ if (cond) { passes++; console.log("  ✓ " + msg); } else { fails++; console.log("  ✗ " + msg); } }
const EMOJI = /[←-⯿☀-➿\u{1F300}-\u{1FAFF}]/u;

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
  const shot = async n => { if (SHOTS) await page.screenshot({path: path.join(SHOTS, "layout-" + n + ".png")}); };
  const tab = () => T(() => (document.querySelector("#tools .rtab.on") || {dataset: {}}).dataset.rtab);
  const ribTo = async t => { await page.click(`#tools .rtab[data-rtab="${t}"]`); await wait(120); };
  const open = async () => {
    await page.goto(URL, {waitUntil: "load"}); await wait(500);
    if (!(await T(() => !!(window.zdTakeoff && zdTakeoff.P.proj)))) { await page.click("#bNewProj"); await page.fill("#dlgName", "Layout test"); await page.click("#dlgOk"); await wait(400); }
    if (!(await T(() => !!zdTakeoff.S.page))) await page.setInputFiles("#fileIn", {name: "layout-plans.pdf", mimeType: "application/pdf", buffer: makePdf()});
    await page.waitForFunction(() => zdTakeoff.S.page && zdTakeoff.P.proj.scales[zdTakeoff.S.key] && zdTakeoff.S.geo[zdTakeoff.S.key], null, {timeout: 20000}); await wait(300);
    await T(() => { const c = document.getElementById("dlgCancel"); if (document.getElementById("dlgBack").classList.contains("on") && c) c.click(); }); await wait(150);
  };
  await open();

  console.log("tabs in workflow order");
  ok(await tab() === "mine", "the ribbon still opens on ★ My tools");
  const order = await T(() => [...document.querySelectorAll("#tools .rtab")].map(b => b.dataset.rtab).join(" "));
  ok(order === "file mine takeoff auto modify markup review costing material view", "File · My tools · Takeoff · Auto · Modify · Markup · Review · Costing · Material · View (" + order + ")");
  ok(await T(() => !document.querySelector('#tools .rtab[data-rtab="export"]') && !document.querySelector('#tools [data-rp="export"]')), "the Export tab is the File tab now");
  const fileTab = await T(() => { const s = getComputedStyle(document.querySelector('#tools .rtab[data-rtab="file"]')); return {bg: s.backgroundColor, c: s.color}; });
  ok(fileTab.c === "rgb(255, 255, 255)" && !/rgba\(0, 0, 0, 0\)|transparent/.test(fileTab.bg), "the File tab is filled with the accent, white text, as Office's (" + fileTab.bg + ")");
  ok(await T(() => document.getElementById("rbCond").offsetParent === null), "the condition chip stays hidden by default");
  ok(await T(() => [...document.querySelectorAll("#topTools [data-tool]")].map(b => b.dataset.tool).join() === "select,cadsel,match,lasso,pan"), "Select, CAD pick, Match, Lasso and Pan stay in the top strip");

  console.log("each command in one home");
  const homes = await T(() => { const own = k => k.slice(k.indexOf("/") + 1), L = zdTakeoff.tbAll(), by = {};
    L.forEach(x => { const o = own(x.k); (by[o] = by[o] || []).push(x.k); });
    return Object.entries(by).filter(([o, ks]) => ks.length > 1).map(([o, ks]) => ks.join(" + ")); });
  ok(!homes.length, "no tool key sits on two tabs" + (homes.length ? ": " + homes.join(", ") : ""));
  const where = await T(() => { const p = sel => { const b = document.querySelector("#tools .rpanel " + sel); return b ? b.closest("[data-rp]").dataset.rp + "/" + ((b.closest(".rg").querySelector(".rgl") || {}).textContent || "") : "—"; };
    return {bAdd: p('[data-px="bAdd"]'), bExport: p('[data-px="bExport"]'), bProjects: p('[data-px="bProjects"]'), bSave: p('[data-px="bSaveProj"]'), typical: p('[data-rv="typical"]'), cal: p('[data-tool="cal"]'), newcond: p('[data-px="bNewCond"]'),
      sheetlinks: p('[data-fn="sheetlinks"]'), hatch: p('[data-fn="hatchsplit"]'), levels: p('[data-fn="levels"]'), cutfill: p('[data-fn="cutfill"]'), validate: [...document.querySelectorAll('#tools .rpanel [data-rv="validate"]')].map(b => b.closest("[data-rp]").dataset.rp).join(),
      measure: p('[data-tool="measure"]'), auto: p("#rbAuto"), defaults: p('[data-px="bDefaults"]'), matdef: p('[data-fn="matdef"]'), matxls: p('[data-fn="matxls"]'), mkList: p("#bMkList"), mk: p("#bMk"), dwgcmp: p('[data-fn="cadcmp"]')}; });
  ok(where.bAdd === "file/Drawings" && where.bExport === "file/Output" && where.bProjects === "file/Project" && where.bSave === "file/Project", "File: Project (Projects, Save …), Drawings (Add PDF / DWG), Output (Export) → " + [where.bProjects, where.bAdd, where.bExport].join(", "));
  ok(where.cal === "takeoff/Setup" && where.typical === "takeoff/Setup" && where.newcond === "takeoff/Fast takeoff" && where.auto === "takeoff/Fast takeoff", "Takeoff: Scale and Typical in Setup, New condition and Auto takeoff in Fast takeoff");
  ok(where.hatch === "takeoff/Auto area" && where.levels === "takeoff/Site" && where.cutfill === "takeoff/Site" && where.measure === "takeoff/Ruler", "Hatch areas in Auto area, Spot levels and Cut / fill in Site, Distance in Ruler");
  ok(where.sheetlinks === "markup/Insert" && where.mk === "markup/Manage" && where.mkList === "markup/Manage", "Markup: Sheet links in Insert, Markup ▾ and Markups list in Manage");
  ok(where.validate === "review" && where.dwgcmp === "review/Revisions", "Check before export only on Review (Costing's copy gone), DWG compare in Revisions");
  ok(where.defaults === "costing/Style" && where.matdef === "material/Set up" && where.matxls === "material/Output", "Costing › Style, Material › Set up and Output");
  const groups = await T(() => Object.fromEntries([...document.querySelectorAll('#tools .rpanel[data-rp]:not([data-rp="mine"])')].map(pn => [pn.dataset.rp, [...pn.querySelectorAll(".rgl")].map(g => g.textContent).join(" · ")])));
  ok(groups.takeoff === "Setup · Fast takeoff · Measure · Auto area · Count · Deduct · Site · Ruler", "Takeoff groups: " + groups.takeoff);
  ok(groups.review === "Go to · Mark · Find problems · Revisions" && groups.markup === "Annotate · Insert · Manage" && groups.file === "Project · Drawings · Output", "Review, Markup and File groups: " + [groups.review, groups.markup, groups.file].join(" | "));
  ok(groups.costing === "Quantities · Estimate · Variance · Style" && /Set up · Output$/.test(groups.material), "Costing and Material groups: " + groups.costing + " | " + groups.material);
  ok(groups.auto === "Run · Structure · Openings & finishes · Team method · Read · Check · Ask", "Auto groups: " + groups.auto);

  console.log("one name each");
  const names = await T(() => { const tl = sel => ((document.querySelector("#tools .rpanel " + sel + " .tl") || {}).textContent || "").trim();
    const L = [...document.querySelectorAll('#tools .rpanel[data-rp]:not([data-rp="mine"]) .tool .tl')].map(t => t.textContent.trim()), seen = {}, dup = [];
    L.forEach(n => { if (seen[n]) dup.push(n); seen[n] = 1; });
    const G = [...document.querySelectorAll('#tools .rpanel[data-rp]:not([data-rp="mine"]) .rgl')].map(g => g.textContent);
    return {dup, distance: tl('[data-tool="measure"]'), style: tl('[data-px="bDefaults"]'), matdef: tl('[data-fn="matdef"]'), ask: tl('[data-fn="askagent"]'), claude: (document.querySelector("#bClaude .tl") || {}).textContent, ai: (document.querySelector("#aiPanel .aih b") || {}).textContent.trim(),
      checkGroups: G.filter(g => g === "Check").length, measureGroupAndButton: G.includes("Measure") && L.includes("Measure"), defaults: L.filter(n => n === "Defaults").length, exportGroup: G.includes("Export"),
      tipDistance: (document.querySelector('#tools [data-tool="measure"]') || {}).title || ""}; });
  ok(!names.dup.length, "no two buttons share a name" + (names.dup.length ? ": " + names.dup.join(", ") : ""));
  ok(names.distance === "Distance" && /without saving/.test(names.tipDistance) && !names.measureGroupAndButton, "the quick measure is “Distance” (its tooltip: measures without saving) — Measure is the group alone");
  ok(names.style === "Style defaults" && names.matdef === "Material defaults" && !names.defaults, "two Defaults are now Style defaults and Material defaults");
  ok(names.checkGroups <= 1 && !names.exportGroup, "one Check group at most (Auto), no Export group (Material says Output)");
  ok(names.ask === "Takeoff agent" && names.claude === "Takeoff agent" && names.ai === "Takeoff agent", "the AI panel, the top-bar button and the ribbon all say Takeoff agent");
  ok(await T(() => /Auto takeoff/.test(document.querySelector("#rbAuto .tl").textContent)), "Auto takeoff keeps its name (the free agents)");

  console.log("one icon each");
  const icons = await T(() => { const sig = b => [...b.querySelectorAll("svg use")].map(u => u.getAttribute("href")).join("+"), by = {};
    [...document.querySelectorAll('#tools .rpanel[data-rp]:not([data-rp="mine"]) .tool, #topTools .tool, #stTools .tool, #stTools .tg')].filter(b => b.querySelector(".tl") && sig(b)).forEach(b => { const s = sig(b); (by[s] = by[s] || []).push((b.querySelector(".tl").textContent || "").trim()); });   // (#stTools: Ortho, Polar, Cross-hair and Snap, in the status bar)
    const sym = id => (document.getElementById(id) || {innerHTML: ""}).innerHTML, use = sel => sig(document.querySelector(sel) || document.createElement("i"));
    return {dup: Object.entries(by).filter(([s, L]) => L.length > 1 && !/^#i-chev$/.test(s)).map(([s, L]) => s + ": " + L.join(" / ")),
      gearSun: sym("i-cog") !== sym("i-sun") && /A7\.2/.test(sym("i-cog")) && use("#bSettings") === "#i-cog" && use('[data-px="bDim"]') === "#i-sun",
      joinLink: use('[data-mod="join"]') === "#i-join" && use('[data-fn="sheetlinks"]') === "#i-link" && sym("i-join") !== sym("i-link"),
      autoWand: use('[data-tool="auto"]') === "#i-auto" && use("#rbAuto").startsWith("#i-wand"), cmp: use('[data-rv="compare"]') !== use('[data-fn="cadcmp"]'),
      sheetWb: use('[data-px="vSheet"]') === "#i-sheet" && use('[data-fn="workbook"]') === "#i-workbook",
      xls: ['[data-fn="wbxls"]', '[data-fn="matxls"]'].every(s => use(s).includes("#i-xls")) && /#1d6f42/i.test(sym("i-xls")),
      eye: use('[data-px="bHideMk"]') === "#i-eye+#i-eyeoff" && use("#bHideMk") === "#i-eye+#i-eyeoff",
      ui: use("#bTZo") === "#i-uiminus" && use("#bTZi") === "#i-uiplus" && document.querySelector("#bTZo .tl").textContent.trim() === "UI –" && document.querySelector("#bTZi .tl").textContent.trim() === "UI +"
        && /^Interface size/.test(document.getElementById("bTZi").title) && /^Interface size/.test(document.getElementById("bTZo").title) && document.getElementById("uiZPct").textContent === "100 %",
      zoomNext: (() => { const a = [...document.querySelectorAll("#topTools .tool")].map(b => b.id || b.dataset.tool); return a.indexOf("bTZo") === a.indexOf("pan") + 1 && a.indexOf("bTZi") === a.indexOf("bTZr") + 1; })(),
      missing: [...document.querySelectorAll("#tools use, header use, #viewPop use")].map(u => u.getAttribute("href").slice(1)).filter(id => !document.getElementById(id))}; });
  ok(!icons.dup.length, "one icon = one command on the ribbon" + (icons.dup.length ? ": " + icons.dup.join(" | ") : ""));
  ok(icons.gearSun && icons.joinLink && icons.autoWand && icons.cmp && icons.sheetWb, "a toothed gear (Settings) ≠ the dimmer's sun · Join ≠ Link · Auto area's sparkle ≠ Auto takeoff's wand · Compare ≠ DWG compare · Sheet ≠ Workbook");
  ok(icons.xls && icons.eye, "the green Excel mark on both Excel exports; an eye / eye-off on Markups");
  ok(icons.ui && icons.zoomNext, "beside Pan: A− UI – · 100 % · A+ UI + — the interface size, as before");
  ok(!icons.missing.length, "every icon used is in the sprite" + (icons.missing.length ? ": " + icons.missing.join(", ") : ""));

  console.log("top bar: SVG icons, no emoji");
  const hdr = await T(EM => { const re = new RegExp(EM, "u"); return [...document.querySelectorAll("header button")].map(b => ({id: b.id, svg: !!b.querySelector("svg use, svg path"), emoji: re.test(b.textContent)})).filter(x => !x.svg || x.emoji); }, EMOJI.source);
  ok(!hdr.length, "every top-bar button has an SVG icon and no emoji / symbol" + (hdr.length ? ": " + JSON.stringify(hdr) : ""));
  ok(await T(() => ["bRename", "bSaveProj", "bNewTop", "bAdd", "bAddM", "bUndo", "bRedo", "bCmd", "bToolChest", "bSettings", "bWs", "bClaude", "bExport", "bContact", "bChat", "bProjects", "bModePdf", "bModeCad"].every(id => document.querySelector("header #" + id))), "every top-bar button kept, with its id (Inbox included)");
  ok(await T(() => { const b = document.getElementById("bCmd").querySelector("use"); return b && b.getAttribute("href") === "#i-cmdpal"; }), "Commands shows a command-palette icon");

  console.log("each Auto-tab button runs its Auto takeoff menu entry");
  const MENU = {fulltakeoff: "Full takeoff — rooms", rooms: "Rooms — every named room", tracefloor: "Trace floor — the whole floor", apartment: "Apartment — one unit", walls: "Walls — from", beams: "Beams — centre", slabs: "Slabs — outline", columns: "Columns and RCC walls —", blocks: "Block masonry —", lintels: "Lintels — ",
    doorswin: "Doors / windows — tags", finishes: "Finishes — plaster", namerooms: "Name rooms by contents", learnapply: "Apply skills —", learned: "Learned skills — how", ocr: "Read (OCR) —", scanlines: "Scan lines — show the lines",
    details: "Drawing details", checktakeoff: "Check takeoff —", askagent: "Takeoff agent — ask"};
  const keys = await T(() => Object.keys(zdTakeoff.AUTO_RUN).sort().join());
  const onTab = await T(() => [...document.querySelectorAll('#tools .rpanel[data-rp="auto"] [data-fn]')].map(b => b.dataset.fn).sort().join());
  ok(keys === onTab && keys === Object.keys(MENU).sort().join(), "the Auto tab has a button for each menu entry of the shared table (" + onTab.split(",").length + ")");
  await T(() => { const g = zdTakeoff.S.geo[zdTakeoff.S.key]; window.__vec = g.vec; if (!g.vec) g.vec = {spy: 1}; });   // (the scan-lines entry is offered once a scan is read)
  const spyBad = [];
  for (const [k, txt] of Object.entries(MENU)) {
    await T(k => { const Z = zdTakeoff; window.__spy = 0; window.__orig = Z.AUTO_RUN[k]; Z.AUTO_RUN[k] = () => { window.__spy++; }; }, k);
    await ribTo("auto"); await page.click(`#tools .rpanel[data-rp="auto"] [data-fn="${k}"]`); await wait(60);
    const a = await T(() => window.__spy);
    await T(() => zdTakeoff.autoMenu()); await wait(80);
    await page.locator("#ctx .ci:not(.dis)", {hasText: txt}).first().click({timeout: 2000}).catch(() => {}); await wait(60);
    const b = await T(() => window.__spy);
    await T(k => { zdTakeoff.AUTO_RUN[k] = window.__orig; }, k); await page.keyboard.press("Escape").catch(() => {});
    if (a !== 1 || b !== 2) spyBad.push(k + " (ribbon " + a + ", menu " + (b - a) + ")");
  }
  await T(() => { const g = zdTakeoff.S.geo[zdTakeoff.S.key]; if (window.__vec == null) delete g.vec; });
  ok(!spyBad.length, "a spy in the shared table is called once from the Auto tab and once from the menu, for all " + Object.keys(MENU).length + " entries" + (spyBad.length ? " — wrong: " + spyBad.join(", ") : ""));
  const AG = {fulltakeoff: "agFull", rooms: "agRooms", apartment: "agUnit", walls: "agWalls", beams: "agBeams", slabs: "agSlabs", columns: "agCols", blocks: "agBlock", doorswin: "agTags", finishes: "agFin", details: "aiDetails", checktakeoff: "agCheck"};
  const hits = await T(AG => { const ids = Object.values(AG), hit = []; const h = e => { const id = e.target && e.target.id; if (ids.includes(id)) { hit.push(id); e.stopImmediatePropagation(); e.preventDefault(); } };
    window.addEventListener("click", h, true); try { Object.keys(AG).forEach(k => zdTakeoff.AUTO_RUN[k]()); } finally { window.removeEventListener("click", h, true); } return hit.join(); }, AG);
  ok(hits === Object.values(AG).join(), "…and the table's entries press the same free agents as before (Full takeoff → agFull … Check → agCheck)");
  await T(() => zdTakeoff.AUTO_RUN.askagent()); await wait(150);
  ok(await T(() => document.getElementById("aiPanel").classList.contains("on")), "Takeoff agent opens the agent's panel");
  await page.click("#bClaude"); await wait(150);
  await T(() => { const g = zdTakeoff.S.geo[zdTakeoff.S.key]; window.__vec = g.vec; if (!g.vec) g.vec = {spy: 1}; zdTakeoff.autoMenu(); }); await wait(100);
  const sameName = await T(() => { const M = [...document.querySelectorAll("#ctx .ci .ct")].map(x => x.textContent.replace(/^(🧠|✓)\s*/u, "").trim());
    const B = [...document.querySelectorAll('#tools .rpanel[data-rp="auto"] [data-fn]')].concat(['autowin', 'hatchsplit', 'symbols', 'levels', 'cutfill'].map(f => document.querySelector(`#tools .rpanel[data-rp="takeoff"] [data-fn="${f}"]`)));
    return B.map(b => b.querySelector(".tl").textContent.trim()).filter(n => !M.some(t => t === n || t.startsWith(n + " ")) ); });
  await page.keyboard.press("Escape"); await T(() => { const g = zdTakeoff.S.geo[zdTakeoff.S.key]; if (window.__vec == null) delete g.vec; });
  ok(!sameName.length, "each ribbon button in the Auto takeoff menu goes by the same name there (Rooms in box, Hatch areas, My symbols, Scan lines …)" + (sameName.length ? " — not: " + sameName.join(", ") : ""));
  const palOnce = await T(() => { const L = zdTakeoff.paletteCmds().map(c => c.t), n = re => L.filter(t => re.test(t)).length;
    return {trace: n(/^Trace (the whole )?floor\b/), learned: n(/^Learned skills\b/), name: n(/^Name rooms\b/), box: n(/^Rooms in box\b|every room in a window/), hatch: n(/^(Hatch areas|Areas by hatch)\b/), apply: n(/^Apply (learned )?skills\b/), cutfill: n(/^Cut \/ fill\b/), scan: n(/^Scan lines\b|lines read from a scan/), backups: n(/^Backups\b/)}; });
  ok(Object.values(palOnce).every(v => v === 1), "Ctrl+K lists each of those once, by its ribbon name " + JSON.stringify(palOnce));
  const renamed = await T(() => ["Measure", "Defaults", "Trace the whole floor — every room, washroom, corridor", "Apply learned skills to the rooms on this page", "Areas by hatch pattern — ceilings / floors", "Name rooms by contents (this page) — Bath"].map(t => (zdTakeoff.keyCmd(t) || {t: "—"}).t.split(" — ")[0]).join(" | "));
  ok(renamed === "Distance | Material defaults | Trace floor | Apply skills | Hatch areas | Name rooms", "a shortcut saved under a command's old name still runs it (" + renamed + ")");

  console.log("My tools saved with the old keys");
  await T(() => localStorage.setItem("zdTakeoffTb", JSON.stringify({mine: ["export/bAdd", "review/typical", "costing/bNewCond", "review/sheetlinks", "costing/validate", "takeoff/draw", "gone/rect"],
    off: ["costing/validate", "review/typical"], order: {"export/0": ["export/bExportAll", "export/bExport"]}, tabs: ["export"]})));
  await open();
  const mig = await T(() => ({o: JSON.parse(localStorage.getItem("zdTakeoffTb")), shown: [...document.querySelectorAll("#mineBox [data-mine]")].map(c => c.dataset.mine),
    names: [...document.querySelectorAll("#mineBox [data-mine]")].map(c => (c.querySelector(".tl") || {}).textContent),
    typHidden: (document.querySelector('#tools [data-rp="takeoff"] [data-rv="typical"]') || {style: {}}).style.display === "none", valShown: (document.querySelector('#tools [data-rp="review"] [data-rv="validate"]') || {style: {}}).style.display !== "none",
    fileHidden: document.querySelector('#tools .rtab[data-rtab="file"]').style.display === "none", firstOut: (document.querySelector('#tools [data-rp="file"] [data-g="0"] .tool') || {dataset: {}}).dataset.px}));
  ok(mig.shown.length === 7 && mig.names.join("|") === "Add PDF / DWG|Typical|New condition|Sheet links|Check before export|Length|Rect", "a list saved with the old keys still shows its 7 tools: " + mig.names.join(", "));
  ok(mig.o.mine.join() === "file/bAdd,takeoff/typical,takeoff/bNewCond,markup/sheetlinks,review/validate,takeoff/draw,gone/rect", "…and is saved back under the new tabs (" + mig.o.mine.join(", ") + ")");
  ok(mig.typHidden && mig.valShown && mig.o.off.join() === "takeoff/typical", "a hidden Typical stays hidden on its new tab; hiding Costing's copy of Check before export never hides Review's");
  ok(mig.fileHidden && (mig.o.tabs || []).join() === "file" && mig.firstOut === "bExportAll" && mig.o.order["file/0"], "a hidden Export tab is the hidden File tab; a group's saved order follows it");
  await T(() => localStorage.setItem("zdTakeoffTb", JSON.stringify({off: ["review/typical"], tabs: ["export"]})));   // My tools never set up: the owner's set
  await open();
  const mig2 = await T(() => ({o: JSON.parse(localStorage.getItem("zdTakeoffTb")), n: document.querySelectorAll("#mineBox [data-mine]").length, start: zdTakeoff.MINE_START.length,
    typHidden: (document.querySelector('#tools [data-rp="takeoff"] [data-rv="typical"]') || {style: {}}).style.display === "none", fileHidden: document.querySelector('#tools .rtab[data-rtab="file"]').style.display === "none"}));
  ok(!mig2.o.mine && (mig2.o.tabs || []).join() === "file" && (mig2.o.off || []).join() === "takeoff/typical" && mig2.typHidden && mig2.fileHidden && mig2.n === mig2.start,
    "…the same with no My tools saved: the hidden Export tab and Typical move, My tools stays the owner's set (" + mig2.n + " tools, not saved)");
  await T(() => { localStorage.removeItem("zdTakeoffTb"); zdTakeoff.mineSet(zdTakeoff.MINE_START.slice()); }); await wait(150);
  ok(await T(() => zdTakeoff.MINE_START.includes("file/bAdd") && !zdTakeoff.MINE_START.some(k => k.startsWith("export/")) && zdTakeoff.MINE_START.every(k => zdTakeoff.tbAll().some(x => x.k === k)) && document.querySelectorAll("#mineBox [data-mine]").length === zdTakeoff.MINE_START.length),
    "the owner's starting My tools: the same " + await T(() => zdTakeoff.MINE_START.length) + " tools, in order, all found");
  const eyes = await T(() => { zdTakeoff.mineSet(zdTakeoff.MINE_START.slice()); const C = [...document.querySelectorAll("#mineBox [data-mine]")];   // (checked at once, before the 0.8 s sync)
    return {bad: C.filter(c => c.__src && c.classList.contains("on") !== c.__src.classList.contains("on")).map(c => c.dataset.mine), on: C.filter(c => c.classList.contains("vis") && c.classList.contains("on")).length}; });
  ok(!eyes.bad.length && eyes.on >= 1, "a rebuilt My tools shows each switch as it is at once (" + eyes.on + " eye switches on, none shown hidden by mistake)" + (eyes.bad.length ? " — wrong: " + eyes.bad.join(", ") : ""));

  console.log("a hidden tab, and a group's order saved before the tools moved");
  await T(() => localStorage.setItem("zdTakeoffTb", JSON.stringify({tabs: ["mine"]})));   // My tools tab unticked, the start-up tab left as My tools
  await open();
  ok(await tab() === "takeoff", "with the My tools tab hidden the ribbon opens on Takeoff, not File (" + await tab() + ")");
  await ribTo("review");
  await T(() => { const o = JSON.parse(localStorage.getItem("zdTakeoffTb")); o.tabs = ["mine", "review"]; localStorage.setItem("zdTakeoffTb", JSON.stringify(o)); zdTakeoff.mineSet(zdTakeoff.tbPref().mine); }); await wait(120);
  ok(await tab() === "takeoff", "hiding the tab you are on brings Takeoff forward (" + await tab() + ")");
  const OLD ={"takeoff/5": ["takeoff/floors", "takeoff/floorbox"], "takeoff/fast": ["takeoff/quick", "takeoff/rbAuto", "takeoff/rbNos"],
    "markup/0": ["markup/cloud", "markup/note", "markup/arrow", "markup/dimension", "markup/hilite"],   // (Cloud put before Note by the user: kept)
    "view/2": ["view/bDim", "view/bBg_auto", "view/bBg_black", "view/bBg_white", "view/bBoost", "view/bMono", "view/bPdfBw", "view/bLayers"]};
  await T(O => localStorage.setItem("zdTakeoffTb", JSON.stringify({order: O})), OLD);
  await open();
  const grp = await T(() => { const key = b => b.dataset.tool || b.dataset.mod || b.dataset.rv || b.dataset.px || b.dataset.fn || b.id;
    const g = (p, id) => { const G = [...document.querySelectorAll(`#tools .rpanel[data-rp="${p}"] .rg`)].find((x, i) => (x.dataset.g || "") === id) || [...document.querySelectorAll(`#tools .rpanel[data-rp="${p}"] .rg`)][+id]; return [...G.querySelector(".rgb").children].map(key).join(" "); };
    return {setup: g("takeoff", "5"), fast: g("takeoff", "fast"), ann: g("markup", "0"), view: [...document.querySelector('#tools .rpanel[data-rp="view"] [data-px="bLw"]').closest(".rgb").children].map(key).join(" ")}; });
  ok(grp.setup === "cal floors floorbox typical" && grp.fast === "quick bNewCond rbAuto rbNos", "an order saved before the move: Scale first in Setup, New condition after Quick items (" + grp.setup + " | " + grp.fast + ")");
  ok(grp.ann === "cloud note mk_text mk_callout arrow dimension hilite" && /bBoost bLw bMono/.test(grp.view), "…the user's own order kept, each new tool beside the one it follows (" + grp.ann + " | Line weights: " + grp.view + ")");
  await T(() => { localStorage.removeItem("zdTakeoffTb"); }); await open();
  ok(await T(() => { const o = zdTakeoff.setPages().find(p => p.id === "general").rows.find(r => r.n === "Ribbon tab when the app opens").o.map(x => x[0]); return o.includes("file") && o.includes("auto") && !o.includes("export"); }), "Settings › start-up tab offers File and Auto (not Export)");
  await page.click("#bCustTb"); await wait(250);
  ok(await T(() => ["file", "auto"].every(t => document.querySelector(`#dlgB [data-tbtab="${t}"]`)) && !!document.querySelector('#dlgB [data-tbk="takeoff/typical"]') && !document.querySelector('#dlgB [data-tbk="review/typical"]')), "Customize lists the File and Auto tabs and Typical under Takeoff");
  await T(() => document.getElementById("dlgCancel").click()); await wait(150);

  console.log("keys bring the tool's tab forward");
  await page.click("#bNewCond"); await page.selectOption("#cPre", {label: "Floor area"}); await page.click("#dlgOk"); await wait(250);
  await T(() => zdTakeoff.setSave({ribFollow: "always"}));
  const follow = [];
  for (const [k, t] of [["r", "takeoff"], ["n", "markup"], ["m", "takeoff"], ["e", "takeoff"], ["t", "markup"]]) { await page.keyboard.press("Escape"); await ribTo("review"); await page.mouse.move(700, 450); await page.keyboard.press(k); await wait(120); const at = await tab(); if (at !== t) follow.push(k + " → " + at); }
  await page.keyboard.press("Escape"); await page.keyboard.press("v"); await T(() => zdTakeoff.setSave({ribFollow: "smart"}));
  ok(!follow.length, "R, M, E → Takeoff; N, T → Markup" + (follow.length ? " — wrong: " + follow.join(", ") : ""));

  console.log("the tab row on one line at 1366 px, each tab's tools one row, labels at most two lines");
  for (const look of ["pro", "colourful", "classic"]) {
    await T(l => zdTakeoff.setSave({look: l}), look); await wait(250);
    const r = await T(() => { const vis = e => e.offsetParent !== null && e.getBoundingClientRect().width > 0;
      const tabs = [...document.querySelectorAll("#tools .rtab")].filter(vis).map(e => e.getBoundingClientRect()), tops = [...document.querySelectorAll("#topTools .tool")].filter(vis).map(e => e.getBoundingClientRect());
      const all = tabs.concat(tops); const probe = document.createElement("i"); probe.style.background = "var(--blue)"; document.body.appendChild(probe); const blue = getComputedStyle(probe).backgroundColor; probe.remove();
      const ft = document.querySelector('#tools .rtab[data-rtab="file"]');
      return {n: tabs.length, spread: Math.round(Math.max(...all.map(b => b.top + b.height / 2)) - Math.min(...all.map(b => b.top + b.height / 2))), h: Math.round(document.querySelector(".rtabs").getBoundingClientRect().height),
        hdr: Math.round(document.querySelector("header").getBoundingClientRect().height), inbox: !!document.querySelector("#bChat .tl") && document.querySelector("#bChat .tl").offsetParent !== null, fileBg: getComputedStyle(ft).backgroundColor, blue}; });
    ok(r.n === 10 && r.spread <= 6 && r.h <= 44, look + ": the ten tabs and the top strip on one line (" + r.h + " px high)");
    ok(r.inbox && r.hdr < 46, look + ": Inbox keeps its name in the top bar, still one row (" + r.hdr + " px high)");
    if (look === "classic") ok(r.fileBg === r.blue, "classic: the File tab in Classic's own blue, the ribbon's accent there (" + r.fileBg + ")");
    if (look === "pro") await shot("tabs-1366");
  }
  await T(() => zdTakeoff.setSave({look: "pro"})); await wait(200);
  const rowsBad = [], linesBad = [];
  for (const t of ["file", "mine", "takeoff", "auto", "modify", "markup", "review", "costing", "material", "view"]) {
    await ribTo(t);
    const r = await T(t => { const pn = document.querySelector(`#tools .rpanel[data-rp="${t}"]`), B = [...pn.querySelectorAll(".tool")].filter(b => b.offsetParent && !b.classList.contains("rsm"));   // (a group the ribbon folded to small buttons stacks them three high: tests/test_takeoff_fit.js checks those)
      const rows = new Set(B.map(b => Math.round(b.getBoundingClientRect().top / 8))).size;
      const tall = B.map(b => b.querySelector(".tl")).filter(Boolean).filter(l => { const s = getComputedStyle(l), lh = parseFloat(s.fontSize) * 1.15; return l.getBoundingClientRect().height > lh * 2 + 2; }).map(l => l.textContent);
      const over = B.filter((b, i) => i && b.getBoundingClientRect().left < B[i - 1].getBoundingClientRect().right - 1 && Math.abs(b.getBoundingClientRect().top - B[i - 1].getBoundingClientRect().top) < 4).map(b => (b.querySelector(".tl") || {}).textContent);
      return {rows, tall, over}; }, t);
    if (r.rows > 1) rowsBad.push(t + " " + r.rows + " rows");
    if (r.tall.length || r.over.length) linesBad.push(t + ": " + r.tall.concat(r.over.map(x => "overlaps " + x)).join(", "));
    if (SHOTS) await page.screenshot({path: path.join(SHOTS, "layout-tab-" + t + ".png"), clip: {x: 0, y: 0, width: 1366, height: 160}});
  }
  ok(!rowsBad.length, "each tab's tools on one row at 1366 × 768" + (rowsBad.length ? " — " + rowsBad.join(", ") : ""));
  ok(!linesBad.length, "every label at most two short lines, none running into the next" + (linesBad.length ? " — " + linesBad.join(" | ") : ""));
  ok(await T(() => document.querySelector("header").getBoundingClientRect().height < 60), "the top bar is one row at 1366 px (Professional)");

  console.log("File tab");
  await ribTo("file");
  ok(await T(() => ["bProjects", "bNewTop", "bSaveProj", "bAdd", "bAddM", "bExport", "bExportAll"].every(id => !!document.querySelector(`#tools [data-rp="file"] [data-px="${id}"]`)) && ["backups", "recover"].every(f => !!document.querySelector(`#tools [data-rp="file"] [data-fn="${f}"]`))), "Projects, New project, Save, Backups, Recover · Add PDF / DWG, Import · Export, Export all projects");
  await page.click('#tools [data-px="bExportAll"]'); await wait(300);
  ok(await T(() => document.getElementById("dlgBack").classList.contains("on")), "Export all projects opens its window");
  await T(() => document.getElementById("dlgCancel").click()); await wait(150);
  const mine0 = await T(() => zdTakeoff.tbPref().mine.slice());
  await T(m => zdTakeoff.mineSet(m.concat(["file/backups"])), mine0); await wait(60);
  await T(() => document.documentElement.classList.add("zd-team")); await wait(60);
  ok(await T(() => ["backups", "recover"].every(f => document.querySelector(`#tools [data-fn="${f}"]`).offsetParent === null)), "the team view hides Backups and Recover");
  ok(await T(() => { const c = document.querySelector('#mineBox [data-mine="file/backups"]'); return !!c && c.hasAttribute("data-bak") && getComputedStyle(c).display === "none"; }), "…and their copy in My tools");
  await T(() => document.documentElement.classList.remove("zd-team"));
  await T(m => zdTakeoff.mineSet(m), mine0); await wait(60);

  console.log("View ▾ = the View tab's switches");
  await ribTo("view"); await page.click("#bView"); await wait(150);
  const vw = await T(() => { const tgt = b => b.dataset.px || b.dataset.vpx || b.id;
    const tabL = [...document.querySelectorAll('#tools [data-rp="view"] .tool')].map(tgt), popL = [...document.querySelectorAll("#viewPop .vbt")].map(tgt);
    const both = tabL.filter(k => popL.includes(k)), sw = ["bHideMk", "rbDimHide", "bLbl", "rbLblDed", "bLegend", "bMini", "bDim", "bBg_auto", "bBg_black", "bBg_white", "bBoost", "bLw", "bMono", "bPdfBw", "bLayers"];
    const st = e => { const s = getComputedStyle(e); return s.backgroundColor + "|" + s.borderTopColor + "|" + s.color; };
    const on = popL.filter(k => { const p = [...document.querySelectorAll("#viewPop .vbt")].find(b => tgt(b) === k), r = [...document.querySelectorAll('#tools [data-rp="view"] .tool')].find(b => tgt(b) === k); return p && r && p.classList.contains("on") && r.classList.contains("on"); });
    const same = on.every(k => { const p = [...document.querySelectorAll("#viewPop .vbt")].find(b => tgt(b) === k), r = [...document.querySelectorAll('#tools [data-rp="view"] .tool')].find(b => tgt(b) === k); return st(p) === st(r); });
    return {order: popL.join() === both.join(), all: sw.every(k => popL.includes(k) && tabL.includes(k)), on: on.length, same, popL: popL.join(" ")}; });
  ok(vw.order && vw.all, "the View ▾ lists the View tab's switches in the View tab's order: " + vw.popL);
  ok(vw.on >= 2 && vw.same, "…with the same “on” tile (" + vw.on + " switches on in both)");
  await shot("viewpop");
  await page.click('#viewPop [data-vpx="rbDimHide"]'); await wait(150);
  ok(await T(() => zdTakeoff.S.hideDim === true && !document.getElementById("rbDimHide").classList.contains("on") && !document.querySelector('#viewPop [data-vpx="rbDimHide"]').classList.contains("on")), "Dimensions from the View ▾ hides them, and both copies show it off");
  await page.click('#viewPop [data-vpx="rbDimHide"]'); await wait(150); await page.keyboard.press("Escape");
  const dim = [];
  await T(() => { if (zdTakeoff.S.dim) document.getElementById("bDim").click(); }); dim.push(await T(() => [document.getElementById("ribDimLbl").textContent, document.getElementById("ribDimPct").value, document.getElementById("dimLbl").textContent, document.getElementById("dimPct").value].join()));
  await T(() => document.getElementById("bDim").click()); dim.push(await T(() => [document.getElementById("ribDimLbl").textContent, document.getElementById("ribDimPct").value, zdTakeoff.S.dimPct].join()));
  await T(() => { if (zdTakeoff.S.dim) document.getElementById("bDim").click(); });
  const pct = (dim[1] || "").split(",")[2];
  ok(dim[0] === "0%,0,0%,0" && dim[1] === pct + "%," + pct + "," + pct, "the dimmer's label agrees with its slider: off → 0 % at 0; on → " + pct + " % at " + pct + " (" + dim.join(" | ") + ")");

  console.log("menus: the screenshot pin at the bottom");
  await T(() => zdTakeoff.autoMenu()); await wait(100);
  const pin = await T(() => { const m = document.getElementById("ctx"), K = [...m.children]; const last = K[K.length - 1], prev = K[K.length - 2]; return {last: last && last.textContent, sep: prev && prev.classList.contains("csep"), first: K[0] && K[0].textContent}; });
  ok(/Keep this menu open/.test(pin.last) && pin.sep && !/Keep/.test(pin.first), "📌 Keep this menu open is the last item, after a line (the menu starts with its title: " + (pin.first || "").slice(0, 20) + ")");
  for (const h of [900, 620, 420]) { await page.setViewportSize({width: 1366, height: h}); await wait(120); await T(() => zdTakeoff.autoMenu()); await wait(100); await page.locator("#ctx .ci").last().scrollIntoViewIfNeeded();
    const b = await T(() => { const m = document.getElementById("ctx").getBoundingClientRect(), l = document.querySelector("#ctx .ci:last-child").getBoundingClientRect(); return [m.top, m.bottom, l.bottom, innerHeight].map(Math.round); }); ok(b[0] >= 0 && b[1] <= b[3] && b[2] <= b[3], "the longest menu stays inside a window " + h + " px high, its last line in reach (" + b + ")"); }
  await page.setViewportSize({width: 1366, height: 768}); await wait(120); await T(() => zdTakeoff.autoMenu()); await wait(100);
  await page.locator("#ctx .ci", {hasText: "Keep this menu open"}).click(); await wait(100);
  ok(await T(() => zdTakeoff.S.ctxPinned && document.getElementById("ctx").classList.contains("on") && /Unpin this menu/.test(document.getElementById("ctx").textContent)), "…and still pins the menu (Unpin this menu)");
  await page.locator("#ctx .ci", {hasText: "Unpin this menu"}).click(); await wait(100); await page.keyboard.press("Escape"); await page.mouse.click(700, 450); await wait(100);

  console.log("a notice never covers a window's buttons");
  for (const h of [950, 768, 560]) { await page.setViewportSize({width: 1366, height: h}); await wait(120); await T(() => { zdTakeoff.ocrDialog(); }); await page.waitForSelector("#dlgOk"); await T(() => { const t = document.getElementById("toast"); t.textContent = "A long notice about the drawing just opened, its units, its scale, its layers and the number of objects in it"; t.style.display = "block"; }); await wait(60);
    const c = await T(() => { const t = document.getElementById("toast").getBoundingClientRect(), f = document.getElementById("dlgF").getBoundingClientRect(), b = document.getElementById("dlgOk").getBoundingClientRect(), e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return {clear: t.bottom <= f.top || t.top >= f.bottom, hit: e && e.id}; });
    ok(c.clear && c.hit === "dlgOk", `window open, ${h} px high: the notice is clear of its buttons, and a click reaches them`); await page.keyboard.press("Escape"); await wait(80); }
  ok(await T(() => { const t = document.getElementById("toast"), r = t.getBoundingClientRect(); const low = r.top > innerHeight / 2; t.style.display = "none"; return low; }), "no window: the notice is at the foot of the page, as before"); await page.setViewportSize({width: 1366, height: 768}); await wait(120);

  console.log("interface size");
  await page.click("#bTZi"); await wait(250);
  ok(await T(() => document.getElementById("uiZPct").textContent === "110 %"), "A+ makes the software 110 % and says so beside it");
  await page.click("#bTZr"); await wait(250);
  ok(await T(() => document.getElementById("uiZPct").textContent === "100 %" && !localStorage.getItem("zdUiZoom")), "a click on the % brings it back to 100 %");

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
