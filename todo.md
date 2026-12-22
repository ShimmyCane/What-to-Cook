# What to Cook — To do

Open items only. What was built is in the version log (`js/content.js`); decisions are in `convo/`. Notes are marked done only after Jimmy confirms.

## Waiting on Jimmy: the app

- [ ] **Try the inventory loop on a phone** (0.10.0): Used, Restock, Put away. Then answer the three questions in `convo/convo v1.0.md`.
- [ ] **Clear the lines past their date** in Use soon. Finished or tossed, so the record is true again.
- [ ] **Test the recipe book** on a phone or iPad (Settings → Pages → Recipe book): the flip, the filters, and whether the starter recipes fit the family.
- [ ] **Recipe book questions** (convo v0.8): should Athena and Felix edit recipes and add scores, or only read and tap a score? Which small logo for each person? Show me a flip-card example you like.
- [ ] **Try 0.9.0 on a phone** (convo v0.9): shelves, list view, Prep tab, Week tab. Correct the flourishes and difficulty on the cards.
- [ ] **Substitutions file** (`substitutions.json`): research later; yellow check on recipes after that.
- [ ] **Choose the first cuisines** to start from the cuisine library, and move them to "in the book".
- [ ] **Food journal** (convo v0.3, questions 4–8): app name, cuisine list or free tags, restaurant fields, brand links to pantry items, kids' access.
- [ ] **Owner-only calorie log:** decide first. It needs `04 AI/Supabase/platform_owner.sql` pasted before any owner-only rule.

## Waiting on Jimmy: the kitchen

- [ ] **Freezer: full look.** Older chicken breasts may be there from earlier trips. Five bags were logged from today's memo.
- [ ] **Storage next to the stove:** not listed yet.
- [ ] **Cabinet over the counter:** to go through later.
- [ ] **Water filter:** replacement not done.
- [ ] **Expiry dates marked "?":** check them against the packages, starting with "use soon" and "use now" items.
- [ ] **Chia seeds:** the bag does not close; move them to a sealed container.
- [ ] **Anchovies (dried):** no use yet. Ask for ideas later.
- [ ] **Cooking salt level:** record it as a note on each cooking wine, vinegar and sauce (done for the vinegars, not yet for every cooking wine).
- [ ] **Milk:** the lactose-free split is not recorded. Tell me the split if you want it added.
- [ ] **Left out of the database:** "Casey's mom" and "123-4567 wines" (unclear in the memos).

## Claude to build (once decided)

- [ ] **Cooking logs ingredients as used.** Needs amounts per recipe.
- [ ] **One name per food:** a `food_id` on `wtc_items`, so brands and sizes share one usage rate (SQL paste).
- [ ] **Recipe trials to the database:** `wtc_recipe_trials` with a `difficulty` column (SQL paste). On the device until then.
- [ ] **Week plan to the shopping list:** send what the chosen dinners are missing.
- [ ] **Reminders for food about to expire.** Use soon does this for now.
- [ ] **Cuisine library** (`data/cuisines.json`, not used by the app yet): database table or file.
