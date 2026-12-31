# Working preferences (Sajjad)

- Work autonomously: make the reasonable call yourself instead of stopping to ask for
  confirmation, and proceed straight through to commit + push.
- Only ask a clarifying question when genuinely blocked (e.g. a fact you cannot find
  anywhere and guessing wrong would break something — verify with the user first,
  don't invent it).
- After committing and pushing a change, always open a pull request into `main`
  (or merge to `main` directly if a PR isn't possible) — do this automatically,
  without asking or waiting to be told each time.

# Rate data rules

- Every rate filled into the Rate Analysis library must name its reference source
  and date in the Source / remarks column, in the form
  `<source>, DD-Mon-YYYY — <details>` (e.g. `Phoenix GRN RCP-312, 30-Aug-2026 — M/S Hamza Steel`).
  The Effective date column must carry the same date.
- No dated source → leave the rate at 0 or mark it `ASSUMPTION — no dated source`.
  Never invent a rate.
- Prefer a current (last ~30 days) dated Lahore market rate; if none can be
  found, use the latest Phoenix GRN rate and say so in the remarks.

# PDF Takeoff (`takeoff/`)

- Whenever `takeoff/takeoff.js` changes, bump the `?v=` on its `<script>` tag in
  `takeoff/index.html` (e.g. `?v=2026-10-03b`). GitHub Pages lets browsers cache
  files for 10 minutes, so without it a new page can run under the old script.
- `takeoff/cad.js` and `takeoff/cad-worker.js` are loaded with takeoff.js's own
  `?v=`, so bump that same `?v=` when either of them changes too. The same for
  `takeoff/trace.js` and `takeoff/trace-worker.js` (the vector trace of a PDF's wall layers).
  And for `takeoff/compress-worker.js` (Pages → Compress only — a PDF is always added as the original: only its pictures are resampled,
  vectors, layers and markups untouched; `tools/test_takeoff_compress.js`).
  And for `takeoff/scanlines.js` (reading the lines of a scanned drawing — "line OCR" — in a worker; unit-tested by
  `tools/test_takeoff_scanlines.js` in plain Node, the app on a scan by `tools/test_takeoff_scan.js`).
  And for `takeoff/slabs.js` (the slab engine: outline, openings, thicknesses, as pure functions; every slab button and sentence goes
  through `slabsRun` → `slabsAgent` in takeoff.js; unit-tested by `tools/test_takeoff_slabcore.js` in plain Node, in the app by
  `tools/test_takeoff_slabs.js`).
  And for `takeoff/schedule.js` (door / window schedules read by their headings, and compared with the plans both ways, as pure functions;
  unit-tested by `tools/test_takeoff_schedule.js` in plain Node, in the app by `tools/test_takeoff_counts.js`).
  And for `takeoff/measure.js` (the measurement engine: geometry and QS formulas, unit-tested by
  `tools/test_takeoff_measure.js` in plain Node), and `takeoff/workbook.js` (the CostX-style Workbook, Costing → Workbook,
  tested by `tools/test_takeoff_workbook.js`).
  And for `takeoff/boq.js` and `takeoff/boq-lib.json` (Costing → BOQ (house format): the office's standard items, Main BOQ +
  Measurement + BOQ Summary + Parameters in Excel; tested by `tools/test_takeoff_boq.js`). The library is built from the
  study of the office BOQs (ARX / GVR / IVORY / EON wording for BOQ No. 1, Askari-11 for BOQ No. 2): words between `** **`
  are bold, `close: true` adds the closing sentence; never add a spec the drawings do not state, never a client-supply line.
  And for `takeoff/request.js` (reads a typed request, English or Roman Urdu, into action, item, floor, what is in and
  out, marks and sizes, and a typical floor's levels; a word with no place becomes one question. Unit-tested by
  `tools/test_takeoff_request.js` with every request in `tools/takeoff_requests.json`: add a misread one there first).
  And for `takeoff/revise.js` (lays a new issue of a sheet on the old one by the grid and tells what was not touched; unit-tested by
  `tools/test_takeoff_revise.js` in plain Node, the tool by `tools/test_takeoff_newissue.js`).
  And for `takeoff/aireader.js` (the optional AI reader: title blocks, legends, schedules and notes on a scan read by Claude as
  text with its place; never rooms, walls or quantities. The person is asked every time before a picture is sent, and that answer is
  never kept. Unit-tested by `tools/test_takeoff_aireader.js` in plain Node, the tool by `tools/test_takeoff_airead.js` with a
  stand-in for the API).
  And for `takeoff/floors.js` (which sheet is which floor's framing, floor heights and slab thickness from a section's levels and
  dimensions, from the plans' own levels and from notes, plans on one sheet told
  apart, the floors per Sft of slab; unit-tested by `tools/test_takeoff_floortable.js` in plain Node).
- The agent's Claude route (`aiSend0` in takeoff.js) only ever adds to a chat: instructions and tools are fixed when a chat
  begins (`aiBegin`), replies go back unchanged, and a changed working rule goes in as a later `system` message
  (`aiRulesNote`). Editing anything already sent makes the API refuse the chat. `tools/test_takeoff_plan.js` checks it, with the
  models' commands (`QS_COMMANDS`), the plan before a large run (`planAsk`) and the look over its own work (`selfCheck`).
- `takeoff/dwg/_framework/` is the second DWG reader (ACadSharp compiled to WebAssembly, ~20 MB), built from
  `tools/takeoff-dwg/ZdDwg.cs` by `tools/takeoff-dwg/build.ps1` (.NET 10 SDK + `dotnet workload install wasm-tools`, git) on
  ACadSharp's own source (v3.8.35 + CSUtilities a6505ab, fetched by the script) with `tools/takeoff-dwg/acadsharp.patch` — a
  block's objects read only once something uses the block (a 53 MB drawing of mostly unused blocks: 668 MB, not over 4 GB); cad.js
  loads its `dotnet.js` with takeoff.js's `?v=`, so bump that `?v=` after a rebuild. It runs in a sandboxed frame of the page,
  never in a worker (Chrome 156 crashes a worker that starts .NET); the frame loads it across origins (Pages sends
  `Access-Control-Allow-Origin: *`; tests add that header). Every DWG LibreDWG reads wrong or in part goes to it.
  `takeoff/clean.js` is loaded with that same `?v=` too (**Clean drawing**, on the bar over the drawing: tells what each CAD object is — grid, dimension, light,
  sofa, wall … — and what each job hides; the agents always read the whole drawing). `tools/test_takeoff_clean.js` checks it.
- **Columns** (Auto tab, `columnsAgent` in takeoff.js, outlines read by `rccFaces` / `rccRuns` in walls.js): columns by size in cft
  (T = the height), RCC walls on their centre lines, caps (beam depth − slab) as their own rows. A condition name must not hold the
  word "slab" unless it is one: `slabHere` and others go by the name. `tools/test_takeoff_rcccolumns.js` checks it.
- **Beams over block walls** (🧱 Block masonry › "Beams over the walls"): the framing plan is laid over the floor plan by the columns both
  show (`planShift` / `planSure` in walls.js; each page's columns are kept in `P.proj.planCols`, page units). Not sure → nothing is taken off
  and the report says why. Their rows are labelled `Beam D/d — <mark>`; anything that reads openings must skip them (`isBeamDed`).
  Beams at full depth (slab 0) cut their widths out of the page's slabs (`beamSlabCut`, rows `beamCut` with `of` = the beam).
  `tools/test_takeoff_beamswalls.js` checks both, and Beam pick.
- When a `takeoff/cad.js` change alters how a DWG / DXF is read or drawn (text placement, geometry,
  layers), raise `CAD_VER` in cad.js too. Each browser keeps the drawing as it was first read and
  only reads it again from the DWG when `CAD_VER` changes, so without it drawings already added keep
  showing the old result (as the MTEXT box centring of #134 did).

- The takeoff agent learns how the team takes off by itself (Auto takeoff › Learned skills, `learn*` in takeoff.js): from rooms
  people measure and what they take off with them, the agent's rooms people delete, and rooms added by hand after it. Kept in
  localStorage `zdTakeoffLearn`, never thrown away (per-project facts). Shared free and automatically: browsers of the published
  site send to the relay topic `learn.topic` in `takeoff/chat.json`; `tools/learn_archive.py` (run by chat-archive.yml) merges them
  into `team-method.json` on the chat-archive branch, read back on start. A copy served anywhere else never sends (tests set
  localStorage `zdTakeoffLearnRelay` = `on`). `tools/test_takeoff_learn.js`; `python tools/learn_archive.py --selftest`.

- Units: a project is in feet (ft, Sft, cft — the default) or metres (`P.proj.units` = `"m"`: m, m², m³), switched any time
  from the units chip beside the scale chip, Settings › General or the palette. Everything is measured and stored in feet either
  way; only what is shown, typed, printed and exported changes (each dimension rounded to the mm in metres). So new code that
  prints a figure with its unit goes through the helpers by `fq` — `fq(v, unit)` + `uL(unit)`, `uLenT(ft)`, `uArea(sft)`,
  `uVol(cft)`, `uLen(ft)` for a bare length — and reads a typed length with `uParse` (a bare number is in the project's units).
  Text for the AI stays in feet. `tools/test_takeoff_units.js`.

# Estimate & Control (`estimate/`)

- Our own estimating, programme and site-control app (what programs like RIB Candy do, in our own code, look and words: never copy
  their name, screens or text). What it does and does not do yet: `docs/estimate-control-status.md`; keep it true.
- No screen code, only arithmetic: `engine.js` (price, programme, money, site), `books.js` (levelling, feasibility, buying, stores, plant, wages,
  accounts), `files.js` (MS Project, Primavera, IFC, comparing two copies of a job). Screens: `ui.js` the grid, dialogs, Excel; `app.js` the
  estimate; `control.js` programme, money, site and reports; `more.js` buying to accounts, jobs together, feasibility, report designer;
  `link.js` what comes from PDF Takeoff, models, programmes, the rate library and other copies. `sample.js` is the made-up practice job (its
  rates say ASSUMPTION). A new script goes into `estimate/index.html` and into `$need` of `tools/estimate-app/build.ps1`.
- Whenever any of its scripts changes, raise the `?v=` on all of them in `estimate/index.html`.
- Tests: `node tools/test_estimate_engine.js` and `tools/test_estimate_more.js` (plain Node); `tools/test_estimate_ui.js` and
  `tools/test_estimate_links.js` (Playwright; they serve the repo themselves; name parts to run only those).
- PDF Takeoff leaves each project's totals by condition and floor in the IndexedDB `zd-takeoff-sums` (`sumsWrite` in takeoff.js, a few seconds after a
  save or on opening); `link.js` reads them. Change the two together.
- Its Rate library button asks the dashboards' password each time, as every page does (never kept; not asked on a trusted computer, read from
  the `TRUSTED` list in `dashboards/index.html`).
- A job is changed only through `ZA.change(label, f)`: that is what undo, the change log and saving hang on.
- The demo: `demo.js` is the window (opens at the start until "Show this at the start" is unticked, once per tab; Demo in the top bar opens
  it again), `demo.mp4` the video, `demo.jpg` its first picture, `demo-data.js` its chapters and captions. The four are made together:
  replace them together, with a new `v` in `demo-data.js`. The video is filmed from the real program by the scripts in
  `D:\CS Code\ZD Estimate demo video` (its README says how); when a screen it shows changes much, film that part again.
- Windows app, offline: `tools/estimate-app/build.ps1` (makes `D:\ZD Estimate`; its window is `tools/autoboq/AutoBOQ.cs` renamed).

# Dashboard password

- The dashboards' password is never saved in any browser and is asked every
  time a page is opened: no unlock flag in sessionStorage / localStorage /
  cookies, and no `type="password"` field or `<form>` for it (a text field drawn
  as dots), so no browser or password manager offers to save or fill it.
- The same for any password an app asks for (e.g. a locked PDF's open
  password): ask each time, never keep it — not in the browser, not in exports.
- Passwords: `123` for Payments on its own (`zameen-developments/?app=pay`), `sa` for everything else
  (the complete Dashboard `?app=all`, `?app=cm`, `?app=ra` (QS Cost Control), `?app=calc`, `?app=prod`, PDF Takeoff, Drawing Tracker, the dashboards list).
  **Estimate & Control (`estimate/`, and its Windows app) has no password**: the owner had it removed on 29-Dec-2026. Do not put it back.
  `zameen-developments/` with no `?app=` opens the start screen that picks one of them.
- PDF Takeoff's friends' link `takeoff/?team` asks a **username + password** per friend instead of `sa`
  (checked against `takeoff/users.json`: salted PBKDF2-SHA256 hashes only, never a plain password). The owner
  adds / removes them in Settings › Team logins, which saves users.json to main with a GitHub token asked
  when saving (kept only while the page is open) or downloads it. The team view hides backups, Recover,
  Settings › Backup & reset and the links to the other ZD pages. `tools/test_takeoff_team.js` checks it.
- **Login switched off for now** (owner, 1-Nov-2026: "temporary off, I'll say when to turn it on"): `takeoff/users.json`
  has `"open": true`, so `takeoff/?team` opens with no username / password, as a **Guest** (a friend's kept login
  still signs in; Sign in stays offered; guests' Feedback → WhatsApp). To turn the login back on: set `"open": false`
  (or Settings › Team logins › Ask for a login, Save to the site) — open guest pages ask within 5 minutes.
  Each guest's visit is counted: a random id per browser (localStorage `zd-visitor`) posted to the relay topic
  `v-` + the chat topic on open and every 20 min in view, with the device; the IP address and place (get.geojs.io)
  sealed for chat.json's owner RSA key. `tools/activity_archive.py` sums them into takeoff-activity.json `guests`;
  the owner sees them in Settings › Team logins › Guests (place / IP opened with the Inbox password `sa`).
  Exception asked for by the owner: a friend stays signed in on their computer until **Sign out** (localStorage
  `zd-team-login`: username, a sign-in id and the chat key — never the password; checked against `c` each time, so a new
  password or a removed user asks again). **One computer / browser at a time per login:** each sign-in is announced (HMAC
  from the chat key) on the chat relay's topic `"s-" + topic`, renewed every 20 min while open and held for 2 h; another
  browser is refused while it is held, and a browser that was taken over after that is signed out. A new password frees it.
  Those sign-in announcements also give the owner's Settings › Team logins its **daily active users** (14-day bars, per user:
  today, last active, days used): `tools/activity_archive.py` sums them per user and day (Pakistan time) every half hour into
  `takeoff-activity.json` on the `chat-archive` branch (`tools/test_activity_archive.py`); the page adds the relay's newer ones.
- Feedback chat: friends' **Feedback** button ↔ the owner's **Inbox** (top bar). No server of our own: messages are events on
  the free relay ntfy.sh (topic in `takeoff/chat.json`; it keeps them 12 h), copied every half hour by
  `.github/workflows/chat-archive.yml` (`tools/chat_archive.py`) to `takeoff-chat.jsonl` on the `chat-archive` branch, read back
  from there. Text is sealed in the browser (AES-GCM per friend from their chat key; the chat key goes to the owner sealed for
  the RSA key in chat.json, whose private half is locked with the Inbox password, `sa`). The Inbox trusts a friend only when
  SHA-256(chat key) = `c` in users.json (PBKDF2(password, salt + ":chat")); every new login needs `c`. Empty relay → WhatsApp.
  `tools/test_takeoff_chat.js` runs it against a stand-in relay.
- One exception, asked for by the owner: a **trusted computer** (the owner's laptop) is never asked, on any
  page. Its browser keeps a random key in localStorage `zd-trusted-computer`; every page with a lock
  (zameen-developments, takeoff, dashboards, drawing-tracker) lists only the key's SHA-256 in `TRUSTED` —
  keep that list the same on all four. The key is set by opening `zameen-developments/#trust=<key>` once
  (the key never goes in the repo) and removed with the start screen's "Ask on this computer too". The
  password itself is still never stored. To trust another computer, add its key's hash to all four lists.
- Browser tests type the password in with `tools/zd_unlock.js`;
  `tools/test_lock.js` checks the lock on every page.

# Auto-update (no Ctrl + F5)

- Every page carries `<html … data-zd-build="__ZD_BUILD__">`; the deploy (`tools/stamp_build.py` in
  `deploy-pages.yml`) writes a hash of each page's own file there and lists them all in `version.json`.
  A copy older than the published one loads the new one by itself when the page is opened or its tab is
  shown again (never while you are on it: then a bar offers Reload), once per version.
- The setting "Load new versions by itself" is one for every page (localStorage `zd-auto-update` = `0` when
  off): Takeoff Settings › General, the Zameen Developments start screen, the dashboards list, the bar.
- zameen-developments, dashboards, drawing-tracker and estimate share the same inline `ZD auto-update` script (keep
  them the same, only `PAGE` differs); PDF Takeoff's is `verCheck` in takeoff.js. A new page gets the
  attribute and that script too. `tools/test_autoupdate.js` checks them.

# Windows app (`app/`)

- `app/ZD-Takeoff.exe` (friends: opens `takeoff/?team`) and `app/ZD-Takeoff-Pro.exe` (owner: the full app) are
  built from `tools/takeoff-app/App.cs` by `tools/takeoff-app/build.ps1` (Windows' own csc, WebView2 inside the
  .exe). They load the live site, so a takeoff change needs no new .exe; rebuild only when App.cs changes.

# AutoBOQ (`tools/autoboq/`, the user's `D:\AutoBOQ`)

- AutoBOQ = PDF Takeoff opened as `takeoff/?autoboq` (its start screen leads with New BOQ from drawings / from my calculation /
  Calculation template; no links to the other ZD pages), as a Windows app that runs **offline from one folder**:
  `tools/autoboq/build.ps1 [-Out D:\AutoBOQ] [-FromGitHub]` copies `takeoff/` (+ `zameen-developments/index.html` for the rate
  library) into `<Out>\app`, downloads every jsDelivr library the code loads into `app\takeoff\lib\npm` and points the code at
  them (it counts its changes and stops when the takeoff loads a library another way: then update the script), and builds
  `AutoBOQ.exe` from `tools/autoboq/AutoBOQ.cs` (WebView2 serving `app\` at `https://autoboq.example/`, projects in `<Out>\data`,
  files saved through Windows' Save dialog, `--trust=<key>` / `--untrust` for the trusted-computer key). `data\` and `Output\`
  are never touched. `Update AutoBOQ.cmd` in the folder rebuilds from GitHub's main branch.
- A new CDN library in takeoff.js / cad.js (or a new file one of them loads) needs its files listed in build.ps1's switch.
- The calculation workbook import and template live in `takeoff/boq.js` (Import workbook, Template); a row goes only to the item
  its workbook names (key, `[key]`, or number; a number in both BOQs told apart only by the block's own description) — never by
  word likeness. `tools/test_takeoff_autoboq.js` checks the start screen, the template, the three workbook layouts and a round
  trip of the exported Measurement sheet.
