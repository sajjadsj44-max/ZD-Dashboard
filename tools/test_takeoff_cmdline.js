#!/usr/bin/env node
/* Browser tests for the PDF Takeoff's command line, Polygon tool and selection commands (takeoff/):

     python3 -m http.server 8765 &            # from the repo root
     TK_LIBS=/path/with/node_modules node tools/test_takeoff_cmdline.js

   TK_LIBS holds pdfjs-dist, exceljs, pdf-lib, @mlightcad/libredwg-web and @mlightcad/dxf-json (the DXF part, as test_takeoff_edmode.js).
   The status bar's command line: it never guesses (every 1–2-letter line is an alias that runs its command, or "Unknown command" with
   the nearest 5 and nothing run — a spy stands in for the commands), AutoCAD's aliases (pl a Length run, not Plot; e, c, t, la …),
   a unique 4+ letter start runs and an ambiguous one does not, the list above the line (↑ ↓ Enter Space Esc, a click), your own aliases
   (added, warned when they take over a built-in one, kept over a reload), typed numbers, Enter repeats, history, no shortcut leaks;
   typing on the drawing in AutoCAD Mode against PDF Mode's single keys, and the AutoCAD keys chip; la <name> on a DXF's layers and blocks.
   The review fixes: the mouse over a row only shows it, the panels' own buttons (Auto, New, Rooms …) never run by a name, "Units:" /
   "Background:" stay part of a name, no list over a window, A in a rectangle, C closes a run, an emptied line repeats nothing, F8 in the
   line, an alias to a toggle (Show / Hide) used twice, the repeat of the row picked — and a real run of every unknown line.
   Then the regular Polygon (area and length, against hand-worked geometry), Invert selection (Ctrl+I), Quick select and Deselect. */
const path = require("path"), fs = require("fs");
let pw;
try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const {makePdf} = require("./takeoff_fixture.js");
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/";
const LIBS = process.env.TK_LIBS || "", FIX = path.join(__dirname, "cad_fixtures");
let fails = 0, passes = 0;
function ok(cond, msg){ if (cond) { passes++; console.log("  ✓ " + msg); } else { fails++; console.log("  ✗ " + msg); } }
const near = (a, b, t) => Math.abs(a - b) <= (t == null ? 0.01 : t);

