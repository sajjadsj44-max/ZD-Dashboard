#!/usr/bin/env node
/* Unit tests of takeoff/request.js in plain Node: the levels a typical floor stands for, as people write them, and requests read into action, items, floor,
   what is in and out, marks and sizes — every one of tools/takeoff_requests.json, half of them Roman Urdu, each the right action or the right question.
     node tools/test_takeoff_request.js */
const path = require("path"), {pathToFileURL} = require("url");
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ " + m); } }, J = JSON.stringify;
(async () => {
  const R = await import(pathToFileURL(path.join(__dirname, "..", "takeoff", "request.js")).href);
  console.log("Levels");
  const L = (t, want, exc) => { const r = R.parseLevels(t); ok(J(r.levels) === J(want) && !r.why && (!exc || J(r.except) === J(exc)), `${t} -> ${R.sayLevels(r.levels)}${r.except.length ? " (without " + R.sayLevels(r.except) + ")" : ""}${r.why ? " [" + r.why + "]" : ""}`); };
  const W = (t, rx) => { const r = R.parseLevels(t); ok(rx.test(r.why), `${t} -> ${r.why}`); };
  L("5-12 except 9", [5, 6, 7, 8, 10, 11, 12], [9]); L("Levels 05 to 12 except Level 09", [5, 6, 7, 8, 10, 11, 12], [9]); L("Levels 06-12 except Level 09", [6, 7, 8, 10, 11, 12], [9]);
  L("Typical 3rd to 10th floor", [3, 4, 5, 6, 7, 8, 9, 10]); L("1st–8th", [1, 2, 3, 4, 5, 6, 7, 8]); L("ground to 4th", [0, 1, 2, 3, 4]); L("2, 3, 5", [2, 3, 5]); L("2 and 4", [2, 4]);
  L("first to third floor", [1, 2, 3]); L("05 se 12 tak, 09 chhor kar", [5, 6, 7, 8, 10, 11, 12], [9]); L("05 se 12 tak 09 chor kar", [5, 6, 7, 8, 10, 11, 12], [9]); L("3 se 10 tak siwaye 7 aur 8", [3, 4, 5, 6, 9, 10], [7, 8]);
  L("basement 2 to ground", [-2, -1, 0]); L("Level 7", [7]); L("L5-L9 excluding L7", [5, 6, 8, 9], [7]); L("5-8, 10-12", [5, 6, 7, 8, 10, 11, 12]);
  W("8th to roof", /how many floors/); W("12 to 5", /backwards/); W("typical", /no level/); W("5 to 9 except the lift", /lift/);
  ok(R.sayLevels([5, 6, 7, 8, 10, 11, 12]) === "5–8, 10–12" && R.sayLevels([1, 2]) === "1, 2" && R.sayLevels([-1, 0, 1, 2]) === "B1–2" && R.sayLevels([3]) === "3", "written back short");
  ok(J(R.levelsOfName("Level 09")) === "[9]" && J(R.levelsOfName("Ground floor")) === "[0]" && J(R.levelsOfName("Typical 5th to 7th")) === "[5,6,7]" && !R.levelsOfName("Roof").length && !R.levelsOfName("Plan 1").length && !R.levelsOfName("Mezzanine floor").length && !R.levelsOfName("").length, "levels of a floor's name; a roof, a mezzanine or “Plan 1” is none");
  console.log("Requests");
  const D = JSON.parse(require("fs").readFileSync(path.join(__dirname, "takeoff_requests.json"), "utf8")), low = v => typeof v === "string" ? v.toLowerCase() : v;
  for (const [set, Q] of Object.entries(D).filter(e => Array.isArray(e[1]))) { let n = 0; for (const q of Q) { let bad = []; try { const G = R.readRequest(q.t).steps; if (G.length !== q.want.length) bad.push(G.length + " steps: " + G.map(s => s.action).join(" + ")); else q.want.forEach((w, i) => { for (const k in w) if (J(low(G[i][k])) !== J(low(w[k]))) bad.push(`${k} ${J(G[i][k])}, not ${J(w[k])}`); if (!("ask" in w) && G[i].ask) bad.push("asks: " + G[i].ask); }); } catch (e) { bad = ["threw " + e.message]; } if (bad.length) ok(false, q.t + " — " + bad.join("; ")); else n++; } ok(n === Q.length, `${set}: ${n} of ${Q.length} read right`); }
  ok(D.requests.length === 60 && D.requests.filter(q => R.isRoman(q.t)).length >= 30, "the 60 requests: " + D.requests.filter(q => R.isRoman(q.t)).length + " in Roman Urdu");
  { const G = R.readRequest('columns floor 11 ft beam 21" slab 7"').steps[0]; ok(G.action === "columns" && G.h_ft === 11 && G.beam_in === 21 && G.slab_in === 7 && !G.ask, "columns with their floor, beam and slab"); } { const G = R.readRequest('beams below 7 1/2" slab').steps[0]; ok(G.slab_in === 7.5 && !G.ask, 'a fraction: 7 1/2"'); }
  ok(!R.isRoman("measure all rooms and count doors on this page, then do the walls 9 inch") && R.isRoman("sare darwaze gino"), "English is not taken for Roman Urdu");
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
