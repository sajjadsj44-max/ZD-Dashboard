#!/usr/bin/env node
/* Browser tests for a typical floor as a list of levels with exceptions (takeoff/request.js reads the levels, f.lv keeps them beside f.n):
   Level 05 measured once with 8 doors stands for Levels 05–12 except Level 09, which is drawn on its own with 7: 7 × 8 + 7 = 63 — by the
   sentence, by the Repeats dialog; a level with its own takeoff is asked about, never counted twice; undo, reload, an older copy's file.

     python -m http.server 8765 --bind 127.0.0.1        # from the repo root
     TK_LIBS=/path/with/node_modules node tools/test_takeoff_levels.js */
const path = require("path"); let pw; try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const {makePdf} = require("./takeoff_fixture.js"), URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/", LIBS = process.env.TK_LIBS || "";
let fails = 0, passes = 0; const ok = (c, m) => { if (c) { passes++; console.log("  ✓ " + m); } else { fails++; console.log("  ✗ " + m); } };
(async () => {
  const browser = await pw.chromium.launch(), ctx = await browser.newContext({viewport: {width: 1440, height: 900}}); await require("./zd_unlock")(ctx);
  await ctx.route(/cdn\.jsdelivr\.net/, r => { const u = r.request().url(), H = {"Access-Control-Allow-Origin": "*"}; const f = /pdf\.worker\.min\.mjs/.test(u) ? "pdfjs-dist/build/pdf.worker.min.mjs" : /pdf\.min\.mjs/.test(u) ? "pdfjs-dist/build/pdf.min.mjs" : ""; return f ? r.fulfill({path: path.join(LIBS, f), contentType: "text/javascript", headers: H}) : r.abort(); });
  const page = await ctx.newPage(), errors = []; page.on("pageerror", e => errors.push(String(e))); page.on("console", m => { if (m.type() === "error" && !/favicon|ERR_FAILED/.test(m.text())) errors.push("console: " + m.text()); });
  const T = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms || 150);
  await page.goto(URL, {waitUntil: "load"}); await wait(500); await page.click("#bNewProj"); await page.fill("#dlgName", "Levels"); await page.click("#dlgOk"); await wait(300);
  await page.setInputFiles("#fileIn", {name: "plans.pdf", mimeType: "application/pdf", buffer: makePdf()}); await page.waitForFunction(() => zdTakeoff.S.page && zdTakeoff.P.proj.scales[zdTakeoff.S.key], null, {timeout: 20000});
  /* p.1 Level 05 with 8 doors and a 100 Sft room, p.2 Level 09 with 7 doors, p.3 (Level 03) a structural sheet with beams only */
  await T(() => { const Z = zdTakeoff, P = Z.P.proj, f = P.files[0].id, dots = n => Array.from({length: n}, (_, i) => [120 + 12 * i, 200]);
    P.sheets = {[f + ":1"]: {no: "A-105", floor: "Level 05"}, [f + ":2"]: {no: "A-109", floor: "Level 09"}, [f + ":3"]: {no: "S-107", floor: "Level 07"}};
    P.conds = [{id: "cD", name: "Door D1", type: "count", unit: "Nos", color: "#d33", h: "", t: "", faces: 1, dedMin: 0}, {id: "cR", name: "Room area", type: "area", unit: "Sft", color: "#3a3", h: "", t: "", faces: 1, dedMin: 0}, {id: "cB", name: "RCC beams", type: "linear", unit: "ft", color: "#33d", h: "", t: "", faces: 1, dedMin: 0}];
    P.items = [{id: "i1", cond: "cD", file: f, page: 1, kind: "shape", pts: dots(8), nos: 1}, {id: "i2", cond: "cR", file: f, page: 1, kind: "shape", pts: [[110, 110], [200, 110], [200, 200], [110, 200]], nos: 1}, {id: "i3", cond: "cD", file: f, page: 2, kind: "shape", pts: dots(7), nos: 1}, {id: "i4", cond: "cB", file: f, page: 3, kind: "shape", pts: [[100, 100], [190, 100]], nos: 1}];
    P.scales[f + ":3"] = {ptPerFt: 9}; Z.S.typ = null; });
  const q = () => T(() => { const Z = zdTakeoff, o = {}; Z.P.proj.conds.forEach(c => { o[c.id] = +Z.condTotals(c).net.toFixed(3); }); return o; }), fold = () => T(() => { const Z = zdTakeoff, P = Z.P.proj, L = (P.floors || {})[P.files[0].id + ":1"] || []; return L.map(f => ({name: f.name, n: f.n, lv: f.lv})); });
  const said = () => T(() => { const L = [...document.querySelectorAll("#aiLog .aimsg")]; return L.length ? L[L.length - 1].textContent : ""; }), dlg = rx => page.waitForFunction(s => new RegExp(s).test(document.getElementById("dlgT").textContent) && document.getElementById("dlgBack").classList.contains("on"), rx, {timeout: 8000});
  const undo = () => T(() => document.getElementById("bUndo").click());
  let v = await q(); ok(v.cD === 15 && v.cR === 100, "measured once: 8 + 7 doors, a room of 100 Sft (" + JSON.stringify(v) + ")");

  console.log("By the sentence");
  await T(() => zdTakeoff.agentCmd("Apply Level 05 to Levels 06-12 except Level 09")); v = await q(); let F = await fold();
  ok(v.cD === 63 && v.cR === 700, "Level 05 to Levels 06-12 except 09: doors 7 × 8 + 7 = 63, rooms 700 Sft (" + JSON.stringify(v) + ")");
  ok(F.length === 1 && F[0].n === 7 && F[0].lv.join() === "5,6,7,8,10,11,12", "the floor keeps its levels, and n is their number (" + JSON.stringify(F) + ")");
  ok(/5–8, 10–12/.test(await said()) && /× 7/.test(await said()) && /left out: 9/.test(await said()), "said: " + (await said()).slice(0, 160)); ok(v.cB === 10, "the beams of Level 07, on their own sheet, are left as they are");
  ok(!(await T(() => zdTakeoff.flClash().length)), "nothing is counted twice: Level 07's own sheet has other items");
  await undo(); v = await q(); ok(v.cD === 15 && !(await fold()).length, "one Ctrl+Z takes it back");

  console.log("A level with its own takeoff is asked about");
  const p1 = T(() => zdTakeoff.agentCmd("apply level 5 to levels 6 to 12")); await dlg("Counted twice"); const tx = await T(() => document.getElementById("dlgB").textContent); ok(/Level 09/.test(tx) && /5–8, 10–12/.test(tx), "asked: " + tx.slice(0, 150)); await page.click("#dlgOk"); await p1; v = await q(); ok(v.cD === 63, "left out: 63 doors"); await undo();
  const p2 = T(() => zdTakeoff.agentCmd("apply level 5 to levels 6 to 12")); await dlg("Counted twice"); await page.click("#dlgCancel"); await p2; v = await q(); ok(v.cD === 15 && /nothing changed/i.test(await said()), "cancelled: nothing changed, and said");
  await T(() => zdTakeoff.agentCmd("apply level 20 to levels 21-25")); ok(/no floor “level 20”/i.test(await said()) && /Level 05/.test(await said()), "a floor that is not there: said, with the floors there are"); await T(() => zdTakeoff.agentCmd("apply level 5 to levels 6 to roof")); ok(/how many floors/.test(await said()), "“to roof” is asked for, not guessed");

  console.log("The Repeats dialog");
  const k1 = await T(() => zdTakeoff.P.proj.files[0].id + ":1"), p3 = T(k => { zdTakeoff.floorRepAsk(k, "Level 05"); }, k1); await dlg("Repeats"); await page.fill("#flRepL", "5-12 except 9"); ok(await page.inputValue("#flRepN") === "7" && /7 floors.*5–8, 10–12/.test(await page.innerText("#flRepS")), "5-12 except 9: the number becomes 7, the list is written back");
  await page.fill("#flRepN", "4"); ok(await page.inputValue("#flRepL") === "", "another number typed: the list is cleared, they never disagree"); await page.fill("#flRepL", "5 to 12 except the lift"); await page.click("#dlgOk"); ok(/not a level/.test(await page.innerText("#dlgErr")), "words that are no level are not accepted");
  await page.fill("#flRepL", "5-12 except 9"); await page.click("#dlgOk"); await p3; await wait(200); v = await q(); ok(v.cD === 63, "set: 63 doors"); const rn = await T(() => zdTakeoff.repNote(zdTakeoff.P.proj.conds[0])); ok(/Level 05 ×7 \(5–8, 10–12\)/.test(rn), "the bill says which floors: " + rn);
  const E0 = await T(() => zdTakeoff.validate().map(x => x.msg).filter(m => /counted twice/.test(m) && /Level/.test(m))); ok(!E0.length, "Check before export: no floor counted twice"); await T(k => zdTakeoff.floorRepSet(k, "Level 05", 8, [5, 6, 7, 8, 9, 10, 11, 12]), k1); const E1 = await T(() => zdTakeoff.validate().map(x => x.msg).filter(m => /Level 9 is counted twice/.test(m))); ok(E1.length === 1 && /Level 09/.test(E1[0]) && /Door D1/.test(E1[0]), "Level 9 put in the list by hand: warned (" + (E1[0] || "").slice(0, 170) + ")");
  await T(k => zdTakeoff.floorRepSet(k, "Level 05", 7, [5, 6, 7, 8, 10, 11, 12]), k1); await T(k => { zdTakeoff.floorsDialog(k, null); }, k1); await dlg("Floors"); ok(/Levels 5–8, 10–12/.test(await page.innerText("#dlgB")), "the Floors list shows the levels");
  console.log("Files"); await T(() => { if (document.getElementById("dlgBack").classList.contains("on")) document.getElementById("dlgCancel").click(); }); await wait(100);
  const old = await T(() => { const Z = zdTakeoff, P = JSON.parse(JSON.stringify(Z.P.proj)), k = P.files[0].id + ":1", f = P.floors[k][0], out = {}; const run = fn => { const q = JSON.parse(JSON.stringify(P)); fn(q.floors[k][0]); const rep = [], m = Z.migrate(q, rep), p = m && m.floors ? m : q; return {n: p.floors[k][0].n, lv: p.floors[k][0].lv, r: rep.map(x => x.msg || String(x)).join("; ")}; };
    if (!Z.migrate) return null; out.same = run(() => {}); out.other = run(f => { f.n = 5; }); out.bad = run(f => { f.lv = "x"; }); out.dup = run(f => { f.lv = [5, 5, 6, 7, 8, 10, 11]; }); return out; });
  if (old) { ok(old.same.n === 7 && old.same.lv.length === 7, "opened again: the same levels"); ok(old.other.n === 5 && !old.other.lv, "an older copy changed × N to 5: × 5 is kept, the list is cleared"); ok(old.bad.n === 7 && !old.bad.lv && old.dup.n === 7 && !old.dup.lv, "a broken list: cleared, × 7 kept"); } else ok(false, "the project check is reachable");
  await wait(900); await page.reload({waitUntil: "load"}); await page.waitForFunction(() => window.zdTakeoff && zdTakeoff.P.proj && zdTakeoff.P.proj.items.length === 4, null, {timeout: 15000}).catch(() => {}); if (await T(() => !!(zdTakeoff.P.proj && zdTakeoff.P.proj.items.length))) { v = await q(); ok(v.cD === 63 && (await fold())[0].lv.join() === "5,6,7,8,10,11,12", "after a reload: 63 doors, the same list"); } else console.log("  – the project is not opened by itself after a reload");
  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close(); console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
