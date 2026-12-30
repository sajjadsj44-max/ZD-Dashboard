# PDF Takeoff — QS house rules (learned from Bluebeam takeoffs)

How the quantities are taken by hand in the marked-up Bluebeam drawings of past bills, and what Auto area and the
🧱 Block masonry agent now do to match. Measured against those drawings on this PC only; the drawings themselves are
never committed. The rules are tested on hand-written drawings in `tools/test_takeoff_qsrules.js`.

## Floor finish (tiles, skirting)

| By hand | Auto area |
|---|---|
| Each room clear inside its walls; columns notched out | as before (wall faces, columns) |
| Bath taken separately; the **shower and its 4" kerb / screen partition are part of the bath** | **new:** in a room named BATH / TOILET / W.C. / WASH / POWDER, a small closed space behind a thin line or a partition up to 4½" with a fitting drawn in it (floor trap, `SH.`) is taken in |
| A cupboard / duct behind the bath wall stays out | an empty space, a duct or a named space is never taken in |
| The room's own entry passage (to its door) is part of the room | **new:** a closed, unnamed space up to 4'-6" wide and under 60 Sft, shut off by its door, is taken in even when wider than the door gap |
| Wardrobe recesses are left out | a recess under 2'-9" is never taken in as a passage |
| Door thresholds of the doors opening into the room are included up to the far wall face | not yet — the outline stops at the door line (about 2 % per room) |
| Skirting = room perimeter × 0.46 ft, less 2.5 ft per bath door (D3) and 4.83 ft per room door + jambs (D1) | the perimeter is on every area; count the D1 / D3 tags with the Doors / windows agent for the deductions |

### Apartment floor tile (Zameen Quadrangle, "Floor Area as per Drawing", 10 floors, 698 polygons)

| By hand | Auto area / agent |
|---|---|
| Baths are never in floor tile — they are bath / wash floor tile | **new:** a *Floor tile* item's "measure all rooms" leaves wet rooms out; a *Bath floor tile* item takes them only |
| Balconies are their own polygons (balcony tile) | left out of floor tile; a *Balcony tile* item takes balconies / terraces only |
| Wardrobes are left out; the passage beside them to the balcony door is in | **fixed:** labels written up the page (WARD., WARDROBE) are placed where they are drawn, so the wardrobe stays out and the passage is no longer rejected as "taking in the wardrobe" |
| The floor runs to the door, into the door's bay | **new:** a doorway's bay is kept (setting `thresh`, on by default) |
| Lounge + kitchen as one polygon (open kitchen), bedroom + dress as one | measured as two outlines — the total is the same |
| Door thresholds as small separate pieces (5–12 Sft) | not automatic — the bay rule above takes part of them into the room |

4th & 5th floor, single rooms: −11 % → −7.7 % against the hand polygons; no change on the Mall-35 checks.

## Deductions (every condition)

| Rule | In the app |
|---|---|
| A cut-out takes off only what it covers of the area it is cut from; two that overlap come off once | the part inside the areas of its condition on its page, less what an earlier one took; the sheet's row says how much was left out and why. One wholly outside every area is an error before export |
| Cut out of an area with Nos 2, it comes off twice | the cut-out takes the area's Nos |
| An opening is no taller than its wall | the wall's height H at most (with a warning before export) |
| An opening with no height takes nothing off | listed as an error before export, for every wall billed by face, volume or a height; never taken at the wall's full height |
| A typical floor counts once, × its number of floors | from the takeoff's folder (× N) or from the BOQ's Floors dialog, never both |

## Ceiling / paint

| By hand | Auto area |
|---|---|
| Room ceilings to the wall faces; an open kitchen with its lounge | as before (a counter line may still split them — click both) |
| Wardrobe ceiling, bath ceiling, balcony ceiling and corridor as their own items | named spaces stop each other; corridors trace as one space |
| Gypsum ceiling only where drawn (bulkheads, passages) — follows the ceiling lines, not walls | not an Auto area case: draw it |

## Block masonry (🧱 Block masonry agent)

| By hand (Working.xlsx) | Agent |
|---|---|
| Runs on the wall centre line by block: 4" → 4"×8"×12", 8" external (outside / balcony / courtyard / look-below void on one side) → 8"×8"×16", 8" internal → 8"×8"×12" | the same split, from the drawing's face lines; each run marked AI to check |
| Runs carry on through openings; stop at columns; RCC lift / stair walls and balcony parapets are not block work | runs bridged through openings, cut where the band has concrete hatch, parapets (outside both sides) dropped |
| Walls = Nos × L × thickness (0.33 / 0.67) × (floor to floor − slab) = 12 − 0.625 = 11.375 ft | the same, H from the dialog |
| Doors: −count × width × thickness × 7 ft on the wall they are in (D1 4.0, D1a 4.17, D2 3.5, D3 3.0, D4 2.5) | each tag placed as an opening on its nearest run, sizes from the schedule or the house sizes (to check) |
| Windows: −width × 8.5 ft; ventilators (V1) 2 × 5 | from the schedule or typed in the dialog |
| Beam d/d: −beam length × thickness × (21 − 7.5) / 12 | beam lengths per block given in the dialog |
| Blocks = cft × 0.9 ÷ (0.33 × 0.67 × 1), (0.67 × 0.67 × 1), (0.67 × 0.67 × 1.33) | the same |
| A 6" wall is an item of its own | "Masonry 6" thick", in cft at 0.5 ft, with no number of blocks: the drawing does not say which block it is |
| Walls thicker than 8" (concrete, brick) are not block work | they close the plan (the walls inside them are found and are internal), and their length by thickness is listed as not taken |
| A wide opening in an outer wall (up to 12 ft) does not open the building | closed for telling inside from outside only: the wall's length still stops at the opening |
| The outer walls leave a wider gap | the walls are taken as external and listed as "to check", never "no walls found" |
| Another floor with another wall height | a condition of its own with that height; the first floor's quantity does not change |
| Wardrobe pad: + length × 0.33 | add as its own row |

