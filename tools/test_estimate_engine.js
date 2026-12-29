#!/usr/bin/env node
/* ZD Estimate & Control's calculations against answers worked out by hand. Plain Node, no browser:   node tools/test_estimate_engine.js */
const E = require("../estimate/engine.js");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? "  ok   " : "  FAIL ") + m); };
const near = (a, b, m, t = 0.005) => ok(typeof a === "number" && Math.abs(a - b) <= t, m + ": " + a + (Math.abs(a - b) <= t ? "" : "  (should be " + b + ")"));
const bad = (f, m) => { let e = ""; try { f(); } catch (x) { e = x.message; } ok(!!e, m + ": " + e); };
const d = E.toDay, iso = E.toISO;

console.log("formulas");
near(E.calc("2+3*4"), 14, "order of working"); near(E.calc("(2+3)*4^2/8"), 10, "brackets and powers"); near(E.calc("-2^2"), -4, "minus after the power");
near(E.calc("10'6\""), 10.5, "10'6\" in feet"); near(E.calc("10'-6 1/2\" * 2"), 21.0833, "10'-6 1/2\" twice", 0.0001); near(E.calc("9\""), 0.75, "9\" in feet"); near(E.calc("1,250.5*2"), 2501, "thousands comma");
near(E.calc("min(3,4)+max(1,2)+round(2.456,2)"), 7.46, "functions"); near(E.calc("200*5%"), 10, "per cent"); near(E.calc("100+20%"), 120, "100 + 20 %"); near(E.calc("100-20%+5"), 85, "100 less 20 %, plus 5"); near(E.calc("100+10*20%"), 102, "a per cent that multiplies is not added to the 100"); near(E.calc("roundup(2.1,0)+rounddown(2.9)+sum(1,2,3)+power(2,3)+sin(30)"), 19.5, "more functions"); near(E.calc("if(A>5,10,20)", {A: 6}), 10, "if"); near(E.calc("gang/PROD", {GANG: 520, PROD: 40}), 13, "names, any case");
bad(() => E.calc("5/0"), "division by zero is refused"); bad(() => E.calc("2+"), "an unfinished formula is refused"); bad(() => E.calc("XX*2", {}), "an unknown name is refused"); bad(() => E.calc("alert(1)"), "nothing but the listed functions runs");

console.log("estimate");
const job = E.newJob("Test"); job.start = "2027-01-04";   // a Monday
job.trades = [{c: "C", n: "Concrete", mk: 10}, {c: "E", n: "Earthwork"}]; job.mk.all = 20;
job.vars = [{k: "PROD", x: "HRS*5"}, {k: "HRS", x: "8"}];   // one variable uses the other, given in the wrong order
job.res = [{id: "r1", code: "MASON", d: "Mason", u: "hr", type: "L", rate: 25}, {id: "r2", code: "LAB", d: "Labourer", u: "hr", type: "L", rate: 20}, {id: "r3", code: "CEM", d: "Cement", u: "bag", type: "M", rate: 1000}, {id: "r4", code: "EXC", d: "Excavator", u: "hr", type: "P", rate: 10, cur: "USD"},
  {id: "g1", code: "GANG", d: "1 mason + 2 labourers, a day", u: "day", type: "L", ws: [{t: "r", res: "MASON", q: "HRS"}, {t: "r", res: "LAB", q: "2*HRS"}]}, {id: "x1", code: "LOOPA", d: "", u: "", type: "L", ws: [{t: "r", res: "LOOPB", q: "1"}]}, {id: "x2", code: "LOOPB", d: "", u: "", type: "L", ws: [{t: "r", res: "LOOPA", q: "1"}]}];
