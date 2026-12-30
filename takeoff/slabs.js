/* ------------------------------------------------------------------ slabs: a slab's outline and its openings, from the drawing's lines

   How a QS takes a slab off, and what this follows:
     outline    the drawn slab edge where it passes the beams (balcony, chajja, cantilever), else the outer face of the perimeter beams,
                columns and walls. Columns are never deducted.
     opening    the smallest closed box, X or loop drawn round its note, on any layer — never a stair's tread, a lift's car or the note's
                own frame. Where only the beams close it, the whole bay, marked "to check".
     stair      the bay round its treads. A flight that only goes UP from here starts on this slab: no hole, listed instead.
     duct       a crossed box, or a closed box on the duct layer, in its own shape.
     a note     that names a beam, wall, column or room is no opening; one that points to a drawing (LIFT SHAFT - SEE SECTION A) still is.
   What looks like an opening and is not deducted is listed (maybe), never dropped without a word.

   How: the lines on a fine grid, the outside flooded in from the sheet's edge; the edge of what is left is walked, and every stretch of it
   is given the drawn line it runs along — so the corners are where the drawn lines meet, at any angle, not the grid's steps.
   Pure: no page, no project. tools/test_takeoff_slabcore.js runs it in plain Node. */

export const K = {beam: 1, sup: 2, duct: 3, stair: 4, edge: 5, other: 6, fill: 7};   // (fill: rows of a picture's concrete hatch — they stop the flood, but are no line)

/* ------------------------------------------------------------------ words */
export const plain = s => String(s == null ? "" : s).replace(/%%[uUoO]/g, "").replace(/\\P/g, " ").replace(/\\[A-Za-z][^;\\{}]*;/g, "").replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
const STRONG_RX = /\b(VOIDS?|DOUBLE\s*-?\s*HEIGHT|DBL\.?\s*HEIGHT|OPEN\s+TO\s+(?:SKY|BELOW)|CUT\s*-?\s*OUTS?|SKY\s*-?\s*LIGHT|LIGHT\s*-?\s*WELL|OPENINGS?)\b|\bO\.?\s?T\.?\s?S\b\.?/, WEAK_RX = /\b(LIFTS?|ELEVATORS?|STAIRS?|STAIR\s*-?\s*(?:CASE|WELL)|SHAFTS?|DUCTS?|LIFT\s*WELL)\b/;
const MEMBER_RX = /\b(BEAMS?|WALLS?|COLUMNS?|COLS?|LINTELS?|FOOTINGS?|RAFT|PARAPET|DOORS?|WINDOWS?|SECTIONS?|DETAILS?|SCHEDULE|PLANS?|LAYOUT|LANDING|WAIST|STEPS?|RISERS?|TREADS?|BLOCK|MASONRY|BARS?|STEEL)\b|\b[A-Z]{1,3}B\s*-?\s*\d+[A-Z]?\b/, ROOM_RX = /\b(ROOMS?|LOBBY|LOBBIES|HALL|LEVEL|LVL|MACHINE|PIT|PANEL|PUMPS?|TANK|STORE|AREA|FOYER|CORRIDOR|PASSAGE|HEAD\s*ROOM)\b/;
/* what a note says of the slab under it -> the kind of opening, or "" (a member, a room, a drawing's name, any other word) */
export function openNote(s0){
  let s = plain(s0).toUpperCase(); if (!s || s.length > 90) return "";
  s = s.replace(/[\s\-–—,;:(\[/]*\b(SEE|REFER|REF\.|AS\s+PER|FOR\s+DETAILS?|FOR\s+REINF\w*|W\.R\.T)(?:\s|$).*$/, "").replace(/\(?\bTYP(?:ICAL|\.)?\)?/g, " ").replace(/\s+/g, " ").trim(); if (!s || s.length > 40) return "";   // (what it points to is not what it is)
  const strong = STRONG_RX.exec(s), weak = WEAK_RX.exec(s); if (!strong && !weak) return "";
  if (MEMBER_RX.test(s) || (/\bSLABS?\b/.test(s) && !/\b(OPENINGS?|CUT\s*-?\s*OUTS?|VOIDS?)\b/.test(s)) || (!strong && ROOM_RX.test(s)) || (/\bOPENING/.test(s) && ROOM_RX.test(s))) return "";
  return /STAIR/.test(s) ? "Stair opening" : /LIFT|ELEV/.test(s) ? "Lift shaft" : /DOUBLE|DBL/.test(s) ? "Double height" : /VOID|BELOW/.test(s) ? "Void" : /SHAFT|SKY|O\.?\s?T\.?\s?S\b|WELL/.test(s) ? "Shaft" : /DUCT/.test(s) ? "Duct" : "Opening";
}
const UP_RX = /^\s*UP\.?\s*$/i, DN_RX = /^\s*(DN\.?|DOWN)\s*$/i;
export const EDGE_NOTE_RX = /\b(BALCON(?:Y|IES)|CH[AH]J+[AH]*S?|SUN\s*-?\s*SHADES?|CANTILEVER(?:ED)?(?:\s+SLAB)?|PROJECTIONS?|CANOPY|EAVES?)\b/i;

/* ------------------------------------------------------------------ thickness */
const LEN = /(?:(\d+)\s*'\s*-?\s*)?(\d+\s*\/\s*\d+|\d+(?:\.\d+)?(?:\s*-?\s*\d+\s*\/\s*\d+)?)\s*(?:"|IN(?:CH(?:ES)?)?\b\.?)|(\d+)\s*'(?!\s*-?\s*\d)|(\d{2,4}(?:\.\d+)?)\s*(?:MM\b|(?=\s*(?:THK|THICK)))/.source;
const T_RX = [new RegExp("SLAB\\s*(?:THICKNESS|THK\\.?|T)?\\s*(?:IS|[=:-])?\\s*(?:" + LEN + ")", "i"), new RegExp("(?:^|[^\\d./'-])\\s*(?:" + LEN + ")\\s*-?\\s*(?:THICK(?:NESS)?|THK\\.?)?\\s*(?:R\\.?C\\.?C\\.?\\s*)?SLAB", "i")];
const MARK_RX = /^\s*(S\s*-?\s*\d+[A-Z]?)\s*$/i, DEF_RX = new RegExp("^\\s*(S\\s*-?\\s*\\d+[A-Z]?)\\s*(?:SLAB\\s*)?(?:[=:(-]|\\s)\\s*(?:(?:THICKNESS|THICK|THK\\.?|T)\\s*[=:]?\\s*)?(?:" + LEN + ")", "i"), LONE_RX = new RegExp("^\\s*(?:" + LEN + ")\\s*-?\\s*(?:THICK(?:NESS)?|THK\\.?)?\\s*\\)?\\s*$", "i");
export const inchText = s => String(s || "").replace(/[”“″]|''|’’/g, '"').replace(/[’‘′]/g, "'").replace(/\s*½/g, " 1/2").replace(/\s*¼/g, " 1/4").replace(/\s*¾/g, " 3/4");
function inches(m, at){   // the four groups of LEN from `at` on -> inches
  if (!m) return 0; const g = [m[at], m[at + 1], m[at + 2], m[at + 3]];
  const inch = x => { const q = /^(?:(\d+(?:\.\d+)?)\s*-?\s+|(\d+)-)?(\d+)\s*\/\s*(\d+)$/.exec(x.trim()); return q ? (+(q[1] || q[2]) || 0) + (+q[4] ? q[3] / q[4] : 0) : +x; };
  return +(g[1] ? (+g[0] || 0) * 12 + inch(g[1]) : g[2] ? +g[2] * 12 : g[3] / 25.4).toFixed(3);
}
const sane = v => v >= 3 && v <= 36 ? v : 0;   // (a figure under 3" or over 36" is no slab's)
/* a slab's thickness written in a note, in inches (0: none): SLAB THICKNESS = 6", 7 1/2" THICK SLAB, 1'-2" THK. RCC SLAB, 150 MM THICK SLAB */
export function slabThk(s){ s = inchText(plain(s)); if (/\b(DROP|SUNK\w*|DEPRESS\w*|LOWER\w*|RAISED)\b/i.test(s)) return 0; return sane(inches(T_RX[0].exec(s), 1)) || sane(inches(T_RX[1].exec(s), 1)); }
const ANY_RX = new RegExp("(?:^|[^\\d./'-])\\s*(?:" + LEN + ")", "i");
export const inchTyped = s => inches(ANY_RX.exec(inchText(s)), 1);   // the first size with an inch, feet or mm mark in what was typed, in inches
const markOf = s => s.toUpperCase().replace(/[\s-]+/g, "");
/* the marks a sheet explains: S1 = 6", S-2 (8" THK.), and a schedule's row (S1 | 6") under a heading with SLAB or THICKNESS -> Map mark -> inches */
export function slabMarks(texts){
  const M = new Map(), T = texts.map(x => ({x, s: inchText(plain(x.s))})), put = (m, v) => { if (v && !M.has(m)) M.set(m, v); };
  T.forEach(t => { const m = DEF_RX.exec(t.s); if (m) put(markOf(m[1]), sane(inches(m, 2))); });
  const head = T.filter(t => /SLAB\s+(SCHEDULE|TABLE|THICK)|^\s*(THICKNESS|THK\.?)\s*(\(.*\))?\s*$/i.test(t.s));
  if (head.length) T.forEach(t => { const m = MARK_RX.exec(t.s); if (!m) return; const h = t.x.h || 6; let b = null;
    T.forEach(q => { if (q === t || Math.abs(q.x.y - t.x.y) > 0.6 * h || q.x.x <= t.x.x || q.x.x - t.x.x > 40 * h) return; const v = LONE_RX.exec(q.s); if (!v) return; const d = q.x.x - t.x.x; if (!b || d < b.d) b = {d, v: sane(inches(v, 1))}; });
    if (b && b.v && head.some(q => q.x.y < t.x.y && t.x.y - q.x.y < 60 * h && Math.abs(q.x.x - t.x.x) < 60 * h)) put(markOf(m[1]), b.v); });
  return M;
}

/* ------------------------------------------------------------------ geometry */
const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const cross = (u, v) => u[0] * v[1] - u[1] * v[0];
export const areaOf = P => Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
export const perOf = P => P.reduce((s, p, i) => s + D(p, P[(i + 1) % P.length]), 0);
export function inside(p, P){ let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
const segD = (p, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / L2)) : 0; return Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy); };
const boxOf = P => P.reduce((o, p) => [Math.min(o[0], p[0]), Math.min(o[1], p[1]), Math.max(o[2], p[0]), Math.max(o[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
const centroid = P => { let a = 0, x = 0, y = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length], c = p[0] * q[1] - q[0] * p[1]; a += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c; }); return Math.abs(a) < 1e-9 ? P[0].slice() : [x / 3 / a, y / 3 / a]; };
/* the middle of a text */
export const midOf = x => { const a = +x.r || 0, h = x.h || 6, w = x.w || 0.55 * h * String(x.s || "").length; return [x.x + Math.cos(a) * w / 2 + Math.sin(a) * h / 2, x.y + Math.sin(a) * w / 2 - Math.cos(a) * h / 2]; };
/* lines by place */
export function placer(segs, C){
  const G = new Map(), each = (x0, y0, x1, y1, fn) => { for (let x = Math.floor(Math.min(x0, x1) / C); x <= Math.floor(Math.max(x0, x1) / C); x++) for (let y = Math.floor(Math.min(y0, y1) / C); y <= Math.floor(Math.max(y0, y1) / C); y++) fn(x * 1048576 + y); };
  let seen = new Int32Array(segs.length + 64), turn = 0;
  return {add: i => { const s = segs[i]; if (i >= seen.length) { const w = new Int32Array(2 * i); w.set(seen); seen = w; } each(s[0], s[1], s[2], s[3], c => { let L = G.get(c); if (!L) G.set(c, L = []); L.push(i); }); },
    at: (x0, y0, x1, y1) => { const out = []; turn++; each(x0, y0, x1, y1, c => { const L = G.get(c); if (L) for (const i of L) if (seen[i] !== turn) { seen[i] = turn; out.push(i); } }); return out; }};
}

/* a grid of points over a box: lines drawn on it three points thick, regions flooded between them */
function raster(x0, y0, x1, y1, px, most){
  const mg = 6; let W = Math.ceil((x1 - x0) / px) + 2 * mg, H = Math.ceil((y1 - y0) / px) + 2 * mg;
  while (W * H > most) { px *= 1.3; W = Math.ceil((x1 - x0) / px) + 2 * mg; H = Math.ceil((y1 - y0) / px) + 2 * mg; }
  const X0 = x0 - mg * px, Y0 = y0 - mg * px, N = W * H, bar = new Uint8Array(N), vis = new Int32Array(N); let Q = null, stamp = 0;
  const R = {px, W, H, N, bar, vis, X0, Y0, pt: (x, y) => [X0 + x * px, Y0 + y * px],
    pix: p => { const x = Math.round((p[0] - X0) / px), y = Math.round((p[1] - Y0) / px); return x >= 0 && y >= 0 && x < W && y < H ? y * W + x : -1; },
    draw: (s, v, set) => { const ax = (s[0] - X0) / px, ay = (s[1] - Y0) / px, bx = (s[2] - X0) / px, by = (s[3] - Y0) / px, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 2));
      for (let j = 0; j <= n; j++) { const x = Math.round(ax + (bx - ax) * j / n), y = Math.round(ay + (by - ay) * j / n); if (x < -1 || y < -1 || x > W || y > H) continue; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (set) { if (!bar[q]) { bar[q] = v; set.push(q); } } else if (bar[q] !== 2) bar[q] = v; } } },
    dots: (s, v) => { const y = Math.round((s[1] - Y0) / px), z = Math.min(W - 1, Math.round((s[2] - X0) / px)); if (y >= 0 && y < H) for (let x = Math.max(0, Math.round((s[0] - X0) / px)); x <= z; x++) bar[y * W + x] = v; },   // (a level row, as thick as it is)
    clear: () => { vis.fill(0); stamp = 0; },
    flood: seed => { if (seed < 0 || bar[seed] || vis[seed]) return null; Q = Q || new Int32Array(N); stamp++; let h = 0, t = 0, sup = 0, beam = 0, oth = 0, a0 = W, b0 = H, a1 = -1, b1 = -1; vis[seed] = stamp; Q[t++] = seed;
      while (h < t) { const p = Q[h++], x = p % W, y = (p - x) / W; if (x < a0) a0 = x; if (x > a1) a1 = x; if (y < b0) b0 = y; if (y > b1) b1 = y;
        for (let d = 0; d < 4; d++) { const q = d === 0 ? (x > 0 ? p - 1 : -1) : d === 1 ? (x < W - 1 ? p + 1 : -1) : d === 2 ? (y > 0 ? p - W : -1) : (y < H - 1 ? p + W : -1); if (q < 0) continue; const b = bar[q]; if (b) { if (b === 2) sup++; else if (b === 1) beam++; else oth++; continue; } if (!vis[q]) { vis[q] = stamp; Q[t++] = q; } } }
      return {n: t, stamp, sup, beam, oth, box: [a0, b0, a1, b1], edge: a0 === 0 || b0 === 0 || a1 === W - 1 || b1 === H - 1}; },
    outside: () => { R.clear(); const st = new Set(); let n = 0; const at = p => { const r = R.flood(p); if (r) { st.add(r.stamp); n += r.n; } }; for (let x = 0; x < W; x++) { at(x); at((H - 1) * W + x); } for (let y = 0; y < H; y++) { at(y * W); at(y * W + W - 1); } R.out = st; return n; },
    isOut: p => !bar[p] && R.out.has(vis[p])};
  return R;
}
/* the edges of the region inn(x, y) of a grid, walked into closed loops, largest first */
function loops(R, inn, bx){
  const {W} = R, [x0, y0, x1, y1] = bx, nx = new Map(), key = (x, y) => y * (W + 1) + x, add = (a, b) => { const L = nx.get(a); if (L) L.push(b); else nx.set(a, [b]); };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { if (!inn(x, y)) continue;
    if (!inn(x, y - 1)) add(key(x, y), key(x + 1, y)); if (!inn(x + 1, y)) add(key(x + 1, y), key(x + 1, y + 1)); if (!inn(x, y + 1)) add(key(x + 1, y + 1), key(x, y + 1)); if (!inn(x - 1, y)) add(key(x, y + 1), key(x, y)); }
  const out = [];
  while (nx.size) { const s0 = nx.keys().next().value, L0 = []; let v = s0, guard = 0;
    do { const L = nx.get(v); if (!L) break; const w = L.pop(); if (!L.length) nx.delete(v); L0.push([v % (W + 1), Math.floor(v / (W + 1))]); v = w; } while (v !== s0 && ++guard < 8e6);
    if (L0.length >= 4) out.push({P: L0, a: areaOf(L0)}); }
  return out.sort((a, b) => b.a - a.a);
}
/* a walked loop -> an outline on the drawn lines: each stretch is given the line it follows furthest; a corner is where two of them meet.
   near(x0, y0, x1, y1) -> the lines there (indexes of segs) */