First-floor check (Recon block work, 4" / 8"×8"×12" / 8"×8"×16"): runs found 1,176 / 512 / 681 ft on the hand-measured
1,285 / 668 / 990 ft; door deductions on the same walls as by hand. Review the external / internal split before billing.

## The agents and a person's work (every agent, typed command and language model)

| Case | What happens |
|---|---|
| An agent is run again on the same page | what it drew before is replaced, in the same condition; the total does not grow |
| … and a person has checked, locked, moved, resized or re-numbered some of it | those stay exactly as they are, nothing is drawn on top of them, and the agent says how many it kept |
| The same marks counted again, also on a page split by floors | each mark once; a mark missing from a count that is checked or locked goes into a count of its own |
| "Count D1 and D2" | only the marks named, each with its number; a mark that is not on the page is reported as 0 |
| The same doors by type, by mark and by their swings | in the bill once: what another count of the page has is not counted again, with a button to count them this way instead. A swing is the door of the nearest tag within 7 ft. Check takeoff names doors already counted twice |
| "Every room except bath" | the rooms named are left out and listed; words that name no room ("except the blue ones") → nothing is measured, it asks |
| Undo the last AI measurement, or Ctrl+Z | the whole request goes in one step (all its rooms, all its steps); what the run had replaced comes back; checked or corrected work stays |
| A language model wants to accept, reject or delete checked work, or undo a person's change | a button or a question for the person; nothing changes until they click |
| A command changes a condition that already has measurements | the old and new values and quantities are shown, and it waits for a yes |

## Beams and slabs (centre line and slab area agents)

| Case | What is measured |
|---|---|
| Two depths of the same width (12"×18" and 12"×24") | two conditions, "Beam 12" wide × 18" deep" and "… × 24" deep"; never one depth over both |
| Concrete with the slab measured on its own | both figures are given: the full depth, and below the slab (depth − slab thickness); with "beams below slab" the second one is the condition's depth |
| No size written beside a beam | the size written at another beam with the same mark; else it is listed as "no depth", with no volume guessed |
| A beam that narrows, or runs on a curve | its centre line, at the mean of its widths / along the curve |
| Lines on the beam layer that are no beam the agent can measure | listed with a button that zooms to each one |
| "6" THK SLAB", "150 THK.", `7 1/2"` | read as a slab's thickness (3" to 36"); a beam size, a level, a bar spacing or a note on another trade is not one |
| A slab's outline | the slab edge drawn past the beams (balcony, chajja, cantilever: its own layer, or its box by its note), else the outer face of the perimeter beams, columns and walls; columns are never deducted |
| An opening (VOID, DOUBLE HEIGHT, LIFT, SHAFT, OPEN TO SKY, CUT OUT, a duct) | the smallest closed box, X or loop round its note, in its true shape; a lift to its walls' inner faces, not its car; overlapping ones joined, and cut at the slab's edge |
| An opening only the beams close | the whole bay is deducted, "to check", first in the review list |
| A note that names a beam, a wall, a column or a room (STAIR BEAM SB1, ELEC. ROOM, LIFT LOBBY) | no opening; a walled space with a room's name in it is listed, not deducted |
| A stair | the bay round its steps; only UP written on the first steps: the flight starts on this slab, listed, not deducted |
| A cross set across its bay | a two-way slab's span symbol, no opening |
| Bays of another thickness (`S2 = 7 1/2"`, a note in the bay) | each thickness its own condition, taken out of the main one |
| What the slab report gives | gross, each deduction, net, concrete (net × thickness), shuttering (soffit less the openings over 5 Sft, and the edges); under the beams the soffit is the beams' own shuttering |
| "Measure slab area 8 inch" | the typed thickness goes over the drawing's note, and the report says so; the outside face of the walls is used only where no beam, column or RCC wall can be traced |
| A likely opening that is not deducted | listed with the reason, a zoom and a Deduct button |
| Openings already in the slab's condition | deducted once in the net area, checked or not; the ones still to check are listed; one drawn in another condition is copied only when a person has confirmed it |
| A break of up to 3 ft in the slab's edge beam | closed in a straight line and said, when it gives back 40 Sft or more; a wider one is not closed, and the area left out is said |
| A detail drawn at another scale on the same page | left out by the walls, block masonry, beams and slab agents, and named; the measuring tools use its own scale |
| The page's scale does not agree with its own dimensions | the agent stops and says so; nothing is measured at a doubtful scale |

## Whole-floor trace (wall layers) and Find similar

| Case | What happens |
|---|---|
| The plan stands at an angle on the page (scanned 1° off, a turned building) | traced along its own walls and turned back: the same areas and doors as standing square |
| The app parts two rooms itself, where the drawing has no wall | both are "to check", never "corrected by a person"; they join the verified total when a person has checked them |
| Find similar on a symbol of another shape, turned, or close to the next one | every one is found and counted once; the count does not depend on the zoom |

## Report, legend and large pages

| Case | What happens |
|---|---|
| A wall in ft billed by its volume or wall area, with a rate | its lines in the report are in the unit the rate is per (cft, Sft), so quantity × rate = amount, the same as the bill |
| A page with more than 600,000 lines | the number of lines not read is said when the page opens, by the agents and in Check takeoff |
