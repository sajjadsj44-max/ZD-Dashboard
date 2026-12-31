/* takeoff/revise.js in plain Node: two issues of a sheet lined up by their grid, and what was not touched between them.
   node tools/test_takeoff_revise.js */
const path = require("path"), {pathToFileURL} = require("url");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };
const near = (a, b, t) => Math.abs(a - b) <= (t == null ? 0.01 : t);
(async () => {
  const R = await import(pathToFileURL(path.join(__dirname, "..", "takeoff", "revise.js")).href);
  const K = 9;   // points in a foot
  /* a sheet: grids 1-5 across, A-D down, a room, a wall, a door tag; f moves every point of it */
  const sheet = (o = {}) => {
    const T = [], S = [], gx = Object.assign({1: 0, 2: 15, 3: 30, 4: 42, 5: 60}, o.gx), gy = Object.assign({A: 0, B: 12, C: 24, D: 40}, o.gy), X = v => 150 + v * K, Y = v => 160 + v * K, tag = (s, x, y, h) => T.push({s, x: x - s.length * h * 0.3, y: y + h * 0.36, w: s.length * h * 0.6, h, r: 0});
    const line = (a, b, c, d) => S.push([a, b, c, d, 0]);
    Object.entries(gx).forEach(([n, v]) => { tag(n, X(v), 100, 10); line(X(v), 110, X(v), Y(40) + 40); });
    Object.entries(gy).forEach(([n, v]) => { tag(n, 90, Y(v), 10); line(100, Y(v), X(60) + 30, Y(v)); });
    const box = (x, y, w, h) => { line(X(x), Y(y), X(x + w), Y(y)); line(X(x + w), Y(y), X(x + w), Y(y + h)); line(X(x + w), Y(y + h), X(x), Y(y + h)); line(X(x), Y(y + h), X(x), Y(y)); };
    box(2, 2, 11, 9); box(17 + (o.wall || 0), 2, 11, 9);   // room 1, room 2 (moved by o.wall)
    tag("BED ROOM", X(7), Y(6), 6); tag(o.name || "LOUNGE", X(22), Y(6), 6); tag(o.door || "D1", X(5), Y(13), 5);
    line(X(4), Y(12.4), X(7), Y(12.4)); if (o.col) box(6, 5, 1, 1);
    if (o.words) o.words.forEach(([s, x, y]) => tag(s, X(x), Y(y), 6));
    const f = o.f || (p => p), g = s => { const a = f([s[0], s[1]]), b = f([s[2], s[3]]); return [a[0], a[1], b[0], b[1], s[4]]; };
    return {T: T.map(t => { const m = f(R.mid(t)); const h = t.h * (o.k || 1), w = t.w * (o.k || 1); return Object.assign({}, t, {h, w, x: m[0] - w / 2, y: m[1] + h * 0.36}); }), S: S.map(g), X, Y};
  };
  const A = sheet(), GA = R.gridOf(A.T, A.S, 1000, 700);
  ok(GA.x.map(q => q.n).join("") === "12345" && GA.y.map(q => q.n).join("") === "ABCD", "the grid is read: " + JSON.stringify(GA));
  ok(near(GA.x[1].v, 150 + 15 * K) && near(GA.y[3].v, 160 + 40 * K), "each grid line at its place");
  ok(!R.gridOf(A.T.filter(t => /ROOM|LOUNGE|D1/.test(t.s)), A.S, 1000, 700).x.length, "a room name or a door tag is not a grid");
  const up = (b, WB, HB) => R.lineUp({grid: GA, texts: A.T}, {grid: R.gridOf(b.T, b.S, WB || 1000, HB || 700), texts: b.T});

  /* moved on the sheet, drawn bigger, turned */
  let B = sheet({f: p => [p[0] + 33, p[1] - 21]}), T = up(B);
  ok(T && T.by === "grid" && T.k === 1 && T.rot === 0 && near(T.dx, 33) && near(T.dy, -21) && T.n === 9, "moved on the sheet: " + JSON.stringify(T));
  B = sheet({k: 1.5, f: p => [p[0] * 1.5 + 10, p[1] * 1.5 + 5]}); T = up(B, 1600, 1100);
  ok(T && near(T.k, 1.5, 1e-4) && near(T.dx, 10, 0.05) && near(T.dy, 5, 0.05), "at another scale: " + JSON.stringify(T));
  B = sheet({f: p => [700 - p[1], p[0]]}); T = up(B, 700, 1000);
  ok(T && T.rot === 1 && near(R.apply(T, [200, 300])[0], 400) && near(R.apply(T, [200, 300])[1], 200), "turned a quarter: " + JSON.stringify(T));
  const q = R.back(T, R.apply(T, [123, 456])); ok(near(q[0], 123) && near(q[1], 456), "there and back again");
  B = sheet({f: p => [1000 - p[0], 700 - p[1]]}); T = up(B); ok(T && T.rot === 2 && near(R.apply(T, [200, 300])[0], 800) && near(R.apply(T, [200, 300])[1], 400), "turned half round");

  /* a grid line moved by 6 inches, one added, one taken off */
  B = sheet({gx: {4: 42.5, 6: 72}, f: p => [p[0] + 12, p[1]]}); T = up(B);
  ok(T && near(T.dx, 12) && T.n === 8, "one grid line moved: the others carry it, " + JSON.stringify(T));
  ok(T && T.moved.length === 1 && T.moved[0].n === "4" && near(T.moved[0].by / K, 0.5), "and it is named with how far: " + JSON.stringify(T && T.moved));
  /* another building's sheet: not lined up */
  B = sheet({gx: {1: 0, 2: 11, 3: 19, 4: 37, 5: 44}, gy: {A: 0, B: 9, C: 29, D: 33}, name: "OFFICE"}); T = up(B); ok(!T, "another plan's grid does not fit: " + JSON.stringify(T));
  /* no grid: by the words on both */
  const w0 = [["KITCHEN", 30, 20], ["STORE", 44, 22], ["TERRACE", 50, 35], ["LOBBY", 12, 30], ["DUCT", 35, 31]], noG = o => { const s = sheet(o); s.T = s.T.filter(t => t.s.length > 1); return s; };
  const a2 = noG({words: w0}), b2 = noG({words: w0, name: "OFFICE", f: p => [p[0] - 40, p[1] + 18]}); T = R.lineUp({grid: {x: [], y: []}, texts: a2.T}, {grid: {x: [], y: []}, texts: b2.T});
  ok(T && T.by === "words" && near(T.dx, -40) && near(T.dy, 18) && T.k === 1, "no grid: lined up by the words, " + JSON.stringify(T));
  ok(!R.lineUp({texts: a2.T.slice(0, 2)}, {texts: b2.T.slice(0, 2)}), "two words are not enough");

  /* what was not touched */
  const cmp = (o, paths, r, inside) => { const b = sheet(Object.assign({f: p => [p[0] + 33, p[1] - 21]}, o)), t = up(b); return R.sameUnder(paths, {old: R.linesIx(A.S), neu: R.linesIx(b.S), T: t, r, tol: 0.08 * K, k: K, inside}); };
  const {X, Y} = A, room = (x, y, w, h) => [[X(x), Y(y)], [X(x + w), Y(y)], [X(x + w), Y(y + h)], [X(x), Y(y + h)], [X(x), Y(y)]], r1 = [room(2, 2, 11, 9)], r2 = [room(17, 2, 11, 9)];
  let c = cmp({}, r1, 0.4 * K); ok(c.same && c.off === 0 && c.all > 70, "nothing changed: the same, " + JSON.stringify([c.off, c.all]));
  c = cmp({wall: 0.25}, r2, 0.4 * K); ok(!c.same && c.off > 10, "a wall moved 3 inches is seen: " + c.off.toFixed(1) + " ft");
  c = cmp({wall: 0.25}, r1, 0.4 * K); ok(c.same, "the room beside it is still the same");
  c = cmp({wall: 0.04}, r2, 0.4 * K); ok(c.same, "half an inch is a drafting difference");
  c = cmp({col: 1}, r1, 0.4 * K); ok(c.same, "a new column in the middle is not on the outline");
  c = cmp({col: 1}, r1, 0.4 * K, r1[0]); ok(!c.same && c.inOff >= 3.5 && c.inOff <= 4.5, "but it is found inside the room: " + c.inOff);
  c = cmp({}, [[[X(50), Y(30)]]], 1.5 * K); ok(!c.ink && !c.same, "nothing drawn there: not called the same");

  /* a slanting line is in every cell it passes, the corners it only clips too */
  { const ln = [3, 5, 91, 47, 0], ix = R.linesIx([ln], 12); let miss = 0; for (let i = 0; i <= 2000; i++) { const x = 3 + 88 * i / 2000, y = 5 + 42 * i / 2000; if (!(ix.m.get(Math.floor(x / 12) + "," + Math.floor(y / 12)) || []).includes(0)) miss++; } ok(!miss, "a slanting line is found from any place on it: " + miss + " missed");
    const tilt = p => [p[0] * 0.8 - p[1] * 0.6, p[0] * 0.6 + p[1] * 0.8], W = [[0, 0], [900, 0]], S1 = [-4, 4].map(o => [...tilt([0, o]), ...tilt([900, o]), 0]), S2 = S1.map(q => [q[2], q[3], q[0], q[1], 0]);
    const c1 = R.sameUnder([W.map(tilt)], {old: R.linesIx(S1), neu: R.linesIx(S2), T: {k: 1, dx: 0, dy: 0, rot: 0}, r: 6, tol: 0.4, k: 9, along: true}); ok(c1.same && c1.off === 0, "a slanting wall drawn the other way round is the same: " + c1.off); }
  /* the hatch in a wall, on both sheets */
  { const H = Array.from({length: 40}, (_, i) => [i * 6, -4, i * 6 + 8, 4, 0]), h = R.hatchOf([[[0, 0], [240, 0]]], {old: R.linesIx(H), neu: R.linesIx(H.slice(0, 4)), T: {k: 1, dx: 0, dy: 0, rot: 0}, r: 6, k: 9}); ok(h[0] > 40 && h[1] < 6, "the hatch in it, before and now: " + h.map(x => x.toFixed(1)).join(" and ") + " ft"); }

  /* the words by a mark */
  const txt = (o, p, r) => { const b = sheet(Object.assign({f: q2 => [q2[0] + 33, q2[1] - 21]}, o)); return R.tagSame(p, r, A.T, b.T, up(b)); };
  ok(txt({}, [X(5), Y(12.6)], 2 * K).same, "a door with its tag as before");
  c = txt({door: "D2"}, [X(5), Y(12.6)], 2 * K); ok(!c.same && c.was === "D1" && c.now === "D2", "its tag changed: " + JSON.stringify(c));
  ok(txt({}, [X(50), Y(30)], 2 * K).same, "no tag on either sheet: nothing to say");
  console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