job.fx = [{c: "USD", r: 280}];
job.dims = [{k: "SLAB", d: "Slab", rows: [{n: 2, l: "10'6\"", w: 10, h: "6\""}, {n: 1, l: 4, w: 2, h: 0.5, ded: true}]}];
job.bill = [{id: "h1", k: "h", l: 1, d: "Structure"}, {id: "h2", k: "h", l: 2, d: "Concrete"},
  {id: "i1", k: "i", ref: "1.1", d: "Concrete in slab", u: "cft", qty: "SLAB.V", t: "C", m: "ws", ws: [{t: "v", k: "OUT", q: "40"}, {t: "r", res: "GANG", q: "1/OUT"}, {t: "r", res: "CEM", q: "0.2", w: 5}]},
  {id: "h3", k: "h", l: 2, d: "Earthwork"}, {id: "i2", k: "i", ref: "1.2", d: "Excavation", u: "cft", qty: 1000, t: "E", m: "ws", ws: [{t: "r", res: "EXC", q: "1/PROD"}]},
  {id: "h4", k: "h", l: 1, d: "Other"}, {id: "i3", k: "i", ref: "2.1", d: "Split item", u: "No", qty: 10, t: "E", m: "split", sp: {L: 2, P: 8}, mk: 50}, {id: "i4", k: "i", ref: "2.2", d: "Lump", u: "No", qty: 5, m: "plug", plug: 100},
  {id: "p1", k: "i", ref: "P1", d: "Site staff", u: "month", qty: "2", t: "", m: "plug", plug: 500, ind: true}];
let P = E.price(job);
near(P.V.PROD, 40, "a variable that uses a later one"); near(P.V["SLAB.V"], 101, "dimension sheet: 2 x 10.5 x 10 x 0.5 less 1 x 4 x 2 x 0.5"); near(P.V["SLAB.A"], 202, "its area: 210 less 8");
near(P.res("GANG").rate, 520, "gang for a day: 8 x 25 + 16 x 20"); near(P.res("EXC").rate, 2800, "USD 10 at 280"); ok(/uses itself/.test(P.res("LOOPA").err), "a resource that uses itself is caught: " + P.res("LOOPA").err);
near(P.I.i1.net, 223, "concrete: 520/40 + 0.2 x 1.05 x 1000"); near(P.I.i1.types.L, 13, "of it labour"); near(P.I.i1.types.M, 210, "of it material"); near(P.I.i2.net, 70, "excavation: 2800/40"); near(P.I.i3.net, 10, "split rate 2 + 8");
near(P.I.i1.gross, 245.3, "trade mark-up 10 %"); near(P.I.i2.gross, 84, "general mark-up 20 % where the trade has none"); near(P.I.i3.gross, 15, "the item's own 50 % comes first");
const gd = 245.3 * 101 + 84 * 1000 + 15 * 10 + 120 * 5;
near(P.spread, 1200 / gd, "preliminaries shared: 1,200 over " + gd, 1e-9); near(P.I.i2.sell, E.round(84 * (1 + 1200 / gd), 2), "selling rate with its share"); ok(P.I.p1.sellAmt === 0, "shared preliminaries are not billed again");
near(P.net, 223 * 101 + 70000 + 100 + 500 + 1000, "net total"); near(P.sell, gd + 1200, "tender = marked-up work + preliminaries (to rate rounding)", 6);
near(P.H.h1.net, 223 * 101 + 70000, "heading 1 carries both sections under it"); near(P.H.h2.net, 22523, "section total"); near(P.H.h4.net, 600, "the next heading starts again, and the preliminaries are not under it");
near(P.use.r3.q, 0.21 * 101, "cement needed with waste"); near(P.use.r3.w, 0.01 * 101, "of it waste"); near(P.use.r2.q, 16 / 40 * 101, "labourer hours through the gang"); near(P.types.L + P.types.M + P.types.P + P.types.S + P.types.O, P.net, "types add up to the net");
job.mk.spread = false; P = E.price(job); near(P.sell, gd + 1200, "preliminaries on their own lines: same tender"); near(P.I.p1.sellAmt, 1200, "billed as their own item");
job.mk = {mode: "type", all: 20, type: {L: 10, M: 5}, spread: false, round: 2}; P = E.price(job); near(P.I.i1.gross, 13 * 1.1 + 210 * 1.05, "mark-up by resource type"); near(P.I.i3.gross, 15, "an item's own mark-up still comes first");
job.mk = {mode: "trade", all: 20, type: {}, spread: false, round: 2}; job.bill[4].sell = 90; P = E.price(job); near(P.I.i2.sell, 90, "a fixed selling rate stays"); near(P.I.i2.calc, 84, "with the worked-out one beside it");
const alt = E.price(job, {alt: {rates: {CEM: 1200}, trades: {C: 0}, off: {i3: 1}}}); near(alt.I.i1.sell, 13 + 0.21 * 1200, "alternative: dearer cement, no mark-up on concrete"); near(alt.net, 265 * 101 + 70000 + 500 + 1000, "alternative: an item left out"); near(E.price(job).I.i1.net, 223, "the estimate itself is untouched");
delete job.bill[4].sell; ok(E.price(job).errs.length === 0, "no errors in a clean job"); job.bill[2].ws.push({t: "r", res: "NOPE", q: 1}); ok(E.price(job).errs.some(e => /NOPE/.test(e.m)), "an unknown resource is reported"); job.bill[2].ws.pop();

