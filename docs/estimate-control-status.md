# Estimate & Control: what it does, against RIB Candy

29-Dec-2026, after the second round (every line that was "No" or "Part" looked at again). For the owner and for whoever works on it next.
Keep it true: move a line only when the code and a test back it.

Estimate & Control (`estimate/`) is our own program. It does the same kinds of work as RIB Candy, in our own code, layout and words.
It is not a copy of Candy and cannot open Candy files. The Candy column below is from RIB's public product page and brochure
("Estimating, Planning and Project Control"), not from using the program, so small features they do not advertise may be missing here.

**Yes** = made and working. **Part** = works with the limit written beside it. **No** = not made.

## Quantities

| Candy describes | Here | |
|---|---|---|
| Dimensions used by many bill items | Yes | Dimension sheets, used in a quantity as `SLAB.A`, `.L`, `.V`, `.N`; feet-inches and formulas. Rename one and every formula follows |
| On-screen take-off linked to the bill | Yes | **From elsewhere… › From PDF Takeoff** brings a project's conditions, whole or floor by floor; *Read PDF Takeoff's figures again* brings the changes. Same browser and same website only: not between the Windows apps |
| Quantities from 3D models (BIM) | Part | IFC files: the quantities the model carries, else simple straight shapes worked out. Where openings could not be taken off it says so. Not tried with every program that writes IFC |
| Bar bending schedule | Yes | Ours, not in their brochure. 14 shapes by code with sizes A to E, laps for bars longer than the stock. The usual BS 8666:2005 shapes: check them against the edition your drawings name. Any other shape: type the cutting length |

## Estimating

| Candy describes | Here | |
|---|---|---|
| Import a bill, headings and items | Yes | Excel, CSV or paste, with the columns matched by you |
| Worksheets with figures, formulas and resources | Yes | |
| Simple and composite resources, any currency | Yes | |
| Rate by worksheet, by parts, or lump | Yes | |
| Bill items made of other bill items | Yes | A worksheet line of the kind "Bill item". Two made of each other are told, not worked round |
| Preliminaries that follow the programme | Yes | `WEEKS` and `MONTHS` in a quantity |
| Mark-up by item, section, trade, resource type | Yes | A mark-up on a heading holds for everything under it. Candy's page ranges: use the headings |
| Reach a wanted tender total | Yes | |
| Compare subcontract and material quotes | Yes | Gaps shown and filled at the highest or lowest rate |
| Up to eight alternatives | Yes | |
| Master libraries | Yes | **Resources › Rate library…** reads QS Cost Control's basic rates and built-up items, with their sources and dates (asks the dashboards' password; not in the offline app). Any job can also be a master |
| Several people in one job at once | Part | Each works on a copy, and **Overview › Merge a file…** shows what the other changed, line by line, to take or leave. Not live on one screen: that needs a server, and there is none |

## Programme

| Candy describes | Here | |
|---|---|---|
| Critical path, FS / SS / FF / SF with lags, loops found | Yes | |
| Linked bar chart, levels, several calendars | Yes | Links typed (`3SS+2`), drawn from bar to bar with the mouse, or in the activity's own box (double-click a bar) |
| Progress and a base to compare with | Yes | |
| Information and long-lead schedules | Yes | |
| Time and location chart | Yes | |
| Resource graphs | Yes | |
| Resource levelling | Yes | The most in a day for each labour and plant resource; tried first, then done. An activity is moved, never split. It finds a workable order, not the best possible one |
| MS Project or Primavera files | Part | Reads MS Project XML and Primavera .xer, writes MS Project XML. Not .mpp. Made from the published formats and tested with files of our own: not yet opened in MS Project or Primavera themselves |

## Forecast and cash flow

