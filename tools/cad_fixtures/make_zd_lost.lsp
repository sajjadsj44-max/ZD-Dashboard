;; Test drawing for the PDF Takeoff: objects the first DWG reader (LibreDWG) used to lose without a word (inches, INSUNITS 1).
;; - an arc length dimension (DIMARC) on a quarter arc of 100" radius, 157.08": its converter had no case for ARC_DIMENSION (and
;;   the second reader's was skipped) — 53 in the Grande Palladium drawing, 59 in the JADE plans were not shown
;; - a block of a 10" square inserted as an array (MINSERT) at 400,0: 2 rows 20" apart, 3 columns 30" apart — no case for MINSERT
;;   either: 20 arrayed blocks of the NSIT sections were not shown
;;   accoreconsole /s make_zd_lost.scr   -> zd_lost_2018.dwg
(setvar "CMDECHO" 0) (setvar "FILEDIA" 0)
(setvar "INSUNITS" 1) (setvar "LUNITS" 4) (setvar "MEASUREMENT" 0)
(entmake '((0 . "LAYER") (100 . "AcDbSymbolTableRecord") (100 . "AcDbLayerTableRecord") (2 . "A-WALL") (70 . 0) (62 . 1) (6 . "CONTINUOUS")))
(entmake '((0 . "ARC") (8 . "A-WALL") (10 0.0 0.0 0.0) (40 . 100.0) (50 . 0.0) (51 . 1.5707963267948966)))
(command "_.DIMARC" (list (entlast) '(70.7106781 70.7106781 0.0)) "_non" '(95.0 95.0 0.0))
(entmake '((0 . "BLOCK") (2 . "ZD-BOX") (70 . 0) (10 0.0 0.0 0.0)))
(entmake '((0 . "LWPOLYLINE") (100 . "AcDbEntity") (8 . "0") (100 . "AcDbPolyline") (90 . 4) (70 . 1) (10 0.0 0.0) (10 10.0 0.0) (10 10.0 10.0) (10 0.0 10.0)))
(entmake '((0 . "ENDBLK")))
(command "_.MINSERT" "ZD-BOX" "_non" '(400.0 0.0 0.0) 1 1 0 2 3 20 30)
(command "_.ZOOM" "_E")