console.log("quotes");
const adj = E.adjudicate({quotes: [{r: {a: 50, b: 80}}, {f: 0.95, r: {a: 55, b: 70, c: 40}}, {r: {a: 60, b: 90, c: 0}}]}, [{id: "a", qty: 10}, {id: "b", qty: 10}, {id: "c", qty: 10}]);
near(adj.Q[0].total, 1300, "first quote as given"); near(adj.Q[1].total, 1567.5, "second, with 5 % off"); near(adj.Q[0].common, 1300, "items everyone quoted"); near(adj.Q[1].common, 1187.5, "the same items, second"); near(adj.Q[0].high, 1680, "first with its gap filled"); ok(adj.Q[0].gaps === 1 && adj.Q[2].gaps === 0, "blank = not quoted, 0 = included elsewhere"); ok(adj.best === 2, "lowest like for like: the third (1,500)");

console.log("programme");
const C = E.calendar({days: [0, 1, 1, 1, 1, 1, 1], hol: [{d: "2027-01-06"}]});
ok(iso(C.add(d("2027-01-04"), 3)) === "2027-01-08", "3 days from Monday with Wednesday off end on Thursday"); ok(iso(C.sub(d("2027-01-08"), 3)) === "2027-01-04", "and back"); near(C.count(d("2027-01-04"), d("2027-01-11")), 5, "working days in that week");
const pj = E.newJob("P"); pj.start = "2027-01-04"; pj.cals = [{id: "c1", days: [0, 1, 1, 1, 1, 1, 0], hol: []}];
pj.acts = [{id: "S", l: 1, n: "Summary"}, {id: "A", l: 2, n: "A", dur: 5}, {id: "B", l: 2, n: "B", dur: 10, pre: [{id: "A", t: "FS"}]}, {id: "C", l: 2, n: "C", dur: 3, pre: [{id: "A", t: "SS", lag: 2}]}, {id: "D", l: 1, n: "D", dur: 2, pre: [{id: "B", t: "FS"}, {id: "C", t: "FF", lag: 1}]}, {id: "M", l: 1, n: "Done", dur: 0, pre: [{id: "D", t: "FS"}]}];
let S = E.schedule(pj); const N = S.A, at = (id, a, b, m) => ok(iso(N[id].es) === a && iso(E.lastDay(N[id])) === b, m + ": " + iso(N[id].es) + " to " + iso(E.lastDay(N[id])));
at("A", "2027-01-04", "2027-01-08", "A: 5 days"); at("B", "2027-01-11", "2027-01-22", "B after A"); at("C", "2027-01-06", "2027-01-08", "C starts 2 days after A does"); at("D", "2027-01-25", "2027-01-26", "D after B"); at("S", "2027-01-04", "2027-01-22", "the summary spans what is under it");
ok(["A", "B", "D", "M"].every(k => N[k].crit) && !N.C.crit, "critical path A - B - D"); near(N.C.tf, 11, "C's float: 8-Jan to 25-Jan (FF + 1 day)"); near(N.S.dur, 15, "summary: 15 working days");
pj.acts[1].as = "2027-01-04"; pj.acts[1].pc = 40; pj.dataDate = "2027-01-11"; S = E.schedule(pj); ok(iso(E.lastDay(S.A.A)) === "2027-01-13", "A 40 % done on 11-Jan: 3 days left, to 13-Jan"); ok(iso(S.A.B.es) === "2027-01-14", "B moves after it");
pj.acts[1].pre = [{id: "D", t: "FS"}]; ok(E.schedule(pj).loop.length > 0, "a loop of links is reported, not hung"); pj.acts[1].pre = []; delete pj.acts[1].as; delete pj.acts[1].pc; pj.dataDate = "";

