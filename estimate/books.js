/* ZD Estimate & Control: more calculations, kept apart from the engine they add to: levelling resources, feasibility, jobs together,
   buying and stores, plant, wages, and the job's accounts. No screen code: plain Node tests it (tools/test_estimate_engine.js). */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('./engine.js')); else make(root.ZE); })(typeof self !== 'undefined' ? self : this, function (E) {
'use strict';
var num = E.num, has = E.has, sum = E.sum, byId = E.byId, toDay = E.toDay, toISO = E.toISO, round = E.round, monthStart = E.monthStart, nextMonth = E.nextMonth;

/* ---------- levelling ---------- */
/* What each activity needs of each simple resource, on each of its own working days: {activity: {resource: [quantity, ...]}} */
function demand(job, P) {
  var S = P.sch, out = {};
  (job.alloc || []).forEach(function (l) {
    var n = S.A[l.a], o = P.I[l.i]; if (!n || n.sum || n.es == null || !o || o.off) return; var N = Math.max(1, n.dur), a = Math.min(N - 1, Math.floor(N * num(l.f) / 100)), b = Math.max(a + 1, Math.ceil(N * (has(l.t) ? num(l.t) : 100) / 100)), Q = o.qty * (has(l.pc) ? num(l.pc) : 100) / 100; b = Math.min(N, b);
    var cum = function (z) { return l.cv === 'f' ? 1 - (1 - z) * (1 - z) : l.cv === 'b' ? z * z : l.cv === 's' ? z * z * (3 - 2 * z) : z; }, A = out[l.a] || (out[l.a] = {});
    for (var id in o.parts) { var L = A[id] || (A[id] = []); for (var j = a; j < b; j++) L[j] = (L[j] || 0) + Q * o.parts[id].q * (cum((j - a + 1) / (b - a)) - cum((j - a) / (b - a))); }
  });
  return out;
}
function workDays(n, es, from) { var d = [], N = Math.max(1, n.dur); if (from) N = Math.max(0, Math.min(N, num(n.rem))); for (var x = es, k = 0; d.length < N && k < 20000; x++, k++) if (n.cal.on(x) || !n.dur) d.push(x); return d; }
/* Each day's need of each resource over the whole programme, as the activities now stand. */
function daily(job, P, dem, S) {
  S = S || P.sch; dem = dem || demand(job, P); var use = {}; for (var a in dem) { var n = S.A[a]; if (!n || n.es == null) continue; var d = workDays(n, n.es); for (var r in dem[a]) { var U = use[r] || (use[r] = {}); d.forEach(function (x, j) { if (dem[a][r][j]) U[x] = (U[x] || 0) + dem[a][r][j]; }); } } return use;
}
var peak = function (U) { var m = 0; for (var d in U || {}) if (U[d] > m) m = U[d]; return m; };
/* Move activities that have not started so that no day needs more of a resource than lim {resource id: most in a day}. The one with the
   earliest latest-start goes first. hold: only inside its float, so that the end does not move. The job is not changed: -> the new dates. */
function level(job, P, lim, hold) {
  var J = Object.assign({}, job, {acts: job.acts.map(function (a) { var c = Object.assign({}, a); delete c.lev; return c; })}), by = byId(J.acts), S0 = E.schedule(J), S = S0, P0 = Object.assign({}, P, {sch: S0}), dem = demand(J, P0), use = {}, out = {lev: {}, moved: 0, stuck: [], from: S0.finish, res: {}}, was = daily(J, P0, dem, S0), ix = {};
  if (S0.loop.length) throw new Error('Links go round in a loop: put that right first'); J.acts.forEach(function (a, i) { ix[a.id] = i; });
  var put = function (id, days) { for (var r in dem[id] || {}) { var U = use[r] || (use[r] = {}); days.forEach(function (x, j) { U[x] = (U[x] || 0) + (dem[id][r][j] || 0); }); } };
  var placed = {}, left = J.acts.filter(function (a) { var n = S0.A[a.id]; if (n.sum) return false; if (n.state === 'todo') return true; placed[a.id] = 1; put(a.id, workDays(n, n.es)); return false; }).map(function (a) { return a.id; });
  while (left.length) {
    var free = left.filter(function (id) { return S.A[id].pre.every(function (k) { return placed[k.f]; }); }).sort(function (a, b) { return S0.A[a].ls - S0.A[b].ls || S0.A[a].tf - S0.A[b].tf || ix[a] - ix[b]; }), id = free[0] || left[0], n = S.A[id], d = dem[id] || {}, L = Object.keys(d).filter(function (r) { return num(lim[r]) > 0; }), es = n.es, days = workDays(n, es);
    var alone = L.filter(function (r) { return Math.max.apply(null, d[r].map(function (v) { return v || 0; })) > num(lim[r]) + 1e-6; });
    if (alone.length) out.stuck.push({id: id, n: by[id].n, r: alone[0], need: Math.max.apply(null, d[alone[0]].map(function (v) { return v || 0; }))});
    else if (L.length) { var fits = function (D) { return L.every(function (r) { return D.every(function (x, j) { return !d[r][j] || ((use[r] || {})[x] || 0) + d[r][j] <= num(lim[r]) + 1e-6; }); }); }, last = hold ? S0.A[id].ls : es + 3000, x = es, ok = true; while (!(ok = fits(days)) && x < last) { x = n.cal.next(x + 1); if (hold && x > last) break; days = workDays(n, x); }
      if (!ok) { out.stuck.push({id: id, n: by[id].n, r: null}); days = workDays(n, es); } else if (x > es) { by[id].lev = out.lev[id] = toISO(x); out.moved++; S = E.schedule(J); } }
    put(id, days); placed[id] = 1; left.splice(left.indexOf(id), 1);
  }
  out.to = S.finish; for (var r in was) out.res[r] = {was: peak(was[r]), now: peak(use[r])}; return out;
}

/* ---------- feasibility: a building to be sold ---------- */
/* p: {start, land: [{d, amt}], units: [{n, no, area, rate, from, over}] (sold evenly over some months, the first month is 1), plan: {book, inst, poss} (per cent at booking, months of
   instalments, per cent at possession), done: months until possession, soft: [{n, pc, of: c construction | s sales, amt, when: c | s | e (evenly, from .. to)}], cont: contingency %, fin: interest on
   what is borrowed % a year, disc: discount % a year}. build: [{s: month, v}] the construction cost by month. k: {price, cost, late} to try other figures; late: the units are sold so many months later, the building is not. */
function feas(p, build, k) {
  k = k || {}; var kp = has(k.price) ? 1 + num(k.price) / 100 : 1, kc = has(k.cost) ? 1 + num(k.cost) / 100 : 1, late = Math.round(num(k.late)), M0 = monthStart(toDay(p.start) || 0), ix = function (s) { var a = new Date(M0 * 864e5), b = new Date(s * 864e5); return Math.max(0, (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth()); };
  var R = {land: [], build: [], soft: [], in: []}, add = function (w, i, v) { if (v) R[w][Math.max(0, i)] = (R[w][Math.max(0, i)] || 0) + v; }, cons = 0, rev = 0, area = 0, plan = p.plan || {}, book = num(plan.book) / 100, poss = num(plan.poss) / 100, ins = Math.max(0, 1 - book - poss), nI = Math.round(num(plan.inst)), poM = Math.max(0, Math.round(num(p.done)) - 1);
  (p.land || []).forEach(function (l) { var d = toDay(l.d); add('land', d == null ? 0 : ix(d), num(l.amt)); });
  build.forEach(function (b) { var v = num(b.v) * kc * (1 + num(p.cont) / 100); cons += v; add('build', ix(b.s), v); });
  (p.units || []).forEach(function (u) { var one = num(u.area) * num(u.rate) * kp, N = num(u.no), n = Math.max(1, Math.round(num(u.over))), f = Math.max(0, Math.round(num(u.from) || 1) - 1); rev += one * N; area += num(u.area) * N;
    for (var i = 0; i < n; i++) { var v = one * N / n, m = f + i + late; add('in', m, v * book); if (nI) for (var j = 1; j <= nI; j++) add('in', m + j, v * ins / nI); add('in', Math.max(m, poM), v * poss + (nI ? 0 : v * ins)); } });
  var soft = [], spread = function (v, w, tot) { if (tot) for (var i = 0; i < R[w].length; i++) if (R[w][i]) add('soft', i, v * R[w][i] / tot); };
  (p.soft || []).forEach(function (s) { var v = has(s.amt) ? num(s.amt) : (s.of === 's' ? rev : cons) * num(s.pc) / 100; if (!v) return; soft.push({n: s.n, v: v}); if (s.when === 's' && rev) spread(v, 'in', rev); else if (s.when === 'e' || !cons) { var a = Math.max(0, Math.round(num(s.from) || 1) - 1), b = Math.max(a, Math.round(num(s.to) || a + 1) - 1); for (var i = a; i <= b; i++) add('soft', i, v / (b - a + 1)); } else spread(v, 'build', cons); });
  var N = Math.max(R.land.length, R.build.length, R.soft.length, R.in.length), bal = 0, low = 0, lowM = 0, int = 0, npv = 0, back = null, L = [], net = [];
  for (var i = 0; i < N; i++) { var a = R.land[i] || 0, b = R.build[i] || 0, c = R.soft[i] || 0, g = R.in[i] || 0, x = g - a - b - c, it = bal < 0 ? bal * num(p.fin) / 1200 : 0; bal += x + it; int += it; net.push(x); npv += x / Math.pow(1 + num(p.disc) / 100, i / 12); if (bal < low) { low = bal; lowM = i; } if (bal < -0.5) back = null; else if (back == null) back = i; L.push({s: nextMonth(M0, i), n: E.monthName(nextMonth(M0, i)), in: g, land: a, build: b, soft: c, int: it, bal: bal}); }
  var land = sum(p.land || [], function (l) { return num(l.amt); }), sf = sum(soft, function (s) { return s.v; }), cost = land + cons + sf - int, r = irr(net);
  return {months: L, rev: rev, area: area, land: land, build: cons, soft: soft, softT: sf, int: -int, cost: cost, profit: rev - cost, onCost: cost ? (rev - cost) / cost * 100 : null, onRev: rev ? (rev - cost) / rev * 100 : null, peak: -low, peakM: lowM, npv: npv, irr: r == null ? null : (Math.pow(1 + r, 12) - 1) * 100, back: back};
}
/* The monthly rate at which the flows are worth nothing today; null when there is none (no money out first, or none back). */
function irr(f) {
  var at = function (r) { var t = 0; for (var i = f.length - 1; i >= 0; i--) t = t / (1 + r) + f[i]; return t; }; if (!f.some(function (v) { return v > 0; }) || !f.some(function (v) { return v < 0; })) return null;
  var lo = -0.9, hi = 1, a = at(lo), b = at(hi); if (a * b > 0) return null; for (var i = 0; i < 200; i++) { var m = (lo + hi) / 2, v = at(m); if (v * a > 0) { lo = m; a = v; } else hi = m; } return (lo + hi) / 2;
}

/* ---------- several jobs together ---------- */
/* L: [{n, K: its cash flow, F: its forecast, late: months to move it, pc: chance of getting it}]. o: {open, over: office cost each month}. */
function together(L, o) {
  var M = {}, at = function (s) { return M[s] || (M[s] = {s: s, n: E.monthName(s), in: 0, out: 0, sell: 0, net: 0, by: []}); };
  L.forEach(function (j, i) { var w = has(j.pc) ? num(j.pc) / 100 : 1, sh = Math.round(num(j.late)); (j.K ? j.K.months : []).forEach(function (m) { var x = at(nextMonth(m.s, sh)); x.in += m.in * w; x.out += (m.out - m.int) * w; x.by[i] = (x.by[i] || 0) + (m.in - m.out + m.int) * w; }); (j.F ? j.F.months : []).forEach(function (m, k) { var x = at(nextMonth(m.s, sh)); x.sell += j.F.sell[k] * w; x.net += j.F.net[k] * w; }); });
  var S = Object.keys(M).map(Number).sort(function (a, b) { return a - b; }), out = [], bal = num(o && o.open), low = bal, lowS = S[0]; if (!S.length) return {months: [], low: bal, end: bal};
  for (var s = S[0]; s <= S[S.length - 1]; s = nextMonth(s)) { var x = at(s); x.over = num(o && o.over); bal += x.in - x.out - x.over; x.bal = bal; if (bal < low) { low = bal; lowS = s; } out.push(x); }
  return {months: out, low: low, lowAt: lowS, end: bal, sell: sum(out, function (x) { return x.sell; }), net: sum(out, function (x) { return x.net; }), over: num(o && o.over) * out.length};
}

/* ---------- buying and stores ---------- */
/* What is still to buy, and how each order stands. An order: {no, d, sup, st: Draft | Sent | Closed | Cancelled, lines: [{id, res, d, u, q, r}]}. A receipt is a stock movement
   of kind 'in' with ord and ol (the order and its line); a bill is a cost with ord. */
function buying(job, P, F) {
  var got = {}, gotL = {}, ord = {}, R = {}; (job.stock || []).forEach(function (s) { if (s.k !== 'in' && s.k) return; if (s.ol) gotL[s.ol] = (gotL[s.ol] || 0) + num(s.q); if (s.res) got[s.res] = (got[s.res] || 0) + num(s.q); });
  var orders = (job.orders || []).map(function (o) { var x = {o: o, value: 0, got: 0, over: false, billed: sum(job.costs || [], function (c) { return c.ord === o.id && c.st !== 'c' ? num(c.amt) : 0; })}, off = o.st === 'Cancelled'; (o.lines || []).forEach(function (l) { var g = gotL[l.id] || 0; x.value += off ? g * num(l.r) : num(l.q) * num(l.r); x.got += g * num(l.r); if (g > num(l.q) + 1e-6) x.over = true; if (l.res) ord[l.res] = (ord[l.res] || 0) + (off || o.st === 'Closed' ? g : num(l.q)); }); x.open = Math.max(0, (o.st === 'Closed' ? x.got : x.value) - x.billed); x.late = o.due && x.got < x.value - 0.5 && !off && o.st !== 'Closed' ? toDay(o.due) : null; return x; });
  var fromO = {}; (job.stock || []).forEach(function (s) { if ((s.k === 'in' || !s.k) && s.ol && s.res) fromO[s.res] = (fromO[s.res] || 0) + num(s.q); });
  P.items.forEach(function (o) { for (var id in o.parts) R[id] = (R[id] || 0) + o.parts[id].q * o.fin; });
  var need = (job.res || []).filter(function (r) { return !r.ws && r.code && ((r.type === 'M' && R[r.id]) || ord[r.code]); }).map(function (r) { var n = R[r.id] || 0, a = ord[r.code] || 0, g = got[r.code] || 0, spot = g - (fromO[r.code] || 0), m = F && F.res[r.id] || [], i = 0, cum = 0; while (i < m.length && (cum += m[i]) <= g + 1e-6) i++;   // the first month whose need is not yet in the store
    return {r: r, need: n, ordered: a, got: g, left: Math.max(0, n - a - spot), first: F && i < m.length ? F.months[i].s : null, rate: P.res(r.code).rate}; });
  return {need: need, orders: orders, gotL: gotL, open: sum(orders, function (x) { return x.open; })};
}
/* Each material in the store: by the book, by the last count, and what it is worth at the average price paid. */
function store(job, P, upTo) {
  var D = toDay(upTo), S = {}, L = (job.stock || []).filter(function (s) { var d = toDay(s.d); return s.res && !(D != null && d != null && d > D); }), sg = {open: 1, in: 1, tin: 1, tout: -1, ret: -1, iss: -1};
  L.forEach(function (s) { var o = S[s.res] || (S[s.res] = {in: 0, out: 0, iss: 0, book: 0, cd: null, count: null, q: 0, v: 0}), d = toDay(s.d), k = s.k || 'in', q = num(s.q); if (k === 'close') { if (o.count == null || d == null || d >= o.cd) { o.count = q; o.cd = d; } return; } o.book += sg[k] * q; if (k === 'iss') o.iss += q; else if (sg[k] > 0) o.in += q; else o.out += q; if (k === 'in' && has(s.r)) { o.q += q; o.v += q * num(s.r); } });
  return (job.res || []).filter(function (r) { return r.code && S[r.code]; }).map(function (r) { var o = S[r.code], then = 0, after = 0; if (o.count != null) L.forEach(function (s) { if (s.res !== r.code || s.k === 'close') return; var d = toDay(s.d), v = sg[s.k || 'in'] * num(s.q); if (d != null && o.cd != null && d > o.cd) after += v; else then += v; });
    o.r = r; o.now = o.count != null ? o.count + after : o.book; o.diff = o.count != null ? o.count - then : null; o.rate = o.q ? o.v / o.q : P.res(r.code).rate; o.value = o.now * o.rate; o.low = has(r.min) && o.now < num(r.min) - 1e-9; return o; });
}

/* ---------- plant ---------- */
/* A machine: {n, own: hire | own, u: day | hour, r, fu: litres for one unit worked, fr: price of a litre, res: the resource that pays for it}. A log line: {d, p, w worked, i idle, b broken down, f litres}. Idle time is paid for, a breakdown is not. */
function plant(job, P, from, to, done) {
  var a = toDay(from), b = toDay(to); return (job.plant || []).map(function (p) { var o = {p: p, w: 0, i: 0, b: 0, f: 0, n: 0}; (job.plog || []).forEach(function (l) { var d = toDay(l.d); if (l.p !== p.id || (a != null && (d == null || d < a)) || (b != null && d != null && d > b)) return; o.n++; o.w += num(l.w); o.i += num(l.i); o.b += num(l.b); o.f += has(l.f) ? num(l.f) : num(l.w) * num(p.fu); });
    o.hire = (o.w + o.i) * num(p.r); o.fuel = o.f * num(p.fr); o.cost = o.hire + o.fuel; var t = o.w + o.i + o.b; o.use = t ? o.w / t * 100 : null; var r = p.res && (job.res || []).filter(function (x) { return x.code === p.res; })[0], u = r && done && done.res[r.id]; o.allowQ = u ? u.q : null; o.allow = u ? u.c : null; o.unit = r ? r.u : ''; return o; });
}

/* ---------- wages ---------- */
/* A person: {n, sk, r: a day, ot: one hour of overtime (empty: an eighth of a day), res}. A month's line of the roll: {m: '2027-01', man, d: {1: 1, 2: 0.5}, ot: hours, add, adv, ded}. */
function wages(job, m) {
  var by = byId(job.men), T = {days: 0, gross: 0, otv: 0, add: 0, adv: 0, ded: 0, net: 0}, day = {}, sk = {}; var rows = (job.roll || []).filter(function (x) { return !m || x.m === m; }).map(function (x) { var p = by[x.man] || {n: 'No longer in the list'}, o = {x: x, p: p, days: 0}; for (var d in x.d || {}) { o.days += num(x.d[d]); day[d] = (day[d] || 0) + num(x.d[d]); }
    o.gross = o.days * num(p.r); o.otv = num(x.ot) * (has(p.ot) ? num(p.ot) : num(p.r) / 8); o.add = num(x.add); o.adv = num(x.adv); o.ded = num(x.ded); o.net = o.gross + o.otv + o.add - o.adv - o.ded; o.cost = o.gross + o.otv + o.add - o.ded; for (var k in T) T[k] += o[k]; var s = sk[p.res || ''] || (sk[p.res || ''] = {days: 0, cost: 0}); s.days += o.days; s.cost += o.cost; return o; });
  T.cost = T.gross + T.otv + T.add - T.ded; return {rows: rows, T: T, day: day, skill: sk};
}

/* ---------- the job's accounts ---------- */
var KINDS = [['sup', 'Paid to a supplier or subcontractor'], ['cli', 'Received from the client, certificate'], ['adv', 'Received from the client, advance'], ['cret', 'Received from the client, retention'], ['sret', 'Paid to a subcontractor, retention'], ['cap', 'Money put in'], ['out', 'Money taken out']];
/* Every entry has two sides. They come by themselves from the certified valuations, the costs and the payments; nothing is typed twice. */
function books(job, P, upTo) {
  var D = toDay(upTo), J = [], early = function (d) { return D == null || d == null || d <= D; }, post = function (d, ref, who, t, L) { L = L.filter(function (l) { return Math.abs(l[1]) > 0.004; }).map(function (l) { return {a: l[0], v: l[1], who: l[2] || ''}; }); if (L.length) J.push({d: d, ref: ref || '', who: who || '', t: t, L: L}); };
  var SUP = 'Suppliers and subcontractors', CLI = 'Client: certificates', BANK = 'Bank and cash', RET = 'Client: retention', ADV = 'Client: advance', SRET = 'Retention held from subcontractors', tn = {}; job.types.forEach(function (t) { tn[t.c] = t.n; });   // v: more than nought is a debit
  var pre = null; (job.vals || []).forEach(function (v) { if (!Object.keys(E.latest(job, 'p', v.id)).length || !early(toDay(v.d))) return; var x = E.valuation(job, P, v.id, 'p').now, z = pre || {gross: 0, ret: 0, adv: 0, tax: 0, oth: 0, net: 0}, k = function (n) { return x[n] - z[n]; }; pre = x; post(toDay(v.d), 'Certificate ' + v.no, job.client || 'Client', 'Work certified', [[CLI, k('net')], [RET, k('ret')], [ADV, k('adv')], ['Tax withheld by the client', k('tax')], ['Other deductions by the client', k('oth')], ['Work certified', -k('gross')]]); });
  var sup = {}, S = function (n) { var k = String(n || '').trim().toLowerCase(); return sup[k] || (sup[k] = {who: String(n || '').trim() || 'No name given', bills: [], billed: 0, paid: 0, ret: 0}); };
  (job.costs || []).forEach(function (c) { var d = toDay(c.d), v = num(c.amt), r = num(c.ret); if (c.st === 'c' || !v || !early(d)) return; post(d, c.ref, c.who, c.n || 'Bill', [['Cost: ' + (tn[c.t] || 'Other'), v], [SRET, -r, c.who], [SUP, r - v, c.who]]); var s = S(c.who); s.billed += v - r; s.ret += r; s.bills.push({v: v - r, due: c.due ? toDay(c.due) : d == null ? null : d + Math.round(num((job.cf.lag || {})[c.t]))}); });
  var cash = [], got = {cli: 0, adv: 0, cret: 0}, KN = {}; KINDS.forEach(function (k) { KN[k[0]] = k[1]; });
  (job.pays || []).slice().map(function (p, i) { return [p, i]; }).sort(function (a, b) { return (toDay(a[0].d) || 0) - (toDay(b[0].d) || 0) || a[1] - b[1]; }).forEach(function (q) { var p = q[0], d = toDay(p.d), v = num(p.amt), k = p.k || 'sup'; if (!v || !early(d)) return; var into = k === 'cli' || k === 'adv' || k === 'cret' || k === 'cap', A = {sup: SUP, cli: CLI, adv: ADV, cret: RET, sret: SRET, cap: 'Money put in', out: 'Money put in'}[k]; post(d, p.ref, p.who, KN[k] + (p.n ? ': ' + p.n : ''), [[BANK, into ? v : -v], [A, into ? -v : v, p.who]]); if (k === 'sup') S(p.who).paid += v; if (k === 'sret') S(p.who).ret -= v; if (got[k] != null) got[k] += v; cash.push({p: p, in: into ? v : 0, out: into ? 0 : v}); });
  var bal = 0; cash.forEach(function (c) { c.bal = bal += c.in - c.out; }); var now = D != null ? D : Math.floor(Date.now() / 864e5);
  var L = Object.keys(sup).map(function (k) { var s = sup[k], pay = s.paid; s.owed = s.billed - s.paid; s.due = 0; s.age = [0, 0, 0, 0]; s.bills.sort(function (a, b) { return (a.due == null ? -1e9 : a.due) - (b.due == null ? -1e9 : b.due); }).forEach(function (b) { var u = Math.min(pay, b.v); if (b.v > 0) pay -= u; else u = 0; var o = b.v - u; if (!o) return; var late = b.due == null ? 0 : now - b.due; if (late > 0) { s.due += o; s.age[late <= 30 ? 1 : late <= 60 ? 2 : 3] += o; } else s.age[0] += o; }); return s; }).sort(function (a, b) { return b.owed - a.owed; });   // payments go to the oldest bills first
  var tb = {}; J.forEach(function (j) { j.L.forEach(function (l) { tb[l.a] = (tb[l.a] || 0) + l.v; }); }); var ord = [BANK, CLI, RET, 'Tax withheld by the client', 'Other deductions by the client'], rank = function (a) { var i = ord.indexOf(a); return i >= 0 ? i : /^Cost/.test(a) ? 10 : a === SUP ? 20 : a === SRET ? 21 : a === ADV ? 22 : a === 'Money put in' ? 23 : 24; };
  var TB = Object.keys(tb).filter(function (a) { return Math.abs(tb[a]) > 0.004; }).sort(function (a, b) { return rank(a) - rank(b) || (a < b ? -1 : 1); }).map(function (a) { return {a: a, dr: Math.max(0, tb[a]), cr: Math.max(0, -tb[a])}; });
  J.sort(function (a, b) { return (a.d == null ? -1e9 : a.d) - (b.d == null ? -1e9 : b.d); });
  return {J: J, tb: TB, dr: sum(TB, function (t) { return t.dr; }), cr: sum(TB, function (t) { return t.cr; }), sup: L, owed: sum(L, function (s) { return s.owed; }), due: sum(L, function (s) { return s.due; }), cash: cash, bank: bal, cli: {cert: pre ? pre.net : 0, got: got.cli, owed: (pre ? pre.net : 0) - got.cli, ret: (pre ? pre.ret : 0) - got.cret, adv: got.adv - (pre ? pre.adv : 0)}};
}

var out = {demand: demand, daily: daily, level: level, peak: peak, feas: feas, irr: irr, together: together, buying: buying, store: store, plant: plant, wages: wages, books: books, KINDS: KINDS}; for (var k in out) E[k] = out[k]; return E;
});