(async () => {
  if (!LIBS || !fs.existsSync(path.join(LIBS, "pdfjs-dist/build/pdf.min.mjs"))) { console.log("TK_LIBS must hold pdfjs-dist (and exceljs) — see the header"); process.exit(2); }
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({viewport: {width: 1440, height: 900}}); await require("./zd_unlock")(ctx);
  await ctx.route(/cdn\.jsdelivr\.net/, r => {
    const u = r.request().url(), H = {"Access-Control-Allow-Origin": "*"}, js = "text/javascript";
    if (/pdf\.worker\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.worker.min.mjs"), contentType: js, headers: H});
    if (/pdf\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.min.mjs"), contentType: js, headers: H});
    if (/exceljs/.test(u)) return r.fulfill({path: path.join(LIBS, "exceljs/dist/exceljs.min.js"), contentType: js, headers: H});
    if (/pdf-lib.*esm/.test(u)) return r.fulfill({path: path.join(LIBS, "pdf-lib/dist/pdf-lib.esm.min.js"), contentType: js, headers: H});
    if (/pdf-lib/.test(u)) return r.fulfill({path: path.join(LIBS, "pdf-lib/dist/pdf-lib.min.js"), contentType: js, headers: H});
    let m = /@mlightcad\/libredwg-web@[^/]+\/(.+)$/.exec(u); if (m) return r.fulfill({path: path.join(LIBS, "@mlightcad/libredwg-web", m[1]), contentType: /\.wasm$/.test(m[1]) ? "application/wasm" : js, headers: H});
    m = /@mlightcad\/dxf-json@[^/]+\/(.+)$/.exec(u); if (m) return r.fulfill({path: path.join(LIBS, "@mlightcad/dxf-json", m[1]), contentType: js, headers: H});
    return r.abort();
  });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/favicon/.test(m.text())) errors.push("console: " + m.text()); });
  const T = (fn, a) => page.evaluate(fn, a);
  const wait = ms => page.waitForTimeout(ms || 150);
  const scr = async (x, y) => T(([x, y]) => { const S = zdTakeoff.S, r = document.getElementById("stage").getBoundingClientRect(); return [r.left + x * S.view.s + S.view.tx, r.top + (S.base.height - y) * S.view.s + S.view.ty]; }, [x, y]);
  const click = async (x, y) => { const p = await scr(x, y); await page.mouse.move(p[0], p[1]); await wait(40); await page.mouse.down(); await page.mouse.up(); await wait(80); };
  const cmd = async q => { await page.click("#cmdLine"); await page.fill("#cmdLine", q); await page.press("#cmdLine", "Enter"); await wait(150); };
  const items = () => T(() => zdTakeoff.P.proj.items.map(i => ({id: i.id, cond: i.cond, pts: i.pts, type: (zdTakeoff.P.proj.conds.find(c => c.id === i.cond) || {}).type})));
  const sel = () => T(() => [...zdTakeoff.selIds()].sort());
  const pop = () => T(() => { const p = document.getElementById("cmdPop"), R = [...p.querySelectorAll(".cmdopt")];
    return {vis: !p.hidden, rows: R.map(r => r.querySelector(".cmdopt-t").textContent), al: R.map(r => r.querySelector(".cmdopt-al").textContent), on: R.findIndex(r => r.classList.contains("on")), head: (p.querySelector(".cmdpop-h") || {}).textContent || ""}; });
  const spyOn = () => T(() => { window.__ran = []; zdTakeoff.cmdSpy(c => window.__ran.push(c.t)); });
  const spyOff = () => T(() => zdTakeoff.cmdSpy(null));
  const ran = () => T(() => { const r = window.__ran.slice(); window.__ran.length = 0; return r; });
  const active = () => T(() => document.activeElement && document.activeElement.id);
  const field = () => page.inputValue("#cmdLine");
  const toastTxt = () => T(() => document.getElementById("toast").textContent);
  const stageMid = async () => { const b = await page.locator("#stage").boundingBox(); return [b.x + b.width * 0.55, b.y + b.height * 0.5]; };
  const chip = () => T(() => { const b = document.getElementById("cmdKeys"); return b.textContent + "|" + b.getAttribute("aria-pressed"); });   // one name; on / off in aria-pressed
  const nI = () => T(() => zdTakeoff.P.proj.items.length);

  await page.goto(URL, {waitUntil: "load"}); await wait(600);
  await page.click("#bNewProj"); await page.fill("#dlgName", "Command line test"); await page.click("#dlgOk"); await wait(400);
  await page.setInputFiles("#fileIn", {name: "test-plans.pdf", mimeType: "application/pdf", buffer: makePdf()});
  await page.waitForFunction(() => zdTakeoff.S.page && zdTakeoff.P.proj.scales[zdTakeoff.S.key] && zdTakeoff.S.geo[zdTakeoff.S.key], null, {timeout: 20000});
  const k = await T(() => zdTakeoff.P.proj.scales[zdTakeoff.S.key].ptPerFt);
  ok(near(k, 9), "fixture scale is 9 pt per ft (" + k + ")");
  await page.click("#bNewCond"); await page.selectOption("#cPre", {label: "Floor area"}); await page.click("#dlgOk"); await wait(250);
  await page.keyboard.press("s"); await wait(80);   // snap off: free points

  console.log("command line");
  ok(await page.isVisible("#cmdLine"), "the status bar has a command line");
  await cmd("pol 8");
  ok(await T(() => zdTakeoff.S.tool) === "polygon" && await T(() => zdTakeoff.polySides()) === 8, "‘pol 8’ starts Polygon with 8 sides");
  ok(/POL 8 → Polygon with 8 sides/.test(await page.innerText("#cmdSay")), "the command line echoes what ran (" + await page.innerText("#cmdSay") + ")");
  await page.keyboard.press("Escape"); await T(() => zdTakeoff.setTool("select")); await wait(80);
  await cmd("");
  ok(await T(() => zdTakeoff.S.tool) === "polygon", "Enter on an empty line repeats the last command");
  await T(() => zdTakeoff.setTool("select"));
  await cmd("zzqq");
  ok(/Unknown command ‘zzqq’/.test(await page.innerText("#cmdSay")) && await T(() => zdTakeoff.S.tool) === "select", "an unknown command is said so, nothing runs");
  ok(await field() === "zzqq" && await active() === "cmdLine", "…the line stays, to fix it or pick from the list");
  await page.keyboard.press("Escape"); await page.click("#cmdLine"); await page.keyboard.type("r"); await wait(60);
  ok(await T(() => zdTakeoff.S.tool) === "select" && await field() === "r", "letters typed in the command line never reach the tool shortcuts");
  await page.keyboard.press("Escape"); await page.click("#cmdLine");
  await page.keyboard.press("ArrowUp"); ok(await field() === "zzqq", "↑ on an empty line brings back the last line typed");
  await page.keyboard.press("ArrowUp"); ok(await field() === "pol 8", "↑ again: the one before");
  await page.keyboard.press("Escape"); ok(await field() === "" && await active() !== "cmdLine", "Esc empties and leaves the command line");
  await page.mouse.move(700, 450); await page.keyboard.press(":"); await wait(60);
  ok(await active() === "cmdLine", "‘:’ on the drawing puts the cursor in the command line");
  await page.keyboard.press("Escape");
  ok(await T(() => zdTakeoff.cmdFind("tr").t.toLowerCase().startsWith("trim")), "alias tr → Trim");
  ok(await T(() => /quick select/i.test(zdTakeoff.cmdFind("qs").t)), "alias qs → Quick select");
  ok(await T(() => /invert/i.test(zdTakeoff.cmdFind("inv").t)), "alias inv → Invert selection");

  console.log("AutoCAD aliases");
  const F = q => T(q => { const c = zdTakeoff.cmdFind(q); return c ? c.t : null; }, q);
  for (const [q, rx] of [["e", /^Erase/], ["c", /^Circle$/], ["t", /^Text box$/], ["mt", /^Text box$/], ["la", /^Layers/], ["ma", /^Match$/], ["dli", /^Dimension$/], ["rev", /^Cloud$/],
    ["li", /^Properties/], ["bo", /^Auto area$/], ["pl", /^Length$/], ["l", /^Length$/], ["plot", /^Plot \/ print/], ["print", /^Plot \/ print/], ["re", /^Regen/], ["redo", /^Redo$/], ["mo", /^Properties/], ["m", /^Move$/],
    ["po", /^Polar tracking/], ["w", /^Auto area$/], ["u", /^Undo$/], ["p", /^Pan$/], ["op", /^Settings — every option/], ["el", /^Markup: Ellipse$/]]) {
    const t = await F(q); ok(t && rx.test(t), "alias " + q + " → " + (t || "nothing"));
  }
  ok(await T(() => { const A = zdTakeoff.PAL_ALIAS.map(x => x[0]); return new Set(A).size === A.length; }), "no alias is listed twice");
  ok(await T(() => { const L = zdTakeoff.paletteCmds(); return zdTakeoff.PAL_ALIAS.filter(([a]) => !L.amap.has(a)).map(x => x[0]); }).then(m => !m.length || (console.log("    missing: " + m), false)), "every built-in alias finds its command on a drawing page");
  await cmd("pl"); await wait(100);
  ok(await T(() => zdTakeoff.S.tool) === "draw" && !await T(() => document.getElementById("dlgBack").classList.contains("on")), "‘pl’ starts a Length run (AutoCAD's PLINE) — not Plot");
  ok(/PL → Length/.test(await page.innerText("#cmdSay")), "…and says so (" + await page.innerText("#cmdSay") + ")");
  await page.keyboard.press("Escape"); await T(() => zdTakeoff.setTool("select")); await wait(60);

  console.log("never a guess: every 1–2-letter line");
  const sweep = await T(() => {
    const Z = zdTakeoff, R = [], out = [], A = new Set(Z.PAL_ALIAS.map(x => x[0])), az = "abcdefghijklmnopqrstuvwxyz", Q = [...az], tool0 = Z.S.tool, n0 = Z.P.proj.items.length, u0 = Z.S.undo.length;
    for (const a of az) for (const b of az) Q.push(a + b);
    Z.cmdSpy(c => R.push(c.t)); const L = Z.paletteCmds();
    for (const q of Q) { R.length = 0; const r = Z.cmdRun(q), say = document.getElementById("cmdSay").textContent, rows = document.querySelectorAll("#cmdPop .cmdopt").length, vis = !document.getElementById("cmdPop").hidden;
      out.push({q, alias: A.has(q), ran: R.slice(), r, unk: say.indexOf("Unknown command ‘" + q + "’") === 0, dym: /did you mean/.test(say), rows, vis, want: Math.min(5, L.filter(c => Z.palScore(c, q, true) > 0).length)}); }
    Z.cmdSpy(null);
    return {out, still: Z.S.tool === tool0 && Z.P.proj.items.length === n0 && Z.S.undo.length === u0 && !document.getElementById("dlgBack").classList.contains("on")};
  });
  const al2 = sweep.out.filter(o => o.alias), un2 = sweep.out.filter(o => !o.alias);
  const badA = al2.filter(o => !(o.ran.length === 1 && o.r === o.ran[0])), badU = un2.filter(o => !(o.ran.length === 0 && o.r === null && o.unk && o.vis && o.rows === o.want && (!o.want || o.dym)));
  ok(al2.length >= 40 && !badA.length, al2.length + " aliases of 1–2 letters: each runs exactly its own command" + (badA.length ? " — not: " + badA.map(o => o.q + "→" + o.ran.join("|")).join(", ") : ""));
  ok(un2.length === 702 - al2.length && !badU.length, un2.length + " other 1–2-letter lines: nothing runs — ‘Unknown command’ with the nearest " + "(up to 5, by palScore) to click" + (badU.length ? " — not: " + badU.slice(0, 8).map(o => JSON.stringify(o)).join(" ") : ""));
  ok(sweep.still, "…and nothing else ran: the tool, the measurements and the undo list are as they were, no window opened");
  const real = await T(async () => {   // the same lines run for real: the spy only records, and lets anything run
    const Z = zdTakeoff, A = new Set(Z.PAL_ALIAS.map(x => x[0])), az = "abcdefghijklmnopqrstuvwxyz", Q = [...az].filter(q => !A.has(q)), R = [];
    for (const a of az) for (const b of az) if (!A.has(a + b)) Q.push(a + b);
    const tool0 = Z.S.tool, n0 = Z.P.proj.items.length, u0 = Z.S.undo.length, set0 = localStorage.getItem("zdTakeoffSet"), ed0 = Z.S.edMode;
    Z.cmdSpy(c => R.push(c.t), true); const res = Q.map(q => Z.cmdRun(q)); Z.cmdSpy(null);
    await new Promise(r => setTimeout(r, 400));
    return {n: Q.length, ran: R, out: res.filter(r => r !== null), still: Z.S.tool === tool0 && Z.P.proj.items.length === n0 && Z.S.undo.length === u0 && Z.S.edMode === ed0 && localStorage.getItem("zdTakeoffSet") === set0 && !document.getElementById("dlgBack").classList.contains("on") && !(document.getElementById("pal") && document.getElementById("pal").classList.contains("on"))};
  });
  ok(real.n === un2.length && !real.ran.length && !real.out.length && real.still, "a real run of the " + real.n + " unknown lines (no stand-in): nothing ran — tool, measurements, undo, settings and windows as they were" + (real.ran.length ? " — ran: " + real.ran.join(", ") : ""));
  await T(() => { document.getElementById("cmdPop").hidden = true; });

  console.log("whole names and 4+ letters");
  ok(await F("magn") && /^Magnifier/.test(await F("magn")), "‘magn’ — only Magnifier starts so: it runs (" + await F("magn") + ")");
  ok(await F("inver") === "Invert selection", "‘inver’ → Invert selection");
  ok(await F("mag") === null, "‘mag’ (3 letters, no alias) runs nothing, though only one name starts so");
  ok(await F("chec") === null && await F("quick") === null, "‘chec’ and ‘quick’ — several names start so (Check …, Quick items / Quick select): nothing runs");
  ok(await F("deselect all") === "Deselect all" && await F("auto area") === "Auto area" && await F("stretch") === "Stretch", "an exact name runs (deselect all, auto area, stretch)");
  const gen = []; for (const q of ["auto", "new", "check", "send", "save", "black", "hide", "wall", "beam", "slab", "bloc", "door", "fini"]) { const t = await F(q); if (t !== null) gen.push(q + " → " + t); }
  ok(!gen.length, "the panels' own buttons never run by a name typed: auto, new, check, send, save, black, hide, wall, beam, slab, bloc, door, fini run nothing" + (gen.length ? " — not: " + gen.join(", ") : ""));
  ok(await T(() => { const c = zdTakeoff.cmdFind("rooms"); return !!c && c.id === "fn:rooms" && !c.gen; }), "‘rooms’ is the Auto tab's own command (Rooms), not the panel's button");
  ok(await T(() => { const L = zdTakeoff.paletteCmds(); return ["#bBg_auto", "#aiNew", "#agRooms", "#agCheck"].every(id => L.some(c => c.id === id && c.gen)); }), "…they are still listed (Ctrl+K, the lists): Auto, New, Rooms, Check");
  ok(await F("feet") === null && await F("metres") === null && await F("white") === null && await F("drawing only") === null, "‘Units:’, ‘Background:’, ‘Workspace:’ stay part of the name: feet, metres, white, drawing only run nothing");
  ok(/^Units: feet/.test(await F("units: feet") || "") && await F("background: white") === "Background: white" && /^Text box$/.test(await F("text box") || "") && /^Markup: Text box$/.test(await F("markup: text box") || ""), "…the whole name runs (units: feet, background: white); Markup’s tools by their own name (text box) and by the whole one");
  await spyOn();
  await cmd("chec"); let r0 = await ran(), P0 = await pop();
  ok(!r0.length && P0.vis && P0.rows.length >= 2 && /Unknown command ‘chec’ — did you mean/.test(P0.head) && /^Check/.test(P0.rows[0]), "‘chec’ + Enter: Unknown, the Check commands offered (" + P0.rows.slice(0, 3).join(" | ") + ")");
  const links = await T(() => [...document.querySelectorAll("#cmdSay [data-cs]")].map(a => a.textContent));
  ok(links.length === P0.rows.length && links[0] === P0.rows[0].split(" — ")[0], "…the status bar names them too (" + links.join(", ") + ")");
  const pick = P0.rows[1]; await page.click("#cmdPop .cmdopt >> nth=1"); await wait(100);
  ok(JSON.stringify(await ran()) === JSON.stringify([pick]) && !(await pop()).vis && await field() === "", "a click on one of them runs it (" + pick + ")");
  await cmd("magn"); ok(/^Magnifier/.test((await ran())[0] || ""), "‘magn’ + Enter runs Magnifier");
  await cmd("chec"); await ran(); await T(() => document.querySelector("#cmdSay [data-cs]").click()); await wait(100);   // (the status bar may clip the names: a click on the element itself)
  ok(JSON.stringify(await ran()) === JSON.stringify([P0.rows[0]]), "a click on a name in the status bar runs it");
  await cmd("auto"); P0 = await pop();
  ok(!(await ran()).length && /Unknown command ‘auto’ — did you mean/.test(P0.head) && P0.rows.some(r => /^Auto area/.test(r)) && await field() === "auto", "‘auto’ + Enter: Unknown — Auto area and the rest offered (" + P0.rows.slice(0, 3).join(" | ") + ")");
  await page.keyboard.press("Escape");

  console.log("the list above the command line");
  await page.click("#cmdLine"); await page.keyboard.type("tr"); await wait(80);
  let p1 = await pop();
  ok(p1.vis && p1.rows.length >= 2 && p1.rows.length <= 6 && p1.on === 0 && /^Trim/.test(p1.rows[0]) && p1.al[0] === "TR", "typing ‘tr’ lists up to 6 — Trim first, chosen, its alias shown (" + p1.rows.length + ")");
  ok(await T(() => document.getElementById("cmdLine").getAttribute("aria-expanded")) === "true" && await T(() => document.getElementById("cmdLine").getAttribute("aria-activedescendant")) === "cmdOpt0", "the line is a combobox: expanded, the chosen row named");
  ok(await T(() => { const p = document.getElementById("cmdPop"), lb = document.getElementById("cmdPopL"), inp = document.getElementById("cmdLine");
    return !p.getAttribute("role") && lb.getAttribute("role") === "listbox" && inp.getAttribute("aria-controls") === "cmdPopL" && [...lb.children].every(r => r.getAttribute("role") === "option") && !lb.querySelector(".cmdpop-h, .cmdpop-f, a") && !!p.querySelector(".cmdpop-f [data-cal]") && document.getElementById("cmdSay").getAttribute("aria-live") === "polite"; }),
    "the listbox holds only the commands (the head, the foot and Aliases… beside it); what ran is read out (aria-live)");
  const ph = await pop(); await page.hover("#cmdPop .cmdopt >> nth=1"); await wait(60);
  ok((await pop()).on === 0, "the mouse over a row only shows it — the chosen one stays (" + ph.rows[1] + " under the mouse)");
  await page.keyboard.press("Enter"); await wait(80);
  ok(JSON.stringify(await ran()) === JSON.stringify([ph.rows[0]]), "…Enter runs the line typed (tr → " + ph.rows[0] + "), not the row under the mouse");
  await page.click("#cmdLine"); await page.keyboard.type("tr"); await wait(80); await page.hover("#cmdPop .cmdopt >> nth=1"); await page.keyboard.press(" "); await wait(80);
  ok(JSON.stringify(await ran()) === JSON.stringify([ph.rows[0]]), "…and Space too");
  await page.click("#cmdLine"); await page.keyboard.type("tr"); await wait(80);
  await page.keyboard.press("ArrowDown"); ok((await pop()).on === 1, "↓ chooses the next");
  await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowUp"); ok((await pop()).on === 1, "↑ goes back");
  const second = (await pop()).rows[1]; await page.keyboard.press("Enter"); await wait(80);
  ok(JSON.stringify(await ran()) === JSON.stringify([second]) && await field() === "" && !(await pop()).vis && await active() !== "cmdLine", "Enter runs the one chosen (" + second + "), the line empties and lets go");
  await page.click("#cmdLine"); await page.keyboard.type("c"); await page.keyboard.press(" "); await wait(80);
  ok(JSON.stringify(await ran()) === JSON.stringify(["Circle"]) && await field() === "", "Space runs the exact one, as AutoCAD (c → Circle)");
  await page.click("#cmdLine"); await page.keyboard.type("ro "); await wait(60);
  ok(!(await ran()).length && await field() === "ro " && /RO: Space, then the angle/.test((await pop()).head), "after ‘ro’ Space waits for the angle");
  await page.keyboard.type("45"); await page.keyboard.press("Enter"); await wait(80);
  ok(/^Rotate the selection 45°/.test((await ran())[0] || ""), "…‘ro 45’ + Enter rotates by 45°");
  await page.click("#cmdLine"); await page.keyboard.type("ro 45"); await wait(80); const pr = await pop();
  await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter"); await wait(80);
  ok(JSON.stringify(await ran()) === JSON.stringify([pr.rows[1]]) && /copy/.test(pr.rows[1] || ""), "‘ro 45’, ↓ to the 2nd row, Enter: that one runs (" + pr.rows[1] + ")");
  await cmd(""); ok(JSON.stringify(await ran()) === JSON.stringify([pr.rows[1]]), "…Enter on an empty line repeats that one, not the 1st");
  await page.click("#cmdLine"); await page.keyboard.type("auto "); await wait(60);
  ok(!(await ran()).length && await field() === "auto ", "‘auto’ + Space: the name goes on (auto area …), nothing runs");
  await page.keyboard.type("area"); await page.keyboard.press(" "); await wait(80);
  ok(JSON.stringify(await ran()) === JSON.stringify(["Auto area"]), "…‘auto area’ + Space runs Auto area");
  await page.click("#cmdLine"); await page.keyboard.type("stretch "); await wait(80);
  ok(JSON.stringify(await ran()) === JSON.stringify(["Stretch"]) && await field() === "", "a whole name no longer one goes on from + Space runs it (stretch)");
  await page.click("#cmdLine"); await page.keyboard.type("zzx"); await page.keyboard.press(" "); await wait(80);
  P0 = await pop(); ok(!(await ran()).length && /Unknown command ‘zzx’/.test(await page.innerText("#cmdSay")) && P0.vis && await field() === "zzx", "‘zzx’ + Space: nothing longer can follow — Unknown at once");
  await page.keyboard.press("Escape"); await wait(60);
  ok(!(await pop()).vis && await field() === "" && await active() !== "cmdLine", "Esc closes the list and leaves the line");
  await page.click("#cmdLine"); await page.keyboard.type("dli"); await wait(60);
  await page.click("#cmdPop .cmdopt >> nth=0"); await wait(80);
  ok(JSON.stringify(await ran()) === JSON.stringify(["Dimension"]), "a click in the list runs that one (dli → Dimension)");
  await page.click("#cmdLine"); await page.keyboard.type("x"); await page.keyboard.press("Backspace"); await wait(60);
  ok(!(await pop()).vis, "an empty line lists nothing");
  await page.keyboard.press("Escape");
  await T(() => zdTakeoff.setTool("select")); await page.mouse.move(...await stageMid()); await page.keyboard.press("m"); await wait(60);
  ok(await T(() => zdTakeoff.S.tool) === "measure" && await active() !== "cmdLine" && !(await pop()).vis, "PDF Mode: a key on the drawing stays a tool key (M → Measure) — the line takes no focus, no list");
  await page.keyboard.press("Escape"); await T(() => zdTakeoff.setTool("select")); await wait(60);

  console.log("no list over a window");
  await cmd("zzqq"); ok((await pop()).vis && await active() === "cmdLine", "‘zzqq’: Unknown, the list open, the line kept");
  await page.keyboard.press("Control+Comma"); await wait(400);
  ok(await T(() => document.getElementById("dlgBack").classList.contains("on")) && !(await pop()).vis && await active() !== "cmdLine", "Ctrl+, opens Settings over it: the list closes, the line lets go");
  ok(await T(() => getComputedStyle(document.getElementById("cmdPop")).zIndex) === "9", "…the list sits under the windows (z-index 9, the windows 10)");
  ok(await T(() => zdTakeoff.cmdPick(zdTakeoff.paletteCmds().find(c => c.t === "Circle"))) === null && !(await ran()).length, "…and nothing is picked from it while a window is open");
  await page.click("#dlgCancel"); await wait(150);
  await cmd("zzqq"); await page.keyboard.press("Control+k"); await wait(200);
  ok(!(await pop()).vis && await T(() => document.getElementById("pal").classList.contains("on")), "Ctrl+K over the list: the list closes under the palette");
  await page.keyboard.press("Escape"); await wait(100);

  console.log("type commands on the drawing — AutoCAD Mode against PDF Mode");
  await T(() => zdTakeoff.setEdMode("pdf", true)); await wait(150);
  ok(await chip() === "AutoCAD keys|false" && await page.isVisible("#cmdKeys"), "the status bar's ‘AutoCAD keys’ chip, not pressed, in PDF Mode");
  await page.mouse.move(...await stageMid()); await page.keyboard.press("e"); await wait(80);
  ok(await T(() => zdTakeoff.S.tool) === "circle" && await active() !== "cmdLine", "PDF Mode: E on the drawing is the Circle tool (Bluebeam / PlanSwift keys)");
  await page.keyboard.press("Escape"); await T(() => zdTakeoff.setTool("select")); await wait(60);
  await T(() => zdTakeoff.setEdMode("cad", true)); await wait(200);
  ok(await chip() === "AutoCAD keys|true" && await T(() => document.getElementById("cmdKeys").classList.contains("cad")), "AutoCAD Mode: the chip pressed (aria-pressed), its name the same");
  await page.mouse.move(...await stageMid()); await page.keyboard.press("e"); await wait(80);
  p1 = await pop();
  ok(await active() === "cmdLine" && await field() === "e" && await T(() => zdTakeoff.S.tool) === "select" && p1.vis && /^Erase/.test(p1.rows[0]), "AutoCAD Mode: E on the drawing goes into the command line (Erase offered), no tool starts");
  await page.keyboard.press(" "); await wait(80);
  ok(/^Erase/.test((await ran())[0] || "") && await field() === "" && await active() !== "cmdLine", "…Space runs it, and the drawing has the keys again");
  await page.mouse.move(...await stageMid()); await page.keyboard.press("x"); await wait(50); await page.keyboard.press("Backspace"); await wait(60);
  ok(await active() !== "cmdLine" && await field() === "" && !(await pop()).vis, "X typed on the drawing, then Backspace: the line lets go");
  await page.keyboard.press(" "); await wait(80);
  ok(!(await ran()).length, "…Space after it repeats nothing (not Erase)");
  await page.click("#cmdLine"); await page.keyboard.type("x"); await page.keyboard.press("Backspace"); await page.keyboard.press(" "); await wait(80);
  ok(!(await ran()).length && await active() !== "cmdLine", "a line typed and deleted: Space repeats nothing, the line lets go");
  await page.click("#cmdLine"); await page.keyboard.press(" "); await wait(80);
  ok(/^Erase/.test((await ran())[0] || ""), "…Space on a line still empty repeats the last command (Erase)");
  await page.mouse.move(...await stageMid()); await page.keyboard.press("l"); await wait(50);
  const orL = await T(() => !!zdTakeoff.S.ortho);   // (Ortho and Polar exclude each other: one at a time)
  await page.keyboard.press("F8"); await wait(40); const or2 = await T(() => !!zdTakeoff.S.ortho);
  await page.keyboard.press("F8"); await wait(40); const poB = await T(() => !!zdTakeoff.S.polar);
  await page.keyboard.press("F10"); await wait(40); const po2 = await T(() => !!zdTakeoff.S.polar);
  ok(or2 !== orL && po2 !== poB && await active() === "cmdLine" && await field() === "l", "F8 and F10 with a letter in the line: Ortho switches, Polar switches, the line stays");
  await page.keyboard.press("F10"); await page.keyboard.press("Escape"); await wait(60);
  await spyOff();
  await page.mouse.move(...await stageMid()); await page.keyboard.press("p"); await page.keyboard.press("l"); await page.keyboard.press("Enter"); await wait(120);
  ok(await T(() => zdTakeoff.S.tool) === "draw", "P L Enter typed on the drawing starts a Length run");
  await page.keyboard.press("Escape"); await wait(60);
  ok(await T(() => zdTakeoff.S.tool) === "select", "Esc on the drawing does what it did (back to Select)");
  await T(() => zdTakeoff.setTool("rect")); await wait(60); let n0 = await nI();
  await click(80, 120); await page.mouse.move(...await scr(120, 160)); await wait(40);
  await page.keyboard.press("a"); await wait(60);
  ok(await T(() => zdTakeoff.S.tool) === "rect" && await T(() => zdTakeoff.S.draft.length) === 1 && await active() === "cmdLine" && await field() === "a", "A while a rectangle is drawn: typed in the line — the rectangle kept (not the Length key)");
  await page.keyboard.press("Escape"); await click(120, 160); await wait(120);
  ok(await nI() === n0 + 1, "…Esc, and the next click finishes the rectangle");
  await T(() => zdTakeoff.setTool("draw")); await wait(60); n0 = await nI();
  await click(160, 120); await click(200, 120); await click(200, 160); await wait(60);
  await page.keyboard.press("c"); await wait(60);
  ok(/^C: Enter or Space closes the run/.test((await pop()).head) && (await pop()).on === -1, "C while an outline is drawn: the list says Enter or Space closes it (Circle not chosen)");
  await page.keyboard.press(" "); await wait(150);
  let last = await T(() => { const I = zdTakeoff.P.proj.items; return I[I.length - 1]; });
  ok(await nI() === n0 + 1 && last.pts.length === 3 && await T(() => zdTakeoff.S.tool) === "draw" && await T(() => zdTakeoff.S.draft.length) === 0, "…C + Space ends the area outline (its 3 corners) — not Circle, nothing lost");
  await page.keyboard.press("Escape"); await T(() => zdTakeoff.setTool("select")); await wait(60);
  const or0 = await T(() => !!zdTakeoff.S.ortho); await page.keyboard.press("F8"); await wait(40);
  ok(await T(() => !!zdTakeoff.S.ortho) !== or0 && await active() !== "cmdLine", "F8 still switches Ortho"); await page.keyboard.press("F8");
  const xh0 = await T(() => !!zdTakeoff.S.xh); await page.keyboard.press("Shift+C"); await wait(40);
  ok(await T(() => !!zdTakeoff.S.xh) !== xh0 && await active() !== "cmdLine", "Shift+C still switches the cross-hair (Shift keys stay)"); await page.keyboard.press("Shift+C");
  await page.mouse.move(1430, 300); await page.keyboard.press("m"); await wait(60);
  ok(await T(() => zdTakeoff.S.tool) === "measure" && await active() !== "cmdLine", "the pointer off the drawing: M is still Measure");
  await page.keyboard.press("Escape"); await T(() => zdTakeoff.setTool("select"));
  await page.click("#cmdKeys"); await wait(80);
  ok(await chip() === "AutoCAD keys|false" && await T(() => zdTakeoff.setPref().typeCad) === false, "a click on the chip turns it off for AutoCAD Mode (kept in the settings)");
  await page.mouse.move(...await stageMid()); await page.keyboard.press("e"); await wait(60);
  ok(await T(() => zdTakeoff.S.tool) === "circle" && await active() !== "cmdLine", "…then E on the drawing is the Circle tool again");
  await page.keyboard.press("Escape"); await T(() => zdTakeoff.setTool("select"));
  await page.click("#cmdKeys"); await wait(60);
  ok(await chip() === "AutoCAD keys|true", "a second click: back on");
  await T(() => document.body.classList.add("pc-ui-status-off")); await page.mouse.move(...await stageMid()); await page.keyboard.press("e"); await wait(60);
  ok(await T(() => zdTakeoff.S.tool) === "circle" && await active() !== "cmdLine", "the status bar hidden: E stays the Circle key (no line to type into)");
  await page.keyboard.press("Escape"); await T(() => { document.body.classList.remove("pc-ui-status-off"); zdTakeoff.setTool("select"); }); await wait(60);
  await T(() => zdTakeoff.setEdMode("pdf", true)); await wait(150);
  ok(await chip() === "AutoCAD keys|false", "the chip follows the mode (PDF Mode again)");
  await T(() => zdTakeoff.setSave({typePdf: true})); ok(await chip() === "AutoCAD keys|true", "‘in PDF Mode too’ on: the chip pressed in PDF Mode");
  await T(() => zdTakeoff.setSave({typePdf: false})); ok(await chip() === "AutoCAD keys|false", "…off again");

  console.log("your own aliases");
  T(() => { zdTakeoff.aliasDialog(); });   // (the window resolves only when closed: not awaited)
  await page.waitForSelector("#alA", {timeout: 5000});
  await page.fill("#alA", "ww"); await page.fill("#alC", "Auto area"); await page.click("#alAdd"); await wait(80);
  ok(/WW → Auto area/.test(await page.innerText("#alMsg")) && /WW/.test(await page.innerText("#alTbl")), "an alias is added: WW → Auto area");
  await page.fill("#alA", "e"); await page.fill("#alC", "Export pages… — PDF, PDF per page, PNG or JPEG; pages, resolution, legend"); await page.press("#alC", "Enter"); await wait(80);
  ok(/built-in alias \(Erase\)/.test(await page.innerText("#alMsg")) && /instead of the built-in e/.test(await page.innerText("#alTbl")) && await T(() => document.getElementById("dlgBack").classList.contains("on")), "taking over the built-in ‘e’ is warned about (Enter adds, the window stays)");
  await page.fill("#alA", "9x"); await page.fill("#alC", "Trim"); await page.click("#alAdd"); await wait(60);
  ok(/letters or digits, starting with a letter/.test(await page.innerText("#alMsg")), "a bad alias is refused, saying why");
  ok(await page.getAttribute("#alC", "maxlength") === "120", "the command field takes at most 120 characters");
  await page.click("#dlgCancel"); await wait(100);
  ok(await T(() => JSON.parse(localStorage.getItem("zdTakeoffSet")).alias.map(x => x.a).join(",")) === "ww,e", "kept in this browser's settings (localStorage)");
  ok(await F("ww") === "Auto area" && /^Export pages/.test(await F("e") || ""), "WW runs Auto area; E now runs yours (Export pages)");
  await page.click("#cmdLine"); await page.keyboard.type("ww"); await wait(60); p1 = await pop();
  ok(p1.rows[0] === "Auto area" && p1.al[0] === "WW" && p1.on === 0, "the list shows yours with its alias");
  await page.keyboard.press("Escape");
  ok(await T(() => zdTakeoff.paletteCmds().some(c => /^Command aliases/.test(c.t))) && /Aliases…/.test(await T(() => { zdTakeoff.cmdRun("zzqq"); return document.getElementById("cmdPop").textContent; })), "Aliases… is in Ctrl+K and in the command line's list");
  await page.keyboard.press("Escape");
  await T(() => { zdTakeoff.settingsDialog("keys"); }); await wait(250);   // (resolves only when closed: not awaited)
  ok(/Type commands on the drawing \(AutoCAD style\)/.test(await page.innerText("#stgBody")) && /WW/.test(await page.innerText("#alTbl")), "Settings › Keyboard shortcuts: the AutoCAD-style typing switches and your aliases");
  await page.click("#dlgCancel"); await wait(100);

  console.log("Erase in PDF Mode and in AutoCAD Mode");
  await T(() => zdTakeoff.aliasRemove(zdTakeoff.aliasUser().findIndex(x => x.a === "e")));
  ok(/^Erase/.test(await F("e") || ""), "your ‘e’ removed: E is Erase again");
  const lg = await T(() => zdTakeoff.aliasAdd("zz", "q".repeat(300)));
  ok(!lg.ok && lg.msg.length < 220, "a 300-character command is cut to 120 (and refused: no such command)");
  const tg = await T(() => { const Z = zdTakeoff, c = Z.paletteCmds().find(x => /^Show what is not measured/.test(x.t)); const a = Z.aliasAdd("um", c.t); return {ok: a.ok, id: (Z.aliasUser().find(x => x.a === "um") || {}).id}; });
  ok(tg.ok && tg.id === "unmshow", "an alias to a toggle keeps the command's id (" + tg.id + ")");
  const um0 = await T(() => !!zdTakeoff.S.unmOn);
  await cmd("um"); await wait(300); const um1 = await T(() => !!zdTakeoff.S.unmOn);
  await cmd("um"); await wait(300); const um2 = await T(() => !!zdTakeoff.S.unmOn);
  ok(um1 !== um0 && um2 === um0, "UM used twice: Show, then Hide (its title changed in between)");
  await cmd(""); await wait(300);
  ok(await T(() => !!zdTakeoff.S.unmOn) !== um2, "…Enter on an empty line repeats it (found by its id)");
  await cmd(""); await wait(300);
  await T(() => zdTakeoff.aliasRemove(zdTakeoff.aliasUser().findIndex(x => x.a === "um")));

  console.log("polygon (area): hexagon, circumradius 10 ft");
  await cmd("pol 6");
  await click(300, 400); await click(300 + 90, 400); await wait(150);
  let I = await items(); const hex = I[I.length - 1];
  const A = await T(id => { const it = zdTakeoff.P.proj.items.find(i => i.id === id); return zdTakeoff.rowsOf(it, 9).reduce((a, r) => a + r.sign * [r.nos, r.A, r.L, r.W, r.H].filter(v => v != null).reduce((m, v) => m * v, 1), 0); }, hex.id);
  const Aexp = 3 * Math.sqrt(3) / 2 * 100;   // 259.808 Sft
  ok(hex.type === "area" && hex.pts.length === 6, "6 corners, kept as an ordinary area outline");
  const side = Math.hypot(hex.pts[1][0] - hex.pts[0][0], hex.pts[1][1] - hex.pts[0][1]) / 9;
  ok(near(side, 10, 0.001), "each side 10.000 ft (" + side.toFixed(3) + ")");
  const polyA = await T(id => { const P = zdTakeoff.P.proj.items.find(i => i.id === id).pts; let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2 / 81; }, hex.id);
  ok(near(polyA, Aexp, 0.01), "area 259.808 Sft = 3√3/2 × 10² (" + polyA.toFixed(3) + ")");
  ok(near(A, Aexp, 0.01), "the measurement sheet carries 259.808 Sft (" + A.toFixed(3) + ")");
  await T(() => zdTakeoff.undoAny()); await wait(100);
  ok((await items()).length === I.length - 1, "Ctrl+Z takes the polygon back");
  await T(() => zdTakeoff.redoAny()); await wait(100);
  ok((await items()).length === I.length, "Ctrl+Y puts it back");
  await page.keyboard.press("Escape");
  await T(id => { zdTakeoff.setTool("select"); zdTakeoff.setSel([id]); zdTakeoff.refresh(); }, hex.id);
  await cmd("e"); await wait(100);
  ok(!(await items()).some(i => i.id === hex.id), "PDF Mode: e deletes the measurement selected");
  await T(() => zdTakeoff.undoAny()); await wait(100);
  ok((await items()).some(i => i.id === hex.id), "…and Ctrl+Z brings it back");
  await T(() => zdTakeoff.setSel([])); await page.keyboard.press("Escape");

  console.log("polygon (length): a square run closes on itself");
  await page.click("#bNewCond"); await page.selectOption("#cPre", {label: "Internal plaster on walls — both faces"}); await page.fill("#cH", "10"); await page.click("#dlgOk"); await wait(250);
  await cmd("pol 4"); await click(600, 400); await click(600 + 45, 400); await wait(150);
  I = await items(); const sq = I[I.length - 1];
  const len = await T(id => { const P = zdTakeoff.P.proj.items.find(i => i.id === id).pts; let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L / 9; }, sq.id);
  ok(sq.type === "linear" && sq.pts.length === 5, "5 points: the run ends where it starts");
  ok(near(len, 4 * 5 * Math.SQRT2, 0.001), "perimeter 28.284 ft = 4 × 5√2 (" + len.toFixed(3) + ")");
  await page.keyboard.press("Escape"); await T(() => zdTakeoff.setTool("select"));

  console.log("C closes a length run; a tool typed while a run is drawn ends it first");
  await T(() => { zdTakeoff.setSave({typePdf: true}); zdTakeoff.setTool("draw"); }); await wait(80); let nL = await nI();
  await click(80, 200); await click(125, 200); await click(125, 245); await wait(60);
  await page.keyboard.press("c"); await page.keyboard.press("Enter"); await wait(150);
  let rL = await T(() => { const I = zdTakeoff.P.proj.items, it = I[I.length - 1], c = zdTakeoff.P.proj.conds.find(x => x.id === it.cond); return {n: I.length, pts: it.pts, type: c && c.type}; });
  const runLen = rL.pts.reduce((a, p, i) => i ? a + Math.hypot(p[0] - rL.pts[i - 1][0], p[1] - rL.pts[i - 1][1]) : 0, 0) / 9;
  ok(rL.n === nL + 1 && rL.type === "linear" && rL.pts.length === 4 && near(rL.pts[0][0], rL.pts[3][0], 1e-6) && near(rL.pts[0][1], rL.pts[3][1], 1e-6), "C + Enter closes the length run on its start (4 points, the last = the first)");
  ok(near(runLen, 5 + 5 + 5 * Math.SQRT2, 0.01), "…its length 17.071 ft = 5 + 5 + 5√2 (" + runLen.toFixed(3) + ")");
  await click(80, 280); await click(125, 280); await wait(60); nL = await nI();
  await page.keyboard.press("c"); await page.keyboard.press("i"); await page.keyboard.press(" "); await wait(200);
  ok(await nI() === nL + 1 && await T(() => zdTakeoff.S.tool) === "circle", "CI + Space while a run is drawn: the run is kept (ended), then Circle starts");
  await page.keyboard.press("Escape"); await T(() => { zdTakeoff.setTool("select"); zdTakeoff.setSave({typePdf: false}); }); await wait(60);

  console.log("selection");
  const all = (await items()).map(i => i.id).sort();
  await T(id => { zdTakeoff.setSel([id]); zdTakeoff.refresh(); }, hex.id);
  await page.mouse.move(700, 450); await page.keyboard.press("Control+i"); await wait(100);
  let s = await sel();
  ok(s.length === all.length - 1 && !s.includes(hex.id), "Ctrl+I inverts the selection (" + s.length + " of " + all.length + ")");
  await T(() => zdTakeoff.invertSel()); s = await sel();
  ok(s.length === 1 && s[0] === hex.id, "inverting again gives the first selection back");
  // quick select through the dialog: kind = Areas
  const qp = T(() => zdTakeoff.quickSelect()); await wait(200);
  await page.selectOption("#tqK", ["area"]); await page.click("#dlgOk"); const hit = await qp;
  ok(hit && hit.length === all.filter(id => true).length - (await items()).filter(i => i.type !== "area").length && hit.includes(hex.id) && !hit.includes(sq.id), "Quick select → Areas picks the area outlines only");
  const qp2 = T(() => zdTakeoff.quickSelect()); await wait(200);
  const plasterId = sq.cond; await page.selectOption("#tqC", [plasterId]); await page.click('input[name=tqHow][value=add]'); await page.click("#dlgOk"); await qp2;
  s = await sel(); ok(s.includes(hex.id) && s.includes(sq.id), "Quick select → Add: the plaster runs join the areas already selected");
  ok(await T(() => !zdTakeoff.qsHit({type: "note"}, {C: new Set(["x"]), K: new Set(), M: new Set(), Q: "", ai: false})), "a condition filter leaves markups out");
  await cmd("deselect all"); ok((await sel()).length === 0, "Deselect all clears the selection");

  console.log("la <name> and E on an AutoCAD drawing (zd_test_2018.dxf)");
  if (fs.existsSync(path.join(LIBS, "@mlightcad/dxf-json"))) {
    await page.setInputFiles("#fileIn", path.join(FIX, "zd_test_2018.dxf"));
    await page.waitForFunction(() => { const Z = zdTakeoff, F = Z.P.proj && Z.P.proj.files.find(f => /\.dxf$/i.test(f.name)); return F && Z.S.fileId === F.id && Z.S.page && Z.S.cadSc && Z.S.cadSc[F.id] && Z.S.geo[Z.S.key]; }, null, {timeout: 60000}); await wait(500);
    await cmd("la a-door"); await wait(100);
    const L1 = await T(() => { const R = [...document.querySelectorAll("#layerList .lyr")], h = document.querySelector("#layerList .lyr.lyrhit"); return {shown: document.getElementById("layerList").style.display !== "none", vis: R.filter(r => r.style.display !== "none").map(r => r.dataset.name), hit: h && h.dataset.name, q: (document.getElementById("lyrQ") || {}).value}; });
    ok(L1.shown && L1.hit === "a-door" && L1.vis.includes("a-door") && !L1.vis.includes("a-wall") && L1.q === "a-door", "‘la a-door’: the Layers list, filtered, A-DOOR marked (" + JSON.stringify(L1) + ")");
    await cmd("la wal"); ok(await T(() => (document.querySelector("#layerList .lyr.lyrhit") || {dataset: {}}).dataset.name) === "a-wall", "‘la wal’: part of a name finds A-WALL");
    await cmd("la door3"); await wait(150);
    ok(await T(() => zdTakeoff.cadSelIds().length) === 2 && await T(() => zdTakeoff.S.tool) === "cadsel" && /Block DOOR3: 2 selected/.test(await toastTxt()), "‘la door3’: no such layer — the 2 DOOR3 blocks selected (" + await toastTxt() + ")");
    await cmd("la nosuchthing"); ok(/No layer or block named/.test(await toastTxt()), "a name on no layer or block is said so");
    await T(() => zdTakeoff.setEdMode("cad", true)); await wait(200);
    const hp0 = await T(() => (zdTakeoff.cedRec() || {hp: []}).hp.length);
    await cmd("e"); await wait(200);
    ok(await T(() => (zdTakeoff.cedRec() || {hp: []}).hp.length) > hp0 && await T(() => zdTakeoff.cadSelIds().length) === 0, "AutoCAD Mode: e erases the AutoCAD objects selected (the two doors)");
    await page.keyboard.press("Escape"); await T(() => zdTakeoff.setEdMode("pdf", true));
  } else console.log("  (no @mlightcad/dxf-json in TK_LIBS: the DXF part is skipped)");

  console.log("your aliases over a reload");
  await page.reload({waitUntil: "load"}); await page.waitForFunction(() => window.zdTakeoff && zdTakeoff.P.proj, null, {timeout: 20000}); await wait(600);
  ok(await F("ww") === "Auto area" && await T(() => zdTakeoff.aliasUser().length) === 1, "WW is still Auto area after a reload");
  ok(await chip() === "AutoCAD keys|false", "the chip is there after a reload (PDF Mode)");

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close();
  console.log("\n" + passes + " passed, " + fails + " failed"); process.exit(fails ? 1 : 0);
})();
