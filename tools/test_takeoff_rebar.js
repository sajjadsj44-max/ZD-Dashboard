#!/usr/bin/env node
/* Browser tests for PDF Takeoff reinforcement (rebar) by the owner's Steel factors and the ready RCC assemblies:
     - the project's Steel factors (kg of steel per cft of concrete, by element) default to the owner's standard of 18-Nov-2026,
       are changed in Material › Steel factors (a wrong number refused), undone / redone, reset to the standard, kept with the project,
       exported → imported; an old project (none kept) and a damaged table read in with the standard
     - the built-in RCC templates "RCC <element> — concrete, shuttering, steel", one per element: concrete (Cft), shuttering (Sft, the QS
       way, its note says how), steel (kg) = the concrete × KG_<element> read LIVE (the number is never written in), and the same in tons
     - offered, never applied by itself: Properties of an RCC condition, the Assembly dialog's template list, the slabs and beams agents'
       reports, Quick items' RCC slab — each adds only on the user's click, and no BOQ item and no rate is ever linked
     - the bill; a typical floor ×8 counts the steel 8 times, once; a cut-out takes its steel off
     - the Material tab's Steel / reinforcement (kg and tons) by type / floor / page / measurement / condition, and its Excel workbook

     python3 -m http.server 8765 &            # from the repo root
     TK_LIBS=<dir with pdfjs-dist/ and exceljs/> node tools/test_takeoff_rebar.js

   Hand-worked figures (page 1 of the fixture: 9 pt = 1 ft):
     RCC slab 20' × 15', T 6" (0.5 ft): A 300 Sft, P 70 ft → concrete 300 × 0.5 = 150 Cft; shuttering soffit 300 + edges 70 × 0.5 = 35 → 335 Sft;
       steel 150 × 4.5 = 675 kg = 0.675 ton. Slab & beams factor 5.0 → 750 kg. On a typical floor ×8: 1,200 Cft, 2,680 Sft, 5,400 kg.
       A 2' × 2' cut-out in it on the typical floor: −4 × 0.5 × 4.5 × 8 = −72 kg → 5,328 kg.
     RCC column 1' × 1.5', H 10': A 1.5, P 5 → concrete 15 Cft; shuttering 5 × 10 = 50 Sft; steel 15 × 6.5 = 97.5 kg.
     Beam 12" wide, 20 ft, H 1.5 ft, T 1 ft → concrete 30 Cft; shuttering 20 × (2 × 1.5 + 1) = 80 Sft; steel 30 × 4.5 = 135 kg (150 at 5.0).
*/
const path = require("path"), os = require("os"), fs = require("fs");
let pw; try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const {makePdf} = require("./takeoff_fixture.js");
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/", LIBS = process.env.TK_LIBS || "";
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log("  ✓ " + m); } else { fails++; console.log("  ✗ " + m); } };
const near = (a, b, t) => typeof a === "number" && Math.abs(a - b) <= (t == null ? 1e-6 : t);
const TYP = "Typical 1st to 8th";
const OWNER = {RAFT: 3, RWALL: 3, SHEAR: 5, COLUMN: 6.5, SLAB: 4.5, TANK: 4.3, STAIR: 3.4, POOL: 4.5, RAMP: 4.5, PARAPET: 4.5, DRAIN: 2.2, LINTEL: 5.5, MEP: 1.6, COUNTER: 3.9};