console.log("forecast");
const fj = E.newJob("F"); fj.start = "2027-01-01"; fj.cals = [{id: "c1", days: [1, 1, 1, 1, 1, 1, 1], hol: []}]; fj.mk = {mode: "trade", all: 25, type: {}, spread: true, round: 2}; fj.acts = [{id: "A", l: 1, n: "A", dur: 59}, {id: "B", l: 1, n: "B", dur: 31, pre: [{id: "A"}]}];   // Jan + Feb, then March
fj.res = [{id: "r1", code: "LAB", d: "Labour", u: "hr", type: "L", rate: 10}]; fj.bill = [{id: "i1", k: "i", ref: "1", d: "x", qty: 590, m: "ws", ws: [{t: "r", res: "LAB", q: 2}]}, {id: "i2", k: "i", ref: "2", d: "y", qty: 100, m: "split", sp: {S: 40}}, {id: "i3", k: "i", ref: "3", d: "z", qty: 1, m: "plug", plug: 7}];
fj.alloc = [{i: "i1", a: "A", pc: 100}, {i: "i2", a: "A", pc: 50, f: 50, t: 100}, {i: "i2", a: "B", pc: 50}];
P = E.price(fj); let F = E.forecast(fj, P); ok(F.months.map(m => m.n).join() === "Jan-27,Feb-27,Mar-27", "three months"); near(F.item.i1[0], 310, "590 over 59 days: 310 in January"); near(F.item.i1[1], 280, "280 in February"); near(F.res.r1[0], 620, "labour hours in January"); near(F.item.i2[2], 50, "half of item 2 in March");
near(F.item.i2[0] + F.item.i2[1], 50, "the other half over the second half of A"); near(F.sell[0] + F.sell[1] + F.sell[2], P.sell - 8.75, "all the value is placed but item 3"); ok(F.un.length === 1 && F.un[0].o.b.id === "i3", "item 3 is listed as not on the programme");
near(F.item.i2[0], 50 / 30 * 2, "second half of 59 days = 30 days from 30-Jan: 2 of them in January");

console.log("cash flow");
fj.alloc = [{i: "i1", a: "A"}]; fj.bill = fj.bill.slice(0, 1); P = E.price(fj); F = E.forecast(fj, P);   // cost 200 a day, value 250 a day
fj.cf = {adv: 10, advRec: 10, ret: 5, retCap: 0, relDone: 50, dlp: 6, certLag: 30, lag: {L: 0}, subRet: 0, escCost: 0, escVal: 0, tax: 0, interest: 0, disc: 0, open: 0, maxCert: 0};
let K = E.cashflow(fj, F); near(K.value, 14750, "value 59 x 250"); near(K.cost, 11800, "cost 59 x 200"); near(K.certs[0].gross, 7750, "January certificate"); near(K.certs[0].net, 7750 * 0.85, "less 5 % retention and 10 % advance"); ok(iso(K.certs[0].paid) === "2027-03-03", "paid 30 days after the month: " + iso(K.certs[0].paid));
near(K.end, 14750 - 11800, "everything is received in the end: the profit"); near(K.low, 1475 - 11800, "deepest: advance in, all cost out before the first certificate"); near(K.npv, 2950, "NPV with no discount = profit");
const K2 = E.cashflow(fj, F, {disc: 12, interest: 15}); ok(K2.npv < K.npv && K2.interest < 0 && K2.end < K.end, "interest and discounting lower it"); const K3 = E.cashflow(fj, F, {maxCert: 5000}); ok(K3.certs.length === 3 && Math.abs(K3.certs.reduce((t, c) => t + c.gross, 0) - 14750) < 0.01, "certificates limited to 5,000 a month: three, same total");

