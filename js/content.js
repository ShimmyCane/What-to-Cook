/* What to Make — content: version log, to-do list and the page links shown in Settings.
 * Data only. Add a page or a to-do here, not in the code. */
(function (root) {
  'use strict';
  var VERSION = root.WTC_CONFIG.version;
  var VERSIONS = [
    { v: '0.12.1', date: '2026-12-28', text: 'Batteries: ten of one kind are drawn as one tight pile, the rest loose beside it, so a count reads at a glance.' },
    { v: '0.12.0', date: '2026-12-27', text: 'New Remember tab: things to do (such as a return), things good to know and lessons learned, shared with the family when signed in.' },
    { v: '0.11.2', date: '2026-12-27', text: 'New pictures: batteries are drawn as batteries. Cylinders for D, C, AA, AAA and 18650; a block for 9 V; coins for button cells.' },
    { v: '0.11.1', date: '2026-12-25', text: 'The error box has a close button. An expired sign-in says Sign in again: tap it to sign in.' },
    { v: '0.11.0', date: '2026-12-25', text: 'Shelves replaces the Kitchen screen: every place drawn with what is in it, shelf by shelf, and a panel for each thing (how full, how many to keep, used some, move). Arrange by dragging or tapping. A List tab to sort, filter, and type or paste rows. Still here? asks about things that should be gone. Recipes, Prep and Week are now inside Cook. Add your own places and shelves; supplies restock but are never ingredients. When the same line was changed in two places, the later change is kept and listed in Settings. Works on older iPads and iPhones.' },
    { v: '0.10.1', date: '2026-12-23', text: 'New name: What to Make. A preview of the coming shelves, with sample data, is under Pages.' },
    { v: '0.10.0', date: '2026-12-22', text: 'Inventory loop: record, use, decay, restock. Cards have a Used button (any amount), and a lower quantity in Details is logged as used, so the app learns how fast each food goes; "Eats per day" is now optional. A thin bar shows the shelf life left. New Restock tab: what is running out, a shared shopping list, Put away (bought things go through the Add check, then into stock), and what was used or tossed in 30 days. Check-ins are shared between devices. The use-soon rule is the same on every screen. Search answers "do we have it?": use-soon food is included, food that has gone is listed with the day it went, and lines not checked for a week say so. Family names come from the database. Sync: one refused row no longer blocks the rest, and an edit made during a sync is no longer missed.' },
    { v: '0.9.4', date: '2026-11-12', text: 'Dark mode: the header title, the filter toggles (All, Favourites, Select all and so on) and plain links no longer show dark text on a dark background.' },
    { v: '0.9.3', date: '2026-11-12', text: 'Recipe book is now a tab right after Kitchen (recipes.html redirects here). Prep and Week have solid side panels; Week shows dinners and breakfasts side by side on a wide screen. Kitchen shows an in-stock count. Scripts carry a version so a stale copy in the browser cannot mix with the new page.' },
    { v: '0.9.2', date: '2026-11-12', text: 'Pantry is now Kitchen: everything shows, grouped as Fridge, Freezer, Pantry, Kitchen and Unsorted, each folded until opened, with lower-priority items inside their place and headings by category. Search field. Add: pick which place you are reviewing (or let it guess). Done notes show 🔒✅. A soft panel sits behind the content so the dotted background no longer cuts across text.' },
    { v: '0.9.1', date: '2026-11-12', text: 'Prep tab: recipes on the left, ingredients on the right (stacked on a phone). Everything in stock starts ticked; untick items, or use Select all, Deselect all, Only use soon, and all/none per place. Shorter item names.' },
    { v: '0.9.0', date: '2026-11-12', text: 'Recipe book: grouped shelves (ready now, missing one, use soon, quick, by cuisine) with a list view and fewer outlines. Each recipe has prep, wait, cook and total time, a difficulty score, flourishes by role, and a Cooked it button that records how hard it was. New tabs: Prep (pick what to use up, then fully covered recipes first, partial after) and Week (five dinners and five breakfasts; new-to-us or favourites first).' },
    { v: '0.8.0', date: '2026-11-08', text: 'Tracking: choose Priority or Lower priority in each card\'s Details; it saves to the family database. Eggs, bread and wines are on the lower list. Recipe versions: once a recipe is started, add a family member\'s tweak; each version shows that person\'s letter on the card. Starting a recipe saves its ingredients, linked to the food list.' },
    { v: '0.7.0', date: '2026-11-07', text: 'Fridge life on entry: new items are stamped with the day they went in, and fridge items without a date get one from the food list (marked ?). Pantry list ordered by favourites, then by how often a food is used; eggs, bread and wines move to a Lower priority list. Recipe book: favourites and starts saved to the family database, and short steps on the back once a recipe is started. Code split by feature.' },
    { v: '0.6.0', date: '2026-11-07', text: 'Recipe book (explore): 50 starter cards from what the family buys, with pantry matches, favourites, start, a use-soon filter, and a search for versions online. Linked from Settings → Pages.' },
    { v: '0.5.0', date: '2026-11-07', text: 'Notes log shows ✅ for notes marked done in the database (it reads their status when signed in). To-do panel in Settings with ✅ for what is built. Text stays readable on white panels in dark mode.' },
    { v: '0.4.0', date: '2026-11-07', text: 'Food list page (from Settings → Pages): each food with its place (fridge, pantry, freezer, other), kind, category, fridge days and notes. Saves to the family database; blanks allowed. Notes now saved to the database too.' },
    { v: '0.3.0', date: '2026-11-06', text: 'Family database wired: sign in with the family login, changes sync to the family pantry, same name, expiry and place overwrite on the server, database check in settings. The device keeps its own copy and works offline.' },
    { v: '0.2.0', date: '2026-11-06', text: 'Use-soon cards for food about to expire. Swipe left for ate or tossed, right to remain, tap for a favourite. Quantity tweak with Save and next. Predicted index for things eaten over time, with ate more / about right / ate less. Apple Voice Memo input. Same name, expiry and place overwrites; a new expiry makes a new line. Settings: pages, transcript archive, version log, notes log.' },
    { v: '0.1.0', date: '2026-11-06', text: 'Pantry with swipe check-ins, transcript capture with review, notes for improvement, opt-in errors.' }
  ];
  var TODO = [
    { done: true, text: 'Record: pantry, notes, food list and check-ins saved to the family database.' },
    { done: true, text: 'Decay: fridge life on entry, use-soon cards, shelf-life bar.' },
    { done: true, text: 'Usage: amounts logged; the rate is learned per food.' },
    { done: true, text: 'Reorder: running-out list, shopping list, put away.' },
    { done: true, text: 'Recipe book, Prep and Week read the same stock.' },
    { done: true, text: 'Shelves: a home inventory you can see, with places, arranging and a list.' },
    { done: true, text: 'Remember: returns, sizes and lessons learned in one place.' },
    { done: false, text: 'Tidy the old units, so sizes and remarks show apart from the count.' },
    { done: false, text: 'Cooking a recipe logs its ingredients as used.' },
    { done: false, text: 'Recipe trials to the family database.' },
    { done: false, text: 'Week plan sends missing ingredients to the shopping list.' },
    { done: false, text: 'Food journal (convo v0.3): questions still open.' }
  ];
  var PAGES = [
    { label: '🏠 Shelves', tab: 'shelves' },
    { label: '☰ List', tab: 'list' },
    { label: '🧾 Food list (fridge days and places)', href: 'foods.html' },
    { label: '📖 Recipe book', tab: 'recipes' },
    { label: '🎙️ Add from a memo or list', tab: 'capture' },
    { label: '🛒 Restock and shopping list', tab: 'restock' },
    { label: '📌 Remember', tab: 'remember' },
    { label: '🍱 Meal prep', tab: 'prep' },
    { label: '💡 Ideas for the week', tab: 'week' },
    { label: '🍽️ Food journal', planned: 'convo v0.3' }
  ];
  root.WTC = root.WTC || {};
  root.WTC.content = { VERSION: VERSION, VERSIONS: VERSIONS, TODO: TODO, PAGES: PAGES };
})(window);
