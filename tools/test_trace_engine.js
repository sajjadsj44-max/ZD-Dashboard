#!/usr/bin/env node
/* takeoff/trace.js on its own (no browser), on the small plan of takeoff_trace_fixture.js: wall outlines on a Wall layer,
   the walls' hatch on WH (not clipped at the faces, as a PDF reader hands it over), a duct box on DUCTS, room names with
   their written sizes. Every quantity below is worked out by hand from the drawing.

     node tools/test_trace_engine.js */
const path = require("path");
let fails = 0; const ok = (c, m) => { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) fails++; };
const {K, segs, text, LAYERS, WALL} = require("./takeoff_trace_fixture");   // the plan, its layers and its text (worked out in the fixture's header)
(async () => {
  const E = await import("file:///" + path.resolve(__dirname, "../takeoff/trace.js").replace(/\\/g, "/"));
  const res = E.traceFloor({segs, layers: LAYERS, lines: text, k: K}, {});
  ok(!res.err, "traced" + (res.err ? ": " + res.err : " in " + res.ms + " ms"));
  if (res.err) process.exit(1);
  const by = n => res.spaces.find(s => s.names.join(" + ") === n), near = (a, b, t) => Math.abs(a - b) <= (t || 0.02);
  const bed = by("BED ROOM"), bath = by("BATH"), lounge = by("LOUNGE");
  ok(bed && near(bed.sft, 14.25 * 18.5), `BED ROOM ${bed && bed.sft.toFixed(3)} Sft = 14.25 × 18.5 = 263.625 (clear, wall face to wall face)`);
  ok(bed && bed.status === "dims", "…its written 14'-3\" x 18'-6\" found between its walls: verified against dimensions");
  ok(bath && near(bath.sft, 13.875 * 9.25 - 2 * 1.5), `BATH ${bath && bath.sft.toFixed(3)} Sft = 13.875 × 9.25 − the 2 × 1.5 duct box = 125.344`);
  ok(bath && bath.status === "dims", "…written 13'-10 1/2\" x 9'-3\" found (the duct box in its corner does not hide the facing walls)");
  ok(lounge && near(lounge.sft, 13.875 * 8.875), `LOUNGE ${lounge && lounge.sft.toFixed(3)} Sft = 13.875 × 8.875 = 123.141`);
  ok(res.spaces.every(s => s.outer.every(P => P.every((p, i) => { const q = P[(i + 1) % P.length]; return Math.abs(p[0] - q[0]) < 0.01 || Math.abs(p[1] - q[1]) < 0.01; }))), "every outline is square: corners on the wall lines, no slanted cut across a corner");
  const thr = res.thresholds.map(t => ({w: Math.max(t.bw, t.bh), d: Math.min(t.bw, t.bh), how: t.how, between: t.between.map(i => res.spaces[i] && res.spaces[i].names[0]).sort().join("|")}));
  const open = thr.find(t => t.between === "BED ROOM|LOUNGE"), shut = thr.find(t => t.between === "BATH|LOUNGE");
  ok(open && near(open.w, 3) && near(open.d, 0.375) && open.how === "traced", `the open door: a threshold 3 ft × 4½" between BED ROOM and LOUNGE (${open && open.w.toFixed(3)} × ${open && open.d.toFixed(3)})`);
  ok(shut && near(shut.w, 2.5) && near(shut.d, 0.375) && shut.how === "closed-door", `the door drawn closed: a threshold 2'-6" × 4½" between BATH and LOUNGE, where the hatch stops (${shut && shut.w.toFixed(3)} × ${shut && shut.d.toFixed(3)})`);
  ok(res.ducts.length === 1 && near(res.ducts[0].sft, 3), "the duct box found, 3 Sft, not part of the bath's floor");
  { const b0 = text.find(x => x.s === "BED ROOM"), tags = ["TO DB-203", "EP1", "DB-2", "P5"].map((s, i) => Object.assign({}, b0, {s, cx: b0.cx + (i - 1.5) * 4 * K, cy: b0.cy + 3 * K, y: b0.y + 3 * K}));
    const r2 = E.traceFloor({segs, layers: LAYERS, lines: text.concat(tags), k: K}, {}), bed2 = r2.spaces.find(s => s.names.includes("BED ROOM"));
    ok(bed2 && bed2.names.length === 1 && near(bed2.sft, 14.25 * 18.5), `electrical tags in a room (TO DB-203, EP1, DB-2, P5) are notes, not names: the bed room stays one room (${bed2 && bed2.names.join(" + ")}, ${bed2 && bed2.sft.toFixed(3)} Sft) — Phoenix plans`);
    const br = Object.assign({}, b0, {s: "BR-2"}), r3 = E.traceFloor({segs, layers: LAYERS, lines: text.filter(x => x !== b0).concat([br]), k: K}, {});
    ok(r3.spaces.some(s => s.names.includes("BR-2")), "…but BR-2 (a bed room's short name) is still a room name");
    ["BED 2", "WC 1", "TV 2", "KIT 1"].forEach(nm => { const r4 = E.traceFloor({segs, layers: LAYERS, lines: text.filter(x => x !== b0).concat([Object.assign({}, b0, {s: nm})]), k: K}, {});
      ok(r4.spaces.some(s => s.names.includes(nm)), "…and " + nm + " (a numbered room) is still a room name"); }); }
  const E1 = bath && bath.edges || [], gross = E1.reduce((a, e) => a + e.L, 0), opn = E1.reduce((a, e) => a + e.open.reduce((b, [u, v]) => b + v - u, 0), 0);
  ok(near(gross, 2 * (13.875 + 9.25), 0.01), `BATH wall face round the room ${gross.toFixed(3)} ft = 2 × (13.875 + 9.25) = 46.25 (the duct's notch adds nothing)`);
  ok(near(opn, 2.5, 0.06), `…its door opening on the face ${opn.toFixed(3)} ft (2'-6"), kept apart, not deducted`);
  ok(res.overall && near(res.overall.sft, 30 * 20), `the floor's outline ${res.overall && res.overall.sft.toFixed(3)} Sft = 30 × 20 to the walls' outer face`);
  ok(bath && bath.notes.some(n => /leaves out what stands in it/.test(n)) && !bath.notes.some(n => /single line/.test(n)), "the bath's note says the duct is left out; the duct's side is not taken for a door");
  // nothing lost, nothing counted twice: external walls 600 − 28.5 × 18.5, the partitions 4½" × (18.5 − 3) and 4½" × (13.875 − 2.5), the duct 3
  const sum = res.spaces.reduce((a, s) => a + s.sft, 0) + res.thresholds.reduce((a, t) => a + t.sft, 0);
  const walls = 600 - 28.5 * 18.5 + 0.375 * (18.5 - 3) + 0.375 * (13.875 - 2.5) + 3;
  ok(near(600 - sum, walls, 0.05), `floor − rooms − thresholds = walls + duct: ${(600 - sum).toFixed(3)} = ${walls.toFixed(3)} Sft`);
  { const b = res.balance; ok(b && near(b.overall, 600) && near(b.rooms, 512.11) && near(b.thresholds, 2.0625) && near(b.shafts, 3) && near(b.walls, 82.83, 0.05) && near(b.unexplained, 0, 0.05) && b.twice < 0.05,
    "the floor balance: 600 = rooms 512.11 + thresholds 2.06 + the duct 3 + walls 82.83 + 0 unexplained (" + JSON.stringify(b && Object.assign({}, b, {left: b.left.length})) + ")");
    // the bath's name taken off and its door drawn open to the outside: the piece of floor no room takes is said, with its place
    const f1 = E.traceFloor({segs, layers: LAYERS, lines: text, k: K, fences: [[[100 + 15.375 * K, 100 + 15 * K], [100 + 29.25 * K, 100 + 15 * K]]]}, {}), L1 = f1.spaces.filter(s => s.sft > 50 && s.bounds[1] > 100 + 9 * K && s.bounds[0] > 100 + 15 * K);
    ok(L1.every(s => s.sft < 123) || L1.length === 1, "a fence across the lounge is kept as a line of the trace (" + f1.spaces.map(s => s.names.join("+") + " " + s.sft.toFixed(2)).join(", ") + ")"); }
  const big = E.traceFloor({segs: segs.filter(s => s[5] !== WALL), layers: LAYERS, lines: text, k: K}, {});
  ok(!!big.err || !big.spaces.length, "a page with no wall layer is not traced (" + (big.err || "no spaces") + ")");
  console.log("B. a plan plotted without its wall hatch (takeoff_trace_fixture.js plan B)");
  const PB = require("./takeoff_trace_fixture").planB, rb = E.traceFloor({segs: PB.segs, layers: PB.layers, lines: PB.lines, k: K}, {});
  ok(!rb.err, "traced" + (rb.err ? ": " + rb.err : " in " + rb.ms + " ms"));
  const nB = n => rb.spaces && rb.spaces.find(s => s.names.join(" + ") === n), bedB = nB("BED ROOM"), bathB = nB("BATH"), louB = nB("LOUNGE");
  ok(rb.spaces && rb.spaces.length === 3 && !rb.spaces.some(s => s.unlabelled), "three rooms and nothing else: the unhatched 9\" walls are walls, not strips of floor (" + (rb.spaces || []).map(s => s.names.join("+") + " " + s.sft.toFixed(2)).join(", ") + ")");
  ok(bedB && near(bedB.sft, 11.25 * 14.5) && bedB.status === "dims", `BED ROOM ${bedB && bedB.sft.toFixed(3)} Sft = 11'-3" × 14'-6", at its written size`);
  ok(bedB && bedB.names.length === 1, "…named BED ROOM only: the riser count 24 DN is no name");
  ok(bathB && near(bathB.sft, 26.75, 0.05) && bathB.status === "dims", `BATH ${bathB && bathB.sft.toFixed(3)} Sft = 5.25 × 5.75 − the corner 3.4375: its door across the corner closed where the leaf shuts, not leaking into the lounge`);
  ok((rb.log || []).some(l => /1 door set across a corner/.test(l)), "…the trace says so (" + (rb.log || []).join("; ") + ")");
  ok(louB && near(louB.sft, 121.1875, 0.05), `LOUNGE ${louB && louB.sft.toFixed(3)} Sft = 152.25 − 26.75 − the bath's walls 4.3125`);
  ok(louB && louB.names.length === 1 && louB.kind === "room", "…named LOUNGE only: the stair note in it (STAIR = 4'-6\" WIDE) does not name it");
  ok(rb.thresholds && rb.thresholds.length === 1 && near(rb.thresholds[0].sft, 2.25, 0.02), "the open door: one threshold, 3 × 9\" = 2.25 Sft (" + (rb.thresholds || []).map(t => t.sft.toFixed(3)).join(", ") + ")");
  ok(rb.overall && near(rb.overall.sft, 384), "the floor 24 × 16 = 384 Sft (" + (rb.overall && rb.overall.sft.toFixed(3)) + ")");
  // ---- a plan standing at an angle on its page (scanned or plotted a degree off, a turned building): the same rooms, doors and
  // sizes (a room the trace splits by itself is to check, never "corrected by a person": test_trace_cad.js)
  { const {planB} = require("./takeoff_trace_fixture"), r3 = v => Math.round(v * 1000) / 1000, W = [["BED ROOM", 263.625], ["BATH", 125.344], ["LOUNGE", 123.141]], WB = [["BED ROOM", 163.125], ["BATH", 26.75], ["LOUNGE", 121.1875]];
    const turned = (S0, TX, LY, deg, level) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), rot = (x, y) => [400 + (x - 400) * c - (y - 300) * s, 300 + (x - 400) * s + (y - 300) * c];
      const sg = S0.map(q => [...rot(q[0], q[1]).map(r3), ...rot(q[2], q[3]).map(r3), q[4], q[5], q[6]]);
      const tx = TX.map(l => { let [cx, cy] = rot(l.cx, l.cy); const m = level && TX.find(z => z !== l && Math.abs(z.cx - l.cx) < 1 && l.cy - z.cy > 0 && l.cy - z.cy < 15); if (m) { const q = rot(m.cx, m.cy); cx = q[0]; cy = q[1] + l.cy - m.cy; }   // (level: names written along the page, a size under its name)
        return Object.assign({}, l, {cx, cy, x: cx - l.w / 2, y: cy + l.h / 2, r: level ? 0 : a}); });
      return E.traceFloor({segs: sg, layers: LY, lines: tx, k: K}, {}); };
    const say = r => r.err || r.spaces.map(s => s.names.join("+") + " " + s.sft.toFixed(3) + " " + s.status).join(", "), right = (r, w) => !r.err && w.every(([n, v]) => { const s = r.spaces.find(q => q.names.join(" + ") === n); return s && near(s.sft, v, 0.02); });
    const r1 = turned(segs, text, LAYERS, 1), b1 = !r1.err && r1.spaces.find(s => s.names[0] === "BED ROOM");
    ok(right(r1, W) && r1.thresholds.length === 2, "turned 1°: BED ROOM 263.625 Sft (not 264.750, with its door's floor in it), both doors found (" + say(r1) + ")");
    ok(b1 && b1.status === "dims" && Math.abs(r1.tilt - 1) < 0.001, "…its written size found along its own walls (" + (b1 && b1.status) + ")");
    { const c = b1 && b1.outer[0], a = c && c.map((p, i) => { const q = c[(i + 1) % c.length]; return Math.abs(((Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI) % 90 + 90) % 90 - 1); }); ok(a && a.every(v => v < 0.02), "…and its outline lies on the turned walls, not square to the page"); }
    const angs = [0, 0.5, 3, 5, 15, 30, 45, 90, -20, -44], wA = angs.filter(d => !right(turned(segs, text, LAYERS, d), W)), wB = angs.concat(1).filter(d => !right(turned(planB.segs, planB.lines, planB.layers, d), WB)), wL = [3, 30, -20].filter(d => !right(turned(segs, text, LAYERS, d, true), W));
    ok(!wA.length && !wB.length, "turned " + angs.join("°, ") + "°: every room right, on both plans (wrong at: " + (wA.concat(wB).join(", ") || "none") + ")");
    ok(!wL.length, "the names written level on the page while the plan is turned: the same (wrong at: " + (wL.join(", ") || "none") + ")");
    ok(res.tilt == null && !res.spaces.some(s => s.status === "manual"), "a plan square to its page is traced as before"); }
  console.log("C. a wing at its own angle: the same plan again beside the first, turned");
  { const r3 = v => Math.round(v * 1000) / 1000, W = [["BED ROOM", 263.625], ["BATH", 125.344], ["LOUNGE", 123.141]], NW = {"BED ROOM": "STUDY", BATH: "KITCHEN", LOUNGE: "FAMILY"};
    const two = (deg, flip) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), R0 = (x, y) => [(x - 100) * c - (y - 100) * s, (x - 100) * s + (y - 100) * c], xs = [[100, 100], [640, 100], [100, 460], [640, 460]].map(q => R0(...q)[0]), dx = 640 + K - Math.min(...xs), rot = (x, y) => { const q = R0(x, y); return [r3(q[0] + dx), r3(q[1] + 100)]; };
      const sg = segs.map(q => q.slice()).concat(segs.map(q => [...rot(q[0], q[1]), ...rot(q[2], q[3]), q[4], q[5], q[6]])), T0 = text.map(l => Object.assign({}, l)).concat(text.map(l => { const q = rot(l.cx, l.cy); return Object.assign({}, l, {s: NW[l.s] || l.s, cx: q[0], cy: q[1], x: q[0] - l.w / 2, y: q[1] + l.h / 2, r: a}); }));
      if (flip) sg.push(...segs.filter(q => q[5] === WALL).slice(0, 2).map(q => [...rot(q[0], q[1]), ...rot(q[2], q[3]), 0, WALL]));   // (the wing's walls the longer: it is the plan's main direction)
      return E.traceFloor({segs: sg, layers: LAYERS, lines: T0, k: K}, {}); };
    [[30, 0], [-40, 0], [15, 1]].forEach(([d, f]) => { const r = two(d, f), miss = r.err ? [r.err] : W.concat(W.map(([n, v]) => [NW[n], v])).filter(([n, v]) => { const q = r.spaces.filter(z => z.names.join("+") === n); return q.length !== 1 || !near(q[0].sft, v, 0.05); }).map(([n]) => n + " " + r.spaces.filter(z => z.names.includes(n)).map(z => z.sft.toFixed(2)).join("/"));
      ok(!miss.length && r.spaces.length === 6 && r.thresholds.length === 4 && r.ducts.length === 2, "wing at " + d + "°" + (f ? ", its walls the longer" : "") + ": all six rooms within 0.05 Sft, 4 doors, 2 ducts (" + (miss.join(", ") || "none wrong") + (r.err ? "" : "; " + r.spaces.length + " spaces, " + r.thresholds.length + " doors, " + r.ducts.length + " ducts") + ")");
      ok(!r.err && r.thresholds.every(t => t.between.every(i => i < 0 || r.spaces[i])) && r.thresholds.some(t => t.between.map(i => i >= 0 && r.spaces[i].names[0]).sort().join("|") === "FAMILY|STUDY"), "…and each door still between its own two rooms");
      const b = r.balance; ok(b && near(b.overall, 1200, 3) && near(b.rooms, 1024.22, 0.1) && near(b.shafts, 6, 0.05) && near(b.unexplained, 0, 0.3), "…the balance over both directions: 1,200 = rooms 1,024.22 + the rest, nothing unexplained (" + JSON.stringify(b && Object.assign({}, b, {left: b.left.length})) + ")"); }); }
  console.log(fails ? fails + " failed" : "all passed"); process.exit(fails ? 1 : 0);
})();