console.log("valuations");
const vj = E.newJob("V"); vj.mk.all = 25; vj.trades = []; vj.types = fj.types; vj.res = fj.res; vj.bill = [{id: "i1", k: "i", ref: "1", d: "x", qty: 100, m: "ws", ws: [{t: "r", res: "LAB", q: 2}], cc: "10", loc: "GF"}, {id: "i2", k: "i", ref: "V1", d: "extra", qty: 10, m: "split", sp: {S: 40}, vo: "vo1", cc: "20", loc: "GF"}];
vj.vos = [{id: "vo1", no: "VO-01", st: "Approved"}]; Object.assign(vj.cf, {ret: 10, retCap: 5, adv: 10, advRec: 10, tax: 0});
vj.vals = [{id: "v1", no: 1, d: "2027-01-31", q: {i1: {c: 40, p: 30, a: 35}}}, {id: "v2", no: 2, d: "2027-02-28", q: {i1: {c: 80, a: 75}, i2: {c: 5, a: 5}}, mos: [{d: "Steel", q: 10, r: 20, pc: 75}], esc: 100}];
P = E.price(vj); near(P.sell, 3000, "contract: 100 x 25 + 10 x 50"); let v = E.valuation(vj, P, "v1", "c"); near(v.now.work, 1000, "claim 1: 40 x 25"); near(v.now.ret, 100, "10 % retention"); near(v.due, 800, "claim 1 due: 1,000 less 100 less 100 advance");
v = E.valuation(vj, P, "v2", "c"); near(v.now.vo, 250, "variation work"); near(v.now.mos, 150, "75 % of material on site"); near(v.now.gross, 2500, "gross to date: 2,000 + 250 + 150 + 100"); near(v.now.ret, 150, "retention stops at 5 % of the contract"); near(v.pre.net, 600, "less the certified 30 x 25, net"); near(v.due, 2500 - 150 - 225 - 600, "claim 2 due");
let pr = E.progress(vj, P, "v2"); near(pr.rows.i1.left, 25, "left to do on actual quantity"); near(pr.over, 125, "over-claimed: 5 x 25"); near(pr.allow, 75 * 20 + 5 * 40, "allowable cost to date"); near(pr.res.r1.q, 150, "labour hours allowed to date");
{ const all = E.price(vj), at = st => { vj.vos[0].st = st; const p = E.price(vj); return [p, p.sell, p.con, p.pend]; }, v = all.items.filter(o => o.b.vo).reduce((a, o) => a + o.sellAmt, 0); ok(v > 0, "the job has a variation worth " + v);
  let [p, s, c, n] = at("Submitted"); near(s, all.sell, "a submitted variation is in the forecast total"); near(c, all.sell - v, "but not in the contract value"); near(n, v, "and is shown as not approved");
  [p, s, c, n] = at("Rejected"); near(s, all.sell - v, "a rejected variation counts for nothing"); near(n, 0, "nor as not approved"); near(E.valuation(vj, p, "v2", "c").now.vo, 0, "and is not claimed"); ok(E.billChecks(vj, p, "v2").some(x => /rejected/.test(x.m)), "claiming it is questioned"); vj.vos[0].st = "Approved"; }

console.log("subcontractors");
const sub = {id: "s1", ret: 10, adv: 100, advRec: 20, lines: [{id: "l1", i: "i2", q: 10, r: 30}, {id: "l2", q: 100, r: 5}], certs: [{id: "c1", d: "2027-01-31", q: {l1: 4, l2: 20}, adj: [{t: "extra", amt: 50}]}, {id: "c2", d: "2027-02-28", q: {l1: 6}, adj: [{t: "contra", amt: 40}], mos: 60}]};
let sc = E.subcert(vj, sub, "c1"); near(sc.now.work, 220, "4 x 30 + 20 x 5"); near(sc.due, 270 - 27 - 54, "certificate 1: with extra, less retention and advance"); sc = E.subcert(vj, sub, "c2"); near(sc.now.work, 280, "quantities carry on: 6 x 30 + 20 x 5"); near(sc.now.net, 280 + 50 + 60 - 40 - 33 - 66, "to date"); near(sc.due, 251 - 189, "certificate 2 due");
vj.subs = [sub]; const li = E.liability(vj, P, "v2")[0]; near(li.budget, 400, "the estimate's money for it"); { const pp = {I: {[sub.lines[0].i]: {net: 10, types: {L: 3, M: 6, P: 1}}}}, l = sub.lines[0]; near(E.subAllow(pp, {}, l), 10, "all of the rate allowed"); near(E.subAllow(pp, {ty: "L"}, l), 3, "a labour-only subcontract is held against the labour"); near(E.subAllow(pp, {ty: "L,P"}, l), 4, "labour and plant"); } near(li.value, 800, "subcontract value"); near(li.done, 150, "their price for the 5 done");

