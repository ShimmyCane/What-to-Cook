# What to Make — Claude Code pointer

Called What to Cook until 2026-12-23. The repo, web address, `wtc_` tables, `WTC` and `wtc.` storage keys keep the old letters on purpose: changing them would break bookmarks and saved data.

Purpose: a family home inventory, kitchen first. **Record** what is in stock, track its **decay** and **usage**, and **restock** it. Recipes, Prep and Week read the same stock.

- Design: `schematic.md` (current state). To do: `todo.md`.
- Research: `research/`. The visual home inventory (Shelves) is built, 0.11.0; its design is `research/visual-inventory/design.md`. Still to run: the unit tidy-up, `supabase/tidy_units.sql`.
- Decisions: `convo/convo v1.2.md` is the latest. Never compact or edit older ones; start a new version instead.
- Folders named `02 Refs/` and `04 AI/` in older notes are in the `ShimmyCane/Index` repo, not here.
- Notes between repos: table `mc_repo_notes` in the family database (`repo` = who should read it). At the start of a session, read open notes for `What-to-Cook`; reply and set `status`. Say who is writing. Nothing about a person.
- Database: Family project (`twvqvutrcobedvuhnzxq`), tables `wtc_*`, live. Structure: `supabase/schema.sql`.

- Things to remember (returns, sizes, habits, lessons learned): the `remember` skill. At the start of a session, read the open ones; when corrected or told something lasting, save it without being asked.

Rules:
- This repo is public. Pantry, recipes, photos, transcripts and calories stay in Supabase or on the device, never here: no family names, no kitchen contents. Calories are health data. Read them from the database.
- A new table is readable only by the family: policy on `public.family_role() is not null`, never `using (true)`.
- No secret keys in browser code. The publishable key only.
- Database changes: the owner gave standing permission on 2026-12-23. Change this app's `wtc_*` tables and data through the connector without asking, and say what changed. Ask first before deleting anything or doing what cannot be undone, and before touching another app's tables. Make the same change in `supabase/schema.sql`.
- `js/stock.js` and `js/parse.js` are pure: no page, no storage, no network. Stock rules go in `stock.js`, with a test.
- Every change to an amount goes through the ledger (`WTC.log` in `js/core.js`, or a `wtc_checkins` row from SQL). Usage is learned from it.
- New version: change it in `js/config.js`, the `?v=` links in `index.html` and `foods.html`, and add a line to `js/content.js`. A test checks this.

Run: serve the folder (`python3 -m http.server`) and open it; opened as a file, the recipes do not load. Test: `node --test` (no install).
