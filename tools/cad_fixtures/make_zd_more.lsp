;; Test drawing for the PDF Takeoff: kinds of object the browser's readers dropped without a word (inches, INSUNITS 1).
;; - a TRACE (a filled band, 100,0 to 140,20): neither reader had a case for it — read as the SOLID whose fields it has
;; - a REGION (from a circle of 50" radius at 0,0): its shape is ACIS data, not drawn — now said to be not shown
;; - a LINE 0,-100 to 400,-100
;;   accoreconsole /s make_zd_more.scr   -> zd_more_2018.dwg
(setvar "CMDECHO" 0) (setvar "FILEDIA" 0)
(setvar "INSUNITS" 1) (setvar "LUNITS" 4) (setvar "MEASUREMENT" 0)
(entmake '((0 . "LAYER") (100 . "AcDbSymbolTableRecord") (100 . "AcDbLayerTableRecord") (2 . "A-WALL") (70 . 0) (62 . 1) (6 . "CONTINUOUS")))
(entmake '((0 . "LINE") (8 . "A-WALL") (10 0.0 -100.0 0.0) (11 400.0 -100.0 0.0)))
(entmake '((0 . "CIRCLE") (8 . "A-WALL") (10 0.0 0.0 0.0) (40 . 50.0)))
(command "_.REGION" (entlast) "")
(entmake '((0 . "TRACE") (8 . "A-WALL") (10 100.0 0.0 0.0) (11 140.0 0.0 0.0) (12 100.0 20.0 0.0) (13 140.0 20.0 0.0)))
(command "_.ZOOM" "_E")
