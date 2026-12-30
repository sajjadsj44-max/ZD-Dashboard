/* ------------------------------------------------------------------ Clean drawing: what each object of an AutoCAD drawing is

   Real drawings are not tidy: the dimensions are on a layer called "DI", a bed or a door sits on the wall layer, the column hatch is
   forty thousand loose lines, a grid line has the same layer as the notes. So every object is judged by itself, in this order:
     1. what it is        a dimension, a leader, a hatch, a point, a construction line — whatever its layer;
     2. its block         BED, WC, DB, DOOR … and an unnamed small block with curves in it (a sofa, a basin), never one with a door's swing;
     3. its shape         a bubble with a grid number at the end of a long line, a long dash-dot line, a revision cloud's scallops;
     4. its text          a door tag, a room's name or size, a dimension typed by hand, a section's mark;
     5. its layer's name  and, for a name that says nothing, what is mostly on that layer.
   What none of these can tell is "other": never hidden by a purpose, so a wall on a strange layer stays in sight.

   classify(pg, layers) -> {cat (a kind's index for every primitive), tcat (for every text), n: {kind: objects}, by: {kind: Map layer -> objects}, layer: [kind]}
   Pure: no page, no project. tools/test_takeoff_clean.js runs it on small made-up drawings. */

export const KINDS = [   // [key, name, what is in it]
  ["other", "Other lines", "what the drawing does not say — left on"],
  ["wall", "Walls", "walls, partitions, parapets"],
  ["col", "Columns & RCC walls", "columns"],
  ["open", "Doors, windows & glass", "doors, windows, shutters, glazing"],
  ["tag", "Door & window tags", "D1, W2, V3 and their circles"],
  ["title", "Plan titles", "GROUND FLOOR PLAN, SECTION A-A"],
  ["name", "Room names & sizes", "room names, sizes, unit numbers"],
  ["stair", "Stairs, lifts & ramps", "steps, lifts, escalators"],
  ["rail", "Railings", "railings, balcony and steel frames"],
  ["beam", "Beams & slab lines", "beams, lintels, slab edges"],
  ["hatchw", "Wall & column hatch", "the hatch inside walls and columns"],
  ["grid", "Grid lines & numbers", "grid lines, their bubbles, centre lines"],
  ["dim", "Dimensions", "dimensions, typed sizes, dimension layers"],
  ["sect", "Section & level marks", "section, elevation, level and north marks"],
  ["cloud", "Revision clouds", "clouds and revision marks"],
  ["elec", "Electrical points", "lights, switches, sockets, DB, AC, data"],
  ["mep", "Pipes, ducts & fire", "plumbing, drainage, gas, HVAC, fire fighting"],
  ["furn", "Furniture & fixtures", "furniture, sanitary, kitchen, trees, cars"],
  ["hatch", "Other hatch & patterns", "floor, tile and shading patterns"],
  ["text", "Notes & leaders", "notes, leaders, other text"],
  ["extra", "Extra lines", "construction lines, points, borders, earlier takeoff layers"]
];
export const KIX = Object.fromEntries(KINDS.map((k, i) => [k[0], i]));
const NOISE = ["grid", "dim", "sect", "cloud", "elec", "mep", "furn", "hatch", "text", "extra"];
/* what each job needs hidden: everything else stays */
export const USES = [
  {id: "area", name: "Floor area", tip: "Rooms, floors, ceilings, skirting: walls, columns, doors, stairs and room names", hide: [...NOISE, "tag", "beam", "hatchw"]},
  {id: "open", name: "Doors & windows", tip: "Counting: the openings with their tags, and the walls they are in", hide: [...NOISE, "name", "beam", "hatchw", "stair"]},
  {id: "wall", name: "Masonry & plaster", tip: "Walls, columns and openings, with the wall hatch that tells RCC from block", hide: [...NOISE, "tag", "name", "beam", "stair", "rail"]},
  {id: "str", name: "Structure", tip: "Columns, RCC walls, beams and slab edges, with the grid", hide: NOISE.filter(k => k !== "grid" && k !== "text").concat(["tag", "name"])}
];

