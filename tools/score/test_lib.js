#!/usr/bin/env node
/* The scorer's own arithmetic, on shapes worked out by hand (plain Node, nothing else needed): node tools/score/test_lib.js */
const L = require("./lib.js"); let f = 0, n = 0; const ok = (c, m) => { n++; if (!c) f++; console.log((c ? "  ✓ " : "  ✗ ") + m); }, near = (a, b, t) => Math.abs(a - b) <= (t || 1e-6);
const S = (x0, y0, x1, y1, t) => ({a: [x0, y0], b: [x1, y1], t}), same = (x, y) => Math.abs(x.t - y.t) < 0.6, R = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

// lines: a 240" answer
let c = L.coverage([S(0, 0, 240, 0, 8)], [S(0, 2, 240, 2, 8)], 3, same); ok(near(c.hit, 240) && !c.miss.length, "a run 2\" beside the answer covers all of it");
c = L.coverage([S(0, 0, 240, 0, 8)], [S(0, 4, 240, 4, 8)], 3, same); ok(c.hit === 0 && near(c.miss[0].to - c.miss[0].from, 240), "4\" away: none");
c = L.coverage([S(0, 0, 240, 0, 8)], [S(0, 0, 240, 0, 4)], 3, same); ok(c.hit === 0, "the wrong thickness: none");
c = L.coverage([S(0, 0, 240, 0, 8)], [S(240, 1, 180, 1, 8), S(200, 0, 100, 0, 8)], 3, same); ok(near(c.hit, 140) && c.miss.length === 1 && near(c.miss[0].to, 100), "two runs that overlap, drawn the other way round: 140 of 240, the first 100 missed");
c = L.coverage([S(0, 0, 240, 0, 8)], [S(120, -50, 120, 50, 8)], 3, same); ok(c.hit === 0, "a wall across it is not it");
c = L.coverage([S(0, 0, 600, 600, 8)], [S(0, 3, 600, 603, 8)], 3, same); ok(near(c.hit, c.len, 5), "the same at 45°");
c = L.coverage([S(0, 0, 100000, 0, 8)], [S(500, 0, 99500, 0, 8)], 3, same); ok(near(c.hit, 99000), "a line longer than the grid's cells: 99,000 of 100,000");

// spans
let p = L.pairEnds([S(0, 0, 240, 0), S(0, 100, 240, 100)], [S(242, 1, -1, 0), S(0, 100, 250, 100)], 3); ok(p.length === 1 && p[0][0] === 0, "a span is found when both ends are within 3\", either way round; one end 10\" out is not");
p = L.pairEnds([S(0, 0, 240, 0), S(0, 1, 240, 1)], [S(0, 0.4, 240, 0.4)], 3); ok(p.length === 1 && p[0][0] === 0, "one run stands for one answer, the nearer");

// shapes
ok(near(L.shared(R(0, 0, 100, 100), R(50, 50, 100, 100)), 2500, 1), "two squares a quarter over each other share 2,500");
ok(near(L.shared([[0, 0], [100, 0], [0, 100]], R(0, 0, 100, 100)), 5000, 20), "a triangle in its square: 5,000");
ok(near(L.shared([[0, 0], [300, 0], [300, 100], [100, 100], [100, 300], [0, 300]], R(150, 150, 100, 100)), 0), "a square in the crook of an L shares nothing");
let q = L.pairShapes([R(0, 0, 100, 100)], [R(0, 0, 100, 95), R(0, 0, 100, 50)], 0.9); ok(q.length === 1 && q[0].j === 0 && near(q[0].share, 0.95, 0.001) && near(q[0].da, -500), "95 % of the larger: a match, 500 less");
q = L.pairShapes([R(0, 0, 100, 100)], [R(0, 0, 200, 100)], 0.9); ok(!q.length, "one twice the size holding all of it: no match");
q = L.pairShapes([R(0, 0, 18, 18)], [R(1, 0, 18, 18)], 0.9); ok(q.length === 1 && near(q[0].share, 17 / 18, 0.01), "a duct 1' 6\" square, 1\" out: 94 %");
const I = L.inside([[0, 0], [300, 0], [300, 100], [100, 100], [100, 300], [0, 300]]); ok((I[0] < 100 && I[1] < 300) || I[1] < 100, "a point inside an L is not in its crook (" + I.map(Math.round) + ")");

// openings, bulges, the file
let r = L.cutRun([0, 0], [240, 0], [[[60, 1], [96, 1]], [[200, 0], [300, 0]]], 3); ok(r.length === 2 && near(L.dist(...r[0]), 60) && near(L.dist(...r[1]), 104), "a 240\" run less a 36\" door and one past its end: 60 and 104 left");
const W = [S(0, 0, 60, 0, 8), S(96, 0, 240, 0, 8), S(300, -100, 300, 100, 8)], E = (a, b, c, d) => Object.assign(S(a, b, c, d, 8), {from: 0, to: L.dist([a, b], [c, d])}), O = (e, k) => L.splitOpenings([e], W, k, 12);
ok(O(E(60, 1, 96, 1)).open.length === 1, "a run through the 36\" gap between two jambs crosses an opening"); ok(O(E(240, 0, 296, 0)).open.length === 1, "and from a jamb to the wall across it");
ok(O(E(100, 10, 200, 10)).rest.length === 1, "a second run 10\" beside a wall is false, not an opening"); ok(O(E(60, 100, 96, 100)).rest.length === 1 && O(E(300, 100, 300, 160)).rest.length === 1, "so is one on its own, or one that ends in the air");
ok(O(E(60, 0, 60, -90), [[[40, -92], [80, -92]]]).open.length === 1, "a column's face counts as the other jamb");
const D = L.splitOpenings([E(0, 300, 400, 300)], [S(0, 200, 0, 400, 8), S(400, 200, 400, 400, 8)], [], 12); ok(D.rest.length === 1, "33 ft from wall to wall is no opening");
const B = L.bulge([0, 0], [100, 0], 1); ok(near(L.len([[0, 0]].concat(B)), Math.PI * 50, 0.2) && Math.min(...B.map(v => v[1])) < -49.8, "a bulge of 1 is a half circle, on AutoCAD's side");
const A = L.readAnswers("1A\tLWPOLYLINE\tX\t1\t0,0;100,0;100,100;0,100\n2B\tCIRCLE\tX\t0\t10,10|5\n3C\tLINE\tY\t0\t0,0;12,0\n4D\tLWPOLYLINE\tX\t0\t0,0;10,0;10,10;0,10;0,0\n");
ok(A.length === 4 && near(L.area(A[0].pts), 10000) && near(L.area(A[1].pts), Math.PI * 25, 0.3) && A[1].closed && !A[2].closed && A[3].closed && near(L.area(A[3].pts), 100), "the answer file: a closed polyline, a circle, a line, one closed by its last point");
console.log(`\n${n - f} passed, ${f} failed`); process.exit(f ? 1 : 0);