function onLines(R, P, segs, near, inch){
  const n = P.length, px = R.px, pts = P.map(p => [R.X0 + (p[0] - 0.5) * px, R.Y0 + (p[1] - 0.5) * px]), M = pts.map((p, i) => { const q = pts[(i + 1) % n]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; }), tol = 2.6 * px;
  const reach = (i, s) => { let c = 0; while (c < n && segD(M[(i + c) % n], s[0], s[1], s[2], s[3]) <= tol) c++; return c; };
  const best = i => { const m = M[i]; let b = null; for (const j of near(m[0] - tol, m[1] - tol, m[0] + tol, m[1] + tol)) { const s = segs[j], L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (L < 1e-6 || segD(m, s[0], s[1], s[2], s[3]) > tol) continue; const c = reach(i, s); if (!b || c > b.c || (c === b.c && L > b.L)) b = {j, c, L}; } return b; };
  // (start where a stretch begins: from the first corner found)
  let i0 = 0; { let b = best(0); if (b && b.c < n) i0 = b.c % n; }
  const pc = []; let i = 0, free = null;
  while (i < n) { const b = best((i0 + i) % n); if (!b || b.c < 3) { if (!free) pc.push(free = {free: true, a: i, z: i}); free.z = i + 1; i++; continue; }
    const c = Math.min(b.c, n - i), s = segs[b.j], l = Math.hypot(s[2] - s[0], s[3] - s[1]); free = null; pc.push({p: [s[0], s[1]], v: [(s[2] - s[0]) / l, (s[3] - s[1]) / l], j: b.j, a: i, z: i + c}); i += c; }
  if (!pc.length) return null;
  const line = q => !q.free, same = (a, b) => line(a) && line(b) && Math.abs(cross(a.v, b.v)) < 0.004 && Math.abs(cross([b.p[0] - a.p[0], b.p[1] - a.p[1]], a.v)) < 0.25 * inch + 0.02 * px;
  // (loose steps of the grid between two lines that meet there are no side of their own)
  let L = pc.filter((q, x) => !q.free || q.z - q.a > 4 || pc.length < 3); if (L.length < 2) L = pc;
  for (let x = 0; x < L.length && L.length > 2;) { const nx = L[(x + 1) % L.length]; if (nx !== L[x] && same(L[x], nx)) { if (L[x].z - L[x].a < nx.z - nx.a) { nx.a = L[x].a; L.splice(x, 1); } else { L[x].z = nx.z; L.splice((x + 1) % L.length, 1); } x = 0; continue; } x++; }
  const at = q => pts[((i0 + q) % n + n) % n], onto = (q, l) => { const t = (q[0] - l.p[0]) * l.v[0] + (q[1] - l.p[1]) * l.v[1]; return [l.p[0] + l.v[0] * t, l.p[1] + l.v[1] * t]; }, out = [];
  L.forEach((A, x) => { const B = L[(x + 1) % L.length], q = at(A.z);
    if (A.free) { const F = []; for (let y = A.a; y <= A.z; y++) F.push(at(y)); thin(F, 1.3 * px).slice(1, -1).forEach(p => out.push(p)); }
    if (A.free && B.free) return void out.push(q); if (A.free) return void out.push(onto(q, B)); if (B.free) return void out.push(onto(q, A));
    const den = cross(A.v, B.v), sa = segs[A.j], sb = segs[B.j];
    if (Math.abs(den) < 0.35) for (const e of [[sa[0], sa[1]], [sa[2], sa[3]]]) if (Math.min(D(e, [sb[0], sb[1]]), D(e, [sb[2], sb[3]])) < 0.5 * inch && D(e, q) < 5 * px) return void out.push(e);   // (the short sides of a curve: where they join)
    if (Math.abs(den) > 0.03) { const t = cross([B.p[0] - A.p[0], B.p[1] - A.p[1]], B.v) / den, X = [A.p[0] + A.v[0] * t, A.p[1] + A.v[1] * t]; if (D(X, q) <= 6 * px / Math.max(0.3, Math.min(1, Math.abs(den) * 1.5))) return void out.push(X); }
    if (Math.abs(den) <= 0.03) { let b = null; for (const j of near(q[0] - 5 * px, q[1] - 5 * px, q[0] + 5 * px, q[1] + 5 * px)) { const s = segs[j], l = Math.hypot(s[2] - s[0], s[3] - s[1]); if (l < 0.5 * inch) continue; const v = [(s[2] - s[0]) / l, (s[3] - s[1]) / l], e = cross(A.v, v); if (Math.abs(e) < 0.7) continue;
        const X = [A, B].map(z => { const w = cross([s[0] - z.p[0], s[1] - z.p[1]], v) / cross(z.v, v); return [z.p[0] + z.v[0] * w, z.p[1] + z.v[1] * w]; }), d = D([(X[0][0] + X[1][0]) / 2, (X[0][1] + X[1][1]) / 2], onto(q, A)); if (X.some(p => segD(p, s[0], s[1], s[2], s[3]) > 0.6 * inch) || d > 6 * px) continue; if (!b || d < b.d) b = {d, X}; }
      if (b) return void out.push(...b.X); }   // (a short step between two lines side by side — a column's corner in a bay: on the line that makes it)
    out.push(onto(q, A), onto(q, B)); });
  let C = out.filter((p, x) => D(p, out[(x + 1) % out.length]) > 0.05 * inch);
  C = C.filter((p, x) => { const a = C[(x - 1 + C.length) % C.length], b = C[(x + 1) % C.length], l = D(a, b); return l < 1e-9 || Math.abs(cross([b[0] - a[0], b[1] - a[1]], [p[0] - a[0], p[1] - a[1]])) / l > 0.02 * inch; });
  return C.length >= 3 ? C : null;
}
function thin(P, tol){ if (P.length < 3) return P; const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1; const st = [[0, P.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let m = -1, d = tol; for (let i = a + 1; i < b; i++) { const e = segD(P[i], P[a][0], P[a][1], P[b][0], P[b][1]); if (e > d) { d = e; m = i; } } if (m > 0) { keep[m] = 1; st.push([a, m], [m, b]); } } return P.filter((_, i) => keep[i]); }

/* ------------------------------------------------------------------ shapes drawn on their own: boxes, crosses, loops */
/* lines that touch (end to end, or an end on another's body; crossing too when `x`) -> [[index …]] */
function touching(ids, segs, tol, x, cls, ends){
  const par = new Map(ids.map(i => [i, i])), find = i => { while (par.get(i) !== i) { par.set(i, par.get(par.get(i))); i = par.get(i); } return i; }, G = placer(segs, Math.max(24 * tol, 1e-6)); ids.forEach(G.add);
  const xx = (s, q) => { const a = (q[0] - s[0]) * (s[3] - s[1]) - (q[1] - s[1]) * (s[2] - s[0]), b = (q[2] - s[0]) * (s[3] - s[1]) - (q[3] - s[1]) * (s[2] - s[0]), c = (s[0] - q[0]) * (q[3] - q[1]) - (s[1] - q[1]) * (q[2] - q[0]), d = (s[2] - q[0]) * (q[3] - q[1]) - (s[3] - q[1]) * (q[2] - q[0]); return a * b < 0 && c * d < 0; };
  ids.forEach(i => { const s = segs[i]; for (const [x0, y0] of [[s[0], s[1]], [s[2], s[3]]]) for (const j of G.at(x0 - tol, y0 - tol, x0 + tol, y0 + tol)) { if (j === i || (cls && cls[i] !== cls[j]) || find(i) === find(j)) continue; const q = segs[j]; if ((ends ? Math.min(D([x0, y0], [q[0], q[1]]), D([x0, y0], [q[2], q[3]])) : segD([x0, y0], q[0], q[1], q[2], q[3])) <= tol) par.set(find(i), find(j)); }
    if (x) for (const j of G.at(s[0], s[1], s[2], s[3])) if (j > i && (!cls || cls[i] === cls[j]) && find(i) !== find(j) && xx(s, segs[j])) par.set(find(i), find(j)); });
  const C = new Map(); ids.forEach(i => { const r = find(i); if (!C.has(r)) C.set(r, []); C.get(r).push(i); }); return [...C.values()];
}
/* two lines crossing at both their middles -> the four ends in order, or null */
function crossOf(a, b){
  const r = [a[2] - a[0], a[3] - a[1]], s = [b[2] - b[0], b[3] - b[1]], den = cross(r, s), la = Math.hypot(...r), lb = Math.hypot(...s); if (Math.abs(den) < 0.12 * la * lb || Math.max(la, lb) > 1.6 * Math.min(la, lb)) return null;
  const q = [b[0] - a[0], b[1] - a[1]], t = cross(q, s) / den, u = cross(q, r) / den; if (t < 0.25 || t > 0.75 || u < 0.25 || u > 0.75) return null;
  return [[a[0], a[1]], [b[0], b[1]], [a[2], a[3]], [b[2], b[3]]];
}
const meet = (s, q) => { const f = (a, x, y) => (x - a[0]) * (a[3] - a[1]) - (y - a[1]) * (a[2] - a[0]); return f(s, q[0], q[1]) * f(s, q[2], q[3]) < 0 && f(q, s[0], s[1]) * f(q, s[2], s[3]) < 0; };
/* a void drawn as its fold alone: two lines from one point just inside a corner, each to a corner beside it -> the box they stand for, square to the structure there (dirAt) */
function foldOf(a, b, inch, k, dirAt){
  for (const [p, B] of [[[a[0], a[1]], [a[2], a[3]]], [[a[2], a[3]], [a[0], a[1]]]]) for (const [q, C] of [[[b[0], b[1]], [b[2], b[3]]], [[b[2], b[3]], [b[0], b[1]]]]) { if (D(p, q) > inch) continue; const u = dirAt(p, [a, b]); if (!u) return null; const v = [-u[1], u[0]], on = (z, w) => (z[0] - p[0]) * w[0] + (z[1] - p[1]) * w[1];
    let [bu, bv, cu, cv] = [on(B, u), on(B, v), on(C, u), on(C, v)]; let X = B, Y = C; if (Math.abs(bu) < Math.abs(bv)) { [bu, bv, cu, cv] = [cu, cv, bu, bv]; X = C; Y = B; }   // (X along u, Y along v)
    const w = Math.abs(bu - cu), h = Math.abs(bv - cv); if (Math.min(w, h) < 2 * k || Math.abs(bu) < 0.7 * w || Math.abs(cv) < 0.7 * h || Math.abs(bv) > 0.25 * h || Math.abs(cu) > 0.25 * w || (Math.abs(bv) < 0.5 * inch && Math.abs(cu) < 0.5 * inch) || bv * cv > 0 || bu * cu > 0) return null;   // (the point lies inside the box, a little off its corner)
    const at = (x, y) => [p[0] + u[0] * x + v[0] * y, p[1] + u[1] * x + v[1] * y]; return [at(cu, bv), at(bu, bv), at(bu, cv), at(cu, cv)]; }
  return null;
}
/* the closed shape a group of touching lines draws: its outer contour(s), with whether an X or a void's fold is drawn in it */
function shapesOf(ids, segs, inch, k, dirAt, duct){
  const P = []; ids.forEach(i => { const s = segs[i]; P.push([s[0], s[1]], [s[2], s[3]]); }); const b = boxOf(P), w = b[2] - b[0], h = b[3] - b[1]; if (Math.max(w, h) > 80 * k || Math.min(w, h) < 2 * inch) return [];
  const long = ids.filter(i => Math.hypot(segs[i][2] - segs[i][0], segs[i][3] - segs[i][1]) >= 0.5 * Math.min(w, h)), X = []; for (let a = 0; a < long.length && long.length <= 60; a++) for (let c = a + 1; c < long.length; c++) { const q = crossOf(segs[long[a]], segs[long[c]]); if (q) X.push({q, a: areaOf(q), ids: [long[a], long[c]]}); }
  X.sort((p, q) => q.a - p.a); const out = [];
  if (ids.length >= 3) { const px = Math.max(0.4 * inch, Math.max(w, h) / 900), R = raster(b[0], b[1], b[2], b[3], px, 4e6); ids.forEach(i => R.draw(segs[i], 1)); R.outside();
    const L = loops(R, (x, y) => x >= 0 && y >= 0 && x < R.W && y < R.H && !R.isOut(y * R.W + x), [0, 0, R.W - 1, R.H - 1]), G = placer(segs, Math.max(12 * px, 6 * inch)); ids.forEach(G.add);
    let solid = 0; for (let p = 0; p < R.N; p++) if (!R.bar[p] && !R.isOut(p)) solid++;
    if (solid * px * px > 0.15 * k * k) for (const l of L) { if (l.a * px * px < 0.3 * k * k) break; const Q = onLines(R, l.P, segs, G.at, inch); if (!Q) continue; const a = areaOf(Q); if (a < 0.3 * k * k || a < 0.55 * (l.a * px * px)) continue;
      const cx = X.find(q => q.a > 0.45 * a && inside(centroid(q.q), Q)); out.push({P: Q, a, x: !!cx, ids}); } }
  if (!out.length && !X.length && ids.length <= 5 && dirAt) { const Z = ids.slice().sort((a, b) => Math.hypot(segs[b][2] - segs[b][0], segs[b][3] - segs[b][1]) - Math.hypot(segs[a][2] - segs[a][0], segs[a][3] - segs[a][1])), F = foldOf(segs[Z[0]], segs[Z[1]], inch, k, dirAt);   // (with or without the short line from its corner)
    if (F) return [{P: F, a: areaOf(F), fold: true, bare: true, ids}]; if (duct && ids.length === 2 && meet(segs[ids[0]], segs[ids[1]])) { const H = hull(P); return [{P: H, a: areaOf(H), x: true, bare: true, ids}]; } }   // (a cross whose box is no rectangle: its ends)
  if (!out.length && X.length) { const q = X[0], H = hull(P); out.push({P: ids.length > 2 && areaOf(H) < 1.4 * q.a ? H : q.q, a: ids.length > 2 && areaOf(H) < 1.4 * q.a ? areaOf(H) : q.a, x: true, bare: true, ids}); }   // (an X alone: its ends are the box's corners)
  /* a void's fold: two lines from one point near a corner to near the two corners beside it */
  out.forEach(o => { if (o.x || o.P.length !== 4) return; const inn = ids.filter(i => { const s = segs[i], m = [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2]; return inside(m, o.P) && Math.min(...o.P.map((p, x) => segD(m, p[0], p[1], ...o.P[(x + 1) % 4]))) > 0.8 * inch; }); if (inn.length < 2 || inn.length > 4) return;
    const e = i => [[segs[i][0], segs[i][1]], [segs[i][2], segs[i][3]]]; o.fold = inn.some((i, a) => inn.some((j, c) => c > a && e(i).some(p => e(j).some(q => D(p, q) < inch && Math.min(...o.P.map(v => D(v, p))) < 0.3 * Math.sqrt(o.a))))); });
  return out;
}
/* boxes with an X, and a void's box with its fold, found by the pairs of lines themselves, whatever else touches them: the two halves of an X share their middle; a
   fold's two lines share the point near the corner. At least three of the box's four sides must be drawn. (the figure 4, a K and a stair's arrow have no box) */
export function marked(ids, segs, inch, k, dirAt, bare){
  const G = placer(segs, 2 * k), out = [], len = i => Math.hypot(segs[i][2] - segs[i][0], segs[i][3] - segs[i][1]), C = ids.filter(i => { const l = len(i); return l >= 0.6 * k && l <= 60 * k; }); ids.forEach(G.add);
  const side = (a, b) => { const l = D(a, b), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], tol = Math.max(1.2 * inch, Math.min(2.5 * inch, 0.04 * l)), iv = [], on = []; if (l < 0.25 * k) return {ok: false, on}; G.at(Math.min(a[0], b[0]) - tol, Math.min(a[1], b[1]) - tol, Math.max(a[0], b[0]) + tol, Math.max(a[1], b[1]) + tol).forEach(i => { const s = segs[i], z = [[s[0], s[1]], [s[2], s[3]]].map(p => [(p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1], Math.abs((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0])]); if (z[0][1] > tol || z[1][1] > tol) return; const lo = Math.max(0, Math.min(z[0][0], z[1][0])), hi = Math.min(l, Math.max(z[0][0], z[1][0])); if (hi - lo > 0.02 * l) { iv.push([lo, hi]); if (len(i) < 1.06 * l + inch) on.push(i); } });
    iv.sort((p, r) => p[0] - r[0]); let c = 0, e = 0; iv.forEach(([p, r]) => { c += Math.max(0, r - Math.max(p, e)); e = Math.max(e, r); }); return {ok: c >= 0.8 * l, on}; };
  const boxed = (P, extra, o) => { const S = P.map((a, i) => side(a, P[(i + 1) % 4])); if (S.filter(s => s.ok).length < (o.fold && o.corner ? 0 : 3)) return false; const c = centroid(P), a = areaOf(P); if (a < 0.4 * k * k || out.some(q => D(centroid(q.P), c) < 0.1 * Math.sqrt(a) && Math.abs(q.a - a) < 0.1 * a)) return true; out.push(Object.assign({P, a, ids: [...new Set(extra.concat(...S.map(s => s.on)))]}, o)); return true; };
  const free = (p, own) => !G.at(p[0] - inch, p[1] - inch, p[0] + inch, p[1] + inch).some(i => { if (own.includes(i)) return false; const s = segs[i]; return Math.min(D(p, [s[0], s[1]]), D(p, [s[2], s[3]])) < 0.5 * inch; });   // (no other line ends there: no letter, no arrow)
  const M = new Map(), cell = 3 * inch, key = (x, y) => x + "," + y; C.forEach(i => { const s = segs[i], x = Math.round((s[0] + s[2]) / 2 / cell), y = Math.round((s[1] + s[3]) / 2 / cell); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of M.get(key(x + a, y + b)) || []) { const q = segs[j]; if (D([(s[0] + s[2]) / 2, (s[1] + s[3]) / 2], [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]) > Math.max(1.5 * inch, 0.03 * len(i))) continue; const X = crossOf(s, q); if (!X) continue; if (!boxed(X, [i, j], {x: true}) && bare && Math.abs(len(i) - len(j)) < 0.03 * len(i)) { const a = areaOf(X); if (a < 0.5 * k * k) continue; const small = a <= 60 * k * k && X.filter(p => free(p, [i, j])).length >= 2, two = !small && a > 12 * k * k && X.filter((p, z) => side(p, X[(z + 1) % 4]).ok).length >= 2; const dash = segs[i][5] === -2 && segs[j][5] === -2; if (small || two || (dash && a > 12 * k * k)) out.push({P: X, a, x: true, lone: true, open: !small && !two, ids: [i, j]}); } }   // (a cross alone: two free corners, or two sides on drawn lines)
    const kk = key(x, y); if (!M.has(kk)) M.set(kk, []); M.get(kk).push(i); });
  if (dirAt) { const E = new Map(), L = C.filter(i => len(i) >= 4 * k); L.forEach(i => { const s = segs[i]; for (const p of [[s[0], s[1]], [s[2], s[3]]]) { const x = Math.round(p[0] / cell), y = Math.round(p[1] / cell); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const e of E.get(key(x + a, y + b)) || []) if (e.i !== i && D(e.p, p) < inch && Math.abs(cross([segs[e.i][2] - segs[e.i][0], segs[e.i][3] - segs[e.i][1]], [s[2] - s[0], s[3] - s[1]])) > 0.8 * len(i) * len(e.i)) { const F = foldOf(segs[e.i], s, inch, k, dirAt); if (F) { const f = D(p, F[0]), cl = f > 3 * inch && Math.abs(cross([F[1][0] - F[0][0], F[1][1] - F[0][1]], [p[0] - F[0][0], p[1] - F[0][1]])) > 2 * inch * D(F[1], F[0]) && Math.abs(cross([F[3][0] - F[0][0], F[3][1] - F[0][1]], [p[0] - F[0][0], p[1] - F[0][1]])) > 2 * inch * D(F[3], F[0]) && G.at(p[0] - inch, p[1] - inch, p[0] + inch, p[1] + inch).some(q => { const z = segs[q], a = [z[0], z[1]], c = [z[2], z[3]]; return q !== i && q !== e.i && len(q) < 1.2 * f + inch && ((D(a, p) < inch && D(c, F[0]) < 3 * inch) || (D(c, p) < inch && D(a, F[0]) < 3 * inch)); }); boxed(F, [i, e.i], {fold: true, corner: cl}); }   // (a short line back to its corner: no box needed)
      } const kk = key(x, y); if (!E.has(kk)) E.set(kk, []); E.get(kk).push({i, p}); } }); }
  return out;
}
function hull(P){ const Q = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = L => { const H = []; L.forEach(p => { while (H.length >= 2 && cr(H[H.length - 2], H[H.length - 1], p) <= 1e-9) H.pop(); H.push(p); }); H.pop(); return H; }; return half(Q).concat(half(Q.reverse())); }
/* flights of steps: four or more equal lines side by side, 8" to 14" apart -> [{ids, P (the flight's box), a, at}] */
export function flights(ids, segs, inch, k){
  const B = new Map(), out = []; ids.forEach(i => { const s = segs[i], L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (L < 1.5 * k || L > 14 * k) return; let a = Math.atan2(s[3] - s[1], s[2] - s[0]) * 180 / Math.PI; a = ((a % 180) + 180) % 180; const c = Math.round(a / 2) % 90; if (!B.has(c)) B.set(c, []); B.get(c).push({i, s, L, a}); });
  B.forEach(L0 => { const u = [Math.cos(L0[0].a * Math.PI / 180), Math.sin(L0[0].a * Math.PI / 180)], v = [-u[1], u[0]];
    const T = L0.map(q => { const p = [q.s[0] * u[0] + q.s[1] * u[1], q.s[2] * u[0] + q.s[3] * u[1]]; return {i: q.i, L: q.L, lo: Math.min(...p), hi: Math.max(...p), d: (q.s[0] + q.s[2]) / 2 * v[0] + (q.s[1] + q.s[3]) / 2 * v[1]}; }).sort((a, b) => a.d - b.d), used = new Set();
    T.forEach((t, x) => { if (used.has(x)) return; let run = [x], gap = 0, last = t; for (let y = x + 1; y < T.length; y++) { const q = T[y], g = q.d - last.d; if (g > 15 * inch) break; if (used.has(y) || g < 0.5 * inch) continue; const ov = Math.min(q.hi, last.hi) - Math.max(q.lo, last.lo); if (ov < 0.6 * Math.min(q.L, last.L) || g < 7.5 * inch || (gap && Math.abs(g - gap) > 1.2 * inch) || Math.max(q.L, last.L) > 2.2 * Math.min(q.L, last.L)) continue; gap = gap || g; run.push(y); last = q; }
      if (run.length < 4) return; run.forEach(y => used.add(y)); const lo = Math.min(...run.map(y => T[y].lo)), hi = Math.max(...run.map(y => T[y].hi)), d0 = T[run[0]].d - gap / 2, d1 = last.d + gap / 2, pt = (a, b) => [u[0] * a + v[0] * b, u[1] * a + v[1] * b], P = [pt(lo, d0), pt(hi, d0), pt(hi, d1), pt(lo, d1)];
      out.push({ids: run.map(y => T[y].i), P, a: areaOf(P), at: centroid(P), n: run.length}); }); });
  return out;
}