console.log("cost and allowable");
vj.costs = [{d: "2027-01-20", t: "L", cc: "10", amt: 900}, {d: "2027-02-10", t: "L", cc: "10", amt: 900}, {d: "2027-02-12", t: "S", cc: "20", amt: 160}, {d: "2027-03-12", t: "S", cc: "20", amt: 9999}];
let c = E.control(vj, P, "v2", "type"); const L = c.rows.find(r => r.k === "L"), SS = c.rows.find(r => r.k === "S"); near(L.allow, 1500, "labour allowed"); near(L.cost, 1800, "labour spent"); near(L.var, -300, "overspent"); near(L.eac, 1800 + 500 / (1500 / 1800), "at completion at this pace"); near(SS.cost, 160, "a cost after the valuation date is left out");
c = E.control(vj, P, "v2", "code"); near(c.T.allow, 1700, "by cost code: same allowable"); near(c.T.bac, 2400, "budget at completion");
vj.base = {months: [d("2027-01-01"), d("2027-02-01"), d("2027-03-01")], net: [1000, 1000, 400], sell: [0, 0, 0]}; const ev = E.earned(vj, P).pts; near(ev[0].pv, 1000, "planned by 31-Jan"); near(ev[1].pv, 2000, "planned by 28-Feb"); near(ev[1].spi, 0.85, "SPI 1,700 / 2,000"); near(ev[1].cpi, 1700 / 1960, "CPI 1,700 / 1,960"); near(ev[1].eac, 2400 / (1700 / 1960), "estimate at completion");
ok(E.checks(vj, P, null).some(x => /dated source/.test(x.m)), "a rate with no dated source is listed in the checks");

