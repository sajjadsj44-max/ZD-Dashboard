#!/usr/bin/env python3
"""Test copies of finished drawings, for tools/score/score.js.

   python tools/score/prep.py <list.json> [id ...] [--jobs 2] [--skip-cad | --scans]

The list (kept outside the repo: it names client drawings) holds, for each drawing, its file, the layers that hold the answer and one
window a floor. For each drawing, on a copy in its own work folder:
   ans.tsv       the answer shapes, as AutoCAD has them; ref.tsv: some of the plan's own lines, to find its place on the plotted page
   q.dwg         the drawing without its answer layers
   <floor>.pdf   each floor plotted from q.dwg at 1:den, with no layers in it, and its place written to maps.json
   <floor>-scan.pdf   a 200 dpi grey picture of that page
The source is only ever copied. Needs AutoCAD's console and PyMuPDF."""
import collections, json, os, shutil, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
EXE = os.environ.get("ACCORE", r"C:\Program Files\Autodesk\AutoCAD 2024\accoreconsole.exe")


def fwd(p): return os.path.abspath(p).replace("\\", "/")


def cad(dwg, scr, log, sec=170):
    """one run of the console, time-boxed; its log says STEP-OK when every step was reached"""
    with open(log, "wb") as f:
        p = subprocess.Popen([EXE, "/i", dwg, "/s", scr, "/l", "en-US"], stdout=f, stdin=subprocess.DEVNULL)
        try: p.wait(sec)
        except subprocess.TimeoutExpired: p.kill(); return "timeout"
    t = open(log, "rb").read().replace(b"\0", b"")
    return "ok" if b"STEP-OK" in t else "failed"


def prep_cad(d, base):
    w = os.path.join(base, d["dir"]); os.makedirs(w, exist_ok=True)
    src = d["src"] if os.path.isabs(d["src"]) else os.path.join(base, d["src"])
    work = os.path.join(w, "copy.dwg"); shutil.copyfile(src, work)
    for n in ["q.dwg", "ans.tsv"] + [f["id"] + ".pdf" for f in d["floors"]]:
        if os.path.exists(os.path.join(w, n)): os.remove(os.path.join(w, n))
    L = ['(setvar "SECURELOAD" 0)', '(load "%s")' % fwd(os.path.join(HERE, "prep.lsp")), "(Q:open)", '(Q:dump "%s" "%s")' % (d["dump"], fwd(os.path.join(w, "ans.tsv")))]
    if d.get("ref"): L.append('(Q:dump "%s" "%s")' % (d["ref"], fwd(os.path.join(w, "ref.tsv"))))
    L += ['(Q:strip "%s" "%s")' % (a, b) for a, b in d["strip"]]
    on = ['(Q:on "%s")' % d["on"]] if d.get("on") else []   # (the plan's own layers left off in the file: on in every copy, the DWG as well as the PDF)
    a = L + on + ['(princ "\\nSTEP-OK\\n")', '(Q:save "%s")' % fwd(os.path.join(w, "q.dwg")), "_.QUIT", "_Y"]
    b = [x for x in L if not x.startswith("(Q:dump")] + on
    for f in d["floors"]:
        x0, y0, x1, y1 = f["win"]
        b.append('(Q:plot %.3f %.3f %.3f %.3f %.3f "%s" "%s")' % (x0, y0, x1, y1, d["den"], d["paper"], fwd(os.path.join(w, f["id"] + ".pdf"))))
    b += ['(princ "\\nSTEP-OK\\n")', "_.QUIT", "_Y"]
    out = []
    for nm, s in (("save", a), ("plot", b)):
        scr = os.path.join(w, nm + ".scr"); open(scr, "w", newline="\n").write("\n".join(s) + "\n"); t = time.time()
        out.append("%s %s %.0f s" % (nm, cad(work, scr, os.path.join(w, nm + ".log")), time.time() - t))
    return d["id"], out


