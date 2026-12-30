#!/usr/bin/env node
/* Unit tests of takeoff/floors.js in plain Node: framing sheets by their titles, the floors' levels and heights read from a section's texts, the notes' heights and
   depths, and the floors compared per Sft of slab. Every expected figure is worked out by hand beside it. All texts are made up.
     node tools/test_takeoff_floortable.js */
const path = require("path"), {pathToFileURL} = require("url");
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ " + m); } }, J = JSON.stringify, near = (a, b, t) => a != null && Math.abs(a - b) <= (t || 0.002);
const ln = (s, x, y, h) => ({s, x, y, h: h || 8, w: 0.6 * (h || 8) * s.length});
(async () => {
  const F = await import(pathToFileURL(path.join(__dirname, "..", "takeoff", "floors.js")).href);

  console.log("framing sheets by their titles");
  const fr = t => { const f = F.frameOf(t); return f ? f.rank : null; };
  [["FIRST FLOOR BEAM LAYOUT PLAN", 0], ["GROUND FLOOR FRAMING PLAN", 0], ["ROOF BEAM LAYOUT", 0], ["2ND FLOOR SLAB LAYOUT PLAN", 1], ["FIRST FLOOR SLAB REINFORCEMENT PLAN", 2], ["PLINTH BEAM LAYOUT PLAN", 3], ["GROUND FLOOR PLAN", null], ["BEAM SCHEDULE", null], ["BEAM DETAILS", null], ["SLAB SECTION A-A", null], ["COLUMN LAYOUT PLAN", null], ["STAIR SLAB PLAN", null], ["RAFT SLAB PLAN", null], ["GENERAL NOTES", null]].forEach(([t, r]) => ok(fr(t) === r, `${t} -> ${fr(t)}`));
  const U = (id, floor, t) => ({id, floor, frame: F.frameOf(t)}), pk = F.framePick([U("a", "n1", "FIRST FLOOR BEAM LAYOUT PLAN"), U("b", "n1", "FIRST FLOOR SLAB REINFORCEMENT PLAN"), U("c", "n2", "2ND FLOOR BEAM LAYOUT PLAN"), U("d", "n2", "2ND FLOOR SLAB LAYOUT PLAN"), U("e", "n0", "PLINTH BEAM LAYOUT PLAN")]);
  ok(pk.get("a").beams && pk.get("a").slab && !pk.get("b").beams && !pk.get("b").slab && /another sheet/.test(pk.get("b").why), "one floor's beams and slab once: not again from its reinforcement drawing");
  ok(pk.get("c").beams && !pk.get("c").slab && pk.get("d").slab && !pk.get("d").beams, "a slab plan of its own: the slab from there, the beams from the beam plan");
  ok(pk.get("e").beams && !pk.get("e").slab, "plinth beams carry no slab");

  console.log("storeys by name");
  [["Ground Floor", 0], ["GROUND FLOOR PLAN", 0], ["First floor", 1], ["12TH FLOOR", 12], ["Level 3", 3], ["BASEMENT", -1], ["BASEMENT-2", -2], ["Lower ground floor", -0.5], ["Mezzanine", 0.5], ["ROOF", 900], ["TYPICAL FLOOR PLAN", null], ["2nd to 8th floor", null], ["LEVEL 12'-0\"", null], ["Parking", null]].forEach(([t, n]) => ok(F.levelNo(t) === n, `${t} -> ${F.levelNo(t)}`));
  ok(J(F.overOf([0, 1], [1, 900])) === J({how: "above", sure: true}), "framing plans for the first floor and the roof, none for the ground: each is the slab over the floor below");
  ok(J(F.overOf([0, 1], [0, 1])) === J({how: "same", sure: true}), "for the ground and the first, none for the roof: each is over its own floor");
  ok(F.overOf([0, 1], [0, 1, 900]).sure === false, "for all of them: not certain, to be looked at");
  ok(F.nextUp(0, [1, 2, 900]) === 1 && F.nextUp(2, [1, 2, 900]) === 900 && F.nextUp(0, [2]) === null, "the storey over a floor, and none when one is missing between them");

  console.log("lengths as they are written");
  [["12'-0\"", 12], ["11'-6\"", 11.5], ["10'-7 1/2\"", 10.625], ["9'", 9], ["3.600 M", 11.811], ["3600 MM", 11.811], ["10.5 FT", 10.5], ["10.5'", 10.5]].forEach(([t, v]) => { const q = F.readLen(t); ok(q && q.u === "ft" && near(q.v, v), `${t} = ${q && q.v} ft`); });
  ok(F.readLen("3.600").u === "?" && F.readLen("12'-14\"") === null && F.readLen("3'-0\"x7'-0\"") === null, "a figure with no unit says so; 14 inches, or a door's size, is no length here");

  ok(J(F.overOf([1], [1, 2, 900], new Map([[1, 15], [2, 27]]))) === J({how: "above", sure: true}) && J(F.overOf([0, 1], [0, 1], new Map([[0, 12], [1, 24]]))) === J({how: "same", sure: true}), "the slab's own level settles it: a first floor slab at +15' is over the ground floor, a ground floor slab at +12' over the same floor");

  console.log("several drawings on one sheet");
  { const box = (x, y, w, h) => [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]], G = [...box(100, 100, 300, 200), [100, 150, 400, 150], ...box(460, 100, 300, 200), ...box(800, 390, 20, 10), [0, 5, 1000, 5], [5, 0, 5, 500]], C = F.clustersOf(G, 1000, 500, 25, 60);
    ok(C.length === 2 && C.every(b => b[1] === 100 && b[3] === 300) && C.map(b => b[0]).sort((a, b) => a - b).join() === "100,460", "two plans 60 apart are two; a sheet's border joins nothing and a small table is no plan (" + J(C) + ")"); ok(F.clustersOf(G, 1000, 500, 70, 60).length === 1, "with less between them than the space asked for: one drawing");
    const tb = F.titleBoxes([{cx: 250, cy: 320}, {cx: 610, cy: 325}], C); ok(tb[0] && tb[0][0] === 100 && tb[1] && tb[1][0] === 460, "each title goes to the drawing over it"); ok(F.titleBoxes([{cx: 250, cy: 320}, {cx: 300, cy: 90}], C).every(b => b === null), "two titles on one drawing: neither has it"); ok(F.titleBoxes([{cx: 900, cy: 320}], C)[0] === null, "a title by no drawing has none"); }
  console.log("levels in the framing plans' titles");
  { const TI = ["BEAMS LAYOUT PLAN AT +15'-0\" T.O.C LEVEL (FIRST FLOOR SLAB)", "BEAMS LAYOUT PLAN AT +27'-0\" T.O.C LEVEL (2ND FLOOR SLAB)", "BEAMS LAYOUT PLAN AT +39'-0\" T.O.C LEVEL (3RD & TYP. FLOOR SLAB)", "BEAMS LAYOUT PLAN (MUMTY FLOOR SLAB)"].map((s, i) => ({s, x: 0, y: 1e5 * i, w: 1, h: 1})), R = F.readLevels(TI, true), H = F.heightsOf(R.levels);
    ok(R.levels.length === 3 && near(H.h.get(1).ft, 12) && near(H.h.get(2).ft, 12) && !H.h.has(0), "+15, +27 and +39 ft: 12 ft for the first and the second floor, nothing for the ground floor, whose own level is not written (" + J([...H.h].map(([n, q]) => [n, q.ft])) + ")"); ok(!F.readLevels(TI).levels.length, "on a section the same words are a title, not a level"); }

  console.log("levels on a section");
  /* ground 0, first +12'-0", second +23'-0", roof +34'-6" -> 12, 11, 11.5 ft */
  const S1 = [ln("GROUND FLOOR LVL. %%p0'-0\"", 10, 300), ln("FIRST FLOOR LVL. +12'-0\"", 10, 200), ln("SECOND FLOOR LVL. +23'-0\"", 10, 110), ln("ROOF LVL. +34'-6\"", 10, 20), ln("PARAPET LVL. +38'-0\"", 10, 5), ln("N.G.L. -1'-6\"", 10, 320), ln("LINTEL LVL. +7'-0\"", 10, 240), ln("SECTION A-A", 80, 400, 16)];
  let r = F.readLevels(S1), h = F.heightsOf(r.levels);
  ok(r.levels.length === 4 && !r.odd.length && near(h.h.get(0).ft, 12) && near(h.h.get(1).ft, 11) && near(h.h.get(2).ft, 11.5) && h.h.size === 3, "in one line each: 12, 11 and 11.5 ft; the parapet, the lintel and the natural ground are no floors (" + J([...h.h].map(([n, q]) => [n, q.ft])) + ")");
  ok(/FIRST FLOOR LVL\. \+12'-0" less GROUND FLOOR LVL\. ±0'-0"/.test(h.h.get(0).s), "and it says which two levels a height is from");
  /* the names in one column, the levels in another; ground +1'-6", first +12'-0" -> 10.5 ft */
  r = F.readLevels([ln("GROUND FLOOR", 10, 300), ln("+1'-6\"", 160, 301), ln("FIRST FLOOR", 10, 200), ln("+12'-0\"", 160, 199), ln("F.F.L", 10, 212), ln("9\"", 50, 50)]); h = F.heightsOf(r.levels);
  ok(r.levels.length === 2 && near(h.h.get(0).ft, 10.5), "a level beside its floor's name: 10.5 ft (" + J(r.levels.map(l => [l.n, l.ft])) + ")");
  r = F.readLevels([ln("GROUND FLOOR", 10, 300), ln("±0'-0\"", 20, 310), ln("1ST FLOOR", 10, 200), ln("+10'-9\"", 20, 210)]); h = F.heightsOf(r.levels); ok(near(h.h.get(0).ft, 10.75), "or under it: 10.75 ft");
  r = F.readLevels([ln("GROUND FLOOR FFL +0.450", 10, 300), ln("FIRST FLOOR FFL +3.950", 10, 200), ln("ROOF FFL +7.250", 10, 100)]); h = F.heightsOf(r.levels);
  ok(near(h.h.get(0).ft, 3.5 / 0.3048) && near(h.h.get(1).ft, 3.3 / 0.3048), "figures with no unit, 3.5 and 3.3 apart: metres = 11.483 and 10.827 ft");
  r = F.readLevels([ln("GROUND FLOOR FFL +0.50", 10, 300), ln("FIRST FLOOR FFL +12.50", 10, 200)]); ok(near(F.heightsOf(r.levels).h.get(0).ft, 12), "12 apart: feet");
  r = F.readLevels([ln("GROUND FLOOR FFL +0.50", 10, 300), ln("FIRST FLOOR FFL +7.50", 10, 200)]); ok(!r.levels.length && /no unit/.test(r.odd[0]), "7 apart is neither: not used, and said");
  r = F.readLevels([ln("GROUND FLOOR FFL +1'-6\"", 10, 300), ln("GROUND FLOOR SSL +1'-3\"", 10, 312), ln("FIRST FLOOR FFL +12'-6\"", 10, 200), ln("FIRST FLOOR SSL +12'-0\"", 10, 212)]); h = F.heightsOf(r.levels); ok(near(h.h.get(0).ft, 11), "finished to finished, never finished to structural: 11 ft");
  r = F.readLevels([ln("GROUND FLOOR LVL +0'-0\"", 10, 300), ln("FIRST FLOOR LVL +12'-0\"", 10, 200), ln("FIRST FLOOR LVL +12'-6\"", 300, 200)]); ok(r.levels.length === 1 && /two levels/.test(r.odd[0]), "one floor with two levels: neither is taken, and said");
  r = F.readLevels([ln("GROUND FLOOR LVL +0'-0\"", 10, 300), ln("SECOND FLOOR LVL +21'-0\"", 10, 100)]); h = F.heightsOf(r.levels); ok(!h.h.size && /between/.test(h.odd[0]), "a floor missing between two levels: no height from them");
  h = F.heightsOf([{n: 0, ft: 0, name: "GROUND FLOOR", s: "a"}, {n: 1, ft: 40, name: "FIRST FLOOR", s: "b"}]); ok(!h.h.size && /not a storey/.test(h.odd[0]), "40 ft from floor to floor: not used");
  ok(!F.readLevels([ln("GROUND FLOOR PLAN", 10, 10), ln("12'-0\"", 10, 20), ln("BED ROOM 12'-0\"x11'-0\"", 50, 20)]).levels.length, "a plan's title and its dimensions are no levels");

  console.log("notes");
  const n = F.readNotes([ln("FLOOR TO FLOOR HEIGHT = 11'-6\"", 0, 0), ln("GROUND FLOOR HEIGHT 13'-0\"", 0, 10), ln("CLEAR HEIGHT 10'-0\"", 0, 20), ln("CLEAR COVER TO BEAMS 1 1/2\"", 0, 30), ln("ALL BEAMS ARE 9\"x21\" UNLESS NOTED", 0, 40), ln("DOOR HEIGHT 7'-0\"", 0, 50)]);
  ok(n.h.length === 2 && n.clr.length === 1 && near(n.clr[0].ft, 10) && n.bd.length === 1 && n.bd[0].in === 21, "floor to floor, clear height and the beams' depth (" + J([n.h.map(q => [q.n, q.ft]), n.bd.map(q => q.in)]) + ")");
  ok(near(F.noteFor(n.h, 0, "ft").ft, 13) && near(F.noteFor(n.h, 1, "ft").ft, 11.5), "the ground floor's own note goes before the one for every floor");
  ok(F.noteFor([{n: null, ft: 11, s: "a"}, {n: null, ft: 12, s: "b"}], 1, "ft").twice.length === 2, "two notes that disagree: neither, and both are said");
  const us = F.usual([{v: 24, w: 41}, {v: 18, w: 41}, {v: 24, w: 80}]); ok(us.v === 24 && near(us.share, 121 / 162) && us.n === 2, "the usual depth: the one most of the length has"); ok(F.usual([]) === null, "none written: none");

  console.log("the floors per Sft of slab");
  /* slab 1000 Sft each; concrete 600, 610, 750 cft -> 0.60, 0.61, 0.75; the others' middle 0.68, 0.675, 0.605 -> -11.8 %, -9.6 %, +24 % */
  let c = F.compareFloors([{name: "Ground", slab: 1000, v: {concrete: 600, masonry: 300}}, {name: "First", slab: 1000, v: {concrete: 610, masonry: 330}}, {name: "Second", slab: 1000, v: {concrete: 750, masonry: 0}}]);
  ok(near(c.rows[2].per.concrete, 0.75) && near(c.rows[2].diff.concrete, 0.75 / 0.605 - 1) && c.off.some(o => o.name === "Second" && o.what === "concrete") && !c.off.some(o => o.name === "First" && o.what === "concrete"), "0.60, 0.61 and 0.75 cft / Sft: the second floor is 24 % over the others, the first 9.6 % under and not listed");
  ok(near(c.rows[1].diff.masonry, 0.1) && !c.off.some(o => o.what === "masonry" && o.name === "First") && c.rows[2].diff.masonry === null, "exactly 10 % is not more than 10 %; a floor with none of it is not compared");
  c = F.compareFloors([{name: "G", slab: 0, v: {concrete: 5}}, {name: "1", slab: 10, v: {concrete: 5}}]); ok(!c.off.length && c.rows[0].per.concrete === null && c.rows[1].diff.concrete === null, "a floor with no slab measured, or alone: nothing to compare");
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