console.log("the acceptance job");   // one slab from drawing to cost report
{ const a = E.newJob("Slab"); a.start = "2027-01-01"; a.cals = [{id: "c1", days: [1, 1, 1, 1, 1, 1, 1], hol: []}]; a.mk = {mode: "trade", all: 10, type: {}, spread: true, round: 2};
  a.res = [{id: "c", code: "CONC", d: "Concrete supply", u: "cft", type: "M", rate: 500}, {id: "g", code: "GANG", d: "Labour gang", u: "day", type: "L", rate: 24000}, {id: "p", code: "PUMP", d: "Concrete pump", u: "day", type: "P", rate: 12000}];
  a.bill = [{id: "s", k: "i", ref: "1", d: "Slab concrete", u: "cft", qty: 1000, m: "ws", ws: [{t: "v", k: "OUT", q: 400}, {t: "r", res: "CONC", q: 1, w: 2}, {t: "r", res: "GANG", q: "1/OUT"}, {t: "r", res: "PUMP", q: "1/OUT"}], dim: [{d: "Slab", n: 1, l: 50, w: 40, h: 0.5}, {d: "Opening", n: 1, l: 10, w: 8, h: 0.5, ded: true}]}, {id: "x", k: "i", ref: "P", d: "Preliminaries", qty: 1, m: "plug", plug: 40000, mk: 0, ind: true}];
  let p = E.price(a); near(p.I.s.meas, 960, "1 measured: 1,000 less 40"); near(p.I.s.qty, 1000, "  the billed quantity stays 1,000"); near(p.I.s.types.M, 510, "2 material with 2 % waste"); near(p.I.s.types.L, 60, "  labour"); near(p.I.s.types.P, 30, "  plant"); near(p.I.s.net, 600, "  net rate");
  near(p.I.s.gross, 660, "3 marked up"); near(p.I.s.sell, 700, "  selling rate with 40 of preliminaries"); near(p.sell, 700000, "  tender");
  a.acts = [{id: "A", l: 1, n: "A", dur: 31}, {id: "B", l: 1, n: "B", dur: 28, pre: [{id: "A"}]}]; a.alloc = [{i: "s", a: "A", pc: 60}, {i: "s", a: "B", pc: 40, cv: "f"}]; p = E.price(a); let f = E.forecast(a, p); near(f.item.s[0], 600, "4 activity A quantity"); near(f.sell[0], 420000, "  its value"); near(f.sell[1], 280000, "  activity B value"); near(f.sell[0] + f.sell[1], p.sell, "  together the tender");
  a.vals = [{id: "v1", no: 1, d: "2027-01-31", q: {s: {c: 250, p: 250, a: 250}}}, {id: "v2", no: 2, d: "2027-02-28", q: {s: {c: 600, p: 600, a: 640}}}]; a.cf.ret = 5; let v = E.valuation(a, p, "v2", "p"); near(v.now.work - v.pre.work, 245000, "5 this certificate, gross"); near(v.now.ret - v.pre.ret, 12250, "  retention"); near(v.due, 232750, "  payable");
  a.bill[0].fq = 960; a.costs = [{d: "2027-02-20", t: "M", amt: 400000}, {d: "2027-02-20", t: "M", amt: 55555, st: "c"}]; a.base = {months: [E.toDay("2027-01-01"), E.toDay("2027-02-01")], net: [0, 360000], sell: [0, 0]}; const only = Object.assign({}, a, {bill: a.bill.slice(0, 1)}), q = E.price(only), e = E.earned(only, q).pts[1], ct = E.control(only, q, "v2", "type");
  near(e.ev, 384000, "6 earned"); near(e.cv, -16000, "  cost variance"); near(e.cpi, 0.96, "  CPI"); near(e.spi, 1.0667, "  SPI", 0.0001); near(ct.pr.toGo, 192000, "  left to spend at budget rates"); near(e.ac + ct.pr.toGo, 592000, "  at completion at budget rates"); near(e.ac, 400000, "  an order not yet billed is not a cost");
  a.res[0].rate = 550; near(E.price(a).I.s.net, 651, "7 concrete at 550"); a.bill[0].dim[1].l = 20; near(E.price(a).I.s.meas, 920, "8 bigger opening"); near(E.price(a).I.s.qty, 1000, "  billed quantity still 1,000"); a.res[0].rate = 500;
  a.mk.all = 0; const t = E.target(a, 700000); near(t, 10, "the mark-up that gives a tender of 700,000", 0.01); ok(E.target(a, 1) === null, "an impossible target is refused");
  a.vals[1].q.s = {c: 970, p: 980, a: 640}; const bc = E.billChecks(a, E.price(a), "v2").map(x => x.m).join(" | "); ok(/more than the final/.test(bc) && /Certified more/.test(bc) && /Over-claimed by 330/.test(bc), "over-billing is caught: " + bc);
  a.vals[1].q.s = {c: 640, p: 600, a: 640}; a.stock = [{res: "CONC", k: "open", q: 20}, {res: "CONC", k: "in", q: 700, d: "2027-02-01"}, {res: "CONC", k: "tout", q: 10, d: "2027-02-02"}, {res: "CONC", k: "close", q: 40, d: "2027-02-28"}, {res: "CONC", k: "in", q: 999, d: "2027-03-01"}]; const rc = E.reconcile(a, E.price(a), "v2")[0]; near(rc.used, 670, "material used: 20 + 700 - 10 - 40"); near(rc.theo, 640, "should have used, net"); near(rc.waste, 12.8, "waste allowed"); near(rc.excess, 17.2, "excess"); near(rc.value, 8600, "its cost"); }
console.log("bars"); near(E.kgFt(12), 0.2706, "12 mm bar, kg a foot", 0.0001); near(E.kgFt(12), 144 / 532, "near D x D / 532", 0.0005); { const b = E.newJob("B"); b.bars = [{g: "RAFT", mk: "A1", dia: 12, m: 2, run: 20, sp: "6\"", l: "10'6\""}, {g: "COL", mk: "C1", dia: 16, m: 4, n: 8, l: 12}]; const x = E.price(b); near(E.barRow(b.bars[0], {}).n, 41, "20 ft at 6 inches: 41 bars"); near(x.V["BBS.RAFT"], 2 * 41 * 10.5 * E.kgFt(12), "raft steel by its name"); near(x.V["BBS.KG"], x.V["BBS.D12"] + x.V["BBS.D16"], "by diameter adds up"); }

