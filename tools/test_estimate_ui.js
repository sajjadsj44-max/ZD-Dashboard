#!/usr/bin/env node
/* ZD Estimate & Control in a browser: every screen with the sample job, a job made from nothing, saving, undo, Excel out and in.

     node tools/test_estimate_ui.js [part ...]

   Parts: screens reports new site small press1 to press5; all of them side by side when none is named. It serves the repo to itself (python's
   http.server drops connections when several browsers load at once). ZD_URL for another address, TK_LIBS holding exceljs, else
   the CDN; ZD_SHOTS for a folder of pictures. */
const {chromium} = require("playwright"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
let BASE = process.env.ZD_URL || ""; const LIBS = process.env.TK_LIBS || "", SHOTS = process.env.ZD_SHOTS || "";
let pass = 0, fail = 0;
const PARTS = {
screens: [1, async ({page, btn, S, ok, clean, shot, tick, errs}) => {
  for (const v of await page.$$eval("#nav [data-v]", b => b.map(x => x.dataset.v))) { await page.click(`#nav [data-v="${v}"]`); await tick(); await shot(v); const f = await S(() => ({h: document.querySelector("#main h1").textContent, bad: (document.querySelector("#main").innerText.match(/NaN|undefined|\[object|Infinity/) || [])[0], wide: document.documentElement.scrollWidth > innerWidth + 1})); ok(!f.bad && !f.wide && !errs.length, v + ": " + f.h + (f.bad ? " shows " + f.bad : "") + (f.wide ? " is wider than the window" : "") + (errs.length ? " " + errs.join(" | ") : "")); errs.length = 0; }
}],
reports: [1, async ({page, btn, S, ok, clean, errs}) => {
  await page.click('#nav [data-v="reports"]');
  for (const r of await page.$$eval(".rl [data-id]:not([disabled])", b => b.map(x => x.dataset.id))) { await page.click(`.rl [data-id="${r}"]`); const f = await S(() => ({n: document.querySelectorAll(".paper tbody tr").length, bad: (document.querySelector(".paper").innerText.match(/NaN|undefined|\[object|Infinity/) || [])[0]})); ok(f.n > 0 && !f.bad && !errs.length, "report: " + r + ", " + f.n + " rows" + (f.bad || "") + errs.join(" | ")); errs.length = 0; }
  await page.click('.rl [data-id="Priced bill"]'); await S(() => { window.print = () => { window._p = document.getElementById("print").innerText.length; }; }); await page.locator(".tools button", {hasText: /^Print$/}).click(); ok(await S(() => window._p > 500), "print is given the whole report");
  const [dl] = await Promise.all([page.waitForEvent("download", {timeout: 60000}), btn("All in one Excel file").click()]), xf = path.join(os.tmpdir(), "zd-est-all-" + process.pid + ".xlsx"); await dl.saveAs(xf); ok(fs.statSync(xf).size > 20000, "all reports in one Excel file: " + dl.suggestedFilename());
  { const back = await S(async b64 => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), X = await ZU.excel(), w = new X.Workbook(); await w.xlsx.load(u.buffer); const s = w.getWorksheet("Priced bill"); let t = 0, f = 0; s.eachRow(r => { const c = r.getCell(6).value; if (c && c.formula) { f++; t += c.result; } }); return {n: w.worksheets.length, f, t, sell: ZA.P().sell}; }, fs.readFileSync(xf).toString("base64")); ok(back.n > 20 && back.f > 10 && Math.abs(back.t - back.sell) < 1, back.n + " sheets; the priced bill's " + back.f + " amounts are formulas that add up to the contract"); }
  clean("no errors in the reports");

}],
new: [0, async ({page, btn, S, ok, clean, shot, wait}) => {
await btn("New job").click(); await page.fill("#f_name", "Test job"); await btn("Create").click(); await page.waitForSelector("#main .g"); ok(await page.textContent("#jobname") === "Test job", "made and opened on its bill");
  const paste = (sel, t) => page.evaluate(([s, t]) => { const h = document.querySelector(s), d = new DataTransfer(); d.setData("text/plain", t); h.focus(); h.dispatchEvent(new ClipboardEvent("paste", {clipboardData: d, bubbles: true, cancelable: true})); }, [sel, t]);
  await btn("Import").click(); await page.evaluate(() => { const h = document.querySelector("[data-paste]"), d = new DataTransfer(); d.setData("text/plain", "Sr\tDescription\tUnit\tQty\n1\tConcrete works\t\t\n1.1\tSlab concrete, 4,000 psi\tcft\t1,000\n1.2\tColumn concrete\tcft\t500\n2\tMasonry\t\t\n2.1\tBlock walls\tSft\t2000"); h.dispatchEvent(new ClipboardEvent("paste", {clipboardData: d, bubbles: true, cancelable: true})); }); await wait(200); await shot("import"); await btn("Bring in").click(); await wait(200);
  ok(await S(() => ZA.job().bill.map(b => b.k).join("")) === "hiihi", "a bill pasted from Excel: headings and items told apart"); ok(await S(() => ZA.job().bill[1].qty) === 1000, "1,000 read as a thousand");
  await page.locator("#main .g .gr").nth(1).locator(".gc").nth(1).click(); await page.click('.ws-h [data-k="ws"]'); await page.locator(".ws-b .gr.new .gc").nth(1).dblclick(); await page.keyboard.type("Concrete supply"); await page.keyboard.press("Tab"); await wait(100); ok(await S(() => ZA.job().res.length) === 1, "a resource typed in a worksheet is made"); await page.keyboard.type("1"); await page.keyboard.press("Tab"); await page.keyboard.type("2"); await page.keyboard.press("Enter"); await wait(100);
  await page.click('#nav [data-v="res"]'); await page.locator("#main .g .gr").first().locator(".gc").nth(4).dblclick(); await page.keyboard.press("Control+A"); await page.keyboard.type("500"); await page.keyboard.press("Enter"); await wait(100); ok(Math.abs(await S(() => ZA.P().items[0].net) - 510) < 1e-6, "its rate given once: 500 with 2 % waste is 510 in the bill");
  await page.click('#nav [data-v="bill"]'); await page.locator("#main .g .gr").nth(2).locator(".gc").nth(1).click(); await S(() => { const g = document.querySelector("#main .g")._g; g.edit("net"); }); await page.keyboard.type("600+10%"); await page.keyboard.press("Enter"); await wait(100); ok(Math.abs(await S(() => ZA.P().items[1].net) - 660) < 1e-6, "a lump rate typed as 600+10% is 660");
  await page.keyboard.press("Control+z"); await wait(100); ok(await S(() => ZA.P().items[1].priced) === false, "undo"); ok(await S(() => /^Undid: /.test(ZA.job().log[ZA.job().log.length - 1].m)), "the change log keeps the change and says it was undone"); await page.keyboard.press("Control+y"); await wait(100); ok(await S(() => ZA.P().items[1].net) === 660, "redo");
  await S(() => { const g = document.querySelector("#main .g")._g; g.select(ZA.job().bill[4].id); g.edit("net"); }); await page.keyboard.type("5/0"); await page.keyboard.press("Enter"); await wait(100); ok(/Division by zero/.test(await page.textContent("#toasts")) && !(await S(() => ZA.P().items[2].priced)), "5/0 is refused with a reason, nothing changed");
  await page.click('#nav [data-v="prog"]'); await btn("More").click(); await btn("Make activities from the bill headings").click(); await btn("Make them").click(); await wait(200); ok(await S(() => ZA.job().acts.length === 2 && ZA.F().un.length === 0 && ZA.P().sch.A[ZA.job().acts[1].id].es > ZA.P().sch.A[ZA.job().acts[0].id].es), "activities made from the headings, their items placed, one after the other");
  await S(() => { const g = document.querySelector("#main .g")._g; g.select(ZA.job().acts[0].id); g.edit("pre"); }); await page.keyboard.type("2"); await page.keyboard.press("Enter"); await wait(150); ok(/loop/.test(await page.textContent("[data-s]")), "a loop of links is shown, the page keeps working"); await page.keyboard.press("Control+z"); await wait(100); await shot("gantt2");
  clean("no errors"); await wait(900); await page.reload({waitUntil: "load"}); await page.waitForSelector(".tiles"); ok(await S(() => ZA.job().name === "Test job" && ZA.job().bill.length === 5 && Math.abs(ZA.P().items[0].net - 510) < 1e-6), "still there after the page is opened again");
  const [d2] = await Promise.all([page.waitForEvent("download"), page.click("#savefile")]), jf = path.join(os.tmpdir(), "zd-est-" + process.pid + ".zdestimate"); await d2.saveAs(jf); await page.click('#nav [data-v="jobs"]'); await page.waitForSelector(".card"); const [fc] = await Promise.all([page.waitForEvent("filechooser"), btn("Open job file").click()]); await fc.setFiles(jf); await btn("Keep both").click(); await page.waitForSelector(".tiles"); ok(await page.textContent("#jobname") === "Test job (from file)", "a saved file opens as its own job beside the first");

}],
site: [1, async ({page, btn, S, ok, clean, wait}) => {
  await page.click('#nav [data-v="vals"]'); await wait(200);
  await btn("Quantities from the programme").click(); await wait(200); ok(await S(() => { const j = ZA.job(), b = j.bill.find(x => x.ref === "2.1"); return Math.abs(ZE.latest(j, "a")[b.id] - 2400 * 0.45) < 0.01; }), "programme to valuation: one floor done and 80 % of the next is 45 % of the columns");
  await page.locator(".side button").nth(1).click(); await wait(150); await page.locator('[data-a="prog"]').click(); ok(/locked/.test(await page.textContent("#toasts")), "a locked valuation refuses changes"); await page.click('#nav [data-v="quotes"]'); await wait(150); await page.locator(".side button").nth(1).click(); await btn("Use a quote").click(); await btn("Use these rates").click(); await wait(200); ok(await S(() => { const j = ZA.job(), b = j.bill.find(x => x.ref === "5.1"); return b.sp.S > 0 && !!j.packs[1].pick; }), "a chosen quote goes into the estimate");
  clean("no errors");
}],
small: [1, async ({page, S, ok, clean, shot, tick}) => {
await page.setViewportSize({width: 390, height: 800}); for (const v of ["home", "bill", "prog", "cash", "vals"]) { await S(v => ZA.go(v), v); await tick(); await shot("small-" + v); ok(await S(() => document.documentElement.scrollWidth <= innerWidth + 1), v + " fits a phone's width"); } clean("no errors");
}]};
/* every button and menu entry of every screen is pressed once on the sample job: each must do something without an error, and undo must bring the job back */
const presses = V => [1, async ({page, S, ok, errs, tick}) => {
  page.setDefaultTimeout(4000); let files = 0; page.on("popup", p => { files++; p.close().catch(() => {}); }); page.on("filechooser", () => files++); await S(() => { window.print = () => { window._pr = (window._pr || 0) + 1; }; window._snap = () => JSON.stringify(Object.assign({}, ZA.job(), {log: 0, rev: 0, updated: 0})); window._was = _snap(); window._diff = () => { const D = (a, b, p) => { if (a === b) return ''; if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return p + ': ' + JSON.stringify(a) + ' -> ' + JSON.stringify(b); for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = D(a[k], b[k], p + '/' + k); if (x) return x.slice(0, 200); } return ''; }; return D(JSON.parse(_was), JSON.parse(_snap()), ''); }; });
  const calm = async () => { await S(() => { document.querySelectorAll("dialog").forEach(d => d.close()); document.querySelectorAll(".menu").forEach(m => m.remove()); document.getElementById("toasts").textContent = ""; for (let i = 0; i < 40 && !document.getElementById("undo").disabled; i++) document.getElementById("undo").click(); document.getElementById("toasts").textContent = ""; }); };
  const names = () => S(() => [...document.querySelectorAll("#main button")].map((b, i) => [i, (b.textContent.trim() || b.getAttribute("aria-label") || "").slice(0, 40), b.disabled || !b.offsetParent || b.matches('.on, [aria-pressed="true"], [aria-current]') || b.classList.contains("x") && b.closest(".gr:not(.cur)")]).filter(b => !b[2]).map(b => b.slice(0, 2)));
  const mark = () => S(() => { window._h = document.body.innerHTML.length + "|" + document.getElementById("toasts").textContent + "|" + (window._pr || 0) + "|" + (document.activeElement ? document.activeElement.className + document.activeElement.id : ""); return window._h; });
  for (const v of V) { let n = 0; const dead = []; await S(v => ZA.go(v), v); await tick(); const L = await names();
    for (const [i, name] of L) { await calm(); await S(v => ZA.go(v), v); await tick(); const h0 = await mark(), f0 = files; let dl = 0; const onDl = () => dl++; page.on("download", onDl);
      const hit = await S(([i, name]) => { const b = document.querySelectorAll("#main button")[i]; if (!b || (b.textContent.trim() || b.getAttribute("aria-label") || "").slice(0, 40) !== name) return 0; if (b.dataset.act) b.dispatchEvent(new MouseEvent('mousedown', {bubbles: true})); b.click(); return 1; }, [i, name]); if (!hit) { page.off("download", onDl); continue; } n++; await tick();
      const M = await S(() => { const m = document.querySelector(".menu"); return m ? [...m.querySelectorAll("button")].map(b => b.textContent) : []; });
      if ((await mark()) === h0 && files === f0) { await page.waitForTimeout(700); if (!dl && files === f0 && (await mark()) === h0) dead.push(name); }
      for (let k = 0; k < M.length; k++) { await calm(); await S(v => ZA.go(v), v); await tick(); await S(i => document.querySelectorAll("#main button")[i].click(), i); await S(k => { const b = document.querySelectorAll(".menu button")[k]; if (b) b.click(); }, k); n++; await tick(); if (errs.length) { ok(false, v + ": " + name + " > " + M[k] + ": " + errs.join(" | ")); errs.length = 0; } }
      if (errs.length) { ok(false, v + ": " + name + ": " + errs.join(" | ")); errs.length = 0; } page.off("download", onDl); }
    await calm(); const diff = await S(() => _diff()); ok(!diff, v + ": " + n + " buttons and menu entries pressed, and undo brings the job back" + (diff ? " (" + diff + ")" : "")); if (diff) await S(() => { window._was = _snap(); }); ok(!dead.length, v + ": none of them does nothing" + (dead.length ? ": " + dead.join(", ") : "")); }
}];
const SWEEP = [["home", "setup", "dims", "bars", "bill"], ["prelim", "res", "mark", "quotes", "alts", "checks"], ["prog", "link", "info", "line", "fore", "cash"], ["vals", "vos", "subs"], ["costs", "stock", "ctrl", "evm"]]; SWEEP.forEach((V, i) => { PARTS["press" + (i + 1)] = presses(V); });
async function part(browser, name) {
  const lines = [], ok = (c, m) => { if (c) pass++; else fail++; lines.push((c ? "  ok   " : "  FAIL ") + m); }, t = Date.now(), ctx = await browser.newContext({viewport: {width: 1440, height: 900}, acceptDownloads: true});
  if (LIBS) await ctx.route(/cdn\.jsdelivr\.net\/npm\/exceljs/, r => r.fulfill({path: path.join(LIBS, "exceljs/dist/exceljs.min.js"), contentType: "text/javascript"}));
  const page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(String(e.stack || e).slice(0, 400))); page.on("console", m => { if (m.type() === "error" && !/favicon|version\.json/.test(m.text() + m.location().url)) errs.push(m.text()); });
  const shot = async n => { if (SHOTS) await page.screenshot({path: path.join(SHOTS, n + ".png")}); }, clean = m => { ok(!errs.length, m + (errs.length ? ": " + errs.join(" | ") : "")); errs.length = 0; }, S = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms), tick = () => S(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const btn = t => page.locator("#main button, dialog button, .menu button").filter({hasText: t}).first(), cellAt = async (sel, r, k) => page.evaluate(([s, r, k]) => { const g = document.querySelector(s)._g, c = (typeof g.o.cols === "function" ? g.o.cols() : g.o.cols).find(x => x.k === k), row = g.rows[r]; return String(g.text(row, c)); }, [sel, r, k]);

  try {
    await page.goto(BASE + "estimate/", {waitUntil: "load"}); await page.waitForSelector(".empty"); ok(!(await page.$("#zd-lock")), "opens without a password"); if (PARTS[name][0]) { await btn("Open the sample job").click(); await page.waitForSelector(".tiles"); clean("the sample opens with no errors"); }
    await PARTS[name][1]({page, btn, S, ok, clean, shot, wait, tick, errs});
  } catch (e) { ok(false, "stopped: " + String(e.stack || e).slice(0, 700)); if (SHOTS) await page.screenshot({path: path.join(SHOTS, "stopped-" + name + ".png")}).catch(() => {}); }
  await ctx.close(); console.log(name + " (" + ((Date.now() - t) / 1000).toFixed(1) + " s)\n" + lines.join("\n"));
}
const TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css"}, ROOT = path.resolve(__dirname, "..");
const serve = () => new Promise(res => { const s = http.createServer((q, a) => {
  let f = path.join(ROOT, decodeURIComponent(q.url.split(/[?#]/)[0])); if (f !== ROOT && !f.startsWith(ROOT + path.sep)) { a.writeHead(403); return a.end(); } if (q.url.split(/[?#]/)[0].endsWith("/")) f = path.join(f, "index.html");
  fs.readFile(f, (e, b) => { a.writeHead(e ? 404 : 200, {"Content-Type": TYPES[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store"}); a.end(e ? "" : b); }); }).listen(0, "127.0.0.1", () => res(s)); });
(async () => {
  if (!BASE) { const s = await serve(); BASE = "http://127.0.0.1:" + s.address().port + "/"; }
  const want = process.argv.slice(2).filter(a => PARTS[a]), browser = await chromium.launch(); await Promise.all((want.length ? want : Object.keys(PARTS)).map(n => part(browser, n)));
  console.log("\n" + pass + " passed, " + fail + " failed"); await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
