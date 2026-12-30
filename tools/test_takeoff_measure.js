#!/usr/bin/env node
/* Unit tests of the takeoff's measurement engine (takeoff/measure.js) — plain Node, no browser:

     node tools/test_takeoff_measure.js            # TK_REPORT=out.json writes every check (reference, result, error, tolerance)

   Synthetic shapes with hand-worked quantities: rectangles, an L, the apartment's T-shaped corridor, a trapezoid and a hexagon;
   polylines; square corners; open, crossing and doubled-back outlines; shared and duplicated wall runs; calibration (imperial
   and metric) and a scale checked against more dimensions; turned shapes; unit conversions; wall finish, masonry, slab,
   concrete and formwork with deductions and the house thresholds; counts. Tolerances are set here, before the run. */
const fs = require("fs"), path = require("path"), {pathToFileURL} = require("url");
const rows = []; let fails = 0, passes = 0;
function ok(c, msg, rec){ if (c) passes++; else fails++; console.log((c ? "  ✓ " : "  ✗ ") + msg); rows.push(Object.assign({check: msg, pass: !!c}, rec || {})); }
function cmp(msg, ref, got, tol, unit){   // tol: absolute, in the unit
  const abs = got == null || !isFinite(got) ? null : got - ref, pct = abs == null || !ref ? null : 100 * abs / ref, pass = abs != null && Math.abs(abs) <= tol;
  ok(pass, `${msg}: ref ${ref} ${unit}, got ${got == null ? "—" : +got.toFixed(6)} ${unit}` + (abs == null ? "" : ` (err ${abs >= 0 ? "+" : ""}${+abs.toExponential(2)}${pct == null ? "" : ", " + pct.toFixed(4) + " %"})`), {ref, got, abs_err: abs, pct_err: pct, tol: "±" + tol + " " + unit, unit});
}
(async () => {
  const file = path.join(__dirname, "..", "takeoff", "measure.js");
  let M; try { M = await import(pathToFileURL(file).href); } catch (e) { M = await import("data:text/javascript," + encodeURIComponent(fs.readFileSync(file, "utf8"))); }   // (a Node without ES-module detection)
  const k = 18, P = pts => pts.map(([x, y]) => [x * k, y * k]);   // feet -> page points at 1/4" = 1'-0"
  const rot = (pts, deg, c = [500, 400]) => { const a = deg * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a); return pts.map(([x, y]) => [c[0] + (x - c[0]) * cs - (y - c[1]) * sn, c[1] + (x - c[0]) * sn + (y - c[1]) * cs]); };
  const E = 1e-9;

  console.log("areas and perimeters (pt at 18 pt / ft)");
  const bed = P([[0.75, 0.75], [12.75, 0.75], [12.75, 13.75], [0.75, 13.75]]);
  let r = M.roomArea(bed, k); cmp("rectangle 12 × 13 area", 156, r.value, E, "Sft"); cmp("…perimeter", 50, r.perimeter, E, "ft"); ok(r.valid.ok, "…a valid outline");
  r = M.roomArea(P([[0, 0], [12, 0], [12, 6], [6, 6], [6, 12], [0, 12]]), k); cmp("L-shape 12 × 12 less 6 × 6", 108, r.value, E, "Sft"); cmp("…perimeter", 48, r.perimeter, E, "ft");
  const corr = P([[0.75, 14.125], [13.125, 14.125], [13.125, 9.125], [24.5, 9.125], [24.5, 14.125], [37.875, 14.125], [37.875, 18.125], [0.75, 18.125]]);
  r = M.roomArea(corr, k); cmp("T-shaped corridor 37.125 × 4 + 11.375 × 5", 205.375, r.value, E, "Sft"); cmp("…perimeter", 92.25, r.perimeter, E, "ft");
  r = M.roomArea(P([[0, 0], [16, 0], [12, 10], [4, 10]]), k); cmp("trapezoid (16 + 8) / 2 × 10", 120, r.value, E, "Sft");
  const hex = Array.from({length: 6}, (_, i) => [10 + 5 * Math.cos(i * Math.PI / 3), 10 + 5 * Math.sin(i * Math.PI / 3)]);
  cmp("regular hexagon side 5: 3√3 / 2 × 25", 3 * Math.sqrt(3) / 2 * 25, M.roomArea(P(hex), k).value, 1e-9, "Sft");
  r = M.roomArea(P([[0, 0], [20, 0], [20, 20], [0, 20]]), k, [P([[5, 5], [9, 5], [9, 10], [5, 10]])]); cmp("room 20 × 20 less a 4 × 5 shaft", 380, r.value, E, "Sft"); cmp("…gross kept apart", 400, r.gross, E, "Sft");
  ok(M.roomArea(bed, 0).value === null && M.roomArea(bed, 0).missing.includes("page scale"), "no scale: no area, 'page scale' missing");
  // an outline that is not a valid boundary gives no area at all — not a figure flagged on the side (by coordinates a figure of
  // eight is the difference of its halves: 10 × 10 drawn as a bow tie reads 0, one with unequal halves a wrong positive figure)
  r = M.roomArea(P([[0, 0], [12, 6], [12, 0], [0, 8]]), k); ok(r.value === null && r.missing.some(m => /do not cross.*crosses/.test(m)) && !r.valid.ok, "a figure of eight: no area, says which sides cross (“" + (r.missing[0] || "") + "”)");
  r = M.roomArea(P([[0, 0], [10, 0], [10, 10], [10, 4], [10, 2], [0, 10]]), k); ok(r.value === null && /touches/.test(r.missing.join()), "a side doubling back on itself: no area");
  r = M.roomArea(P([[0, 0], [5, 0], [10, 0]]), k); ok(r.value === null && /an area/.test(r.missing.join()), "corners on one line: no area");
  r = M.roomArea(P([[0.75, 0.75], [12.75, 0.75], [12.75, 0.75], [12.75, 13.75], [0.75, 13.75], [0.75, 0.75]]), k);
  cmp("a corner clicked twice and the first clicked again to close: still 12 × 13", 156, r.value, E, "Sft"); ok(r.valid.ok && r.inputs.corners === 4, "…worked on its 4 corners");
  r = M.roomArea(P([[0, 0], [20, 0], [20, 20], [0, 20]]), k, [P([[0, 5], [4, 5], [4, 10], [0, 10]])]); cmp("a 4 × 5 shaft against the wall (on the room's side) is deducted", 380, r.value, E, "Sft");
  r = M.roomArea(P([[0, 0], [20, 0], [20, 20], [0, 20]]), k, [P([[25, 5], [29, 5], [29, 10], [25, 10]])]); ok(r.value === null && /void 1 inside/.test(r.missing.join()), "a void outside the room is not deducted from it: no area");
  r = M.roomArea(P([[0, 0], [20, 0], [20, 20], [0, 20]]), k, [P([[15, 5], [25, 5], [25, 10], [15, 10]])]); ok(r.value === null && /void 1 inside/.test(r.missing.join()), "a void across the room's wall: no area");
  r = M.roomArea(P([[0, 0], [20, 0], [20, 20], [0, 20]]), k, [P([[5, 5], [9, 10], [9, 5], [5, 10]])]); ok(r.value === null && /void 1 whose sides/.test(r.missing.join()), "a void that crosses itself: no area");

  console.log("lengths");
  cmp("polyline 3 + 4 + 5 legs", 12, M.wallLength([P([[0, 0], [3, 0], [3, 4], [0, 0]])], k).value, E, "ft");
  r = M.wallLength([P([[0.375, 32.875], [0.375, 0.375], [38.25, 0.375], [38.25, 32.875], [0.375, 32.875]])], k); cmp("9\" outer wall centre line ring 2 × (37.875 + 32.5)", 140.75, r.value, E, "ft"); ok(r.legs.length === 4, "…4 legs on the sheet");
  cmp("two runs summed (13.375 + 12)", 25.375, M.wallLength([P([[12.9375, 0.75], [12.9375, 14.125]]), P([[0.75, 13.9375], [12.75, 13.9375]])], k).value, E, "ft");

  console.log("corners");
  ok(Math.max(...M.cornerDeviation(corr)) < 1e-9, "the T corridor's 8 corners are all square");
  ok(Math.max(...M.cornerDeviation(rot(bed, 30))) < 1e-9, "a room turned 30° keeps square corners");
  cmp("a trapezoid's slanted corner: 90° − atan(10 / 4) off square", 90 - Math.atan2(10, 4) * 180 / Math.PI, M.cornerDeviation(P([[0, 0], [16, 0], [12, 10], [4, 10]]))[1], 1e-9, "°");

  console.log("outline validity");
  ok(!M.validatePolygon([[0, 0], [10, 0]]).ok && M.validatePolygon([[0, 0], [10, 0]]).issues[0].type === "open", "two points: open, not closed");
  let v = M.validatePolygon([[0, 0], [10, 10], [10, 0], [0, 10]]); ok(!v.ok && v.issues.some(i => i.type === "self-cross"), "a figure of eight: sides cross");
  v = M.validatePolygon([[0, 0], [10, 0], [10, 10], [10, 4], [10, 2], [0, 10]]); ok(!v.ok && v.issues.some(i => i.type === "self-touch"), "a side doubling back on itself: touches");
  v = M.validatePolygon([[0, 0], [10, 0], [10, 0], [10, 10], [0, 10]]); ok(!v.ok && v.issues.some(i => i.type === "repeat"), "a repeated corner is reported");
  v = M.validatePolygon([[0, 0], [5, 0], [10, 0]]); ok(!v.ok && v.issues.some(i => i.type === "degenerate"), "corners on one line: no area");
  ok(M.validatePolygon(corr, 1e-6).ok, "the T corridor is valid");

  console.log("shared and duplicated walls");
  const w1 = P([[0, 0], [20, 0]]), w2 = P([[5, 0.01], [30, 0.01]]), w3 = P([[0, 0.375], [20, 0.375]]), w4 = P([[10, -5], [10, 5]]);
  cmp("a run measured again over 15 ft of it", 15, M.runOverlaps([w1, w2], 0.05 * k, 0.5 * k)[0].shared / k, 1e-9, "ft");
  ok(!M.runOverlaps([w1, w3], 0.05 * k, 0.5 * k).length, "the two faces of a 4.5\" wall (0.375 ft apart) are not a duplicate");
  ok(!M.runOverlaps([w1, w4], 0.05 * k, 0.5 * k).length, "a wall meeting another at a T is not a duplicate");
  ok(M.runOverlaps([w1, w1.slice().reverse()], 0.05 * k, 0.5 * k)[0].shared / k === 20, "the same run drawn the other way: 20 ft shared");

  console.log("scale");
  r = M.calibrate([100, 100], [316, 100], 12); cmp("two points 216 pt apart for 12'-0\" (1/4\" = 1'-0\")", 18, r.ptPerFt, E, "pt/ft"); ok(!r.warn.length, "…no warning on a long span");
  r = M.calibrate([0, 0], [72 / 25.4 * 100, 0], 5, "m"); cmp("1:50 — 100 mm on the paper for 5 m", 72 / 25.4 * 304.8 / 50, r.ptPerFt, 1e-9, "pt/ft");
  r = M.calibrate([0, 0], [30, 0], 2); ok(r.warn.length === 2, "a 30 pt span for 2 ft: warned (short span, short length)");
  ok(M.calibrate([0, 0], [0, 0], 10).err, "the same point twice: refused");
  let c = M.checkScale(18, [{pt: 18 * 13, ft: 13}, {pt: 18 * 37.125, ft: 37.125}]); ok(c.ok && c.worstPct < 1e-9, "two more dimensions agree with the scale");
  c = M.checkScale(18, [{pt: 18 * 13, ft: 13}, {pt: 18 * 12, ft: 12.5}]); ok(!c.ok && Math.abs(c.worstPct - 4) < 1e-9, "a dimension 4 % off is flagged, not accepted (worst " + c.worstPct.toFixed(2) + " %)");
  cmp("a room turned 90° (a /Rotate 90 page): same area", 156, M.roomArea(rot(bed, 90), k).value, 1e-9, "Sft");
  cmp("…and turned 37°", 156, M.roomArea(rot(bed, 37), k).value, 1e-9, "Sft");
  cmp("the same room at 1:100 (8.64 pt / ft)", 156, M.roomArea(bed.map(([x, y]) => [x / 18 * 8.64, y / 18 * 8.64]), 8.64).value, 1e-9, "Sft");

  console.log("units");
  cmp("1 m in ft", 1 / 0.3048, M.convert(1, "m", "ft"), 1e-12, "ft"); cmp("1 m² in Sft", 10.763910416709722, M.convert(1, "m2", "Sft"), 1e-12, "Sft");
  cmp("1 m³ in Cft", 35.31466672148859, M.convert(1, "m3", "Cft"), 1e-12, "Cft"); cmp("2.5 ton in kg", 2500, M.convert(2.5, "ton", "kg"), 0, "kg");
  cmp("304.8 mm in ft", 1, M.convert(304.8, "mm", "ft"), 1e-12, "ft"); cmp("156 Sft in m²", 14.49287424, M.convert(156, "Sft", "m2"), 1e-12, "m2");
  let threw = false; try { M.convert(1, "Sft", "ft"); } catch (e) { threw = true; } ok(threw, "Sft to ft is refused, not guessed");
  ok(M.fmt(1.23456) === "1.235" && M.fmt(4, 0) === "4" && M.fmt(null) === "—", "display rounding only: 3 dp, whole Nos, — for none");

  console.log("QS quantities and deductions");
  r = M.wallFinishArea({length: 50, height: 10, openings: [{name: "D1", w: 3, h: 7, nos: 2}, {name: "W1", w: 4, h: 5}, {name: "V1", w: 1, h: 1}]});
  cmp("plaster 50 × 10 less 2 doors 3 × 7 and a window 4 × 5", 438, r.value, E, "Sft"); ok(r.openings.find(o => o.name === "V1").below, "…a 1 × 1 vent (1.00 Sft) is listed, not deducted");
  r = M.wallFinishArea({length: 50, height: 10, faces: 2, openings: [{w: 3, h: 7}]}); cmp("both faces: 2 × 50 × 10 − 2 × 21", 958, r.value, E, "Sft");
  r = M.wallFinishArea({length: 50}); ok(r.value === null && /height/.test(r.missing.join()), "no wall height: not worked out, height missing");
  r = M.wallFinishArea({length: 50, height: 10, openings: [{name: "W9", w: 4}]}); ok(r.value === null && /opening size/.test(r.missing.join()), "an opening with no height: not worked out");
  r = M.masonryVolume({length: 140.75, height: 10, thickness: 0.75, openings: [{w: 3, h: 7}]}); cmp("9\" masonry 140.75 × 10 × 0.75 less a door", 1039.875, r.value, E, "Cft");
  ok(M.masonryVolume({length: 140.75, height: 10}).missing.some(m => /thickness/.test(m)), "no thickness: missing");
  r = M.slabArea({area: 1284.28, openings: [{name: "SHAFT", area: 20, confirmed: true}, {name: "STAIR", area: 80}]});
  cmp("slab less the confirmed shaft only", 1264.28, r.value, 1e-9, "Sft"); ok(r.unconfirmed[0] === "STAIR" && /thickness/.test(r.volumeMissing), "…the unconfirmed stair listed, the volume waits for a thickness");
  cmp("…with T 0.5 ft", 632.14, M.slabArea({area: 1284.28, thickness: 0.5, openings: [{area: 20, confirmed: true}]}).volume, 1e-9, "Cft");
  cmp("beam 0.75 × 1.5 × 20", 22.5, M.concreteVolume({b: 0.75, d: 1.5, length: 20}).value, E, "Cft"); ok(M.concreteVolume({b: 0.75, length: 20}).value === null, "a beam with no depth: missing");
  r = M.slabFormwork({area: 100, perimeter: 40, depth: 0.5, openings: [{area: 4}, {area: 10}]}); cmp("formwork 100 − 10 + 40 × 0.5 (a 4 Sft hole under 5.00 kept)", 110, r.value, E, "Sft");
  r = M.countObjects([[0, 0], [100, 0], [100.5, 0], [200, 0], [300, 0]], 2); ok(r.value === 4 && r.duplicates.length === 1, "5 marks, one on top of another: 4 counted, the duplicate reported");
  r = M.countObjects([], 2); ok(r.value === 0 && !r.verifiedZero && /not a verified zero/.test(r.status), "none found is not a verified zero");

  console.log("earthworks: cut and fill from spot levels (TIN)");
  ok(M.delaunay([[0, 0], [10, 0], [10, 10], [0, 10]]).length === 2, "a square of 4 levels is 2 triangles");
  ok(M.delaunay([[0, 0], [5, 0], [10, 0]]).length === 0, "levels all on one line make no triangle");
  ok(M.delaunay([[0, 0], [10, 0], [10, 10], [0, 10], [5, 5]]).length === 4, "a square with its centre is 4 triangles");
  { const g = M.groundAt([2, 3], [[0, 0], [10, 0], [0, 10]], [100, 110, 103], [[0, 1, 2]]); cmp("level inside a triangle (its plane)", 100 + 10 * 0.2 + 3 * 0.3, g.z, 1e-9, "ft"); ok(!g.out, "…inside the levels"); }
  const site = P([[0, 0], [100, 0], [100, 50], [0, 50]]), lv = L => L.map(([x, y, z]) => ({p: [x * k, y * k], z}));
  // the ground rises 1 ft in 100 ft from 100.00: at formation 100.50 the east half is cut, the west half fill — 625 cft each
  r = M.cutFill({outline: site, k, formation: 100.5, levels: lv([[0, 0, 100], [100, 0, 101], [100, 50, 101], [0, 50, 100]])});
  cmp("sloping ground 100 × 50 ft, formation at mid-height: cut", 625, r.cut, 2, "Cft"); cmp("…fill", 625, r.fill, 2, "Cft"); cmp("…net", 0, r.value, 1e-6, "Cft");
  cmp("…area", 5000, r.area, E, "Sft"); ok(r.outside === 0, "…all within the spot levels");
  r = M.cutFill({outline: site, k, formation: 99, levels: lv([[0, 0, 100], [100, 0, 101], [100, 50, 101], [0, 50, 100]])});
  cmp("formation below all the ground: cut = 5000 × 1.5 ft average", 7500, r.cut, 1, "Cft"); cmp("…no fill", 0, r.fill, E, "Cft");
  r = M.cutFill({outline: site, k, formation: 102.25, levels: lv([[0, 0, 101], [100, 0, 101], [100, 50, 101], [0, 50, 101], [50, 25, 101]])});
  cmp("level ground 101.00, formation 102.25: fill 5000 × 1.25", 6250, r.fill, 1e-6, "Cft"); cmp("…no cut", 0, r.cut, E, "Cft"); cmp("…fill depth", 1.25, r.depthFill, 1e-9, "ft");
  r = M.cutFill({outline: P([[0, 0], [20, 0], [20, 20], [0, 20]]), k, formation: 100, levels: lv([[5, 5, 101], [15, 5, 101], [15, 15, 101], [5, 15, 101]])});
  ok(r.outside > 0.6 && r.outside < 0.8, "levels inside a bigger outline: the share outside them is reported (" + (r.outside * 100).toFixed(1) + " %)"); cmp("…the ground there from the nearest levels", 400, r.cut, 1e-6, "Cft");
  r = M.cutFill({outline: site, k, formation: 100, levels: lv([[0, 0, 100], [100, 0, 101]])}); ok(r.value === null && /3 spot levels/.test(r.missing.join()), "two levels are not enough — not worked out");
  r = M.cutFill({outline: site, k, formation: "", levels: lv([[0, 0, 100], [100, 0, 101], [0, 50, 100]])}); ok(r.value === null && /formation level/.test(r.missing.join()), "no formation level — never assumed");
  const lv4 = lv([[0, 0, 100], [100, 0, 101], [100, 50, 101], [0, 50, 100]]);
  r = M.cutFill({outline: P([[0, 0], [100, 50], [100, 0], [0, 40]]), k, formation: 99, levels: lv4}); ok(r.value === null && r.cut === undefined && /do not cross/.test(r.missing.join()), "a site outline that crosses itself: no cut or fill (“" + (r.missing[0] || "") + "”)");
  r = M.cutFill({outline: site.concat([site[0]]), k, formation: 100.5, levels: lv4}); cmp("the site outline closed on its first corner again: same cut", 625, r.cut, 2, "Cft");

  console.log("an outline cut along a drawn line");
  { const near0 = (a, b) => Math.abs(a - b) < 0.05, R0 = [[0, 0], [200, 0], [200, 100], [0, 100]], A = Q => Q.map(q => M.polyArea(q)).sort((a, b) => a - b), say = Q => A(Q).map(v => +v.toFixed(3)).join(" + ");
    let q = M.splitRing(R0, [[50, -20], [50, 130]]); ok(q.length === 2 && A(q)[0] === 5000 && A(q)[1] === 15000, "a line right across 200 × 100: 50 × 100 and 150 × 100 (" + say(q) + ")");
    q = M.splitRing(R0, [[50, 5], [50, 95]], 10); ok(q.length === 2 && near0(A(q)[0], 5000), "its ends 5 pt short of the sides: carried on to them (" + say(q) + ")");
    q = M.splitRing(R0, [[50, 30], [50, 95]], 10); ok(q.length === 1 && A(q)[0] === 20000, "…but not 30 pt: the line does not go across, the outline stays whole");
    q = M.splitRing(R0, [[50, -10], [50, 40], [120, 40], [120, 110]]); ok(q.length === 2 && near0(A(q)[0], 50 * 100 + 70 * 60), "a line with two bends: 50 × 100 + 70 × 60 = 9,200 and the rest (" + say(q) + ")");
    q = M.splitRing([[0, 0], [300, 0], [300, 100], [200, 100], [200, 40], [100, 40], [100, 100], [0, 100]], [[-10, 70], [310, 70]]); ok(q.length === 3 && near0(A(q)[0], 3000) && near0(A(q)[1], 3000) && near0(A(q)[2], 24000 - 6000), "across both legs of a U: three pieces, 3,000 + 3,000 + 18,000 (" + say(q) + ")");
    q = M.splitRing(R0, [[-10, 0], [210, 0]]); ok(q.length === 1, "a line along a side cuts nothing");
    q = M.splitRing(R0, [[0, 0], [200, 100]]); ok(q.length === 2 && near0(A(q)[0], 10000) && near0(A(q)[1], 10000), "corner to corner: two halves (" + say(q) + ")"); }

  console.log("beam labels: the mark and the size, as written");
  const lb = {"B1": "B1", "RB-1": "RB-1", "B 12": "B12", "B1A": "B1A", "2B1": "2B1", "1B-02": "1B-02", "B1/B2": "B1/B2", "B1/2": "B1/B2", "RCC BEAM 3": "BEAM3", "G1": "G1", "B1 [12x24]": "B1 12x24", "B1-12x18": "B1 12x18", "B1 12x24": "B1 12x24", "B12 (9\"x18\")": "B12 9x18", "B3 9\"x18\")": "B3 9x18", "B4 9''x18''": "B4 9x18",
    "B1 (1'-0\"x2'-0\")": "B1 12x24", "B1 (1'x2')": "B1 12x24", "B1 (0.75x1.5)": "B1 9x18", "B1 (300x600)": "B1 11.81x23.62", "B1 230 X 600 mm": "B1 9.06x23.62", "B2 (4 1/2\"x12\")": "B2 4.5x12", "FB-3 (12x24) TYP.": "FB-3 12x24", "B7 (12x30) INVERTED": "B7 12x30", "LG2 (12x24)": "LG2 12x24",
    "12x24": " 12x24", "(9\" X 18\")": " 9x18", "300 x 600": " 11.81x23.62", "SIZE: 12\"x30\"": " 12x30"}, lbs = r => r ? r.mark + (r.size ? " " + r.size.map(v => +v.toFixed(2)).join("x") : "") : "—";
  Object.entries(lb).forEach(([a, b]) => ok(lbs(M.beamLabel(a)) === b, `“${a}” → ${lbs(M.beamLabel(a))}` + (lbs(M.beamLabel(a)) === b ? "" : " for " + b)));
  const no = ["C1", "C1 (12x24)", "D1", "W1", "V1", "F2 (4x4)", "LIFT-1", "SW-1", "BED ROOM", "BED ROOM 12x14", "UP", "8'-3\"", "10'-6\"x12'-0\"", "A1", "OF SLAB 4'x6'", "", "B"]; ok(no.every(a => !M.beamLabel(a)), "no beam's: " + no.filter(Boolean).join(", ") + (no.some(a => M.beamLabel(a)) ? " — but " + no.filter(a => M.beamLabel(a)).map(a => a + " → " + lbs(M.beamLabel(a))).join(", ") : ""));
  const tx = (s, x, y) => ({s, x, y, w: 4 * s.length, h: 6}), sched = [tx("BEAM SCHEDULE", 0, 0), tx("MARK", 0, 12), tx("SIZE", 80, 12), tx("B1", 0, 24), tx("12x24", 80, 24), tx("B2", 0, 36), tx("9x18", 80, 36), tx("B3/B4", 0, 48), tx("300x600", 80, 48), tx("B2", 400, 300), tx("B9", 500, 40)];
  let sc = M.beamSchedule(sched); ok([...sc.sizes].map(([n, z]) => n + " " + z.map(v => +v.toFixed(1)).join("x")).join(", ") === "B1 12x24, B2 9x18, B3 11.8x23.6, B4 11.8x23.6" && sc.used.size === 6 && !sc.used.has(sched[9]), "a schedule on the sheet, mark and size on one line: " + [...sc.sizes.keys()].join(", ") + "; the marks on the plan are not its rows");
  sc = M.beamSchedule([tx("MARK", 0, 12), tx("WIDTH", 80, 12), tx("DEPTH", 140, 12), tx("STEEL", 200, 12), ...["RB1", "RB2", "RB3"].flatMap((m, i) => [tx(m, 0, 24 + 12 * i), tx("12", 86, 24 + 12 * i), tx(String(18 + 6 * i), 146, 24 + 12 * i), tx("4", 206, 24 + 12 * i)])]); ok([...sc.sizes].map(([n, z]) => n + " " + z.join("x")).join(", ") === "RB1 12x18, RB2 12x24, RB3 12x30", "width and depth in columns of their own: " + [...sc.sizes].map(([n, z]) => n + " " + z.join("x")).join(", "));
  sc = M.beamSchedule([tx("B1", 0, 24), tx("12x24", 80, 24), tx("B2", 0, 36), tx("9x18", 80, 36), tx("B1", 0, 48), tx("12x30", 80, 48)]); ok(!sc.sizes.has("B1") && sc.twice.join() === "B1" && sc.sizes.has("B2"), "a mark given two sizes: neither taken, and said"); ok(!M.beamSchedule([tx("B1", 0, 0), tx("B2", 10, 200), tx("B3", 300, 90), tx("12x24", 50, 3)]).sizes.size, "labels scattered on a plan are no schedule");

  if (process.env.TK_REPORT) fs.writeFileSync(process.env.TK_REPORT, JSON.stringify({at: new Date().toISOString(), checks: rows}, null, 1));
  console.log("\n" + passes + " passed, " + fails + " failed"); process.exit(fails ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