/* ------------------------------------------------------------------ the slabs of a page
   segs [[x0, y0, x1, y1, flags, layer]], kind[i] one of K (0: not looked at), texts [{s, x, y, w, h, r}], k points to a foot.
   o: {res (in), minSlab, maxOpen, minDed, maxShaft (Sft), ducts, stairs, shafts: false to leave out, rebar, bool: polyBool, flat: no layers — a cross is all there is to go by}
   -> {slabs: [{pts, sft, title, t (ft), box, opens: [{pts, sft, what, how, check}], panels: [{pts, sft, t, mark}], maybe: [{at, what, why, sft, pts}]}], gaps, skipped} */
/* a flat PDF writes a dashed line dash by dash: the two dashed diagonals of a cross, joined again into whole lines */
export function dashedX(segs, inch, k){
  const L = segs.map((s, i) => ({i, s, l: Math.hypot(s[2] - s[0], s[3] - s[1])})).filter(q => q.l >= 0.25 * k && q.l <= 2.5 * k), C = 1.5 * k, G = new Map(), key = p => Math.floor(p[0] / C) * 1048576 + Math.floor(p[1] / C), par = L.map((_, a) => a), find = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  L.forEach((q, a) => [[q.s[0], q.s[1]], [q.s[2], q.s[3]]].forEach(p => { const c = key(p); if (!G.has(c)) G.set(c, []); G.get(c).push({a, p}); }));
  L.forEach((q, a) => { const u = [(q.s[2] - q.s[0]) / q.l, (q.s[3] - q.s[1]) / q.l]; for (const [p, d] of [[[q.s[0], q.s[1]], -1], [[q.s[2], q.s[3]], 1]]) { let b = null; const r = Math.min(1.2 * k, 1.2 * q.l), x = Math.floor(p[0] / C), y = Math.floor(p[1] / C); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const e of G.get((x + i) * 1048576 + y + j) || []) { const z = L[e.a], w = [e.p[0] - p[0], e.p[1] - p[1]], on = (w[0] * u[0] + w[1] * u[1]) * d; if (e.a === a || on < 0.5 * inch || on > r || Math.abs(cross(u, w)) > 0.35 * inch || z.s[6] !== q.s[6] || Math.abs(cross(u, [z.s[2] - z.s[0], z.s[3] - z.s[1]])) > 0.02 * z.l) continue; if (!b || on < b.on) b = {on, a: e.a}; } if (b) par[find(a)] = find(b.a); } });
  const M = new Map(); L.forEach((q, a) => { const r = find(a); if (!M.has(r)) M.set(r, []); M.get(r).push(q.s); });
  const J = [...M.values()].filter(c => c.length >= 5).map(c => { const P = c.flatMap(s => [[s[0], s[1]], [s[2], s[3]]]), a = P.reduce((m, p) => D(p, P[0]) > D(m, P[0]) ? p : m), b = P.reduce((m, p) => D(p, a) > D(m, a) ? p : m); return [a[0], a[1], b[0], b[1], -2]; }).filter(s => Math.hypot(s[2] - s[0], s[3] - s[1]) >= 4 * k), on = new Set();
  J.forEach((a, i) => J.forEach((b, j) => { if (j > i && D([(a[0] + a[2]) / 2, (a[1] + a[3]) / 2], [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]) < 0.05 * Math.hypot(a[2] - a[0], a[3] - a[1]) && crossOf(a, b)) { on.add(a); on.add(b); } }));
  return [...on];
}
/* the four corners of a walked loop, when four is what it has (each side straight to tol) */
function quad(P, tol){
  const n = P.length; let a = 0, b = 0; P.forEach((p, i) => { if (D(p, P[0]) > D(P[a], P[0])) a = i; }); P.forEach((p, i) => { if (D(p, P[a]) > D(P[b], P[a])) b = i; });
  const far = (i, j) => { let m = -1, d = 0; for (let x = (i + 1) % n; x !== j; x = (x + 1) % n) { const e = Math.abs(cross([P[j][0] - P[i][0], P[j][1] - P[i][1]], [P[x][0] - P[i][0], P[x][1] - P[i][1]])) / (D(P[i], P[j]) || 1); if (e > d) { d = e; m = x; } } return {m, d}; }, c = far(a, b), e = far(b, a); if (c.m < 0 || e.m < 0) return null;
  if (tol) { const V = [a, c.m, b, e.m]; for (let i = 0; i < 4; i++) if (far(V[i], V[(i + 1) % 4]).d > tol) return null; }
  return [P[a], P[c.m], P[b], P[e.m]];
}
export function slabCore(segs, kind, texts, k, o){
  o = o || {}; const inch = k / 12; if (o.flat) { const X = dashedX(segs, inch, k); if (X.length) { segs = segs.concat(X.map(s => { const z = s.slice(0, 4); z[5] = z[6] = -2; return z; })); kind = [...kind, ...X.map(() => K.other)]; } }
  const S1 = placer(segs, 3 * k), isS = i => kind[i] === K.beam || kind[i] === K.sup, solid = i => isS(i) || kind[i] === K.edge, sq = k * k; segs.forEach((s, i) => { if (kind[i]) S1.add(i); });
  const T = texts.map(x => ({x, s: plain(x.s), p: midOf(x)})).filter(t => t.s), marks = slabMarks(texts);
  /* the floor plans of the sheet: structure lines within 8 ft of each other, together */
  const par = segs.map((_, i) => i), find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, gap = 8 * k, gc = new Map();
  segs.forEach((s, i) => { if (!solid(i)) return; for (let x = Math.floor((Math.min(s[0], s[2]) - gap) / gap); x <= Math.floor((Math.max(s[0], s[2]) + gap) / gap); x++) for (let y = Math.floor((Math.min(s[1], s[3]) - gap) / gap); y <= Math.floor((Math.max(s[1], s[3]) + gap) / gap); y++) { const c = x + "," + y, j = gc.get(c); if (j == null) gc.set(c, i); else par[find(i)] = find(j); } });
  const cl = new Map(); segs.forEach((s, i) => { if (!solid(i)) return; const r = find(i); let b = cl.get(r); if (!b) cl.set(r, b = [Infinity, Infinity, -Infinity, -Infinity, 0]); b[0] = Math.min(b[0], s[0], s[2]); b[1] = Math.min(b[1], s[1], s[3]); b[2] = Math.max(b[2], s[0], s[2]); b[3] = Math.max(b[3], s[1], s[3]); if (isS(i)) b[4]++; });
  const slabs = [], allGaps = [], skipped = [];
  for (const B of cl.values()) { if (B[4] < 8 || (B[2] - B[0]) * (B[3] - B[1]) < 40 * sq) continue; const n0 = slabs.length; onePlan(B); if (slabs.length > n0) slabs.forEach((s, i) => { if (i >= n0) s.plan = n0; }); }
  return {slabs, gaps: allGaps, skipped};

  function onePlan(B){
    /* a balcony, chajja or cantilever named past the beams, with its edge drawn on no slab layer: its box joins the slab */
    const B0 = B, eds = T.filter(t => EDGE_NOTE_RX.test(t.s) && !MEMBER_RX.test(t.s) && t.p[0] >= B[0] - 12 * k && t.p[0] <= B[2] + 12 * k && t.p[1] >= B[1] - 12 * k && t.p[1] <= B[3] + 12 * k), edges = []; if (eds.length || (o.ink && o.ink.length)) B = [B[0] - 12 * k, B[1] - 12 * k, B[2] + 12 * k, B[3] + 12 * k];
    const R = raster(B[0], B[1], B[2], B[3], (+o.res || 2) * inch, 2e7), px = R.px, pxSft = px * px / sq, ids = S1.at(B[0], B[1], B[2], B[3]).filter(i => { const s = segs[i]; return Math.max(s[0], s[2]) >= B[0] && Math.min(s[0], s[2]) <= B[2] && Math.max(s[1], s[3]) >= B[1] && Math.min(s[1], s[3]) <= B[3]; });
    const near = (x0, y0, x1, y1) => S1.at(x0, y0, x1, y1).filter(solid), inn = (x, y) => x >= 0 && y >= 0 && x < R.W && y < R.H;
    const dirAt = (p, not) => { for (const m of [3, 8, 20]) { let b = null; near(p[0] - m * k, p[1] - m * k, p[0] + m * k, p[1] + m * k).forEach(i => { const s = segs[i], l = Math.hypot(s[2] - s[0], s[3] - s[1]); if (l > 3 * k && !(not && not.some(z => z === s || (D([z[0], z[1]], [s[0], s[1]]) < inch && D([z[2], z[3]], [s[2], s[3]]) < inch) || (D([z[0], z[1]], [s[2], s[3]]) < inch && D([z[2], z[3]], [s[0], s[1]]) < inch))) && segD(p, s[0], s[1], s[2], s[3]) < m * k && (!b || l > b.l)) b = {l, u: [(s[2] - s[0]) / l, (s[3] - s[1]) / l]}; }); if (b) return b.u; } return null; };
    /* flights of steps, then boxes with an X or a void's fold */
    const stairL = ids.filter(i => kind[i] === K.stair), FL = flights(stairL.length ? stairL : ids.filter(i => kind[i] === K.other || (o.flat && kind[i] === K.beam)), segs, inch, k), step = new Set(FL.flatMap(f => f.ids)); if (o.ink) FL.forEach(f => { const t = segs[f.ids[0]], tl = Math.hypot(t[2] - t[0], t[3] - t[1]); f.ids.forEach(i => { if (isS(i)) kind[i] = K.other; });   // (a scan's pens are guessed: a step is no beam)
      [f.P, ...FL.filter(z => z !== f && D(z.at, f.at) < 1.6 * tl).map(z => hull(f.P.concat(z.P)))].forEach(P => S1.at(...boxOf(P)).forEach(i => { if (!isS(i)) return; const s = segs[i], m = [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2]; if (inside(m, P) && Math.min(...P.map((a, x) => segD(m, ...a, ...P[(x + 1) % P.length]))) > 3 * inch) kind[i] = K.other; }));
      const c0 = f.at, u = [(t[2] - t[0]) / tl, (t[3] - t[1]) / tl]; S1.at(c0[0] - 12 * k, c0[1] - 12 * k, c0[0] + 12 * k, c0[1] + 12 * k).forEach(i => { if (!isS(i)) return; const s = segs[i], v = [s[2] - s[0], s[3] - s[1]], l = Math.hypot(...v), m = [(s[0] + s[2]) / 2 - c0[0], (s[1] + s[3]) / 2 - c0[1]]; if (Math.abs(l - tl) < 0.12 * tl && Math.abs(cross(u, v)) < 0.03 * l && Math.abs(m[0] * u[0] + m[1] * u[1]) < 0.15 * tl) kind[i] = K.other; }); });
    const mine = i => (o.flat && isS(i)) || kind[i] === K.other || kind[i] === K.duct || kind[i] === K.edge, MK = marked(ids.filter(i => mine(i) && !step.has(i)), segs, inch, k, dirAt, !!o.flat);
    if (o.ink) { const Hs = FL.flatMap(f => FL.filter(z => z !== f && D(z.at, f.at) < 14 * k).map(z => hull(f.P.concat(z.P)))).concat(FL.map(f => f.P)), Cs = o.crosses || [], bx = Hs.map(P => boxOf(P)).map(b => [b[0], b[1], b[2], b[3]]), cx = Cs.map(P => boxOf(P)), e = inch, inB2 = (b, x, y) => x >= b[0] - e && x <= b[2] + e && y >= b[1] - e && y <= b[3] + e;   // (small crossed boxes and the string between two flights look like a hatch on a picture)
      ids.forEach(i => { if (kind[i] !== K.fill) return; const s = segs[i], y = s[1], x = (s[0] + s[2]) / 2; if (Cs.some((P, j) => inB2(cx[j], x, y) && (inside([x, y], P) || P.some((a, q) => segD([x, y], ...a, ...P[(q + 1) % P.length]) < 1.5 * inch))) || Hs.some((P, j) => inB2(bx[j], x, y) && inside([x, y], P) && Math.min(...P.map((a, q) => segD([x, y], ...a, ...P[(q + 1) % P.length]))) > 3 * inch)) kind[i] = 0; }); }
    for (let i = MK.length - 1; i >= 0; i--) if (MK[i].fold && (o.ink && o.ink.length || FL.some(f => inside(f.at, MK[i].P)))) MK.splice(i, 1);   // (a stair's own lines)
    if (o.flat) {   /* no layers: a crossed outline of any shape, its corners joined end to end; and not a column's — beams end on a column, they run past a duct */
      const onP = (p, P) => Math.min(...P.map((a, i) => segD(p, a[0], a[1], ...P[(i + 1) % P.length]))), hasX = P => { const b = boxOf(P), m = 0.5 * Math.sqrt(areaOf(P)), t2 = Math.min(8 * inch, Math.max(1.5 * inch, 0.03 * (b[2] - b[0] + b[3] - b[1]))), L = S1.at(...b).filter(i => { const s = segs[i], l = Math.hypot(s[2] - s[0], s[3] - s[1]); return mine(i) && l >= m && inside([(s[0] + s[2]) / 2, (s[1] + s[3]) / 2], P) && onP([(s[0] + s[2]) / 2, (s[1] + s[3]) / 2], P) > inch && onP([s[0], s[1]], P) < t2 && onP([s[2], s[3]], P) < t2; }); return L.some((i, a) => L.some((j, c) => { if (c <= a || !meet(segs[i], segs[j])) return false; const z = boxOf([i, j].flatMap(q => [[segs[q][0], segs[q][1]], [segs[q][2], segs[q][3]]])); return (z[2] - z[0]) * (z[3] - z[1]) >= 0.6 * (b[2] - b[0]) * (b[3] - b[1]); })) && L; };   // (the cross spans the outline: it is not a cross in one bay of it)
      const maybeX = c => { const b = boxOf(c.flatMap(i => [[segs[i][0], segs[i][1]], [segs[i][2], segs[i][3]]])), w = Math.min(b[2] - b[0], b[3] - b[1]), e = 2 * inch; if (w < 0.5 * k || Math.max(b[2] - b[0], b[3] - b[1]) > 60 * k) return false;   // (two lines crossing in its box: only then is it worth the closer look)
        const L = S1.at(...b).filter(i => { const s = segs[i]; return mine(i) && Math.hypot(s[2] - s[0], s[3] - s[1]) >= 0.5 * w && Math.min(s[0], s[2]) > b[0] - e && Math.max(s[0], s[2]) < b[2] + e && Math.min(s[1], s[3]) > b[1] - e && Math.max(s[1], s[3]) < b[3] + e; }); return L.length <= 80 && L.some((i, a) => L.some((j, d) => d > a && meet(segs[i], segs[j]))); };
      touching(ids.filter(i => mine(i) && Math.hypot(segs[i][2] - segs[i][0], segs[i][3] - segs[i][1]) >= 3 * inch), segs, 0.35 * inch, false, segs.map(s => s[5]), true).filter(c => c.length >= 3 && c.length <= 40 && maybeX(c)).forEach(c => shapesOf(c, segs, inch, k).forEach(s => { if (s.bare || s.P.length > 12 || MK.some(m => D(centroid(m.P), centroid(s.P)) < 0.15 * Math.sqrt(s.a) && Math.abs(m.a - s.a) < 0.15 * s.a)) return; const X = hasX(s.P); if (X) MK.push({P: s.P, a: s.a, x: true, ids: [...new Set(c.concat(X))]}); }));
      const post = m => { const own = new Set(m.ids), b = boxOf(m.P); let n = 0; S1.at(b[0] - 2 * inch, b[1] - 2 * inch, b[2] + 2 * inch, b[3] + 2 * inch).forEach(i => { if (own.has(i) || kind[i] !== K.beam) return; const s = segs[i], l = Math.hypot(s[2] - s[0], s[3] - s[1]); if (l < 2 * k) return; for (const [p, z] of [[[s[0], s[1]], [s[2], s[3]]], [[s[2], s[3]], [s[0], s[1]]]]) if (onP(p, m.P) < 2 * inch && !m.P.some((a, x) => { const c = m.P[(x + 1) % m.P.length]; return segD(p, ...a, ...c) < 2 * inch && Math.abs(cross([c[0] - a[0], c[1] - a[1]], [z[0] - p[0], z[1] - p[1]])) < 0.3 * D(a, c) * l; })) n++; }); return n >= 3; };
      (o.crosses || []).forEach(P => { const c = centroid(P), a = areaOf(P), b = boxOf(P); if (c[0] < B[0] || c[0] > B[2] || c[1] < B[1] || c[1] > B[3]) return; for (let i = MK.length - 1; i >= 0; i--) if (MK[i].x && D(centroid(MK[i].P), c) < 0.3 * Math.sqrt(a) && MK[i].a < 3 * a) MK.splice(i, 1);   // (a scan's crossed boxes, read off the picture)
        const e = 2 * inch, ids2 = S1.at(b[0] - e, b[1] - e, b[2] + e, b[3] + e).filter(i => { const s = segs[i]; return [[s[0], s[1]], [s[2], s[3]]].every(p => inside(p, P) || onP(p, P) < e); }); MK.push({P: P.map(p => p.slice()), a, x: true, ids: ids2}); });
      for (let i = MK.length - 1; i >= 0; i--) if (MK[i].x && MK[i].a < 40 * sq && post(MK[i])) MK.splice(i, 1);
      MK.forEach(m => { if (m.a < 40 * sq) m.ids.forEach(i => { if (isS(i)) kind[i] = K.other; }); }); }   // (plotted with the beams' own pen; a whole bay's sides are its beams)
    ids.forEach(i => { if (solid(i)) R.draw(segs[i], isS(i) ? kind[i] : 3); else if (kind[i] === K.fill) R.dots(segs[i], 2); }); let nOut = R.outside();
    const open = ch => ch.forEach(q => { R.bar[q] = 0; });
    /* a break in the slab's edge — a beam's lines stopping short and running on in the same line — lets the outside in, and the whole bay behind it was lost
       without a word. A break up to 3 ft is closed when that gives back 40 Sft or more, a wider one is only said. A line's end where another line turns off it is a
       corner, no break */
    { const J = [], seen = new Set(), free = (x, y, i, j) => !S1.at(x - inch, y - inch, x + inch, y + inch).some(q => { if (q === i || q === j || !solid(q)) return false; const s = segs[q], a = segs[i], la = Math.hypot(a[2] - a[0], a[3] - a[1]), l = Math.hypot(s[2] - s[0], s[3] - s[1]); return l > 3 * inch && Math.abs(cross([s[2] - s[0], s[3] - s[1]], [a[2] - a[0], a[3] - a[1]])) > 0.2 * l * la && segD([x, y], s[0], s[1], s[2], s[3]) <= inch; });
      ids.forEach(i => { if (!solid(i)) return; const s = segs[i], L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (L < 1.5 * k) return;
        [[s[2], s[3], (s[2] - s[0]) / L, (s[3] - s[1]) / L], [s[0], s[1], (s[0] - s[2]) / L, (s[1] - s[3]) / L]].forEach(([x, y, ux, uy]) => { let b = null; const far = 8 * k;
          S1.at(Math.min(x, x + ux * far) - inch, Math.min(y, y + uy * far) - inch, Math.max(x, x + ux * far) + inch, Math.max(y, y + uy * far) + inch).forEach(j => { if (j === i || !solid(j)) return; const q = segs[j], l = Math.hypot(q[2] - q[0], q[3] - q[1]); if (l < 1.5 * k) return;
            if (Math.abs((q[2] - q[0]) / l * uy - (q[3] - q[1]) / l * ux) > 0.02) return; [[q[0], q[1], q[2], q[3]], [q[2], q[3], q[0], q[1]]].forEach(([ex, ey, fx, fy]) => { const t = (ex - x) * ux + (ey - y) * uy, d = Math.abs((ex - x) * uy - (ey - y) * ux); if (d > 1.5 * inch || t < 3 * px || t > far || (fx - ex) * ux + (fy - ey) * uy <= 0) return; if (!b || t < b.t) b = {t, x: ex, y: ey, j}; }); });
          if (!b) return; const id = Math.min(i, b.j) + ":" + Math.max(i, b.j); if (seen.has(id)) return; seen.add(id); const m = [(x + b.x) / 2, (y + b.y) / 2], mp = R.pix(m); if (mp >= 0 && R.isOut(mp)) J.push({ft: b.t / k, a: [x, y], b: [b.x, b.y], at: m, u: [ux, uy], loose: free(x, y, i, b.j) || free(b.x, b.y, b.j, i)}); }); });
      const shut = L => { const ch = []; L.forEach(g => R.draw([g.a[0], g.a[1], g.b[0], g.b[1]], 1, ch)); return ch; };
      const sideOut = (g, s) => { const e = 4 * px, p = R.pix([g.at[0] - g.u[1] * e * s, g.at[1] + g.u[0] * e * s]); return p >= 0 && R.isOut(p); }, edge = L => L.filter(g => sideOut(g, 1) !== sideOut(g, -1));   // (on the slab's edge: the open on one side of it only)
      const nr = J.filter(g => g.ft <= 3), wd = J.filter(g => g.ft > 3 && g.loose);
      if (nr.length) { const was = nOut, ch = shut(nr); nOut = R.outside(); if ((was - nOut) * pxSft >= 40) edge(nr).forEach(g => { allGaps.push({ft: +g.ft.toFixed(3), at: g.at, sft: +((was - nOut) * pxSft).toFixed(1)}); segs.push([g.a[0], g.a[1], g.b[0], g.b[1], 0, -1]); kind.push(K.beam); S1.add(segs.length - 1); }); else { open(ch); nOut = R.outside(); } }
      if (wd.length) { const was = nOut, ch = shut(wd); nOut = R.outside(); if ((was - nOut) * pxSft >= 100) edge(wd).forEach(g => allGaps.push({ft: +g.ft.toFixed(3), at: g.at, open: true, sft: +((was - nOut) * pxSft).toFixed(0)})); open(ch); nOut = R.outside(); } }
    eds.forEach(t => { const q0 = R.pix(t.p); if (q0 < 0 || !R.isOut(q0) || edges.some(e => inside(t.p, e.pts))) return; const m = 20 * k, L = S1.at(t.p[0] - m, t.p[1] - m, t.p[0] + m, t.p[1] + m).filter(i => kind[i] === K.other && Math.hypot(segs[i][2] - segs[i][0], segs[i][3] - segs[i][1]) >= 1.5 * k), was = nOut, ch = [], nr2 = (x0, y0, x1, y1) => S1.at(x0, y0, x1, y1).filter(i => solid(i) || kind[i] === K.other);
      L.forEach(i => R.draw(segs[i], 3, ch)); let P = null; let q = R.pix(t.p); for (let r = 1; R.bar[q] && r <= 6; r++) if (!R.bar[q + r * R.W]) q += r * R.W; else if (!R.bar[q - r * R.W]) q -= r * R.W;
      nOut = R.outside(); if (!R.bar[q] && !R.isOut(q)) { const r = R.flood(q); if (r && r.beam + r.sup >= 0.1 * (r.beam + r.sup + r.oth) && r.n * pxSft >= 4 && r.n * pxSft <= 1000) { const l = loops(R, (x, y) => inn(x, y) && R.vis[y * R.W + x] === r.stamp && !R.bar[y * R.W + x], [Math.max(0, r.box[0] - 1), Math.max(0, r.box[1] - 1), Math.min(R.W - 1, r.box[2] + 1), Math.min(R.H - 1, r.box[3] + 1)]); P = l.length ? onLines(R, l[0].P, segs, nr2, inch) : null; } }
      open(ch); if (P) { P.forEach((a, x) => { const b = P[(x + 1) % P.length], s = [a[0], a[1], b[0], b[1], 0, -2]; if (D(a, b) < 0.5 * inch) return; segs.push(s); kind.push(K.edge); const i = segs.length - 1; S1.add(i); ids.push(i); R.draw(s, 3); }); }
      nOut = R.outside(); if (P && was - nOut > 0) edges.push({at: t.p, what: t.s, pts: P, sft: +((was - nOut) * pxSft).toFixed(1)}); });
    /* a scan: the lines read off it break at corners, its ink does not. A place the ink closes off beside the slab is the slab's when most of its border is beams, columns
       or walls (a bay that leaked), or when it is a strip along them (a balcony, a chajja); its own border then stays, the rest of the ink goes */
    if (o.ink && o.ink.length) { const I = o.ink, was = new Uint8Array(R.N), ch = []; for (let q = 0; q < R.N; q++) if (R.isOut(q)) was[q] = 1;
      const dot = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= R.W || Y >= R.H) continue; const q = Y * R.W + X; if (!R.bar[q]) { R.bar[q] = 5; ch.push(q); } } };
      for (let a = 0; a < I.length; a += 3) { const y = Math.round((I[a + 2] - R.Y0) / R.px), x1 = Math.round((I[a + 1] - R.X0) / R.px); if (y < 0 || y >= R.H) continue; for (let x = Math.max(0, Math.round((I[a] - R.X0) / R.px)); x <= x1 && x < R.W; x++) dot(x, y); }
      R.outside(); const cells = [], of = new Int32Array(R.N), N8 = [1, -1, R.W, -R.W, R.W + 1, R.W - 1, 1 - R.W, -1 - R.W];
      for (const s of [...Array(R.N).keys()].filter(q => was[q] && !R.bar[q] && !R.isOut(q))) { if (of[s]) continue; const id = cells.length + 1, Q = [s], bd = new Map(); of[s] = id; for (let h = 0; h < Q.length; h++) { const p = Q[h]; for (const d of N8) { const q = p + d; if (R.bar[q]) { bd.set(q, R.bar[q]); continue; } if (Math.abs(d) !== 1 && Math.abs(d) !== R.W) continue; if (!of[q]) { of[q] = id; Q.push(q); } } }
        let st = 0; bd.forEach((v, q) => { if (v < 5 || [1, -1, 2, -2, R.W, -R.W, 2 * R.W, -2 * R.W].some(d => R.bar[q + d] === 1 || R.bar[q + d] === 2)) { st++; bd.set(q, 1); } }); cells.push({id, n: Q.length, Q, bd, st, sft: Q.length * pxSft}); }   // (a beam's ink is a little wider than its line)
      const keep = new Set(), ring = new Set(), touch = c => { let n = 0; for (const q of c.bd.keys()) for (const d of [3, -3, 3 * R.W, -3 * R.W, 5, -5, 5 * R.W, -5 * R.W]) if (keep.has(of[q + d])) { n++; break; } return n; }, open1 = c => { let n = 0; c.bd.forEach((v, q) => { if (v === 5 && [3, -3, 3 * R.W, -3 * R.W, 5, -5, 5 * R.W, -5 * R.W].some(d => { const z = q + d; return z >= 0 && z < R.N && of[z] !== c.id && !keep.has(of[z]) && (of[z] || R.isOut(z)); })) n++; }); return n; };   // (its border: what holds it, what faces the open. The letters and dashes inside it are neither)
      for (let go = 1; go;) { go = 0; cells.forEach(c => { if (keep.has(c.id) || c.sft < 0.02) return; const s = c.st + touch(c), b = s + open1(c), w = c.n / Math.max(1, s) * R.px / k; if (!s || !(s >= 0.45 * b && w <= 30 || s >= 0.2 * b && w <= 8)) return; keep.add(c.id); c.bd.forEach((v, q) => ring.add(q)); go = 1; }); }
      /* what its own lines cut into slivers (a stair at the slab's edge: its treads) is looked at together */
      { const L = cells.filter(c => !keep.has(c.id) && c.sft >= 0.1), at = new Map(L.map(c => [c.id, c])), par = new Map(L.map(c => [c.id, c.id])), find = a => { while (par.get(a) !== a) a = par.get(a); return a; }, OF = [3, -3, 3 * R.W, -3 * R.W, 5, -5, 5 * R.W, -5 * R.W]; L.forEach(c => { c.nb = new Map(); c.bd.forEach((v, q) => { if (v < 5) return; const h = new Set(OF.map(d => of[q + d]).filter(x => x && x !== c.id && at.has(x))); h.forEach(x => c.nb.set(x, (c.nb.get(x) || 0) + 1)); }); });
        L.forEach(c => c.nb.forEach((n, x) => { if (n >= 0.25 * Math.min(c.bd.size, at.get(x).bd.size)) par.set(find(c.id), find(x)); })); const G = new Map(); L.forEach(c => { const r = find(c.id); if (!G.has(r)) G.set(r, []); G.get(r).push(c); });
        G.forEach(g => { if (g.length < 2) return; let b = 0, s = 0, n = 0; g.forEach(c => { const t = c.st + touch(c); let m = 0; c.nb.forEach((v, x) => { if (find(x) === find(c.id)) m += v; }); b += t + Math.max(0, open1(c) - m); s += t; n += c.n; }); const w = n / Math.max(1, s) * R.px / k; if (s >= 0.45 * b && w <= 30 || s >= 0.2 * b && w <= 8) g.forEach(c => { keep.add(c.id); c.bd.forEach((v, q) => ring.add(q)); }); }); }
      open(ch.filter(q => !ring.has(q))); const rim = ch.filter(q => ring.has(q)); rim.forEach(q => { R.bar[q] = 3; }); R.outside();
      open(rim.filter(q => { for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const z = q + y * R.W + x; if (z >= 0 && z < R.N && R.isOut(z)) return false; } return true; }));   // (only what faces the outside stays)
      R.outside(); (o.crosses || []).forEach(P => { const c = centroid(P); if (P.some((a, x) => { const b = P[(x + 1) % P.length], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = D(m, c); return [3, 5].some(t => { const q = R.pix([m[0] + (m[0] - c[0]) / l * t * R.px, m[1] + (m[1] - c[1]) / l * t * R.px]); return q >= 0 && !R.isOut(q); }); })) P.forEach((a, x) => { const b = P[(x + 1) % P.length]; R.draw([a[0], a[1], b[0], b[1]], 3); }); });   // (a duct on the slab's edge: its own box closes it)
      if (keep.size) { const out1 = q => q >= 0 && q < R.N && R.isOut(q); R.outside();   // (the read lines along that border become the slab's edge: the outline is put on them)
        ids.forEach(i => { if (kind[i] !== K.other || step.has(i)) return; const s = segs[i], l = Math.hypot(s[2] - s[0], s[3] - s[1]); if (l < 0.5 * k) return; const u = [(s[2] - s[0]) / l, (s[3] - s[1]) / l], n = Math.max(3, Math.round(l / (4 * R.px))); let on = 0; for (let j = 0; j < n; j++) { const t = l * (j + 0.5) / n, x = s[0] + u[0] * t, y = s[1] + u[1] * t, z = [1, -1].map(v => { const r = [3, 4, 5].map(m => R.pix([x - v * u[1] * m * R.px, y + v * u[0] * m * R.px])); return {o: r.some(out1), c: r.some(q => q >= 0 && keep.has(of[q]))}; }); if ((z[0].o && z[1].c && !z[1].o) || (z[1].o && z[0].c && !z[0].o)) on++; } if (on >= 0.5 * n) kind[i] = K.edge; });
        const before = nOut; nOut = R.outside(); let big = null; cells.forEach(c => { if (keep.has(c.id) && (!big || c.n > big.n)) big = c; }); if (before > nOut) edges.push({at: R.pt(big.Q[0] % R.W, Math.floor(big.Q[0] / R.W)), ink: true, what: "", pts: [], sft: +((before - nOut) * pxSft).toFixed(1)}); } else nOut = R.outside(); }
    const outs = loops(R, (x, y) => inn(x, y) && !R.isOut(y * R.W + x), [0, 0, R.W - 1, R.H - 1]).filter(l => l.a * pxSft >= (+o.minSlab || 40)).map(l => onLines(R, l.P, segs, near, inch)).filter(P => P && areaOf(P) / sq >= (+o.minSlab || 40));
    const parts = outs.filter((P, i) => !outs.some((Q, j) => j < i && inside(P[0], Q)));   // (a loop inside another is a yard open to the outside: none can be, the outside is flooded from the sheet's edge)
    if (!parts.length) return;
    /* what is drawn on its own inside the plan: boxes, crosses, loops; flights of steps */
    const inB = p => p[0] >= B[0] - k && p[0] <= B[2] + k && p[1] >= B[1] - k && p[1] <= B[3] + k;
    const shapeOf0 = r => { const L = loops(R, (x, y) => x >= 0 && y >= 0 && x < R.W && y < R.H && R.vis[y * R.W + x] === r.stamp && !R.bar[y * R.W + x], [Math.max(0, r.box[0] - 1), Math.max(0, r.box[1] - 1), Math.min(R.W - 1, r.box[2] + 1), Math.min(R.H - 1, r.box[3] + 1)]); return L.length ? onLines(R, L[0].P, segs, near, inch) : null; };
    /* a scan: a cross drawn from corner to corner of its bay, at any slope: looked for on the ink itself */
    if (o.ink && o.ink.length) { const I = o.ink, dk = new Uint8Array(R.N), seen = new Set(); for (let a = 0; a < I.length; a += 3) { const y = Math.round((I[a + 2] - R.Y0) / R.px), x1 = Math.round((I[a + 1] - R.X0) / R.px); if (y < 0 || y >= R.H) continue; for (let x = Math.max(0, Math.round((I[a] - R.X0) / R.px)); x <= x1 && x < R.W; x++) dk[y * R.W + x] = 1; }
      const lit = (a, b, off) => { const l = D(a, b), n = Math.max(8, Math.round(l / R.px)), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; let t = 0; for (let j = 0; j <= n; j++) { const e = 0.04 + 0.92 * j / n, q = R.pix([a[0] + (b[0] - a[0]) * e - u[1] * off, a[1] + (b[1] - a[1]) * e + u[0] * off]); if (q > R.W && (dk[q] || dk[q + 1] || dk[q - 1] || dk[q + R.W] || dk[q - R.W])) t++; else if (j > 20 && t < 0.6 * j) return 0; } return t / (n + 1); }, line = (a, b) => lit(a, b, 0) >= 0.93 && lit(a, b, 8 * inch) < 0.5 && lit(a, b, -8 * inch) < 0.5;
      const st = Math.max(1, Math.round(k / R.px)); for (let y = st; y < R.H; y += st) for (let x = st; x < R.W; x += st) { const q = y * R.W + x; if (R.bar[q] || R.isOut(q) || seen.has(R.vis[q]) && R.vis[q]) continue; const r = R.vis[q] ? null : R.flood(q); if (!r) continue; seen.add(r.stamp); r.sft = r.n * pxSft; r.near = near; r.R = R; if (r.sft < 12 || r.sft > 2500) continue; const P = shapeOf0(r); if (!P) continue; const a0 = areaOf(P) / sq; if (FL.some(f => inside(f.at, P))) continue;
        const C = P.map((p, i) => ({p, i, w: P.length})).filter(({p, i}) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length]; return Math.abs(cross([p[0] - a[0], p[1] - a[1]], [b[0] - p[0], b[1] - p[1]])) > 0.5 * D(a, p) * D(p, b) && D(a, p) > 0.5 * k && D(p, b) > 0.5 * k; }).map(z => z.p); if (C.length !== 4 || Math.abs(areaOf(C) / sq - a0) > 0.12 * a0) continue;
        let hit = null; if (line(C[0], C[2]) && line(C[1], C[3])) hit = {x: true};
        if (hit) MK.push(Object.assign({P, a: a0 * sq, ids: [], bay: true}, hit)); } R.outside(); }
    /* a box walked on the grid -> its sides moved out by `out`, then onto the drawn line within 4" that runs along each */
    const snapBox = (P, out) => { const c = centroid(P), L = P.map((a, i) => { const b = P[(i + 1) % P.length], l = D(a, b), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let n = [u[1], -u[0]]; if ((m[0] - c[0]) * n[0] + (m[1] - c[1]) * n[1] < 0) n = [-n[0], -n[1]]; const p = [m[0] + n[0] * out, m[1] + n[1] * out]; let best = null;
        S1.at(Math.min(a[0], b[0]) - 5 * inch, Math.min(a[1], b[1]) - 5 * inch, Math.max(a[0], b[0]) + 5 * inch, Math.max(a[1], b[1]) + 5 * inch).forEach(i2 => { if (kind[i2] === K.fill || !kind[i2]) return; const s = segs[i2], h = Math.hypot(s[2] - s[0], s[3] - s[1]); if (h < 0.3 * l && h < 4 * k) return; const v = [(s[2] - s[0]) / h, (s[3] - s[1]) / h]; if (Math.abs(cross(u, v)) > 0.02) return; const d = (s[0] - p[0]) * n[0] + (s[1] - p[1]) * n[1] + ((p[0] - s[0]) * v[0] + (p[1] - s[1]) * v[1]) * (v[0] * n[0] + v[1] * n[1]); if (Math.abs(d) > 3 * inch) return; if (!best || Math.abs(d) < Math.abs(best.d)) best = {d, p: [s[0], s[1]], u: v}; }); return best || {p, u}; });
      return L.map((b, i) => { const a = L[(i + L.length - 1) % L.length], den = cross(a.u, b.u), t = cross([b.p[0] - a.p[0], b.p[1] - a.p[1]], b.u) / den; return [a.p[0] + a.u[0] * t, a.p[1] + a.u[1] * t]; }); };
    /* and a void's fold: two thin lines from corner to corner of a box by a point off its third corner. What they leave white has four corners, three of them the box's */
    if (o.ink && o.ink.length) { const I = o.ink, RI = raster(B[0], B[1], B[2], B[3], (+o.res || 2) * inch, 2e7); for (let q = 0; q < R.N; q++) if (R.bar[q] && R.bar[q] !== 3) RI.bar[q] = 1; const IK = raster(B[0], B[1], B[2], B[3], (+o.res || 2) * inch, 2e7).bar; { const was = RI.bar.slice(); RI.bar.fill(0); for (let a = 0; a < I.length; a += 3) RI.dots([I[a], I[a + 2], I[a + 1]], 1); IK.set(RI.bar); for (let q = 0; q < R.N; q++) if (was[q]) RI.bar[q] = 1; } RI.outside();
      const lit = (a, b, only) => { const M = only || RI.bar, m = only ? 3 : 2, l = D(a, b), n = Math.max(8, Math.round(l / RI.px)); let t = 0; for (let j = 0; j <= n; j++) { const e = 0.03 + 0.94 * j / n, q = RI.pix([a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e]); let h = false; for (let y = -m; y <= m && !h; y++) for (let x = -m; x <= m && !h; x++) h = !!M[q + y * RI.W + x]; if (h) t++; } return t / (n + 1); };
      const onBeam = (a, b) => { const n = 24; let t = 0; for (let j = 2; j <= n - 2; j++) { const q = R.pix([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); if (q >= 0) { let h = false; for (let y = -2; y <= 2 && !h; y++) for (let x = -2; x <= 2 && !h; x++) h = R.bar[q + y * R.W + x] === 1; if (h) t++; } } return t / (n - 3); };
      const st = Math.max(1, Math.round(k / RI.px)); for (let y = st; y < RI.H; y += st) for (let x = st; x < RI.W; x += st) { const q = y * RI.W + x; if (RI.bar[q] || RI.vis[q]) continue; const r = RI.flood(q); if (!r || r.n * pxSft < 20 || r.n * pxSft > 2500 || !inn(x, y) || R.isOut(q)) continue;
        const L = loops(RI, (a, b) => a >= 0 && b >= 0 && a < RI.W && b < RI.H && RI.vis[b * RI.W + a] === r.stamp, [Math.max(0, r.box[0] - 1), Math.max(0, r.box[1] - 1), Math.min(RI.W - 1, r.box[2] + 1), Math.min(RI.H - 1, r.box[3] + 1)]); if (!L.length) continue; const G0 = L[0].P.map(p => [RI.X0 + (p[0] - 0.5) * RI.px, RI.Y0 + (p[1] - 0.5) * RI.px]); const Q = quad(G0, 0.7 * k); if (!Q || Math.abs(areaOf(Q) - L[0].a * RI.px * RI.px) > 0.06 * areaOf(Q)) continue;
        for (let c = 0; c < 4; c++) { const f = Q[c], a = Q[(c + 3) % 4], z = Q[(c + 2) % 4], b = Q[(c + 1) % 4], p = [a[0] + b[0] - z[0], a[1] + b[1] - z[1]], la = D(a, z), lb = D(b, z); if (la < 2 * k || lb < 2 * k || Math.abs((a[0] - z[0]) * (b[0] - z[0]) + (a[1] - z[1]) * (b[1] - z[1])) > 0.04 * la * lb) continue;
          const i = segD(f, ...a, ...p), j = segD(f, ...b, ...p); if (Math.min(i, j) < 0.3 * k || Math.max(i, j) < 0.6 * k || i > 0.4 * lb && j > 0.4 * la || !inside(f, [a, z, b, p]) || onBeam(a, f) > 0.35 || onBeam(f, b) > 0.35 || lit(a, f, IK) < 0.8 || lit(f, b, IK) < 0.8 || lit(a, p) < 0.9 || lit(b, p) < 0.9 || FL.some(g => inside(g.at, [a, z, b, p]))) continue; const P = snapBox([a, z, b, p], 1.25 * RI.px); MK.push({P, a: areaOf(P), ids: [], fold: true}); break; } } }
    const lay = segs.map(s => s[5]), duct = o.ducts === false ? [] : touching(ids.filter(i => kind[i] === K.duct), segs, inch, true, null).flatMap(c => shapesOf(c, segs, inch, k, dirAt, true).map(s => Object.assign(s, {duct: true})));
    const loose = o.flat ? [] : touching(ids.filter(i => (kind[i] === K.other || kind[i] === K.edge) && !step.has(i)), segs, 0.6 * inch, true, lay).filter(c => c.length >= 2 && c.length <= 400).flatMap(c => o.flat ? [] : shapesOf(c, segs, inch, k, dirAt)).filter(s => !(o.ink && o.ink.length && s.fold)); /* (a scan's fold is looked for on its ink, above: its read lines stop short and make one of any bay) */ MK.forEach(m => { const c = centroid(m.P); if (!duct.concat(loose).some(s => Math.abs(s.a - m.a) < 0.15 * m.a && D(centroid(s.P), c) < 0.15 * Math.sqrt(m.a))) loose.push(m); }); const shapes = duct.concat(loose);
    const zone = placer(segs, 3 * k);   // (the closed shapes' own sides, as barriers for the rooms between them and the beams)
    /* the bay round a point, closed by the beams, columns and walls (and, when `all`, by the shapes drawn there) */
    const regionAt = (R2, p, near2) => { let q = R2.pix(p); if (q < 0) return null; if (R2.bar[q]) { let f = -1; for (let r = 1; r <= 5 && f < 0; r++) for (let dy = -r; dy <= r && f < 0; dy++) for (let dx = -r; dx <= r && f < 0; dx++) { const z = q + dy * R2.W + dx; if (z >= 0 && z < R2.N && !R2.bar[z]) f = z; } if (f < 0) return null; q = f; }
      if (R2.vis[q]) return R2.isOut(q) ? {out: true} : {again: R2.vis[q]}; const r = R2.flood(q); if (!r) return null; r.sft = r.n * R2.px * R2.px / sq; r.near = near2; r.R = R2; return r; };
    const shapeOf = r => { const R2 = r.R, L = loops(R2, (x, y) => x >= 0 && y >= 0 && x < R2.W && y < R2.H && R2.vis[y * R2.W + x] === r.stamp && !R2.bar[y * R2.W + x], [Math.max(0, r.box[0] - 1), Math.max(0, r.box[1] - 1), Math.min(R2.W - 1, r.box[2] + 1), Math.min(R2.H - 1, r.box[3] + 1)]); return L.length ? onLines(R2, L[0].P, segs, r.near, inch) : null; };
    const maxO = +o.maxOpen || 2500, opens = [], maybe = [], memo = new Map();
    const bay = p => { let r = regionAt(R, p, near); if (!r) return null; if (r.again) r = memo.get(r.again); if (!r || r.out) return r || null; memo.set(r.stamp, r); if (r.sft <= maxO && r.P === undefined) { r.P = shapeOf(r); if (r.P) r.a = areaOf(r.P) / sq; } return r; };
    /* a scan: a stair's well by its steps. Its sides run along the ends of the treads, its two ends are the first line across the well past the last tread (a beam's face, a wall's) */
    let dkR = null; const inkR = () => { if (dkR) return dkR; dkR = new Uint8Array(R.N); const I = o.ink; for (let a = 0; a < I.length; a += 3) { const y = Math.round((I[a + 2] - R.Y0) / R.px), x1 = Math.min(R.W - 1, Math.round((I[a + 1] - R.X0) / R.px)); if (y < 0 || y >= R.H) continue; for (let x = Math.max(0, Math.round((I[a] - R.X0) / R.px)); x <= x1; x++) dkR[y * R.W + x] = 1; } return dkR; };
    const wells = new Map(), wellOf = f0 => { if (wells.has(f0)) return wells.get(f0); const t0 = segs[f0.ids[0]], l0 = Math.hypot(t0[2] - t0[0], t0[3] - t0[1]), u = [(t0[2] - t0[0]) / l0, (t0[3] - t0[1]) / l0], v = [-u[1], u[0]], O = f0.at, uv = p => [(p[0] - O[0]) * u[0] + (p[1] - O[1]) * u[1], (p[0] - O[0]) * v[0] + (p[1] - O[1]) * v[1]], dk = inkR();
      const G = [f0], par = f => { const s = segs[f.ids[0]], l = Math.hypot(s[2] - s[0], s[3] - s[1]); return Math.abs(cross(u, [s[2] - s[0], s[3] - s[1]])) < 0.05 * l; }, ext = f => { const A = f.ids.flatMap(i => { const s = segs[i]; return [uv([s[0], s[1]]), uv([s[2], s[3]])]; }); return {a: Math.min(...A.map(p => p[0])), b: Math.max(...A.map(p => p[0])), c: Math.min(...A.map(p => p[1])), d: Math.max(...A.map(p => p[1]))}; };
      for (let go = 1; go;) { go = 0; FL.forEach(f => { if (G.includes(f) || !par(f)) return; const e = ext(f); if (G.some(g => { const h = ext(g); return e.a < h.b + 1.2 * k && e.b > h.a - 1.2 * k && e.c < h.d + 2 * k && e.d > h.c - 2 * k; })) { G.push(f); go = 1; } }); }
      const TR = G.flatMap(f => f.ids).map(i => { const s = segs[i], p = uv([s[0], s[1]]), q = uv([s[2], s[3]]); return {a: Math.min(p[0], q[0]), b: Math.max(p[0], q[0]), y: (p[1] + q[1]) / 2}; });
      const end = (L, z) => { const S = L.slice().sort((p, q) => z * (q - p)); for (const e of S) if (S.filter(q => Math.abs(q - e) < 2.5 * inch).length >= Math.min(3, Math.ceil(TR.length / 3))) { const C = S.filter(q => Math.abs(q - e) < 2.5 * inch); return C[C.length >> 1]; } return S[0]; }, x0 = end(TR.map(q => q.a), -1), x1 = end(TR.map(q => q.b), 1), Y = [...new Set(TR.map(q => Math.round(q.y / inch)))].map(q => q * inch).sort((p, q) => p - q), st = Y.slice(1).map((y, i) => y - Y[i]).filter(q => q > 6 * inch).sort((p, q) => p - q), step1 = st[st.length >> 1] || 10 * inch;
      const pt = (x, y) => [O[0] + u[0] * x + v[0] * y, O[1] + u[1] * x + v[1] * y], cov = y => { const n = Math.max(10, Math.round((x1 - x0) / R.px)); let t = 0; for (let j = 0; j <= n; j++) { const q = R.pix(pt(x0 + (x1 - x0) * (0.06 + 0.88 * j / n), y)); if (q >= 0 && dk[q]) t++; } return t / (n + 1); };
      const out = z => { let last = z > 0 ? Y[Y.length - 1] : Y[0], y = last + z * 2.5 * inch; for (; Math.abs(y - last) < 14 * k; y += z * 0.5 * R.px) { if (cov(y) < 0.42) continue; let b = y, c = cov(y); for (let e = 0.5; e <= 2.5; e += 0.5) { const h = cov(y + z * e * R.px); if (h > c) { c = h; b = y + z * e * R.px; } } if (Math.abs(b - last) <= 1.4 * step1) { last = b; y = b + z * 2.5 * inch; continue; } return b; } return null; };
      const a = out(-1), b = out(1); let w = null; if (a !== null && b !== null && x1 - x0 > 2.5 * k) { const P = [pt(x0, a), pt(x1, a), pt(x1, b), pt(x0, b)], A = areaOf(P) / sq; if (A <= maxO) w = {P, a: A, sft: A, well: true}; } G.forEach(f => wells.set(f, w)); return w; };
    const well = f => { const r = bay(f.at); if (!o.ink) return r; const full = z => z && !z.out && z.P && z.a <= maxO ? FL.reduce((a, g) => a + (inside(g.at, z.P) ? g.a / sq : 0), 0) / z.a : 0, z = wellOf(f), b = full(z); return b >= 0.25 && b <= 1.1 ? z : r; };
    /* a second grid with the shapes' own outlines on it, for a note in a bay a drawn box or line divides */
    let R3 = null; const near3 = (x0, y0, x1, y1) => S1.at(x0, y0, x1, y1).filter(i => solid(i) || side.has(i)), side = new Set(), memo3 = new Map();
    const fine = p => { if (!R3) { const big = shapes.filter(s => s.a >= 4 * sq); if (!big.length) return null; R3 = raster(B[0], B[1], B[2], B[3], (+o.res || 2) * inch, 2e7); ids.forEach(i => { if (solid(i)) R3.draw(segs[i], isS(i) ? kind[i] : 3); else if (kind[i] === K.fill) R3.dots(segs[i], 2); });
        big.filter(s => s.bare && s.fold).forEach(s => s.P.forEach((a, x) => { const b = s.P[(x + 1) % s.P.length]; segs.push([a[0], a[1], b[0], b[1], 0, -2]); kind.push(0); const i = segs.length - 1; S1.add(i); side.add(i); R3.draw(segs[i], 4); }));
        big.forEach(s => s.ids.forEach(i => { const q = segs[i], m = [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]; if (s.P.some((a, x) => { const b = s.P[(x + 1) % s.P.length]; return segD(m, a[0], a[1], b[0], b[1]) < 0.6 * inch; })) { side.add(i); if (!solid(i)) R3.draw(q, 4); } })); R3.outside(); }
      const r = regionAt(R3, p, near3); if (!r || r.out) return r; if (r.again) return memo3.get(r.again) || null; memo3.set(r.stamp, r); if (r.sft <= maxO) { r.P = shapeOf(r); if (r.P) r.a = areaOf(r.P) / sq; } return r; };
    const put = (P, what, how, check, extra) => { const a = areaOf(P) / sq; if (a < Math.max(+o.minDed || 0, 0.05)) return null; const h = opens.find(q => q.P === P); if (h) return h; const w = Object.assign({P, pts: P, sft: a, what, how, check: !!check}, extra); opens.push(w); return w; };
    const notes = T.filter(t => inB(t.p)), frame = (P, t) => { const h = t.x.h || 6, w = t.x.w || 0.55 * h * t.s.length, a = +t.x.r || 0, u = [Math.cos(a), Math.sin(a)], q = P.map(p => [(p[0] - t.p[0]) * u[0] + (p[1] - t.p[1]) * u[1], -(p[0] - t.p[0]) * u[1] + (p[1] - t.p[1]) * u[0]]), b = boxOf(q); return b[2] - b[0] < w + 2.6 * h && b[3] - b[1] < 3.2 * h; };   // (the note's own frame)
    /* a shaft drawn by one line only, no second face within 2 ft outside it: is that line the wall's outside? */
    const oneFace = P => { let on = 0, two = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length], l = D(a, b); if (l < 2.5 * k) return; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = inside([m[0] - u[1] * 2 * inch, m[1] + u[0] * 2 * inch], P) ? [u[1], -u[0]] : [-u[1], u[0]], g = 2 * k; let h = false, w = false;
      S1.at(m[0] - l / 2 - g, m[1] - l / 2 - g, m[0] + l / 2 + g, m[1] + l / 2 + g).forEach(i => { if (!isS(i)) return; const s = segs[i], L = Math.hypot(s[2] - s[0], s[3] - s[1]); if (L < 0.5 * k || Math.abs(cross(u, [s[2] - s[0], s[3] - s[1]])) > 0.03 * L) return; const t = [[s[0], s[1]], [s[2], s[3]]].map(p => (p[0] - m[0]) * u[0] + (p[1] - m[1]) * u[1]), ov = Math.min(l / 2, Math.max(...t)) - Math.max(-l / 2, Math.min(...t)), d = (s[0] - m[0]) * n[0] + (s[1] - m[1]) * n[1]; if (ov < 0.25 * Math.min(l, L)) return; if (Math.abs(d) < 1.5 * inch && kind[i] === K.sup) h = true; else if (d >= 3 * inch && d <= g) w = true; }); if (h) on++; if (w) two++; }); return on >= 3 && !two; };
    const wallsRound = r => r.sup >= 0.75 * (r.sup + r.beam + r.oth), crossed = (P, a) => shapes.some(s => s.x && s.a > 0.45 * a * sq && inside(centroid(s.P), P));
    const miss = (t, what, why, r) => maybe.push(Object.assign({at: t.p || t.at, what, why, note: t.s || ""}, r && r.P ? {pts: r.P, sft: +r.a.toFixed(2)} : {}));
    /* 1. the notes (a stair's are read with its steps) */
    const inSlab = p => parts.some(P => inside(p, P)), sayStair = [];
    notes.forEach(t => { const what = openNote(t.s); if (!what) return; if (what === "Stair opening") { sayStair.push(t); return; } if (!inSlab(t.p)) return;
      const own = shapes.filter(s => inside(t.p, s.P) && !frame(s.P, t) && s.a <= maxO * sq).sort((a, b) => a.a - b.a), r = bay(t.p), good = r && !r.out && r.P && r.a <= maxO;
      if (what === "Lift shaft" && good && wallsRound(r)) return void (oneFace(r.P) ? put(r.P, what, "wall outside", true) : put(r.P, what, "walls"));   // (to its walls: the box drawn inside them is the lift's car)
      const f = own.length && !(own[0].bare && own[0].x) ? null : fine(t.p), q0 = own[0]; if (q0 && !(q0.bare && q0.x && f && !f.out && f.P && f.a < 1.35 * q0.a / sq && f.a > 0.9 * q0.a / sq)) return void put(q0.P, what, q0.x ? "crossed box" : "drawn box");
       if (f && !f.out && f.P && f.a <= maxO && !frame(f.P, t) && (!good || f.a < 0.98 * r.a)) return void put(f.P, what, "drawn box", !crossed(f.P, f.a) && f.oth < 0.15 * (f.sup + f.beam + f.oth));
      if (!good) return void miss(t, what, !r || r.out ? "no closed box or bay round this note" : "the bay round this note is over " + maxO + " Sft", r);
      if (frame(r.P, t)) return void miss(t, what, "only the note's own frame is closed round it");
      const by = shapes.filter(s => (s.x || s.duct) && s.a < 0.5 * r.a * sq && inside(centroid(s.P), r.P) && Math.min(...s.P.map((p, i) => segD(t.p, p[0], p[1], ...s.P[(i + 1) % s.P.length]))) < 4 * k); if (by.length && /Duct|Shaft|Opening/.test(what) && !wallsRound(r)) return;   // (a note beside the box it names)
      put(r.P, what, wallsRound(r) ? "walls" : crossed(r.P, r.a) ? "crossed bay" : "bay", !wallsRound(r) && !crossed(r.P, r.a)); });
    /* 2. stairs: the bay round the steps. Only UP written and only the first steps drawn: the flight starts on this slab */
    if (o.stairs !== false) { const G = new Map(), ud = notes.filter(t => UP_RX.test(t.s) || DN_RX.test(t.s)), took = new Set(), worded = !o.flat || ud.length + sayStair.length > 0;   // (a PDF whose lettering is plotted as lines: the steps are all there is to go by)
      FL.forEach(f => { if (!inSlab(f.at)) return; const cl2 = [f.P[0], f.P[1], f.P[2], f.P[3]], w = ud.concat(sayStair).filter(t => inside(t.p, cl2) || Math.min(...cl2.map((p, i) => segD(t.p, p[0], p[1], ...cl2[(i + 1) % 4]))) < 4 * k), r = well(f), gk = r && (r.well ? r : r.stamp) || f; if (!stairL.length && !w.length && worded) return; w.forEach(t => took.add(t));
        const g = G.get(gk) || {r, a: 0, w: new Set(), f: []}; g.a += f.a / sq; w.forEach(t => g.w.add(t)); g.f.push(f); G.set(gk, g); });
      G.forEach(g => { const r = g.r, w = [...g.w], dn = w.some(t => DN_RX.test(t.s)), say = w.some(t => sayStair.includes(t)), up = w.some(t => UP_RX.test(t.s)), good = r && !r.out && r.P && r.a <= maxO, at = {at: g.f[0].at, s: "UP"};
        if (!good) { const P = hull(g.f.flatMap(f => f.P)); if (dn || say) return void put(P, "Stair opening", "steps", true); return void miss(at, "Stair opening", "steps drawn, but no bay closes round them", {P, a: areaOf(P) / sq}); }
        const share = g.a / r.a; if (r.well && !w.length && g.a < 40) return void miss(at, "Stair opening", "too few steps to reach the next floor: the flight may only start on this slab", {P: r.P, a: r.a});   /* (a scan, no words: 16 steps of 10 1/2" by 3 ft are 42 Sft) */
        if (notes.some(t => /VOID|WELL/i.test(t.s) && openNote(t.s) && inside(t.p, r.P)) || dn || say || share >= (worded ? 0.45 : 0.3)) return void put(r.P, "Stair opening", "steps", !(dn || say) && share < 0.6);
        miss(at, "Stair opening", up ? "only UP is written and only the first steps are drawn: the flight starts on this slab" : "a few steps in a larger bay", {P: r.P, a: r.a}); });
      ud.concat(sayStair).filter(t => !took.has(t) && inSlab(t.p)).forEach(t => { if (opens.some(q => inside(t.p, q.P)) || maybe.some(m => D(m.at, t.p) < 8 * k)) return; const r = bay(t.p), say = sayStair.includes(t); if (!say && (stairL.length || FL.length)) return;   // (UP or DN away from every step: a ramp's, a level's)
        if (!r || r.out || !r.P || r.a > maxO || (!say && UP_RX.test(t.s))) return void miss(t, "Stair opening", !r || r.out ? "no closed bay round this note" : "no steps found in the bay round this note", r); put(r.P, "Stair opening", "bay", true); }); }
    /* 3. a shaft walled in: a bay closed by walls, small. Not a wall's or a column's own body: 20 Sft or more, 3 ft wide or more on average, nothing walled inside it */
    const whole = parts.reduce((a, P) => a + areaOf(P) / sq, 0), framed = ids.filter(i => kind[i] === K.beam).length >= 4 && (!o.flat || notes.filter(t => /[A-Z]{2}/.test(t.s)).length < 3 || notes.some(t => /\bBEAMS?\b|\b[A-Z]{0,3}B\s*-?\s*\d/.test(t.s)));   // (on a flat PDF a wall's two lines read as a beam's: its own lettering says whether it is a framing plan)
    if (o.shafts !== false && whole > 1000) for (let p = 0; p < R.N; p++) { if (R.bar[p] || R.vis[p]) continue; const r = R.flood(p); if (!r) continue; r.sft = r.n * pxSft; r.near = near; r.R = R; memo.set(r.stamp, r); if (r.sft < 20 || r.sft > (+o.maxShaft || 200) || !wallsRound(r)) continue;
      const P = shapeOf(r); if (!P) continue; r.P = P; r.a = areaOf(P) / sq; if (r.a > 1.25 * r.sft + 4 || 2 * r.a / (perOf(P) / k) < 2) continue; const word = notes.find(t => inside(t.p, P) && /[A-Z]{3,}/.test(t.s) && !openNote(t.s) && !UP_RX.test(t.s) && !DN_RX.test(t.s) && !MEMBER_RX.test(t.s) && !slabThk(t.s));   // (a room's name in it: a room)
      if (word || !framed) { if (!opens.some(q => D(centroid(q.pts), centroid(P)) < 2 * k)) miss({at: centroid(P), s: word ? word.s : ""}, "Lift / shaft", word ? "walled in, but its note names a room" : "a walled space on a plan with no beams: a room or a shaft", r); continue; }
      if (oneFace(P)) put(P, "Lift / shaft", "wall outside", true); else put(P, "Lift / shaft", "walls", !!o.flat); }
    /* a cross set across its bay, or running over the beams round it, is a two-way slab's span symbol: no opening */
    const askew = (P, z) => { const u = dirAt(centroid(P)), l = D(P[0], P[1]), v = [(P[1][0] - P[0][0]) / l, (P[1][1] - P[0][1]) / l]; if (u && Math.min(Math.abs(cross(u, v)), Math.abs(u[0] * v[0] + u[1] * v[1])) > 0.12) return true; return !!(z && !z.out && z.P && P.some(p => !inside(p, z.P) && Math.min(...z.P.map((a, i) => segD(p, a[0], a[1], ...z.P[(i + 1) % z.P.length]))) > 4 * inch)); };
    /* 4. the boxes on the duct layer, and boxes with an X or a void's fold on any other: not a column's own box */
    duct.concat(loose.filter(s => s.x || s.fold)).forEach(s => { const c = centroid(s.P), a = s.a / sq; if (!inSlab(c)) return; if (a > 1500 || (s.fold && a < 4)) { if (a > 1500) miss({at: c, s: ""}, "Opening", "a closed box this large on the duct layer", {P: s.P, a}); return; }
      if (!s.duct) { if (a < 0.4 || o.ducts === false) return; const q = R.pix(c), z = q >= 0 && !R.bar[q] ? bay(c) : null; if (!o.flat && z && !z.out && z.a && z.a < 1.6 * a && z.a < 20) return;   /* (a column's own box; on a flat PDF the columns were told apart above) */ if (s.bare && s.x) { if (a < 0.8) return; if (a > 12) { const z2 = z && !z.out && z.P ? z : null; if (askew(s.P, z2)) return; if (!z2 || a < 0.72 * z2.a) { miss({at: c, s: ""}, "Opening", "a cross with no box and no note", {P: s.P, a}); return; } return void put(z2.P, "Crossed bay", "crossed box", true); } } }
      if (s.open && askew(s.P, bay(c))) return;
      if (s.open) return void miss({at: c, s: ""}, "Opening", "a cross with no box and no note", {P: s.P, a});
      put(s.P, s.fold ? "Void" : s.duct ? "Duct" : "Crossed box", s.lone ? "lone cross" : s.x ? "crossed box" : "drawn box", !!s.lone || (!s.duct && !o.flat && !s.fold)); });
    const J = joinOpens(opens, parts, o.bool, sq);
    /* what looks like an opening and was not taken: said, not deducted */
    const mb = maybe.filter((m, i) => !J.some(q => inside(m.at, q.pts)) && !maybe.some((q, j) => j < i && D(q.at, m.at) < 2 * k));
    /* the slab's name and thickness: the title written under (or over) its plan, the thickness note nearest it */
    const dB = p => Math.hypot(Math.max(B0[0] - p[0], 0, p[0] - B0[2]), Math.max(B0[1] - p[1], 0, p[1] - B0[3]));
    const tit = T.filter(t => /\b(SLAB|FLOOR\s+PLAN|FRAMING)\b/i.test(t.s) && t.s.length > 8 && !slabThk(t.s)).map(t => ({t, d: dB(t.p)})).filter(z => z.d < 40 * k).sort((a, b) => a.d - b.d)[0], title = tit ? tit.t.s : "";
    const th = T.filter(t => slabThk(t.s)).map(t => ({t, v: slabThk(t.s), d: dB(t.p)})).filter(z => z.d < 60 * k).sort((a, b) => a.d - b.d);
    if (!title && !o.rebar && slabs.some(s => Math.abs(s.whole - whole) <= 0.003 * whole)) { skipped.push("a repeat of a slab already traced, with no title of its own (" + Math.round(whole) + " Sft — a reinforcement or key plan of the same floor)"); return; }
    /* marks in the bays (S1, S2 …) whose thickness the sheet gives, and a thickness note in a bay: the commonest is the slab's, each other bay a panel of its own */
    const pan = [], seenP = new Set(); notes.forEach(t => { if (!inSlab(t.p) || opens.some(q => inside(t.p, q.P))) return; const m = MARK_RX.exec(t.s), v = m ? marks.get(markOf(m[1])) : slabThk(t.s) || (/THI?C?K/i.test(t.s) ? sane(inches(LONE_RX.exec(inchText(t.s)), 1)) : 0); if (!v) return; const r = bay(t.p); if (!r || r.out || !r.P || seenP.has(r)) return; seenP.add(r); pan.push({pts: r.P, sft: r.a, t: v / 12, mark: m ? markOf(m[1]) : ""}); });
    const by = new Map(); pan.forEach(q => by.set(q.t, (by.get(q.t) || 0) + q.sft)); const out0 = th.find(z => !inSlab(z.t.p)), main = out0 ? out0.v / 12 : by.size ? [...by.entries()].sort((a, b) => b[1] - a[1])[0][0] : th.length ? th[0].v / 12 : 0;
    parts.forEach((P, i) => { const mine = p => inside(p, P); slabs.push({pts: P, sft: areaOf(P) / sq, whole, title, t: main, part: parts.length > 1 ? i + 1 : 0, box: boxOf(P), opens: J.filter(q => mine(centroid(q.pts)) || (q.pts.some(mine) && !parts.some(Q => Q !== P && inside(centroid(q.pts), Q)))), panels: main ? pan.filter(q => Math.abs(q.t - main) > 0.01 && mine(centroid(q.pts))) : [], edges: edges.filter(e => mine(e.pts.length ? centroid(e.pts) : e.at)), maybe: mb.filter(m => mine(m.at) || (i === 0 && !parts.some(Q => inside(m.at, Q))))}); });
  }
}
/* openings that overlap are joined, one inside another taken once, and what lies past the slab's edge is cut off (bool: polyBool) */
export function joinOpens(L, parts, bool, sq){
  const S = L.slice().sort((a, b) => b.sft - a.sft), out = [], ar = R => R.reduce((a, Q) => a + areaS(Q), 0), hit = (a, b) => !(a[0] >= b[2] || b[0] >= a[2] || a[1] >= b[3] || b[1] >= a[3]);
  S.forEach(q => { let P = q.pts, what = [q.what], check = q.check, how = q.how;
    if (bool) for (let i = 0; i < out.length; i++) { const b = out[i]; if (!hit(boxOf(P), boxOf(b.pts))) continue; const X = ar(bool(P, b.pts, "inter")) / sq, a = areaOf(P) / sq; if (X < Math.max(0.05, 0.01 * a)) continue;
      if (X >= 0.97 * a) return; const U = bool(P, b.pts, "union").filter(Q => areaS(Q) > 0); if (U.length !== 1) continue; P = U[0]; what = b.what.split(" + ").concat(what); check = check || b.check; how = b.how; out.splice(i, 1); i = -1; }
    else if (out.some(b => inside(centroid(P), b.pts))) return;
    if (bool && parts.length && !parts.some(Q => within(P, Q))) { const a = areaOf(P), C = parts.map(Q => bool(P, Q, "inter").filter(Z => areaS(Z) > 0.02 * sq)).flat(), c = C.reduce((s, Q) => s + areaOf(Q), 0); if (!C.length) return; if (c < 0.995 * a) { C.forEach(Q => out.push({pts: Q, sft: areaOf(Q) / sq, what: [...new Set(what)].join(" + "), how, check})); return; } }
    out.push({pts: P, sft: areaOf(P) / sq, what: [...new Set(what)].join(" + "), how, check}); });
  return out;
}
const within = (P, Q) => P.every(p => inside(p, Q)) && !P.some((a, i) => { const b = P[(i + 1) % P.length], x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]); return Q.some((c, j) => { const d = Q[(j + 1) % Q.length]; return Math.max(c[0], d[0]) >= x0 && Math.min(c[0], d[0]) <= x1 && Math.max(c[1], d[1]) >= y0 && Math.min(c[1], d[1]) <= y1 && meet([...a, ...b], [...c, ...d]); }); });   // (wholly inside: no side of it crosses one of the slab's)
const areaS = P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
/* a slab's name from its plan's title: FIRST FLOOR SLAB, ROOF SLAB … */
export function slabName(s){ const m = /\(([^)]*SLAB[^)]*)\)/i.exec(s.title || "") || /((?:[A-Z0-9&.]+\s+){0,4}(?:FLOOR\s+)?SLAB)/i.exec(s.title || ""); return m ? m[1].trim().replace(/\b\w/g, c => c.toUpperCase()).replace(/\B\w/g, c => c.toLowerCase()) : "Slab"; }
