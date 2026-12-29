# Estimate & Control: what it does, against RIB Candy

29-Dec-2026. For the owner and for whoever works on it next. Keep it true: move a line only when the code and a test back it.

Estimate & Control (`estimate/`) is our own program. It does the same kinds of work as RIB Candy, in our own code, layout and words.
It is not a copy of Candy and cannot open Candy files. The Candy column below is from RIB's public product page and brochure
("Estimating, Planning and Project Control"), not from using the program, so small features they do not advertise may be missing here.

**Yes** = made and working. **Part** = works with the limit written beside it. **No** = not made.

## Quantities

| Candy describes | Here | |
|---|---|---|
| Dimensions used by many bill items | Yes | Dimension sheets, used in a quantity as `SLAB.A`, `.L`, `.V`, `.N`; feet-inches and formulas |
| On-screen take-off linked to the bill | Part | Measure in PDF Takeoff, then import or paste. There is no live link |
| Quantities from 3D models (BIM) | No | |
| Bar bending schedule | Yes | Ours, not in their brochure. Laps and hooks are typed, not worked out from a code |

## Estimating

| Candy describes | Here | |
|---|---|---|
| Import a bill, headings and items | Yes | Excel, CSV or paste, with the columns matched by you |
| Worksheets with figures, formulas and resources | Yes | |
| Simple and composite resources, any currency | Yes | One exchange rate for each currency |
| Rate by worksheet, by parts, or lump | Yes | |
| Bill items made of other bill items | Part | Through composite resources, not items inside items |
| Preliminaries that follow the programme | Yes | `WEEKS` and `MONTHS` in a quantity |
| Mark-up by item, trade, resource type | Yes | Not by page range |
| Reach a wanted tender total | Yes | |
| Compare subcontract and material quotes | Yes | Gaps shown and filled at the highest or lowest rate |
| Up to eight alternatives | Yes | |
| Master libraries | Part | Any job can be a master, and items can be brought from another job. No ready library of rates comes with it |
| Several people in one job at once | No | One person at a time. Two tabs are caught, not merged |

## Programme

| Candy describes | Here | |
|---|---|---|
| Critical path, FS / SS / FF / SF with lags, loops found | Yes | |
| Linked bar chart, levels, several calendars | Yes | Links are typed as numbers (`3SS+2`), not drawn with the mouse |
| Progress and a base to compare with | Yes | |
| Information and long-lead schedules | Yes | |
| Time and location chart | Yes | |
| Resource graphs | Yes | From the bill, month by month (Forecast) |
| Resource levelling | No | |
| MS Project or Primavera files | No | Activities come in from Excel only |

## Forecast and cash flow

| Candy describes | Here | |
|---|---|---|
| Bill items spread over activities, in part or uneven | Yes | |
| Forecast of value, cost and each resource; base; what is left | Yes | |
| Payment lags, retention, advance, escalation, interest, NPV | Yes | |
| Certificates limited to a monthly most | Yes | |
| Milestone payment plan | No | |
| Exchange rates that change over time | No | |
| Several jobs' cash flows added together; feasibility | No | |

## Site control

| Candy describes | Here | |
|---|---|---|
| Valuations: claimed, paid, actual | Yes | Locked ones refuse changes |
| Variations priced like the bill | Yes | Not approved: shown apart from the contract value. Rejected: counts for nothing |
| Final quantities beside the bill's | Yes | The bill's own quantity is never changed by it |
| Subcontract certificates and what is owed | Yes | Labour-only ones are held against the labour in the rate |
| Allowable against cost, by type, code, location, trade | Yes | |
| Cost to complete | Yes | From the rate of spending so far |
| Material used against allowed | Yes | |
| Earned value (CPI, SPI) | Yes | |
| Buying, stores, plant, payroll, accounts | No | In RIB's range these are separate programs |

## Everywhere

| | Here | |
|---|---|---|
| Reports on screen, print and Excel | Yes | Set reports. There is no report designer |
| Column layouts, filter | Part | Columns can be hidden and sized, with one Find box. No saved filters |
| Undo, change log | Yes | |
| Learning it | Yes | A demo video of about 5 minutes inside the program, 13 chapters, with captions. It opens at the start and from Demo at the top. The voice is computer-made. The practice job is separate |
| User names and permissions | No | No password either: whoever opens the page sees only the jobs kept in their own browser |

## Things to know

- Jobs are kept in the browser (or in the Windows app's `data` folder), one store for each. **Save file** is the backup and the way to
  move a job. Clearing the browser's data removes its jobs.
- The sample job's rates are made up. Every one says ASSUMPTION.
- Money is ordinary computer arithmetic, rounded at the rate and at the amount. It is not decimal arithmetic.
- It has been checked against hand-worked answers and a made-up job, not yet against a finished real project. Before a tender goes out
  on it, price one past job in it and compare the totals.

## Checks

| | |
|---|---|
| `node tools/test_estimate_engine.js` | the calculations against answers worked out by hand |
| `node tools/test_estimate_ui.js` | every screen and report, every button and menu entry pressed once and undone, a job from nothing, Excel in and out, saving, phone width, the demo window and (in Edge) its video |
| `tools/test_lock.js`, `tools/test_autoupdate.js` | that this page asks for no password, and its auto-update, with the other pages |

The screen test shows that each button works without an error and can be undone. Whether the figures are right is what the first test checks.