/* ---- names. The first that fits wins: what is certainly not the building first, so "Column Hatch" is a hatch and "COL-GRID" a grid */
const W = s => new RegExp("(^|[^a-z])(" + s + ")(?![a-z])", "i");   // a whole word, "_", "-", "$" and digits being breaks
const LAYER_RX = [
  ["extra", /defpoint|title ?block|\bviewports?\b|\bvport|\blogo\b|sheet ?(frame|border)|^(qto|boq)[-_]|gap-?bridge|unmatched/i], ["extra", W("borders?|stamp|seal|vp|no ?plot|non ?plot")],
  ["cloud", /cloud|revision/i], ["cloud", W("rev|delta")],
  ["hatchw", /(wall|colu?mn|\bcol\b|r\.?c\.?c|conc|masonry|block).*(hatch|hach|patt|fill)|(hatch|hach|patt|fill).*(wall|colu?mn|\bcol\b|r\.?c\.?c|conc|masonry|block)/i],
  ["hatch", /hatch|\bhach|pattern|\bpatt\b|poche/i], ["hatch", W("tiles?|tiling|shade|shading")],
  ["dim", /dimen|\bdims?\b|[-_ ]dims?([-_ \d]|$)|^dims?[-_ \d]/i], ["dim", /^di$/i],
  ["grid", /grid|centre ?-?line|center ?-?line|bubble/i], ["grid", W("axis|axes|c ?[-_./] ?l|cen|center|centre|cl")],
  ["sect", /section|call ?-?out|(elev|level|north|sec)[a-z]*[-_ ]*(mark|tag|sym|arrow|line|call)/i], ["sect", W("sec|sect|north|lev|lvl|levels?")],
  ["wall", /masonry|block ?work|brick ?work/i], ["open", /\bdoors?\b(?!.*(tag|no|name))/i],
  ["furn", /^(?!.*\bwalls?\b).*(mdf|joinery|wardrobe|cupboard)/i],
  ["mep", /^(ps|fs|fa|ff|hvac|mech|plumb|pl|ac|p|m|w|ss|sw)[-_](?!wall|win|door|text)[a-z]/i],
  ["elec", /elect|light(?!weight)|lamp|\blcd\b|socket|switch|conduit|wiring|cable|cctv|telephone|\bups\b|smoke|speaker|lighting/i], ["elec", W("elec|ele|e|el|power|tv|data|tel|d\\.?b\\.?|j\\.?b\\.?|fan|fans")],
  ["mep", /plumb|pipe|duct|sprink|\bfire\b|hydrant|drain|sewer|sewage|\bhvac\b|\bmep\b|air[-_ ]?(dev|con|term)|geyser|manhole|valve|\btraps?\b|\ba\.?c\.? ?equip|water ?(supply|line|heater)/i], ["mep", W("mep|gas|wh|a\\.?c\\.?|exhaust|fcu|ahu|vrf")],
  ["furn", /fixt|fict|furn|\bbath|kitchen|\bkit\b|sanit|plant|\btrees?\b|foliage|landscap|\bcar+s?\b|vehicle|parking|people|human|figure|chair|sofa|appliance|equip|marble|counter|wood|decor|cushion|toilet|\bgym\b/i], ["furn", W("fix|bed|beds|table|wc|ff ?e")],
  ["tag", /(door|window|win|opening)s?[-_ ]*(tag|no|num|name|mark|text|id)/i], ["tag", /^\s*d\s*-\s*w\s*$|\btags?\b/i],
  ["stair", /stair|\bsteps?\b|tread|\briser|\bramp|\blifts?\b|elevator|escalator|ladder/i],
  ["open", /door|window|shutter|shop ?front|store ?front|glass|glaz|curtain ?wall|ventilator|louver|louvre|fenest/i], ["open", W("win|wn|dr|gate|gates|vent|glz")],
  ["rail", /rail|balust|balcon|handrail|(metal|steel|m\.?s\.?) ?-?.*frame/i], ["rail", W("rall|hr")],
  ["beam", /beam|lintel|\bslab|\bbm\b|plinth/i],
  ["col", /colu?mn|\bcols?\b|shear ?wall|r\.?c\.?c\.? ?-?wall|core ?wall/i],
  ["wall", /wall|partition|parapet|\brcc\b|\bconc(rete)?\b|\bblock\b|brick|boundary/i],
  ["text", /te?xt|title|tital|\bnote|anno|label|lable|leader|legend|\bareas?\b|\bsizes?\b|\bnames?\b|symbol|schedule|table|remark|font|arrows?\b/i]
];
export function layerKind(name){ const s = String(name || ""), base = s.replace(/^.*\$0\$/, "").replace(/^[^|]*\|/, "");   // (bound or attached reference: "XREF$0$WALL", "XREF|WALL")
  for (const [k, rx] of LAYER_RX) if (rx.test(base)) return k; return "other"; }

const BLOCK_RX = [
  ["grid", /grid|bubble|\baxis\b/i], ["cloud", /cloud|revision|\bdelta\b/i],
  ["sect", /section|sec[-_ ]?(call|mark)|call ?-?out|\bnorth|elev[a-z]*[-_ ]?(mark|tag)|\blevel|lvl|\bffl\b|\bn\.?s\.?l\b/i], ["extra", /title ?block|border|\bsheet|\bstamp|\blogo/i],
  ["elec", /light|lamp|switch|socket|\blcd\b|\bcctv|speaker|\bups\b|\bd\.?b\b|\bj\.?b\b|\bfan\b|smoke|detector|telephone|intercom|\bgpo\b|\btv\b(?! ?tro)/i], ["elec", /^(db|jb|sb|ups)[-_ \d]*$/i],
  ["mep", /pipe|riser|duct|sprink|valve|hydrant|\bfire|extinguisher|diffuser|grill|manhole|gully|floor ?drain|\bfd\b|geyser|\ba\.?c\b|\bfcu\b|\bahu\b|\bstack\b|breeching|\btrap\b/i],
  ["furn", /bed(?!room)|sofa|chair|table|desk|\bwc\b|\bw\.c|commode|toilet|\bwb\b|wash|basin|sink|shower|bath|tub\b|jacuzzi|bidet|urinal|stove|oven|hob\b|range|fri[dg]+ge|frige|fridge|refrig|\bref\b|cupboard|wardrobe|cabinet|trolly|trolley|cushion|couch|furn|tree|plant|shrub|\bcar\b|vehicle|bike|person|people|man\b|treadmill|gym|carpet|lamp|dining|estufa|chaise|counter|burner|microwave|cooker|machine/i],
  ["stair", /stair|\blift|elevator|escalator|\bstep/i],
  ["open", /door|window|shutter|\bgate|\bwin\b|^[ds]?d[-_ ]?\d{1,2}[a-z]?$|^w[-_ ]?\d{1,2}[a-z]?$|ventilator|glaz/i],
  ["col", /colu?mn|^c[-_]?\d{1,2}$/i]
];
export function blockKind(name){ const s = String(name || "").replace(/^.*\$0\$/, "").replace(/^[^|]*\|/, ""); if (!s || /^(\*|a\$c)/i.test(s)) return ""; for (const [k, rx] of BLOCK_RX) if (rx.test(s)) return k; return ""; }