console.log("size");
{ const big = E.newJob("Big"); big.res = job.res.slice(0, 5); big.fx = job.fx; big.vars = job.vars; for (let i = 0; i < 5000; i++) big.bill.push(i % 25 ? {id: "b" + i, k: "i", ref: String(i), d: "Item " + i, qty: i, t: "C", m: "ws", ws: job.bill[2].ws} : {id: "b" + i, k: "h", l: 1, d: "Section"});
  for (let i = 0; i < 300; i++) big.acts.push({id: "a" + i, l: 1, n: "Act " + i, dur: 10, pre: i ? [{id: "a" + (i - 1), t: "SS", lag: 3}] : []}); for (let i = 0; i < 5000; i++) if (i % 25) big.alloc.push({i: "b" + i, a: "a" + (i % 300)});
  let t = Date.now(); const bp = E.price(big), t1 = Date.now() - t; t = Date.now(); const bf = E.forecast(big, bp), t2 = Date.now() - t; ok(t1 < 1500 && t2 < 1500, "5,000 items priced in " + t1 + " ms, spread over 300 activities in " + t2 + " ms"); near(E.sum(bf.net), bp.net, "and nothing is lost on the way", 1); }

console.log("advance on a contract with variations");
{ const j = E.newJob("adv"); j.start = "2026-01-01"; j.stage = "contract"; j.tender = {net: 1000, sell: 1000}; j.vos = [{id: "o", no: "VO-01", st: "Approved"}]; j.mk = {all: 0, mode: "trade", type: {}, spread: false, round: 2}; j.bill = [{id: "a", k: "i", l: 1, d: "Work", u: "No", qty: 10, m: "plug", plug: 100}, {id: "b", k: "i", l: 1, d: "Extra", u: "No", qty: 10, m: "plug", plug: 50, vo: "o"}];
  j.acts = [{id: "A", l: 1, n: "A", dur: 40, pre: []}]; j.alloc = [{i: "a", a: "A", pc: 100}, {i: "b", a: "A", pc: 100}]; Object.assign(j.cf, {adv: 20, advRec: 20, ret: 0, tax: 0, interest: 0}); const p = E.price(j), k = E.cashflow(j, E.forecast(j, p)); near(p.sell0, 1000, "the advance is on the price signed"); near(E.sum(k.certs, x => x.adv), 200, "20 % of 1,000 is given, and taken back in full"); near(k.end, k.profit, "nothing is lost at the end"); }

console.log("milestones");
{ const j = E.newJob("m"); j.start = "2026-08-03"; j.cals = [{id: "c", n: "All days", wd: [1, 1, 1, 1, 1, 1, 1], hol: []}]; j.acts = [{id: "s", l: 1, n: "Start", dur: 0, pre: []}, {id: "a", l: 1, n: "Work", dur: 5, pre: [{id: "s", t: "FS", lag: 0}]}, {id: "z", l: 1, n: "Handed over", dur: 0, pre: [{id: "a", t: "FS", lag: 0}]}, {id: "f", l: 1, n: "Fixed date", dur: 0, pre: [{id: "a", t: "FS", lag: 0}], snet: "2026-08-20"}];
  const S = E.schedule(j), at = k => iso(E.firstDay(S.A[k])) + " " + iso(E.lastDay(S.A[k])); ok(at("s") === "2026-08-03 2026-08-03", "a start milestone is on the first day: " + at("s")); ok(at("a") === "2026-08-03 2026-08-07", "five days of work: " + at("a")); ok(at("z") === "2026-08-07 2026-08-07", "a milestone after it is on its last day, not the next one: " + at("z")); ok(at("f") === "2026-08-20 2026-08-20", "one with a date of its own is on that date: " + at("f")); }

console.log("rounding");
for (const [v, d, w] of [[2, 10, 2], [660, 10, 660], [1.005, 2, 1.01], [2.675, 2, 2.68], [-1.005, 2, -1.01], [0.1 + 0.2, 10, 0.3], [56617178.5, 0, 56617179], [1e9 + 0.125, 2, 1000000000.13], [-0.0001, 2, 0]]) ok(E.round(v, d) === w, "round " + v + " to " + d + " places is exactly " + w);

console.log("\n" + pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
