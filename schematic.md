# What to Cook — Schematic

A family kitchen inventory: one record of what is in the house, and four things done with it.

    RECORD            USE                   DECAY                RESTOCK
    🎙️ Add        →   Used / finished   →   shelf life left  →   running out → 🛒 list
    memo, typed       tossed, recount       use soon             bought → 📦 put away
       ▲                                                                     │
       └─────────────────────────────────────────────────────────────────────┘

Recipes, Prep and Week only read the stock. Status: live on GitHub Pages, version in `js/config.js`.

## The record

Two tables hold everything. Rates, forecasts and suggestions are worked out from them each time and never saved.

- **`wtc_items`: the lines.** One row per food, expiry date and place. Same name, date and place is the same line; a new date is a new line. The database enforces this for lines in stock. Rows are never deleted: they end as `eaten`, `used_up` or `tossed`.
- **`wtc_checkins`: the ledger.** What happened to each line, append-only. `quantity_used` is the amount, in the line's unit.

| What someone does | Ledger row | Line |
|---|---|---|
| **Used** (any amount) | `ate`, amount | quantity goes down; at zero, `used_up` |
| Swipe left, **Finished it** | `ate`, all of it | `eaten` |
| Swipe left, **Tossed** | `tossed`, what was left | `tossed` |
| Swipe right, remain | `kept` | leaves Use soon until tomorrow |
| Lower quantity in Details or a new list | `ate`, the difference (recount) | new count |
| Higher quantity | none (a correction) | new count |
| Put away, same line | none | bought amount is added |

## The rules (`js/stock.js`)

**Decay.** Fridge items without a date get one on entry from the food list (`wtc_foods.fridge_days`), marked as a guess. *Use soon* is three days or fewer to the date, or past it. The freshness word only counts for lines without a date. The bar on a card is the share of shelf life left.

**Usage.** Rate = the amount used in the last 60 days ÷ the days the food was in the kitchen (at least 7). Same food name and same unit only. *Eats per day*, typed by hand, replaces the learned rate and counts down by itself; *ate more / about right / ate less* corrects it.

**Restock.** A food is suggested when:
- it was finished in the last 60 days and none is in stock (not if the last of it was tossed),
- 7 days or fewer are left at its rate (lines past their date do not count), or
- it is marked "running low", or its quantity is 0.

The suggested amount covers 14 days, or is the last quantity if there is no rate yet. The numbers are in `RULES` at the top of `stock.js`.

**Limits.** Foods match by exact name, so "Eggs" and "Eggs, brown" learn separately. Units are free text and are never converted.

## Code

Plain scripts, no build step, loaded in this order by `index.html`:

| File | What it does |
|---|---|
| `js/config.js` | Version, database address, publishable key |
| `js/util.js` | Device storage, ids, error log, elements |
| `js/db.js` | Database client: sign-in, select, upsert, patch, remove |
| `js/stock.js` | Stock maths (pure, tested) |
| `js/parse.js` | Spoken or typed list → draft items (pure, tested) |
| `js/recipelib.js` | Recipe maths: pantry match, difficulty |
| `js/core.js` | Shared state, the ledger, events, tabs, panels |
| `js/content.js` | Version log, to-do and page links shown in Settings |
| `js/sync.js` | Pull and push |
| `js/pantry.js`, `capture.js`, `restock.js`, `recipes.js`, `plan.js`, `settings.js` | The screens |
| `js/app.js` | Start-up |

`foods.html` is the food list (fridge days per food). `recipes.html` only redirects old links. `data/` holds the starter recipes, breakfasts and cuisines: public content, not the family's.

Screens talk through events (`pantry` when stock changes, `tab:<name>` when a tab opens).

## Sync

The device copy is written first, so everything works offline and signed out. When signed in, unsent rows go up and the rest comes down at start. Unsent rows always win over pulled ones. Every row carries its own id, so sending one twice never makes a second. A refused row is reported and skipped; without a connection, everything waits.

Row-level security: only logins in `family_user_roles` (`supabase/lock_to_family.sql`); `anon` has no access. Family names are read from `family_members`. The other `wtc_*` tables (plan, trials, votes, food log, journal, photos) exist but no screen uses them yet.