def place(page, win, den, ref):
    """where the drawing sits on the plotted page: the offset (pt) most of the drawing's own end points agree on, within 12 pt"""
    k, M, H, P = 72 / den, page.rotation_matrix, page.rect.height, collections.defaultdict(list)
    for g in page.get_drawings():
        for it in g["items"]:
            for q in it[1:]:
                if hasattr(q, "x") and not hasattr(q, "x0"):
                    q = q * M; P[(round(q.x / 6), round(q.y / 6))].append((q.x, q.y))
    best = collections.Counter()
    for x, y in ref:
        u, v = (x - win[0]) * k, H - (y - win[1]) * k; a, b = round(u / 6), round(v / 6)
        for i in range(-2, 3):
            for j in range(-2, 3):
                for p in P.get((a + i, b + j), []): best[(round((p[0] - u) * 5), round((p[1] - v) * 5))] += 1
    if not best: return None
    (a, b), n = best.most_common(1)[0]
    return {"dx": a / 5, "dy": b / 5, "agree": n, "of": len(ref)}


def scan(page, out):
    """a 200 dpi grey picture of the page, no line thinner than one dot: a plotter prints none thinner, and a zero-width line would come out as a grey haze"""
    import fitz
    fitz.TOOLS.set_graphics_min_line_width(1.0); pm = page.get_pixmap(dpi=200, colorspace=fitz.csGRAY); fitz.TOOLS.set_graphics_min_line_width(0)
    s = fitz.open(); q = s.new_page(width=page.rect.width, height=page.rect.height); q.insert_image(q.rect, stream=pm.tobytes("jpeg", jpg_quality=80)); s.save(out); s.close()


def main():
    import fitz
    a = [x for x in sys.argv[1:] if not x.startswith("--")]; jobs = int(sys.argv[sys.argv.index("--jobs") + 1]) if "--jobs" in sys.argv else 2
    if "--jobs" in sys.argv: a.remove(str(jobs))
    lst = json.load(open(a[0], encoding="utf8")); base = os.path.dirname(os.path.abspath(a[0])); D = [d for d in lst["drawings"] if len(a) < 2 or d["id"] in a[1:]]
    if "--scans" in sys.argv:   # only the pictures again, from the pages already plotted
        for d in D:
            for f in d["floors"]:
                t = os.path.join(base, d["dir"], f["id"]); doc = fitz.open(t + ".pdf"); scan(doc[0], t + "-scan.pdf"); doc.close(); print(d["id"], f["id"], "scan %.1f MB" % (os.path.getsize(t + "-scan.pdf") / 1e6), flush=True)
        return
    if "--skip-cad" not in sys.argv:
        with ThreadPoolExecutor(jobs) as ex:
            for i, o in ex.map(lambda d: prep_cad(d, base), D): print(i, "|", " | ".join(o), flush=True)
    for d in D:
        w = os.path.join(base, d["dir"]); maps = {}
        ref = []
        for l in open(os.path.join(w, "ref.tsv") if os.path.exists(os.path.join(w, "ref.tsv")) else os.path.join(w, "ans.tsv"), encoding="cp1252", errors="replace"):
            p = l.rstrip("\n").split("\t"); ref += [tuple(map(float, q.split("|")[0].split(",")[:2])) for q in p[4].split(";") if q and len(p) > 4]
        for f in d["floors"]:
            src = os.path.join(w, f["id"] + ".pdf")
            if not os.path.exists(src): print(d["id"], f["id"], "NOT PLOTTED"); continue
            doc = fitz.open(src); page = doc[0]; x0, y0, x1, y1 = f["win"]; R = [q for q in ref if x0 <= q[0] <= x1 and y0 <= q[1] <= y1]
            m = place(page, f["win"], d["den"], R[:4000]) or {"dx": 0, "dy": 0, "agree": 0, "of": 0}
            cat = doc.pdf_catalog(); doc.xref_set_key(cat, "OCProperties", "null")   # no layers: a flat PDF
            flat = src + ".tmp"; doc.save(flat, garbage=3, deflate=True); H = page.rect.height; W = page.rect.width
            scan(page, os.path.join(w, f["id"] + "-scan.pdf")); doc.close(); os.replace(flat, src)
            maps[f["id"]] = dict(m, x0=x0, y0=y0, k=72 / d["den"], w=W, h=H)
            print("%s %s  page %.0f x %.0f pt  offset %.1f, %.1f (%d of %d points)  pdf %.1f MB  scan %.1f MB" % (d["id"], f["id"], W, H, m["dx"], m["dy"], m["agree"], m["of"], os.path.getsize(src) / 1e6, os.path.getsize(os.path.join(w, f["id"] + "-scan.pdf")) / 1e6), flush=True)
        json.dump(maps, open(os.path.join(w, "maps.json"), "w"), indent=1)


main()
