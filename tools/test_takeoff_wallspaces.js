#!/usr/bin/env node
/* Unit tests of takeoff/walls.js (which side of a wall is outside, one face one wall, stairs, walls in the open) — plain Node, no browser:

     node tools/test_takeoff_wallspaces.js

   Small plans drawn by hand, 10 points a foot. */
const fs = require("fs"), path = require("path"), {pathToFileURL} = require("url");
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? "  ✓ " : "  ✗ ") + m); };
(async () => {
  const file = path.join(__dirname, "..", "takeoff", "walls.js"); let M; try { M = await import(pathToFileURL(file).href); } catch (e) { M = await import("data:text/javascript," + encodeURIComponent(fs.readFileSync(file, "utf8"))); }
  const k = 10, px = 0.25 * k, run = (t, x0, y0, x1, y1) => ({t: t / 12, a: [x0 * k, y0 * k], b: [x1 * k, y1 * k]}), len = r => Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]) / k, sum = L => +L.reduce((a, r) => a + len(r), 0).toFixed(2);
  const W = 240, H = 160, g = {W, H, px, X0: 0, Y0: 0}, seed = (x, y, o) => Object.assign({x: x / 0.25, y: y / 0.25}, o || {}), at = (st, x, y) => st[Math.floor(y / 0.25) * W + Math.floor(x / 0.25)];

  console.log("clearance: the distance to the nearest wall");
  { const b = new Uint8Array(20 * 9); for (let x = 0; x < 20; x++) b[x] = b[8 * 20 + x] = 1; const D = M.clearance(b, 20, 9); ok(D[4 * 20 + 10] === 16 && D[1 * 20 + 3] === 1 && D[5] === 0, "a passage 7 cells wide: 4² in its middle, 1 beside the wall, 0 on it (" + [D[90], D[23], D[5]] + ")"); }

  console.log("spaces: inside and outside");
  /* a flat 30 × 20 ft at (10, 10); an 8 ft gap (a wide window) in its right wall */
  const shell = [run(8, 10, 10, 40, 10), run(8, 10, 10, 10, 30), run(8, 10, 30, 40, 30), run(8, 40, 10, 40, 14), run(8, 40, 26, 40, 30)];
  { const bar = M.barriers(shell, k, g), st = M.spaces(bar, W, H, [seed(25, 20)]); ok(at(st, 25, 20) === 1 && at(st, 38, 12) === 1, "a room with its name in it is inside, though its window side is open"); ok(at(st, 50, 20) === 2 && at(st, 5, 5) === 2, "the sheet around it is outside"); ok(at(st, 25, 10) === 0, "a wall is neither");
    const s2 = M.spaces(bar, W, H, [seed(11, 11.2)]); ok(at(s2, 25, 20) === 1, "…and the same with the name written close to a wall");
    const s3 = M.spaces(bar, W, H, []); ok(at(s3, 25, 20) === 2, "without a name the open comes in by the gap"); }
  { const box = shell.slice(0, 3).concat([run(8, 40, 10, 40, 30)]), bar = M.barriers(box, k, g);
    ok(at(M.spaces(bar, W, H, []), 25, 20) === 3, "a closed space with no name is neither"); ok(at(M.spaces(bar, W, H, [seed(25, 20, {out: true})]), 25, 20) === 2, "a closed space named BALCONY is outside");
    ok(at(M.spaces(bar, W, H, [seed(25, 20, {out: true, weak: true})]), 25, 20) === 2, "a void alone in its space is outside"); ok(at(M.spaces(bar, W, H, [seed(20, 20, {out: true, weak: true}), seed(30, 20)]), 25, 20) === 1, "a double height over a room with a name is inside");
    const L = M.lone(M.spaces(bar, W, H, []), W, H); ok(L.info.length === 1 && L.info[0].n > 6000 && L.info[0].n < 9000, "…found as one space (" + L.info.map(i => i.n) + " cells of 0.0625 Sft)"); }

  console.log("one face, one wall");
  { const one = M.oneFaceOnce([run(8, 0, 10, 20, 10), run(4, 0, 9.83, 20, 9.83)], k); ok(one.length === 1 && Math.round(one[0].t * 12) === 8, "a line drawn inside an 8\" wall makes no 4\" wall beside it");
    /* two 4" walls with a 4" gap: lines at 0, 4, 8, 12 */
    const y = i => 10 + i / 12, dbl = M.oneFaceOnce([run(8, 0, y(4), 20, y(4)), run(8, 0, y(8), 20, y(8)), run(4, 0, y(2), 20, y(2)), run(4, 0, y(6), 20, y(6)), run(4, 0, y(10), 20, y(10)), run(12, 0, y(6), 20, y(6))], k);
    ok(dbl.length === 2 && dbl.every(r => Math.round(r.t * 12) === 4) && Math.abs(Math.abs(dbl[0].a[1] - dbl[1].a[1]) / k - 8 / 12) < 0.01, "a double wall (lines at 0, 4, 8, 12) is its two 4\" walls, not an 8\" or a 12\" (" + dbl.map(r => Math.round(r.t * 12) + "\"").join(" + ") + ")");
    const part = M.oneFaceOnce([run(8, 0, 10, 20, 10), run(4, 15, 10.17, 30, 10.17)], k); ok(Math.abs(sum(part.filter(r => r.t > 0.5)) - 20) < 0.01 && Math.abs(sum(part.filter(r => r.t < 0.5)) - 10) < 0.01, "a 4\" wall going on from an 8\" one is measured from where the 8\" ends (" + sum(part.filter(r => r.t < 0.5)) + " ft)");
    const far = [run(8, 0, 10, 20, 10), run(8, 0, 14, 20, 14), run(8, 5, 0, 5, 9)]; ok(M.oneFaceOnce(far, k).length === 3, "walls apart, and walls across, are all kept"); }

  console.log("a run cut where its type changes");
  { const c = (s, l) => M.stretches([...s].map(x => x === "." ? null : +x), l).map(q => q.c + ":" + q.from + "-" + q.to).join(" ");
    ok(c("1111100000000", 3) === "1:0-5 0:5-13", "5 ft on a balcony, 8 ft beyond it"); ok(c("0000100000", 3) === "0:0-10", "one odd foot changes nothing"); ok(c("..111...", 3) === "1:0-8", "feet that say nothing go with their neighbours"); ok(c("1", 3) === "1:0-1", "a short run stays whole"); ok(c("....", 3) === "0:0-4", "nothing known: internal"); }

  console.log("stairs by their treads");
  { const S = []; for (let i = 0; i < 10; i++) S.push([50, 100 + i * 10, 90, 100 + i * 10]); const f = M.stairs(S, k); ok(f.length === 1 && Math.abs(f[0][0] - 70) < 1 && f[0][1] > 130 && f[0][1] < 160, "ten 4 ft lines 12\" apart are a flight (" + JSON.stringify(f) + ")");
    ok(!M.stairs(S.slice(0, 5), k).length, "five are not"); ok(!M.stairs(S.map((q, i) => [q[0], 100 + i * 4, q[2], 100 + i * 4]), k).length, "lines 5\" apart (a grille) are not"); ok(!M.stairs(S.map((q, i) => [q[0], 100 + i * i * 2 + i * 8, q[2], 100 + i * i * 2 + i * 8]), k).length, "nor are lines at growing distances"); }

  console.log("walls with the open on both sides");
  { const front = run(8, 0, 20, 40, 20), side = run(4, 10, 14, 10, 19.8), ret = run(8, 10, 13.7, 11.5, 13.7), at2 = L => L.walls.length + " / " + L.parapets.length;
    ok(at2(M.openWalls([side], [front], k)) === "1 / 0", "a balcony's side wall, free where the railing starts, is a wall"); ok(at2(M.openWalls([side, ret], [front], k)) === "2 / 0", "…with a 1.5 ft return at its end too");
    ok(at2(M.openWalls([side, run(4, 10, 14, 22, 14), run(4, 22, 14, 22, 19.8)], [front], k)) === "0 / 3", "three sides closed on the building are a parapet"); ok(at2(M.openWalls([run(8, 0, 5, 40, 5)], [front], k)) === "0 / 1", "a long wall in the open is a parapet or a boundary wall");
    ok(at2(M.openWalls([Object.assign(run(8, 40, 20, 60, 20), {cont: true})], [front], k)) === "1 / 0", "…but the building's own wall carried on in line for 20 ft is a wall (a room open on one side)");
    ok(at2(M.openWalls([run(4, 10, 17.3, 10, 19.8), run(4, 10, 17.3, 13, 17.3), run(4, 13, 17.3, 13, 19.8)], [front], k)) === "3 / 0", "a closed box 2.5 ft deep on the building is a pipe shaft: walls");
    ok(at2(M.openWalls([run(8, 41, 10, 41, 18)], [front], k, p => p[1] < 105 || p[1] > 175)) === "0 / 1", "from column to column is a parapet"); }
  console.log("the walls' own pen on a page with no layers");
  { const S = [], line = (x0, y0, x1, y1, pen) => S.push([x0 * k, y0 * k, x1 * k, y1 * k, 0, 0, pen]), STD = [4, 4.5, 6, 8, 9, 12];
    for (let i = 0; i < 6; i++) { line(0, i * 12, 40, i * 12, 0); line(0, i * 12 + 8 / 12, 40, i * 12 + 8 / 12, 0); }   // six 8" walls, pen 0
    for (let i = 0; i < 12; i++) [0, 4, 8, 12].forEach(d => line(5, 3 + i * 5 + d / 12, 15, 3 + i * 5 + d / 12, 1));   // wardrobes and grilles: four lines 4" apart, pen 1
    for (let i = 0; i < 30; i++) line(20, 2 + i * 2.1, 26, 2 + i * 2.1, 2);   // single lines, pen 2
    const p = M.wallPens(S, k, STD); ok(p && [...p].join() === "0", "the pen of the clean pairs is the walls' (" + (p && [...p]) + ")");
    for (let i = 0; i < 3; i++) { line(50 + i * 5, 0, 50 + i * 5, 20, 3); line(50 + i * 5 + 4 / 12, 0, 50 + i * 5 + 4 / 12, 20, 3); }
    const p2 = M.wallPens(S, k, STD); ok(p2 && [...p2].sort().join() === "0,3", "…and a second pen as clean, the 4\" partitions', with it (" + (p2 && [...p2].sort()) + ")");
    ok(M.wallPens(S.map(q => q.slice(0, 6).concat([0])), k, STD) === null, "one pen for everything: nothing is told apart, all lines stay"); ok(M.wallPens(S.slice(0, 2), k, STD) === null, "too little drawn to say: all lines stay"); }
  console.log("the walls that may have been missed");
  { const p = (t, x0, y0, x1, y1, why) => ({t, a: [x0 * k, y0 * k], b: [x1 * k, y1 * k], why}), say = L => L.map(m => m.ft.toFixed(2) + " " + m.why).join(", ");
    ok(say(M.missedWalls([p(0.67, 0, 0, 20, 0, "alone")], [p(0.67, 0, 0, 12, 0)], k)) === "7.90 alone", "only the part no wall covers: 20 ft less the 12 taken (" + say(M.missedWalls([p(0.67, 0, 0, 20, 0, "alone")], [p(0.67, 0, 0, 12, 0)], k)) + ")");
    ok(say(M.missedWalls([p(0.33, 0, 9, 12, 9, "set"), p(0.33, 1, 9, 9, 9, "alone"), p(0.33, 0, 20, 1.5, 20, "alone"), p(0.33, 0, 30, 15, 30, "rail")], [], k)) === "15.00 rail, 12.00 set", "each place once, under 2 ft left out, the longest first");
    ok(M.missedWalls([p(0.5, 0, 0.585, 20, 0.585, "width")], [p(0.67, 0, 0, 20, 0)], k).length === 0, "two lines one of which is a wall's own face are the space beside that wall, not a second wall");
    const G = [{u: [1, 0], n: [0, 1], L: [{o: 0, t0: 0, t1: 5 * k}, {o: 0, t0: 5.05 * k, t1: 10 * k}, {o: 0.54 * k, t0: 0, t1: 10 * k}, {o: 3 * k, t0: 0, t1: 10 * k}]}], q = M.loosePairs(G, k);
    ok(q.length === 1 && Math.abs(q[0].t - 0.54) < 1e-6 && Math.abs(q[0].b[0] - q[0].a[0] - 10 * k) < 1e-6 && Math.abs(q[0].a[1] - 0.27 * k) < 1e-6, "a pair 6 1/2\" apart, one face drawn in two pieces: one candidate 10 ft long on its centre line"); }
  console.log("lintels");
  { const R = M.lintelRows([{mark: "D4", w: 2.5, t: 0.33, nos: 63}, {mark: "D2", w: 3.5, t: 0.67, nos: 44}, {mark: "D2", w: 3.5, t: 0.67, nos: 1}, {mark: "D2", w: 3.5, t: 0.33, nos: 39}, {mark: "W9", w: 13, t: 0.67}, {mark: "X", w: 0, t: 0.67}]), f = (m, t) => R.find(r => r.mark === m && r.t === t);
    ok(R.length === 4 && f("D2", 0.67).nos === 45 && f("D2", 0.67).L === 6.5 && f("D2", 0.67).D === 1 && f("D4", 0.33).L === 5.5, "by mark, width and wall: D2 in 8\" 44 + 1 = 45 Nos × 6.50 × 0.67 × 1.00, D4 in 4\" 63 Nos × 5.50 × 0.33 × 1.00");
    ok(Math.abs(f("D2", 0.33).cft - 39 * 6.5 * 0.33) < 0.001 && f("W9", 0.67).D === 0 && f("W9", 0.67).cft === 0, "39 × 6.5 × 0.33 = 83.655 cft; one 16 ft long has no depth of its own: to be given");
    ok([4, 4.01, 8, 8.01, 15, 15.01].map(M.lintelDepth).join() === "0.75,1,1,1.25,1.25,0", "depth 0.75 up to 4 ft long, 1.00 up to 8, 1.25 up to 15"); }
  console.log("one wall picked, and the walls joined to it");
  { const r = (x0, y0, x1, y1) => ({a: [x0 * k, y0 * k], b: [x1 * k, y1 * k]}), t = 0.67, ft = q => q.pts.reduce((a, p, i) => i ? a + Math.hypot(p[0] - q.pts[i - 1][0], p[1] - q.pts[i - 1][1]) : 0, 0) / k;
    const box = [r(0, 0, 40, 0), r(40, 0.3, 40, 30), r(40, 30, 0, 30), r(0, 30, 0, 0.2), r(20, 0, 20, 30)];
    ok(M.runAt(box, [10 * k, 0.33 * k], t, k) === 0 && M.runAt(box, [20 * k, 12 * k], t, k) === 4 && M.runAt(box, [10 * k, 5 * k], t, k) === -1, "a point on a face picks its wall; one in the room picks none");
    const c = M.connected(box, 0, t, k); ok(c.closed && c.pts.length === 4 && c.of.length === 4, "round the four outer walls and back: closed, 4 corners, the cross wall left out (" + JSON.stringify([c.closed, c.pts.length, c.of]) + ")");
    const L = [r(0, 0, 10, 0), r(10.2, 0.1, 10.2, 8), r(0, 20, 30, 20), r(10.2, 8, 10.2, 19.7)], q = M.connected(L, 0, t, k); ok(!q.closed && q.pts.length >= 3 && Math.abs(ft(q) - (10.2 + 19.7)) < 0.05 && q.of.length === 3, "an L that ends against another wall's side stops there: 10.20 + 19.70 = 29.90 ft (" + ft(q).toFixed(2) + ")");
    ok(ft(M.connected(L, 2, t, k)) === 30, "a wall with nothing at its ends is itself"); }
  console.log("walls cut at columns and RCC walls");
  { const B = (x0, y0, x1, y1, how, look, lay) => ({P: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => [p[0] * k, p[1] * k]), mn: Math.min(x1 - x0, y1 - y0) * k, mx: Math.max(x1 - x0, y1 - y0) * k, how, look: look || "", lay: !!lay});
    const cols = [10, 20, 30].map(x => B(x, -0.5, x + 1, 1.5, "solid", "s1")), w = {t: 0.67, a: [0, 0], b: [40 * k, 0]}, ft = L => L.map(p => (Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) / k).toFixed(2)).join(" ");
    const C = M.concrete(cols.concat([B(34, -0.33, 38, 0.33, "solid", "s1"), B(1, -0.33, 9, 0.33, "solid", "s7")]), k);
    ok(C.length === 4 && ft(M.cutAt(w, C, k)) === "10.00 9.00 9.00 3.00 2.00", "three solid columns and an RCC wall in the same fill cut the wall; a masonry wall with a fill of its own does not (" + ft(M.cutAt(w, C, k)) + ")");
    ok(M.concrete(cols.slice(0, 2), k).length === 0, "two boxes filled alike say nothing of what the fill is: nothing is cut");
    const E = M.concrete([B(10, -0.6, 12, 0.6, "outline"), B(20, -0.33, 22, 0.33, "outline"), B(30, -0.33, 33, 0.33, "outline", "", true)], k); ok(ft(M.cutAt(w, E, k)) === "10.00 18.00 7.00", "an empty outline wider than the wall is a column, one as wide as the wall is not — unless its layer says so (" + ft(M.cutAt(w, E, k)) + ")");
    const tri = Object.assign(B(5, -1, 9, 1, "solid", "s1"), {P: [[5 * k, -k], [9 * k, k], [5 * k, k]]}); ok(ft(M.cutAt({t: 0.67, a: [0, 0], b: [10 * k, 0]}, M.concrete(cols.concat([tri]), k), k)) === "5.00 3.00", "an outline not square to the wall: cut where the centre line is inside it");
    const same = M.cutAt(w, [], k); ok(same.length === 1 && same[0].a === w.a && same[0].b === w.b, "no concrete: the wall itself, untouched");
    const sq = [[0, 0], [40, 0], [40, 30], [0, 30]].map(p => p.map(v => v * k)), say = L => L.map(c => c.pts.length + (c.closed ? "c" : "")).join(" "), c1 = [B(-0.5, -0.5, 0.5, 0.5, "solid", "s", true)], c2 = [B(39, -1, 41, 1, "solid", "s", true)], c3 = [B(18, -0.5, 20, 0.5, "solid", "s", true)];
    ok(say(M.cutChain(sq, true, 0.67, [], k)) === "4c" && say(M.cutChain(sq, true, 0.67, c1, k)) === "5" && say(M.cutChain(sq, true, 0.67, c2, k)) === "5" && say(M.cutChain(sq, true, 0.67, c3, k)) === "6" && say(M.cutChain(sq, true, 0.67, c1.concat(c2), k)) === "2 4", "walls round four corners: whole with no column, one open line round from a column at a corner or in a side, two lines between two corners");
    ok(say(M.cutChain([[0, 0], [5 * k, 0]], false, 0.67, [B(-1, -1, 6, 1, "solid", "s", true)], k)) === "2", "a wall wholly in concrete, picked on purpose, stays as it is");
    const P = B(0, 0, 1.5, 3).P, ln = (x0, y0, x1, y1, pen) => [x0 * k, y0 * k, x1 * k, y1 * k, 0, 0, pen], duct = [ln(0.33, 0.33, 1.17, 0.33, 4), ln(1.17, 0.33, 1.17, 2.67, 4), ln(1.17, 2.67, 0.33, 2.67, 4), ln(0.33, 2.67, 0.33, 0.33, 4)];
    ok(M.hatchPen(duct, P, k) === null && M.hatchPen(duct.concat([0.5, 1, 1.5].map(y => ln(0, y, 1, y + 1, 9))), P, k) === 9 && M.hatchPen(Array.from({length: 9}, (_, i) => ln(0.1 * i, 1, 0.1 * i + 0.05, 1.05, 6)), P, k) === 6, "a duct's inner face is no hatch; three slanted lines are, and so are nine specks"); }
  console.log("brick or block");
  { const L = a => a.map(s => ({s})), said = a => M.masonrySaid(L(a)), m = a => said(a).map(x => x.mat + x.t_in).join(" ");
    ok(m(['9" THICK BRICK WALL', "BRICK MASONRY 1:5", '4½" BRICK', '230 MM THK. BRICK WORK', '4 1/2" THK BRICK PARTITION']) === "brick9 brick0 brick4.5 brick9 brick4.5", "brick, with the thickness written: " + m(['9" THICK BRICK WALL', "BRICK MASONRY 1:5", '4½" BRICK', '230 MM THK. BRICK WORK', '4 1/2" THK BRICK PARTITION']));
    ok(m(['8" THK. HOLLOW BLOCK', "SOLID CONCRETE BLOCK", '4" BLOCK MASONRY', "BLOCK WORK 1:6", "C.C. BLOCK WALL", "AAC BLOCK"]) === "block8 block0 block4 block0 block0 block0", "block: " + m(['8" THK. HOLLOW BLOCK', "SOLID CONCRETE BLOCK", '4" BLOCK MASONRY', "BLOCK WORK 1:6", "C.C. BLOCK WALL", "AAC BLOCK"]));
    ok(m(["BRICK BALLAST 3\"", '3" BRICK SOLING', "BLOCK A", "BLOCK-B GROUND FLOOR PLAN", "CONCRETE BLOCK PAVING", "BRICK PAVING", "9\" WIDE CHAJJA", "MESH WALL", "BRICK OR BLOCK MASONRY"]) === "", "ballast, soling, paving, a building's Block A, and a line naming both say nothing (" + m(["BRICK BALLAST 3\"", '3" BRICK SOLING', "BLOCK A", "BLOCK-B GROUND FLOOR PLAN", "CONCRETE BLOCK PAVING", "BRICK PAVING", "9\" WIDE CHAJJA", "MESH WALL", "BRICK OR BLOCK MASONRY"]) + ")");
    const a = M.masonryOf(said(["BRICK MASONRY 1:5"]), [[8, 900]]), b = M.masonryOf(said(['9" BRICK WALL', '4" BLOCK WALL']), []), c = M.masonryOf([], [[9, 300], [4.5, 200], [6, 20]]), d = M.masonryOf([], [[8, 100], [9, 100]]), e = M.masonryOf([], [[4, 100], [8, 200]]);
    ok(a.mat === "brick" && a.why === "said" && a.of(0.67) === "brick", "one material named: every wall, whatever its thickness");
    ok(b.mat === "both" && b.of(0.75) === "brick" && b.of(0.33) === "block" && b.of(0.33, "h3") === "block", "two named, told apart by the thickness written");
    ok(c.mat === "brick" && c.why === "drawn" && e.mat === "block" && e.why === "drawn" && d.why === "", "nothing said: walls drawn 9\" and 4 1/2\" suggest brick, 4\" and 8\" block; a mixture is asked");
    const h = said(["BRICK WALL", "BLOCK WALL"]); h[0].look = "h4"; h[1].look = "s2"; const q = M.masonryOf(h, []), h2 = said(["BRICK WALL", "BLOCK WALL"]); h2[0].look = "h4"; h2[1].look = ""; const q2 = M.masonryOf(h2, []); ok(q2.of(0.67, "") === "block" && q2.of(0.67, "h4") === "brick" && q.mat === "both" && q.of(0.67, "h4") === "brick" && q.of(0.67, "s2") === "block" && M.masonryOf(said(["BRICK WALL", "BLOCK WALL"]), []).why === "", "two named without a thickness: by the swatch beside each; with no swatch either it is asked"); }
  console.log("walls on a scan");
  { const H = new Map(); for (let b = 14; b <= 96; b++) H.set(b, 10); [[16, 120], [15, 70], [17, 60], [32, 200], [33, 150], [31, 90]].forEach(([b, v]) => H.set(b, v)); const P = M.scanPeaks(H).map(q => (q.b / 4).toFixed(1));
    ok(P.length === 2 && Math.abs(P[0] - 8) < 0.15 && Math.abs(P[1] - 4) < 0.15, "two thicknesses, each spread over an inch: " + P.join('" and ') + '" (8" and 4")');
    const F = new Map(); for (let b = 14; b <= 96; b++) F.set(b, 10 + b % 3); ok(M.scanPeaks(F).length === 0, "furniture gives every spacing alike: no thickness stands out");
    const r = (x0, y0, x1, y1) => ({a: [x0 * k, y0 * k], b: [x1 * k, y1 * k]}), L = [r(0, 0, 40, 0), r(0, 0, 0, 20), r(40, 0, 40, 20), r(10, 1.5, 16, 1.5), r(20, 1.5, 32, 1.5), r(20, 10, 22, 10), r(25, 10, 29, 10), r(10, 0, 10, 8), r(16, 0, 16, 8)].map(q => Object.assign(q, {t: 0.67}));
    ok([...M.looseOnScan(L, k)].sort((a, b) => a - b).join() === "5", "a 2 ft piece joined to nothing is furniture; a 12 ft wall, a 4 ft pier standing free and walls joined at both ends are not (" + [...M.looseOnScan(L, k)].join() + ")");
    const S = [r(0, 0, 40, 0), r(10, 1.5, 16, 1.5), r(20, 8, 26, 8), r(0, 20, 5, 20)].map(q => Object.assign(q, {t: 0.67})); ok([...M.looseOnScan(S, k)].join() === "1", "a counter's front 1.5 ft from a wall is furniture; the same length 8 ft away is a wall (" + [...M.looseOnScan(S, k)].join() + ")"); }
  console.log("a pergola beside the building");
  { const r = (x0, y0, x1, y1, t) => ({a: [x0 * k, y0 * k], b: [x1 * k, y1 * k], t: t || 0.33}), wall = r(0, 6.33, 40, 6.33, 0.67), rungs = Array.from({length: 12}, (_, i) => r(3 + 2 * i, -0.8, 3 + 2 * i, 6)), rail = y => Array.from({length: 11}, (_, i) => r(3.17 + 2 * i, y, 4.83 + 2 * i, y)).concat([r(1.5, y, 2.83, y), r(25.17, y, 26.5, y)]);
    const L = [wall, r(10, 6.33, 10, 30), r(20, 6.33, 20, 30)].concat(rungs, rail(0), rail(5)), P = M.pergolas(L, k);
    ok(P.size === L.length - 3 && ![0, 1, 2].some(i => P.has(i)), `twelve slats and two rails in pieces are the pergola; the wall they run up to and the walls behind it are not (${P.size} of ${L.length - 3})`);
    const wc = [r(0, 0, 21, 0, 0.67)].concat(Array.from({length: 7}, (_, i) => r(3 * i + 1.5, 0.33, 3 * i + 1.5, 5.3))); ok(M.pergolas(wc, k).size === 0, "a row of WC cubicles at 3 ft against a wall is walls");
    const hall = [r(0, 0, 100, 0, 0.67)].concat(Array.from({length: 7}, (_, i) => r(12 * i + 5, -14, 12 * i + 5, 14))); ok(M.pergolas(hall, k).size === 0, "rooms at 12 ft on both sides of a long wall are walls");
    const odd = [r(0, 0, 40, 0)].concat([2, 4.5, 6, 9.8, 11, 15.2].map(x => r(x, -3, x, 3))); ok(M.pergolas(odd, k).size === 0, "crossings at uneven spacing are walls");
    const pairs = [2, 3.6, 8.3, 9.9].map(x => r(x, -2, x, 14, 0.67)).concat([0, 3.9, 8.5].map(y => r(0, y, 12, y))); ok(M.pergolas(pairs, k).size === 7 && M.pergolas(pairs.slice(0, 6), k).size === 0, "beams in pairs over three rails are a pergola, whatever their spacing; over two rails nothing is said"); }
  console.log("columns and RCC walls: outlines and centre lines");
  { const k = 10, S = P => P.map((p, i) => { const q = P[(i + 1) % P.length]; return [p[0] * k, p[1] * k, q[0] * k, q[1] * k]; }), B = (x, y, w, h) => S([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]), nr = (a, b) => Math.abs(a - b) < 1e-6;
    const F = s => M.rccFaces(s, k).map(f => ({A: f.A / k / k, T: f.T / k, h: f.holes.length, L: M.rccRuns(f, k).reduce((a, r) => a + r.L / k, 0)})).filter(f => f.T < 2.5), one = (s, A, L, h) => { const f = F(s); return f.length === 1 && nr(f[0].A, A) && nr(f[0].T, 1) && nr(f[0].L, L) && f[0].h === h; };
    ok(one(S([[0, 0], [10, 0], [10, 1], [1, 1], [1, 8], [0, 8]]), 17, 17, 0), "an L wall 1 ft thick, 10 and 8 ft outside: 17 ft, its corner once");
    ok(one([...B(0, 0, 23.5, 9), ...B(1, 1, 6.5, 7), ...B(8.5, 1, 6.5, 7), ...B(16, 1, 6.5, 7)], 75, 75, 3), "a lift core with three shafts: 23.5 × 9 − 3 × 6.5 × 7 = 75 Sft, 75 ft of 1 ft wall");
    ok(one(S([[0, 0], [10, 0], [10, 1], [5.5, 1], [5.5, 6], [4.5, 6], [4.5, 1], [0, 1]]), 15, 15, 0), "a T: the through wall 10 ft, the other 5 ft from its face");
    ok(one([...B(0, 0, 10, 1), ...B(0, 0, 10, 1), [20, 0, 70, 0]], 10, 10, 0), "drawn twice, counted once"); const two = F([...B(0, 0, 10, 1), ...B(10, 0, 1, 8)]); ok(two.length === 2 && nr(two[0].A + two[1].A, 18), "two walls sharing a side are two");
    ok(M.rccFaces([[0, 0, 100, 0], [100, 0, 100, 50]], k).length === 0 && nr(M.rccFaces([[0, 0, 100, 0], [100, 0, 100, 50]], k).open, 150), "lines that close nothing are no wall, and their length is told"); }
  console.log("a framing plan over a floor plan, and the beams over its walls");
  { const A = []; for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) A.push({x: i * 25, y: j * 20, a: 2, b: (i + j) % 3 ? 3 : 2}); const B = A.filter((_, i) => i % 7).map(p => ({...p, x: p.x + 312.4, y: p.y - 77.13})), nr = (a, b) => Math.abs(a - b) < 1e-6;
    const s = M.planShift(A, B); ok(s && s.n === 34 && nr(s.dx, 312.4) && nr(s.dy, -77.13) && M.planSure(s), "40 columns, six not drawn on the other plan: moved by 312.40, −77.13 ft, all 34 meet");
    const g = M.planShift(A, B.map(p => ({...p, a: p.a + 0.4, b: p.b + 0.4}))); ok(g && g.n === 34 && nr(g.dx, 312.4) && !g.sized, "the columns another size on that floor: lined up by their places");
    const U = A.map(p => ({...p, b: 2})), amb = M.planShift(U, U.filter(p => p.x >= 25)); ok(!M.planSure(amb), "one size, one bay cut off: it fits two ways, so it is not sure"); ok(M.planShift(A.slice(0, 2), B) === null, "two columns line nothing up");
    const w = [{a: [0, 0], b: [20, 0], t: 0.667}, {a: [0, 10], b: [20, 10], t: 0.333}, {a: [5, 0], b: [5, 10], t: 0.333}], R = M.beamsOnWalls(w, [{a: [2, 0.1], b: [18, 0.1], w: 1, d: 1.75}, {a: [10, 0], b: [19, 0], w: 1, d: 2.5}, {a: [0, 10.8], b: [20, 10.8], w: 1, d: 1.75}]), of = j => R.filter(r => r.j === j);
    ok(R.length === 2 && nr(of(1)[0].L, 9) && nr(of(0)[0].L, 8), "two beams over one wall: the deeper has its 9 ft, the other the 8 ft left of its 16 — no foot twice"); ok(!R.some(r => r.i > 0), "a beam beside a wall, or across it, is not over it"); }
  console.log(fails ? `\n${fails} of ${n} FAILED` : `\nall ${n} passed`); process.exit(fails ? 1 : 0);
})();