(async () => {
  if (!LIBS) { console.log("TK_LIBS must hold pdfjs-dist and exceljs — see the header"); process.exit(2); }
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({viewport: {width: 1440, height: 900}, acceptDownloads: true}); await require("./zd_unlock")(ctx);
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
  const T = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms || 150);
  const dl = async act => { const [d] = await Promise.all([page.waitForEvent("download", {timeout: 30000}), act()]); const f = path.join(os.tmpdir(), "tkrebar_" + Date.now() + "_" + d.suggestedFilename()); await d.saveAs(f); return f; };
  const ExcelJS = require(path.join(LIBS, "exceljs"));
  /* the bill's lines of the conditions named (a condition and its floors' copies) -> {name|unit: qty added} */
  const bill = fam => T(fam => { const Z = zdTakeoff, out = {}; Z.billLines().forEach(l => { const root = l.c.flpk && l.c.src ? l.c.src : l.c.id; if (fam && root !== fam) return; const k = l.name.replace(/ — Typical 1st to 8th$/, "") + "|" + l.unit; out[k] = (out[k] || 0) + l.qty; }); return out; }, fam);
  const steelKg = () => T(() => zdTakeoff.billLines().filter(l => l.kind === "asm" && l.unit === "kg" && /reinforcement steel/.test(l.name)).reduce((a, l) => a + l.qty, 0));
  const closeDlg = async () => { if (await page.isVisible("#dlgBack.on")) { await page.click("#dlgCancel"); await wait(150); } };

  await page.goto(URL, {waitUntil: "load"}); await wait(600);
  await page.click("#bNewProj"); await page.fill("#dlgName", "Rebar"); await page.click("#dlgOk"); await wait(400);
  await page.setInputFiles("#fileIn", {name: "test-plans.pdf", mimeType: "application/pdf", buffer: makePdf()});
  await page.waitForFunction(() => zdTakeoff.S.page && zdTakeoff.P.proj.scales[zdTakeoff.S.key], null, {timeout: 20000});

  const G = await T(() => { const Z = zdTakeoff, P = Z.P.proj, k = P.scales[Z.S.key].ptPerFt, f = Z.S.fileId;
    const C = (id, name, type, unit, o) => P.conds.push(Object.assign({id, name, type, unit, color: "#2a78d6", sw: 2, h: "", t: "", faces: 1, dedMin: 0}, o));
    C("cS", "RCC slab", "area", "Sft", {t: 0.5}); C("cC", "RCC column", "area", "Sft", {h: 10}); C("cB", 'Beam 12" wide (centre line)', "linear", "ft", {h: 1.5, t: 1, group: "Beams"}); C("cT", "Floor tile", "area", "Sft", {});
    const I = (id, cond, pts, kind) => P.items.push({id, cond, file: f, page: 1, kind: kind || "shape", nos: 1, pts});
    const R = (x, y, w, h) => [[x, y], [x + w * k, y], [x + w * k, y + h * k], [x, y + h * k]];
    I("s1", "cS", R(80, 150, 20, 15)); I("c1", "cC", R(330, 150, 1, 1.5)); I("b1", "cB", [[80, 360], [80 + 20 * k, 360]]); I("t1", "cT", R(500, 150, 10, 10));
    Z.S.cond = "cS"; Z.S.sel = null; Z.refresh(); return {k, pk: Z.S.key}; });
  await wait(300);
  console.log("scale 1 ft = " + G.k.toFixed(3) + " pt");

  console.log("the Steel factors: the owner's standard");
  ok(await T(o => { const F = zdTakeoff.steelF(); return JSON.stringify(F) === JSON.stringify(o) && zdTakeoff.STEEL_EL.length === 14; }, OWNER), "14 elements, kg / cft: raft 3.0, retaining wall 3.0, shear & lift wall 5.0, columns 6.5, slab & beams 4.5, tanks 4.3, stairs 3.4, pool 4.5, ramp 4.5, parapet 4.5, drain 2.2, lintels 5.5, MEP pads 1.6, counter slabs 3.9");
  ok(await T(() => zdTakeoff.P.proj.steelF === undefined), "a new project keeps none (the standard)");

  console.log("the RCC templates");
  { const R = await T(() => zdTakeoff.ASM_BUILTIN.filter(t => /^rcc-/.test(t.id)).map(t => ({id: t.id, el: t.el, type: t.type, name: t.name, rows: t.rows.map(r => [r.name, r.unit, r.f, r.note || "", "boq" in r || "ra" in r || "rate" in r || "src" in r])})));
    ok(R.length === 15 && Object.keys(OWNER).every(k => R.some(t => t.el === k)), "15 templates (slab and beam both on the slab & beams factor) — every element has one: " + R.map(t => t.id).join(", "));
    ok(R.every(t => /^RCC .+ — concrete, shuttering, steel \(.+\)$/.test(t.name) && t.rows.length === 4 && t.rows.map(r => r[1]).join() === "Cft,Sft,kg,ton"), "each “RCC <element> — concrete, shuttering, steel (…)”: Concrete Cft, Shuttering Sft, Steel kg, Steel ton");
    ok(R.every(t => t.rows[2][2] === (/[+-]/.test(t.rows[0][2]) ? "(" + t.rows[0][2] + ")" : t.rows[0][2]) + "*KG_" + t.el && t.rows[3][2] === t.rows[2][2] + "/1000" && !t.rows[2][2].includes(String(OWNER[t.el])) && !t.rows[3][2].includes(String(OWNER[t.el]))), "steel = the concrete line's formula × KG_<element> (read live — no factor written in); tons = ÷ 1000");
    ok(R.every(t => t.rows.every(r => r[3]) && !t.rows.some(r => r[4])), "every line has a note saying how it is worked out; none carries a BOQ code, RA code, rate or source");
    const g = id => R.find(t => t.id === id);
    ok(g("rcc-slab").rows[1][2] === "A+P*T" && /soffit A \+ edges P × T/.test(g("rcc-slab").rows[1][3]), "slab shuttering: soffit + edges, A+P*T");
    ok(g("rcc-beam").rows[1][2] === "L*(2*H+T)" && /2 sides \+ soffit/.test(g("rcc-beam").rows[1][3]) && g("rcc-beam").type === "linear", "beam shuttering: 2 sides + soffit, L*(2*H+T)");
    ok(g("rcc-column").rows[0][2] === "A*H" && g("rcc-column").rows[1][2] === "P*H" && /perimeter × height/.test(g("rcc-column").rows[1][3]), "column: concrete A*H, shuttering perimeter × height P*H");
    ok(g("rcc-shear").rows[1][2] === "2*(L*H-OA)" && /both faces/.test(g("rcc-shear").rows[1][3]) && g("rcc-rwall").rows[1][2] === "2*(L*H-OA)", "walls: both faces, openings off");
    ok(g("rcc-raft").rows[1][2] === "P*T" && /sides only/.test(g("rcc-raft").rows[1][3]), "raft / footing: sides only, P*T");
    ok(/soffit/.test(g("rcc-stair").rows[1][3]) && /risers/.test(g("rcc-stair").rows[1][3]) && /edit/.test(g("rcc-stair").name), "stairs: soffit + risers (the going to edit, said in its name)"); }
  ok(await T(() => { const Z = zdTakeoff, m = id => (Z.rccMatch(Z.P.proj.conds.find(c => c.id === id)) || {}).id || null; return m("cS") === "rcc-slab" && m("cC") === "rcc-column" && m("cB") === "rcc-beam" && m("cT") === null; }), "matched to the conditions: RCC slab → slab, RCC column → column, the Beams group → beam, Floor tile → none");

  console.log("Properties offers the RCC slab assembly — nothing added until clicked");
  ok(await T(() => !(zdTakeoff.P.proj.conds.find(c => c.id === "cS").asm || []).length), "the slab has no assembly lines by itself");
  ok(await T(() => { const b = document.querySelector('#props [data-act="rccAdd"]'); return !!b && b.dataset.tpl === "rcc-slab" && /RCC slab — concrete, shuttering, steel/.test(document.getElementById("props").textContent) && /4\.5 kg \/ cft/.test(document.getElementById("props").textContent); }), "Properties › RCC assembly: offers “RCC slab — concrete, shuttering, steel” at the slab & beams factor 4.5 kg / cft");
  await page.click('#props [data-act="rccAdd"]'); await wait(250);
  ok(await T(() => { const c = zdTakeoff.P.proj.conds.find(c => c.id === "cS"); return (c.asm || []).length === 4 && c.asm.every(a => a.id && !a.boq && !a.ra && !a.rate && !a.src) && c.asm[2].f === "A*T*KG_SLAB" && !c.boq && !c.ra && !c.rate; }), "clicked: its four lines added — no BOQ item, no RA code, no rate (on the lines or the condition)");
  ok(await T(() => /^RCC slab — concrete, shuttering, steel$/.test(zdTakeoff.S.undo[zdTakeoff.S.undo.length - 1].label)), "one undo step: “RCC slab — concrete, shuttering, steel”");
  ok(await T(() => { const t = document.getElementById("props").textContent; return /Reinforcement/.test(t) && /675\.000 kg/.test(t) && /0\.675 ton/.test(t) && !document.querySelector('#props [data-act="rccAdd"]'); }), "Properties now shows its Reinforcement: 675.000 kg, 0.675 ton (no offer any more)");

  console.log("the Assembly dialog: the RCC list, the column's template picked (added only with Add its items)");
  await T(() => { const Z = zdTakeoff; Z.asmDialog(Z.P.proj.conds.find(c => c.id === "cC")); }); await page.waitForSelector("#asmTpl"); await wait(100);
  ok(await T(() => { const og = [...document.querySelectorAll("#asmTpl optgroup")].find(g => /^RCC — concrete, shuttering, steel/.test(g.label)); return !!og && og.querySelectorAll("option").length === 15 && document.getElementById("asmTpl").value === "b:rcc-column" && document.querySelectorAll("#asmB tr").length === 0; }),
    "an “RCC — concrete, shuttering, steel” group of 15; “RCC column …” picked; no line added yet");
  ok(/KG_SLAB/.test(await page.textContent("#dlgB")) && /Steel factors/.test(await page.textContent("#dlgB")), "the dialog explains KG_SLAB … (the Steel factors)");
  await page.click("#asmTplUse"); await wait(150);
  ok(await T(() => [...document.querySelectorAll('#asmB [data-k="f"]')].map(i => i.value).join("|")) === "A*H|P*H|A*H*KG_COLUMN|A*H*KG_COLUMN/1000", "Add its items: A*H | P*H | A*H*KG_COLUMN | A*H*KG_COLUMN/1000");
  ok(await T(() => /perimeter × height/.test([...document.querySelectorAll('#asmB [data-k="note"]')][1].value)), "each line's note box: “perimeter × height: P × H”");
  await page.click("#dlgOk"); await wait(250);
  ok(await T(() => { const c = zdTakeoff.P.proj.conds.find(c => c.id === "cC"); return (c.asm || []).length === 4 && /perimeter × height/.test(c.asm[1].note) && c.asm.every(a => !a.boq && !a.ra && !(+a.rate)); }), "saved with its notes; no BOQ / rate");
  ok(await T(() => zdTakeoff.rccApply(["cB"], "rcc-beam")) === 1, "the beam given the RCC beam template (rccApply, as the offer's button does)");

  console.log("the bill");
  { const S = await bill("cS"), C = await bill("cC"), B = await bill("cB");
    ok(near(S["RCC slab — concrete|Cft"], 150) && near(S["RCC slab — shuttering to soffit and edges|Sft"], 335) && near(S["RCC slab — reinforcement steel|kg"], 675) && near(S["RCC slab — reinforcement steel (tons)|ton"], 0.675),
      `slab 20' × 15' × 6": concrete 150 Cft, shuttering 300 + 35 = 335 Sft, steel 150 × 4.5 = 675 kg = 0.675 ton — ${JSON.stringify(S)}`);
    ok(near(C["RCC column — concrete|Cft"], 15) && near(C["RCC column — shuttering to the column's faces|Sft"], 50) && near(C["RCC column — reinforcement steel|kg"], 97.5) && near(C["RCC column — reinforcement steel (tons)|ton"], 0.0975),
      `column 1' × 1.5' × 10': concrete 15 Cft, shuttering 5 × 10 = 50 Sft, steel 15 × 6.5 = 97.5 kg — ${JSON.stringify(C)}`);
    ok(near(B["RCC beam — concrete|Cft"], 30) && near(B["RCC beam — shuttering to 2 sides and soffit|Sft"], 80) && near(B["RCC beam — reinforcement steel|kg"], 135), `beam 20 × 1.5 × 1: 30 Cft, 80 Sft, 135 kg — ${JSON.stringify(B)}`); }
  await T(() => zdTakeoff.rView("bill")); await wait(150);
  ok(await T(() => { const t = document.getElementById("bill").textContent; return /A\*T\*KG_SLAB/.test(t) && /Slab & beams 4\.5 kg \/ cft/.test(t) && /concrete Cft × KG_SLAB/.test(t); }), "the bill shows the steel line's formula, its note and the factor it reads now (Slab & beams 4.5 kg / cft)");
  await T(() => zdTakeoff.rView("sheet"));

  console.log("Material › Steel factors: changed live, undone, refused, reset");
  await page.click('[data-rtab="material"]'); await wait(150);
  ok(await T(() => { const b = document.querySelector('.rpanel[data-rp="material"] [data-fn="matsteel"]'); return !!b && !!b.offsetParent; }), "the Material tab has a Steel factors button");
  await page.click('.rpanel[data-rp="material"] [data-fn="matsteel"]'); await page.waitForSelector("#sf_SLAB");
  ok(await T(o => Object.keys(o).every(k => +document.getElementById("sf_" + k).value === o[k]), OWNER), "its 14 boxes show the standard");
  await page.fill("#sf_SLAB", "5"); await page.click("#dlgOk"); await wait(250);
  ok(await T(() => { const F = zdTakeoff.P.proj.steelF; return F && F.SLAB === 5 && F.COLUMN === 6.5 && Object.keys(F).length === 14; }), "saved with the project: slab & beams 5.0, the rest as they were");
  { const S = await bill("cS"), B = await bill("cB"), C = await bill("cC");
    ok(near(S["RCC slab — reinforcement steel|kg"], 750) && near(S["RCC slab — reinforcement steel (tons)|ton"], 0.75) && near(B["RCC beam — reinforcement steel|kg"], 150) && near(C["RCC column — reinforcement steel|kg"], 97.5), "live: slab 150 × 5.0 = 750 kg (0.750 t), beam 30 × 5.0 = 150 kg; the column unchanged 97.5");
    ok(await T(() => zdTakeoff.P.proj.conds.find(c => c.id === "cS").asm[2].f === "A*T*KG_SLAB"), "the formula is unchanged — the factor is read when worked out"); }
  await page.click("#bUndo"); await wait(250);
  ok(await T(() => zdTakeoff.P.proj.steelF === undefined) && near((await bill("cS"))["RCC slab — reinforcement steel|kg"], 675), "Ctrl+Z: the standard again, 675 kg");
  await page.click("#bRedo"); await wait(250);
  ok(near((await bill("cS"))["RCC slab — reinforcement steel|kg"], 750), "redo: 750 kg");
  await T(() => { zdTakeoff.steelDialog(); }); await page.waitForSelector("#sf_COLUMN"); await page.fill("#sf_COLUMN", "-1"); await page.click("#dlgOk"); await wait(150);
  ok(/Columns: type the kg of steel per cft/.test(await page.textContent("#dlgErr")) && await page.isVisible("#dlgBack.on"), "−1 refused with a reason, the dialog stays");
  await page.fill("#sf_COLUMN", "abc").catch(() => {}); await page.click("#dlgCancel"); await wait(150);
  ok(await T(() => zdTakeoff.P.proj.steelF.COLUMN === 6.5), "cancelled: nothing changed");

  console.log("export → import keeps the Steel factors; reset to the standard");
  { const f = await dl(() => T(() => { zdTakeoff.exportJson(); })), txt = fs.readFileSync(f, "utf8"), o = JSON.parse(txt);
    ok(o.steelF && o.steelF.SLAB === 5, "the exported project file holds steelF (SLAB 5)");
    const pid0 = await T(() => zdTakeoff.P.proj.id);
    const lvl = await T(async t => { const r = await zdTakeoff.importProject(t); return r && r.lvl; }, txt).catch(e => "threw: " + e.message); await wait(500);
    const rows = await T(() => ((zdTakeoff.S.lastImport || {}).rows || []).filter(r => /steelF/.test(r.what)).map(r => r.what + ": " + r.st));
    await closeDlg();
    ok(lvl !== "FAIL" && !/^threw/.test(lvl) && rows.join() === "Other: steelF: PASS", "imported: " + lvl + " — " + rows.join(", "));
    ok(await T(p => zdTakeoff.P.proj.id !== p && zdTakeoff.P.proj.steelF.SLAB === 5, pid0) && near((await bill("cS"))["RCC slab — reinforcement steel|kg"], 750), "the imported project (a new one): slab & beams 5.0 → 750 kg");
    await page.waitForFunction(() => zdTakeoff.S.page, null, {timeout: 20000});
    await T(() => { zdTakeoff.steelDialog(); }); await page.waitForSelector("#sfReset"); await page.click("#sfReset"); await wait(80);
    ok(await page.inputValue("#sf_SLAB") === "4.5", "Reset to the owner's standard fills the boxes back");
    await page.click("#dlgOk"); await wait(250);
    ok(await T(() => zdTakeoff.P.proj.steelF === undefined) && near((await bill("cS"))["RCC slab — reinforcement steel|kg"], 675), "saved: none kept (the standard) — 675 kg again");

    console.log("an old project (no Steel factors) reads in with the standard");
    delete o.steelF; const lvl2 = await T(async t => { const r = await zdTakeoff.importProject(t); return r && r.lvl; }, JSON.stringify(o)).catch(e => "threw: " + e.message); await wait(500); await closeDlg();
    await page.waitForFunction(() => zdTakeoff.S.page, null, {timeout: 20000});
    ok(lvl2 !== "FAIL" && await T(() => zdTakeoff.P.proj.steelF === undefined && zdTakeoff.steelF().SLAB === 4.5 && zdTakeoff.steelF().COLUMN === 6.5) && near((await bill("cS"))["RCC slab — reinforcement steel|kg"], 675) && near((await bill("cC"))["RCC column — reinforcement steel|kg"], 97.5), "imported without steelF: the standard — slab 675 kg, column 97.5 kg"); }
  ok(await T(() => { const Z = zdTakeoff, rep = [], p = {files: [], steelF: {SLAB: "abc", COLUMN: -1, RAFT: "3.5", FOO: 9, TANK: null}}; Z.migrate(p, rep);
    const q = {files: [], steelF: "x"}, rep2 = []; Z.migrate(q, rep2);
    return JSON.stringify(p.steelF) === '{"RAFT":3.5}' && rep.filter(m => /Steel factor/.test(m)).length === 2 && !("steelF" in q) && rep2.some(m => /Steel factors are not a table/.test(m)); }),
    "a damaged table: \"3.5\" kept as 3.5; \"abc\" and −1 dropped with a note (the standard used); an unknown element ignored; not a table → the standard");

  console.log("a typical floor ×8: the steel 8 times, once");
  await T(pk => { const Z = zdTakeoff; Z.floorSetBox(pk, "Typical 1st to 8th", [40, 100, 300, 320]); Z.refresh(); }, await T(() => zdTakeoff.S.key)); await wait(250);
  await T(() => zdTakeoff.floorRepSet(zdTakeoff.S.key, "Typical 1st to 8th", 8)); await wait(300);
  ok(await T(() => { const Z = zdTakeoff, P = Z.P.proj, it = P.items.find(i => i.id === "s1"), c = P.conds.find(x => x.id === it.cond); return c.src === "cS" && c.fl === "Typical 1st to 8th" && (c.asm || []).length === 4 && Z.repOf(it) === 8; }), "the slab is in the typical floor's own copy of RCC slab, its assembly with it, × 8");
  { const S = await bill("cS");
    ok(near(S["RCC slab — concrete|Cft"], 1200) && near(S["RCC slab — shuttering to soffit and edges|Sft"], 2680) && near(S["RCC slab — reinforcement steel|kg"], 5400) && near(S["RCC slab — reinforcement steel (tons)|ton"], 5.4),
      `×8: concrete 1,200 Cft, shuttering 2,680 Sft, steel 675 × 8 = 5,400 kg = 5.4 t — ${JSON.stringify(S)}`); }
  ok(near(await steelKg(), 5400 + 97.5 + 135), "the whole bill's steel: 5,400 + 97.5 + 135 = 5,632.5 kg");
  ok(await T(() => { const F = zdTakeoff.billFloorCols(), r = F.rows.find(x => x.unit === "kg" && /RCC slab — reinforcement steel/.test(x.name)); const j = F.cols.findIndex(c => c.name === "Typical 1st to 8th"); return !!r && Math.abs(r.tot - 5400) < 1e-6 && Math.abs(r.q[j] - 5400) < 1e-6 && Math.abs(r.whole - 5400) < 1e-6; }), "floors as columns: the slab's steel 5,400 in the typical floor's column, total 5,400");

  console.log("the Material tab: Steel / reinforcement");
  await T(() => zdTakeoff.matShow("kind")); await wait(250);
  ok(await T(() => [...document.querySelectorAll("#matv .mvg > summary b")].map(b => b.textContent).join("|")) === "Concrete (PCC / RCC)|Tiles (floor / wall)|Steel / reinforcement", "by type: Concrete, Tiles, then Steel / reinforcement");
  ok(await T(() => { const g = [...document.querySelectorAll("#matv .mvg")].find(d => /Steel \/ reinforcement/.test(d.querySelector("summary").textContent)), c = [...document.querySelectorAll("#matv .mvg")].find(d => /Concrete/.test(d.querySelector("summary").textContent));
    return !!g && /5,?400\.000/.test(g.textContent) && /97\.500/.test(g.textContent) && /135\.000/.test(g.textContent) && !/Cement/.test(g.textContent) && !!c && !/Reinforcement steel/.test(c.textContent); }), "Steel / reinforcement lists the slab 5,400, the column 97.5 and the beam 135 kg — no cement; Concrete no steel");
  const totRow = u => T(u => { const r = [...document.querySelectorAll("#matv .mvtot tr")].find(r => r.cells[0].textContent === "Reinforcement steel" && r.cells[2].textContent === u); return r ? +r.cells[1].textContent.replace(/,/g, "") : null; }, u);
  ok(near(await totRow("kg"), 5632.5, 0.0005) && near(await totRow("ton"), 5.6325, 0.0006), "Total materials: reinforcement steel 5,632.500 kg, 5.633 ton");
  { const K = await T(() => { const Z = zdTakeoff; return Z.matGroups("kind").map(g => ({k: g.key, kg: Z.matFor(g.its, g.key === "steel" ? "steel" : "mat").reduce((a, o) => a + ((o.r.mats.find(x => x.k === "steel") || {q: 0}).q), 0)})); });
    ok(near(K.reduce((a, g) => a + g.kg, 0), 5632.5) && near((K.find(g => g.k === "steel") || {}).kg, 5632.5), "by type the steel is counted once (5,632.5 kg all told)"); }
  { const F = await T(() => { const Z = zdTakeoff; return Z.matGroups("floor").map(g => ({n: g.name, kg: Z.matFor(g.its).filter(o => o.st).reduce((a, o) => a + o.r.kg, 0)})); });
    const ty = F.find(g => g.n === "Typical 1st to 8th ×8"), nf = F.find(g => g.n === "No floor given");
    ok(ty && near(ty.kg, 5400) && nf && near(nf.kg, 232.5), "by floor: “Typical 1st to 8th ×8” 5,400 kg; no floor 97.5 + 135 = 232.5 kg — " + JSON.stringify(F)); }
  await page.selectOption("#mvBy", "floor"); await wait(200);
  ok(await T(() => { const g = [...document.querySelectorAll("#matv .mvg")].find(d => /Typical 1st to 8th ×8/.test(d.querySelector("summary").textContent)); return !!g && /Steel \/ reinforcement/.test(g.textContent) && /5,?400\.000/.test(g.textContent) && /5\.400/.test(g.textContent); }), "the Material view by floor: the typical floor's Steel / reinforcement 5,400.000 kg, 5.400 ton");
  await page.selectOption("#mvBy", "page"); await wait(200);
  ok(await T(() => { const g = document.querySelector("#matv .mvg"); return !!g && /test-plans p\.1/.test(g.querySelector("summary").textContent) && /5,?400\.000/.test(g.textContent); }), "by page: page 1 with the steel");
  await page.selectOption("#mvBy", "item"); await wait(200);
  { const M = await T(() => { const d = document.querySelector('#matv .mvg[data-mvg$=":st"] .mvi[data-mvit="s1"]'); return {ok: !!d && /Reinforcement steel/.test(d.textContent) && /5,?400\.000/.test(d.querySelector(".mvm").textContent), boxes: [...document.querySelectorAll("#matv .mvg")].map(g => g.dataset.mvg + ":" + [...g.querySelectorAll(".mvi")].map(i => i.dataset.mvit + "=" + i.querySelector(".mvm").textContent).join(",")).join(" | ")}; });
    ok(M.ok, "by measurement: the slab's own steel box, 5,400.000 kg" + (M.ok ? "" : " — " + M.boxes)); }
  await page.selectOption("#mvBy", "cond"); await wait(200);
  ok(await T(() => [...document.querySelectorAll("#matv .mvk")].some(k => /^Steel \/ reinforcement · .*A\*T\*KG_SLAB/.test(k.textContent))), "by condition: Steel / reinforcement with its basis (A*T*KG_SLAB, the factor)");

  console.log("the Material Excel");
  await T(() => zdTakeoff.matShow("floor")); await wait(200);
  { const f = await dl(() => page.click('#matv [data-mva="xls"]')), wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(f);
    const sm = wb.getWorksheet("Summary"); let kg = null, tn = null; sm.eachRow(r => { if (r.getCell(1).value === "Reinforcement steel" && r.getCell(3).value === "kg") kg = r.getCell(2).value; if (r.getCell(1).value === "Reinforcement steel" && r.getCell(3).value === "ton") tn = r.getCell(2).value; });
    ok(near(kg, 5632.5, 0.0005) && near(tn, 5.633, 0.0011), `Summary: reinforcement steel ${kg} kg, ${tn} ton`);
    const ty = wb.getWorksheet("By type"), hdr = ty.getRow(3).values, ck = hdr.indexOf("Reinforcement steel (kg)"), ct = hdr.indexOf("Reinforcement steel (ton)");
    let sk = 0, n = 0, gt = null; ty.eachRow(r => { if (r.getCell(3).value === "Steel / reinforcement") { n++; sk += +r.getCell(ck).value || 0; } if (r.getCell(1).value === "Grand total") gt = r; });
    ok(ck > 0 && ct > 0 && n === 3 && near(sk, 5632.5, 0.0005) && gt && near(gt.getCell(ck).value.result, 5632.5, 0.0005) && /^SUBTOTAL\(9,/.test(gt.getCell(ck).value.formula), `By type: kg and ton columns, 3 Steel / reinforcement rows = 5,632.5 kg, the grand total SUBTOTAL ${gt && gt.getCell(ck).value.result}`);
    const fl = wb.getWorksheet("By floor"), fh = fl.getRow(3).values, fk = fh.indexOf("Reinforcement steel (kg)"); let tf = null; fl.eachRow(r => { if (/^Total — Typical 1st to 8th ×8/.test(String(r.getCell(1).value || ""))) tf = r; });
    ok(fk > 0 && tf && near(tf.getCell(fk).value.result, 5400, 0.0005), "By floor: “Total — Typical 1st to 8th ×8” 5,400 kg");
    const bm = wb.getWorksheet("By measurement"), mh = bm.getRow(3).values, mk = mh.indexOf("Reinforcement steel (kg)"); let sr = null; bm.eachRow((r, i) => { if (i > 3 && /RCC slab — Typical 1st to 8th/.test(String(r.getCell(4).value || ""))) sr = r; });
    ok(mk > 0 && sr && near(sr.getCell(mk).value, 5400, 0.0005), "By measurement: the slab's row 5,400 kg");
    const bs = wb.getWorksheet("Basis"); let sf = null, rs = null, sb = null; bs.eachRow(r => { const a = r.getCell(1).value; if (a === "Steel factors (kg / cft)") sf = r; if (a === "Reinforcement steel") rs = r; if (/RCC slab/.test(String(a)) && r.getCell(2).value === "Steel / reinforcement") sb = r; });
    ok(sf && /Slab & beams 4\.5/.test(String(sf.getCell(2).value)) && /Columns 6\.5/.test(String(sf.getCell(2).value)) && /18-Nov-2026/.test(String(sf.getCell(2).value)) && rs && /not rates/.test(String(rs.getCell(2).value)), "Basis: the Steel factors (the owner's standard, 18-Nov-2026) and how the steel is worked out");
    ok(sb && /Slab & beams 4\.5 kg \/ cft/.test(String(sb.getCell(6).value)) && /A\*T\*KG_SLAB/.test(String(sb.getCell(8).value)), "Basis: the slab's steel row with its factor and formula"); }

  console.log("a cut-out in the typical slab takes its steel off (× 8)");
  await T(() => { const Z = zdTakeoff, P = Z.P.proj, k = P.scales[Z.S.key].ptPerFt, s = P.items.find(i => i.id === "s1"); P.items.push({id: "v1", cond: s.cond, file: s.file, page: 1, kind: "ded", nos: 1, pts: [[120, 190], [120 + 2 * k, 190], [120 + 2 * k, 190 + 2 * k], [120, 190 + 2 * k]]}); Z.save(); Z.refresh(); }); await wait(250);
  ok(near((await bill("cS"))["RCC slab — reinforcement steel|kg"], 5328), "slab steel (300 − 4) × 0.5 × 4.5 × 8 = 5,328 kg");
  ok(await T(() => { const Z = zdTakeoff, x = Z.matItem(Z.P.proj.items.find(i => i.id === "v1")); return !!x && Math.abs(x.mats.find(m => m.k === "steel").q + 72) < 1e-9; }), "the cut-out's own steel: −4 × 0.5 × 4.5 × 8 = −72 kg");
  await T(() => { const Z = zdTakeoff; Z.P.proj.items = Z.P.proj.items.filter(i => i.id !== "v1"); Z.save(); Z.refresh(); }); await wait(150);

  console.log("the slabs and beams agents offer their RCC assembly — added only on a click");
  await T(() => { const Z = zdTakeoff, P = Z.P.proj; P.conds.push({id: "cFS", name: 'FIRST FLOOR SLAB 6"', type: "area", unit: "Sft", color: "#2a78d6", sw: 2, h: "", t: 0.5, faces: 1, dedMin: 0, group: "Slabs"}, {id: "cFB", name: 'Beam 15" wide (centre line)', type: "linear", unit: "ft", color: "#2a78d6", sw: 2, h: 2, t: 1.25, faces: 1, dedMin: 0, group: "Beams"}); Z.refresh();
    document.getElementById("aiLog").innerHTML = "";
    Z.slabReport({slabs: 1, gross_sft: 0, deducted_sft: 0, net_sft: 0, openings: 0, conditions: [{cond: 'FIRST FLOOR SLAB 6"', id: "cFS", gross_sft: 0, deducted_sft: 0, net_sft: 0, openings: 0, by: {}, t_in: 6}], skipped: [], scope: "page"});
    Z.beamReport({spans: 2, total_length_ft: 0, conditions: [{cond: 'Beam 15" wide (centre line)', id: "cFB", spans: 1, marks: 0, length_ft: 0, width_in: 15}, {cond: 'Beam 12" wide (centre line)', id: "cB", spans: 1, marks: 0, length_ft: 0, width_in: 12}], widths_in: [15, 12], marked: 0, inherited: 0, unmarked: 0, corners: 0, flags: [], lonely_marks: [], lonely_n: 0, layers: [], how: "named", scope: "page"}); });
  await wait(150);
  ok(await T(() => { const b = [...document.querySelectorAll("#aiLog [data-rccadd]")]; return b.length === 2 && b[0].dataset.rccadd === "rcc-slab" && /Add it to 1 condition$/.test(b[0].textContent) && b[1].dataset.rccadd === "rcc-beam" && /Add it to 1 condition$/.test(b[1].textContent); }), "the slab report offers RCC slab, the beam report RCC beam (to the one beam without steel — the other has it)");
  ok(await T(() => /No BOQ item or rate is linked/.test(document.getElementById("aiLog").textContent) && !(zdTakeoff.P.proj.conds.find(c => c.id === "cFS").asm || []).length && !(zdTakeoff.P.proj.conds.find(c => c.id === "cFB").asm || []).length), "offered only: neither condition has an assembly line yet");
  await T(() => document.querySelector('#aiLog [data-rccadd="rcc-slab"]').click()); await wait(200);
  ok(await T(() => { const c = zdTakeoff.P.proj.conds.find(c => c.id === "cFS"), b = document.querySelector('#aiLog [data-rccadd="rcc-slab"]'); return (c.asm || []).length === 4 && c.asm[2].f === "A*T*KG_SLAB" && c.asm.every(a => !a.boq && !a.ra && !a.rate) && b.disabled && /Added/.test(b.textContent) && !(zdTakeoff.P.proj.conds.find(c => c.id === "cFB").asm || []).length; }),
    "clicked: the slab got RCC slab (no BOQ / rate), the button says Added; the beam still has nothing");
  await T(() => document.querySelector('#aiLog [data-rccadd="rcc-beam"]').click()); await wait(200);
  ok(await T(() => (zdTakeoff.P.proj.conds.find(c => c.id === "cFB").asm || [])[2].f === "L*H*T*KG_SLAB"), "the beam's click: RCC beam, L*H*T*KG_SLAB");

  console.log("Quick items: the RCC slab is made bare, its assembly offered in Properties");
  const qi = await T(() => zdTakeoff.PRESETS.findIndex(p => p.name === "RCC slab — state thickness"));
  ok(qi >= 0, "the Quick item “RCC slab — state thickness”");
  await T(i => { zdTakeoff.quickItemsAdd([i], "draw"); }, qi); await page.waitForSelector('#dlgB [data-qkt2="0"]');
  await page.fill('#dlgB [data-qkt2="0"]', '6"'); await page.click("#dlgOk"); await wait(400);
  ok(/Properties offers its RCC slab — concrete, shuttering, steel assembly/.test(await page.textContent("#toast")), "its toast: “Properties offers its RCC slab — concrete, shuttering, steel assembly”");
  await page.keyboard.press("Escape"); await wait(100);
  ok(await T(() => { const Z = zdTakeoff, c = Z.P.proj.conds.find(x => x.name === "RCC slab — state thickness"); return !!c && c.t === 0.5 && !(c.asm || []).length && !c.boq && !c.ra; }), "the condition is made with T 6\" and no assembly, BOQ or rate of its own");
  await T(() => { const Z = zdTakeoff; Z.S.cond = Z.P.proj.conds.find(x => x.name === "RCC slab — state thickness").id; Z.S.sel = null; Z.refresh(); }); await wait(150);
  ok(await T(() => { const b = document.querySelector('#props [data-act="rccAdd"]'); return !!b && b.dataset.tpl === "rcc-slab"; }), "Properties offers RCC slab for it");

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
