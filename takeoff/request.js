/* What a person asks for, read into figures and names — pure functions, no drawing, no page: tested in plain Node by
   tools/test_takeoff_request.js.

   Levels: the floors a typical floor stands for, written as people write them — "5-12 except 9", "Levels 05 to 12 except Level 09",
   "3rd to 10th", "ground to 4th", "2, 3, 5", "05 se 12 tak, 09 chhor kar". A level is a whole number: ground 0, 1st floor 1, basement 1 is -1. */

const ORD = ["zero", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"];
export const LEVEL_MAX = 200;
/* a level's words turned into its number, the rest left as it is: "Level 05" -> "5", "3rd floor" -> "3", "ground" -> "0", "basement 2" -> "-2" */
function levelWords(s){
  return (" " + String(s == null ? "" : s).toLowerCase() + " ").replace(/[–—−~]/g, "-").replace(/[_"“”'’]/g, " ")
    .replace(new RegExp("\\b(" + ORD.slice(1).join("|") + ")\\b", "g"), (_, w) => " " + ORD.indexOf(w) + " ")
    .replace(/\b(?:basement|b)\s*-?\s*(\d{1,2})\b/g, " ~$1 ").replace(/\bbasement\b/g, " ~1 ").replace(/\b(?:ground|gf|g\.f\.?)\b/g, " 0 ")
    .replace(/\b(pehl|pahl|doosr|dusr|teesr|tisr|chauth|choth|paanchv|panchv|chhat|saatv|aathv)(?:i|a|ee|een|in|e)\b/g, (_, w) => " " + ORDU[w] + " ")
    .replace(/\b(\d{1,3})\s*(?:st|nd|rd|th|vi|wi|vin|win)\b/g, " $1 ")
    .replace(/\b(?:typical|levels?|lvls?|floors?|flrs?|fl|storeys?|stor(?:y|ies)|manzil(?:ein|en|on)?|plans?|no|nos|the|on|for|of)\b\.?/g, " ")
    .replace(/\bl\s*-?\s*(\d{1,3})\b/g, " $1 ").replace(/\s+/g, " ").trim();
}
const EXC = /\b(?:except(?:ing)?(?:\s+for)?|excluding|excludes?|without|but\s+not|other\s+than|apart\s+from|leaving\s+out|leave\s+out|minus|less|not|siwa(?:ye|e|y))\b/;
const EXC_AFTER = /\b(?:is|are)?\s*(?:separate(?:ly)?|drawn\s+(?:apart|separately|on\s+its\s+own)|different|alag)\b(?:\s*(?:hai|he|hain))?|\b(?:chh?or|chh?od)\s*(?:kar|ke|k|do|dein|den)?\b|\b(?:nahi|nahin|mat)\b|\bke\s+(?:ilawa|alawa|siwa|baghair|bagair|bina)\b/;
/* -> {levels: [whole numbers, in order], why: what could not be read ("" when all of it was)} */
function readList(s){
  const out = new Set(); let t = " " + s + " ", why = "";
  const n = v => { const m = /^(~?)(\d{1,3})$/.exec(v.trim()); return m ? (m[1] ? -1 : 1) * +m[2] : NaN; };
  t = t.replace(/(~?\d{1,3})\s*(?:-|to|till|until|thru|through|upto|up\s+to|se|say)\s*(~?\d{1,3})(?:\s*(?:tak|tk))?/g, (_, a, b) => { const x = n(a), y = n(b); if (y < x) why = why || `${a.replace("~", "-")} to ${b.replace("~", "-")} runs backwards`; else if (y - x > LEVEL_MAX) why = why || "more than " + LEVEL_MAX + " floors"; else for (let i = x; i <= y; i++) out.add(i); return " , "; });
  t = t.replace(/~?\d{1,3}(?!\d)/g, v => { out.add(n(v)); return " , "; });
  const rest = t.replace(/\b(?:and|aur|or|tak|ko|ki|ka|ke|par|pe|bhi|also|only|sirf|se|to)\b/g, " ").replace(/[\s,;&+().:/]+/g, " ").trim();
  if (/\b(?:roof|top|terrace|mumty|penthouse)\b/.test(rest)) why = why || "“to roof” does not say how many floors: write the last level's number"; else if (rest) why = why || "“" + rest + "” is not a level";
  return {levels: [...out].sort((a, b) => a - b), why};
}
export function parseLevels(text){   // -> {levels, except, why}: except has been taken out of levels already
  const s = levelWords(text); let A = s, X = "";
  let said = false; const m = EXC.exec(s); if (m) { said = true; A = s.slice(0, m.index); X = s.slice(m.index + m[0].length); }
  else { const q = EXC_AFTER.exec(s); if (q) { said = true; const cut = Math.max(s.lastIndexOf(",", q.index), (/^.*\btak\b/.exec(s.slice(0, q.index)) || [""])[0].length - 1); if (cut >= 0) { A = s.slice(0, cut + 1); X = s.slice(cut + 1, q.index); } } }
  const a = readList(A), x = readList(X.replace(EXC_AFTER, " ")), ex = new Set(x.levels);
  return {levels: a.levels.filter(v => !ex.has(v)), except: x.levels, why: a.why || (X ? x.why : "") || (said && !x.levels.length ? "which level is left out is not clear" : "") || (a.levels.length ? "" : "no level is written")};
}
export const levelSay = v => v === 0 ? "G" : v < 0 ? "B" + -v : String(v);
export function sayLevels(L){   // [5,6,7,8,10,11,12] -> "5–8, 10–12"
  const s = [...new Set(L)].sort((a, b) => a - b), out = []; for (let i = 0; i < s.length;) { let j = i; while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++; out.push(j - i > 1 ? levelSay(s[i]) + "–" + levelSay(s[j]) : j > i ? levelSay(s[i]) + ", " + levelSay(s[j]) : levelSay(s[i])); i = j + 1; } return out.join(", ");
}
/* the levels a floor's own name stands for: "Level 09" -> [9], "Typical 5th to 12th" -> 5 … 12, "Ground floor" -> [0]; [] when its name says none
   (a roof, a mezzanine, "Plan 1"): only what is certainly a level */
export function levelsOfName(name){
  const s = String(name || ""); if (/\b(?:mezz\w*|podium|roof|terrace|upper\s+ground|lower\s+ground|plan\s+\d|part|zone|block|unit|type)\b/i.test(s) || !/\b(?:levels?|floors?|flr|storeys?|ground|basement|gf|l\s*-?\s*\d+)\b|\d\s*(?:st|nd|rd|th)\b/i.test(s)) return [];
  const r = parseLevels(s); return r.why && !r.levels.length ? [] : r.levels;
}

/* ------------------------------------------------------------------ a request, in English or Roman Urdu
   readRequest(text, ctx) -> {steps: [{action, items, include, exclude, marks, deduct, keep, show, list, t_in, slab_in, h_ft, scope, floor, levels, except,
   kind, separate, job, ask, say}], text}: what to do, with what, where, what is left out. ask: the one thing that is not clear — a word that would
   change the answer and has no place ("fire rated", "laal rang"), or a figure that is missing — then nothing is run. ctx: {marks, rooms, conds}: names
   on the drawing, never asked about. A request the app has other words for (export, go to A-101 …) comes back as {action: "other"}.

   How: the words are looked up (longest phrase first), "leave out" and "deduct" take the names beside them — before them in Urdu (bath chhor kar),
   after them in English (except the bath) — and what is left says which trade it is. */
const W = (k, v, rx) => ({k, v, rx: new RegExp("^(?:" + rx + ")(?![a-z0-9])", "i")});
const LEX = [
  // left out: names after it / names before it
  W("out>", "", "no(?= +(?!of\\b|need|deduct|minus|[0-9])[a-z])|except(?:ing)?(?: for)?|excluding|exclude|without|but(?: not)?|other than|apart from|leaving out|leave out|take out|drop|skip(?:ping)?|ignore|siwa(?:ye|e|y)|do not (?:take|measure|count|include)|don'?t (?:take|measure|count|include)|baghair"),
  W("<out", "", "ch+h?or+ ?(?:kar|ke|kr|k|do|dein|den|dena)?|chod ?(?:kar|ke|kr|do)|ke (?:ilawa|alawa|ilava|siwa|siwaye|baghair|bagair|bina)|(?:ko )?mat (?:lena|lo|gino|ginna|napo|karo|karna|shamil karo)|(?:ko )?shamil (?:na|mat) kar(?:o|na)|na (?:lo|lena|gino|napo)|hata(?:o| do| dena| kar| ke| dein|ein)|nikal do bahar|remove(?:d)?|taken out|left out|excluded|out"),
  // deducted / not deducted
  W("ded-", "", "(?:do not|don'?t|not|no) (?:deduct(?:ed|ion)?s?|minus|subtract)|deduct(?:ed|ion)? (?:na|mat|nahi|nahin) kar(?:o|na|ein|en)?|minus (?:na|mat) kar(?:o|na)?|na kaato|mat kaato"),
  W("ded", "", "(?:deduct(?:ed|ion|ions)?|minus|subtract|less|kaat|kat|kam)(?: (?:kar(?:o|ke|na|ein|en|do)?(?: (?:ke|do|dein|kar))?|do|dein|ke))?|deducting|kaato|kato"),
  // actions
  W("verb", "apply", "apply(?: kar(?:o|do|na)?)?|laga(?:o|do| do|na| dein)|lago?o"), W("verb", "undo", "undo|(?:take|roll) back|revert|wapas(?: (?:lo|karo|le lo|kar do))?"),
  W("verb", "count", "counts?|counting|gin(?:o|na|ti|o na)?(?: kar(?:o|do|na))?|ginti|gin (?:do|kar)|tally"), W("verb", "check", "check(?: kar(?:o|do|na|ein))?|audit|verify|review|jaanch(?:o| karo)?|janch(?:o| karo)?|tasdeeq(?: karo)?|mistakes?|errors?|ghalti(?:yan|an)?|galti(?:yan|an)?"),
  W("verb", "clean", "clean(?: up)?|saaf(?: (?:karo|kar do|kardo))?|saf (?:karo|kar do)"), W("verb", "trace", "traces?|tracing"), W("list", "", "list|likh(?:o| do)?|fehrist"),
  W("verb", "measure", "measure(?:ments?)?(?: kar(?:o|do|na|ein))?|nikal(?:o|na|ein|en|iye| do| kar do| kar| lo| dein)?|nap(?:o|na|ein|en| lo| do)|naap(?:o|na|ein| lo| do)?|calculate|find|get|give me|draw|mark|take ?-?off|chahiye|chahie|bana(?:o| do|ein)|batao|bata do|show|dikha(?:o| do|ein)|do|karo|kar do|kardo|karein|run|work out|hisab(?: karo)?"),
  W("ask", "", "how (?:many|much)|kitn[eai](?: (?:hain|hai|hen|he))?|total|sum of|sum|kul|what(?:'s| is)(?: the)?"),
  // what
  W("item", "steel", "steel|sariya|rebars?|reinforcement"), W("item", "rcc", "(?:r\\.?c\\.?c\\.?|shear|lift|core|retaining|concrete) walls?|r\\.?c\\.?c\\.?"), W("item", "lintels", "lint[ea]ls?|lintles?"),
  W("item", "beams", "beams?|biim?s?"), W("item", "columns", "columns?|col(?:um|oum)ns?|pillars?|sutoon"), W("item", "slab", "slabs?|chh?at"),
  W("item", "block", "block ?(?:masonry|work)?|blocks|masonry blocks?"), W("item", "brick", "brick ?(?:masonry|work)?|bricks|eent(?:on|ein|en)?|int(?:on|ein|en)?"), W("item", "masonry", "masonry|chunai|chinai|chunayi"), W("item", "walls", "walls?|deewar(?:on|ein|en|e)?|diwar(?:on|ein|en|e)?|partitions?"),
  W("item", "doors", "doors?|darwaz(?:a|e|on|ey)|darvaz(?:a|e|on)"), W("item", "windows", "windows?|kh?ir?[dr]?ki(?:y?an|y?on|yaan)?|khid?rki(?:y?an|y?on|yaan)?|khidki(?:y?an|y?on)?"), W("item", "vents", "vent(?:ilator)?s?|roshandan(?:on)?"), W("item", "openings", "openings?|khula[iy]?"),
  W("item", "plaster", "plaster(?:ing)?|palaster|plastar"), W("item", "paint", "paint(?:ing)?|rang ?(?:-| )?(?:o|roghan)[- ]?(?:roghan)?"), W("item", "skirting", "skirting|skarting"), W("item", "ceiling", "ceilings?|false ceilings?"), W("item", "finishes", "finish(?:es|ing)?"), W("item", "tiles", "tiles?|tiling"),
  W("name", "room", "room(?= *0*\\d{1,2}(?![\\d.\"']))"), W("item", "rooms", "(?:floor )?rooms?|kam(?:ra|re|ron|rey|raa)|kamr(?:a|e|on)|apartments?|spaces?"), W("item", "ducts", "ducts?|shafts?"), W("item", "stairs", "stairs?|stair ?cases?|seerh?i(?:y?an|y?on|yaan)?|zeen[ae]"), W("item", "tags", "tags?"), W("item", "doors", "d(?= *(?:tags?|marks?|and |aur |,|&))"), W("item", "windows", "w(?= *(?:tags?|marks?|and |aur |,|&))"), W("item", "vents", "v(?= *(?:tags?|marks?|and |aur |,|&))"),
  W("item", "takeoff", "(?:full |complete |whole |auto(?:matic)? )?take ?-?off|everything|sab kuch|sub kuch|poora kaam|pura kaam"),
  // figures' names
  W("prop", "area", "area|areas|raqba|sq ?ft|sft"), W("prop", "clear", "clear (?:length|span|size)s?|clear|saaf lambai"), W("prop", "centre", "(?:centre|center|c/?l)[ -]?(?:to[ -](?:centre|center)|lines?)|cent(?:re|er)"), W("prop", "length", "lengths?|lambai(?:yan)?|spans?|running (?:feet|foot|ft|length)|rft"),
  W("prop", "concrete", "concrete|volume|cft"), W("prop", "net", "net|gross|khalis"), W("prop", "height", "(?:floor[- ]to[- ]floor|floor|room|wall|ceiling)? ?(?:heights?|high|unchai|oonchai|uunchai)|floor[- ]to[- ]floor"), W("prop", "thick", "thick(?:ness)?|motai|mota|moti"), W("prop", "below", "below|under|beneath|neeche|niche"), W("prop", "over", "over|above|upar|oopar"),
  W("prop", "shuttering", "shuttering|form ?work"),
  // where
  W("scope", "all", "(?:in |of |on |for )?(?:the |this )?(?:whole|entire|complete|poor[aei]|pur[aei]) (?:project|building|job|set)|(?:every|all|each|har|tamam|saa?r[ei]|sab) (?:the )?(?:floors?|levels?|manzil(?:on|ein|en)?|stor(?:e?ys|ies)|drawings?|pdfs?)|in the project|project(?: (?:mein|me|wide))?"),
  W("scope", "pdf", "(?:on |in |of |for )?(?:every|all|each|har|tamam|saa?r[ei]|sab) (?:the )?(?:pages?|sheets?)|(?:whole|entire) pdf"),
  W("scope", "page", "(?:on |in |of |for )?(?:this|is|yeh|ye|current|the current|isi) (?:page|sheet|floor|plan|drawing|manzil|level|view)|(?:on |in )?the (?:page|sheet)|yahan|here"),
  W("whole", "", "(?:the )?(?:whole|entire|full|complete|poor[aei]|pur[aei]) (?:floor|plan|page|drawing|sheet|manzil)|everything"),
  W("sep", "", "separate(?:ly)?|alag alag|alag|apart|individually|by type|by kind|one by one"), W("only", "", "only|just|sirf|srf"), W("sort", "hollow", "hollow|khokhl[ae]i?"), W("sort", "solid", "solid|thos"), W("inv", "", "inverse|reverse"),
  // names of rooms
  ...["master bed(?: ?rooms?)?", "bed ?rooms?|beds", "kitchens?|bawarchi ?khana|kichan", "wash ?rooms?", "bath ?rooms?|baths?|ghusal ?khana|gusal ?khana", "toilets?|w\\.?c\\.?s?|latrines?", "lounges?|tv lounge|launge", "living(?: ?rooms?)?", "drawing ?rooms?|baithak", "dining(?: ?rooms?)?", "stores?(?: ?rooms?)?", "lobb(?:y|ies)", "corridors?", "passages?", "balcon(?:y|ies)", "terraces?", "verandah?s?|baramda", "powder(?: ?rooms?)?", "dress(?:ing)?(?: ?rooms?)?", "study(?: ?rooms?)?", "servant(?: ?(?:quarters?|rooms?))?", "maid'?s?(?: ?rooms?)?", "laundry", "offices?", "shops?", "halls?", "garages?|porch(?:es)?|car porch", "lifts?|elevators?", "foyers?|entrance", "pantr(?:y|ies)", "guest(?: ?rooms?)?", "mumty|mumti", "prayer(?: ?rooms?)?|namaz(?: room)?"].map((rx, i) => W("name", ["master bed", "bedroom", "kitchen", "washroom", "bath", "toilet", "lounge", "living", "drawing room", "dining", "store", "lobby", "corridor", "passage", "balcony", "terrace", "verandah", "powder", "dress", "study", "servant", "maid", "laundry", "office", "shop", "hall", "porch", "lift", "foyer", "pantry", "guest", "mumty", "prayer"][i], rx)),
  // other work the app has words of its own for: left to it
  W("other", "", "export|import|save|download|print|plot|ocr|read|sheet (?:info|names?|numbers?)|title ?blocks?|go to|goto|open|select|tick|workspace|focus|full ?-?screen|mini ?map|report|schedules?|csv|excel|xlsx|bill|boq|compare|duplicat\\w*|overlap\\w*|incomplete|unclosed|quality|help|internal|inner|faces?|recalculate|re-?measure|apartment \\d+|unit \\d+|flat \\d+|scale|calibrate|swings?|layers?|blocks? quantit\\w*|details?|zoom|legend|labels?|remember|always|never|how do i|kaise"),
  W("join", "", "and|aur|or|ya|&|\\+|plus|with|bhi"), W("then", "", "(?:and )?then|phir|us ?ke baad|uske bad|also|after that|next"),
  W("fill", "", "confirmed|certain|make|create|properly|correctly|the|a|an|of|on|in|for|to|at|by|per|from|is|are|be|it|its|this|that|these|those|there|my|me|i|we|our|us|you|your|please|plz|pls|kindly|can|could|would|will|want|need|now|here|as|all|every|each|any|some|same|kya|ka|ke|ki|ko|k|se|mein|me|main|mai|par|pe|tak|hai|hain|he|hen|ho|hon|he?|ye|yeh|wo|woh|jo|jis|is|us|un|in|ek|do|give|sab|sub|saa?r[aeiy]+|tamam|baqi|baaki|baki|har|kar|kr|ke liye|liye|wal[aei]|mujhe|mujhay|mera|mer[ei]|apn[aei]|bhai|sir|jee|ji|zara|abhi|jaldi|please|theek|ok|okay|hi|salam|before|jab|then|when|last|aakhri|akhri|kaam|kam|agent|ai|run|work|job|drawing|page|sheet|floor|plan|pdf|size|sizes|item|items|marks?|opening|number|numbers|nos?|quantit(?:y|ies)|qty|figure|side by|both|dono|along|given|having|have|has|up to|upto|which|so|if|khud|lekin|magar|lo|dono|dena|lena|not (?:needed|required|necessary)|(?:ki )?zaroorat (?:nahi|nahin)|not")
];
const QUOTE = s => String(s == null ? "" : s).replace(/[“”″]/g, '"').replace(/[‘’′]/g, "'").replace(/[–—−]/g, "-").replace(/½/g, ".5").replace(/¼/g, ".25").replace(/¾/g, ".75").replace(/(\d)\s+\.(\d)/g, "$1.$2").replace(/(?:(\d+)[\s-]+)?\b([1357])\/(2|4|8|16)(?=\s*(?:"|''|in|thick|$|\s))/g, (m, a, b, d) => String((+a || 0) + b / d)).replace(/\s+/g, " ").trim();
const ORDU = {pehl: 1, pahl: 1, doosr: 2, dusr: 2, teesr: 3, tisr: 3, chauth: 4, choth: 4, paanchv: 5, panchv: 5, chhat: 6, saatv: 7, aathv: 8};
const ORDU_RX = /\b(?:pehl|pahl|doosr|dusr|teesr|tisr|chauth|choth|paanchv|panchv|saatv|aathv)(?:i|a|ee|een|in|e)\b/i;
const TH = n => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const MARK_RX = /^(?:sd|fd|rs|kw|bw|dr|wn|sw|rw|cw|tb|gb|hb|rb|fb|pb|[dwvbcsl])\s?-?\s?\d{1,3}[a-z]?'?(?![a-z0-9.])/i;
const markOf = s => s.toUpperCase().replace(/[\s-]/g, "");
function tokens(text, ctx){
  let s = QUOTE(text), out = [], i = 0; const lo = s.toLowerCase(), known = (ctx && ctx.names || []).map(n => String(n).toLowerCase()).filter(n => n.length > 2).sort((a, b) => b.length - a.length);
  while (i < s.length) {
    const r = lo.slice(i); let m;
    if ((m = /^\s+/.exec(r))) { i += m[0].length; continue; }
    const put = (k, v, n, x) => { out.push(Object.assign({k, v, s: s.slice(i, i + n).trim()}, x || {})); i += n; };
    if ((m = /^[,;.:?!()\[\]"']+/.exec(r))) { put(/;/.test(m[0]) ? "then" : /[,.]/.test(m[0]) ? "comma" : "fill", "", m[0].length); continue; }
    // marks, and runs of them: B1 to B8, D1-D4
    if ((m = /^([a-z]{1,3})\s?-?(\d{1,3})\s*(?:to|se|-|till|through)\s*(?:([a-z]{1,3})\s?-?)?(\d{1,3})(?:\s*tak)?(?![a-z0-9."'])/.exec(r)) && MARK_RX.test(m[1] + m[2]) && (!m[3] || m[3] === m[1]) && +m[4] > +m[2] && +m[4] - +m[2] < 200 && !(m[1] === "l" && !m[3])) { put("mark", Array.from({length: +m[4] - +m[2] + 1}, (_, j) => (m[1] + (+m[2] + j)).toUpperCase()), m[0].length); continue; }
    if ((m = MARK_RX.exec(r))) { put("mark", [markOf(m[0].trim())], m[0].length); continue; }
    // a floor by its number or name
    if ((m = /^(?:level|lvl|floor)\s*-?\s*0*(\d{1,3})(?![\d.]*\s*(?:"|'|ft|feet|foot|inch))/.exec(r))) { put("level", +m[1], m[0].length, {name: "Level " + s.slice(i, i + m[0].length).replace(/^\D+/, "")}); continue; }
    if ((m = /^(\d{1,3})\s*(?:st|nd|rd|th|vi|wi)\s*(?:floors?|manzil|level|storey|story)?/.exec(r))) { put("level", +m[1], m[0].length, {name: TH(+m[1]) + " floor"}); continue; }
    if ((m = /^(g\.?f\.?|ground|basement|mezzanine|roof|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s*(?:floor|plan|manzil|level)/.exec(r) || /^(gf|g\.f\.?)(?![a-z0-9])/.exec(r))) { if (/^g\.?f/.test(m[1])) m[1] = "ground"; const n = ORD.indexOf(m[1]); put("level", n > 0 ? n : m[1] === "ground" ? 0 : m[1] === "basement" ? -1 : null, m[0].length, {name: n > 0 ? TH(n) + " floor" : m[1][0].toUpperCase() + m[1].slice(1) + (m[1] === "roof" ? "" : " floor")}); continue; }
    if ((m = /^(pehl|pahl|doosr|dusr|teesr|tisr|chauth|choth|paanchv|panchv|saatv|aathv)(?:i|a|ee|een|in|e)\s*(?:manzil|floor)/.exec(r))) { put("level", ORDU[m[1]], m[0].length, {name: TH(ORDU[m[1]]) + " floor"}); continue; }
    // figures with their unit
    if ((m = /^(\d+(?:\.\d+)?)\s*'\s*-?\s*(\d+(?:\.\d+)?)\s*(?:"|in(?:ch(?:es)?)?)?(?![a-z0-9])/.exec(r))) { put("ft", +m[1] + +m[2] / 12, m[0].length); continue; }
    if ((m = /^(\d+(?:\.\d+)?|\.\d+)\s*-?\s*(?:"|''|in(?:ch(?:es|s)?|ches)?\.?(?![a-z]))/.exec(r))) { put("in", +m[1], m[0].length); continue; }
    if ((m = /^(\d+(?:\.\d+)?|\.\d+)\s*-?\s*(?:'|(?:ft|feet|foot|fit|fut|fuut)\.?(?![a-z]))/.exec(r))) { put("ft", +m[1], m[0].length); continue; }
    if ((m = /^(\d+(?:\.\d+)?|\.\d+)(?![a-z0-9])/.exec(r))) { const N = out.filter(t => t.k !== "fill").slice(-2); if (N.length === 2 && N[1].k === "join" && N[0].base && /^\d{1,2}$/.test(m[1])) { put("name", N[0].base + " " + +m[1], m[0].length, {base: N[0].base}); continue; } put("num", +m[1], m[0].length); continue; }   // ("bedroom 1 aur 2")
    let best = null; for (const L of LEX) { const q = L.rx.exec(r); if (q && (!best || q[0].length > best.n)) best = {n: q[0].length, L}; }
    if (!best || best.L.k === "fill") { const kn = known.find(n => r.startsWith(n) && !/[a-z0-9]/.test(r[n.length] || " ")); if (kn && (!best || kn.length > best.n)) { put("name", kn, kn.length, {onDrawing: true}); continue; } }
    if (best) { put(best.L.k, best.L.v, best.n); const N = out[out.length - 1]; if (N.k === "name" && (m = /^\s*(?:no\.?\s*)?0*(\d{1,2})(?![\d.]*\s*(?:"|'|ft|feet|foot|inch|in\b|x\b))(?![a-z0-9.])/.exec(lo.slice(i)))) { N.base = N.v; N.v += " " + m[1]; i += m[0].length; } continue; }
    m = /^[^\s,;.?!()]+/.exec(r) || [r[0]]; put("?", m[0], m[0].length);
  }
  return out;
}
const TRADE = {beams: "beams", columns: "columns", rcc: "columns", slab: "slab", block: "masonry", brick: "masonry", masonry: "masonry", walls: "masonry", plaster: "finishes", paint: "finishes", skirting: "finishes", ceiling: "finishes", finishes: "finishes", tiles: "finishes", doors: "count", windows: "count", vents: "count", tags: "count", openings: "count", rooms: "rooms", lintels: "lintels", ducts: "slab", stairs: "slab", steel: "steel"};
const uniq = L => [...new Set(L)];
/* the names a "leave out" / "deduct" word takes: after it, else before it (Urdu) */
const isN = t => t && !t.used && (t.k === "name" || t.k === "mark" || t.k === "item" || t.k === "level" || t.k === "?");
const CLS = t => t.k === "name" ? "room" : t.k === "mark" ? "opening" : t.k === "item" ? ({doors: "opening", windows: "opening", vents: "opening", openings: "opening", tags: "opening", ducts: "void", stairs: "void", rooms: "room"})[t.v] || TRADE[t.v] : t.k;
const goes = (a, b) => a === b || (["beams", "columns"].includes(a) && ["beams", "columns"].includes(b)) || a === "?" || b === "?" || (a === "void" && ["room", "opening"].includes(b)) || (b === "void" && ["room", "opening"].includes(a));   // may two names stand in one list
function takeNames(T, i, dir){
  const got = []; let j = i + dir, gap = false;
  for (; j >= 0 && j < T.length; j += dir) { const t = T[j]; if (t.used) break; if (isN(t)) { const a = CLS(t), b = got.length && CLS(got[got.length - 1]); if (got.length && !goes(a, b)) break; if (dir < 0 && got.length && !gap && t.k === "item" && got[got.length - 1].k !== "item" && b !== "?") break; got.push(t); t.gap = gap; gap = false; continue; }   // (over a comma or an "and" only to a name of the same kind: "…masonry, openings minus kar ke" takes the openings)
    if (t.k === "fill" || (t.k === "prop" && !got.length)) continue; if ((t.k === "join" || t.k === "comma") && !gap && got.length) { gap = true; continue; } break; }
  const L = dir < 0 ? got.reverse() : got;   // "D1 doors", "the stairs opening": one thing said twice, the exact name kept
  L.forEach((t, x) => { const n = L[x + 1], tight = n && T.indexOf(n) - T.indexOf(t) >= 1 && !T.slice(T.indexOf(t) + 1, T.indexOf(n)).some(q => q.k === "join" || q.k === "comma"); if (tight && (CLS(t) === "opening" || ["ducts", "stairs"].includes(t.v)) && n.k === "item" && (t.k === "mark" ? ["doors", "windows", "vents", "openings"] : ["openings"]).includes(n.v) && !(t.k === "item" && t.v === "openings")) n.twin = true; });
  return L;
}
export function readRequest(text, ctx){
  ctx = ctx || {}; const raw = QUOTE(text), res = {text: raw, steps: []}; if (!raw) return res;
  /* a typical floor: "apply X to …", "X ko … lagao", "typical floor 5 se 12 tak" */
  const ty = readTypical(raw); if (ty) { res.steps = [ty]; return res; }
  const T = tokens(raw, ctx); res.tokens = T;
  /* one request after another: "then", ";", and a new trade with a verb of its own */
  const parts = [[]]; T.forEach(t => { if (t.k === "then") { if (parts[parts.length - 1].length) parts.push([]); } else parts[parts.length - 1].push(t); });
  { const i = T.findIndex((t, x) => t.k === "verb" && t.v === "measure" && /^nikal ?(?:do|dein|lo|kar)?$/i.test(t.s) && x > 0 && T[x - 1].k === "item" && ["columns", "beams"].includes(T[x - 1].v)), w = i > 0 && T.slice(0, i - 1).findIndex(t => t.k === "item" && TRADE[t.v] === "masonry");
    if (i > 0 && w >= 0) { const S0 = readPart(T.slice(0, i - 1).map(free), raw, ctx)[0]; if (S0 && ["masonry", "walls"].includes(S0.action)) { S0.action = "masonry"; S0.ask = T[i - 1].s + " " + T[i].s; S0.why = "both"; S0.what = T[i - 1].v; res.steps = [S0]; return res; } } }
  parts.filter(p => p.some(t => !["fill", "comma", "join"].includes(t.k))).forEach(p => readPart(p, raw, ctx).forEach(r => { r.n = res.steps.length; res.steps.push(r); }));
  return res;
}
function readTypical(s){
  const lo = s.toLowerCase(), lvlNo = String.raw`(?:levels?|floors?|lvl|l|manzil)\s*-?\s*\d|\d+\s*(?:st|nd|rd|th)|\d+\s*(?:se|to|-)\s*\d|\d+\s*(?:,|and|aur)\s*\d`, has = {test: x => new RegExp(lvlNo, "i").test(x) || ORDU_RX.test(x) || /\b(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|ground)\b/i.test(x)}; let m;
  const mk = (floor, rest) => { const p = parseLevels(rest); return p.levels.length ? {action: "typical", floor: floor ? floor.trim().replace(/^(?:the|my)\s+/i, "") : "", levels: p.levels, except: p.except, ask: p.why ? "levels" : "", why: p.why, items: [], scope: "all", text: rest} : null; };
  if (/\b(?:pages?|sheets?)\b/i.test(lo.replace(/^.*?\bto\b/, ""))) return null;
  if ((m = /\b(?:apply|copy|repeat|use)\s+(?:the\s+)?(?:take\s*-?off\s+(?:of|from)\s+)?(.{1,40}?)\s+(?:to|for|on)\s+(.*)$/i.exec(s)) && has.test(m[2]) && /level|floor|manzil|\d|typical|ground/i.test(m[1])) return mk(m[1], m[2]);
  if ((m = /^(.{1,40}?)\s+ko\s+(.*?)\s*(?:par|pe|tak)?\s*(?:laga(?:o|do| do|na| dein)|apply\s*kar\w*|copy\s*kar\w*|repeat\s*kar\w*)\b(.*)$/i.exec(s)) && has.test(m[2])) return mk(m[1], m[2] + (/\btak\b/i.test(m[2]) ? "" : " tak") + " " + m[3]);
  if (/\btypical\b/i.test(lo) && /\d+\s*(?:st|nd|rd|th)?\s*(?:se|to|-)\s*\d+/i.test(lo) && !/\b(?:measure|count|trace|gin|nap|nikal|area|plaster|slab|beam|wall)/i.test(lo)) return mk("", lo.replace(/\btypical\b/g, " ").replace(/\b(?:hai|hain|he|is|are)\b/g, " ").replace(/\balag\b/g, " chhor kar "));
  return null;
}
const OTHER = t => t.k === "other";
function readPart(T, raw, ctx){
  if (T.some(OTHER) && !(T.some(t => t.k === "verb" && (t.v === "check" || t.v === "undo")))) return [{action: "other", text: T.map(t => t.s).join(" ")}];
  const out = {}; ["exclude", "deduct", "keep"].forEach(k => { out[k] = []; }); const V = t => t.k === "mark" ? t.v : [t.v];
  /* what is left out, what is deducted and what is not */
  T.forEach((t, i) => { if (t.used || !["out>", "<out", "ded", "ded-"].includes(t.k)) return; const after = takeNames(T, i, 1), before = takeNames(T, i, -1); let g, urdu = /kar|kaat|kat\b|do$|ke\b|na\b/i.test(t.s.replace(/^(?:do|don'?t) not?/i, "")) && !/^(?:do not|don'?t|not|no|less)\b/i.test(t.s);
    if (t.k === "out>") g = after.length ? after : before; else if (t.k === "<out") g = before.length ? before : after; else g = urdu ? (before.length ? before : after) : after.length ? after : before;
    if (!g.length) return; t.used = true; g.forEach(x => { x.used = true; }); const to = t.k === "ded" ? "deduct" : t.k === "ded-" ? "keep" : "exclude"; g.forEach(x => { if (!x.twin) out[to].push(...V(x).map(v => ({v, t: x}))); }); });
  const L = T.filter(t => !t.used), has = (k, v) => L.some(t => t.k === k && (v == null || t.v === v)), all = k => L.filter(t => t.k === k), idx = t => T.indexOf(t);
  const items = all("item").map(t => t.v), names = uniq(all("name").map(t => t.v)), marks = uniq(all("mark").flatMap(t => t.v));
  const fam = t => t.k === "item" ? TRADE[t.v] : null, verbs = all("verb").map(t => t.v), floors = all("level");
  /* the trade, strongest first */
  const bigs = uniq(items.map(v => TRADE[v]).filter(Boolean)), mk = m => /^(?:D|SD|FD|DR|W|WN|KW|BW|V|RS)\d/.test(m) ? "count" : /^(?:[TGHRFP]?B)\d/.test(m) ? "beams" : /^C\d/.test(m) ? "columns" : /^S\d/.test(m) ? "slab" : /^(?:SW|RW|CW)\d/.test(m) ? "columns" : null, mks = uniq(marks.map(mk).filter(Boolean));
  const undo = has("verb", "undo"), check = has("verb", "check"), clean = has("verb", "clean"), q = has("ask"), sized = all("in").length || all("ft").length, whole = has("whole");
  const base = {items: [], include: [], exclude: uniq(out.exclude.map(o => o.v)), marks: [], deduct: uniq(out.deduct.map(o => o.v)), keep: uniq(out.keep.map(o => o.v)), t_in: [], scope: (all("scope")[0] || {}).v || "page", floor: floors.length ? floors[0].name : "", separate: has("sep"), text: T.map(t => t.s).join(" ")};
  if (undo) return [Object.assign(base, {action: "undo"})];
  if (clean) return [Object.assign(base, {action: "clean", job: bigs.includes("masonry") ? "masonry" : bigs.includes("count") ? "doors" : bigs.some(b => ["beams", "columns", "slab"].includes(b)) ? "structure" : bigs.includes("rooms") || has("prop", "area") ? "area" : ""})];
  if (check) return [Object.assign(base, {action: "check"})];
  /* two trades in one breath: "measure all rooms and count doors", "rooms, walls 9 and doors" — cut at the join before the second */
  const cut = split2(L, T, fam); if (cut) { const a = readPart(T.slice(0, cut).filter(t => !(t.k === "join" && T.indexOf(t) === cut - 1)).map(free), raw, ctx), b = readPart(T.slice(cut).map(free), raw, ctx); return a.concat(b); }
  let act = bigs.includes("lintels") ? "lintels" : bigs.includes("finishes") ? "finishes" : null;
  if (!act) { const structural = ["beams", "columns", "slab", "masonry"].filter(b => bigs.includes(b)); act = structural.length ? structural[0] : null;
    const F0 = L.find(t => t.k === "item" && ["beams", "columns", "slab"].includes(TRADE[t.v])); if (F0 && TRADE[F0.v] === "columns" && structural.length > 1 && all("in").length) act = "columns"; }   // ("columns floor 11 ft, beam 21", slab 7"": the columns, and what stands on them)
  if (act === "slab" && !items.includes("slab") && !mks.includes("slab")) act = items.some(v => v === "ducts" || v === "stairs") ? "rooms" : act;   // (a stair or a shaft alone: a space)
  if (!act && bigs.includes("steel")) return [{action: "other", text: base.text}];
  if (!act && mks.length === 1 && mks[0] !== "count") act = mks[0];
  if (!act && (bigs.includes("count") || mks.includes("count") || verbs.includes("count"))) act = "count";
  if (!act && (bigs.includes("rooms") || names.length || has("prop", "area"))) act = "rooms";
  if (!act && items.includes("takeoff")) act = "full"; if (!act && whole) act = verbs.includes("trace") ? "trace_floor" : "full"; if (act === "rooms" && whole && verbs.includes("trace") && !names.length) act = "trace_floor";
  if (!act) return [{action: "other", text: base.text}];
  const R = Object.assign(base, {action: act}), unk = [], ins = all("in").map(t => t.v), fts = all("ft").map(t => t.v), nums = all("num");
  /* words with no place: next to one another they are one phrase; a verb's object ("rang" of "laal rang") goes with it */
  { let cur = null; T.forEach((t, i) => { if (t.used) { cur = null; return; } if (t.k === "?") { if (cur && cur.at === i - 1) { cur.s += " " + t.s; cur.at = i; } else unk.push(cur = {s: t.s, at: i}); } else cur = null; }); }
  const badOut = out.exclude.concat(out.deduct, out.keep).filter(o => o.t.k === "?").map(o => o.v);
  if (q && !sized && !(verbs.includes("measure") && !["count", "rooms"].includes(act)) && ["count", "rooms", "masonry", "beams", "columns", "slab", "finishes"].includes(act)) { R.action = "total"; R.items = uniq(items.filter(v => v !== "rooms" || !names.length)); R.include = names; R.marks = marks; if (unk.length) { R.ask = unk[0].s; R.why = "word"; } return [R]; }
  R.marks = marks; R.include = names;
  const thick = v => v >= 2 && v <= 48;
  if (act === "rooms") { R.include = uniq(names.concat(unk.filter(u => !/^\W*$/.test(u.s)).map(u => u.s))); R.guess = unk.map(u => u.s); if (marks.length) { R.ask = marks.join(", "); R.why = "mark"; } unk.length = 0; }   // (a word that is no known room: the room of that name, looked for on the drawing)
  if (act === "count") { R.items = uniq(items.filter(v => TRADE[v] === "count" && v !== "tags")); if (!R.items.length && !marks.length) { if (unk.length) { R.marks = unk.map(u => u.s.toUpperCase()); return [R]; } R.items = names.length ? names : ["tags"]; R.include = []; } else if (names.length) { R.ask = names.join(", "); R.why = "room"; } }
  else R.items = uniq(items.filter(v => TRADE[v] === act));
  { const O = R.exclude.filter(v => ["doors", "windows", "vents", "openings"].includes(v) || /^(?:D|SD|FD|DR|W|WN|KW|BW|V|RS)\d/.test(v)); if (act === "masonry" && O.length) { R.deduct = uniq(R.deduct.concat(O)); R.exclude = R.exclude.filter(v => !O.includes(v)); } }   // (walls "without the doors": the doors are deducted)
  if (all("sort").length) { if (act === "masonry") R.sort = all("sort")[0].v; else { R.ask = all("sort")[0].s; R.why = "word"; } }
  if (act === "count" && (ins.length || fts.length) && !R.ask) { R.ask = L.filter(t => t.k === "in" || t.k === "ft").map(t => t.s)[0]; R.why = "size"; }
  if (act === "masonry") { R.kind = items.includes("block") ? "block" : items.includes("brick") ? "brick" : ""; R.t_in = uniq(ins.filter(thick).concat(ins.length ? [] : nums.map(t => t.v).filter(v => [4, 4.5, 5, 6, 8, 9, 10, 12, 13.5, 18].includes(v)))); nums.forEach(t => { if (R.t_in.includes(t.v)) t.used = true; }); if (fts.length) R.h_ft = fts[fts.length - 1] >= 5 ? fts[fts.length - 1] : 0; if (!R.t_in.length && fts.length && fts[0] < 2) R.t_in = [+(fts[0] * 12).toFixed(2)];
    if (!R.kind && !items.includes("masonry") && !R.deduct.length && !R.keep.length && !R.exclude.length) { R.action = "walls"; if (!R.t_in.length && !unk.length) R.ask = "thickness"; } }
  if (act === "beams" || act === "slab" || act === "columns") { const sl = T.findIndex(t => t.k === "item" && t.v === "slab"), th = all("in"); if (act === "beams") { if (sl >= 0 || has("prop", "below")) R.slab_in = th.length ? th[0].v : 0; else if (th.length) { R.ask = th[0].s; R.why = "word"; } R.show = uniq([has("prop", "clear") ? "clear" : "", has("prop", "centre") ? "centre" : ""].filter(Boolean)); if (has("only") && R.show.length === 1) R.only = true; }
    if (act === "slab") { R.t_in = uniq(th.map(t => t.v)); if (!R.t_in.length && fts.length && fts[0] <= 3) R.t_in = [+(fts[0] * 12).toFixed(2)]; R.keep = uniq(R.keep.concat(R.exclude.filter(v => ["ducts", "stairs", "openings"].includes(v)))); R.exclude = R.exclude.filter(v => !["ducts", "stairs", "openings"].includes(v)); if (has("only") && R.deduct.length) R.only = true; if (has("list")) R.list = uniq(all("item").filter(t => ["openings", "ducts", "stairs"].includes(t.v)).map(t => t.v)); }
    if (act === "columns") { R.h_ft = fts.length ? fts[0] : 0; let w = ""; T.forEach(t => { if (t.k === "item") w = TRADE[t.v]; else if (t.k === "in" && ["beams", "slab"].includes(w)) { R[w === "beams" ? "beam_in" : "slab_in"] = t.v; t.used = true; } }); } }
  if (act === "finishes") { R.h_ft = fts.length ? fts[0] : 0; R.t_in = ins; }
  /* a word that would change the answer and has no place: one question, nothing run */
  if (!R.ask && (unk.length || badOut.length)) { R.ask = (unk[0] || {s: badOut[0]}).s; R.why = "word"; }
  if (!R.ask) { const A = R.action, inOk = ["masonry", "walls", "slab"].includes(A) || (A === "beams" && R.slab_in), ftOk = ["masonry", "walls", "columns", "finishes"].includes(A) || (A === "slab" && R.t_in.length && !ins.length);
    const f = (!["masonry", "walls"].includes(A) && nums.find(t => !t.used)) || (!inOk && all("in").find(t => !t.used)) || (!ftOk && all("ft")[0]); if (f) { R.ask = f.s; R.why = "number"; } }
  if (!R.ask && names.length && ["masonry", "walls", "beams", "columns", "slab", "lintels", "full"].includes(R.action)) { R.ask = names.join(", "); R.why = "room"; }
  if (!R.ask && R.exclude.length) { const mark = v => /^[A-Z]{1,2}\d/.test(v), room = v => !mark(v) && !TRADE[v], can = {rooms: v => room(v) || ["ducts", "stairs"].includes(v), trace_floor: v => room(v) || ["ducts", "stairs"].includes(v), count: v => mark(v) || TRADE[v] === "count", finishes: v => room(v) || ["ducts", "stairs"].includes(v), beams: mark, columns: mark, masonry: v => ["columns", "beams"].includes(v), walls: v => v === "columns"}[R.action], b = R.exclude.find(v => !can || !can(v)); if (b) { R.ask = b; R.why = "exclude"; } }
  return [R];
}
const free = t => { const c = Object.assign({}, t); delete c.used; delete c.twin; return c; };
/* where a second trade with work of its own begins -> its index in T, or 0 */
function split2(L, T, fam){
  let first = null, verb = null; const ok = (a, b) => a === b || [a, b].includes("lintels") || (a === "finishes" && b === "rooms") || (a === "rooms" && b === "finishes") || (a === "slab" && b === "count") || (a === "slab" && b === "beams") || (a === "beams" && b === "slab");
  const seen = []; for (const t of L) { const f = fam(t); if (!f) { if (t.k === "verb") verb = t; continue; } if (!first) { first = {f, t}; seen.push(t); continue; } if (ok(first.f, f)) { if (first.f === "rooms") first.f = f; continue; }
    if (first.f === "masonry" && f === "count" && t.v === "openings") continue; if ((first.f === "masonry" && f === "columns") || (first.f === "columns" && f === "masonry")) { if (/rcc|walls/.test(first.t.v + t.v)) continue; }
    /* the join before it, else the comma */
    const i = T.indexOf(t); let j = i; while (j > 0 && !["join", "comma"].includes(T[j].k)) j--; if (j > 0 && T.slice(0, j).some(x => fam(x) && !x.used)) return j + 1; }
  return 0;
}
/* words only Roman Urdu has: such a sentence goes by this reading, not by the English patterns */
const ROMAN_RX = /\b(?:nikal\w*|kar(?:o|na|ein|en|do|ke|dein)?|kro|gin(?:o|na|ein)|nap(?:o|na|ein)|bata(?:o|na|ein)|dikha(?:o|na|ein)|chahiye|hain?|ka|ki|ke|ko|se|tak|aur|sar[ae]y?|tamam|sab|har|baq[iy]\w*|pehl[ia]\w*|manzil\w*|kamr\w+|darwaz\w*|khirk\w*|d(?:ee|i)war\w*|eent\w*|chh?or\w*|hata(?:o|na|ein)|laga(?:o|na|ein)|ilawa|sirf|wapas|aakhri|akhri|meri|mera|poor[iae]|saaf|mein|liye|kitn\w+|wal[ai]|alag|lambai|chhat|jama)\b/i;
export const isRoman = s => ROMAN_RX.test(QUOTE(s));
/* a reading in plain words, for the line that says how the request was understood */
export function sayRequest(R){
  const L = a => a.map(v => String(v)).join(", "), nm = {rooms: "Rooms", count: "Count", total: "How many / how much", masonry: "Masonry", walls: "Walls", beams: "Beams", columns: "Columns and RCC walls", slab: "Slab", finishes: "Finishes", lintels: "Lintels", typical: "Typical floor", check: "Check", undo: "Undo the last agent run", full: "Full takeoff", trace_floor: "Trace the whole floor", clean: "Clean drawing"}[R.action] || R.action;
  return [nm + (R.kind ? " (" + (R.sort ? R.sort + " " : "") + R.kind + ")" : R.sort ? " (" + R.sort + ")" : ""), R.items && R.items.length && !["rooms", "slab", "beams", "masonry", "walls"].includes(R.action) ? L(R.items) : "", R.include && R.include.length ? "only " + L(R.include) : "", R.marks && R.marks.length ? "marks " + (R.marks.length > 6 ? R.marks[0] + " … " + R.marks[R.marks.length - 1] : L(R.marks)) : "", R.t_in && R.t_in.length ? L(R.t_in.map(v => v + '"')) : "", R.slab_in ? (R.action === "beams" ? "below a " : "slab ") + R.slab_in + (R.action === "beams" ? '" slab' : '"') : "", R.beam_in ? "beams " + R.beam_in + '" deep' : "", R.h_ft ? "height " + R.h_ft + " ft" : "", R.show && R.show.length ? L(R.show.map(v => v === "clear" ? "clear length" : "centre to centre")) : "", R.levels ? "levels " + sayLevels(R.levels) : "",
    R.exclude && R.exclude.length ? "without " + L(R.exclude) : "", R.deduct && R.deduct.length ? "deduct " + L(R.deduct) : "", R.keep && R.keep.length ? "not deducted: " + L(R.keep) : "", R.separate ? "each kind apart" : "", R.floor ? R.floor : "", R.scope === "all" && R.action !== "typical" ? "the whole project" : R.scope === "pdf" ? "every page" : ""].filter(Boolean).join(" · ");
}
