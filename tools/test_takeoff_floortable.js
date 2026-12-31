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

  console.log("a section's column of levels, held against what is drawn");
  /* drawn at 4 points to the foot: a mark at level v is at y = 1000 - 4 v. L: [[name, level as written, where it is drawn (ft)]] */
  const K = 4, col = (L, x, o) => L.flatMap(([n, t, v]) => o ? [ln(n + " (" + t + ")", x, 1000 - K * v, 5)] : [ln(n, x, 1000 - K * v - 6, 5), ln(t, x, 1000 - K * v, 5)]), hs = r => J([...F.heightsOf(r.levels).h].map(([n, q]) => [n, q.ft]));
  /* 0.6, 5.1, 9.0, 12.9 m -> 4.5, 3.9, 3.9 m */
  const M1 = [["GROUND FLOOR", "0.60 M", 0.6 / 0.3048], ["1ST FLOOR", "5.1 M", 5.1 / 0.3048], ["2ND FLOOR", "9.0 M", 9 / 0.3048], ["ROOF TOP", "12.9 M", 12.9 / 0.3048]];
  r = F.readLevels(col(M1, 100, true).concat(ln("SITE LEVEL ( 0.0M )", 100, 1003, 5), ln("TOP ROOF +16.2 M", 700, 300, 5), ln("LINTEL LEVEL (2.44)", 100, 960, 5))); h = F.heightsOf(r.levels);
  ok(near(h.h.get(0).ft, 4.5 / 0.3048) && near(h.h.get(1).ft, 3.9 / 0.3048) && near(h.h.get(2).ft, 3.9 / 0.3048) && h.h.size === 3 && !r.odd.length, "“1ST FLOOR (5.1 M)”, levels in brackets: 4.5, 3.9 and 3.9 m; a roof's note elsewhere on the sheet does not spoil the section's own (" + hs(r) + ")");
  ok(!F.readLevels([ln("GROUND FLOOR (3.5 M)", 10, 10), ln("1ST FLOOR (7.0 M)", 400, 10), ln("2ND FLOOR (10.5 M)", 800, 10)]).levels.length, "figures in brackets that do not stand over each other are no section's levels");
  /* basement -20, lower ground -9 written +9'-0", ground +2, first +13, roof +24: 11 ft each */
  const B1 = [["Basement", "Lev.-20'-0\"", -20], ["Lower Gr. Floor", "Lev.+9'-0\"", -9], ["Ground Floor", "Lev.+2'-0\"", 2], ["1st Floor", "Lev.+13'-0\"", 13], ["Roof", "Lev.+24'-0\"", 24]], road = [ln("Road Level", 100, 994, 5), ln("Lev. ± 0'-0\"", 100, 1000, 5)];
  r = F.readLevels(col(B1, 100).concat(road)); h = F.heightsOf(r.levels);
  ok([-1, -0.5, 0, 1].every(n => near(h.h.get(n).ft, 11)), "“Lower Gr. Floor” is the lower ground floor; its +9'-0\" is drawn 9 ft under 0, so it is -9'-0\": 11 ft for every floor (" + hs(r) + ")"); ok(/drawn at -9 ft, so read as below 0/.test(h.h.get(-1).s), "and the table says it was read so");
  r = F.readLevels(col(B1.map(q => q[0] === "Lower Gr. Floor" ? ["Service deck", "Lev.-9'-0\"", -9] : q), 100).concat(road)); h = F.heightsOf(r.levels);
  ok(!h.h.has(-1) && near(h.h.get(0).ft, 11) && h.odd.some(o => /another level is written between them \(Lev\.-9'-0"\)/.test(o)), "a floor between whose name is not known: never one storey of 22 ft, and said (" + J(h.odd) + ")");
  /* the basement written 8 ft down, drawn 12 */
  r = F.readLevels(col([["Basement", "Lev.-6'-0\"", -10], ["Ground Floor", "Lev.+2'-0\"", 2], ["1st Floor", "Lev.+13'-0\"", 13], ["2nd Floor", "Lev.+24'-0\"", 24], ["Roof", "Lev.+35'-0\"", 35]], 100)); h = F.heightsOf(r.levels);
  ok(!h.h.has(-1) && h.h.size === 3 && h.odd.some(o => /8 ft by the levels written .* but drawn 12 ft apart/.test(o)), "8 ft by its level and 12 ft as drawn: not used, and said");
  r = F.readLevels(col([["Ground Floor", "Lev.+2'-0\"", 2], ["1st Floor", "Lev.+13'-0\"", 9], ["2nd Floor", "Lev.+24'-0\"", 31], ["Roof", "Lev.+36'-0\"", 36]], 100)); h = F.heightsOf(r.levels); ok(h.h.size === 3 && near(h.h.get(2).ft, 12) && !h.odd.length, "a section that is not to scale: the written levels stand");
  r = F.readLevels(col([["Ground Floor", "Lev.+2'-0\"", 2], ["1st Floor", "Lev.+13'-0\"", 13], ["Roof", "Lev.+24'-0\"", 24]], 100).concat(col([["Ground Floor", "Lev.+2'-0\"", 2], ["1st Floor", "Lev.+15'-0\"", 15], ["Roof", "Lev.+28'-0\"", 28]], 900))); h = F.heightsOf(r.levels); ok(!h.h.size && r.odd.length === 2, "two buildings' sections with different levels on one sheet: neither is taken, and said");

  ok(F.levelLine("LOWER GR. FLOOR (9'-0\")") && F.levelLine("FIRST FLOOR LVL. +11'-0\"") && !F.levelLine("BEAMS LAYOUT PLAN AT +15'-0\" T.O.C LEVEL") && !F.levelLine("SECTION A-A") && !F.levelLine("GROUND FLOOR PLAN") && !F.levelLine(""), "a level's line is told from a sheet's title");

  console.log("the slab, from a section's own dimensions");
  /* 11 ft floor to floor: 8" of slab and 10'-4" clear under it, at x 130; a slab's dimension is drawn at the level, the clear height in the middle of the storey */
  const dims = (L, x) => L.flatMap(([top, sl, cl, H, slv]) => [ln(sl, x, 1000 - K * (top - slv / 2), 3), ln(cl, x, 1000 - K * (top - slv - (H - slv) / 2), 3)]), C2 = col([["Ground Floor", "Lev.+2'-0\"", 2], ["1st Floor", "Lev.+13'-0\"", 13], ["2nd Floor", "Lev.+24'-0\"", 24], ["Roof", "Lev.+35'-0\"", 35]], 100), sl = L => { const q = F.readLevels(L); return F.readSlabs(L, q, F.heightsOf(q.levels).h); };
  let q = sl(C2.concat(dims([[13, "8\"", "10'-4\"", 11, 8 / 12], [24, "8\"", "10'-4\"", 11, 8 / 12], [35, "6\"", "10'-6\"", 11, 0.5]], 130)));
  ok(q.t.size === 3 && near(q.t.get(0).ft, 8 / 12) && near(q.t.get(1).ft, 8 / 12) && near(q.t.get(2).ft, 0.5) && q.t.get(0).s === "8\" over 10'-4\" clear", "8\" and 10'-4\" make the 11 ft: an 8\" slab over the ground and the first floor, 6\" under the roof (" + J([...q.t].map(([n, v]) => [n, v.ft])) + ")");
  ok(!sl(C2.concat(dims([[13, "9\"", "9'-6\"", 11, 0.75]], 130))).t.size, "9\" and 9'-6\" do not make 11 ft: no slab");
  ok(!sl(C2.concat(ln("8\"", 130, 1000 - K * 7, 3), ln("10'-4\"", 130, 1000 - K * 1.6, 3), ln("8\"", 700, 1000 - K * 12.7, 3), ln("10'-4\"", 700, 1000 - K * 7.2, 3))).t.size, "a wall and a room that happen to make 11 ft, not at a level or far from the section: no slab");
  q = sl(C2.concat(dims([[13, "8\"", "10'-4\"", 11, 8 / 12]], 130), dims([[13, "6\"", "10'-6\"", 11, 0.5]], 60))); ok(!q.t.size && /two slabs over one floor/.test(q.odd[0]), "8\" on one side and 6\" on the other: neither, and said");
  { const L = col(M1, 100, true).concat([[5.1, 0.25, 4.25, 4.5], [9, 0.25, 3.65, 3.9]].flatMap(([top, s1, c1, H]) => [ln(String(s1).slice(1), 160, 1000 - K * (top - s1 / 2) / 0.3048, 3), ln(String(c1), 162, 1000 - K * (top - s1 - (H - s1) / 2) / 0.3048, 3)])); q = sl(L); ok(q.t.size === 2 && near(q.t.get(0).ft, 0.25 / 0.3048) && near(q.t.get(1).ft, 0.25 / 0.3048), "in metres: .25 and 4.25 make 4.5, .25 and 3.65 make 3.9"); }

  console.log("each floor's own level, on its plan");
  const pl = (n, name, ...L) => ({n, name, lines: L.map((t, i) => ln(t, 10, 10 * i))});
  r = F.planLevels([pl(0, "Ground floor", "+2'-0\"", "+2'-0\"", "+0'-6\"", "+2'-0\"", "LOBBY", "12'-0\""), pl(1, "1st floor", "F.F.L +14'-0\"", "+14'-0\""), pl(2, "2nd floor", "+26'-0\"", "+26'-0\" B7 (12\"x24\")"), pl(null, "Penthouse floor", "+38'-0\"")]); h = F.heightsOf(r.levels);
  ok([0, 1, 2].every(n => near(h.h.get(n).ft, 12)) && h.h.size === 3, "+2, +14 and +26 ft on the plans, a penthouse at +38: 12 ft each; the porch at +0'-6\" is not the floor's (" + hs(r) + ")");
  r = F.planLevels([pl(0, "Ground floor", "+2'-0\"", "+0'-6\""), pl(1, "1st floor", "+14'-0\""), pl(2, "2nd floor", "+26'-0\"")]); ok(r.levels.length === 2 && /more than one level/.test(r.odd[0]), "half and half: that floor's level is not known, and said");
  r = F.planLevels([pl(1, "1st floor", "+14'-0\""), pl(2, "2nd floor", "+26'-0\""), pl(null, "Penthouse floor", "+50'-0\"")]); ok(F.heightsOf(r.levels).h.size === 1, "a penthouse 24 ft up may be two storeys up: no height from it");
  ok(!F.planLevels([pl(0, "Ground floor", "±0'-0\"", "-0'-2\""), pl(1, "1st floor", "±0'-0\"", "±0'-0\"")]).levels.length, "every floor's own ±0'-0\": no level of the building, and nothing said");
  ok(J(F.storeysOf({n: null, lv: [], name: "Typical 2nd to roof"}, [0, 1, 2, 3, 4, 900])) === "[2,3,4]" && !F.storeysOf({n: null, lv: [], name: "Typical 2nd to roof"}, [0, 1, 2, 4]).length && J(F.storeysOf({n: 3, lv: [3], name: "3rd floor"}, [])) === "[3]", "“2nd to roof” is every storey from there up, when none is missing");
  ok(F.frameOf("OPENING IN FLOOR SLAB") === null && F.frameOf("FIRST FLOOR SLAB LAYOUT") !== null, "“Opening in floor slab” is a note, not a framing plan");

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
