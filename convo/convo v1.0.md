# What to Cook — Convo v1.0

**Project:** What to Cook
**Round:** 10. The owner, 2026-12-22: review the repo; it is turning into a record, inventory and tracking framework; then track usage, decay and reordering; streamline the repo and clean up the code.

## What the review found

1. **Usage was not being tracked.** The guess needed "eats per day" typed on each card, and no line in the database had it. Check-ins had an amount column that nothing filled.
2. **Check-ins stayed on the phone that made them.** They were sent but never read back.
3. **No reordering.** `wtc_shopping` existed but was empty and had no screen.
4. **Two rules for "use soon".** Kitchen used the date only; recipes also used the freshness word.
5. **Sync could lose or block edits.** An edit made while a sync ran could be marked as sent; one refused row stopped all the rows after it.
6. **Old files.** Two generated review pages, an archived SQL file, five SQL files for one live schema, and a schematic that still said "not applied".

## Decisions I made (say if you want them changed)

- **No database change.** The columns needed were already there.
- **The rate is learned** from logged amounts. "Eats per day" stays as an override for things nobody taps for.
- **Lowering a quantity counts as used.** Fixing a typo downwards is therefore logged as use.
- **Restock numbers:** suggest at 7 days left, buy for 14 days, learn from 60 days.
- **Tossed food is not suggested again.** Finished food is.
- **Put away goes through the Add check**, so nothing enters stock without its tick.
- **Removed:** `foods_summary.html`, `review.html`, `supabase/archive/`, `test_001_what_to_cook.sql` (it tested a copy of the rules, not the tables). The five SQL files are now `supabase/schema.sql`. All are in git history.

## Questions for the owner

1. Do 7 days' warning and 14 days' supply fit how you shop?
2. Should *Cooked it today* on a recipe log its ingredients as used? It would need amounts per recipe.
3. Should one food keep one name across brands and sizes (link stock lines to the food list)? It would make learned rates better, and needs a column.
