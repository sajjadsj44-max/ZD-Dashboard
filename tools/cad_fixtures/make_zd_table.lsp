;; Test drawing for the PDF Takeoff: a 2 x 2 table (-TABLE, the Standard style: 2 1/2" cells) at 300,0, and a line (inches, INSUNITS 1).
;; A table saved by AutoCAD 2010 or later: LibreDWG reads its grid (the table's own *T block) but not where the table sits nor which
;; block draws it, and ACadSharp's DXF writer leaves tables out ("not implemented") — a door / window schedule drawn as a table was
;; lost by both readers. The takeoff now reads such a drawing with the second reader, which hands each table over as an insert of
;; its block.
;;   accoreconsole /s make_zd_table.scr   -> zd_table_2018.dwg
(setvar "CMDECHO" 0) (setvar "FILEDIA" 0)
(setvar "INSUNITS" 1) (setvar "LUNITS" 4) (setvar "MEASUREMENT" 0)
(entmake '((0 . "LINE") (8 . "0") (10 0.0 0.0 0.0) (11 240.0 0.0 0.0)))
(command "_.-TABLE" 2 2 "_non" '(300.0 0.0 0.0))
(command "_.ZOOM" "_E")
