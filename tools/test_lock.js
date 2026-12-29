#!/usr/bin/env node
/* The ZD Dashboard lock on every page: the password is asked every time a page is opened and never saved — no unlock remembered in
   the tab or the browser, and no browser password field (so no browser or password manager offers to save or fill it).

     python -m http.server 8765 --bind 127.0.0.1      (from the repo root)
     node tools/test_lock.js                           (ZD_URL for another address; TK_LIBS as for test_takeoff.js, else the CDN)

   PDF Takeoff's locked PDFs too: tools/pdf_fixtures/locked.pdf opens with the password open-me.
*/
const {chromium} = require("playwright");
const fs = require("fs"), os = require("os"), path = require("path");
const BASE = process.env.ZD_URL || "http://127.0.0.1:8765/", LIBS = process.env.TK_LIBS || "", PAGES = [["dashboards/", "sa"], ["takeoff/", "sa"], ["drawing-tracker/", "sa"], ["zameen-developments/?app=all", "sa"],
  ["zameen-developments/?app=pay", "123"], ["zameen-developments/?app=cm", "sa"], ["zameen-developments/?app=ra", "sa"], ["zameen-developments/?app=calc", "sa"], ["zameen-developments/?app=prod", "sa"]];
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? "  ok   " : "  FAIL ") + m); };
const LOCKISH = /lock|pass|pw|unlock|secret/i;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({viewport: {width: 1280, height: 860}});
  for (const [p, PW] of PAGES) {
    console.log(p + "  (password " + PW + ")");
    const page = await ctx.newPage(), errs = [];
    page.on("pageerror", e => errs.push(String(e)));
    await page.goto(BASE + p, {waitUntil: "load"});
    const f = await page.evaluate(() => {
      const i = document.getElementById("zd-lock-input"); if (!i) return null;
      return {type: i.type, ac: i.getAttribute("autocomplete"), inForm: !!i.closest("form"), pw: document.querySelectorAll("input[type=password]").length,
        focused: document.activeElement === i, dots: getComputedStyle(i).webkitTextSecurity || "", locked: document.body.classList.contains("zd-locked"),
        inert: [...document.body.children].filter(e => e.id !== "zd-lock" && e.tagName !== "SCRIPT" && e.tagName !== "STYLE").every(e => e.inert)};
    });
    ok(f && f.locked, "asks for the password when the page opens");
    ok(f && f.type === "text" && !f.inForm && f.pw === 0 && f.ac === "off", "no browser password field and no form — nothing for a browser to offer to save or fill");
    ok(f && f.dots === "disc", "what is typed is drawn as dots");
    ok(f && f.focused, "the password field has the focus");
    ok(f && f.inert, "the page behind can't be reached (mouse, keyboard, screen reader)");
    await page.fill("#zd-lock-input", "999"); await page.press("#zd-lock-input", "Enter");
    ok(await page.isVisible("#zd-lock") && await page.isVisible(".zd-lock-error"), "a wrong password is refused");
    ok(await page.inputValue("#zd-lock-input") === "", "the field is emptied after each try");
    const other = PW === "123" ? "sa" : "123";
    await page.fill("#zd-lock-input", other); await page.press("#zd-lock-input", "Enter");
    ok(await page.isVisible("#zd-lock"), "the other password (" + other + ") is refused here");
    await page.fill("#zd-lock-input", PW); await page.click("#zd-lock button");
    ok(!(await page.$("#zd-lock")) && !(await page.evaluate(() => document.body.classList.contains("zd-locked") || [...document.body.children].some(e => e.inert))), "the right password unlocks the page");
    const kept = await page.evaluate(re => { const r = new RegExp(re, "i"); return [...Object.keys(sessionStorage), ...Object.keys(localStorage), document.cookie].filter(k => k && r.test(k)); }, LOCKISH.source);
    ok(kept.length === 0, "nothing remembered in session storage, local storage or cookies" + (kept.length ? ": " + kept.join(", ") : ""));
    if (p === "takeoff/") {
      const k = await page.evaluate(() => { const i = document.getElementById("aiKey"); return {type: i.type, dots: getComputedStyle(i).webkitTextSecurity, pw: document.querySelectorAll("input[type=password]").length}; });
      ok(k.type === "text" && k.dots === "disc" && k.pw === 0, "the API key box is not a browser password field either (drawn as dots)");
    }
    await page.reload({waitUntil: "load"});
    ok(!!(await page.$("#zd-lock")), "asked again after a reload");
    ok(errs.length === 0, "no page errors" + (errs.length ? ": " + errs[0] : ""));
    await page.close();
  }

  // a browser that cannot draw a field as dots: dots are typed, the characters kept aside — typing, deleting and fixing still unlock
  console.log("a browser without dotted text fields");
  const ctx2 = await browser.newContext();
  await ctx2.addInitScript(() => { const s = CSS.supports.bind(CSS); CSS.supports = (a, b) => /text-security/.test(String(a)) ? false : s(a, b); });
  const page = await ctx2.newPage();
  await page.goto(BASE + "dashboards/", {waitUntil: "load"});
  await page.click("#zd-lock-input"); await page.keyboard.type("sxyz");
  ok(await page.inputValue("#zd-lock-input") === "••••", "the field shows dots, not the characters");
  await page.keyboard.press("Backspace"); await page.keyboard.press("Backspace"); await page.keyboard.press("Backspace"); await page.keyboard.type("a");
  ok(await page.inputValue("#zd-lock-input") === "••", "deleting and typing again keeps the right count");
  await page.keyboard.press("Home"); await page.keyboard.press("Delete"); await page.keyboard.type("s");
  await page.keyboard.press("Enter");
  ok(!(await page.$("#zd-lock")), "the password typed behind the dots unlocks (sa)");
  await page.reload({waitUntil: "load"});
  await page.click("#zd-lock-input"); await page.keyboard.type("s"); await page.keyboard.press("Enter");
  ok(await page.isVisible(".zd-lock-error"), "a wrong one is still refused");

  // Zameen Developments' start screen: pick the complete Dashboard, the PDF Takeoff, or one module on its own (its own password)
  console.log("Zameen Developments start screen");
  const sctx = await browser.newContext({viewport: {width: 1280, height: 860}}), sp = await sctx.newPage(), serrs = [];
  sp.on("pageerror", e => serrs.push(String(e)));
  const startUp = async () => { await sp.goto(BASE + "zameen-developments/", {waitUntil: "load"}); return sp.isVisible("#zd-start"); };
  const shown = ids => sp.evaluate(ids => ids.filter(id => { const e = document.getElementById(id); return !!e && e.getClientRects().length > 0; }), ids);
  const APPS = ["appEXEC", "appADMIN", "appCM", "appPAY", "appRA", "appFEAS", "appCALC", "appPROD"];
  ok(await startUp(), "the page opens on the start screen");
  const picks = await sp.$$eval("#zd-start [data-zd-pick]", b => b.map(x => x.dataset.zdPick + ":" + x.querySelector("b").textContent));
  ok(picks.join() === "all:Dashboard,takeoff:PDF Takeoff,est:Estimate & Control,pay:Payments,cm:Change Management,ra:QS Cost Control,calc:Calculator,prod:Productivity", "eight choices: " + picks.join(", "));
  ok(!(await sp.$("#zd-lock")) && await sp.evaluate(() => [...document.body.children].filter(e => e.id !== "zd-start" && e.tagName !== "SCRIPT" && e.tagName !== "STYLE").every(e => e.inert)), "nothing behind it can be reached yet, and no password is asked before choosing");
  const solo = async (pick, pw, btn, app, title) => {
    ok(await startUp(), pick + ": back on the start screen");
    await sp.click('#zd-start [data-zd-pick="' + pick + '"]');
    ok(!(await sp.$("#zd-start")) && await sp.isVisible("#zd-lock") && new URL(sp.url()).search === "?app=" + pick, pick + ": asks for its password (" + sp.url().replace(BASE, "") + ")");
    ok(await sp.textContent("#zd-lock-title") === title, pick + ": the lock names " + title);
    for (const w of ["sa", "123"].filter(x => x !== pw)) { await sp.fill("#zd-lock-input", w); await sp.press("#zd-lock-input", "Enter"); ok(await sp.isVisible("#zd-lock"), pick + ": " + w + " is refused"); }
    await sp.fill("#zd-lock-input", pw); await sp.press("#zd-lock-input", "Enter");
    ok(!(await sp.$("#zd-lock")), pick + ": " + pw + " unlocks");
    await sp.waitForTimeout(300);
    const mods = await sp.$$eval("#mainSidebar .modbtn", b => b.filter(e => e.getClientRects().length).map(e => e.id));
    if (btn) {
      ok(mods.join() === "zdHome," + btn, pick + ": only its own module button (and Start screen) in the sidebar: " + mods.join());
      ok((await shown(APPS)).join() === app, pick + ": only its own screen is shown: " + (await shown(APPS)).join());
      const groups = await sp.$$eval(".navgroup", g => g.filter(e => e.getClientRects().length).map(e => e.id));
      ok(groups.every(g => g === "navgroup-" + pick) && !(await shown(["globalSearchWrap"])).length, pick + ": no other module's menu, no all-modules search: " + groups.join());
      await sp.evaluate(() => { ["modExec", "tabCM", "tabPAY", "tabRA", "modAdmin", "modCalc", "modProd"].forEach(id => { const e = document.getElementById(id); if (e) e.click(); }); });
      await sp.waitForTimeout(200);
      const after = await shown(APPS);
      ok(after.every(a => a === app), pick + ": another module can't be brought up (even by its hidden button): " + after.join());
    } else {
      ok(["modExec", "tabCM", "tabPAY", "tabRA", "tabFEAS", "modAdmin", "modCalc", "modProd", "modTakeoff"].every(id => mods.includes(id)), "all: every module is there: " + mods.join());
    }
    ok(await sp.$eval("#zdHome", a => a.href) === BASE + "zameen-developments/", pick + ": a Start screen button goes back to the start screen");
  };
  await solo("all", "sa", null, null, "ZD Dashboard");
  await solo("pay", "123", "tabPAY", "appPAY", "Payments");
  await solo("cm", "sa", "tabCM", "appCM", "Change Management");
  await solo("ra", "sa", "tabRA", "appRA", "QS Cost Control");
  await solo("calc", "sa", "modCalc", "appCALC", "Calculator");
  await solo("prod", "sa", "modProd", "appPROD", "Productivity");
  await sp.goto(BASE + "zameen-developments/?app=pay", {waitUntil: "load"});
  ok(await sp.isVisible("#zd-lock") && !(await sp.$("#zd-start")) && await sp.textContent("#zd-lock-title") === "Payments", "?app=pay opens straight on the Payments password");
  await sp.goto(BASE + "zameen-developments/?app=nonsense", {waitUntil: "load"});
  ok(await sp.isVisible("#zd-start"), "an unknown ?app= shows the start screen");
  await startUp();
  await Promise.all([sp.waitForURL(/\/takeoff\/$/, {timeout: 10000}), sp.click('#zd-start [data-zd-pick="takeoff"]')]);
  ok(/\/takeoff\/$/.test(sp.url()), "PDF Takeoff opens the takeoff page");
  await startUp(); await Promise.all([sp.waitForURL(/\/estimate\/$/, {timeout: 10000}), sp.click('#zd-start [data-zd-pick="est"]')]);
  await sp.waitForSelector("#main .empty", {timeout: 10000});
  ok(await sp.evaluate(() => !document.getElementById("zd-lock") && !document.body.classList.contains("zd-locked") && ![...document.body.children].some(e => e.inert)), "Estimate & Control opens its page, which asks for no password (the owner's wish, 29-Dec-2026)");
  ok(serrs.length === 0, "no page errors" + (serrs.length ? ": " + serrs[0] : ""));
  await sctx.close();

  // a trusted computer: its browser keeps a key whose SHA-256 is listed in every page — nothing it opens asks for the password.
  // The test's own random key stands in for the listed one (the real key is not in the repo).
  console.log("a trusted computer");
  const cr = require("crypto"), KEY = cr.randomBytes(16).toString("hex"), KEYH = cr.createHash("sha256").update(KEY).digest("hex"), lists = {};
  const tctx = await browser.newContext({viewport: {width: 1280, height: 860}, serviceWorkers: "block"}), tq = await tctx.newPage(), qerrs = [];
  await tctx.route(/\/(zameen-developments|takeoff|dashboards|drawing-tracker)\/(\?[^#]*)?$/, async r => {
    const res = await r.fetch(), body = await res.text(), dir = /\/([a-z-]+)\/(\?|$)/.exec(r.request().url())[1];
    lists[dir] = (body.match(/var TRUSTED = \['[0-9a-f]{64}'/g) || []).length;
    r.fulfill({response: res, body: body.replace(/var TRUSTED = \['[0-9a-f]{64}'/, "var TRUSTED = ['" + KEYH + "'")});
  });
  await tctx.addInitScript(() => {   // notes if the password card is ever shown (it waits hidden while a kept key is checked)
    window.__zdCard = false;
    new MutationObserver(() => { const l = document.getElementById("zd-lock"); if (l && !l.classList.contains("zd-lock-wait")) window.__zdCard = true; })
      .observe(document, {childList: true, subtree: true, attributes: true, attributeFilter: ["class"]});
  });
  tq.on("pageerror", e => qerrs.push(String(e)));
  const ft = () => tq.waitForFunction(() => { const f = document.querySelector(".zd-start-ft"); return f && /trusted|not valid/.test(f.textContent) && f.textContent; }, null, {timeout: 5000}).then(h => h.jsonValue(), () => tq.textContent(".zd-start-ft"));
  const kept = () => tq.evaluate(() => localStorage.getItem("zd-trusted-computer"));
  const fresh = async u => { await tq.goto("about:blank"); await tq.goto(BASE + u, {waitUntil: "load"}); };
  const openFree = async what => {
    await tq.waitForTimeout(250);
    const s = await tq.evaluate(() => ({lock: !!document.getElementById("zd-lock"), locked: document.body.classList.contains("zd-locked"), inert: [...document.body.children].some(e => e.inert), card: window.__zdCard}));
    ok(!s.lock && !s.locked && !s.inert && !s.card, what + ": opens without the password (no card shown even for a moment)" + (s.lock || s.locked || s.inert || s.card ? " " + JSON.stringify(s) : ""));
  };
  await fresh("zameen-developments/#trust=" + "0".repeat(32));
  ok(/not valid/.test(await ft()) && await kept() === null, "a wrong trust link is refused and nothing is kept");
  await tq.click('#zd-start [data-zd-pick="all"]');
  ok(await tq.isVisible("#zd-lock-input"), "…and the password is still asked");
  await fresh("zameen-developments/#trust=" + KEY);
  ok(new URL(tq.url()).hash === "", "the trust link's key is taken off the address at once");
  ok(/now trusted/.test(await ft()) && await kept() === KEY, "the right trust link marks this computer as trusted");
  ok(Object.values(await tq.evaluate(() => ({...localStorage}))).every(v => v !== "sa" && v !== "123"), "the password itself is still not kept");
  for (const pick of ["all", "pay", "cm", "ra", "calc", "prod"]) {
    await fresh("zameen-developments/");
    ok(/This computer is trusted/.test(await ft()), pick + ": the start screen says this computer is trusted");
    await tq.click('#zd-start [data-zd-pick="' + pick + '"]');
    await openFree(pick);
    if (pick !== "all") ok(await tq.evaluate(() => document.body.getAttribute("data-zd-app")) === pick, pick + ": still opens on its own (other modules hidden)");
  }
  for (const u of ["zameen-developments/?app=pay", "takeoff/", "dashboards/", "drawing-tracker/"]) { await fresh(u); await openFree(u); }
  await tq.reload({waitUntil: "load"}); await openFree("after a reload");
  ok(["zameen-developments", "takeoff", "dashboards", "drawing-tracker"].every(d => lists[d] === 1), "every page lists the trusted computers: " + JSON.stringify(lists));
  await tq.evaluate(k => localStorage.setItem("zd-trusted-computer", k.slice(0, -1) + (k.slice(-1) === "0" ? "1" : "0")), KEY);
  await fresh("takeoff/"); await tq.waitForTimeout(250);
  ok(await tq.isVisible("#zd-lock-input") && await tq.evaluate(() => document.activeElement && document.activeElement.id === "zd-lock-input"), "a key that is not on the list: the password is asked (and the field has the focus)");
  await tq.evaluate(k => localStorage.setItem("zd-trusted-computer", k), KEY);
  await fresh("zameen-developments/"); await ft();
  await tq.click(".zd-start-ft button");
  ok(/no longer trusted/.test(await tq.textContent(".zd-start-ft")) && await kept() === null, "“Ask on this computer too” forgets the key");
  await tq.click('#zd-start [data-zd-pick="all"]');
  ok(await tq.isVisible("#zd-lock-input"), "…and the password is asked again right away");
  await fresh("takeoff/");
  ok(await tq.isVisible("#zd-lock-input"), "…on the other pages too");
  ok(qerrs.length === 0, "no page errors" + (qerrs.length ? ": " + qerrs[0] : ""));
  await tctx.close();

  // PDF Takeoff: a PDF locked with an open password — asked when it is opened, never kept (in the browser or an exported project)
  console.log("a PDF locked with an open password (PDF Takeoff)");
  const ctx3 = await browser.newContext({viewport: {width: 1440, height: 900}, acceptDownloads: true}); await require("./zd_unlock")(ctx3);
  if (LIBS) await ctx3.route(/cdn\.jsdelivr\.net/, r => {   // the PDF engines from TK_LIBS when given (else from the CDN)
    const u = r.request().url(), H = {"Access-Control-Allow-Origin": "*"}, js = "text/javascript";
    if (/pdf\.worker\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.worker.min.mjs"), contentType: js, headers: H});
    if (/pdf\.min\.mjs/.test(u)) return r.fulfill({path: path.join(LIBS, "pdfjs-dist/build/pdf.min.mjs"), contentType: js, headers: H});
    if (/pdf-lib/.test(u)) return r.fulfill({path: path.join(LIBS, "pdf-lib/dist/pdf-lib.min.js"), contentType: js, headers: H});
    return r.continue();
  });
  const tp = await ctx3.newPage(), terrs = [], dlgOn = () => tp.evaluate(() => document.getElementById("dlgBack").classList.contains("on"));
  tp.on("pageerror", e => terrs.push(String(e)));
  await tp.goto(BASE + "takeoff/", {waitUntil: "load"}); await tp.waitForTimeout(600);
  await tp.click("#bNewProj"); await tp.fill("#dlgName", "Locked PDF"); await tp.click("#dlgOk"); await tp.waitForTimeout(400);
  await tp.setInputFiles("#fileIn", path.join(__dirname, "pdf_fixtures", "locked.pdf"));   // open password: open-me
  await tp.waitForSelector("#dlgPw", {timeout: 20000});
  const q = await tp.evaluate(() => { const i = document.getElementById("dlgPw"); return {type: i.type, dots: getComputedStyle(i).webkitTextSecurity, ac: i.getAttribute("autocomplete"), pw: document.querySelectorAll("input[type=password]").length, note: document.getElementById("dlgB").textContent}; });
  ok(q.type === "text" && q.dots === "disc" && q.ac === "off" && q.pw === 0, "its password is asked in a field no browser offers to save");
  ok(/Not saved/.test(q.note), "the question says the password is not saved");
  await tp.fill("#dlgPw", "wrong"); await tp.click("#dlgOk");
  ok(await tp.waitForFunction(() => /not right/.test(document.getElementById("dlgB").textContent), null, {timeout: 10000}).then(() => true, () => false), "a wrong password is asked again");
  await tp.fill("#dlgPw", "open-me"); await tp.click("#dlgOk");
  ok(await tp.waitForFunction(() => { const Z = zdTakeoff; return Z.S.page && Z.P.proj.files.length === 1 && Z.S.fileId === Z.P.proj.files[0].id; }, null, {timeout: 20000}).then(() => true, () => false), "the right one opens the drawing");
  const keys = await tp.evaluate(() => new Promise(r => { const o = indexedDB.open("zdTakeoff"); o.onsuccess = () => { const t = o.result.transaction("pdfs").objectStore("pdfs").get(zdTakeoff.P.proj.files[0].id); t.onsuccess = () => r(Object.keys(t.result || {})); }; }));
  ok(keys.length && !keys.includes("pw"), "the password is not stored with the PDF (" + keys.join(", ") + ")");
  const [dl] = await Promise.all([tp.waitForEvent("download", {timeout: 30000}), tp.evaluate(() => document.getElementById("bExport").click()).then(async () => { await tp.waitForTimeout(300); await tp.click("#exBnd"); })]);
  const bf = path.join(os.tmpdir(), "zd_lock_" + dl.suggestedFilename()); await dl.saveAs(bf);
  const B = fs.readFileSync(bf), ML = "ZDTAKEOFF-BUNDLE-1\n".length, H = JSON.parse(B.slice(ML + 4, ML + 4 + B.readUInt32BE(ML)).toString("utf8"));
  ok(H.pdfs.length === 1 && !("pw" in H.pdfs[0]) && !B.includes("open-me"), "an exported project carries no password");
  const rec = (fn, arg) => tp.evaluate(([fn, arg]) => new Promise(r => { const o = indexedDB.open("zdTakeoff"); o.onsuccess = () => { const st = o.result.transaction("pdfs", "readwrite").objectStore("pdfs"), id = zdTakeoff.P.proj.files[0].id, g = st.get(id);
    g.onsuccess = () => { const v = g.result; if (fn === "plant") { v.pw = arg; st.put(v, id).onsuccess = () => r(true); } else r(Object.keys(v)); }; }; }), [fn, arg]);
  await rec("plant", "open-me");   // as an earlier version kept it
  await tp.reload({waitUntil: "load"});
  ok(await tp.waitForSelector("#dlgPw", {timeout: 20000}).then(() => true, () => false), "after a reload the PDF asks for its password again (a password an earlier version kept is not used)");
  ok(!(await rec("keys")).includes("pw"), "…and that kept password is deleted");
  await tp.click("#dlgCancel"); await tp.waitForTimeout(500);
  await tp.click("#tPages"); await tp.waitForTimeout(2000);
  const th = await tp.evaluate(() => (zdTakeoff.S.thumbs || {})[zdTakeoff.P.proj.files[0].id + ":1"]);
  ok(!(await dlgOn()) && (th === "x" || th == null), "turned down: the page thumbnails don't ask again (left blank: they wait until the PDF is opened)");
  await tp.evaluate(() => { zdTakeoff.gotoPage(zdTakeoff.P.proj.files[0].id, 1); });
  ok(await tp.waitForSelector("#dlgPw", {timeout: 10000}).then(() => true, () => false), "opening one of its pages asks again");
  await tp.fill("#dlgPw", "open-me"); await tp.click("#dlgOk");
  ok(await tp.waitForFunction(() => zdTakeoff.S.page && zdTakeoff.S.fileId === zdTakeoff.P.proj.files[0].id, null, {timeout: 20000}).then(() => true, () => false), "…and opens it");
  ok(terrs.length === 0, "no page errors" + (terrs.length ? ": " + terrs[0] : ""));

  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
