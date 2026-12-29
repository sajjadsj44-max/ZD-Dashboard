/* ZD Estimate & Control: the calculation engine. No screen code here, so plain Node can test it (tools/test_estimate_engine.js).

   A job is one plain object (see newJob). Everything shown on a screen is worked out from it by these functions:
     price(job)       resource rates, worksheets, mark-up, preliminaries, selling rates, totals
     schedule(job)    critical path: early / late dates, float, progress from the data date
     forecast(job)    the bill spread over the programme, month by month
     cashflow(job)    payments in and out, bank balance, NPV
     valuation(job)   the client's certificate for one valuation
     subcert(job)     a subcontractor's certificate
     control(job)     allowable against cost, earned value
   Dates are 'YYYY-MM-DD' in the job and whole day numbers (days since 1-Jan-1970) inside. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.ZE = make(); })(typeof self !== 'undefined' ? self : this, function () {
'use strict';

/* ---------- small things ---------- */
var num = function (v) { if (typeof v === 'number') return isFinite(v) ? v : 0; if (v == null || v === '') return 0; var n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
var has = function (v) { return v !== null && v !== undefined && v !== ''; };
var seq = 0, uid = function (p) { seq++; return (p || 'x') + Date.now().toString(36) + seq.toString(36) + Math.floor(Math.random() * 1296).toString(36); };
var round = function (v, d) { var f = Math.pow(10, d == null ? 2 : d), r = Math.abs(v) * f; return (v < 0 ? -1 : 1) * Math.round(r + Math.min(r * 1e-12, 1e-3)) / f || 0; };   // halves away from nought; the nudge (1.005 is held as 1.00499...) grows with the figure and is never part of the answer
var sum = function (a, f) { var t = 0; for (var i = 0; i < a.length; i++) t += f ? f(a[i], i) : a[i]; return t; };
var byId = function (a) { var m = {}; (a || []).forEach(function (x) { m[x.id] = x; }); return m; };

/* ---------- dates ---------- */
var DAY = 86400000;
var toDay = function (s) { if (!s) return null; if (typeof s === 'number') return s; var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY) : null; };
var toISO = function (d) { return d == null ? '' : new Date(d * DAY).toISOString().slice(0, 10); };
var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var fmtDate = function (d) { if (!has(d)) return ''; var x = new Date(toDay(d) * DAY); return ('0' + x.getUTCDate()).slice(-2) + '-' + MON[x.getUTCMonth()] + '-' + x.getUTCFullYear(); };
var monthStart = function (d) { var x = new Date(d * DAY); return Math.round(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1) / DAY); };
var nextMonth = function (d, n) { var x = new Date(d * DAY); return Math.round(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + (n == null ? 1 : n), 1) / DAY); };
var monthName = function (d) { var x = new Date(d * DAY); return MON[x.getUTCMonth()] + '-' + String(x.getUTCFullYear()).slice(2); };

/* ---------- formulas: a small safe reader (no eval) ----------
   + - * / ^ ( ), names, functions (angles in degrees), feet-inches: 10'6" = 10.5, and per cent: 100 * 20% = 20 but 100 + 20% = 120 */
var FN = {min: Math.min, max: Math.max, abs: Math.abs, sqrt: Math.sqrt, round: function (v, d) { return round(v, d || 0); }, ceil: Math.ceil, floor: Math.floor, roundup: function (v, d) { var f = Math.pow(10, d || 0); return (v < 0 ? -1 : 1) * Math.ceil(Math.abs(v) * f - 1e-9) / f; }, rounddown: function (v, d) { var f = Math.pow(10, d || 0); return (v < 0 ? -1 : 1) * Math.floor(Math.abs(v) * f + 1e-9) / f; },
  sum: function () { return sum([].slice.call(arguments)); }, power: Math.pow, sin: function (a) { return Math.sin(a * Math.PI / 180); }, cos: function (a) { return Math.cos(a * Math.PI / 180); }, tan: function (a) { return Math.tan(a * Math.PI / 180); }, pi: function () { return Math.PI; },
  'if': function (c, a, b) { return c ? a : b; }};
