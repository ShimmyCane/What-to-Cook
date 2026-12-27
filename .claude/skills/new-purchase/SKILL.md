---
name: new-purchase
description: Add new shopping purchases and count corrections to the family pantry (wtc_items in the Family Supabase project). Use when the user says "new purchase", "update inventory", or describes what they bought or counted.
---

# New purchase: update the home inventory

Turns a shopping trip (typed list, Apple Voice Memo transcript, or photo of a receipt) into rows in `public.wtc_items` in the Family Supabase project (`twvqvutrcobedvuhnzxq`). Pantry data is private: never write it to this public repo, commit files of it, or paste it into a URL, header or commit message.

## Steps

1. **Read the input.** Accept what the user gives: a list, a transcript, or a receipt photo. Note the purchase date (default: today, or the date the user says).
2. **Draft the rows.** For each item, work out:
   - `name`: short and specific, with the brand where given (e.g. "Eggs", "Oat milk"). If the thing was had before, reuse that exact name: usage is learned per name and unit.
   - `quantity` and `unit`: a number and a plain unit (bottle, bag, box, roll, gallon, lb). Use `null` when the count is not given, and say so in `notes`. A size is not a unit.
   - `size_label`: the size of one, when given (e.g. "1 L", "24 oz"). Blank otherwise.
   - `kind`: `wet` for fridge and freezer food and liquids, `dry` for other food, `supply` for what gets used up but is not food (soap, detergent, toilet paper, batteries, light bulbs, pet food), `tool` for what is kept (a hammer, a pan), `space` for room itself. A supply entered as food would be offered as an ingredient. When updating a line, leave its `kind` as it is unless the user says it is wrong.
   - `category`: a short label such as dairy, meat, produce, bakery, frozen, cleaning, bath.
   - `storage_id` and `shelf`: where it goes. Read `wtc_storage` (`id`, `name`, `type`, `shelves`); `shelf` is the index in `shelves`, 0 is the top. `position` orders things along the shelf: one more than the largest there. A place or shelf that does not exist yet can be added to `wtc_storage` once the user has agreed to it in the draft.
   - `stored_location`: follows the place's `type`: `fridge`, `freezer` or `pantry`, and `other` for every other type. Without a place, pick one of those four and leave `storage_id` null.
   - `tracking`: `priority` (default) or `low` (lower-priority list).

   **Bought again:** look up the latest line with the same name, in stock or not (`order by updated_at desc`), and copy to the new line its `kind`, `category`, `unit`, `storage_id`, `shelf`, `position`, `shape`, `size_label`, `full_quantity`, `keep_quantity` and `decay_curve`. Copy `size_label`, `full_quantity` and `keep_quantity` only when the unit is the same. What the user says now wins over the old line.
3. **Show the draft and wait for a yes.** List the rows, with place and shelf, and any open questions (place, fresh or frozen, unknown counts, names to confirm). Write nothing until the user confirms. This matches the app's rule that nothing is saved without a tick, and it still applies although database changes are otherwise allowed (see Rules).
4. **Check for duplicates.** The database enforces one in-stock row per (lower-cased name, expiry date, `stored_location`, `storage_id`). Query for existing rows with `status = 'in_stock'` and a similar name first. If one exists, do not insert a second row: a purchase **adds** to its quantity, a count **replaces** it. Set `counted_on` either way.
5. **Write in one transaction.** Use `mcp__Supabase__execute_sql` (or the Supabase connector's equivalent) with `begin; ... commit;`. Set these fields on every new row:
   - `status = 'in_stock'`, `source = 'manual'`, `quality = 'new'`
   - `purchased_on` = the purchase date
   - `counted_on` = today
   - `notes` = where it came from (e.g. "<store>, <date>") plus anything unknown
   - `raw_text` = the line as the user wrote it
   Leave `id`, `created_at` and `updated_at` to the database defaults, and set `updated_at = now()` on every update.
6. **Counts and use.** When the user gives a current count for something in stock, update `quantity`, `unit` and `counted_on = today`. Do not change `purchased_on`. If the count is lower in the same unit, or the user says something was used, finished or tossed, also insert a ledger row in the same transaction, or the app will not learn from it: `wtc_checkins (item_id, action, quantity_used, note)` with `action` = `ate` or `tossed`, `quantity_used` = the amount that went (old minus new), `note` = `by <who> (recount)`. A fix to a wrong count gets no ledger row.
7. **Shopping list.** Offer to delete the bought things from `wtc_shopping`; those rows are temporary.
8. **Remember.** Something on the receipt to be returned, or a lesson from the trip, is not stock: record it with the `remember` skill.
9. **Verify.** Read the rows back by `purchased_on = <date>` and by the names updated. Compare them with the draft and report any mismatch. Use the REST read on `wtc_items` if the connector is unavailable.
10. **Report.** Say how many rows were added, how many were updated, and what is still open (counts not given, places to confirm, names to check).

## Rules

- Calories and health-related items are private data: record the product and quantity only, with no advice.
- Never delete stock or ledger rows. To use something up, set `status` to `eaten` or `tossed` only when the user says so, with its ledger row.
- The owner gave standing permission on 2026-12-23 (see `CLAUDE.md`): change this app's `wtc_*` tables and data through the connector without asking, and say what changed. Ask first before deleting anything or doing what cannot be undone, and before touching another app's tables. A schema change also goes into `supabase/schema.sql`. For new purchases, keep the draft step above.
- Do not run `supabase` CLI commands or write files into this repo for pantry data. The scratchpad is fine for drafts.
