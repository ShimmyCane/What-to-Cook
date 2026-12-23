# Build plan for the agents

Started 2026-12-23. Read `CLAUDE.md`, then [design.md](design.md). The [mockup](mockup/) is the picture to match; lift its code, do not link to it.

Waves run in order. Agents in one wave touch only their own files.

| Wave | Agent | Owns | Delivers | Done when |
|---|---|---|---|---|
| 1 | **A. Record** | `supabase/shelves.sql` (new), `supabase/schema.sql`, `js/stock.js`, `js/merge.js` (new, pure), `tests/stock.test.js`, `tests/merge.test.js` | Table, columns, starting places; `isConsumable`; decay curves; what to ask "still here?" about; the drawable state of a line (containers, level, low, out); latest-wins merge with a clash list | SQL runs twice cleanly on a local Postgres, then `tidy_units.sql` runs; `node --test` passes; a line with no new fields still gives a picture |
| 1 | **B. Art** | `js/sprites.js`, `js/shape.js` (new, pure), `shelves.css` (new), `tests/sprites.test.js`, `tests/shape.test.js`, `.claude/skills/draw-new-things/SKILL.md` | The mockup's shapes and furniture, plus shapes for attic, cleaning, garden, craft and medicine things; a shape guessed from free text; how Claude draws new ones later | Every shape draws full, part, empty; every guessed shape exists; runs on iOS 12 |
| 2 | **C. Shelves** | `js/shelves.js` (new), `index.html`, `js/core.js`, `js/sync.js`, `js/pantry.js`, `js/config.js`, `js/app.js`, `js/settings.js` | Shelves, one place, thing panel, add a place, "still here?"; the tabs with Cook; places sync; latest-wins sync with the clash log; script tags for D and E with empty files | Signed out and signed in both work; every amount change is in the ledger |
| 3 | **D. Arrange** | `js/arrange.js` | Drag with edge scrolling, tap-tap, undo, move to another place, the move rules; touch events for old Safari | Both ways move a thing at 390 px; undo restores; move rules tested |
| 3 | **E. List and Add** | `js/list.js`, `js/capture.js`, `js/parse.js`, `tests/parse.test.js`, `.claude/skills/new-purchase/SKILL.md` | The table; typing or pasting rows, placeholders included; Add and Put away land things on a shelf; supply and tool words | A supply never appears in Prep or Week |
| 4 | **F. Check** | `style.css`, `js/content.js`, `todo.md`, `schematic.md`, version links, `tests/old-safari.test.js` | Review; the whole app safe for iOS 12, with a test that keeps it so; version 0.11.0; screenshots at 390 and 768 | No sideways scroll, no page errors, no household data in the repo |

**Before publishing:** `supabase/shelves.sql` must be applied to the live database, with the owner's yes. The app must not send new columns before they exist: rows would be refused. Then `supabase/tidy_units.sql`.

## Every agent

- The repo is public: invented sample data only, never rows from the database.
- Do not touch the live database. No `apply_migration`, no writes.
- No build step, no libraries. Do not commit; the session that started you does.
- Touch targets 48 px or more. (The mockup's shelf `+` and **Put here** are smaller; fix this.)
- Older Safari: see "Older iPads and iPhones" in the design.
- Report what was not checked: a real phone or iPad, a live sign-in.