/* ---- texts */
const clean = s => String(s || "").replace(/[’′`]/g, "'").replace(/[”“″]|''/g, "\"").replace(/\s+/g, " ").trim();
const FI = "\\d+\\s*'\\s*-?\\s*(?:\\d+(?:\\.\\d+)?)?(?:\\s*-?\\s*\\d+\\s*/\\s*\\d+)?\\s*\"?", IN = "\\d*(?:\\.\\d+)?(?:\\s*-?\\s*\\d+\\s*/\\s*\\d+)?\\s*\"";
const DIM_RX = new RegExp("^(?:[rRØø±]\\s*)?(?:" + FI + "|" + IN + ")(?:\\s*(?:wide|thk\\.?|thick|high|clear|typ\\.?|c/c|o/c))?$", "i"), MM_RX = /^\d{3,5}(\.\d+)?( ?mm)?$/;
const SIZE_RX = new RegExp("(?:" + FI + "|" + IN + "|\\d+(?:\\.\\d+)?)\\s*(?:x|×|\\*)\\s*(?:" + FI + "|" + IN + "|\\d+(?:\\.\\d+)?)", "i");
const NAME_RX = /\b(bed ?-?rooms?|bed|lounge|living|drawing(?= ?(room|\/|$))|dining|family|tv lounge|kitchen(ette)?|pantry|bath(room)?s?|toilets?|powder|wash(room)?|w\.?c\.?|dress(ing|er)?|ward ?robe|closet|store|laundry|utility|servant|maid|kids|guard|lobby|foyer|entrance|passage|corridor|gallery|balcony|terrace|veranda[h]?|porch|patio|court|lawn|garden|hall|room|rm|office|reception|conference|meeting|shop|retail|atrium|prayer|mosque|gym|lift|elevator|stairs?|stair ?-?well|stair ?-?case|duct|shaft|void|o\.?t\.?s|open to sky|plant|electrical|pump|generator|parking|ramp|study|apartment|apt|unit|flat|suite|penthouse|roof|garbage|chute|janitor|security|cafe|restaurant|kiosk|bay)\b/i;
const UNIT_RX = /^(lg|ug|gf|ff|sf|tf|mz|shop|unit|apt|flat|office|suite|kiosk)\s*[-#. ]\s*[a-z]?-?\d{1,4}\s*[a-z]?$/i;   // (LG-01, GF-12, LG-K1: a shop or flat by its number)
const TITLE_RX = /^(lower |upper )?(basement|mezzanine|ground|first|second|third|fourth|fifth|typical|roof|\d{1,2} ?(st|nd|rd|th))( floor)?( ?[-#]? ?\d{1,2})?$|\b(floor|basement|ground|roof|typical|site|mezzanine|layout|key) ?(level)? ?plan\b|\bplan\b.*\b(floor|level)\b|floor plan/i;
const BEAM_RX = /^\d?(r|f|g|p|t|l|s|c|i|m|x)?b[- .]?\d{1,3}[a-z]?\b.{0,24}$|^\d{2,4}\s*(mm)?\s*[x×*]\s*\d{3,4}\s*(mm)?$|^\d{1,2}(\.\d+)?"\s*[x×*]\s*\d{1,2}(\.\d+)?"$/i, COL_RX = /^(c|sw|cw|lw|rw)[- .]?\d{1,3}[a-z]?$/i, BARE_RX = /^\d{1,2}\s*[x×*]\s*\d{1,2}$/i;
const TAG_RX = /^(d|dd|sd|fd|gd|md|wd|ad|pd|w|cw|sw|fw|gw|v|vt|dw|dwd|g|rs|sh|l|lv)\s*[-./]?\s*\d{1,3}\s*[a-z]?\s*['"]?$/i, GRID_RX = /^[a-z]{1,2}['.]?\d{0,2}$|^\d{1,2}[a-z'.]?(\.\d)?$/i, SECT_RX = /^(sec(tion)?|sc|elev(ation)?|det(ail)?)\b[-. ]*[a-z0-9' -]{0,6}$/i;

export function textKind(s0){
  const s = clean(s0); if (!s) return "";
  if (DIM_RX.test(s) && /\d/.test(s)) return "dim"; if (UNIT_RX.test(s)) return "name"; if (BEAM_RX.test(s)) return "beam"; if (TAG_RX.test(s)) return "tag"; if (COL_RX.test(s)) return "col"; if (TITLE_RX.test(s) && s.length <= 60) return "title";
  if (SIZE_RX.test(s) && s.length <= 48) return "name"; if (SECT_RX.test(s)) return "sect"; if (NAME_RX.test(s) && s.length <= 40 && !/[:=]|\bshall\b|\bto be\b|\bas per\b|\brefer\b|\bnote\b/i.test(s)) return "name";
  return "";
}

/* ---- the drawing */
export function classify(pg, layers){
  const K = KIX, n = pg.n, tn = pg.tn || 0, NE = pg.ents.length, subs = pg.subs || [], N = NE + subs.length, U = pg.leaf || pg.ent, TU = pg.tU || pg.tE || new Int32Array(tn), ft = pg.ptPerFt > 0 ? pg.ptPerFt : 1, bb = pg.bb, tB = pg.tB;
  const rec = u => u < 0 ? null : u < NE ? pg.ents[u] : subs[u - NE], up = u => u >= NE ? subs[u - NE].p : -1;
  const cat = new Uint8Array(n), tcat = new Uint8Array(tn), OPN = K.open, solid = new Set([K.wall, K.col, K.open, K.stair, K.rail, K.beam]);

  /* the texts by what they say; the layer's own votes with them */
  const tk = new Array(tn), LN = layers.length, lt = Array.from({length: LN}, () => ({tx: 0, dim: 0, dims: 0, ob: 0, ht: 0, ins: 0, ln: 0}));
  for (let t = 0; t < tn; t++) { tk[t] = textKind(pg.tS[t]); const q = lt[pg.tL[t]]; if (q) { q.tx++; if (tk[t] === "dim") q.dim++; } }
  for (let u = 0; u < N; u++) { const r = rec(u), q = r && lt[r.L]; if (!q) continue; q.ob++; if (r.t === "DIMENSION") q.dims++; else if (r.t === "HATCH") q.ht++; else if (r.t === "INSERT") q.ins++; else if (r.t === "LINE" || r.t === "LWPOLYLINE") q.ln++; }
  const sl = []; for (let i = 0; i < n; i++) { const l = pg.lay[i], b = 4 * i, r = rec(U[i]); if (pg.kind[i] !== 0 || !r || r.t !== "LINE") continue; const q = sl[l] || (sl[l] = {n: 0, s: 0}); q.n++; if (Math.hypot(bb[b + 2] - bb[b], bb[b + 3] - bb[b + 1]) < 1.5 * ft) q.s++; }
  const loose = new Set(), lk = layers.map((l, i) => { const q = lt[i]; let k = layerKind(l.name), sure = k !== "other";
    if (!sure && q.ob >= 5) { if (q.dims >= 0.5 * q.ob) k = "dim"; else if (q.ht >= 0.7 * q.ob) k = "hatch"; else if (q.tx >= 20 && q.dim >= 0.55 * q.tx && q.ln <= 3 * q.tx) k = "dim"; else if (q.tx >= 0.7 * q.ob) k = q.dim >= 0.55 * q.tx ? "dim" : "text"; else if (sl[i] && sl[i].n >= 3000 && sl[i].s >= 0.8 * sl[i].n) { k = "hatch"; loose.add(i); } }   // (thousands of short loose lines: an exploded hatch, grass)
    return K[k]; });

  /* the objects from the outside in: what an object is settles everything drawn inside it */
  const D = new Int8Array(N).fill(-2), kids = new Map(); for (let u = NE; u < N; u++) { const p = up(u); let L = kids.get(p); if (!L) kids.set(p, L = []); L.push(u); }
  const nIns = new Map(); for (let u = 0; u < N; u++) { const r = rec(u); if (r && r.t === "INSERT" && r.n) nIns.set(r.n, (nIns.get(r.n) || 0) + 1); }
  // an object's box
  const eb = new Float64Array(4 * N); for (let u = 0; u < N; u++) { eb[4 * u] = eb[4 * u + 1] = Infinity; eb[4 * u + 2] = eb[4 * u + 3] = -Infinity; }
  const grow = (u, B, b) => { for (let q = 0; u >= 0 && u < N && q < 64; q++) { const k = 4 * u; if (B[b] < eb[k]) eb[k] = B[b]; if (B[b + 1] < eb[k + 1]) eb[k + 1] = B[b + 1]; if (B[b + 2] > eb[k + 2]) eb[k + 2] = B[b + 2]; if (B[b + 3] > eb[k + 3]) eb[k + 3] = B[b + 3]; u = up(u); } };
  for (let i = 0; i < n; i++) grow(U[i] >= 0 ? U[i] : pg.ent[i], bb, 4 * i);
  const size = u => Math.max(eb[4 * u + 2] - eb[4 * u], eb[4 * u + 3] - eb[4 * u + 1]) / ft;
  /* an unnamed block: a door by its swing (a quarter circle as wide as its leaf), a fixture by its curves; judged once for every insert of it */
  const shape = new Map(), inside = u => { const out = [], st = [u]; while (st.length && out.length < 4000) (kids.get(st.pop()) || []).forEach(v => { out.push(v); if (rec(v).t === "INSERT") st.push(v); }); return out; };
  const blockShape = u => { const r = rec(u), key = r.n || "#" + u; if (shape.has(key)) return shape.get(key); let k = ""; const s = size(u), L = inside(u);
    if (L.length && s > 0 && s <= 14) { const c = {}; let swing = false, solidLy = 0; L.forEach(v => { const q = rec(v); c[q.t] = (c[q.t] || 0) + 1; if (solid.has(lk[q.L])) solidLy++;
        if (q.t === "ARC") { const b = 4 * v, w = (eb[b + 2] - eb[b]) / ft, h = (eb[b + 3] - eb[b + 1]) / ft; if (Math.min(w, h) >= 1.4 && Math.max(w, h) <= 5.5 && Math.min(w, h) >= 0.72 * Math.max(w, h) && q.len > 1.2 * Math.max(w, h) && q.len < 1.75 * Math.max(w, h)) swing = true; } });
      const cv = (c.ARC || 0) + (c.CIRCLE || 0) + (c.ELLIPSE || 0) + (c.SPLINE || 0);
      if (swing && L.length <= 60) k = "open"; else if (solidLy < 0.5 * L.length && (cv >= 3 || (c.ELLIPSE || 0) + (c.SPLINE || 0) >= 1)) k = s <= 1.6 && (nIns.get(r.n) || 0) >= 6 ? "elec" : "furn"; }
    shape.set(key, k); return k; };
  /* a block is put on whatever layer was current, and "BATH 02" may be a whole bathroom with its walls and door: with walls, columns, doors or stairs in it
     on layers of their own (not the block's, which its "0" lines take), it is judged by its parts -> the share of them (three as long as a wall: it is) */
  const bl = new Map(), built = u => { const own = rec(u).L, key = (rec(u).n || "#" + u) + "|" + own; if (bl.has(key)) return bl.get(key); let a = 0, b = 0, w = 0; inside(u).forEach(v => { const q = rec(v); if (q.t === "INSERT") return; a++; if (q.L !== own && solid.has(lk[q.L]) && lk[q.L] !== K.rail) { b++; if (q.len >= 3) w++; } }); const y = w >= 3 ? 1 : a ? b / a : 0; bl.set(key, y); return y; };
  const own = u => {   // what an object is by itself, or -1: ask what is inside it / its layer
    const r = rec(u); if (!r) return -1; const L = lk[r.L];
    if (r.t === "DIMENSION") return K.dim; if (r.t === "LEADER" || r.t === "MULTILEADER") return L === K.dim ? K.dim : K.text; if (r.t === "POINT" || r.t === "XLINE" || r.t === "RAY") return K.extra;
    if (r.t === "HATCH" && (L === K.wall || L === K.col) && /^SOLID$/i.test(r.n || "")) return L;   // (a column drawn as a solid fill is the column)
    if (r.t === "HATCH") return L === K.wall || L === K.col || L === K.hatchw ? K.hatchw : L === K.other || solid.has(L) || L === K.text || L === K.extra ? K.hatch : L;
    if (r.t !== "INSERT") return -1;
    let k = blockKind(r.n); if (k && size(u) > (k === "open" ? 40 : k === "furn" || k === "elec" || k === "mep" ? 60 : 1e9)) k = "";   // (a whole plan saved as one block "KITCHEN BLOCK")
    if (k && k !== "open" && built(u) >= (k === "furn" ? 0.12 : 1e-9)) k = ""; if (k === "furn" && L === OPN) k = ""; if (k) return K[k]; if (NOISE.includes(KINDS[L][0]) && size(u) <= 60 && !built(u)) return L; if (L === OPN && size(u) <= 12) return L;
    k = blockShape(u); return k ? K[k] : -1; };
  const dec = u => { const st = []; let v = u; while (v >= 0 && D[v] === -2) { st.push(v); v = up(v); } let d = v >= 0 ? D[v] : -1; while (st.length) { v = st.pop(); if (d < 0) d = own(v); D[v] = d; } return d; };
  for (let i = 0; i < n; i++) { const u = U[i] >= 0 ? U[i] : pg.ent[i], d = u >= 0 ? dec(u) : -1; cat[i] = d >= 0 ? d : pg.kind[i] === 3 ? K.extra : loose.has(pg.lay[i]) && Math.hypot(bb[4 * i + 2] - bb[4 * i], bb[4 * i + 3] - bb[4 * i + 1]) > 6 * ft ? K.other : lk[pg.lay[i]] || 0; }

  /* shapes: bubbles, long dash-dot lines, clouds */
  const seg1 = i => { const a = pg.p0[i], b = pg.p0[i + 1]; if (b - a < 2 || b - a > 3 || pg.ops[a] !== 0 || pg.ops[a + 1] !== 1 || (b - a === 3 && pg.ops[a + 2] === 2)) return null; const q = pg.q0[i], X = pg.xy, e = b - a === 3 && pg.ops[a + 2] === 1 ? 4 : 2; return [X[q], X[q + 1], X[q + e], X[q + e + 1]]; };
  const dashdot = pg.styles.map(s => { const d = (s.dash || []).filter((_, i) => i % 2 === 0), mx = Math.max(0, ...d); return d.length >= 2 && mx > 0 && d.some(x => x <= mx / 3); });
  const ringShape = i => { const x0 = (bb[4 * i] + bb[4 * i + 2]) / 2, y0 = (bb[4 * i + 1] + bb[4 * i + 3]) / 2, R = (bb[4 * i + 2] - bb[4 * i]) / 2; let q = pg.q0[i], c = 0; for (let j = pg.p0[i]; j < pg.p0[i + 1]; j++) { const op = pg.ops[j]; if (op === 3) continue; if (op === 0 && j > pg.p0[i]) return false; if (op === 2) { q += 4; c += 3; } const d = Math.hypot(pg.xy[q] - x0, pg.xy[q + 1] - y0); if (Math.abs(d - R) > 0.06 * R) return false; q += 2; c++; } return c >= 8; };
  const lines = [], circles = []; for (let i = 0; i < n; i++) { if (pg.kind[i] !== 0) continue; const u = U[i], r = rec(u), b = 4 * i, w = bb[b + 2] - bb[b], h = bb[b + 3] - bb[b + 1];
    if (r && (r.t === "CIRCLE" || r.t === "ELLIPSE" || (r.t === "ARC" && Math.abs(w - h) < 0.02 * w && r.len > 2.9 * w / ft) || (r.t === "INSERT" && w > 0.3 * ft && w < 8 * ft && Math.abs(w - h) < 0.03 * w && ringShape(i)))) { if (w > 0 && h > 0.4 * w && w > 0.4 * h) circles.push({i, x: (bb[b] + bb[b + 2]) / 2, y: (bb[b + 1] + bb[b + 3]) / 2, r: Math.max(w, h) / 2, round: Math.abs(w - h) < 0.05 * w}); continue; }
    if (pg.pf[i] === 1) continue; const s = seg1(i); if (!s) continue; const L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (L < 0.4 * ft) continue; if (dashdot[pg.sty[i]] && L >= 12 * ft && cat[i] !== K.dim) cat[i] = K.grid; lines.push({i, s, L}); }
  const TC = 6 * ft, tg = new Map(), th = new Float32Array(tn); for (let t = 0; t < tn; t++) { const b = 4 * t, x = (tB[b] + tB[b + 2]) / 2, y = (tB[b + 1] + tB[b + 3]) / 2, c = Math.floor(x / TC) + "," + Math.floor(y / TC); th[t] = Math.hypot(pg.tM[6 * t + 2], pg.tM[6 * t + 3]); let q = tg.get(c); if (!q) tg.set(c, q = []); q.push([t, x, y]); }
  const textsIn = (x, y, r) => { const out = []; for (let cx = Math.floor((x - r) / TC); cx <= Math.floor((x + r) / TC); cx++) for (let cy = Math.floor((y - r) / TC); cy <= Math.floor((y + r) / TC); cy++) (tg.get(cx + "," + cy) || []).forEach(q => { if (Math.hypot(q[1] - x, q[2] - y) <= r) out.push(q[0]); }); return out; };
  // (a circle's text: the bubbles and tags among the circles)
  const bub = []; circles.forEach(c => { if (c.r > 12 * ft || c.r < 0.15 * ft) return; const T = textsIn(c.x, c.y, 0.95 * c.r).filter(t => th[t] >= 0.3 * c.r); if (T.length && T.length <= 3) { c.T = T; c.s = T.map(t => clean(pg.tS[t])); bub.push(c); } });
  { const EC = 4 * ft, eg = new Map(), key = (x, y) => Math.floor(x / EC) + "," + Math.floor(y / EC); lines.forEach((l, li) => [[l.s[0], l.s[1], l.s[2], l.s[3]], [l.s[2], l.s[3], l.s[0], l.s[1]]].forEach(e => { const k = key(e[0], e[1]); let q = eg.get(k); if (!q) eg.set(k, q = []); q.push({li, e}); }));
    const endsAt = (x, y, r, f) => { for (let cx = Math.floor((x - r) / EC); cx <= Math.floor((x + r) / EC); cx++) for (let cy = Math.floor((y - r) / EC); cy <= Math.floor((y + r) / EC); cy++) (eg.get(cx + "," + cy) || []).forEach(q => { if (Math.hypot(q.e[0] - x, q.e[1] - y) <= r) f(q); }); };
    bub.forEach(c => { if (!c.round) return; const hit = [];   // the lines leaving its rim straight away from its centre, and what carries them on in line
      endsAt(c.x, c.y, 2 * c.r, q => { const e = q.e, dx = e[2] - e[0], dy = e[3] - e[1], L = lines[q.li].L, d0 = Math.hypot(e[0] - c.x, e[1] - c.y); if (d0 < 0.6 * c.r || Math.abs((e[0] - c.x) * dy - (e[1] - c.y) * dx) / L > 0.3 * c.r || (e[0] - c.x) * dx + (e[1] - c.y) * dy <= 0) return;
        const run = [q.li]; let far = [e[2], e[3]], u = [dx / L, dy / L], tot = L; for (let g = 0; g < 200; g++) { let nx = null, best = Infinity; endsAt(far[0], far[1], Math.max(3 * ft, c.r), w => { if (run.includes(w.li)) return; const f = w.e, Lw = lines[w.li].L, a = (f[0] - far[0]) * u[0] + (f[1] - far[1]) * u[1], b = Math.abs((f[1] - far[1]) * u[0] - (f[0] - far[0]) * u[1]); if (a < -0.1 * ft || b > 0.05 * ft || Math.abs((f[2] - f[0]) * u[1] - (f[3] - f[1]) * u[0]) / Lw > 0.004 || (f[2] - f[0]) * u[0] + (f[3] - f[1]) * u[1] <= 0) return; if (a < best && !solid.has(cat[lines[w.li].i])) { best = a; nx = w; } });
          if (!nx) break; run.push(nx.li); far = [nx.e[2], nx.e[3]]; tot += lines[nx.li].L + best; }
        if (tot >= Math.max(8 * ft, 4 * c.r)) hit.push(run); });
      c.run = hit; });
    // grid bubbles: three or more as big as each other, a grid's number in each and a long line from it (or on a grid layer)
    const gb = bub.filter(c => c.round && (c.run && c.run.length || cat[c.i] === K.grid)), like = c => gb.filter(q => Math.abs(q.r - c.r) <= 0.06 * c.r).length;
    gb.forEach(c => { const one = c.s.length === 1 && GRID_RX.test(c.s[0]) && !TAG_RX.test(c.s[0]), sec = c.s.some(s => SECT_RX.test(s) || /^s ?- ?\d/i.test(s)) || (c.s.length >= 2 && c.s.every(s => s.length <= 5)); if (!sec && !(one && like(c) >= 3)) return;
      const k = sec ? K.sect : K.grid; c.k = k; cat[c.i] = k; c.T.forEach(t => { tk[t] = sec ? "sect" : "grid"; }); (c.run || []).forEach(run => run.forEach(li => { const i = lines[li].i; if (!solid.has(cat[i]) || dashdot[pg.sty[i]] || lines[run[0]].L >= 8 * ft) cat[i] = K.grid; })); }); }
  // what is drawn round a mark goes with it: its rings, arrow heads and fills, all within 1.7 of its radius
  const ring = new Map(), RC = 8 * ft; bub.forEach(c => { if (!c.k) { const k = c.T.map(t => tk[t]).find(x => x === "tag" || x === "name" || x === "sect") || (c.s.every(s => /^\d{1,4}[a-z]?$/i.test(s)) ? "name" : ""); if (!k || c.r > 4 * ft) return; c.k = K[k]; if (k !== "sect" && ![K.other, K.text, K.name, K.tag, K.dim, K.open, K.extra].includes(cat[c.i])) return; if (!solid.has(cat[c.i]) || k === "tag") cat[c.i] = c.k; if (k === "name") c.T.forEach(t => { if (!tk[t]) tk[t] = "name"; }); if (k !== "sect") return; }
    const kk = Math.floor(c.x / RC) + "," + Math.floor(c.y / RC); let q = ring.get(kk); if (!q) ring.set(kk, q = []); q.push(c); });
  if (ring.size) for (let i = 0; i < n; i++) { const b = 4 * i, x = (bb[b] + bb[b + 2]) / 2, y = (bb[b + 1] + bb[b + 3]) / 2; if (bb[b + 2] - bb[b] > 40 * ft || solid.has(cat[i])) continue; const cx = Math.floor(x / RC), cy = Math.floor(y / RC);
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) for (const c of ring.get(gx + "," + gy) || []) { const R = 1.75 * c.r; if (bb[b] >= c.x - R && bb[b + 2] <= c.x + R && bb[b + 1] >= c.y - R && bb[b + 3] <= c.y + R) cat[i] = c.k; } }
  // columns as solid fills on a layer whose name says nothing: square-cornered, a column's size
  const square = i => { const X = pg.xy; let q = pg.q0[i], j = pg.p0[i], ux = 0, uy = 0; const e = pg.p0[i + 1]; while (j < e) { if (pg.ops[j] !== 0) return false; const P = [[X[q], X[q + 1]]]; q += 2; j++; while (j < e && pg.ops[j] !== 0) { if (pg.ops[j] === 2) return false; if (pg.ops[j] === 1) { P.push([X[q], X[q + 1]]); q += 2; } j++; }
      let ar = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (let a = 0; a < P.length; a++) { const A = P[a], B = P[(a + 1) % P.length], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy); ar += A[0] * B[1] - B[0] * A[1]; if (L < 0.02 * ft) continue; if (!ux && !uy) { ux = dx / L; uy = dy / L; } const c = Math.abs(dx * ux + dy * uy) / L; if (c > 0.02 && c < 0.9998) return false; const pr = A[0] * ux + A[1] * uy, qr = A[1] * ux - A[0] * uy; x0 = Math.min(x0, pr); x1 = Math.max(x1, pr); y0 = Math.min(y0, qr); y1 = Math.max(y1, qr); }
      ar = Math.abs(ar) / 2 / ft / ft; const w = Math.min(x1 - x0, y1 - y0) / ft, l = Math.max(x1 - x0, y1 - y0) / ft; if (P.length < 4 || !(w >= 0.45) || l > 25 || ar < 0.4 || ar > 60 || ar < 0.2 * w * l) return false; } return true; };
  for (let i = 0; i < n; i++) if (cat[i] === K.hatch && (pg.kind[i] === 1 || pg.kind[i] === 2) && lk[pg.lay[i]] === 0) { const r = rec(U[i]); if (r && r.t === "HATCH" && /^SOLID$/i.test(r.n || "") && square(i)) cat[i] = K.col; }
  // revision clouds: one polyline of eight or more arcs, meeting at sharp corners all the way round
  for (let i = 0; i < n; i++) { const a = pg.p0[i], b = pg.p0[i + 1]; if (b - a < 9 || pg.kind[i] !== 0) continue; const r = rec(U[i]); if (!r || !/POLYLINE/.test(r.t)) continue; let q = pg.q0[i], cu = 0, ln = 0, cusp = 0, px = 0, py = 0, tx = 0, ty = 0; const X = pg.xy;
    for (let j = a; j < b; j++) { const op = pg.ops[j]; if (op === 0) { px = X[q]; py = X[q + 1]; tx = ty = 0; q += 2; continue; } if (op === 3) continue; const e = op === 2 ? 6 : 2, d0 = [X[q] - px, X[q + 1] - py]; if (op === 2) cu++; else ln++; const l0 = Math.hypot(d0[0], d0[1]), lt2 = Math.hypot(tx, ty);
      if (op === 2 && l0 > 0 && lt2 > 0 && (d0[0] * tx + d0[1] * ty) / (l0 * lt2) < 0.8) cusp++; const m = q + e - 4; if (op === 2) { tx = X[q + 4] - X[m]; ty = X[q + 5] - X[m + 1]; } else { tx = d0[0]; ty = d0[1]; } q += e; px = X[q - 2]; py = X[q - 1]; }
    if (cu >= 8 && ln <= 0.1 * cu && cusp >= 7) { const w = (bb[4 * i + 2] - bb[4 * i] + bb[4 * i + 3] - bb[4 * i + 1]) / ft; if (w >= 3 && (!solid.has(cat[i]) || ([K.wall, K.col, K.beam].includes(cat[i]) && !ln && cusp >= 0.3 * cu))) cat[i] = K.cloud; } }   // (a cloud drawn on the wall layer is a cloud: no wall is all bulges)

  /* the texts: with the block or dimension they are in; what they say; their layer */
  for (let t = 0; t < tn; t++) { const u = TU[t] >= 0 ? TU[t] : pg.tE ? pg.tE[t] : -1, d = u >= 0 ? dec(u) : -1, r = rec(u), L = lk[pg.tL[t]], k = tk[t];
    if (k === "grid" || k === "sect") { tcat[t] = K[k]; continue; } if (r && (r.t === "DIMENSION" || (up(u) >= 0 && d === K.dim))) { tcat[t] = K.dim; continue; }
    if (k === "title" && d !== K.furn) { tcat[t] = K.title; continue; } if (k === "tag" && d !== K.elec && d !== K.mep) { tcat[t] = K.tag; continue; } if (d >= 0 && d !== K.text && !(d === OPN && k)) { tcat[t] = d; continue; }
    if ((k === "beam" || k === "col") && ![K.elec, K.mep, K.furn].includes(L)) { tcat[t] = K[k]; continue; } if ((L === K.beam || L === K.col) && k !== "dim") { tcat[t] = L; continue; }
    if (k === "name" && L !== K.elec && L !== K.mep && L !== K.furn) { tcat[t] = K.name; continue; } if (k === "dim") { tcat[t] = K.dim; continue; }
    tcat[t] = [K.elec, K.mep, K.furn, K.grid, K.dim, K.sect, K.cloud, K.extra].includes(L) ? L : K.text; }
  // a room's name need not be a word known here: what is written with a size, in one text or right over / under it, is its name
  { const word = t => { const s = clean(pg.tS[t]); return s.length <= 32 && /[a-z\u0600-\u06ff]{3}/i.test(s) && !/[:=]/.test(s); }, one = new Map(); for (let t = 0; t < tn; t++) if (TU[t] >= 0) { let q = one.get(TU[t]); if (!q) one.set(TU[t], q = []); q.push(t); }
    one.forEach(q => { if (q.length > 1 && q.length <= 5 && q.some(t => tcat[t] === K.name) && !q.some(t => /[:=]/.test(pg.tS[t])) && q.reduce((a, t) => a + pg.tS[t].length, 0) <= 80) q.forEach(t => { if (tcat[t] === K.text || tcat[t] === K.dim) tcat[t] = K.name; }); });
    for (let t = 0; t < tn; t++) { if (tcat[t] !== K.name || !SIZE_RX.test(clean(pg.tS[t]))) continue; const b = 4 * t, x = (tB[b] + tB[b + 2]) / 2, y = (tB[b + 1] + tB[b + 3]) / 2; textsIn(x, y, 3 * th[t]).forEach(v => { if (tcat[v] === K.text && th[v] > 0.6 * th[t] && th[v] < 1.7 * th[t] && word(v)) tcat[v] = K.name; }); } }
  for (let t = 0; t < tn; t++) { if (tcat[t] !== K.name || !BARE_RX.test(clean(pg.tS[t]))) continue; const b = 4 * t; if (!textsIn((tB[b] + tB[b + 2]) / 2, (tB[b + 1] + tB[b + 3]) / 2, 5 * th[t]).some(v => v !== t && tcat[v] === K.name && !BARE_RX.test(clean(pg.tS[v])))) tcat[t] = K.beam; }
  // a box drawn round a note goes with the note
  for (let i = 0; i < n; i++) { const m = pg.p0[i + 1] - pg.p0[i]; if (pg.kind[i] !== 0 || m < 4 || m > 6 || [K.wall, K.col, K.open, K.beam].includes(cat[i])) continue; const b = 4 * i, w = bb[b + 2] - bb[b], h = bb[b + 3] - bb[b + 1]; if (!(w > 0 && h > 0) || Math.max(w, h) > 60 * ft) continue;
    const T = textsIn((bb[b] + bb[b + 2]) / 2, (bb[b + 1] + bb[b + 3]) / 2, Math.hypot(w, h) / 2).filter(t => tB[4 * t] >= bb[b] && tB[4 * t + 2] <= bb[b + 2] && tB[4 * t + 1] >= bb[b + 1] && tB[4 * t + 3] <= bb[b + 3]); if (!T.length) continue;
    const full = T.reduce((a, t) => a + (tB[4 * t + 2] - tB[4 * t]) * (tB[4 * t + 3] - tB[4 * t + 1]), 0) / (w * h), k = tcat[T[0]]; if (full >= 0.18 && T.every(t => tcat[t] === k) && k !== K.name && k !== K.title) cat[i] = k; }

  /* how many objects of each kind, and on which layers */
  const cnt = {}, by = {}; KINDS.forEach(k => { cnt[k[0]] = 0; by[k[0]] = new Map(); }); const seen = new Set(), add = (e, c, l) => { const key = e * 32 + c; if (e >= 0) { if (seen.has(key)) return; seen.add(key); } const k = KINDS[c][0]; cnt[k]++; const nm = (layers[l] || {}).name || "0"; by[k].set(nm, (by[k].get(nm) || 0) + 1); };
  const outer = u => { const c = u >= 0 ? D[u] : -1; if (c < 0) return u; let v = u; while (up(v) >= 0 && D[up(v)] === c) v = up(v); return v; };   // (a chair is one, not its forty lines)
  for (let i = 0; i < n; i++) add(outer(U[i]), cat[i], pg.lay[i]); for (let t = 0; t < tn; t++) add(outer(TU[t]), tcat[t], pg.tL[t]);
  return {cat, tcat, n: cnt, by, layer: lk.map(i => KINDS[i][0])};
}

/* the masks to draw with: the primitives and texts of the kinds hidden; fix: the person's own word, which is the last — {"L:layer" or "B:block": "show" | "hide"}
   -> {hp, ht, np, nt (how many are hidden)} */
export function masks(C, hide, pg, layers, fix){ const h = new Uint8Array(KINDS.length); hide.forEach(k => { if (KIX[k] != null) h[KIX[k]] = 1; }); const hp = new Uint8Array(C.cat.length), ht = new Uint8Array(C.tcat.length); let np = 0, nt = 0;
  for (let i = 0; i < hp.length; i++) hp[i] = h[C.cat[i]]; for (let t = 0; t < ht.length; t++) ht[t] = h[C.tcat[t]];
  const F = Object.entries(fix || {}); if (F.length && pg) { const v = x => x === "hide" ? 1 : x === "show" ? 0 : -1, lf = layers.map(l => fix["L:" + l.name] ? v(fix["L:" + l.name]) : -1), bf = new Map(F.filter(([k]) => k.startsWith("B:")).map(([k, x]) => [k.slice(2), v(x)])), NE = pg.ents.length, memo = new Map();
    const bl = u => { if (!bf.size || u < 0) return -1; let r = memo.get(u); if (r !== undefined) return r; r = -1; for (let w = u, q = 0; w >= 0 && q < 64; q++) { const e = w < NE ? pg.ents[w] : pg.subs[w - NE]; if (!e) break; if (e.t === "INSERT" && bf.has(e.n)) { r = bf.get(e.n); break; } w = w >= NE ? e.p : -1; } memo.set(u, r); return r; };
    const U = pg.leaf || pg.ent, TU = pg.tU || pg.tE; for (let i = 0; i < hp.length; i++) { const b = bl(U[i]), f = b >= 0 ? b : lf[pg.lay[i]]; if (f >= 0) hp[i] = f; } for (let t = 0; t < ht.length; t++) { const b = TU ? bl(TU[t]) : -1, f = b >= 0 ? b : lf[pg.tL[t]]; if (f >= 0) ht[t] = f; } }
  for (let i = 0; i < hp.length; i++) np += hp[i]; for (let t = 0; t < ht.length; t++) nt += ht[t]; return {hp, ht, np, nt}; }
/* a layered PDF has names only: the kind of each layer by its name */
export const layersHidden = (names, hide, fix) => { const h = new Set(hide), f = fix || {}; return names.filter(n => f["L:" + n] ? f["L:" + n] === "hide" : h.has(layerKind(n))); };