| Candy describes | Here | |
|---|---|---|
| Bill items spread over activities, in part or uneven | Yes | |
| Forecast of value, cost and each resource; base; what is left | Yes | |
| Payment lags, retention, advance, escalation, interest, NPV | Yes | |
| Certificates limited to a monthly most | Yes | |
| Milestone payment plan | Yes | |
| Exchange rates that change over time | Yes | |
| Several jobs' cash flows added together | Yes | Jobs together: months later, chance of winning, office cost. Different currencies are told, not converted |
| Feasibility | Yes | Land, construction, other costs, sales by booking, instalments and possession; profit, IRR, present value, and what changes if prices, costs or the time of sale change |

## Site control

| Candy describes | Here | |
|---|---|---|
| Valuations: claimed, paid, actual | Yes | Locked ones refuse changes |
| Variations priced like the bill | Yes | Not approved: shown apart from the contract value. Rejected: counts for nothing |
| Final quantities beside the bill's | Yes | The bill's own quantity is never changed by it |
| Subcontract certificates and what is owed | Yes | A certificate can be posted to the costs, its retention kept apart |
| Allowable against cost, by type, code, location, trade | Yes | |
| Cost to complete | Yes | From the rate of spending so far |
| Material used against allowed | Yes | |
| Earned value (CPI, SPI) | Yes | |

## Buying and accounts (in RIB's range these are separate programs)

| | Here | |
|---|---|---|
| Buying | Yes | What is still to order, orders, goods received, the supplier's bill to the costs |
| Stores | Yes | Receive, give out, count; worth at the average price; order-again level |
| Plant | Yes | Machines hired or own, daily log, idle and broken down, fuel, hire to the costs, against what the estimate allows |
| Labour and wages | Yes | Days worked, extra hours, advances, wages sheet, to the costs, days against allowed. No tax, social security or payslips by law |
| Accounts of one job | Yes | Suppliers with ageing, the client, cash and bank, trial balance, journal: written by themselves from certificates, costs and payments |
| Accounts of the company | No | No tax returns, balance sheet, assets or bank files. Use accounting software for those |

## Everywhere

| | Here | |
|---|---|---|
| Reports on screen, print and Excel | Yes | Set reports, and a Report designer for your own: columns, conditions, groups, order, totals. A letterhead on every print |
| Column layouts, filter | Yes | Columns hidden and sized, conditions on any column, layouts kept by name |
| Undo, change log | Yes | The log says who, once you give your name (Your name…) |
| Learning it | Yes | A demo video of about 5 minutes inside the program, with captions. **It was filmed before this round**: the new screens are not in it. The sample job shows them filled |
| User names and permissions | No | By the owner's wish there is no password: whoever opens the page sees only the jobs kept in their own browser |

## Things to know

- Jobs are kept in the browser (or in the Windows app's `data` folder), one store for each. **Save file** is the backup and the way to
  move a job. Clearing the browser's data removes its jobs.
- To merge well, start from one saved file: the program keeps the last six saved copies of a job, to tell who changed what.
- The sample job's rates are made up. Every one says ASSUMPTION.
- A rate without a dated source comes in as `ASSUMPTION — no dated source`.
- Money is ordinary computer arithmetic, rounded at the rate and at the amount. It is not decimal arithmetic.
- It has been checked against hand-worked answers and made-up jobs, not yet against a finished real project. Before a tender goes out
  on it, price one past job in it and compare the totals.

## Checks

| | |
|---|---|
| `node tools/test_estimate_engine.js` | the calculations against answers worked out by hand |
| `node tools/test_estimate_more.js` | bars, levelling, milestones, feasibility, buying to accounts, IFC, MS Project, Primavera, merging: hand-worked answers and random jobs |
| `node tools/test_estimate_ui.js` | every screen and report, every button and menu entry pressed once and undone, the new screens used from start to finish, one check for each fault found, a job from nothing, a job saved before this round, Excel in and out, phone width, the demo |
| `node tools/test_estimate_links.js` | PDF Takeoff's figures arriving and following, a model, programme files, the rate library (all of its built-up items at its own net rates), two copies merged |
| `tools/test_lock.js`, `tools/test_autoupdate.js` | that this page asks for no password, and its auto-update, with the other pages |

The button test shows that each one works without an error and can be undone. Whether the figures are right is what the others check.
