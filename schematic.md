# What to Make — Schematic

A family home inventory, kitchen first: one record of what is in the house, and four things done with it.

    RECORD            USE                   DECAY                RESTOCK
    🎙️ Add        →   Used / finished   →   shelf life left  →   running out → 🛒 list
    memo, typed       tossed, recount       use soon             bought → 📦 put away
       ▲                                                                     │
       └─────────────────────────────────────────────────────────────────────┘

Tabs: **Shelves** (start), **List**, **Add**, **Restock**, **Cook** (Recipes, Prep, Week), **Remember**. Cook only reads the stock. Status: live on GitHub Pages, version in `js/config.js`.

## The record

Three tables hold everything. Rates, forecasts, pictures and suggestions are worked out from them each time and never saved.

- **`wtc_storage`: the places.** A fridge, a cabinet, the attic: a name, a type and its shelf names. Added, renamed and removed in the app.
- **`wtc_items`: the lines.** One row per thing, expiry date and place (`storage_id`, `shelf`, `position`). The database enforces this for lines in stock. A line with no `storage_id` shows in the default place for its `stored_location`. `kind` is `dry`, `wet`, `supply` (used up, never an ingredient), `tool` (kept) or `space`. `keep_quantity` is how much to have on hand, `full_quantity` what a full one holds, `decay_curve` how it goes off. Rows are never deleted: they end as `eaten`, `used_up` or `tossed`.
- **`wtc_checkins`: the ledger.** What happened to each line, append-only. `quantity_used` is the amount, in the line's unit.

| What someone does | Ledger row | Line |
|---|---|---|
| **Used some** | `ate`, amount | quantity goes down; at zero, `used_up` |
| **Used up** | `ate`, all of it | `eaten` |
| **Tossed** | `tossed`, what was left | `tossed` |
| **Still here? Yes** | `kept` | not asked again for 7 days |
| Lower amount (panel, List, Add) | `ate`, the difference (recount) | new count |
| Higher amount, or another unit | `kept` (no use) | new count |
| Put away, same line | none, except what a set rate says went | bought amount is added |
| Move (Arrange, Move, remove a place) | none: moving is not using | new place and shelf; onto the same thing, the two add up |

## Remember

Returns, sizes and lessons learned are rows of `wtc_notes` with `page` = `remember:todo`, `remember:fact` or `remember:lesson`: the first line of `text` is the title, the rest the detail. `status` is `open` or `done` (done, or no longer true). The app shows them in their own tab and leaves them out of the improvement notes. Claude records and reads them with the `remember` skill.

## The rules (`js/stock.js`)

**Decay.** A dated line loses its shelf life steadily (`linear`) or slowly at first (`quadratic`). Fridge items without a date get one on entry from the food list (`wtc_foods.fridge_days`), marked as a guess. *Use soon* is three days or fewer to the date, or past it. The freshness word only counts for lines without a date. The bar in a thing's panel is the share of shelf life left.

**Usage.** Rate = the amount used in the last 60 days ÷ the days the food was in the kitchen (at least 7). Same food name and same unit only. *Eats per day*, typed by hand, replaces the learned rate and counts down by itself; *ate more / about right / ate less* corrects it.

**Restock.** Food and supplies (not tools) are suggested when:
- it was finished in the last 60 days and none is in stock (not if the last of it was tossed),
- 7 days or fewer are left at its rate (lines past their date do not count), or
- it is marked "running low", or its quantity is 0, or
- it is low or out against its number to keep.

The suggested amount covers 14 days, or is the last quantity if there is no rate yet. The numbers are in `RULES` at the top of `stock.js`.

**Still here?** A line is asked about when its date has passed, the use rate says none is left, or nobody has confirmed it for 90 days (undated food and supplies) or 365 (tools). Nothing is removed without an answer.

**The picture.** The shape is guessed from unit, name and category (`js/shape.js`) unless `shape` is set; height of colour is how full; dashed outlines go up to the number to keep.

**Limits.** Foods match by exact name, so "Eggs" and "Eggs, brown" learn separately. Units are free text and are never converted.

## Code

Plain scripts, no build step, loaded in this order by `index.html`:

| File | What it does |
|---|---|
| `js/config.js` | Version, database address, publishable key |
| `js/util.js` | Device storage, ids, error log, elements |
| `js/db.js` | Database client: sign-in, select, upsert, patch, remove |
| `js/stock.js` | Stock maths (pure, tested) |
| `js/parse.js` | Typed, spoken or pasted words → rows; kind and place guesses (pure, tested) |
| `js/recipelib.js` | Recipe maths: pantry match, difficulty |
| `js/merge.js` | Latest change wins (pure, tested) |
| `js/sprites.js`, `js/shape.js` | The little pictures and furniture; which shape a name gets (pure, tested) |
| `js/core.js` | Shared state, the ledger, events, tabs, panels |
| `js/content.js` | Version log, to-do and page links shown in Settings |
| `js/sync.js` | Pull and push |
| `js/pantry.js` | What is done to a line (`WTC.act`); draws nothing |
| `js/shelves.js`, `arrange.js`, `list.js` | Shelves, moving things, the table |
| `js/capture.js`, `restock.js`, `recipes.js`, `plan.js`, `remember.js`, `settings.js` | The other screens |
| `js/app.js` | Start-up |

`foods.html` is the food list (fridge days per food). `recipes.html` only redirects old links. `data/` holds the starter recipes, breakfasts and cuisines: public content, not the family's.

`shelves.css` styles the shelves, `style.css` the rest. Everything must work in Safari on iOS 12; `tests/old-safari.test.js` checks it.

Screens talk through events (`pantry` when stock changes, `tab:<name>` when a tab opens).

## Sync

The device copy is written first, so everything works offline and signed out. When signed in, places go up first, then lines and the ledger; the rest comes down at start and when an open page is looked at again. **The latest change wins**, whichever side it is on; a change that lost is listed in Settings (the last 100, this device). Every row carries its own id, so sending one twice never makes a second. A refused row is reported and skipped; without a connection, everything waits.

Row-level security: only logins in `family_user_roles` (`supabase/lock_to_family.sql`); `anon` has no access. Family names are read from `family_members`. The other `wtc_*` tables (plan, trials, votes, food log, journal, photos) exist but no screen uses them yet.
