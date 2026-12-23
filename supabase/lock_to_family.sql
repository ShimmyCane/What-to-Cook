-- ============================================================================
-- What to Make — lock the kitchen tables to the family. Paste the whole file into
-- the Family project's SQL editor and press Run. Re-runnable. Changes access rules only.
-- Applied to the live project 2026-12-22 (migration wtc_lock_to_family, as alter policy).
-- Before: any signed-in account could read and change every wtc_ table.
-- After: only logins listed in family_user_roles (today, the owner's).
-- ============================================================================

-- Family only: the login must be listed in family_user_roles. Being signed in is not enough, because
-- anyone may be able to create an account. anon has no access at all.
do $$
declare
    t text;
begin
    foreach t in array array['wtc_items', 'wtc_checkins', 'wtc_recipes', 'wtc_recipe_ingredients',
                             'wtc_recipe_trials', 'wtc_taste_votes', 'wtc_food_log', 'wtc_plan',
                             'wtc_shopping', 'wtc_transcripts', 'wtc_photos', 'wtc_notes', 'wtc_foods',
                             'wtc_journal_entries', 'wtc_journal_ratings']
    loop
        execute format('revoke all on public.%I from anon', t);
        execute format('drop policy if exists %I on public.%I', 'Authenticated can manage ' || t, t);
        execute format('drop policy if exists %I on public.%I', 'Family can manage ' || t, t);
        execute format('create policy %I on public.%I for all to authenticated using (public.family_role() is not null) with check (public.family_role() is not null)',
                       'Family can manage ' || t, t);
    end loop;
end $$;

-- Check after Run: expect 15 rows, each family_only = true.
select tablename, bool_and(qual like '%family_role%') as family_only
from pg_policies where schemaname = 'public' and tablename like 'wtc\_%' group by 1 order by 1;
