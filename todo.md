# What to Cook — To do

Open items only. What was built is in the version log (`js/content.js`); decisions are in `convo/`. Notes are marked done only after the owner confirms.

## Waiting on the owner: the app

- [ ] **Security:** turn off new sign-ups in the Supabase dashboard, and paste `supabase/lock_to_family.sql`.
- [ ] **Old names and lists** are still in `convo/` and in git history. Decide: make the repo private, or move `convo/` out.
- [ ] **Try the inventory loop on a phone** (0.10.0): Used, Restock, Put away. Then answer the three questions in `convo/convo v1.0.md`.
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
