#!/usr/bin/env node
/* Browser tests for PDF Takeoff reinforcement (rebar) by the owner's Steel factors and the ready RCC assemblies:
     - the project's Steel factors (kg of steel per cft of concrete, by element) default to the owner's standard of 18-Nov-2026,
       are changed in Material › Steel factors (a wrong number refused), undone / redone, reset to the standard, kept with the project,
       exported → imported; an old project (none kept) and a damaged table read in with the standard
     - the built-in RCC templates "RCC <element> — concrete, shuttering, steel", one per element: concrete (Cft), shuttering (Sft, the QS
       way, its note says how), steel (kg) = V × KG_<element> read LIVE — V the concrete line, or the condition's own quantity when it
       is billed in cft (then no concrete line: nothing counted twice); tons shown beside the kg, not a line of their own
     - all 15 worked out on figures by hand (walls with openings, stairs, drain, tank, pool …): steel = concrete × factor; a figure
       edited in the concrete line (the stairs' going, the drain's width) reaches the steel
     - shuttering left out when a line or a formwork condition measures it; a drain billed in cft goes to its length
     - offered, never applied by itself: Properties, the Assembly dialog, the slabs and beams agents (the beam's full-depth H warned),
       Quick items — each adds only on the user's click, no BOQ item and no rate; the same lines (ids) on a condition's floor copies
     - the bill; a typical floor ×8 counts the steel 8 times, once; a cut-out takes its steel off; Ctrl+Z / Ctrl+Y
     - the Material tab's Steel / reinforcement (kg and tons) and its concrete = the assembly's concrete; its Excel (tons = kg ÷ 1000)
     - custom columns: only a Steel factor's exact name is refused, an old project's clash renamed

     python3 -m http.server 8765 &            # from the repo root
     TK_LIBS=<dir with pdfjs-dist/ and exceljs/> node tools/test_takeoff_rebar.js

   Hand-worked figures (page 1 of the fixture: 9 pt = 1 ft):
     RCC slab 20' × 15', T 6" (0.5 ft): A 300 Sft, P 70 ft → concrete 300 × 0.5 = 150 Cft; shuttering soffit 300 + edges 70 × 0.5 = 35 → 335 Sft;
       steel 150 × 4.5 = 675 kg = 0.675 ton. Slab & beams factor 5.0 → 750 kg. On a typical floor ×8: 1,200 Cft, 2,680 Sft, 5,400 kg.
       A 2' × 2' cut-out in it on the typical floor: −4 × 0.5 × 4.5 × 8 = −72 kg → 5,328 kg.
     RCC column 1' × 1.5', H 10': A 1.5, P 5 → concrete 15 Cft; shuttering 5 × 10 = 50 Sft; steel 15 × 6.5 = 97.5 kg.
     Beam 12" wide, 20 ft, H 1.5 ft, T 1 ft — billed by its own volume 20 × 1.5 × 1 = 30 cft (that IS the concrete: no concrete line);
       shuttering the sides below the slab 2 × 20 × 1.5 = 60 Sft; steel 30 × 4.5 = 135 kg (150 at 5.0).
     All 15 (a new project): slab above; column above; raft 10 × 8, T 2: 160 Cft, P 36 × 2 = 72 Sft, × 3.0 = 480 kg;
       tank 10 × 6, H 8, T 0.5: 2 × 60 × 0.5 + 32 × 8 × 0.5 = 188 Cft, 2 × 32 × 8 + 60 = 572 Sft, × 4.3 = 808.4 kg;
       stairs 4 × 10 on plan, riser H 0.5, waist T 0.5, going 0.833: 40 × √(1 + (0.5 / 0.833)²) × 0.5 + 40 × 0.5 ÷ 2, × 3.4;
       pool 20 × 10, H 5, T 1: 200 + 60 × 5 = 500 Cft, 2 × 60 × 5 = 600 Sft, × 4.5 = 2,250 kg; ramp 30 × 8, T 0.5: 120 Cft, 240 + 38 = 278 Sft, 540 kg;
       MEP pad 4 × 3, T 0.5: 6 Cft, 14 × 0.5 = 7 Sft, × 1.6 = 9.6 kg; counter 6 × 2, T 0.25: 3 Cft, 12 + 4 = 16 Sft, × 3.9 = 11.7 kg;
       beam above; retaining wall 30 ft, H 10, T 1, a 4 × 7 opening: (300 − 28) × 1 = 272 cft own, 544 Sft, × 3.0 = 816 kg;
       shear wall 12 ft, H 10, T 0.75, a 3 × 7 opening: (120 − 21) × 0.75 = 74.25 cft own, 198 Sft, × 5.0 = 371.25 kg;
       parapet 40 ft, H 3, T 0.5: 60 cft own, 240 Sft, 270 kg; drain 25 ft, H 2, T 0.5, width 1.5: 25 × 0.5 × (4 + 1.5 + 1) = 81.25 Cft,
       4 × 25 × 2 = 200 Sft, × 2.2 = 178.75 kg (its own line to 25 rft); lintel 8 ft, H 0.75, T 0.75: 4.5 cft own, 8 × 2.25 = 18 Sft, × 5.5 = 24.75 kg.
     100 columns 1' × 1.5' × 10': 100 × 97.5 = 9,750 kg = 9.750 ton exactly in the Material Excel (not 9.800 from rounded rows).
*/
const path = require("path"), os = require("os"), fs = require("fs");
let pw; try { pw = require("playwright"); } catch (e) { pw = require("/opt/node22/lib/node_modules/playwright"); }
const {makePdf} = require("./takeoff_fixture.js");
const URL = process.env.TK_URL || "http://127.0.0.1:8765/takeoff/", LIBS = process.env.TK_LIBS || "";
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log("  ✓ " + m); } else { fails++; console.log("  ✗ " + m); } };
const near = (a, b, t) => typeof a === "number" && Math.abs(a - b) <= (t == null ? 1e-6 : t);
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
  /* no condition with two equal cft lines in the bill (its own line and a concrete line both the concrete) -> the offenders */
  const twoCft = () => T(() => { const by = new Map(); zdTakeoff.billLines().forEach(l => { if (String(l.unit).toLowerCase() !== "cft" || !(l.qty > 0)) return; const L = by.get(l.c.id) || []; L.push(l); by.set(l.c.id, L); });
    const bad = []; by.forEach(L => L.forEach((a, i) => L.slice(i + 1).forEach(b => { if (Math.abs(a.qty - b.qty) < 1e-9) bad.push(a.c.name + ": " + a.name + " = " + b.name + " = " + a.qty); }))); return bad; });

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
  { const R = await T(() => zdTakeoff.ASM_BUILTIN.filter(t => /^rcc-/.test(t.id)).map(t => ({id: t.id, el: t.el, type: t.type, name: t.name, vol: t.vol, rows: t.rows.map(r => [r.name, r.unit, r.f, r.note || "", "boq" in r || "ra" in r || "rate" in r || "src" in r, r.rcc])})));
    ok(R.length === 15 && Object.keys(OWNER).every(k => R.some(t => t.el === k)), "15 templates (slab and beam both on the slab & beams factor) — every element has one: " + R.map(t => t.id).join(", "));
    ok(R.every(t => /^RCC .+ — concrete, shuttering, steel \(.+\)$/.test(t.name) && t.rows.length === 3 && t.rows.map(r => r[1]).join() === "Cft,Sft,kg" && t.rows.map(r => r[5]).join() === "conc,shut,steel"), "each “RCC <element> — concrete, shuttering, steel (…)”: Concrete Cft, Shuttering Sft, Steel kg — no tons line (tons are shown beside the kg)");
    ok(R.every(t => t.rows[2][2] === "V*KG_" + t.el && !t.rows[2][2].includes(String(OWNER[t.el])) && /V the concrete/.test(t.rows[2][3])), "steel = V*KG_<element>: V the concrete line (or the condition's own cft), the factor read live — no number written in");
    ok(R.every(t => t.rows.every(r => r[3]) && !t.rows.some(r => r[4])), "every line has a note saying how it is worked out; none carries a BOQ code, RA code, rate or source");
    const g = id => R.find(t => t.id === id);
    ok(g("rcc-slab").rows[1][2] === "A+P*T" && /soffit A \+ edges P × T/.test(g("rcc-slab").rows[1][3]), "slab shuttering: soffit + edges, A+P*T");
    ok(g("rcc-beam").rows[1][2] === "2*L*H" && /sides below the slab/.test(g("rcc-beam").rows[1][3]) && /soffit is in the slab's soffit \(slab taken over the beams\)/.test(g("rcc-beam").rows[1][3]) && /H = depth below the slab/.test(g("rcc-beam").rows[0][3]) && g("rcc-beam").type === "linear",
      "beam: shuttering the sides below the slab 2*L*H (the soffit is in the slab's — the slab taken over the beams); concrete H = depth below the slab");
    ok(g("rcc-column").rows[0][2] === "A*H" && g("rcc-column").rows[1][2] === "P*H" && /perimeter × height/.test(g("rcc-column").rows[1][3]), "column: concrete A*H, shuttering perimeter × height P*H");
    ok(g("rcc-shear").rows[1][2] === "2*(L*H-OA)" && /both faces/.test(g("rcc-shear").rows[1][3]) && g("rcc-rwall").rows[1][2] === "2*(L*H-OA)", "walls: both faces, openings off");
    ok(g("rcc-raft").rows[1][2] === "P*T" && /sides only/.test(g("rcc-raft").rows[1][3]), "raft / footing: sides only, P*T");
    ok(/soffit/.test(g("rcc-stair").rows[1][3]) && /risers/.test(g("rcc-stair").rows[1][3]) && /edit 0\.833/.test(g("rcc-stair").name) && (g("rcc-stair").rows.map(r => r[2]).join(" ").match(/0\.833/g) || []).length === 3, "stairs: soffit + risers; the going 0.833 to edit (said in its name) is in its concrete and shuttering lines only — the steel reads the concrete line");
    ok(/bearings/.test(g("rcc-lintel").rows[1][3]) && /outer/.test(g("rcc-tank").rows[1][3]) && /inner face/.test(g("rcc-tank").rows[1][3]), "notes: the lintel's soffit takes in its bearings; the tank's inner face and soffit use the outer P and A");
    ok(R.filter(t => t.vol).map(t => t.id.slice(4)).join() === "slab,beam,raft,rwall,shear,ramp,parapet,lintel,mep,counter", "the templates whose concrete is the condition's own volume (no concrete line when it is billed in cft): " + R.filter(t => t.vol).map(t => t.id.slice(4)).join(", ")); }
  ok(await T(() => { const Z = zdTakeoff, m = id => (Z.rccMatch(Z.P.proj.conds.find(c => c.id === id)) || {}).id || null; return m("cS") === "rcc-slab" && m("cC") === "rcc-column" && m("cB") === "rcc-beam" && m("cT") === null; }), "matched to the conditions: RCC slab → slab, RCC column → column, the Beams group → beam, Floor tile → none");
  ok(await T(() => { const Z = zdTakeoff, m = (name, type) => (Z.rccMatch({id: "x", name, type, unit: type === "area" ? "Sft" : "ft"}) || {}).id || null; return m("Plinth protection", "area") === null && m("Pump plinth", "area") === "rcc-mep" && m("Equipment pad", "area") === "rcc-mep"; }), "“Plinth protection” (an area) is no MEP pad; “Pump plinth” and “Equipment pad” are");

  console.log("Properties offers the RCC slab assembly — nothing added until clicked");
  ok(await T(() => !(zdTakeoff.P.proj.conds.find(c => c.id === "cS").asm || []).length), "the slab has no assembly lines by itself");
  ok(await T(() => { const b = document.querySelector('#props [data-act="rccAdd"]'); return !!b && b.dataset.tpl === "rcc-slab" && /RCC slab — concrete, shuttering, steel/.test(document.getElementById("props").textContent) && /4\.5 kg \/ cft/.test(document.getElementById("props").textContent); }), "Properties › RCC assembly: offers “RCC slab — concrete, shuttering, steel” at the slab & beams factor 4.5 kg / cft");
  await page.click('#props [data-act="rccAdd"]'); await wait(250);
  ok(await T(() => { const c = zdTakeoff.P.proj.conds.find(c => c.id === "cS"); return (c.asm || []).length === 3 && c.asm.every(a => a.id && !a.boq && !a.ra && !a.rate && !a.src) && c.asm[0].f === "A*T" && c.asm[2].f === "V*KG_SLAB" && !c.boq && !c.ra && !c.rate; }), "clicked: its three lines added (concrete A*T, shuttering, steel V*KG_SLAB) — no BOQ item, no RA code, no rate");
  ok(await T(() => { const t = document.getElementById("props").textContent; return /Reinforcement/.test(t) && /150\.000 cft/.test(t) && /675\.000 kg/.test(t) && /0\.675 ton/.test(t) && !document.querySelector('#props [data-act="rccAdd"]'); }), "Properties now shows its Reinforcement: concrete V 150.000 cft, 675.000 kg, 0.675 ton (no offer any more)");
  await page.click("#stage").catch(() => {}); await T(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }); await page.keyboard.press("Control+z"); await wait(300);
  ok(await T(() => !(zdTakeoff.P.proj.conds.find(c => c.id === "cS").asm || []).length && !!document.querySelector('#props [data-act="rccAdd"]')), "Ctrl+Z (pressed): the three lines gone in one step, the offer back");
  await page.keyboard.press("Control+y"); await wait(300);
  ok(await T(() => (zdTakeoff.P.proj.conds.find(c => c.id === "cS").asm || []).length === 3), "Ctrl+Y: back again");
  await T(() => { const Z = zdTakeoff; Z.S.cond = "cB"; Z.S.sel = null; Z.refresh(); }); await wait(150);
  ok(await T(() => { const t = document.getElementById("props").textContent, b = document.querySelector('#props [data-act="rccAdd"]'); return !!b && b.dataset.tpl === "rcc-beam" && /no concrete line: its own line, billed in cft \(L × H × T\), is the concrete/i.test(t) && /full depth/.test(t); }),
    "the beam (billed by its volume L × H × T): the offer says it gets no concrete line — its own line is the concrete — and that H is the label's full depth");
  await T(() => { const Z = zdTakeoff; Z.S.cond = "cS"; Z.refresh(); });

  console.log("the Assembly dialog: the RCC list, the column's template picked (added only with Add its items)");
  await T(() => { const Z = zdTakeoff; Z.asmDialog(Z.P.proj.conds.find(c => c.id === "cC")); }); await page.waitForSelector("#asmTpl"); await wait(100);
  ok(await T(() => { const og = [...document.querySelectorAll("#asmTpl optgroup")].find(g => /^RCC — concrete, shuttering, steel/.test(g.label)); return !!og && og.querySelectorAll("option").length === 15 && document.getElementById("asmTpl").value === "b:rcc-column" && document.querySelectorAll("#asmB tr").length === 0; }),
    "an “RCC — concrete, shuttering, steel” group of 15; “RCC column …” picked; no line added yet");
  ok(/KG_SLAB/.test(await page.textContent("#dlgB")) && /Steel factors/.test(await page.textContent("#dlgB")), "the dialog explains KG_SLAB … (the Steel factors)");
  await page.click("#asmTplUse"); await wait(150);
  ok(await T(() => [...document.querySelectorAll('#asmB [data-k="f"]')].map(i => i.value).join("|")) === "A*H|P*H|V*KG_COLUMN", "Add its items: A*H | P*H | V*KG_COLUMN");
  ok(await T(() => /perimeter × height/.test([...document.querySelectorAll('#asmB [data-k="note"]')][1].value)), "each line's note box: “perimeter × height: P × H”");
  await page.click("#dlgOk"); await wait(250);
  ok(await T(() => { const c = zdTakeoff.P.proj.conds.find(c => c.id === "cC"); return (c.asm || []).length === 3 && /perimeter × height/.test(c.asm[1].note) && c.asm[0].rcc === "conc" && c.asm.every(a => !a.boq && !a.ra && !(+a.rate)); }), "saved with its notes (and which line is the concrete); no BOQ / rate");
  ok(await T(() => zdTakeoff.rccApply(["cB"], "rcc-beam")) === 1, "the beam given the RCC beam template (rccApply, as the offer's button does)");
  ok(await T(() => { const c = zdTakeoff.P.proj.conds.find(c => c.id === "cB"); return c.asm.length === 2 && c.asm.map(a => a.rcc).join() === "shut,steel" && c.asm[0].f === "2*L*H"; }), "the beam took no concrete line (its own line is the concrete): shuttering 2*L*H and steel");

  console.log("the bill");
  { const S = await bill("cS"), C = await bill("cC"), B = await bill("cB");
    ok(near(S["RCC slab — concrete|Cft"], 150) && near(S["RCC slab — shuttering to soffit and edges|Sft"], 335) && near(S["RCC slab — reinforcement steel|kg"], 675) && !Object.keys(S).some(k => /\|ton$/.test(k)),
      `slab 20' × 15' × 6": concrete 150 Cft, shuttering 300 + 35 = 335 Sft, steel 150 × 4.5 = 675 kg — no tons line — ${JSON.stringify(S)}`);
    ok(near(C["RCC column — concrete|Cft"], 15) && near(C["RCC column — shuttering to the column's faces|Sft"], 50) && near(C["RCC column — reinforcement steel|kg"], 97.5),
      `column 1' × 1.5' × 10': concrete 15 Cft, shuttering 5 × 10 = 50 Sft, steel 15 × 6.5 = 97.5 kg — ${JSON.stringify(C)}`);
    ok(near(B['Beam 12" wide (centre line)|cft'], 30) && !Object.keys(B).some(k => /concrete/.test(k)) && near(B["RCC beam — shuttering to the sides below the slab|Sft"], 60) && near(B["RCC beam — reinforcement steel|kg"], 135),
      `beam 20 × 1.5 × 1: its own line 30 cft is the concrete (no second one), shuttering 2 × 20 × 1.5 = 60 Sft, steel 30 × 4.5 = 135 kg — ${JSON.stringify(B)}`); }
  ok((await twoCft()).length === 0, "no condition has two equal cft lines (its concrete counted once)");
  await T(() => zdTakeoff.rView("bill")); await wait(150);
  ok(await T(() => { const t = document.getElementById("bill").textContent; return /V\*KG_SLAB/.test(t) && /Slab & beams 4\.5 kg \/ cft/.test(t) && /V the concrete/.test(t) && /= 0\.675 ton/.test(t); }), "the bill shows the steel line's formula, its note, the factor it reads now and its tons (= 0.675 ton)");
  await T(() => zdTakeoff.rView("sheet"));

  console.log("Material › Steel factors: changed live, undone, refused, reset");
  await page.click('[data-rtab="material"]'); await wait(150);
  ok(await T(() => { const b = document.querySelector('.rpanel[data-rp="material"] [data-fn="matsteel"]'); return !!b && !!b.offsetParent && b.querySelector("use").getAttribute("href") === "#i-rebar" && !!document.getElementById("i-rebar"); }), "the Material tab has a Steel factors button, with its own icon (#i-rebar)");
  await page.click('.rpanel[data-rp="material"] [data-fn="matsteel"]'); await page.waitForSelector("#sf_SLAB");
  ok(await T(o => Object.keys(o).every(k => +document.getElementById("sf_" + k).value === o[k]), OWNER), "its 14 boxes show the standard");
  await page.fill("#sf_SLAB", "5"); await page.click("#dlgOk"); await wait(250);
  ok(await T(() => { const F = zdTakeoff.P.proj.steelF; return F && F.SLAB === 5 && F.COLUMN === 6.5 && Object.keys(F).length === 14; }), "saved with the project: slab & beams 5.0, the rest as they were");
  { const S = await bill("cS"), B = await bill("cB"), C = await bill("cC");
    ok(near(S["RCC slab — reinforcement steel|kg"], 750) && near(B["RCC beam — reinforcement steel|kg"], 150) && near(C["RCC column — reinforcement steel|kg"], 97.5), "live: slab 150 × 5.0 = 750 kg, beam 30 × 5.0 = 150 kg; the column unchanged 97.5");
    ok(await T(() => zdTakeoff.P.proj.conds.find(c => c.id === "cS").asm[2].f === "V*KG_SLAB"), "the formula is unchanged — the factor is read when worked out"); }
  await T(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }); await page.keyboard.press("Control+z"); await wait(250);
  ok(await T(() => zdTakeoff.P.proj.steelF === undefined) && near((await bill("cS"))["RCC slab — reinforcement steel|kg"], 675), "Ctrl+Z: the standard again, 675 kg");
  await page.keyboard.press("Control+y"); await wait(250);
  ok(near((await bill("cS"))["RCC slab — reinforcement steel|kg"], 750), "Ctrl+Y: 750 kg");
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

  console.log("custom columns: only a Steel factor's own name is refused; an old project's clash renamed, not dropped");
  ok(await T(() => { const Z = zdTakeoff; return Z.colNameOk("Kg steel") && Z.colNameOk("Kgs per floor") && !Z.colNameOk("KG_SLAB") && !Z.colNameOk("Kg slab") && !Z.colNameOk("kg column"); }), "“Kg steel” and “Kgs per floor” are good names; “KG_SLAB”, “Kg slab”, “kg column” (Steel factors) are not");
  ok(await T(() => { const Z = zdTakeoff, rep = [], p = {files: [], cols: [{id: "k1", name: "Kg steel", unit: "kg", formula: "A*2"}, {id: "k2", name: "Kg slab", unit: "kg", formula: "A"}, {id: "k3", name: "Twice", unit: "", formula: "KG_SLAB*2+kg_slab"}]}; Z.migrate(p, rep);
    const n = p.cols.map(c => c.name); return n.join("|") === "Kg steel|Kg slab_col|Twice" && p.cols[2].formula === "KG_SLAB_COL*2+KG_SLAB_COL" && rep.length === 1 && /renamed “Kg slab_col”/.test(rep[0]) && !rep.some(m => /left out/.test(m)); }),
    "migrate: “Kg steel” kept; “Kg slab” (= KG_SLAB) renamed “Kg slab_col” with a note — the formula reading it follows; nothing left out");

  console.log("a typical floor ×8: the steel 8 times, once");
  await T(pk => { const Z = zdTakeoff; Z.floorSetBox(pk, "Typical 1st to 8th", [40, 100, 300, 320]); Z.refresh(); }, await T(() => zdTakeoff.S.key)); await wait(250);
  await T(() => zdTakeoff.floorRepSet(zdTakeoff.S.key, "Typical 1st to 8th", 8)); await wait(300);
  ok(await T(() => { const Z = zdTakeoff, P = Z.P.proj, it = P.items.find(i => i.id === "s1"), c = P.conds.find(x => x.id === it.cond), r = P.conds.find(x => x.id === "cS"); return c.src === "cS" && c.fl === "Typical 1st to 8th" && (c.asm || []).length === 3 && c.asm.map(a => a.id).join() === r.asm.map(a => a.id).join() && Z.repOf(it) === 8; }),
    "the slab is in the typical floor's own copy of RCC slab, its assembly with it (the same line ids), × 8");
  { const S = await bill("cS");
    ok(near(S["RCC slab — concrete|Cft"], 1200) && near(S["RCC slab — shuttering to soffit and edges|Sft"], 2680) && near(S["RCC slab — reinforcement steel|kg"], 5400), `×8: concrete 1,200 Cft, shuttering 2,680 Sft, steel 675 × 8 = 5,400 kg — ${JSON.stringify(S)}`); }
  ok(await T(() => !zdTakeoff.billLines().some(l => l.c.id === "cS")), "the bill has no empty “RCC slab” block for the condition itself (nothing measured on it — its floor's copy has it)");
  ok(near(await steelKg(), 5400 + 97.5 + 135), "the whole bill's steel: 5,400 + 97.5 + 135 = 5,632.5 kg");
  ok(await T(() => { const F = zdTakeoff.billFloorCols(), R = F.rows.filter(x => x.unit === "kg" && /RCC slab — reinforcement steel/.test(x.name)), r = R[0]; const j = F.cols.findIndex(c => c.name === "Typical 1st to 8th"); return R.length === 1 && Math.abs(r.tot - 5400) < 1e-6 && Math.abs(r.q[j] - 5400) < 1e-6 && Math.abs(r.whole - 5400) < 1e-6; }), "floors as columns: one row for the slab's steel, 5,400 in the typical floor's column, total 5,400");

  console.log("the Material tab: Steel / reinforcement, and the concrete of the assemblies");
  await T(() => zdTakeoff.matShow("kind")); await wait(250);
  ok(await T(() => [...document.querySelectorAll("#matv .mvg > summary b")].map(b => b.textContent).join("|")) === "Concrete (PCC / RCC)|Tiles (floor / wall)|Steel / reinforcement", "by type: Concrete, Tiles, then Steel / reinforcement");
  ok(await T(() => { const g = [...document.querySelectorAll("#matv .mvg")].find(d => /Steel \/ reinforcement/.test(d.querySelector("summary").textContent)), c = [...document.querySelectorAll("#matv .mvg")].find(d => /Concrete/.test(d.querySelector("summary").textContent));
    return !!g && /5,?400\.000/.test(g.textContent) && /97\.500/.test(g.textContent) && /135\.000/.test(g.textContent) && !/Cement/.test(g.textContent) && !!c && !/Reinforcement steel/.test(c.textContent); }), "Steel / reinforcement lists the slab 5,400, the column 97.5 and the beam 135 kg — no cement; Concrete no steel");
  ok(await T(() => { const Z = zdTakeoff, P = Z.P.proj, L = Z.matFor(P.items.filter(i => i.cond === "cC"), "mat"), r = L[0] && L[0].r; return !!r && !r.err && /A\*H = 15\.000 cft \(its RCC concrete line\)/.test(r.basis) && Math.abs(r.rows.find(x => x[0] === "Concrete")[1] - 15) < 1e-9 && r.rows.some(x => x[0] === "Cement"); }),
    "the column's Material concrete = its assembly's concrete line, 15 cft (not 1.5 Sft × T, no “type T”), with its cement, sand and crush");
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
  ok(await T(() => [...document.querySelectorAll("#matv .mvk")].some(k => /^Steel \/ reinforcement · .*V = A\*T \(its concrete line\).*V\*KG_SLAB/.test(k.textContent))), "by condition: Steel / reinforcement with its basis (V = A*T, its concrete line; V*KG_SLAB, the factor)");

  console.log("the Material Excel");
  await T(() => zdTakeoff.matShow("floor")); await wait(200);
  { const f = await dl(() => page.click('#matv [data-mva="xls"]')), wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(f);
    const sm = wb.getWorksheet("Summary"); let kg = null, tn = null; sm.eachRow(r => { if (r.getCell(1).value === "Reinforcement steel" && r.getCell(3).value === "kg") kg = r.getCell(2).value; if (r.getCell(1).value === "Reinforcement steel" && r.getCell(3).value === "ton") tn = r.getCell(2).value; });
    ok(near(kg, 5632.5, 1e-9) && near(tn, 5.6325, 1e-9), `Summary: reinforcement steel ${kg} kg, ${tn} ton (= kg ÷ 1000, not rounded)`);
    const ty = wb.getWorksheet("By type"), hdr = ty.getRow(3).values, ck = hdr.indexOf("Reinforcement steel (kg)"), ct = hdr.indexOf("Reinforcement steel (ton)");
    let sk = 0, n = 0, gt = null, tf = true; ty.eachRow(r => { if (r.getCell(3).value === "Steel / reinforcement") { n++; sk += +r.getCell(ck).value || 0; const v = r.getCell(ct).value; if (!(v && /^[A-Z]+\d+\/1000$/.test(v.formula))) tf = false; } if (r.getCell(1).value === "Grand total") gt = r; });
    ok(ck > 0 && ct > 0 && n === 3 && near(sk, 5632.5, 1e-9) && gt && near(gt.getCell(ck).value.result, 5632.5, 1e-9) && /^SUBTOTAL\(9,/.test(gt.getCell(ck).value.formula) && near(gt.getCell(ct).value.result, 5.6325, 1e-9) && tf,
      `By type: 3 Steel / reinforcement rows = 5,632.5 kg, each ton cell = its kg cell / 1000; the grand totals ${gt && gt.getCell(ck).value.result} kg, ${gt && gt.getCell(ct).value.result} ton`);
    const fl = wb.getWorksheet("By floor"), fh = fl.getRow(3).values, fk = fh.indexOf("Reinforcement steel (kg)"); let tfl = null; fl.eachRow(r => { if (/^Total — Typical 1st to 8th ×8/.test(String(r.getCell(1).value || ""))) tfl = r; });
    ok(fk > 0 && tfl && near(tfl.getCell(fk).value.result, 5400, 1e-9), "By floor: “Total — Typical 1st to 8th ×8” 5,400 kg");
    const bm = wb.getWorksheet("By measurement"), mh = bm.getRow(3).values, mk = mh.indexOf("Reinforcement steel (kg)"); let sr = null; bm.eachRow((r, i) => { if (i > 3 && /RCC slab — Typical 1st to 8th/.test(String(r.getCell(4).value || ""))) sr = r; });
    ok(mk > 0 && sr && near(sr.getCell(mk).value, 5400, 1e-9), "By measurement: the slab's row 5,400 kg");
    const bs = wb.getWorksheet("Basis"); let sf = null, rs = null, sb = null; bs.eachRow(r => { const a = r.getCell(1).value; if (a === "Steel factors (kg / cft)") sf = r; if (a === "Reinforcement steel") rs = r; if (/RCC slab/.test(String(a)) && r.getCell(2).value === "Steel / reinforcement") sb = r; });
    ok(sf && /Slab & beams 4\.5/.test(String(sf.getCell(2).value)) && /Columns 6\.5/.test(String(sf.getCell(2).value)) && /18-Nov-2026/.test(String(sf.getCell(2).value)) && rs && /not rates/.test(String(rs.getCell(2).value)) && /V the concrete/.test(String(rs.getCell(2).value)), "Basis: the Steel factors (the owner's standard, 18-Nov-2026) and how the steel is worked out (V the concrete)");
    ok(sb && /Slab & beams 4\.5 kg \/ cft/.test(String(sb.getCell(6).value)) && /V\*KG_SLAB/.test(String(sb.getCell(8).value)), "Basis: the slab's steel row with its factor and formula"); }
  ok(await T(async o => { const Z = zdTakeoff; Z.P.proj.steelF = Object.assign({}, o); const wb = await Z.matWorkbook(); let t = ""; wb.getWorksheet("Basis").eachRow(r => { if (r.getCell(1).value === "Steel factors (kg / cft)") t = String(r.getCell(2).value); }); delete Z.P.proj.steelF; return /18-Nov-2026/.test(t) && !/standard: \)/.test(t) && !/this project's own/.test(t); }, OWNER),
    "a project table equal to the standard: the Basis names the standard (18-Nov-2026), not “this project's own (the owner's standard: )”");

  console.log("a cut-out in the typical slab takes its steel off (× 8)");
  await T(() => { const Z = zdTakeoff, P = Z.P.proj, k = P.scales[Z.S.key].ptPerFt, s = P.items.find(i => i.id === "s1"); P.items.push({id: "v1", cond: s.cond, file: s.file, page: 1, kind: "ded", nos: 1, pts: [[120, 190], [120 + 2 * k, 190], [120 + 2 * k, 190 + 2 * k], [120, 190 + 2 * k]]}); Z.save(); Z.refresh(); }); await wait(250);
  ok(near((await bill("cS"))["RCC slab — reinforcement steel|kg"], 5328), "slab steel (300 − 4) × 0.5 × 4.5 × 8 = 5,328 kg");
  ok(await T(() => { const Z = zdTakeoff, x = Z.matItem(Z.P.proj.items.find(i => i.id === "v1")); return !!x && Math.abs(x.mats.find(m => m.k === "steel").q + 72) < 1e-9 && Math.abs(x.mats.find(m => m.k === "cem").q) > 0 && x.mats.find(m => m.k === "cem").q < 0; }), "the cut-out's own steel: −4 × 0.5 × 4.5 × 8 = −72 kg (and its cement negative)");
  await T(() => { const Z = zdTakeoff; Z.P.proj.items = Z.P.proj.items.filter(i => i.id !== "v1"); Z.save(); Z.refresh(); }); await wait(150);

  console.log("the slabs and beams agents offer their RCC assembly — added only on a click");
  await T(() => { const Z = zdTakeoff, P = Z.P.proj; P.conds.push({id: "cFS", name: 'FIRST FLOOR SLAB 6"', type: "area", unit: "Sft", color: "#2a78d6", sw: 2, h: "", t: 0.5, faces: 1, dedMin: 0, group: "Slabs"}, {id: "cFB", name: 'Beam 15" wide (centre line)', type: "linear", unit: "ft", color: "#2a78d6", sw: 2, h: 2, t: 1.25, faces: 1, dedMin: 0, group: "Beams"}); Z.refresh();
    document.getElementById("aiLog").innerHTML = "";
    Z.slabReport({slabs: 1, gross_sft: 0, deducted_sft: 0, net_sft: 0, openings: 0, conditions: [{cond: 'FIRST FLOOR SLAB 6"', id: "cFS", gross_sft: 0, deducted_sft: 0, net_sft: 0, openings: 0, by: {}, t_in: 6}], skipped: [], scope: "page"});
    Z.beamReport({spans: 2, total_length_ft: 0, conditions: [{cond: 'Beam 15" wide (centre line)', id: "cFB", spans: 1, marks: 0, length_ft: 0, width_in: 15}, {cond: 'Beam 12" wide (centre line)', id: "cB", spans: 1, marks: 0, length_ft: 0, width_in: 12}], widths_in: [15, 12], marked: 0, inherited: 0, unmarked: 0, corners: 0, flags: [], lonely_marks: [], lonely_n: 0, layers: [], how: "named", scope: "page"}); });
  await wait(150);
  ok(await T(() => { const b = [...document.querySelectorAll("#aiLog [data-rccadd]")]; return b.length === 2 && b[0].dataset.rccadd === "rcc-slab" && /Add it to 1 condition$/.test(b[0].textContent) && b[1].dataset.rccadd === "rcc-beam" && /Add it to 1 condition$/.test(b[1].textContent); }), "the slab report offers RCC slab, the beam report RCC beam (to the one beam without steel — the other has it)");
  ok(await T(() => { const o = [...document.querySelectorAll("#aiLog [data-rccadd]")].map(b => b.parentElement.textContent); return o.every(t => /Slab & beams factor \(Material › Steel factors\)/.test(t) && !/kg \/ cft/.test(t) && !/4\.5/.test(t)) && /full depth/.test(o[1]) && /no concrete line/.test(o[1]) && !/full depth/.test(o[0]); }),
    "the offers name the factor, not its number (it is read when worked out); the beam's warns that H is the label's full depth and that it takes no concrete line");
  ok(await T(() => /No BOQ item or rate is linked/.test(document.getElementById("aiLog").textContent) && !(zdTakeoff.P.proj.conds.find(c => c.id === "cFS").asm || []).length && !(zdTakeoff.P.proj.conds.find(c => c.id === "cFB").asm || []).length), "offered only: neither condition has an assembly line yet");
  await T(() => document.querySelector('#aiLog [data-rccadd="rcc-slab"]').click()); await wait(200);
  ok(await T(() => { const c = zdTakeoff.P.proj.conds.find(c => c.id === "cFS"), b = document.querySelector('#aiLog [data-rccadd="rcc-slab"]'); return (c.asm || []).length === 3 && c.asm[2].f === "V*KG_SLAB" && c.asm.every(a => !a.boq && !a.ra && !a.rate) && b.disabled && /^Added to 1 condition ✓$/.test(b.textContent) && !(zdTakeoff.P.proj.conds.find(c => c.id === "cFB").asm || []).length; }),
    "clicked: the slab got RCC slab (no BOQ / rate), the button says “Added to 1 condition ✓”; the beam still has nothing");
  await T(() => document.querySelector('#aiLog [data-rccadd="rcc-beam"]').click()); await wait(200);
  ok(await T(() => { const a = zdTakeoff.P.proj.conds.find(c => c.id === "cFB").asm || []; return a.length === 2 && a[0].f === "2*L*H" && a[1].f === "V*KG_SLAB"; }), "the beam's click: shuttering 2*L*H and steel V*KG_SLAB, no concrete line (its own L × H × T is)");

  console.log("Quick items: the RCC slab is made bare, its assembly offered in Properties");
  const qi = await T(() => zdTakeoff.PRESETS.findIndex(p => p.name === "RCC slab — state thickness"));
  ok(qi >= 0, "the Quick item “RCC slab — state thickness”");
  await T(i => { zdTakeoff.quickItemsAdd([i], "draw"); }, qi); await page.waitForSelector('#dlgB [data-qkt2="0"]');
  await page.fill('#dlgB [data-qkt2="0"]', '6"'); await page.click("#dlgOk"); await wait(400);
  ok(/Properties offers its RCC slab — concrete, shuttering, steel assembly/.test(await page.textContent("#toast")), "its toast: “Properties offers its RCC slab — concrete, shuttering, steel assembly”");
  await page.keyboard.press("Escape"); await wait(100);
  ok(await T(() => { const Z = zdTakeoff, c = Z.P.proj.conds.find(x => x.name === "RCC slab — state thickness"); return !!c && c.t === 0.5 && !(c.asm || []).length && !c.boq && !c.ra; }), "the condition is made with T 6\" and no assembly, BOQ or rate of its own");
  await T(() => { const Z = zdTakeoff; Z.S.cond = Z.P.proj.conds.find(x => x.name === "RCC slab — state thickness").id; Z.S.sel = null; Z.refresh(); }); await wait(150);
  ok(await T(() => { const b = document.querySelector('#props [data-act="rccAdd"]'); return !!b && b.dataset.tpl === "rcc-slab" && /no concrete line: its own line, billed in cft \(measured in cft\), is the concrete/i.test(document.getElementById("props").textContent); }), "Properties offers RCC slab for it — and says it gets no concrete line (it is measured in cft: its own line is the concrete)");
  await page.click('#props [data-act="rccAdd"]'); await wait(250);
  ok(await T(() => { const c = zdTakeoff.P.proj.conds.find(x => x.name === "RCC slab — state thickness"); return c.asm.map(a => a.rcc).join() === "shut,steel"; }), "added: shuttering and steel only");

  /* ------------------------------------------------------------------ every template worked out, in a project of its own */
  console.log("all 15 RCC templates worked out by hand — steel = concrete × factor");
  await T(() => { document.getElementById("bNewProj").click(); }); await wait(250); await page.fill("#dlgName", "RCC all"); await page.click("#dlgOk"); await wait(400);
  await page.setInputFiles("#fileIn", {name: "test-plans.pdf", mimeType: "application/pdf", buffer: makePdf()});
  await page.waitForFunction(() => zdTakeoff.P.proj.name === "RCC all" && zdTakeoff.P.proj.files.length && zdTakeoff.S.page && zdTakeoff.P.proj.scales[zdTakeoff.S.key], null, {timeout: 20000});
  const stS = g => Math.sqrt(1 + (0.5 / g) ** 2);
  const CASES = [   // [template, condition name, type, unit, H, T, shape, concrete by hand, shuttering by hand, own (its own line is the concrete)]
    ["slab", "RCC slab A", "area", "Sft", "", 0.5, ["rect", 20, 15], 150, 335, false],
    ["column", "RCC column", "area", "Sft", 10, "", ["rect", 1, 1.5], 15, 50, false],
    ["raft", "Raft", "area", "Sft", "", 2, ["rect", 10, 8], 160, 72, false],
    ["tank", "Water tank", "area", "Sft", 8, 0.5, ["rect", 10, 6], 188, 572, false],
    ["stair", "Stairs", "area", "Sft", 0.5, 0.5, ["rect", 4, 10], 40 * stS(0.833) * 0.5 + 40 * 0.5 / 2, 40 * stS(0.833) + 40 * 0.5 / 0.833, false],
    ["pool", "Swimming pool", "area", "Sft", 5, 1, ["rect", 20, 10], 500, 600, false],
    ["ramp", "Ramp", "area", "Sft", "", 0.5, ["rect", 30, 8], 120, 278, false],
    ["mep", "MEP pad", "area", "Sft", "", 0.5, ["rect", 4, 3], 6, 7, false],
    ["counter", "Kitchen counter slab", "area", "Sft", "", 0.25, ["rect", 6, 2], 3, 16, false],
    ["beam", "Beam B1", "linear", "ft", 1.5, 1, ["line", 20], 30, 60, true],
    ["rwall", "Retaining wall", "linear", "ft", 10, 1, ["line", 30, 4, 7], 272, 544, true],
    ["shear", "Shear wall", "linear", "ft", 10, 0.75, ["line", 12, 3, 7], 74.25, 198, true],
    ["parapet", "Parapet", "linear", "ft", 3, 0.5, ["line", 40], 60, 240, true],
    ["drain", "RCC drain", "linear", "ft", 2, 0.5, ["line", 25], 81.25, 200, false],
    ["lintel", "Lintel", "linear", "ft", 0.75, 0.75, ["line", 8], 4.5, 18, true]];
  await T(CASES => { const Z = zdTakeoff, P = Z.P.proj, k = P.scales[Z.S.key].ptPerFt, f = Z.S.fileId;
    CASES.forEach(([id, name, type, unit, h, t, sh], i) => { const cid = "r_" + id, x = 40 + (i % 5) * 150, y = 60 + Math.floor(i / 5) * 160;
      P.conds.push({id: cid, name, type, unit, color: "#2a78d6", sw: 2, h, t, faces: 1, dedMin: 0});
      if (sh[0] === "rect") P.items.push({id: "i_" + id, cond: cid, file: f, page: 1, kind: "shape", nos: 1, pts: [[x, y], [x + sh[1] * k, y], [x + sh[1] * k, y + sh[2] * k], [x, y + sh[2] * k]]});
      else { P.items.push({id: "i_" + id, cond: cid, file: f, page: 1, kind: "shape", nos: 1, pts: [[x, y], [x + sh[1] * k, y]]}); if (sh[2]) P.items.push({id: "o_" + id, cond: cid, file: f, page: 1, kind: "open", nos: 1, pts: [[x, y], [x + sh[2] * k, y]], oh: sh[3]}); } });
    Z.save(); Z.refresh(); }, CASES); await wait(200);
  ok(await T(CASES => CASES.every(([id]) => (zdTakeoff.rccMatch(zdTakeoff.P.proj.conds.find(c => c.id === "r_" + id)) || {}).id === "rcc-" + id), CASES), "each condition is matched to its template by its name (Water tank, Stairs, Shear wall … included)");
  ok(await T(CASES => CASES.every(([id]) => zdTakeoff.rccApply(["r_" + id], "rcc-" + id) === 1), CASES), "each given its template (rccApply)"); await wait(200);
  const W = await T(() => { const Z = zdTakeoff, out = {}; Z.billLines().forEach(l => { const id = l.c.id.replace(/^r_/, ""), o = out[id] = out[id] || {}; if (l.kind === "cond") o.own = {q: l.qty, u: l.unit}; else o[l.a.rcc] = l.qty; }); return out; });
  for (const [id, , , , , , , conc, shut, own] of CASES) {
    const w = W[id] || {}, el = await T(id => zdTakeoff.ASM_BUILTIN.find(t => t.id === "rcc-" + id).el, id), cq = own ? (w.own || {}).q : w.conc;
    ok((own ? w.conc === undefined && /cft/i.test((w.own || {}).u) : near(w.conc, conc)) && near(cq, conc) && near(w.shut, shut) && near(w.steel, cq * OWNER[el], 1e-6) && near(w.steel, conc * OWNER[el], 1e-6),
      `${id}: concrete ${own ? "(its own line) " : ""}${+conc.toFixed(4)} cft, shuttering ${+shut.toFixed(4)} Sft, steel ${+conc.toFixed(4)} × ${OWNER[el]} = ${+(conc * OWNER[el]).toFixed(4)} kg — got ${JSON.stringify(w)}`); }
  ok(near((W.drain.own || {}).q, 25) && (W.drain.own || {}).u === "ft", "the drain's own line went to its length, 25 rft: its own L × H × T (one wall) is not the drain's concrete — the concrete line is");
  ok((await twoCft()).length === 0, "no condition ends up with two equal cft lines — " + JSON.stringify(await twoCft()));
  ok(await T(() => !zdTakeoff.billLines().some(l => String(l.unit).toLowerCase() === "ton")), "no tons line anywhere: one billable steel line per condition");

  console.log("a figure edited in the concrete line reaches the steel");
  await T(() => { const Z = zdTakeoff, P = Z.P.proj; Z.mutate(() => { const s = P.conds.find(c => c.id === "r_stair").asm.find(a => a.rcc === "conc"); s.f = s.f.replace("0.833", "0.9"); const d = P.conds.find(c => c.id === "r_drain").asm.find(a => a.rcc === "conc"); d.f = d.f.replace("1.5", "2"); }, "edit"); }); await wait(150);
  { const st = await T(() => { const Z = zdTakeoff, L = Z.billLines().filter(l => l.c.id === "r_stair" || l.c.id === "r_drain"), g = (id, r) => (L.find(l => l.c.id === id && l.a && l.a.rcc === r) || {}).qty; return {sc: g("r_stair", "conc"), ss: g("r_stair", "steel"), dc: g("r_drain", "conc"), ds: g("r_drain", "steel")}; });
    const sc = 40 * stS(0.9) * 0.5 + 10;
    ok(near(st.sc, sc) && near(st.ss, sc * 3.4) && near(st.dc, 87.5) && near(st.ds, 87.5 * 2.2), `stairs going 0.9: concrete ${+sc.toFixed(4)}, steel × 3.4 = ${+(sc * 3.4).toFixed(4)}; drain width 2: 25 × 0.5 × 7 = 87.5 cft, steel 192.5 kg — got ${JSON.stringify(st)}`); }
  await page.keyboard.press("Control+z"); await wait(200);

  console.log("the Material tab: a reinforced condition is concrete, its concrete the assembly's");
  { const M = await T(CASES => { const Z = zdTakeoff, P = Z.P.proj, out = {}; CASES.forEach(([id]) => { const its = P.items.filter(i => i.cond === "r_" + id), L = Z.matFor(its, "mat"), r = L[0] && L[0].r; out[id] = r ? {err: r.err, kind: r.m.kind, conc: (r.rows.find(x => x[0] === "Concrete") || [])[1], cem: !!r.rows.find(x => x[0] === "Cement")} : null; }); return out; }, CASES);
    const bad = CASES.filter(([id, , , , , , , conc]) => { const m = M[id]; return !m || m.err || m.kind !== "concrete" || !near(m.conc, conc) || !m.cem; }).map(([id]) => id + " " + JSON.stringify(M[id]));
    ok(!bad.length, "every one: Concrete in the Material tab with its cement, sand and crush, its cft = the assembly's concrete (Shear wall, Water tank, Stairs, Swimming pool, Ramp, MEP pad, Parapet too)" + (bad.length ? " — " + bad.join("; ") : "")); }

  console.log("shuttering is not counted twice");
  await T(() => { const Z = zdTakeoff, P = Z.P.proj, k = P.scales[Z.S.key].ptPerFt, f = Z.S.fileId, old = Z.ASM_BUILTIN.find(t => t.id === "slab");
    P.conds.push({id: "r_old", name: "RCC slab old", type: "area", unit: "Sft", color: "#2a78d6", sw: 2, h: "", t: 0.5, faces: 1, dedMin: 0, asm: old.rows.map((r, i) => Object.assign({id: "o" + i}, r))});
    P.items.push({id: "i_old", cond: "r_old", file: f, page: 1, kind: "shape", nos: 1, pts: [[60, 450], [60 + 10 * k, 450], [60 + 10 * k, 450 + 10 * k], [60, 450 + 10 * k]]}); Z.save(); Z.refresh(); }); await wait(150);
  ok(await T(() => { const Z = zdTakeoff, c = Z.P.proj.conds.find(x => x.id === "r_old"), t = Z.ASM_BUILTIN.find(x => x.id === "rcc-slab"); return /no shuttering line: its line “Shuttering to slab soffit” measures it/.test(Z.rccWhy(t, c)) && Z.rccApply(["r_old"], "rcc-slab") === 1 && c.asm.filter(a => /shutter/i.test(a.name)).length === 1 && c.asm.map(a => a.rcc || "").join() === ",,conc,steel"; }),
    "a slab carrying the older “RCC slab — soffit shuttering and plaster”: the RCC template adds concrete and steel only — the offer says its line “Shuttering to slab soffit” measures it");
  await T(() => { const Z = zdTakeoff, P = Z.P.proj, k = P.scales[Z.S.key].ptPerFt, f = Z.S.fileId;
    P.conds.push({id: "r_fw", name: "Formwork — soffit", type: "area", unit: "Sft", color: "#2a78d6", sw: 2, h: "", t: "", faces: 1, dedMin: 5}, {id: "r_sb", name: "RCC slab B", type: "area", unit: "Sft", color: "#2a78d6", sw: 2, h: "", t: 0.5, faces: 1, dedMin: 0});
    P.items.push({id: "i_sb", cond: "r_sb", file: f, page: 1, kind: "shape", nos: 1, pts: [[260, 450], [260 + 10 * k, 450], [260 + 10 * k, 450 + 10 * k], [260, 450 + 10 * k]]}); Z.save(); Z.refresh(); }); await wait(150);
  ok(await T(() => { const Z = zdTakeoff, c = Z.P.proj.conds.find(x => x.id === "r_sb"), t = Z.ASM_BUILTIN.find(x => x.id === "rcc-slab"); return /no shuttering line: the condition “Formwork — soffit” measures it/.test(Z.rccWhy(t, c)) && Z.rccApply(["r_sb"], "rcc-slab") === 1 && c.asm.map(a => a.rcc).join() === "conc,steel"; }),
    "a project with the Structural pack's “Formwork — soffit”: a slab's RCC template leaves its shuttering out, and says why");

  console.log("a condition that already has floor copies: the same lines on each, one row each in the floor columns, no empty block");
  const F3 = await T(() => { const Z = zdTakeoff, P = Z.P.proj, f = Z.S.fileId, pk1 = Z.S.key, pk3 = f + ":3", k = P.scales[pk1].ptPerFt; P.scales[pk3] = JSON.parse(JSON.stringify(P.scales[pk1]));
    P.conds.push({id: "r_fam", name: "RCC slab F", type: "area", unit: "Sft", color: "#2a78d6", sw: 2, h: "", t: 0.5, faces: 1, dedMin: 0});
    const R = (x, y, w, h) => [[x, y], [x + w * k, y], [x + w * k, y + h * k], [x, y + h * k]];
    P.items.push({id: "f1", cond: "r_fam", file: f, page: 3, kind: "shape", nos: 1, pts: R(80, 150, 20, 15)}, {id: "f2", cond: "r_fam", file: f, page: 3, kind: "shape", nos: 1, pts: R(330, 150, 10, 10)}); Z.save();
    Z.floorSetBox(pk3, "Ground floor", [40, 100, 300, 320]); Z.floorSetBox(pk3, "First floor", [310, 100, 560, 320]); Z.refresh(); return pk3; }); await wait(250);
  ok(await T(() => zdTakeoff.P.proj.conds.filter(c => c.src === "r_fam").length === 2 && !zdTakeoff.P.proj.items.some(i => i.cond === "r_fam")), "RCC slab F split into its two floors' own copies (nothing left on the condition itself)");
  await T(() => { document.getElementById("aiLog").innerHTML = ""; zdTakeoff.rccOfferLog(["r_fam"], "rcc-slab"); }); await wait(100);
  ok(/^Add it to 1 condition$/.test(await page.textContent('#aiLog [data-rccadd="rcc-slab"]')), "the offer: “Add it to 1 condition” (the condition, its floor copies with it)");
  await T(() => document.querySelector('#aiLog [data-rccadd="rcc-slab"]').click()); await wait(250);
  ok(/^Added to 1 condition ✓$/.test(await page.textContent('#aiLog [data-rccadd="rcc-slab"]')) && /Added to RCC slab F \(with its floors' 2 own copies\)/.test(await page.textContent("#toast")), "clicked: “Added to 1 condition ✓”; the toast counts the same — RCC slab F, with its floors' 2 own copies");
  ok(await T(() => { const Z = zdTakeoff, P = Z.P.proj, fam = P.conds.filter(c => c.id === "r_fam" || c.src === "r_fam"), ids = fam.map(c => (c.asm || []).map(a => a.id).join()); return fam.length === 3 && ids.every(x => x && x === ids[0]) && fam.every(c => c.asm.map(a => a.rcc).join() === "conc,steel"); }),
    "the condition and both floor copies carry the same lines, with the same ids (concrete and steel — this project's “Formwork — soffit” measures the shuttering)");
  ok(await T(() => { const Z = zdTakeoff, F = Z.billFloorCols(), R = F.rows.filter(r => /^RCC slab F|^RCC slab — /.test(r.name) && r.l.c && (r.l.c.id === "r_fam" || r.l.c.src === "r_fam")), st = R.filter(r => r.unit === "kg"), co = R.filter(r => r.unit === "Cft");
    return st.length === 1 && Math.abs(st[0].tot - 900) < 1e-9 && co.length === 1 && Math.abs(co[0].tot - 200) < 1e-9 && !Z.billLines().some(l => l.c.id === "r_fam"); }),
    "floors as columns: one steel row (300 + 100) × 0.5 × 4.5 = 900 kg, one concrete row 200 Cft; the normal bill has no empty “RCC slab F” block");

  console.log("the Material Excel: 100 columns × 97.5 kg = 9.750 ton exactly");
  await T(() => { const Z = zdTakeoff, P = Z.P.proj, k = P.scales[Z.S.key].ptPerFt, f = Z.S.fileId; P.conds.push({id: "r_c100", name: "RCC column C1", type: "area", unit: "Sft", color: "#2a78d6", sw: 2, h: 10, t: "", faces: 1, dedMin: 0});
    for (let i = 0; i < 100; i++) { const x = 40 + (i % 20) * 20, y = 520 + Math.floor(i / 20) * 14; P.items.push({id: "cc" + i, cond: "r_c100", file: f, page: 1, kind: "shape", nos: 1, pts: [[x, y], [x + k, y], [x + k, y + 1.5 * k], [x, y + 1.5 * k]]}); }
    Z.save(); Z.rccApply(["r_c100"], "rcc-column"); Z.refresh(); }); await wait(250);
  { const X = await T(async () => { const Z = zdTakeoff, wb = await Z.matWorkbook(), ws = wb.getWorksheet("By measurement"), h = ws.getRow(3).values, ck = h.indexOf("Reinforcement steel (kg)"), ct = h.indexOf("Reinforcement steel (ton)");
      let kg = 0, tn = 0, n = 0, fx = 0, tot = null; ws.eachRow((r, i) => { if (i > 3 && r.getCell(4).value === "RCC column C1") { n++; kg += +r.getCell(ck).value; const v = r.getCell(ct).value; tn += v && v.result != null ? v.result : +v; if (v && /\/1000$/.test(v.formula || "")) fx++; } if (/^Total/.test(String(r.getCell(1).value || ""))) tot = r; });
      const by = wb.getWorksheet("By condition"), bh = by.getRow(3).values; let row = null; by.eachRow(r => { if (r.getCell(1).value === "RCC column C1" && /Steel/.test(String(r.getCell(5).value))) row = r; });
      return {n, kg, tn, fx, tk: tot && tot.getCell(ck).value.result, tt: tot && tot.getCell(ct).value.result, ck2: row && row.getCell(bh.indexOf("Reinforcement steel (kg)")).value, ct2: row && row.getCell(bh.indexOf("Reinforcement steel (ton)")).value}; });
    ok(X.n === 100 && near(X.kg, 9750, 1e-9) && near(X.tn, 9.75, 1e-9) && X.fx === 100 && near(X.tt, X.tk / 1000, 1e-9),
      `By measurement: 100 rows of 97.5 kg = 9,750 kg; their tons (each = its kg cell / 1000) = ${X.tn} (9.750, not 9.800); the total row ${X.tk} kg = ${X.tt} ton`);
    ok(near(X.ck2, 9750, 1e-9) && near(X.ct2 && X.ct2.result != null ? X.ct2.result : X.ct2, 9.75, 1e-9), "By condition: RCC column C1 9,750 kg, 9.750 ton"); }

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
