# What to Cook — Claude Code pointer

Purpose: a family kitchen inventory. **Record** what is in stock, track its **decay** and **usage**, and **restock** it. Recipes, Prep and Week read the same stock.

- Design: `schematic.md` (current state). To do: `todo.md`.
- Research: `research/`. The next step, a visual home inventory, is designed in `research/visual-inventory/`; not built yet.
- Decisions: `convo/convo v1.2.md` is the latest. Never compact or edit older ones; start a new version instead.
- Folders named `02 Refs/` and `04 AI/` in older notes are in the `ShimmyCane/Index` repo, not here.
- Database: Family project (`twvqvutrcobedvuhnzxq`), tables `wtc_*`, live. Structure: `supabase/schema.sql`.

Rules:
- This repo is public. Pantry, recipes, photos, transcripts and calories stay in Supabase or on the device, never here: no family names, no kitchen contents. Calories are health data. Read them from the database.
- A new table is readable only by the family: policy on `public.family_role() is not null`, never `using (true)`.
- No secret keys in browser code. The publishable key only.
- Database SQL is pasted by hand. Do not run `apply_migration` unless the owner asks. Make the same change in `supabase/schema.sql`.
- `js/stock.js` and `js/parse.js` are pure: no page, no storage, no network. Stock rules go in `stock.js`, with a test.
- Every change to an amount goes through the ledger (`WTC.log` in `js/core.js`, or a `wtc_checkins` row from SQL). Usage is learned from it.
- New version: change it in `js/config.js`, the `?v=` links in `index.html` and `foods.html`, and add a line to `js/content.js`. A test checks this.

Run: serve the folder (`python3 -m http.server`) and open it; opened as a file, the recipes do not load. Test: `node --test` (no install).
