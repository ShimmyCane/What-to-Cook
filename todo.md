# What to Make — To do

Open items only. What was built is in the version log (`js/content.js`); decisions are in `convo/`. Notes are marked done only after the owner confirms.

## Waiting on the owner: the app

- [x] Shelves mockup: looked at and answered (`convo/convo v1.2.md`). The build follows `research/visual-inventory/build-plan.md`.
- [x] Shelves database change applied 2026-12-23 (`supabase/shelves.sql`); a copy from before is in schema `wtc_backup`.
- [x] Unit tidy-up (`supabase/tidy_units.sql`) run when 0.11.0 was published; a copy from before is in schema `wtc_backup`.
- [ ] Try 0.11.0 on the oldest iPad; reload any device that still had the old page open.
- [ ] **Try Shelves on the old iPad and iPhone** (0.11.0): open a place, tap a thing, drag one in Arrange, type a few rows in List. It was checked only in a new browser.
- [ ] **Security:** turn off new sign-ups in the Supabase dashboard. (The family-only lock on the `wtc_` tables was applied 2026-12-22.)
- [ ] **Old names and lists** are still in git history. The repo stays public; decide whether to rewrite history.
- [ ] **Try the inventory loop on a phone** (now on Shelves): Used some, Restock, Put away. Then answer the three questions in `convo/convo v1.0.md`.
- [ ] **Clear the lines past their date** in Use soon. Finished or tossed, so the record is true again.
- [ ] **Test the recipe book** on a phone or iPad (Settings → Pages → Recipe book): the flip, the filters, and whether the starter recipes fit the family.
- [ ] **Recipe book questions** (convo v0.8): should everyone in the family edit recipes and add scores, or only read and tap a score? Which small logo for each person? Show me a flip-card example you like.
- [ ] **Try 0.9.0 on a phone** (convo v0.9): shelves, list view, Prep tab, Week tab. Correct the flourishes and difficulty on the cards.
- [ ] **Substitutions file** (`substitutions.json`): research later; yellow check on recipes after that.
- [ ] **Choose the first cuisines** to start from the cuisine library, and move them to "in the book".
- [ ] **Food journal** (convo v0.3, questions 4–8): app name, cuisine list or free tags, restaurant fields, brand links to pantry items, kids' access.
- [ ] **Owner-only calorie log:** decide first. It needs `04 AI/Supabase/platform_owner.sql` pasted before any owner-only rule.

## The kitchen

Kitchen to-dos are in the database: ⚙️ → Notes log (page `kitchen`), when signed in.

## Claude to build (once decided)

- [ ] **Cooking logs ingredients as used.** Needs amounts per recipe.
- [ ] **One name per food:** a `food_id` on `wtc_items`, so brands and sizes share one usage rate (SQL paste).
- [ ] **Recipe trials to the database:** `wtc_recipe_trials` with a `difficulty` column (SQL paste). On the device until then.
- [ ] **Week plan to the shopping list:** send what the chosen dinners are missing.
- [ ] **Reminders for food about to expire.** Use soon does this for now.
- [ ] **Cuisine library** (`data/cuisines.json`, not used by the app yet): database table or file.
