# Build plan for the agents

Start after the owner has looked at the screenshots and answered `convo/convo v1.2.md`. Read `CLAUDE.md`, then [design.md](design.md). The [mockup](mockup/) is the picture to match; lift its code, do not link to it.

Each agent works on its own branch and touches only the files listed. Waves run in order.

| Wave | Agent | Owns | Delivers | Done when |
|---|---|---|---|---|
| 1 | **A. Record** | `supabase/shelves.sql` (new), `supabase/schema.sql`, `js/stock.js`, `js/shape.js` (new, pure), their tests | New table and columns; `isConsumable`; drawable state of a line (containers, level, low, out); shape and fill words guessed from free text | `node --test` passes; old lines with no new fields still give a picture |
| 1 | **B. Art** | `js/sprites.js`, `shelves.css` (new), `tests/sprites.test.js` | The shapes and furniture from the mockup | Every shape draws full, part, empty; every guessed shape exists |
| *gate* | **Owner** | | Pastes `supabase/shelves.sql` | The app must not send new columns before they exist: rows would be refused |
| 2 | **C. Shelves** | `js/shelves.js` (new), `index.html`, `js/core.js`, `js/sync.js`, `js/pantry.js`, `js/config.js`, `js/app.js` | Shelves, one place, thing panel, add a place; storage syncs; adds the script tags for D and E with empty files | Signed out and signed in both work; every amount change is in the ledger |
| 3 | **D. Arrange** | `js/arrange.js` | Drag with edge scrolling, tap-tap, undo, move to another place, the move rules | Both ways move a thing at 390 px; undo restores; move rules tested |
| 3 | **E. List and Add** | `js/list.js`, `js/capture.js`, `js/parse.js`, `tests/parse.test.js` | The table; Add and Put away land things on a shelf; supply and tool words | A supply never appears in Prep or Week |
| 4 | **F. Check** | `js/content.js`, `todo.md`, `schematic.md`, version links | Review, version 0.11.0, screenshots at 390 and 768 | No sideways scroll, no page errors, no household data in the repo |

## Every agent

- The repo is public: sample data only, never rows from the database.
- Do not run `apply_migration`. SQL is pasted by the owner.
- No build step, no libraries.
- Touch targets 48 px or more. (The mockup's shelf `+` and **Put here** are smaller; fix this.)
- Report what was not checked: a real phone or iPad, a live sign-in.