function calc(src, vars) {
  if (typeof src === 'number') return src;
  var s = String(src == null ? '' : src).replace(/^\s*=/, '').replace(/[×]/g, '*').replace(/[÷]/g, '/').replace(/[’′]/g, "'").replace(/[”″]/g, '"'), i = 0, inFn = 0, pct = false;
  if (!s.trim()) return 0;
  function ws() { while (i < s.length && /\s/.test(s[i])) i++; }
  function fail(m) { throw new Error(m + ' in "' + s.trim() + '"'); }
  function cmp() { var a = add(); ws(); var m = /^(<=|>=|<>|<|>|=)/.exec(s.slice(i)); if (!m) return a; i += m[0].length; var b = add();
    return ({'<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b, '=': a === b, '<>': a !== b})[m[0]] ? 1 : 0; }
  function add() { var a = mul(); for (;;) { ws(); if (s[i] !== '+' && s[i] !== '-') return a; var g = s[i++] === '+' ? 1 : -1, b = mul(); a += g * (pct ? a * b : b); pct = false; } }
  function mul() { var a = una(); for (;;) { ws(); if (s[i] === '*' || s[i] === '/') pct = false; else return a; if (s[i] === '*') { i++; a *= una(); pct = false; } else if (s[i] === '/') { i++; var b = una(); if (b === 0) fail('Division by zero'); a /= b; pct = false; } } }
  function una() { ws(); if (s[i] === '-') { i++; return -una(); } if (s[i] === '+') { i++; return una(); } return pow(); }
  function pow() { var a = post(); ws(); if (s[i] === '^') { i++; return Math.pow(a, una()); } return a; }
  function post() { var a = atom(); ws(); pct = false; while (s[i] === '%') { i++; a /= 100; pct = true; ws(); } return a; }
  function atom() {
    ws(); var r = s.slice(i), m;
    if (s[i] === '(') { i++; var v = cmp(); ws(); if (s[i] !== ')') fail('Missing )'); i++; return v; }
    if ((m = /^(\d[\d,]*\.?\d*|\.\d+)/.exec(r))) {
      var t = m[0]; if (/,/.test(t) && (inFn || !/^\d{1,3}(,\d{2,3})*,\d{3}(\.\d*)?$/.test(t))) t = t.split(',')[0];   // 1,250 and 12,50,000 are numbers; inside a function a comma parts its figures
      i += t.length; var n = parseFloat(t.replace(/,/g, '')), q;
      if (s[i] === "'") { i++; q = /^\s*-?\s*(\d+(?:\.\d+)?)(?:[\s-]+(\d+)\/(\d+))?\s*"/.exec(s.slice(i)); if (q) { i += q[0].length; n += (parseFloat(q[1]) + (q[2] ? q[2] / q[3] : 0)) / 12; } return n; }
      if (s[i] === '"') { i++; return n / 12; }
      return n;
    }
    if ((m = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(r))) {
      i += m[0].length; ws(); var k = m[0];
      if (s[i] === '(') { var f = FN[k.toLowerCase()]; if (!f) fail('No function ' + k); i++; inFn++; var a = []; ws(); if (s[i] !== ')') for (;;) { a.push(cmp()); ws(); if (s[i] === ',' || s[i] === ';') { i++; continue; } break; }
        if (s[i] !== ')') fail('Missing )'); i++; inFn--; return f.apply(null, a); }
      var u = k.toUpperCase(); if (vars && Object.prototype.hasOwnProperty.call(vars, u)) return vars[u];
      fail('Unknown name ' + k);
    }
    fail('Cannot read "' + (r[0] || 'end') + '"');
  }
  var out = cmp(); ws(); if (i < s.length) fail('Cannot read "' + s[i] + '"'); if (!isFinite(out)) fail('Not a number'); return out;
}

/* ---------- a new job ---------- */
function newJob(name) {
  return {v: 1, id: uid('j'), name: name || 'New job', client: '', location: '', cur: 'Rs', start: toISO(Math.floor(Date.now() / DAY)), stage: 'tender',
    types: [{c: 'L', n: 'Labour'}, {c: 'M', n: 'Material'}, {c: 'P', n: 'Plant'}, {c: 'S', n: 'Subcontract'}, {c: 'O', n: 'Other'}],
    trades: [], codes: [], fx: [], vars: [], res: [], bill: [], dims: [],
    mk: {mode: 'trade', all: 0, type: {}, spread: true, round: 2},
    alts: [], packs: [], bars: [], stock: [], area: '', areaU: 'Sft', cals: [{id: 'c1', n: 'Site: Mon to Sat', days: [0, 1, 1, 1, 1, 1, 1], hol: []}], acts: [], alloc: [], info: [], base: null, dataDate: '',
    cf: {adv: 0, advRec: 0, ret: 0, retCap: 0, relDone: 50, dlp: 12, certLag: 30, lag: {L: 0, M: 30, P: 15, S: 30, O: 0}, subRet: 0, escCost: 0, escVal: 0, tax: 0, interest: 0, disc: 0, open: 0, maxCert: 0}, cfAlts: [],
    vals: [], vos: [], subs: [], costs: [], log: []};
}

/* ---------- pricing ---------- */
/* Names a formula can use: the job's own variables, its dimension sheets (SET.N .L .A .V) and the programme's length (DAYS, WEEKS, MONTHS). */
function dimRow(r, vars) {
  var g = function (v) { return has(v) ? calc(v, vars) : null; }, n = g(r.n), l = g(r.l), w = g(r.w), h = g(r.h), k = n == null ? 1 : n;
  return {n: k, l: k * (l || 0), a: k * (l == null ? (w == null ? 0 : w) * (h || 0) : (l * (w == null ? (h == null ? 0 : h) : w))), v: k * (l || 0) * (w || 0) * (h || 0),
    q: k * (l == null ? 1 : l) * (w == null ? 1 : w) * (h == null ? 1 : h), dims: (l != null) + (w != null) + (h != null)};
}
function dimTotals(rows, vars, errs) {
  var t = {n: 0, l: 0, a: 0, v: 0, q: 0};
  (rows || []).forEach(function (r) { try { if (!has(r.n) && !has(r.l) && !has(r.w) && !has(r.h)) return; var x = dimRow(r, vars), s = r.ded ? -1 : 1; ['n', 'l', 'a', 'v', 'q'].forEach(function (k) { t[k] += s * x[k]; }); } catch (e) { if (errs) errs.push(e.message); } });
  return t;
}
/* Reinforcement: kg of one foot of a bar from its diameter in mm, steel at 7,850 kg per cubic metre (close to D x D / 532). */
var kgFt = function (d) { return Math.PI / 4 * Math.pow(num(d) / 1000, 2) * 7850 * 0.3048; };
function barRow(r, V) { var m = has(r.m) ? calc(r.m, V) : 1, n = has(r.sp) && has(r.run) ? Math.floor(calc(r.run, V) / calc(r.sp, V) + 1e-9) + 1 : has(r.n) ? calc(r.n, V) : 0, l = has(r.l) ? calc(r.l, V) : 0, ft = m * n * l; return {n: n, tot: m * n, l: l, ft: ft, kg: ft * kgFt(r.dia)}; }
function barTotals(job, V, errs) { var t = {kg: 0, ft: 0, dia: {}, grp: {}}; (job.bars || []).forEach(function (r) { try { var x = barRow(r, V), g = String(r.g || '').toUpperCase().replace(/[^A-Z0-9_]/g, ''), k = String(num(r.dia)); t.kg += x.kg; t.ft += x.ft; t.dia[k] = (t.dia[k] || 0) + x.kg; if (g) t.grp[g] = (t.grp[g] || 0) + x.kg; } catch (e) { if (errs) errs.push({w: 'Bar schedule ' + (r.mk || ''), m: e.message}); } }); return t; }
function names(job, sch) {
  var V = {}, errs = [], d = sch && sch.finish != null ? {days: sch.finish - sch.start} : null;
  V.DAYS = d ? d.days : 0; V.WEEKS = d ? d.days / 7 : 0; V.MONTHS = d ? d.days / (365.25 / 12) : 0;
  var left = (job.vars || []).filter(function (v) { return v.k; }), n = left.length + 1;
  while (left.length && n--) left = left.filter(function (v) { try { V[v.k.toUpperCase()] = calc(v.x, V); return false; } catch (e) { v._e = e.message; return true; } });   // a variable may use another, in any order
  left.forEach(function (v) { V[v.k.toUpperCase()] = 0; errs.push({w: 'Variable ' + v.k, m: v._e}); }); (job.vars || []).forEach(function (v) { delete v._e; });
  (job.dims || []).forEach(function (s) { var e = [], t = dimTotals(s.rows, V, e), k = String(s.k || '').toUpperCase(); if (!k) return; V[k + '.N'] = t.n; V[k + '.L'] = t.l; V[k + '.A'] = t.a; V[k + '.V'] = t.v; e.forEach(function (m) { errs.push({w: 'Dimensions ' + s.k, m: m}); }); });
  var B = barTotals(job, V, errs); V['BBS.KG'] = B.kg; V['BBS.TON'] = B.kg / 1000; for (var k in B.dia) V['BBS.D' + k.replace('.', '_')] = B.dia[k]; for (k in B.grp) V['BBS.' + k] = B.grp[k];
  return {V: V, errs: errs, bars: B};
}
/* One worksheet: lines of {t:'r', res, q, w} (a resource, how much of it per unit, waste %), {t:'v', k, q} (a figure used below), {t:'n', d} (a note).
   -> the rate for one unit, its parts by simple resource {id: {q, c, w}}, and by type */
function worksheet(lines, ctx) {
  var out = {rate: 0, parts: {}, lines: [], errs: []}, own = {};
  var LV = function () { var o = {}; for (var k in ctx.V) o[k] = ctx.V[k]; for (k in own) o[k] = own[k]; return o; }, cur = LV();
  (lines || []).forEach(function (ln) {
    var r = {q: 0, rate: 0, amt: 0, err: ''};
    try {
      if (ln.t === 'v') { r.q = calc(ln.q, cur); if (ln.k) { own[ln.k.toUpperCase()] = r.q; cur = LV(); } }
      else if (ln.t !== 'n' && (ln.res || has(ln.q))) {
        var R = ctx.res(ln.res); if (!R) throw new Error(ln.res ? 'No resource ' + ln.res : 'Pick a resource');
        if (R.err) throw new Error(R.err);
        var net = has(ln.q) ? calc(ln.q, cur) : 1, w = num(ln.w) / 100; r.q = net * (1 + w); r.rate = R.rate; r.amt = r.q * R.rate; out.rate += r.amt;
        for (var id in R.parts) { var p = R.parts[id], o = out.parts[id] || (out.parts[id] = {q: 0, c: 0, w: 0}); o.q += p.q * r.q; o.c += p.c * r.q; o.w += p.w * r.q + (p.q * net * w); }
      }
    } catch (e) { r.err = e.message; out.errs.push(e.message); }
    out.lines.push(r);
  });
  return out;
}
/* Resources: a simple one has a buying rate (in its own currency); a built-up one (a gang, a mix) has a worksheet of others. */
function resources(job, V, over) {
  var map = {}, done = {}, busy = {}, fx = {}; (job.res || []).forEach(function (r) { if (r.code) map[r.code.toUpperCase()] = r; }); (job.fx || []).forEach(function (f) { fx[f.c] = num(f.r) || 1; });
  var get = function (code) {
    var k = String(code || '').toUpperCase(), r = map[k]; if (!r) return null; if (done[k]) return done[k];
    if (busy[k]) return {err: 'Resource ' + r.code + ' uses itself', rate: 0, parts: {}, lines: []};
    var o = {r: r, rate: 0, parts: {}, lines: [], err: ''};
    if (r.ws) { busy[k] = 1; var w = worksheet(r.ws, {V: V, res: get}); busy[k] = 0; o.rate = w.rate; o.parts = w.parts; o.lines = w.lines; o.err = w.errs[0] || ''; }
    else { var rt = over && has(over[k]) ? num(over[k]) : num(r.rate); o.rate = rt * (r.cur && fx[r.cur] ? fx[r.cur] : 1); o.parts[r.id] = {q: 1, c: o.rate, w: 0}; }
    return (done[k] = o);
  };
  return get;
}
/* The whole estimate. alt: an alternative {rates: {CODE: rate}, all, trades: {CODE: %}, off: {itemId: 1}}. */
function price(job, opt) {
  opt = opt || {}; var alt = opt.alt || null, sch = opt.sch || schedule(job), nm = names(job, sch), V = nm.V, res = resources(job, V, alt && alt.rates), errs = nm.errs.slice(), rid = byId(job.res), I = {}, rows = job.bill || [];
  var vos = byId(job.vos); var tr = {}; (job.trades || []).forEach(function (t) { tr[t.c] = t; }); var mk = job.mk || {}, T0 = function () { var o = {}; job.types.forEach(function (t) { o[t.c] = 0; }); return o; };
  rows.forEach(function (b) {
    if (b.k !== 'i') return;
    var o = I[b.id] = {b: b, qty: 0, net: 0, types: T0(), parts: {}, lines: null, mk: 0, gross: 0, sell: 0, err: '', priced: false, off: !!(alt && alt.off && alt.off[b.id]) || !!(b.vo && vos[b.vo] && vos[b.vo].st === 'Rejected')};   // a rejected variation stays in the bill to be seen, and counts for nothing
    try {
      if (b.dim) { var de = [], dt = dimTotals(b.dim, V, de); o.meas = dt.q; if (de.length) throw new Error(de[0]); }
      o.qty = has(b.qty) ? calc(b.qty, V) : o.meas || 0;   // the billed quantity is never replaced by the measured one: that is kept beside it
    } catch (e) { o.err = e.message; }
    o.fin = has(b.fq) ? num(b.fq) : o.qty;
    if (b.m === 'ws') { var w = worksheet(b.ws, {V: V, res: res}); o.net = w.rate; o.parts = w.parts; o.lines = w.lines; if (w.errs.length) o.err = o.err || w.errs[0]; o.priced = (b.ws || []).some(function (l) { return l.res; });
      for (var id in w.parts) { var t = rid[id] ? rid[id].type : 'O'; o.types[t] = (o.types[t] || 0) + w.parts[id].c; } }
    else if (b.m === 'split') { for (var c in b.sp || {}) { var x = num(b.sp[c]); o.types[c] = (o.types[c] || 0) + x; o.net += x; } o.priced = Object.keys(b.sp || {}).some(function (k) { return has(b.sp[k]); }); }
    else if (has(b.plug)) { o.net = num(b.plug); o.types.O = (o.types.O || 0) + o.net; o.priced = true; }
    if (o.err) errs.push({w: (b.ref ? b.ref + ' ' : '') + String(b.d || '').slice(0, 60), m: o.err, id: b.id});
    /* mark-up: the item's own first, then by resource type or by trade, then the general one */
    var gen = alt && has(alt.all) ? num(alt.all) : num(mk.all), tm = alt && alt.trades && has(alt.trades[b.t]) ? num(alt.trades[b.t]) : tr[b.t] && has(tr[b.t].mk) ? num(tr[b.t].mk) : null;
    if (has(b.mk)) { o.gross = o.net * (1 + num(b.mk) / 100); o.from = 'item'; }
    else if (mk.mode === 'type') { o.gross = sum(Object.keys(o.types), function (c) { return o.types[c] * (1 + (has((mk.type || {})[c]) ? num(mk.type[c]) : gen) / 100); }); o.from = 'type'; }
    else { o.gross = o.net * (1 + (tm == null ? gen : tm) / 100); o.from = tm == null ? 'all' : 'trade'; }
    o.mk = o.net ? (o.gross / o.net - 1) * 100 : 0;
  });
  /* preliminaries (indirect items): on their own lines, or shared over the measured items in proportion to their marked-up value */
  var L = rows.filter(function (b) { return b.k === 'i' && !I[b.id].off; }).map(function (b) { return I[b.id]; }), dir = L.filter(function (o) { return !o.b.ind; }), ind = L.filter(function (o) { return o.b.ind; });
  var gd = sum(dir, function (o) { return o.gross * o.qty; }), gi = sum(ind, function (o) { return o.gross * o.qty; }), spr = mk.spread && gd && ind.length ? gi / gd : 0, dp = has(mk.round) ? num(mk.round) : 2;
  L.forEach(function (o) {
    var fixed = has(o.b.sell) && !alt; o.fixed = fixed; o.calc = round(o.gross * (1 + (o.b.ind ? 0 : spr)), dp); o.sell = fixed ? num(o.b.sell) : o.calc; o.inBill = !(o.b.ind && mk.spread && gd);
    o.netAmt = o.net * o.qty; o.sellAmt = o.inBill ? round(o.sell * o.qty, 2) : 0;
  });
  rows.forEach(function (b) { var o = I[b.id]; if (o && o.off) { o.netAmt = o.sellAmt = 0; o.inBill = false; } });
  /* totals: headings carry everything under them */
  var H = {}, stack = []; rows.forEach(function (b) {
    if (b.k === 'h') { var lv = num(b.l) || 1; while (stack.length && stack[stack.length - 1].lv >= lv) stack.pop(); H[b.id] = {net: 0, sell: 0, n: 0}; stack.push({lv: lv, id: b.id}); }
    else if (b.k === 'i') { var o = I[b.id]; stack.forEach(function (s) { H[s.id].net += o.netAmt; H[s.id].sell += o.sellAmt; H[s.id].n++; }); }
  });
  var types = T0(), use = {}, trades = {};
  L.forEach(function (o) {
    for (var c in o.types) types[c] = (types[c] || 0) + o.types[c] * o.qty;
    for (var id in o.parts) { var u = use[id] || (use[id] = {q: 0, c: 0, w: 0, items: 0}); u.q += o.parts[id].q * o.qty; u.c += o.parts[id].c * o.qty; u.w += o.parts[id].w * o.qty; u.items++; }
    var k = o.b.t || '', t = trades[k] || (trades[k] = {net: 0, sell: 0, gross: 0, n: 0, types: T0()}); t.net += o.netAmt; t.gross += o.gross * o.qty; t.sell += o.sellAmt; t.n++; for (c in o.types) t.types[c] = (t.types[c] || 0) + o.types[c] * o.qty;
  });
  var net = sum(L, function (o) { return o.netAmt; }), sell = sum(L, function (o) { return o.sellAmt; }), pend = sum(L, function (o) { return o.b.vo && !(vos[o.b.vo] && vos[o.b.vo].st === 'Approved') ? o.sellAmt : 0; });   // pend: variations the client has not approved yet
  return {I: I, H: H, V: V, bars: nm.bars, res: res, errs: errs, types: types, use: use, trades: trades, net: net, sell: sell, pend: pend, con: sell - pend, sell0: job.stage === 'contract' && job.tender ? num(job.tender.sell) : sell - pend, margin: sell - net, marginPc: net ? (sell / net - 1) * 100 : 0, indNet: sum(ind, function (o) { return o.netAmt; }), dirNet: sum(dir, function (o) { return o.netAmt; }), spread: spr, sch: sch,
    unpriced: L.filter(function (o) { return !o.priced; }), items: L};
}

/* ---------- quotes ---------- */
/* A package's quotes side by side. A blank rate is not quoted; 0 is included elsewhere. Gaps can be filled with the highest or lowest rate the others gave. */
function adjudicate(pack, lines) {
  var Q = (pack.quotes || []).map(function (q) { return {q: q, f: (has(q.f) ? num(q.f) : 1) * (has(q.fx) ? num(q.fx) : 1), total: 0, common: 0, high: 0, low: 0, gaps: 0, amt: {}}; });
  var rows = lines.map(function (ln) {
    var r = Q.map(function (q) { var v = (q.q.r || {})[ln.id]; return has(v) ? num(v) * q.f : null; }), given = r.filter(function (v) { return v != null; }), pos = given.filter(function (v) { return v > 0; }), all = Q.length > 0 && given.length === Q.length;
    var hi = pos.length ? Math.max.apply(null, pos) : 0, lo = pos.length ? Math.min.apply(null, pos) : 0;
    Q.forEach(function (q, i) { var a = r[i] == null ? null : r[i] * ln.qty; q.amt[ln.id] = a; if (a == null) { q.gaps++; q.high += hi * ln.qty; q.low += lo * ln.qty; } else { q.total += a; q.high += a; q.low += a; if (all) q.common += a; } });
    return {id: ln.id, rates: r, hi: hi, lo: lo, best: pos.length ? r.indexOf(lo) : -1};
  });
  var best = -1; Q.forEach(function (q, i) { if (q.gaps < lines.length && (best < 0 || q.high < Q[best].high)) best = i; });
  return {Q: Q, rows: rows, best: best};
}

/* ---------- programme ---------- */
function calendar(c) {
  var days = (c && c.days) || [1, 1, 1, 1, 1, 1, 1], hol = {}; ((c && c.hol) || []).forEach(function (h) { var a = toDay(h.d || h), b = toDay(h.to) || a; for (var d = a; a != null && d <= b && d < a + 400; d++) hol[d] = 1; });
  if (!days.some(function (x) { return x; })) days = [1, 1, 1, 1, 1, 1, 1];
  var on = function (d) { return !!days[(((d + 4) % 7) + 7) % 7] && !hol[d]; };   // 1-Jan-1970 was a Thursday
  return {on: on,
    next: function (d) { while (!on(d)) d++; return d; },
    add: function (d, n) { if (n < 0) return this.sub(d, -n); n = Math.round(n); while (n > 0) { if (on(d)) n--; d++; } return d; },   // the moment n working days after d (the morning after the last of them)
    sub: function (d, n) { n = Math.round(n); while (n > 0) { d--; if (on(d)) n--; } return d; },
    count: function (a, b) { if (b < a) return -this.count(b, a); var n = 0; for (var d = a; d < b; d++) if (on(d)) n++; return n; }};
}
/* Critical path. Links: {id, t: FS | SS | FF | SF, lag} in working days. An activity with activities under it (a higher level right below) is a summary: its dates come from them. */
function schedule(job) {
  var A = (job.acts || []), C = {}, out = {A: {}, errs: [], start: null, finish: null, loop: []}; (job.cals || []).forEach(function (c) { C[c.id] = calendar(c); }); var C0 = C[(job.cals[0] || {}).id] || calendar(null);
  if (!A.length) return out;
  var P = toDay(job.start) || 0, D = toDay(job.dataDate), N = {}, order = [], kids = {};
  A.forEach(function (a, i) { var nx = A[i + 1], s = !!nx && num(nx.l || 1) > num(a.l || 1); N[a.id] = {a: a, sum: s, cal: C[a.cal] || C0, dur: s ? 0 : Math.max(0, Math.round(num(a.dur))), pre: [], suc: [], es: null, ef: null, ls: null, lf: null}; });
  var st = []; A.forEach(function (a) { var l = num(a.l || 1); while (st.length && st[st.length - 1].l >= l) st.pop(); N[a.id].up = st.map(function (x) { return x.id; }); st.forEach(function (x) { (kids[x.id] = kids[x.id] || []).push(a.id); }); st.push({l: l, id: a.id}); });
  A.forEach(function (a) { var n = N[a.id]; if (n.sum) return; (a.pre || []).forEach(function (p) { var q = N[p.id]; if (!q || q.sum || p.id === a.id) return; var k = {f: p.id, to: a.id, t: p.t || 'FS', lag: Math.round(num(p.lag))}; n.pre.push(k); q.suc.push(k); }); });
  /* order: every activity after the ones it follows; whatever is left over is in a loop */
  var deg = {}, q = []; A.forEach(function (a) { var n = N[a.id]; if (n.sum) return; deg[a.id] = n.pre.length; if (!n.pre.length) q.push(a.id); });
  for (var i = 0; i < q.length; i++) { order.push(q[i]); N[q[i]].suc.forEach(function (k) { if (--deg[k.to] === 0) q.push(k.to); }); }
  A.forEach(function (a) { if (deg[a.id] > 0) { out.loop.push(a.id); order.push(a.id); } });
  if (out.loop.length) out.errs.push('Links go round in a loop: ' + out.loop.map(function (id) { return N[id].a.n || id; }).slice(0, 6).join(', '));
  order.forEach(function (id) {
    var n = N[id], c = n.cal, a = n.a, es = P, eod = false;
    n.pre.forEach(function (k) { var p = N[k.f]; if (p.es == null) return; var e = k.t === 'SS' ? c.add(p.es, k.lag) : k.t === 'FF' ? c.sub(c.add(p.ef, k.lag), n.dur) : k.t === 'SF' ? c.sub(c.add(p.es, k.lag), n.dur) : c.add(p.ef, k.lag); if (e > es || (e === es && !eod)) { es = e; eod = (k.t === 'FS' || k.t === 'FF') && (p.dur > 0 || !!p.eod); } });
    if (has(a.snet) && toDay(a.snet) >= es) { es = toDay(a.snet); eod = false; }
    var pc = Math.min(100, Math.max(0, num(a.pc))), as = toDay(a.as), af = toDay(a.af);
    if (as != null && (af != null || pc >= 100)) { n.es = as; n.ef = af != null ? af + (n.dur ? 1 : 0) : c.add(as, n.dur); n.state = 'done'; n.rem = 0; return; }
    if (as != null) { n.es = as; n.rem = has(a.rem) ? num(a.rem) : Math.ceil(n.dur * (1 - pc / 100)); n.ef = c.add(c.next(Math.max(as, D == null ? as : D)), n.rem); n.state = 'going'; return; }
    if (D != null && D > es) { es = D; eod = false; }
    n.es = n.dur ? c.next(es) : es; n.ef = c.add(n.es, n.dur); n.rem = n.dur; n.state = 'todo'; n.eod = !n.dur && eod;
  });
  var fin = null, sta = null; order.forEach(function (id) { var n = N[id]; if (fin == null || n.ef > fin) fin = n.ef; if (sta == null || n.es < sta) sta = n.es; });
  order.slice().reverse().forEach(function (id) {
    var n = N[id], c = n.cal, lf = fin;
    n.suc.forEach(function (k) { var s = N[k.to]; if (s.ls == null) return; var l = k.t === 'SS' ? c.add(c.sub(s.ls, k.lag), n.dur) : k.t === 'FF' ? c.sub(s.lf, k.lag) : k.t === 'SF' ? c.add(c.sub(s.lf, k.lag), n.dur) : c.sub(s.ls, k.lag); if (l < lf) lf = l; });
    if (has(n.a.fnlt)) lf = Math.min(lf, toDay(n.a.fnlt) + 1);
    n.lf = lf; n.ls = n.state === 'going' ? n.es : c.sub(lf, n.dur); n.tf = c.count(n.ef, lf);
    var ff = null; n.suc.forEach(function (k) { var s = N[k.to], g = k.t === 'SS' ? c.count(c.add(n.es, k.lag), s.es) : k.t === 'FF' ? c.count(c.add(n.ef, k.lag), s.ef) : k.t === 'SF' ? c.count(c.add(n.es, k.lag), s.ef) : c.count(c.add(n.ef, k.lag), s.es); ff = ff == null ? g : Math.min(ff, g); });
    n.ff = Math.max(0, ff == null ? n.tf : Math.min(ff, Math.max(n.tf, 0))); n.crit = n.state !== 'done' && n.tf <= 0;
  });
  A.slice().reverse().forEach(function (a) { var n = N[a.id]; if (!n.sum) return; var k = (kids[a.id] || []).map(function (id) { return N[id]; }).filter(function (x) { return !x.sum && x.es != null; }); if (!k.length) return;
    n.es = Math.min.apply(null, k.map(function (x) { return x.es; })); n.ef = Math.max.apply(null, k.map(function (x) { return x.ef; })); n.tf = Math.min.apply(null, k.map(function (x) { return x.tf; })); n.crit = k.some(function (x) { return x.crit; });
    n.dur = n.cal.count(n.es, n.ef); var w = sum(k, function (x) { return x.dur; }); n.pc = w ? sum(k, function (x) { return x.dur * Math.min(100, num(x.a.pc)); }) / w : 0; });
  out.A = N; out.start = sta; out.finish = fin; out.C = C; out.C0 = C0; out.crit = order.filter(function (id) { return N[id].crit; }); return out;
}
var lastDay = function (n) { return n.dur || n.ef > n.es || n.eod ? n.ef - 1 : n.es; };   // the date a finish is shown as
var firstDay = function (n) { return n.eod ? n.es - 1 : n.es; };   // a milestone that follows others falls at the end of their last day

/* ---------- forecast: the bill on the programme ---------- */
/* alloc: {i: item, a: activity, pc: share %, f, t: from / to % of the activity, cv: evenly unless f (front-loaded), b (back-loaded) or s (slow start and end)}.
   opt.left: only what is left to do after the latest valuation, from the data date. */
function forecast(job, P, opt) {
  opt = opt || {}; P = P || price(job); var S = P.sch, M = [], ix = {}, days = {}, un = [], items = P.items, W = {}, wrk = {};
  if (S.start == null) return {months: [], sell: [], net: [], types: {}, un: items.filter(function (o) { return o.inBill || o.netAmt; }), days: {}, item: {}, res: {}};
  (job.alloc || []).forEach(function (l) { var n = S.A[l.a]; if (!n || n.es == null || !P.I[l.i]) return; (W[l.i] = W[l.i] || []).push(l); });
  var done = opt.left ? latest(job, 'a') : {}, D = toDay(job.dataDate);
  var end = Math.max(S.finish, S.start + 1); for (var m = monthStart(S.start); m < end; m = nextMonth(m)) { ix[m] = M.length; M.push({s: m, n: monthName(m)}); }
  var Z = function () { return M.map(function () { return 0; }); }, out = {months: M, sell: Z(), net: Z(), types: {}, item: {}, res: {}, days: days, un: un, placed: 0, S: S}; job.types.forEach(function (t) { out.types[t.c] = Z(); });
  var span = function (l) { var n = S.A[l.a], c = n.cal, k = l.a + '|' + num(l.f) + '|' + (has(l.t) ? num(l.t) : 100); if (wrk[k]) return wrk[k]; var d = [], lo = opt.left && D != null ? Math.max(n.es, D) : n.es;
    for (var x = lo; x < Math.max(n.ef, lo + 1); x++) if (c.on(x) || n.ef - n.es <= 1) d.push(x); if (!d.length) d = [lo];
    var a = Math.floor(d.length * num(l.f) / 100), b = Math.ceil(d.length * (has(l.t) ? num(l.t) : 100) / 100); d = d.slice(Math.min(a, d.length - 1), Math.max(b, a + 1)); return (wrk[k] = d); };
  items.forEach(function (o) {
    var id = o.b.id, al = W[id] || [], share = sum(al, function (l) { return has(l.pc) ? num(l.pc) : 100; }), Q = opt.left ? Math.max(0, o.fin - num(done[id])) : o.qty;
    if (!al.length || share < 99.995) { if (o.netAmt || o.sellAmt) un.push({o: o, pc: 100 - share}); } if (!al.length || !Q) return;
    var row = out.item[id] = Z();
    al.forEach(function (l) { var d = span(l), n = d.length, QQ = Q * (has(l.pc) ? num(l.pc) : 100) / 100, cum = function (z) { return l.cv === 'f' ? 1 - (1 - z) * (1 - z) : l.cv === 'b' ? z * z : l.cv === 's' ? z * z * (3 - 2 * z) : z; }; d.forEach(function (x, j) {
      var q = QQ * (cum((j + 1) / n) - cum(j / n)), i = ix[monthStart(x)]; if (i == null) return; row[i] += q; var y = days[x] || (days[x] = {sell: 0, t: {}}), sv = o.inBill ? q * o.sell : 0; y.sell += sv; out.sell[i] += sv; out.net[i] += q * o.net;
      for (var c in o.types) if (o.types[c]) { y.t[c] = (y.t[c] || 0) + q * o.types[c]; (out.types[c] = out.types[c] || Z())[i] += q * o.types[c]; } }); });
    for (var r in o.parts) { var rr = out.res[r] || (out.res[r] = Z()); for (var i = 0; i < row.length; i++) rr[i] += row[i] * o.parts[r].q; }
  });
  return out;
}
/* The newest to-date quantity of each item: k = 'c' claimed, 'p' certified, 'a' actual. */
function latest(job, k, upTo) { var o = {}; (job.vals || []).some(function (v) { for (var id in v.q || {}) if (has(v.q[id][k])) o[id] = num(v.q[id][k]); return v.id === upTo; }); return o; }

/* ---------- cash flow ---------- */
/* Day by day from the forecast. Work is certified at each month's end and paid certLag days later; each cost type is paid lag days after it is spent. */
function cashflow(job, F, over) {
  var c = {}, k; for (k in job.cf) c[k] = job.cf[k]; for (k in over || {}) c[k] = over[k]; var days = Object.keys(F.days).map(Number).sort(function (a, b) { return a - b; }); if (!days.length) return null;
  var s0 = monthStart(days[0]), end = days[days.length - 1], flow = {}, put = function (d, w, v) { if (!v) return; var x = flow[d] || (flow[d] = {in: 0, out: 0, t: {}}); if (v > 0) x.in += v; else x.out -= v; x.t[w] = (x.t[w] || 0) + v; };
  var total = 0, esc = function (r, d) { return Math.pow(1 + num(r) / 100, (d - s0) / 365.25); }, certs = [], cost = 0, subHeld = 0, bym = {};
  days.forEach(function (d) { var y = F.days[d], m = monthStart(d); bym[m] = (bym[m] || 0) + y.sell * esc(c.escVal, d); for (var t in y.t) { var v = y.t[t] * esc(c.escCost, d), h = t === 'S' ? v * num(c.subRet) / 100 : 0; cost += v; subHeld += h; put(d + Math.round(num((c.lag || {})[t])), 'cost ' + t, -(v - h)); } });
  Object.keys(bym).forEach(function (m) { total += bym[m]; });
  var adv = (job.stage === 'contract' && job.tender ? num(job.tender.sell) : total) * num(c.adv) / 100; if (adv) put(s0, 'advance', adv);   // on the price signed, not on later variations
  var ret = 0, rec = 0, cap = has(c.retCap) && num(c.retCap) ? total * num(c.retCap) / 100 : Infinity, carry = 0, ms = Object.keys(bym).map(Number).sort(function (a, b) { return a - b; }), tax = 0;
  for (var i = 0; i < ms.length || carry > 0.005; i++) {
    var m = i < ms.length ? ms[i] : nextMonth(ms[ms.length - 1], i - ms.length + 1), g = (bym[m] || 0) + carry; carry = 0; if (num(c.maxCert) && g > num(c.maxCert)) { carry = g - num(c.maxCert); g = num(c.maxCert); }   // certificates limited to a monthly most: the rest waits
    var r = Math.min(g * num(c.ret) / 100, cap - ret), a = Math.min(g * num(c.advRec) / 100, adv - rec); if (i >= ms.length - 1 && !carry) a = adv - rec; ret += r; rec += a; var x = g * num(c.tax) / 100; tax += x; var me = nextMonth(m);
    certs.push({m: m, gross: g, ret: r, adv: a, tax: x, net: g - r - a - x, paid: me + Math.round(num(c.certLag))}); put(me + Math.round(num(c.certLag)), 'certificate', g - r - a - x);
  }
  var fin = end + 1, dl = nextMonth(monthStart(fin), Math.round(num(c.dlp))) + (fin - monthStart(fin)), r1 = num(c.relDone) / 100; if (ret) { put(fin + Math.round(num(c.certLag)), 'retention', ret * r1); put(dl + Math.round(num(c.certLag)), 'retention', ret * (1 - r1)); }
  if (subHeld) { put(fin + Math.round(num(c.certLag)), 'sub retention', -subHeld * r1); put(dl + Math.round(num(c.certLag)), 'sub retention', -subHeld * (1 - r1)); }
  var all = Object.keys(flow).map(Number), last = Math.max.apply(null, all), bal = num(c.open), low = bal, lowD = s0, npv = 0, interest = 0, W = [], Mo = [], wi = -1, mi = -1, back = null, cum = 0;
  for (var d = Math.min(s0, Math.min.apply(null, all)); d <= last; d++) {
    var f = flow[d] || {in: 0, out: 0, t: {}}, it = bal < 0 ? bal * num(c.interest) / 100 / 365 : 0; interest += it; bal += f.in - f.out + it; cum += f.in - f.out; npv += (f.in - f.out) / Math.pow(1 + num(c.disc) / 100, (d - s0) / 365);
    if (bal < low) { low = bal; lowD = d; } if (bal < 0) back = null; else if (back == null) back = d;
    var w = Math.floor((d - s0) / 7), mk = monthStart(d); if (wi !== w) { wi = w; W.push({w: w, s: d, in: 0, out: 0, bal: 0}); } if (mi !== mk) { mi = mk; Mo.push({s: mk, n: monthName(mk), in: 0, out: 0, int: 0, bal: 0, t: {}}); }
    var A = W[W.length - 1], B = Mo[Mo.length - 1]; A.in += f.in; A.out += f.out; A.bal = bal; B.in += f.in; B.out += f.out; B.int += it; B.bal = bal; for (var z in f.t) B.t[z] = (B.t[z] || 0) + f.t[z];
  }
  return {weeks: W, months: Mo, certs: certs, value: total, cost: cost, profit: total - cost - tax + interest, low: low, lowDay: lowD, npv: npv, interest: interest, end: bal, tax: tax, back: back, ret: ret};
}

/* ---------- valuations ---------- */
/* One certificate, everything to date; the amount due is to date less the certificates before. which: 'c' claimed or 'p' certified. */
function valuation(job, P, vid, which) {
  which = which || 'c'; var V = job.vals || [], ix = V.map(function (v) { return v.id; }).indexOf(vid); if (ix < 0) return null; var c = job.cf;
  var one = function (i, w) {
    if (i < 0) return {work: 0, vo: 0, mos: 0, esc: 0, gross: 0, ret: 0, adv: 0, tax: 0, oth: 0, net: 0}; var v = V[i], q = latest(job, w, v.id), o = {work: 0, vo: 0, cost: 0};
    P.items.forEach(function (x) { if (!x.inBill) return; var a = num(q[x.b.id]) * x.sell; if (x.b.vo) { var vo = (job.vos || []).filter(function (z) { return z.id === x.b.vo; })[0]; if (!vo || vo.st !== 'Rejected') o.vo += a; } else o.work += a; });
    o.mos = sum(v.mos || [], function (m) { return num(m.q) * num(m.r) * (has(m.pc) ? num(m.pc) : 100) / 100; }); o.esc = num(v.esc); o.gross = o.work + o.vo + o.mos + o.esc;
    var cap = num(c.retCap) ? P.con * num(c.retCap) / 100 : Infinity; o.ret = Math.min((o.work + o.vo) * num(c.ret) / 100, cap) * (1 - num(v.rel) / 100); o.advp = P.sell0; o.advGiven = o.advp * num(c.adv) / 100; o.adv = Math.min(o.advGiven, (o.work + o.vo) * num(c.advRec) / 100); o.oth = num(v.oth);
    o.tax = (o.gross - o.oth) * num(c.tax) / 100; o.net = o.gross - o.ret - o.adv - o.oth - o.tax; return o;
  };
  var now = one(ix, which), pre = one(ix - 1, 'p'), qp = ix > 0 && Object.keys(latest(job, 'p', V[ix - 1].id)).length; if (ix > 0 && !qp) pre = one(ix - 1, 'c');   // nothing certified yet: less what was claimed
  return {v: V[ix], now: now, pre: pre, due: now.net - pre.net};
}
/* Claimed, certified, actual and left to do, with the over / under claim, for every item at a valuation. */
function progress(job, P, vid) {
  var c = latest(job, 'c', vid), p = latest(job, 'p', vid), a = latest(job, 'a', vid), o = {rows: {}, claimed: 0, paid: 0, actual: 0, allow: 0, final: 0, types: {}, res: {}, toGo: 0};
  P.items.forEach(function (x) { var id = x.b.id, ac = has(a[id]) ? a[id] : has(c[id]) ? c[id] : 0, s = x.inBill ? x.sell : 0, r = o.rows[id] = {c: num(c[id]), p: num(p[id]), a: num(ac), fin: x.fin, left: x.fin - num(ac)};
    r.over = (r.c - r.a) * s; o.claimed += r.c * s; o.paid += r.p * s; o.actual += r.a * s; o.allow += r.a * x.net; o.final += x.fin * s; o.toGo += r.left * x.net;
    for (var t in x.types) o.types[t] = (o.types[t] || 0) + x.types[t] * r.a; for (var i in x.parts) { var u = o.res[i] || (o.res[i] = {q: 0, c: 0, w: 0}); u.q += x.parts[i].q * r.a; u.c += x.parts[i].c * r.a; u.w += x.parts[i].w * r.a; } });
  o.over = o.claimed - o.actual; return o;
}

/* What a valuation should be questioned on before it goes out or is paid. */
function billChecks(job, P, vid) {
  var L = [], pr = progress(job, P, vid), V = job.vals, ix = V.map(function (v) { return v.id; }).indexOf(vid), prev = ix > 0 ? latest(job, 'c', V[ix - 1].id) : {}, vo = byId(job.vos), add = function (lv, x, m) { L.push({lv: lv, t: (x.b.ref ? x.b.ref + ' ' : '') + String(x.b.d || '').slice(0, 70), m: m, id: x.b.id}); }, seen = {};
  P.items.forEach(function (x) { var r = pr.rows[x.b.id], t = 0.0051; if (!r.c && !r.p && !r.a) return; if (r.c > x.fin + t) add('bad', x, 'Claimed ' + round(r.c, 3) + ', more than the final quantity ' + round(x.fin, 3)); if (r.p > r.c + t) add('bad', x, 'Certified more than claimed'); if (r.c > r.a + t) add('warn', x, 'Over-claimed by ' + round(r.c - r.a, 3)); else if (r.a > r.c + t) add('info', x, 'Under-claimed by ' + round(r.a - r.c, 3)); if (r.c < num(prev[x.b.id]) - t) add('warn', x, 'Claimed less than in the valuation before'); if (x.b.vo && (!vo[x.b.vo] || vo[x.b.vo].st !== 'Approved') && r.c) add('bad', x, 'Variation not approved yet');
    var k = String(x.b.d).toLowerCase().replace(/\W+/g, ' ').trim() + '|' + x.b.u + '|' + (x.b.loc || '') + '|' + (x.b.ref || ''); if (seen[k] && r.c) add('warn', x, 'The same item is claimed twice'); seen[k] = 1; });
  var cq = latest(job, 'c', vid); (job.bill || []).forEach(function (b) { if (b.vo && vo[b.vo] && vo[b.vo].st === 'Rejected' && num(cq[b.id])) add('bad', P.I[b.id], 'Variation rejected: what is claimed on it counts for nothing'); }); return L;
}
/* Material used against what the work done should have used. stock: {res, k: open | in | tin | tout | ret | close, q}. Waste already in the worksheets is shown apart, not added again. */
function reconcile(job, P, vid) {
  var pr = progress(job, P, vid), v = (job.vals || []).filter(function (x) { return x.id === vid; })[0], D = v ? toDay(v.d) : null, S = {};
  (job.stock || []).forEach(function (s) { if (!s.res) return; var o = S[s.res] || (S[s.res] = {open: 0, in: 0, tin: 0, tout: 0, ret: 0, close: null, cd: null}), d = toDay(s.d); if (D != null && d != null && d > D) return; if (s.k === 'close') { if (o.cd == null || d >= o.cd) { o.close = num(s.q); o.cd = d; } } else o[s.k || 'in'] += num(s.q); });
  return (job.res || []).filter(function (r) { return r.code && S[r.code]; }).map(function (r) { var s = S[r.code], u = pr.res[r.id] || {q: 0, c: 0, w: 0}, used = s.open + s.in + s.tin - s.tout - s.ret - num(s.close), rate = P.res(r.code).rate; return {r: r, s: s, used: used, theo: u.q - u.w, waste: u.w, allow: u.q, excess: used - u.q, value: (used - u.q) * rate, counted: s.close != null}; });
}
/* The general mark-up that brings the tender to a wanted total (items and trades with their own mark-up, and fixed rates, stay as they are). */
function target(job, want) { var at = function (m) { var j = Object.assign({}, job, {mk: Object.assign({}, job.mk, {all: m})}); return price(j).sell; }, a = -99, b = 1000, lo = at(a), hi = at(b); if (hi - lo < 0.01 || want < lo || want > hi) return null; for (var i = 0; i < 60; i++) { var m = (a + b) / 2; if (at(m) < want) a = m; else b = m; } return round((a + b) / 2, 4); }

/* ---------- subcontractors ---------- */
function subcert(job, sub, cid) {
  var C = sub.certs || [], ix = C.map(function (c) { return c.id; }).indexOf(cid); if (ix < 0) return null; var val = sum(sub.lines || [], function (l) { return num(l.q) * num(l.r); });
  var one = function (i) {
    if (i < 0) return {work: 0, extra: 0, contra: 0, mos: 0, ret: 0, adv: 0, gross: 0, net: 0}; var q = {}, o = {}; for (var j = 0; j <= i; j++) for (var k in C[j].q || {}) if (has(C[j].q[k])) q[k] = num(C[j].q[k]);
    o.work = sum(sub.lines || [], function (l) { return num(q[l.id]) * num(l.r); }); o.extra = o.contra = 0; for (j = 0; j <= i; j++) (C[j].adj || []).forEach(function (a) { if (a.t === 'contra') o.contra += num(a.amt); else o.extra += num(a.amt); });
    o.mos = num(C[i].mos); o.gross = o.work + o.extra + o.mos; o.ret = (o.work + o.extra) * num(sub.ret) / 100 * (1 - num(C[i].rel) / 100); o.adv = Math.min(num(sub.adv), (o.work + o.extra) * num(sub.advRec) / 100); o.net = o.gross - o.contra - o.ret - o.adv; o.q = q; return o;
  };
  var now = one(ix), pre = one(ix - 1); return {c: C[ix], now: now, pre: pre, due: now.net - pre.net, value: val};
}
/* What the estimate allows for one unit of a subcontract's line. A labour-only subcontract is held against the labour in the rate, not against all of it: sub.ty lists the types it covers (blank: all). */
function subAllow(P, sub, l) { var x = P.I[l.i]; return !x ? null : sub.ty ? sum(String(sub.ty).split(','), function (t) { return num(x.types[t]); }) : x.net; }
/* What is owed on each subcontract against what the estimate allows for the same work. */
function liability(job, P, vid) {
  var act = latest(job, 'a', vid), cl = latest(job, 'c', vid); return (job.subs || []).map(function (s) {
    var L = s.certs || [], last = L.length ? subcert(job, s, L[L.length - 1].id) : null, o = {s: s, value: 0, budget: 0, cert: last ? last.now.work + last.now.extra : 0, net: last ? last.now.net : 0, done: 0, allow: 0};
    (s.lines || []).forEach(function (l) { var x = P.I[l.i], q = num(l.q), a = x ? Math.min(q, num(has(act[l.i]) ? act[l.i] : cl[l.i])) : 0; o.value += q * num(l.r); o.done += a * num(l.r); if (x) { o.budget += q * subAllow(P, s, l); o.allow += a * subAllow(P, s, l); } }); o.owed = o.done - o.cert; o.gain = o.budget - o.value; return o; });
}

/* ---------- cost against allowable, earned value ---------- */
function groupKey(x, by) { return by === 'code' ? x.b.cc || '' : by === 'loc' ? x.b.loc || '' : by === 'trade' ? x.b.t || '' : ''; }
/* by: 'type' (with what), 'code' (what), 'loc' (where) or 'trade'. Allowable is the net estimate at the actual quantities. */
function control(job, P, vid, by) {
  by = by || 'type'; var v = (job.vals || []).filter(function (x) { return x.id === vid; })[0], D = v ? toDay(v.d) : null, G = {}, g = function (k) { return G[k] || (G[k] = {k: k, bac: 0, allow: 0, cost: 0, etc: null}); }, pr = progress(job, P, vid);
  P.items.forEach(function (x) { var a = pr.rows[x.b.id].a; if (by === 'type') { for (var t in x.types) if (x.types[t]) { g(t).bac += x.types[t] * x.fin; g(t).allow += x.types[t] * a; } } else { var e = g(groupKey(x, by)); e.bac += x.net * x.fin; e.allow += x.net * a; } });
  (job.costs || []).forEach(function (c) { var d = toDay(c.d); if (c.st === 'c' || (D != null && d != null && d > D)) return;   // an order placed is not yet a cost: it is counted when the bill is posted
    g((by === 'type' ? c.t : by === 'code' ? c.cc : by === 'loc' ? c.loc : c.tr) || '').cost += num(c.amt); });
  var R = Object.keys(G).sort().map(function (k) { var o = G[k]; o.var = o.allow - o.cost; o.cpi = o.cost ? o.allow / o.cost : null; o.left = o.bac - o.allow; o.eac = o.cost + (o.cpi && o.allow ? o.left / o.cpi : o.left); o.vac = o.bac - o.eac; return o; });
  var T = {bac: 0, allow: 0, cost: 0, eac: 0}; R.forEach(function (o) { for (var k in T) T[k] += o[k]; }); T.var = T.allow - T.cost; T.vac = T.bac - T.eac; return {rows: R, T: T, D: D, pr: pr};
}
/* Planned (the frozen base forecast), earned and actual cost at each valuation date. */
function earned(job, P) {
  var B = job.base, bac = sum(P.items, function (o) { return o.net * o.fin; }), pvAt = function (d) { if (!B) return null; var t = 0; B.months.forEach(function (m, i) { var e = nextMonth(m); if (e <= d + 1) t += B.net[i]; else if (m <= d) t += B.net[i] * (d + 1 - m) / (e - m); }); return t; };
  var pts = (job.vals || []).map(function (v) { var D = toDay(v.d), ev = progress(job, P, v.id).allow, ac = sum(job.costs || [], function (c) { var d = toDay(c.d); return c.st !== 'c' && (d == null || d <= D) ? num(c.amt) : 0; }), pv = pvAt(D);
    var cpi = ac ? ev / ac : null, spi = pv ? ev / pv : null, eac = cpi ? bac / cpi : null; return {v: v, D: D, pv: pv, ev: ev, ac: ac, cv: ev - ac, sv: pv == null ? null : ev - pv, cpi: cpi, spi: spi, eac: eac, etc: eac == null ? null : eac - ac, vac: eac == null ? null : bac - eac, tcpi: bac - ac > 0 ? (bac - ev) / (bac - ac) : null}; });
  return {bac: bac, pts: pts, base: B};
}
function freezeBase(job, F, P) { return {at: toISO(Math.floor(Date.now() / DAY)), months: F.months.map(function (m) { return m.s; }), sell: F.sell.slice(), net: F.net.slice(), tot: P.sell, acts: Object.keys(P.sch.A).reduce(function (o, id) { var n = P.sch.A[id]; if (n.es != null) o[id] = [n.es, n.ef]; return o; }, {})}; }

/* ---------- checks before a tender goes out ---------- */
function checks(job, P, F) {
  var L = [], add = function (lv, t, m, id) { L.push({lv: lv, t: t, m: m, id: id}); }, today = Math.floor(Date.now() / DAY), dup = {};
  P.errs.forEach(function (e) { add('bad', e.w, e.m, e.id); }); P.sch.errs.forEach(function (m) { add('bad', 'Programme', m); });
  P.items.forEach(function (o) { var n = (o.b.ref ? o.b.ref + ' ' : '') + String(o.b.d || '').slice(0, 70); if (!o.priced) add('bad', n, 'Not priced', o.b.id); if (!o.qty) add('warn', n, 'No quantity', o.b.id); if (o.qty < 0) add('bad', n, 'Negative quantity', o.b.id); if (o.priced && !o.net) add('warn', n, 'Net rate is zero', o.b.id); if (o.mk > 60 || o.mk < 0) add('warn', n, 'Mark-up is ' + round(o.mk, 1) + ' %', o.b.id); if (o.meas != null && has(o.b.qty) && Math.abs(o.meas - o.qty) > 0.0005) add('info', n, 'Billed ' + round(o.qty, 3) + ', measured ' + round(o.meas, 3) + ' (difference ' + round(o.meas - o.qty, 3) + ')', o.b.id);
    var dk = String(o.b.d).toLowerCase().replace(/\W+/g, ' ').trim() + '|' + o.b.u + '|' + (o.b.loc || ''); if (o.b.d && dup[dk]) add('info', n, 'Same description and unit as ' + (dup[dk] || 'another item'), o.b.id); dup[dk] = dup[dk] || o.b.ref || 'another item'; if (!o.b.t) add('warn', n, 'No trade', o.b.id); if (o.b.m === 'plug') add('info', n, 'Priced with a lump rate: no resources behind it', o.b.id); if (o.fixed && Math.abs(o.sell - o.calc) > 0.005) add('info', n, 'Selling rate fixed at ' + o.sell + ' (worked out: ' + o.calc + ')', o.b.id); });
  (job.res || []).forEach(function (r) { if (r.ws || !P.use[r.id]) return; if (!num(r.rate)) add('bad', r.code + ' ' + r.d, 'Resource used with no rate'); else if (!r.src || !r.date) add('warn', r.code + ' ' + r.d, 'Rate has no dated source'); else if (today - toDay(r.date) > 30) add('info', r.code + ' ' + r.d, 'Rate is ' + (today - toDay(r.date)) + ' days old (' + fmtDate(r.date) + ')'); });
  if (F && (job.acts || []).length) F.un.forEach(function (u) { add('warn', (u.o.b.ref || '') + ' ' + String(u.o.b.d || '').slice(0, 70), round(u.pc, 1) + ' % not on the programme', u.o.b.id); });
  return L;
}

return {num: num, has: has, uid: uid, round: round, sum: sum, byId: byId, toDay: toDay, toISO: toISO, fmtDate: fmtDate, monthStart: monthStart, nextMonth: nextMonth, monthName: monthName, calc: calc, newJob: newJob, dimRow: dimRow, dimTotals: dimTotals, names: names, kgFt: kgFt, barRow: barRow, billChecks: billChecks, reconcile: reconcile, target: target,
  worksheet: worksheet, resources: resources, price: price, adjudicate: adjudicate, calendar: calendar, schedule: schedule, firstDay: firstDay, lastDay: lastDay, subAllow: subAllow, forecast: forecast, latest: latest, cashflow: cashflow, valuation: valuation, progress: progress, subcert: subcert, liability: liability, control: control, earned: earned, freezeBase: freezeBase, checks: checks};
});
