/* What to Make — database settings. Publishable key only: safe in browser code, protected by row-level security.
 * Never put a service-role or secret key in this file or anywhere in the repo. */
window.WTC_CONFIG = {
  version: '0.11.1',   // also in the ?v= links of index.html and foods.html (tests/version.test.js checks)
  url: 'https://twvqvutrcobedvuhnzxq.supabase.co',
  publishableKey: 'sb_publishable_eqUo8HEdEB1hMQM4CpSVqA_9i6b0qCo',
  // Counted by ⚙️ → Check database.
  tables: ['wtc_items', 'wtc_storage', 'wtc_checkins', 'wtc_shopping', 'wtc_foods', 'wtc_transcripts', 'wtc_notes', 'wtc_photos',
    'wtc_recipes', 'wtc_recipe_ingredients', 'wtc_recipe_trials', 'wtc_taste_votes', 'wtc_plan', 'wtc_food_log', 'wtc_journal_entries']
};
